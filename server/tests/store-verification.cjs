require('./load-ts.cjs');
const { test } = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const { verifyStorePurchase } = require('../src/storeVerification.ts');

test('Google verification binds purchases to the account, checks products and never grants pending purchases', async () => {
  const originalFetch = global.fetch, previous = process.env.GOOGLE_PLAY_SERVICE_ACCOUNT_JSON;
  const { privateKey } = crypto.generateKeyPairSync('rsa', { modulusLength: 2048, privateKeyEncoding: { type: 'pkcs8', format: 'pem' }, publicKeyEncoding: { type: 'spki', format: 'pem' } });
  process.env.GOOGLE_PLAY_SERVICE_ACCOUNT_JSON = JSON.stringify({ client_email: 'test@example.invalid', private_key: privateKey });
  let acknowledgements = 0;
  let data = { externalAccountIdentifiers: { obfuscatedExternalAccountId: 'account-one' }, subscriptionState: 'SUBSCRIPTION_STATE_ACTIVE', acknowledgementState: 'ACKNOWLEDGEMENT_STATE_PENDING', lineItems: [{ productId: 'viral_pro_monthly', expiryTime: new Date(Date.now() + 86400000).toISOString() }] };
  global.fetch = async url => {
    if (String(url).includes('oauth2.googleapis.com')) return { ok: true, json: async () => ({ access_token: 'test' }) };
    if (String(url).endsWith(':acknowledge')) { acknowledgements++; return { ok: true }; }
    return { ok: true, json: async () => data };
  };
  try {
    const purchase = await verifyStorePurchase('android', 'purchase-token', 'account-one');
    assert.equal(purchase.productId, 'viral_pro_monthly'); assert.ok(purchase.expiresAt.getTime() > Date.now()); assert.equal(acknowledgements, 1);
    await assert.rejects(verifyStorePurchase('android', 'purchase-token', 'another-account'), /purchase-account-mismatch/);
    data.subscriptionState = 'SUBSCRIPTION_STATE_PENDING';
    assert.equal((await verifyStorePurchase('android', 'purchase-token', 'account-one')).expiresAt.getTime(), 0);
    data.lineItems[0].productId = 'unrelated-product';
    await assert.rejects(verifyStorePurchase('android', 'purchase-token', 'account-one'), /invalid-purchase/);
  } finally { global.fetch = originalFetch; if (previous === undefined) delete process.env.GOOGLE_PLAY_SERVICE_ACCOUNT_JSON; else process.env.GOOGLE_PLAY_SERVICE_ACCOUNT_JSON = previous; }
});

test('Apple server responses must match bundle and account; revoked transactions do not grant Pro', async () => {
  const originalFetch = global.fetch;
  const keys = ['APPLE_IAP_ISSUER_ID','APPLE_IAP_KEY_ID','APPLE_IAP_PRIVATE_KEY','APPLE_IAP_BUNDLE_ID'];
  const previous = keys.map(key => process.env[key]);
  const { privateKey } = crypto.generateKeyPairSync('ec', { namedCurve: 'P-256', privateKeyEncoding: { type: 'pkcs8', format: 'pem' }, publicKeyEncoding: { type: 'spki', format: 'pem' } });
  Object.assign(process.env, { APPLE_IAP_ISSUER_ID: 'issuer', APPLE_IAP_KEY_ID: 'key', APPLE_IAP_PRIVATE_KEY: privateKey, APPLE_IAP_BUNDLE_ID: 'com.viral.test' });
  let payload = { bundleId: 'com.viral.test', appAccountToken: 'account-one', productId: 'viral_pro_yearly', expiresDate: Date.now() + 86400000, originalTransactionId: '1000000001' };
  let status = 1;
  global.fetch = async url => {
    assert.ok(String(url).startsWith('https://api.storekit'));
    return { ok: true, json: async () => ({ data: [{ lastTransactions: [{ status, signedTransactionInfo: 'header.' + Buffer.from(JSON.stringify(payload)).toString('base64url') + '.server-signature' }] }] }) };
  };
  try {
    assert.equal((await verifyStorePurchase('ios', '1000000001', 'account-one')).productId, 'viral_pro_yearly');
    await assert.rejects(verifyStorePurchase('ios', '1000000001', 'different-account'), /purchase-account-mismatch/);
    status = 5;
    assert.equal((await verifyStorePurchase('ios', '1000000001', 'account-one')).expiresAt.getTime(), 0);
    payload.bundleId = 'another.app';
    await assert.rejects(verifyStorePurchase('ios', '1000000001', 'account-one'), /purchase-account-mismatch/);
    await assert.rejects(verifyStorePurchase('ios', 'client-signed-jws', 'account-one'), /invalid-purchase/);
  } finally { global.fetch = originalFetch; keys.forEach((key, i) => { if (previous[i] === undefined) delete process.env[key]; else process.env[key] = previous[i]; }); }
});
