import { Express, Request, RequestHandler } from 'express';
import { Prisma, PrismaClient } from '@prisma/client';
import multer from 'multer';
import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { proPolicy } from './proPolicy';
import { readVideoDuration } from './videoDuration';
import { activeAdWhere } from './adPolicy';

export const chainVisible = (me: number): Prisma.ViralChainWhereInput => ({ moderationStatus: 'approved', OR: [{ isPrivate: false }, { creatorId: me }, { members: { some: { userId: me } } }] });
export function chainPostVisible(me = 0): Prisma.PostWhereInput {
  return { OR: [{ chainId: null }, { NOT: { postType: 'chain-join' }, chain: chainVisible(me), OR: [{ audience: 'public' }, ...(me ? [{ userId: me }, { audience: 'chain', chain: { members: { some: { userId: me } } } }, { audience: 'focus', user: { OR: [{ friendshipsAsUser1: { some: { user2Id: me } } }, { friendshipsAsUser2: { some: { user1Id: me } } }] } }] : [])] }] };
}
export async function chainMediaInfo(db: any, raw: string) {
  const ids: string[] = JSON.parse(raw || '[]'); const files = ids.length ? await db.chainMedia.findMany({where:{id:{in:ids}},select:{id:true,kind:true}}) : [];
  return {media: ids, mediaKinds: Object.fromEntries(files.map((f:any)=>[f.id,f.kind]))};
}
export async function attachChainCards(db: PrismaClient, posts: any[]) {
  const ids = [...new Set(posts.filter(p => p.chainId).map(p => p.chainId))];
  if (!ids.length) return posts;
  const chains = await db.viralChain.findMany({ where: { id: { in: ids } }, include: { _count: { select: { completions: { where: { status: 'approved' } }, members: true } } } });
  const byId = new Map(chains.map(c => [c.id, c]));
  const completionKeys = posts.filter(p=>p.postType==='chain-complete').map(p=>({chainId:p.chainId,userId:p.userId}));
  const proofs = completionKeys.length ? await db.chainCompletion.findMany({where:{OR:completionKeys,status:'approved'}}) : [];
  const proofMap = new Map(await Promise.all(proofs.map(async p=>[`${p.chainId}:${p.userId}`,{text:p.text,...await chainMediaInfo(db,p.mediaIds)}] as const)));
  const media = new Map(await Promise.all(chains.map(async c=>[c.id,await chainMediaInfo(db,c.mediaIds)] as const)));
  return posts.map(p => { const chain = byId.get(p.chainId); const proof = proofMap.get(`${p.chainId}:${p.userId}`); return chain ? { ...p, chainCard: { id: chain.id, title: chain.title, description: chain.description, event: p.postType, completed: chain._count.completions, target: chain.targetMemberCount, members: chain._count.members, ...(p.postType === 'chain-launch' ? media.get(chain.id) : p.postType === 'chain-complete' ? proof : {}), proofType: chain.proofType } } : p; });
}
export async function publishChainEvent(tx: any, chain: any, user: any, event: 'launch' | 'join' | 'complete') {
  const key = `${chain.id}:${event}:${user.id}`;
  return tx.post.upsert({ where: { chainEventKey: key }, update: {}, create: { chainId: chain.id, chainEventKey: key, audience: event === 'launch' ? (chain.isPrivate ? 'chain' : 'public') : 'focus', userId: user.id, author: user.fullName || user.handle || '', postType: 'chain-' + event, taskTitle: chain.title, note: event === 'launch' ? chain.description : null, isFreePost: true } });
}
export function registerChainPostGuard(app: Express, db: PrismaClient) {
  app.use(async (req, res, next) => {
    const match = req.path.match(/^\/(?:posts|feed|p|share\/post)\/(\d+)(?:\/|$)/);
    if (!match) return next();
    try {
      const id = Number(match[1]);
      const post = await db.post.findUnique({ where: { id }, select: { chainId: true } });
      if (!post?.chainId) return next();
      res.setHeader('Cache-Control', 'private, no-store');
      if (!await db.post.findFirst({ where: { id, ...chainPostVisible(req.authUserId || 0) } })) return res.sendStatus(404);
      // Chain cards have no generic share/comment/repost routes. Their content is immutable after review.
      if (req.method !== 'GET' || /\/(?:repost|reshare|shared|share)(?:\/|$)/.test(req.path)) return res.status(403).json({ error: 'chain-action-only' });
      next();
    } catch { res.sendStatus(500); }
  });
}
export const mediaIds = (raw: unknown): string[] => {
  if (!Array.isArray(raw) || raw.length > 20 || raw.some(v => typeof v !== 'string' || !/^[a-f0-9-]{36}$/i.test(v)) || new Set(raw).size !== raw.length) throw new Error('invalid-chain-media');
  return raw;
};
export async function validateChainMedia(db: any, ids: string[], user: any, proofType?: string) {
  const files = ids.length ? await db.chainMedia.findMany({ where: { id: { in: ids }, userId: user.id } }) : [];
  if (files.length !== ids.length) throw new Error('invalid-chain-media');
  const policy = proPolicy(user), photos = files.filter((f: any) => f.kind === 'image'), videos = files.filter((f: any) => f.kind === 'video');
  if (photos.length > policy.maxPhotos || videos.length > 1 || (videos.length && photos.length) || videos.some((f: any) => !f.duration || f.duration > policy.maxVideoSeconds)) throw new Error('chain-media-limit');
  if ((proofType === 'photo' && !photos.length) || (proofType === 'video' && !videos.length)) throw new Error('proof-required');
  return files;
}
export function registerChainMedia(app: Express, db: PrismaClient, auth: RequestHandler) {
  const root = path.resolve(process.env.CHAIN_MEDIA_ROOT || path.join(process.env.UPLOADS_ROOT || 'uploads', '.chain-private'));
  fs.mkdirSync(root, { recursive: true });
  const upload = multer({ dest: root, limits: { fileSize: 200 * 1024 * 1024, files: 1 } }).single('file');
  app.post('/chains/media', auth, (req, res) => {
    upload(req, res, async error => {
      const file = req.file;
      try {
        if (error || !file) throw new Error('invalid-chain-media');
        const user = await db.user.findUniqueOrThrow({ where: { id: req.authUserId! } });
        if (['banned','suspended','limited'].includes(user.accountStatus)) throw new Error('chain-not-available');
        const handle = await fs.promises.open(file.path, 'r'), header = Buffer.alloc(16);
        try { await handle.read(header, 0, 16, 0); } finally { await handle.close(); }
        const png = header.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10]));
        const jpg = header[0] === 255 && header[1] === 216 && header[2] === 255;
        const webp = header.toString('ascii',0,4) === 'RIFF' && header.toString('ascii',8,12) === 'WEBP';
        const video = header.toString('ascii',4,8) === 'ftyp';
        if (!png && !jpg && !webp && !video) throw new Error('invalid-chain-media');
        if (!video && file.size > 12 * 1024 * 1024) throw new Error('chain-media-limit');
        const duration = video ? await readVideoDuration(file.path) : null;
        if (duration && duration > proPolicy(user).maxVideoSeconds) throw new Error('chain-media-limit');
        const result = await db.chainMedia.create({ data: { id: crypto.randomUUID(), userId: user.id, kind: video ? 'video' : 'image', filename: path.basename(file.path), mime: video ? 'video/mp4' : png ? 'image/png' : jpg ? 'image/jpeg' : 'image/webp', duration, size: file.size } });
        res.status(201).json({ id: result.id, kind: result.kind });
      } catch (e: any) { if (file) await fs.promises.unlink(file.path).catch(() => {}); res.status(400).json({ error: e.message || 'invalid-chain-media' }); }
    });
  });
  app.get('/chains/media/:mediaId', auth, async (req, res) => {
    try {
      const file = await db.chainMedia.findUnique({ where: { id: req.params.mediaId } });
      if (!file) return res.sendStatus(404);
      const me = req.authUserId!, user = await db.user.findUniqueOrThrow({ where: { id: me } });
      let allowed = file.userId === me || user.role === 'admin';
      if (!allowed) {
        const needle = JSON.stringify(file.id);
        allowed = !!await db.viralChain.findFirst({ where: { AND: [chainVisible(me), { mediaIds: { contains: needle } }] } });
        if (!allowed) allowed = !!await db.chainCompletion.findFirst({ where: { status: 'approved', mediaIds: { contains: needle }, chain: chainVisible(me), OR: [{ userId: me }, { userId: { in: (await db.friendship.findMany({ where: { OR: [{ user1Id: me }, { user2Id: me }] } })).map(f => f.user1Id === me ? f.user2Id : f.user1Id) } }] } });
      }
      if (!allowed) allowed = !!await db.adCampaign.findFirst({where:{...activeAdWhere(),mediaIds:{contains:JSON.stringify(file.id)}}});
      if (!allowed && req.query.invite) { const parent=await db.chainMember.findUnique({where:{inviteCode:String(req.query.invite)},include:{chain:true}}); allowed=!!parent && parent.chain.moderationStatus==='approved' && JSON.parse(parent.chain.mediaIds).includes(file.id); }
      if (!allowed) return res.sendStatus(404);
      res.setHeader('Cache-Control', 'private, no-store'); res.setHeader('X-Content-Type-Options', 'nosniff'); res.type(file.mime);
      return res.sendFile(path.join(root, path.basename(file.filename)));
    } catch { return res.sendStatus(500); }
  });
}
