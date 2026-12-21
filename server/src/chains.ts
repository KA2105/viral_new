import { Express, Request, Response, NextFunction } from 'express';
import { PrismaClient, Prisma } from '@prisma/client';
import crypto from 'crypto';
import { registerChainMedia, registerChainPostGuard, publishChainEvent, validateChainMedia, mediaIds } from './chainContent';
import { registerChainWorkflow } from './chainWorkflow';
import { createChainApprovalNotice, ChainApprovalDelivery } from './chainApprovalNotice';
import { chainBadge, proPolicy } from './proPolicy';

const DAY = 86400000;
export function registerChains(app: Express, db: PrismaClient, deliverApproval: ChainApprovalDelivery) {
  app.get('/chain/:id', async (req, res) => {
    try {
      const id = Number(req.params.id), code = String(req.query.invite || '');
      if (!Number.isSafeInteger(id) || !/^[a-f0-9-]{36}$/i.test(code)) return res.sendStatus(404);
      const member = await db.chainMember.findUnique({ where: { inviteCode: code }, include: { chain: true } });
      if (!member || member.chainId !== id || member.chain.moderationStatus !== 'approved') return res.sendStatus(404);
      const escape = (text: string) => text.replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]!));
      res.setHeader('Cache-Control', 'private, no-store');
      res.setHeader('Referrer-Policy', 'no-referrer');
      res.setHeader('Content-Security-Policy', "default-src 'none'; style-src 'unsafe-inline'");
      return res.type('html').send(`<!doctype html><html lang="tr"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Viral Zincir</title><body style="font-family:sans-serif;max-width:600px;margin:50px auto;padding:24px"><h1>${escape(member.chain.title)}</h1><p>Viral zincirine davet edildin.</p><p><a href="viral://chain/${id}?invite=${code}">Viral’de aç</a></p><p><a href="/download">Viral’i indir</a></p></body></html>`);
    } catch { return res.sendStatus(500); }
  });
  const auth = (req: Request, res: Response, next: NextFunction) => {
    if (!req.authUserId) return res.status(401).json({ error: 'unauthorized' });
    next();
  };
  const fail = (res: Response, error: any) => {
    const known = ['pro-required', 'active-chain-exists', 'chain-cooldown', 'chain-not-available', 'invite-required', 'invite-limit', 'invalid-chain', 'rules-required', 'proof-required', 'invalid-chain-media', 'chain-media-limit'];
    const code = error?.code === 'P2034' ? 'retry-request' : error?.message;
    res.status(code === 'pro-required' ? 403 : known.includes(code) ? 400 : code === 'retry-request' ? 409 : 500).json({ error: known.includes(code) || code === 'retry-request' ? code : 'server-error' });
  };
  async function maintain() {
    const now = new Date();
    await db.viralChain.updateMany({ where: { archived: false, OR: [{ lastActivityAt: { lt: new Date(Date.now() - 30 * DAY) } }, { endsAt: { lte: now } }] }, data: { archived: true } });
    const inactive = await db.viralChain.findMany({ where: { archived: false, remindedAt: null, lastActivityAt: { lte: new Date(Date.now() - 15 * DAY) } }, take: 50 });
    for (const chain of inactive) await db.$transaction(async tx => {
      const updated = await tx.viralChain.updateMany({ where: { id: chain.id, remindedAt: null }, data: { remindedAt: now } });
      if (updated.count) await tx.notification.create({ data: { userId: chain.creatorId, type: 'chain-reminder', message: `${chain.title}: Zincirin 15 gündür hareketsiz. 30 gün hareketsizlikte arşivlenecek.` } });
    });
  }
  registerChainMedia(app, db, auth);
  registerChainPostGuard(app, db);
  const maintenance = setInterval(() => { void maintain().catch(() => {}); }, 60 * 60 * 1000);
  maintenance.unref();
  const summary = (chain: any, me: number) => ({ ...chain,
    memberCount: chain._count?.members || 0,
    targetMemberCount: chain.targetMemberCount || 10,
    completedCount: chain._count?.completions || 0,
    successful: (chain._count?.completions || 0) >= (chain.targetMemberCount || 10),
    badge: chainBadge(chain._count?.completions || 0),
    myMembership: chain.members?.find((m: any) => m.userId === me) || null,
    members: undefined, _count: undefined,
  });
  const include = { _count: { select: { members: true, completions: { where: { status: 'approved' } } } } };
  app.get('/chains', auth, async (req, res) => {
    try {
      await maintain();
      const me = req.authUserId!;
      const items = await db.viralChain.findMany({ where: { OR: [{ isPrivate: false, moderationStatus: 'approved' }, { creatorId: me }, { moderationStatus: 'approved', members: { some: { userId: me } } }] }, orderBy: [{ createdAt: 'desc' }, { id: 'desc' }], take: 100, include: { ...include, members: { where: { userId: me } } } });
      const memberIds = items.flatMap(c => c.members.map(m => m.id));
      const counts = memberIds.length ? await db.chainMember.groupBy({ by: ['parentMemberId'], where: { parentMemberId: { in: memberIds } }, _count: { _all: true } }) : [];
      const used = new Map(counts.map(row => [row.parentMemberId, row._count._all]));
      res.json({ items: items.map(c => {
        const result = summary(c, me);
        if (result.myMembership) result.myMembership = { ...result.myMembership, remainingInvites: Math.max(0, 3 - (used.get(result.myMembership.id) || 0)) };
        return result;
      }) });
    } catch (e) { fail(res, e); }
  });
  app.get('/chains/explore', auth, async (req, res) => {
    try {
      await maintain();
      const me = req.authUserId!;
      const q = String(req.query.q || '').trim().slice(0, 100);
      const sort = String(req.query.sort || 'newest');
      const status = String(req.query.status || 'active');
      const page = Number(req.query.page || 0), limit = 20;
      const minimum = Number(req.query.minMembers || 0);
      const since = req.query.since ? new Date(String(req.query.since)) : null;
      const until = req.query.until ? new Date(String(req.query.until) + 'T23:59:59.999Z') : null;
      if (!['newest','oldest','members'].includes(sort) || !['active','successful','archived','all','joined'].includes(status) || !Number.isSafeInteger(page) || page < 0 || page > 500 || !Number.isSafeInteger(minimum) || minimum < 0 || minimum > 1000000 || (since && !Number.isFinite(since.getTime())) || (until && !Number.isFinite(until.getTime())) || (since && until && since > until)) return res.status(400).json({ error: 'invalid-chain-filters' });
      if ([req.query.since, req.query.until].some(value => value && (!/^\d{4}-\d{2}-\d{2}$/.test(String(value)) || new Date(String(value)).toISOString().slice(0, 10) !== String(value)))) return res.status(400).json({ error: 'invalid-chain-filters' });
      const conditions = [Prisma.sql`c."isPrivate" = FALSE`, Prisma.sql`c."moderationStatus" = 'approved'`];
      if (status === 'active') conditions.push(Prisma.sql`c."archived" = FALSE`);
      if (status === 'archived') conditions.push(Prisma.sql`c."archived" = TRUE`);
      if (status === 'joined') conditions.push(Prisma.sql`EXISTS (SELECT 1 FROM "ChainMember" mine WHERE mine."chainId" = c."id" AND mine."userId" = ${me})`);
      if (q) conditions.push(Prisma.sql`(LOWER(c."title") LIKE ${'%' + q.toLowerCase().replace(/[\\%_]/g, ch => '\\' + ch) + '%'} ESCAPE '\\' OR LOWER(c."description") LIKE ${'%' + q.toLowerCase().replace(/[\\%_]/g, ch => '\\' + ch) + '%'} ESCAPE '\\')`);
      if (since) conditions.push(Prisma.sql`c."createdAt" >= ${since}`);
      if (until) conditions.push(Prisma.sql`c."createdAt" <= ${until}`);
      const having = status === 'successful' ? Prisma.sql`(SELECT COUNT(*) FROM "ChainCompletion" proof WHERE proof."chainId" = c."id" AND proof."status" = 'approved') >= c."targetMemberCount" AND COUNT(m."id") >= ${minimum}` : Prisma.sql`COUNT(m."id") >= ${minimum}`;
      const order = sort === 'members' ? Prisma.sql`COUNT(m."id") DESC, c."createdAt" DESC, c."id" DESC` : sort === 'oldest' ? Prisma.sql`c."createdAt" ASC, c."id" ASC` : Prisma.sql`c."createdAt" DESC, c."id" DESC`;
      const ids = await db.$queryRaw<{ id: number }[]>(Prisma.sql`SELECT c."id" FROM "ViralChain" c LEFT JOIN "ChainMember" m ON m."chainId" = c."id" WHERE ${Prisma.join(conditions, ' AND ')} GROUP BY c."id", c."createdAt", c."targetMemberCount" HAVING ${having} ORDER BY ${order} LIMIT ${limit + 1} OFFSET ${page * limit}`);
      const pageIds = ids.slice(0, limit).map(row => Number(row.id));
      const rows = await db.viralChain.findMany({ where: { id: { in: pageIds }, isPrivate: false }, include: { ...include, creator: { select: { fullName: true, handle: true } }, members: { where: { userId: me } } } });
      const byId = new Map(rows.map(c => [c.id, c]));
      res.json({ items: pageIds.map(id => byId.get(id)).filter(Boolean).map(c => summary(c, me)), hasMore: ids.length > limit, page });
    } catch (e) { fail(res, e); }
  });
  app.post('/chains', auth, async (req, res) => {
    try {
      const title = String(req.body?.title || '').trim();
      const description = String(req.body?.description || '').trim();
      const endsAt = req.body?.endsAt ? new Date(req.body.endsAt) : null;
      const targetMemberCount = Number(req.body?.targetMemberCount ?? 10);
      if (req.body?.rulesAccepted !== true) throw new Error('rules-required');
      const proofType = String(req.body?.proofType || 'text');
      if (!['text','photo','video'].includes(proofType)) throw new Error('invalid-chain');
      const selectedMedia = mediaIds(req.body?.mediaIds || []);
      if (!Number.isSafeInteger(targetMemberCount) || targetMemberCount < 2 || targetMemberCount > 1000000) throw new Error('invalid-chain');
      if (description.length < 10 || !title || title.length > 100 || description.length > 3000 || (endsAt && (!Number.isFinite(endsAt.getTime()) || endsAt.getTime() <= Date.now()))) throw new Error('invalid-chain');
      await maintain();
      const { chain, notice } = await db.$transaction(async tx => {
        const user = await tx.user.findUniqueOrThrow({ where: { id: req.authUserId! } });
        await validateChainMedia(tx, selectedMedia, user);
        if (!proPolicy(user).canStartChain) throw new Error('pro-required');
        if (['banned', 'suspended'].includes(user.accountStatus)) throw new Error('chain-not-available');
        const latest = await tx.viralChain.findFirst({ where: { creatorId: user.id }, orderBy: { createdAt: 'desc' } });
        if (await tx.viralChain.count({ where: { creatorId: user.id, archived: false } })) throw new Error('active-chain-exists');
        if (latest && Date.now() - latest.createdAt.getTime() < 7 * DAY) throw new Error('chain-cooldown');
        const autoApprove = user.role === 'admin';
        const createdChain = await tx.viralChain.create({ data: { creatorId: user.id, title, description, endsAt, targetMemberCount, proofType, mediaIds: JSON.stringify(selectedMedia), rulesAcceptedAt: new Date(), moderationStatus: autoApprove ? 'approved' : 'pending', ...(autoApprove ? { reviewedBy: user.id, reviewedAt: new Date() } : {}), isPrivate: req.body?.isPrivate === true, members: { create: { userId: user.id, inviteCode: crypto.randomUUID() } } }, include: { ...include, members: { where: { userId: user.id } } } });
        let notice = null;
        if (autoApprove) {
          const post = await publishChainEvent(tx, createdChain, user, 'launch');
          notice = await createChainApprovalNotice(tx, createdChain, user, post.id);
        }
        return { chain: createdChain, notice };
      }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
      res.status(201).json(summary(chain, req.authUserId!));
      if (notice) void deliverApproval(notice).catch(() => console.warn('[CHAIN APPROVAL] delivery failed'));
    } catch (e) { fail(res, e); }
  });
  app.post('/chains/:id/join', auth, async (req, res) => {
    try {
      const id = Number(req.params.id);
      if (!Number.isSafeInteger(id) || id < 1) throw new Error('invalid-chain');
      if (req.body?.acceptedTask !== true) throw new Error('rules-required');
      const member = await db.$transaction(async tx => {
        const user = await tx.user.findUniqueOrThrow({ where: { id: req.authUserId! } });
        if (['banned', 'suspended'].includes(user.accountStatus)) throw new Error('chain-not-available');
        const chain = await tx.viralChain.findUnique({ where: { id } });
        if (!chain || chain.moderationStatus !== 'approved' || chain.archived || Date.now() - chain.lastActivityAt.getTime() >= 30 * DAY || (chain.endsAt && chain.endsAt.getTime() <= Date.now())) throw new Error('chain-not-available');
        const existing = await tx.chainMember.findUnique({ where: { uniq_chain_member: { chainId: id, userId: user.id } } });
        if (existing) return existing;
        const code = String(req.body?.inviteCode || '').trim();
        const parent = code ? await tx.chainMember.findUnique({ where: { inviteCode: code } }) : null;
        if ((code && (!parent || parent.chainId !== id)) || (chain.isPrivate && !parent)) throw new Error('invite-required');
        if (parent && await tx.chainMember.count({ where: { chainId: id, parentMemberId: parent.id } }) >= 3) throw new Error('invite-limit');
        const created = await tx.chainMember.create({ data: { userId: user.id, chainId: id, parentMemberId: parent?.id, inviteCode: crypto.randomUUID() } });
        await tx.viralChain.update({ where: { id }, data: { lastActivityAt: new Date(), remindedAt: null } });
        // Membership is recorded without creating a feed card.
        return created;
      }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
      res.json({ membership: member });
    } catch (e) { fail(res, e); }
  });
  app.post('/chains/:id/archive', auth, async (req, res) => {
    try {
      const result = await db.viralChain.updateMany({ where: { id: Number(req.params.id), creatorId: req.authUserId! }, data: { archived: true } });
      res.status(result.count ? 200 : 404).json({ ok: !!result.count });
    } catch (e) { fail(res, e); }
  });
  registerChainWorkflow(app, db, auth, summary, include, deliverApproval);
}
