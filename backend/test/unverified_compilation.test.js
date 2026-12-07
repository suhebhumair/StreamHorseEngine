const test = require('node:test');
const assert = require('node:assert');
const express = require('express');
const routes = require('../src/routes');

const app = express();
app.use(express.json());
app.use('/api', routes);

test('Verification Filtering & Review Compilation API', async (t) => {
  const server = app.listen(0);
  const port = server.address().port;

  t.after(() => {
    server.close();
  });

  await t.test('GET /api/entities?verification=needs_review filters properly', async () => {
    const res = await fetch(`http://localhost:${port}/api/entities?verification=needs_review`);
    assert.strictEqual(res.status, 200);
    const data = await res.json();
    assert.ok(Array.isArray(data.entities));
    assert.ok(data.entities.length > 0);
    // Every returned entity must have either 0 accounts or at least 1 account not scraped / unreachable
    for (const ent of data.entities) {
      const hasUnverified = ent.social_accounts.length === 0 || ent.social_accounts.some(a => a.follower_source !== 'scraped' || a.is_unreachable === 1);
      assert.strictEqual(hasUnverified, true, `Entity ${ent.name} should have unverified accounts`);
    }
  });

  await t.test('GET /api/entities?verification=broken filters 404 accounts', async () => {
    const res = await fetch(`http://localhost:${port}/api/entities?verification=broken`);
    assert.strictEqual(res.status, 200);
    const data = await res.json();
    assert.ok(data.entities.length > 0);
    for (const ent of data.entities) {
      const hasBroken = ent.social_accounts.some(a => a.is_unreachable === 1);
      assert.strictEqual(hasBroken, true, `Entity ${ent.name} should have at least 1 broken account`);
      assert.strictEqual(ent.verification_status, 'broken');
    }
  });

  await t.test('GET /api/entities?verification=verified filters live verified entities', async () => {
    const res = await fetch(`http://localhost:${port}/api/entities?verification=verified`);
    assert.strictEqual(res.status, 200);
    const data = await res.json();
    assert.ok(data.entities.length > 0);
    for (const ent of data.entities) {
      assert.ok(ent.social_accounts.length > 0);
      assert.strictEqual(ent.social_accounts.every(a => a.follower_source === 'scraped' && !a.is_unreachable), true);
      assert.strictEqual(ent.verification_status, 'verified');
    }
  });

  await t.test('GET /api/creators/review-list returns itemized compilation', async () => {
    const res = await fetch(`http://localhost:${port}/api/creators/review-list?entity_type=creator`);
    assert.strictEqual(res.status, 200);
    const data = await res.json();
    assert.ok(data.total > 0);
    assert.ok(Array.isArray(data.creators));
    assert.strictEqual(data.creators.length, data.total);
    const first = data.creators[0];
    assert.ok(first.name);
    assert.ok(first.entity_type === 'creator');
  });

  await t.test('GET /api/export/unverified-csv returns downloadable CSV stream', async () => {
    const res = await fetch(`http://localhost:${port}/api/export/unverified-csv`);
    assert.strictEqual(res.status, 200);
    assert.ok(res.headers.get('content-type').includes('csv'));
    const text = await res.text();
    assert.ok(text.includes('Entity ID,Entity Name,Entity Type'));
  });
});
