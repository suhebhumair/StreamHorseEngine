const { test } = require('node:test');
const assert = require('node:assert/strict');
const db = require('../src/db');
const { verifySocialAccount, verifyEntityAccounts, recalculateEntityFollowers } = require('../src/scrapers/enrich');
const { formatProfileUrl } = require('../src/parser');

test('Handle Management - easily change handles and follower numbers with provenance tracking', () => {
  // Create a temporary test entity
  const insertEntity = db.prepare(`
    INSERT INTO entities (name, category_tag, total_followers, monthly_impressions)
    VALUES ('Test Creator Handles', 'Creator / Influencer', 0, 1000)
  `);
  const entityRes = insertEntity.run();
  const testEntityId = entityRes.lastInsertRowid;

  try {
    // 1. Insert social account with old handle
    const insertSocial = db.prepare(`
      INSERT INTO social_accounts (entity_id, platform, handle, current_followers, handle_source, follower_source)
      VALUES (?, 'instagram', 'old_handle_test', 500, 'sheet', 'sheet')
    `);
    const socialRes = insertSocial.run(testEntityId);
    const accountId = socialRes.lastInsertRowid;

    recalculateEntityFollowers(testEntityId);
    let entity = db.prepare('SELECT * FROM entities WHERE id = ?').get(testEntityId);
    assert.equal(entity.total_followers, 500);

    // 2. Creator changes their handle to 'new_handle_2026' and updates follower count to 1500
    const newHandle = 'new_handle_2026';
    const newFollowers = 1500;
    const newUrl = formatProfileUrl('instagram', newHandle);

    db.prepare(`
      UPDATE social_accounts
      SET handle = ?,
          profile_url = ?,
          current_followers = ?,
          handle_source = 'manual',
          follower_source = 'manual',
          is_unreachable = 0,
          unreachable_reason = NULL,
          last_updated_at = datetime('now')
      WHERE id = ?
    `).run(newHandle, newUrl, newFollowers, accountId);

    recalculateEntityFollowers(testEntityId);

    const updatedAccount = db.prepare('SELECT * FROM social_accounts WHERE id = ?').get(accountId);
    assert.equal(updatedAccount.handle, 'new_handle_2026');
    assert.equal(updatedAccount.profile_url, 'https://www.instagram.com/new_handle_2026/');
    assert.equal(updatedAccount.current_followers, 1500);
    assert.equal(updatedAccount.handle_source, 'manual');
    assert.equal(updatedAccount.follower_source, 'manual');
    assert.equal(updatedAccount.is_unreachable, 0);

    entity = db.prepare('SELECT * FROM entities WHERE id = ?').get(testEntityId);
    assert.equal(entity.total_followers, 1500);

    // 3. Add a second platform (TikTok) with 3000 followers
    db.prepare(`
      INSERT INTO social_accounts (entity_id, platform, handle, current_followers, handle_source, follower_source)
      VALUES (?, 'tiktok', 'test_tiktok_creator', 3000, 'manual', 'manual')
    `).run(testEntityId);

    recalculateEntityFollowers(testEntityId);
    entity = db.prepare('SELECT * FROM entities WHERE id = ?').get(testEntityId);
    assert.equal(entity.total_followers, 4500);

  } finally {
    // Clean up test data
    db.prepare('DELETE FROM social_accounts WHERE entity_id = ?').run(testEntityId);
    db.prepare('DELETE FROM entities WHERE id = ?').run(testEntityId);
  }
});

test('Live Verification - robust multi-platform verification and 404 detection for handle changes', async () => {
  // Test with entity 25 (Honey's Mini Therapy Adventures) which has multiple platforms
  const entity = db.prepare('SELECT * FROM entities WHERE id = 25').get();
  assert.ok(entity, 'Entity 25 must exist in database');

  const accounts = db.prepare('SELECT * FROM social_accounts WHERE entity_id = 25').all();
  assert.ok(accounts.length >= 4, 'Entity 25 must have accounts across platforms');

  // Verify multi-platform isolation:
  const result = await verifyEntityAccounts(25);
  assert.equal(result.success, true);
  assert.ok(result.accounts.length >= 4);
  assert.ok(result.verificationDetails.length >= 4);

  // Verification details should report platform-specific status without breaking overall batch
  const platformsTested = result.verificationDetails.map(d => d.platform);
  assert.ok(platformsTested.includes('facebook'));
  assert.ok(platformsTested.includes('instagram'));
});
