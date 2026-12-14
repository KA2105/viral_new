require('./load-ts.cjs');
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { readVideoDuration } = require('../src/videoDuration.ts');
const { createRepost } = require('../src/reposts.ts');

test('MP4/MOV duration uses movie metadata including 64-bit durations; malformed boxes are rejected', async () => {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'viral-video-test-'));
  const file = path.join(folder, 'fixture.mp4');
  const atom = (type, payload) => { const header = Buffer.alloc(8); header.writeUInt32BE(payload.length + 8); header.write(type, 4, 'ascii'); return Buffer.concat([header, payload]); };
  try {
    const mvhd = Buffer.alloc(32); mvhd.writeUInt32BE(1000, 12); mvhd.writeUInt32BE(31000, 16);
    fs.writeFileSync(file, Buffer.concat([atom('ftyp', Buffer.alloc(8)), atom('mdat', Buffer.alloc(5)), atom('moov', atom('mvhd', mvhd))]));
    assert.equal(await readVideoDuration(file), 31);
    const v1 = Buffer.alloc(32); v1[0] = 1; v1.writeUInt32BE(1000, 20); v1.writeBigUInt64BE(300000n, 24);
    fs.writeFileSync(file, atom('moov', atom('mvhd', v1)));
    assert.equal(await readVideoDuration(file), 300);
    fs.writeFileSync(file, Buffer.from([0,0,0,1,109,111,111,118,255]));
    await assert.rejects(readVideoDuration(file));
    fs.writeFileSync(file, atom('mdat', Buffer.alloc(8)));
    await assert.rejects(readVideoDuration(file), /unsupported-video/);
  } finally { fs.unlinkSync(file); fs.rmdirSync(folder); }
});

test('repost creates a public server post, preserves the root and is idempotent for each account', async () => {
  const records = [{ id: 1, userId: 1, originalPostId: null, author: 'Original', taskTitle: 'Task', note: 'Body', imageUris: ['https://test/image.jpg'], isFreePost: false, archived: false, reshareCount: 0 }];
  const db = {
    user: { findUniqueOrThrow: async ({ where }) => ({ id: where.id, fullName: 'User ' + where.id }) },
    post: {
      findUniqueOrThrow: async ({ where }) => records.find(p => p.id === where.id),
      findUnique: async ({ where }) => records.find(p => p.userId === where.uniq_user_repost.userId && p.originalPostId === where.uniq_user_repost.originalPostId),
      create: async ({ data }) => { const post = { ...data, id: records.length + 1 }; records.push(post); return post; },
      update: async ({ where }) => { const original = records.find(p => p.id === where.id); original.reshareCount++; return original; },
    },
    $transaction: async (run, options) => { assert.equal(options.isolationLevel, 'Serializable'); return run(db); },
  };
  const first = await createRepost(db, 2, 1, () => true);
  assert.equal(first.userId, 2); assert.equal(first.originalPostId, 1); assert.equal(first.isFreePost, false);
  assert.equal(records.length, 2); assert.equal(records[0].reshareCount, 1);
  const duplicate = await createRepost(db, 2, 1, () => true);
  assert.equal(duplicate.id, first.id); assert.equal(records.length, 2); assert.equal(records[0].reshareCount, 1);
  const nested = await createRepost(db, 3, first.id, () => true);
  assert.equal(nested.originalPostId, 1); assert.equal(records.length, 3);
  await assert.rejects(createRepost(db, 4, 1, () => false), /account-restricted/);
});
