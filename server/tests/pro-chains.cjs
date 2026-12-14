require('./load-ts.cjs');
const { test } = require('node:test');
const assert = require('node:assert/strict');
const express = require('express');
const { proPolicy, giftExpiry, chainBadge } = require('../src/proPolicy.ts');
const { registerPro } = require('../src/pro.ts');
const { registerChains } = require('../src/chains.ts');

test('Free/Pro limits, gift expiration, paid expiry and icon thresholds', () => {
  const now = Date.UTC(2026, 11, 12);
  assert.equal(proPolicy({}, now).maxPhotos, 5);
  assert.equal(proPolicy({}, now).maxVideoSeconds, 30);
  const paid = { subscriptionExpiresAt: new Date(now + 1000) };
  assert.equal(proPolicy(paid, now).maxPhotos, 20);
  assert.equal(proPolicy(paid, now).maxVideoSeconds, 300);
  assert.equal(proPolicy(paid, now + 1001).isPro, false);
  assert.equal(proPolicy({ proGiftUntil: new Date(now - 1) }, now).isPro, false);
  assert.equal(proPolicy({ proGiftLifetime: true }, now).showAds, false);
  assert.equal(proPolicy({ isPro: true }, now).isPro, true, 'legacy Pro is preserved');
  assert.equal(giftExpiry({ days: 7 }, now).proGiftUntil.getTime(), now + 7 * 86400000);
  assert.equal(giftExpiry({ lifetime: true }, now).proGiftLifetime, true);
  assert.throws(() => giftExpiry({ days: 1 }, now));
  assert.throws(() => giftExpiry({ until: 'invalid' }, now));
  assert.equal(chainBadge(9), null);
  assert.equal(chainBadge(10).name, 'Kıvılcım');
  assert.equal(chainBadge(1000000).name, 'Viral İkonu');
});

async function httpApp(register, db, run) {
  const app = express(); app.use(express.json());
  app.use((req, res, next) => { const id = Number((req.headers.authorization || '').replace('Bearer ', '')); if (id > 0) req.authUserId = id; next(); });
  register(app, db);
  const server = app.listen(0, '127.0.0.1');
  await new Promise(resolve => server.once('listening', resolve));
  const base = `http://127.0.0.1:${server.address().port}`;
  const request = (url, user, body) => fetch(base + url, { method: body === undefined ? 'GET' : 'POST', headers: { ...(user ? { Authorization: `Bearer ${user}` } : {}), 'Content-Type': 'application/json' }, body: body === undefined ? undefined : JSON.stringify(body) });
  try { await run(request); } finally { server.closeAllConnections(); await new Promise(resolve => server.close(resolve)); }
}

test('gift administration needs a real admin and revocation preserves paid entitlement', async () => {
  const users = new Map([[1, { id: 1, role: 'admin' }], [2, { id: 2, role: 'user', proGiftLifetime: true, subscriptionExpiresAt: new Date(Date.now() + 86400000) }]]);
  const db = { user: {
    findUnique: async ({ where }) => users.get(where.id),
    update: async ({ where, data }) => { const user = { ...users.get(where.id), ...data }; users.set(where.id, user); return user; },
  }, notification: { create: async () => ({}) } };
  await httpApp(registerPro, db, async request => {
    assert.equal((await request('/admin/pro-gifts/2', null, { days: 7 })).status, 401);
    assert.equal((await request('/admin/pro-gifts/2', 2, { days: 7 })).status, 403);
    const response = await request('/admin/pro-gifts/2', 1, { revoke: true });
    const data = await response.json();
    assert.equal(response.status, 200); assert.equal(data.isPro, true); assert.equal(data.paid, true); assert.equal(data.gift, false);
    assert.equal(users.get(2).subscriptionExpiresAt.getTime() > Date.now(), true);
    assert.equal((await request('/admin/pro-gifts/2', 1, { days: 1 })).status, 400);
  });
});

