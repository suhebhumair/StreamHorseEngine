const test = require('node:test');
const assert = require('node:assert');
const express = require('express');
const db = require('../src/db');
const routes = require('../src/routes');

const app = express();
app.use(express.json());
app.use('/api', routes);

test('Scope Architecture: Creator/Partner Roster vs Greater Business Archive', async (t) => {
  const server = app.listen(0);
  const port = server.address().port;

  t.after(() => {
    server.close();
  });

  await t.test('db helper: getScopeCounts returns accurate roster and archive tallies', () => {
    const counts = db.getScopeCounts();
    assert.ok(counts.total > 0, 'Total entities should be greater than 0');
    assert.strictEqual(counts.roster, counts.creators + counts.active_partners, 'Roster should be creators + active partners');
    assert.strictEqual(counts.archive, counts.active_partners + counts.external_businesses, 'Archive should be active partners + external businesses');
    assert.ok(counts.roster >= 1000, `Roster count (${counts.roster}) should encompass the ~1,014 cohort`);
    assert.ok(counts.archive >= 2400, `Archive count (${counts.archive}) should encompass all businesses`);
  });

  await t.test('GET /api/entities?scope=roster isolates creators and active partners', async () => {
    const res = await fetch(`http://localhost:${port}/api/entities?scope=roster`);
    assert.strictEqual(res.status, 200);
    const data = await res.json();
    assert.ok(Array.isArray(data.entities));
    assert.ok(data.entities.length >= 1000);

    // Verify every returned entity is either a creator or an active partner
    for (const ent of data.entities) {
      const isValidRosterEntity =
        ent.entity_type === 'creator' ||
        (ent.entity_type === 'partner' && ent.partnership_status === 'partner');
      assert.strictEqual(
        isValidRosterEntity,
        true,
        `Entity ${ent.name} with type=${ent.entity_type} and status=${ent.partnership_status} must belong to roster`
      );
    }

    assert.ok(data.summary.scope_counts);
    assert.strictEqual(data.summary.scope_counts.roster, data.total);
  });

  await t.test('GET /api/entities?scope=archive surfaces full collection of businesses with DA scores', async () => {
    const res = await fetch(`http://localhost:${port}/api/entities?scope=archive`);
    assert.strictEqual(res.status, 200);
    const data = await res.json();
    assert.ok(Array.isArray(data.entities));
    assert.ok(data.entities.length >= 2400);

    // Verify all returned entities are business/partner entities
    for (const ent of data.entities) {
      assert.strictEqual(
        ent.entity_type === 'partner' || ent.entity_type === 'business',
        true,
        `Entity ${ent.name} must be a partner or business entity`
      );
    }

    // Verify domain authority metrics and pageviews are present in summary
    assert.ok(data.summary.da_count > 0, 'Should have scored domains');
    assert.ok(data.summary.total_pageviews > 0, 'Should aggregate total pageviews');
    assert.ok(data.summary.avg_da > 0, 'Should have positive average DA');

    // Verify individual entities expose domain_authority and website_url
    const withDa = data.entities.filter(e => e.domain_authority !== null && e.domain_authority !== undefined);
    assert.ok(withDa.length > 2000, 'Should have over 2,000 businesses with Domain Authority scores');
  });

  await t.test('GET /api/entities?scope=archive&industry_sector=Farriers filters by sector', async () => {
    const res = await fetch(`http://localhost:${port}/api/entities?scope=archive&industry_sector=Farriers`);
    assert.strictEqual(res.status, 200);
    const data = await res.json();
    assert.ok(data.entities.length > 0);
    for (const ent of data.entities) {
      assert.strictEqual(ent.industry_sector, 'Farriers');
    }
  });

  await t.test('GET /api/entities?scope=archive&da_range=high isolates DA 60+ websites', async () => {
    const res = await fetch(`http://localhost:${port}/api/entities?scope=archive&da_range=high`);
    assert.strictEqual(res.status, 200);
    const data = await res.json();
    assert.ok(data.entities.length > 0);
    for (const ent of data.entities) {
      assert.ok(ent.domain_authority >= 60, `Entity ${ent.name} DA ${ent.domain_authority} should be >= 60`);
    }
  });

  await t.test('GET /api/entities?scope=archive&website_status=has_website filters entities with valid URLs', async () => {
    const res = await fetch(`http://localhost:${port}/api/entities?scope=archive&website_status=has_website`);
    assert.strictEqual(res.status, 200);
    const data = await res.json();
    assert.ok(data.entities.length > 0);
    for (const ent of data.entities) {
      assert.ok(ent.website_url && ent.website_url.trim().length > 0 && ent.website_url !== '-');
    }
  });
});
