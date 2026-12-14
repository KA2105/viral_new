import { Express, Request, Response, NextFunction } from 'express';
import { PrismaClient, Prisma } from '@prisma/client';
import crypto from 'crypto';
import { giftExpiry, proPolicy, PRO_PRODUCTS } from './proPolicy';
import { storeReady, verifyStorePurchase } from './storeVerification';

export function registerPro(app: Express, db: PrismaClient) {
  const auth = (req: Request, res: Response, next: NextFunction) => {
    if (!req.authUserId) return res.status(401).json({ error: 'unauthorized' });
    next();
  };
  const fail = (res: Response, error: any) => {
    const code = String(error?.message || 'server-error');
    const known = ['invalid-gift-duration', 'store-not-configured', 'invalid-purchase', 'store-verification-failed', 'purchase-account-mismatch', 'purchase-owned-by-another-account'];
    res.status(code === 'store-not-configured' ? 503 : known.includes(code) ? 400 : 500).json({ error: known.includes(code) ? code : 'server-error' });
  };
  async function updateExpiry(userId: number, tx: Prisma.TransactionClient) {
    const aggregate = await tx.proPurchase.aggregate({ where: { userId }, _max: { expiresAt: true } });
    await tx.user.update({ where: { id: userId }, data: { subscriptionExpiresAt: aggregate._max.expiresAt } });
  }
  async function refresh(userId: number) {
    const user = await db.user.findUniqueOrThrow({ where: { id: userId } });
    const purchases = await db.proPurchase.findMany({ where: { userId, verifiedAt: { lt: new Date(Date.now() - 15 * 60000) } }, take: 10 });
    for (const purchase of purchases) {
      try {
        const verified = await verifyStorePurchase(purchase.store, purchase.verificationData, user.purchaseAccountToken!);
        await db.$transaction(async tx => {
          await tx.proPurchase.update({ where: { id: purchase.id }, data: { expiresAt: verified.expiresAt, verifiedAt: new Date() } });
          await updateExpiry(userId, tx);
        });
      } catch { /* Outages never extend the last server-verified expiry. */ }
    }
  }
  let refreshing = false;
  const subscriptionCheck = setInterval(() => {
    if (refreshing || (!storeReady('android') && !storeReady('ios'))) return;
    refreshing = true;
    void (async () => {
      const oldest = await db.proPurchase.findMany({ where: { verifiedAt: { lt: new Date(Date.now() - 15 * 60000) } }, orderBy: { verifiedAt: 'asc' }, take: 50, select: { userId: true } });
      for (const userId of new Set(oldest.map(p => p.userId))) await refresh(userId);
    })().catch(() => {}).finally(() => { refreshing = false; });
  }, 15 * 60000);
  subscriptionCheck.unref();
  app.get('/pro', auth, async (req, res) => {
    try {
      res.setHeader('Cache-Control', 'private, no-store');
      await refresh(req.authUserId!);
      let user = await db.user.findUniqueOrThrow({ where: { id: req.authUserId! } });
      if (!user.purchaseAccountToken) {
        await db.user.updateMany({ where: { id: user.id, purchaseAccountToken: null }, data: { purchaseAccountToken: crypto.randomUUID() } });
        user = await db.user.findUniqueOrThrow({ where: { id: user.id } });
      }
      const termsUrl = /^https:\/\//.test(process.env.PRO_TERMS_URL || '') ? process.env.PRO_TERMS_URL : null;
      const privacyUrl = /^https:\/\//.test(process.env.PRO_PRIVACY_URL || '') ? process.env.PRO_PRIVACY_URL : null;
      res.json({ ...proPolicy(user), coverUri: user.coverUri, accountToken: user.purchaseAccountToken, termsUrl, privacyUrl,
        products: PRO_PRODUCTS, stores: { android: !!termsUrl && !!privacyUrl && storeReady('android'), ios: !!termsUrl && !!privacyUrl && storeReady('ios') },
        restoreStores: { android: storeReady('android'), ios: storeReady('ios') },
        targetPricesUSD: { monthly: 0.58, yearly: 5.58 } });
    } catch (e) { fail(res, e); }
  });
  app.post('/pro/verify', auth, async (req, res) => {
    try {
      const store = String(req.body?.store || '');
      const verificationData = String(req.body?.verificationData || '');
      const user = await db.user.findUniqueOrThrow({ where: { id: req.authUserId! } });
      if (!user.purchaseAccountToken) throw new Error('purchase-account-mismatch');
      const verified = await verifyStorePurchase(store, verificationData, user.purchaseAccountToken);
      await db.$transaction(async tx => {
        const existing = await tx.proPurchase.findUnique({ where: { uniq_store_purchase: { store, originalId: verified.originalId } } });
        if (existing && existing.userId !== user.id) throw new Error('purchase-owned-by-another-account');
        await tx.proPurchase.upsert({ where: { uniq_store_purchase: { store, originalId: verified.originalId } },
          create: { userId: user.id, store, verificationData, ...verified },
          update: { expiresAt: verified.expiresAt, productId: verified.productId, verificationData, verifiedAt: new Date() } });
        await updateExpiry(user.id, tx);
      }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
      res.json(proPolicy(await db.user.findUniqueOrThrow({ where: { id: user.id } })));
    } catch (e) { fail(res, e); }
  });
  app.post('/pro/cover', auth, async (req, res) => {
    try {
      const user = await db.user.findUniqueOrThrow({ where: { id: req.authUserId! } });
      const coverUri = req.body?.coverUri === null ? null : String(req.body?.coverUri || '').trim();
      if (coverUri !== null && !proPolicy(user).canSetCover) return res.status(403).json({ error: 'pro-required' });
      if (coverUri !== null && (coverUri.length > 2000 || !/^(https:\/\/[^\s]+|\/uploads\/[^\s]+)$/.test(coverUri))) return res.status(400).json({ error: 'invalid-cover' });
      await db.user.update({ where: { id: user.id }, data: { coverUri } });
      res.json({ ok: true, coverUri });
    } catch (e) { fail(res, e); }
  });
  app.post('/admin/pro-gifts/:userId', auth, async (req, res) => {
    try {
      const admin = await db.user.findUnique({ where: { id: req.authUserId! } });
      if (admin?.role !== 'admin') return res.status(403).json({ error: 'admin-required' });
      const userId = Number(req.params.userId);
      if (!Number.isSafeInteger(userId) || userId <= 0) return res.status(400).json({ error: 'invalid-user' });
      const gift = req.body?.revoke === true ? { proGiftUntil: null, proGiftLifetime: false } : giftExpiry(req.body);
      const user = await db.user.update({ where: { id: userId }, data: { ...gift, proGiftGrantedBy: admin.id } });
      // Paid entitlement and legacy manually assigned Pro are deliberately untouched.
      await db.notification.create({ data: { userId, actorUserId: admin.id, type: 'pro-gift', message: req.body?.revoke ? 'Hediye Pro üyeliğin sona erdi.' : 'Viral Pro üyelik hediyen hesabına tanımlandı.' } });
      res.json({ ok: true, ...proPolicy(user) });
    } catch (e) { fail(res, e); }
  });
}