test('chains enforce Pro creation, one active chain, seven-day cooldown and three direct invitations', async () => {
  const body = title => ({title,description:'A safe task with clear instructions',rulesAccepted:true});
  const now = new Date(); let chains = [], members = [], sequence = 0;
  const users = new Map(Array.from({ length: 8 }, (_, i) => [i + 1, { id: i + 1, role: 'user', isPro: i === 0, accountStatus: 'active' }]));
  const db = {
    user: { findUniqueOrThrow: async ({ where }) => users.get(where.id) },
    notification: { create: async () => ({}) },
    post: { upsert: async ({create}) => create },
    viralChain: {
      updateMany: async ({ where, data }) => { if (where.id) { const chain = chains.find(c => c.id === where.id && c.creatorId === where.creatorId); if (!chain) return { count: 0 }; Object.assign(chain, data); return { count: 1 }; } return { count: 0 }; },
      findMany: async () => [],
      findFirst: async ({ where }) => chains.filter(c => c.creatorId === where.creatorId).at(-1),
      findUnique: async ({ where }) => chains.find(c => c.id === where.id),
      count: async ({ where }) => chains.filter(c => c.creatorId === where.creatorId && c.archived === where.archived).length,
      create: async ({ data }) => { const chain = { ...data, id: ++sequence, createdAt: now, lastActivityAt: now, archived: false }; const member = { ...data.members.create, id: ++sequence, chainId: chain.id }; members.push(member); chain.members = [member]; chain._count = { members: 1 }; chains.push(chain); return chain; },
      update: async ({ where, data }) => Object.assign(chains.find(c => c.id === where.id), data),
    },
    chainMember: {
      findUnique: async ({ where }) => where.inviteCode ? members.find(m => m.inviteCode === where.inviteCode) : members.find(m => m.chainId === where.uniq_chain_member.chainId && m.userId === where.uniq_chain_member.userId),
      count: async ({ where }) => members.filter(m => m.chainId === where.chainId && m.parentMemberId === where.parentMemberId).length,
      create: async ({ data }) => { const member = { ...data, id: ++sequence }; members.push(member); return member; },
    },
    $transaction: async (fn, options) => { if (options) assert.equal(options.isolationLevel, 'Serializable'); return fn(db); },
  };
  await httpApp(registerChains, db, async request => {
    assert.equal((await request('/chains', 2, body('Free attempt'))).status, 403);
    const create = await request('/chains', 1, { ...body('Challenge'), isPrivate: true });
    assert.equal(create.status, 201);
    const chain = await create.json();
    assert.equal(chain.moderationStatus,'pending'); assert.equal(chain.completedCount,0); assert.equal(chain.successful,false);
    chains[0].moderationStatus='approved';
    const code = chain.myMembership.inviteCode;
    assert.equal((await request('/chains', 1, body('Second chain'))).status, 400);
    assert.equal((await request(`/chains/${chain.id}/join`, 2, {})).status, 400);
    for (const user of [2, 3, 4]) assert.equal((await request(`/chains/${chain.id}/join`, user, { inviteCode: code, acceptedTask:true })).status, 200);
    assert.equal((await request(`/chains/${chain.id}/join`, 2, { inviteCode: code, acceptedTask:true })).status, 200, 'repeat joins are idempotent');
    assert.equal((await request(`/chains/${chain.id}/join`, 5, { inviteCode: code, acceptedTask:true })).status, 400);
    const child = members.find(m => m.userId === 2);
    assert.equal((await request(`/chains/${chain.id}/join`, 5, { inviteCode: child.inviteCode, acceptedTask:true })).status, 200);
    assert.equal((await request(`/chains/${chain.id}/archive`, 2, {})).status, 404);
    assert.equal((await request(`/chains/${chain.id}/archive`, 1, {})).status, 200);
    const cooldown = await request('/chains', 1, body('Too soon'));
    assert.equal((await cooldown.json()).error, 'chain-cooldown');
  });
});
