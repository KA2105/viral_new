export const PRO_PRODUCTS = ['viral_pro_monthly', 'viral_pro_yearly'] as const;
export function proPolicy(user: any, now = Date.now()) {
  const admin = user?.role === 'admin';
  const paid = new Date(user?.subscriptionExpiresAt || 0).getTime() > now;
  const gift = !!user?.proGiftLifetime || new Date(user?.proGiftUntil || 0).getTime() > now;
  const isPro = admin || user?.role === 'pro' || !!user?.isPro || paid || gift;
  return { isPro, isAdmin: admin, paid, gift, maxPhotos: isPro ? 20 : 5,
    maxVideoSeconds: admin ? 86400 : isPro ? 300 : 30,
    canSetCover: isPro, canStartChain: isPro, showAds: !isPro,
    subscriptionExpiresAt: user?.subscriptionExpiresAt || null,
    giftExpiresAt: user?.proGiftLifetime ? null : user?.proGiftUntil || null,
    giftLifetime: !!user?.proGiftLifetime };
}
export const CHAIN_BADGES = [
  { count: 10, name: 'Kıvılcım' }, { count: 50, name: 'Ateşleyici' },
  { count: 100, name: 'Zincir Ustası' }, { count: 500, name: 'Viral Öncüsü' },
  { count: 1000, name: 'Viral Elçisi' }, { count: 10000, name: 'Viral Efsanesi' },
  { count: 100000, name: 'Viral Fenomeni' }, { count: 1000000, name: 'Viral İkonu' },
];
export function chainBadge(count: number) { return [...CHAIN_BADGES].reverse().find(b => count >= b.count) || null; }

export function giftExpiry(body: any, now = Date.now()): { proGiftLifetime: boolean; proGiftUntil: Date | null } {
  if (body.lifetime === true) return { proGiftLifetime: true, proGiftUntil: null };
  const until = body.until ? new Date(body.until) : [7, 30, 90, 365].includes(Number(body.days)) ? new Date(now + Number(body.days) * 86400000) : null;
  if (!until || !Number.isFinite(until.getTime()) || until.getTime() <= now) throw new Error('invalid-gift-duration');
  return { proGiftLifetime: false, proGiftUntil: until };
}
