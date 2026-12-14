import jwt from 'jsonwebtoken';
import crypto from 'crypto';
import { PRO_PRODUCTS } from './proPolicy';

export function storeReady(store: string) {
  return store === 'android' ? !!process.env.GOOGLE_PLAY_SERVICE_ACCOUNT_JSON :
    store === 'ios' && !!process.env.APPLE_IAP_ISSUER_ID && !!process.env.APPLE_IAP_KEY_ID && !!process.env.APPLE_IAP_PRIVATE_KEY && !!process.env.APPLE_IAP_BUNDLE_ID;
}
async function json(url: string, options: RequestInit) {
  const res = await fetch(url, { ...options, signal: AbortSignal.timeout(12000) });
  if (!res.ok) throw new Error('store-verification-failed');
  return res.json() as Promise<any>;
}
function productAllowed(product: string) { return (PRO_PRODUCTS as readonly string[]).includes(product); }

export async function verifyStorePurchase(store: string, verificationData: string, accountToken: string) {
  if (!storeReady(store)) throw new Error('store-not-configured');
  if (!verificationData || verificationData.length > 10000) throw new Error('invalid-purchase');
  if (store === 'android') {
    const serviceAccount = JSON.parse(process.env.GOOGLE_PLAY_SERVICE_ACCOUNT_JSON!);
    const now = Math.floor(Date.now() / 1000);
    const assertion = jwt.sign({ iss: serviceAccount.client_email, scope: 'https://www.googleapis.com/auth/androidpublisher', aud: 'https://oauth2.googleapis.com/token', iat: now, exp: now + 3600 }, serviceAccount.private_key, { algorithm: 'RS256' });
    const access = await json('https://oauth2.googleapis.com/token', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion }).toString() });
    const packageName = process.env.GOOGLE_PLAY_PACKAGE_NAME || 'com.viral_new';
    const base = `https://androidpublisher.googleapis.com/androidpublisher/v3/applications/${encodeURIComponent(packageName)}/purchases`;
    const headers = { Authorization: `Bearer ${access.access_token}` };
    const data = await json(`${base}/subscriptionsv2/tokens/${encodeURIComponent(verificationData)}`, { headers });
    if (data.externalAccountIdentifiers?.obfuscatedExternalAccountId !== accountToken) throw new Error('purchase-account-mismatch');
    const line = (data.lineItems || []).filter((item: any) => productAllowed(item.productId)).sort((a: any, b: any) => Date.parse(b.expiryTime) - Date.parse(a.expiryTime))[0];
    if (!line) throw new Error('invalid-purchase');
    const active = ['SUBSCRIPTION_STATE_ACTIVE', 'SUBSCRIPTION_STATE_IN_GRACE_PERIOD', 'SUBSCRIPTION_STATE_CANCELED'].includes(data.subscriptionState);
    const expiresAt = new Date(active ? line.expiryTime : 0);
    if (!Number.isFinite(expiresAt.getTime())) throw new Error('invalid-purchase');
    if (active && data.acknowledgementState === 'ACKNOWLEDGEMENT_STATE_PENDING') {
      const ack = await fetch(`${base}/subscriptions/${encodeURIComponent(line.productId)}/tokens/${encodeURIComponent(verificationData)}:acknowledge`, { method: 'POST', headers: { ...headers, 'Content-Type': 'application/json' }, body: '{}', signal: AbortSignal.timeout(12000) });
      if (!ack.ok) throw new Error('store-verification-failed');
    }
    return { originalId: crypto.createHash('sha256').update(verificationData).digest('hex'), productId: line.productId as string, expiresAt };
  }
  if (store !== 'ios' || !/^\d{5,30}$/.test(verificationData)) throw new Error('invalid-purchase');
  const bundle = process.env.APPLE_IAP_BUNDLE_ID!;
  const token = jwt.sign({ bid: bundle }, process.env.APPLE_IAP_PRIVATE_KEY!.replace(/\\n/g, '\n'), { algorithm: 'ES256', issuer: process.env.APPLE_IAP_ISSUER_ID, audience: 'appstoreconnect-v1', keyid: process.env.APPLE_IAP_KEY_ID, expiresIn: 300 });
  const base = process.env.APPLE_IAP_SANDBOX === 'true' ? 'https://api.storekit-sandbox.itunes.apple.com' : 'https://api.storekit.itunes.apple.com';
  // Only decode transaction envelopes received directly from Apple's authenticated HTTPS API.
  // Client-provided signed payloads are never accepted as a source of entitlement.
  const data = await json(`${base}/inApps/v1/subscriptions/${verificationData}`, { headers: { Authorization: `Bearer ${token}` } });
  const transactions = (data.data || []).flatMap((group: any) => group.lastTransactions || []).map((item: any) => {
    const payload = JSON.parse(Buffer.from(String(item.signedTransactionInfo).split('.')[1], 'base64url').toString('utf8'));
    const renewal = item.signedRenewalInfo ? JSON.parse(Buffer.from(String(item.signedRenewalInfo).split('.')[1], 'base64url').toString('utf8')) : null;
    return { status: item.status, payload, renewal };
  }).filter((item: any) => item.payload.bundleId === bundle && productAllowed(item.payload.productId) && String(item.payload.appAccountToken || '').toLowerCase() === accountToken.toLowerCase())
    .sort((a: any, b: any) => Number(b.payload.expiresDate) - Number(a.payload.expiresDate));
  const latest = transactions[0];
  if (!latest) throw new Error('purchase-account-mismatch');
  const active = [1, 4].includes(latest.status) && !latest.payload.revocationDate;
  const expiresAt = new Date(active ? Math.max(Number(latest.payload.expiresDate), latest.status === 4 ? Number(latest.renewal?.gracePeriodExpiresDate || 0) : 0) : 0);
  if (!Number.isFinite(expiresAt.getTime())) throw new Error('invalid-purchase');
  return { originalId: String(latest.payload.originalTransactionId), productId: String(latest.payload.productId), expiresAt };
}
