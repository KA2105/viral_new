import { Express, RequestHandler } from 'express';
import { Prisma, PrismaClient } from '@prisma/client';
import { chainVisible, chainMediaInfo, mediaIds, publishChainEvent, validateChainMedia } from './chainContent';
import { createChainApprovalNotice, ChainApprovalDelivery } from './chainApprovalNotice';
export function registerChainWorkflow(app: Express, db: PrismaClient, auth: RequestHandler, summary: (chain: any, me: number) => any, include: any, deliverApproval: ChainApprovalDelivery) {
  const failure = (res: any, e: any) => res.status(e?.code === 'P2034' ? 409 : 400).json({ error: ['proof-required','chain-media-limit','invalid-chain-media','rules-required'].includes(e?.message) ? e.message : 'chain-not-available' });
  const admin: RequestHandler = async (req, res, next) => { try { const user = await db.user.findUnique({ where: { id: req.authUserId! } }); if (user?.role !== 'admin') return res.sendStatus(403); next(); } catch { res.sendStatus(500); } };
  app.get('/chains/:id', auth, async (req, res) => {
    try {
      const me = req.authUserId!, id = Number(req.params.id), invite = String(req.query.invite || '');
      if (!Number.isSafeInteger(id) || id < 1) return res.sendStatus(404);
      const user = await db.user.findUnique({ where: { id: me } });
      const chain = await db.viralChain.findUnique({ where: { id }, include: { ...include, creator: { select: { id: true, fullName: true, handle: true } }, members: { where: { userId: me } } } });
      if (!chain) return res.sendStatus(404);
      const own = chain.creatorId === me || user?.role === 'admin';
      const invitation = invite ? await db.chainMember.findUnique({ where: { inviteCode: invite } }) : null;
      if (!own && (chain.moderationStatus !== 'approved' || (chain.isPrivate && !chain.members.length && invitation?.chainId !== id))) return res.sendStatus(404);
      const proof = await db.chainCompletion.findUnique({ where: { uniq_chain_completion: { chainId: id, userId: me } } });
      res.setHeader('Cache-Control','private, no-store');
      res.json({ ...summary(chain, me), ...await chainMediaInfo(db,chain.mediaIds), myProof: proof ? {...proof,...await chainMediaInfo(db,proof.mediaIds)} : null });
    } catch { res.sendStatus(500); }
  });
  app.post('/chains/:id/complete', auth, async (req, res) => {
    try {
      const id = Number(req.params.id), me = req.authUserId!, text = String(req.body?.text || '').trim(), ids = mediaIds(req.body?.mediaIds || []);
      if (!Number.isSafeInteger(id) || text.length > 3000) throw new Error('proof-required');
      if (req.body?.rulesAccepted !== true) throw new Error('rules-required');
      const result = await db.$transaction(async tx => {
        const chain = await tx.viralChain.findFirst({ where: { id, archived: false, ...chainVisible(me) } });
        if (!chain || (chain.endsAt && chain.endsAt.getTime() <= Date.now()) || !await tx.chainMember.findUnique({ where: { uniq_chain_member: { chainId: id, userId: me } } })) throw new Error('chain-not-available');
        const user = await tx.user.findUniqueOrThrow({ where: { id: me } });
        if (['banned','suspended','limited'].includes(user.accountStatus)) throw new Error('chain-not-available');
        await validateChainMedia(tx, ids, user, chain.proofType);
        if (chain.proofType === 'text' && text.length < 10) throw new Error('proof-required');
        const old = await tx.chainCompletion.findUnique({ where: { uniq_chain_completion: { chainId: id, userId: me } } });
        if (old && old.status !== 'rejected') return old;
        return tx.chainCompletion.upsert({ where: { uniq_chain_completion: { chainId: id, userId: me } }, create: { chainId: id, userId: me, text, mediaIds: JSON.stringify(ids) }, update: { text, mediaIds: JSON.stringify(ids), status: 'pending', reviewReason: null, reviewedAt: null, reviewedBy: null } });
      }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
      res.status(202).json(result);
    } catch (e) { failure(res, e); }
  });
  app.post('/chains/:id/report', auth, async (req, res) => {
    try { const chain = await db.viralChain.findFirst({ where: { id: Number(req.params.id), ...chainVisible(req.authUserId!) } }); if (!chain) return res.sendStatus(404);
      const reason = String(req.body?.reason || '').trim().slice(0,1000); if (reason.length < 3) return res.sendStatus(400);
      const admins = await db.user.findMany({ where: { role: 'admin' }, select: { id: true } });
      await db.notification.createMany({ data: admins.map(a => ({ userId: a.id, actorUserId: req.authUserId, type: 'chain-report', message: `Chain #${chain.id}: ${reason}` })) });
      res.json({ ok: true });
    } catch { res.sendStatus(500); }
  });
  app.get('/admin/chains/review', auth, admin, async (req, res) => {
    try { const status = req.query.status === 'approved' ? 'approved' : 'pending';
      const chains = await db.viralChain.findMany({ where: { moderationStatus: status }, orderBy: { createdAt:'asc' }, take: 50, include: { creator: { select: { fullName:true, handle:true } } } });
      const proofs = await db.chainCompletion.findMany({ where: { status }, orderBy: { createdAt:'asc' }, take: 50, include: { chain: true } });
      res.setHeader('Cache-Control','private, no-store'); res.json({ chains: await Promise.all(chains.map(async c=>({...c,...await chainMediaInfo(db,c.mediaIds)}))), proofs: await Promise.all(proofs.map(async c=>({...c,...await chainMediaInfo(db,c.mediaIds)}))) });
    } catch { res.sendStatus(500); }
  });
  app.post('/admin/chains/:id/review', auth, admin, async (req, res) => {
    try {
      const decision = req.body?.decision, reason = String(req.body?.reason || '').trim().slice(0,1000);
      if (!['approved','rejected'].includes(decision) || (decision === 'rejected' && reason.length < 3)) return res.sendStatus(400);
      const notice = await db.$transaction(async tx => {
        const chain = await tx.viralChain.findUniqueOrThrow({ where: { id: Number(req.params.id) } });
        if (chain.creatorId === req.authUserId) throw new Error('self-review');
        if (decision === 'approved' && chain.moderationStatus !== 'pending') throw new Error('already-reviewed');
        await tx.viralChain.update({ where: { id: chain.id }, data: { moderationStatus: decision, moderationReason: reason || null, reviewedBy: req.authUserId, reviewedAt: new Date(), ...(decision === 'rejected' ? { archived: true } : {}) } });
        if (decision === 'approved') {
          const creator = await tx.user.findUniqueOrThrow({ where: { id: chain.creatorId } });
          await validateChainMedia(tx, JSON.parse(chain.mediaIds), creator);
          const post = await publishChainEvent(tx, chain, creator, 'launch');
          return createChainApprovalNotice(tx, chain, creator, post.id);
        }
        return null;
      }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
      res.json({ ok:true });
      if (notice) void deliverApproval(notice).catch(() => console.warn('[CHAIN APPROVAL] delivery failed'));
    } catch (e) { failure(res,e); }
  });
  app.post('/admin/chain-proofs/:id/review', auth, admin, async (req, res) => {
    try {
      const decision = req.body?.decision, reason = String(req.body?.reason || '').trim().slice(0,1000);
      if (!['approved','rejected'].includes(decision) || (decision === 'rejected' && reason.length < 3)) return res.sendStatus(400);
      await db.$transaction(async tx => {
        const proof = await tx.chainCompletion.findUniqueOrThrow({ where: { id: Number(req.params.id) }, include: { chain: true } });
        if (proof.userId === req.authUserId) throw new Error('self-review');
        if (decision === 'approved' && (proof.status !== 'pending' || proof.chain.moderationStatus !== 'approved')) throw new Error('already-reviewed');
        await tx.chainCompletion.update({ where: { id: proof.id }, data: { status: decision, reviewReason: reason || null, reviewedBy: req.authUserId, reviewedAt: new Date() } });
        if (decision === 'approved') {
          const user = await tx.user.findUniqueOrThrow({ where: { id: proof.userId } });
          await validateChainMedia(tx, JSON.parse(proof.mediaIds), user, proof.chain.proofType);
          await publishChainEvent(tx, proof.chain, user, 'complete');
          await tx.viralChain.update({ where: { id: proof.chainId }, data: { lastActivityAt: new Date(), remindedAt: null } });
        } else await tx.post.deleteMany({ where: { chainEventKey: `${proof.chainId}:complete:${proof.userId}` } });
      }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable }); res.json({ ok:true });
    } catch(e) { failure(res,e); }
  });
}
