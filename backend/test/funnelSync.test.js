const test = require('node:test');
const assert = require('node:assert');
const express = require('express');
const db = require('../src/db');
const routes = require('../src/routes');
const { syncFromSheet } = require('../src/sync');

const app = express();
app.use(express.json());
app.use('/api', routes);

test('P1: End-to-End Funnel Verification & Non-Destructive Sheet Sync', async (t) => {
  const server = app.listen(0);
  const port = server.address().port;

  t.after(() => {
    server.close();
  });

  const testEmail = 'qa-test@streamhorse.tv';
  let createdEntityId = null;

  try {
    // 0. Clean any prior test entity
    const existing = db.prepare('SELECT id FROM entities WHERE email = ?').get(testEmail);
    if (existing) {
      db.prepare('DELETE FROM social_accounts WHERE entity_id = ?').run(existing.id);
      db.prepare('DELETE FROM entities WHERE id = ?').run(existing.id);
    }

    // 1. Synthetic public application payload matching StreamHorsEngage schema
    const headers = [
      'Timestamp',
      'Name',
      'Email',
      'Date of Birth or Formation',
      'Phone number',
      'Address: Street, City, Zip Code, Country, State',
      'What disciplines or industry sectors are you involved in?',
      'What content medium(s) are you most interested in being a involved with at StreamHorsEngage?',
      'How many total followers/subscribers do you have across all social, content, and newsletter platforms?',
      'How many monthly impressions do you average across all website, social, content, and newsletter platforms?',
      'Are you active on Instagram? If yes, provide link to profile, total followers, and average monthly impressions.',
      'KEY'
    ];

    const submissionRow = [
      '2026-11-17 10:00:00',
      'Test Rider QA',
      testEmail,
      '1995-06-12',
      '859-555-0123',
      '120 Iron Works Pkwy, Lexington, 40511, USA, KY',
      'Showjumping, Eventing',
      'Social Media, Video',
      '25,000',
      '100,000',
      'Yes (25k) https://www.instagram.com/testriderqa',
      'PURPLE'
    ];

    // Step 1: Ingest via syncFromSheet
    const syncRes = await syncFromSheet([headers, submissionRow]);
    assert.ok(syncRes.rowsCreated >= 1 || syncRes.rowsRead >= 1, 'Expected sync to read or create applicant row');

    const entity = db.prepare('SELECT * FROM entities WHERE email = ?').get(testEmail);
    assert.ok(entity, 'Applicant record was not created in network.db');
    createdEntityId = entity.id;

    assert.strictEqual(entity.name, 'Test Rider QA');
    assert.strictEqual(entity.city, 'Lexington');
    assert.strictEqual(entity.state, 'KY');
    assert.strictEqual(entity.funnel_stage, 'reach_out_application');
    assert.strictEqual(entity.funnel_color, 'PURPLE');
    assert.strictEqual(entity.review_status, 'needs_review');
    assert.strictEqual(entity.manual_lock, 0, 'New applicants must default to manual_lock = 0');

    // Step 2: Simulate admin edit in dashboard (advance stage to Terms Agreed, edit notes, set manual_lock = 1)
    const updatePayload = {
      funnel_stage: 'fully_completed',
      funnel_stage_label: 'Terms Agreed (100% Funnel)',
      funnel_progress: 100,
      agreed_terms: 1,
      had_first_call: 1,
      sent_terms: 1,
      funnel_notes: 'Spoke with creator on 11/17. Terms agreed for 2026 sponsor campaigns. Locked.',
      manual_lock: 1
    };

    const putRes = await fetch(`http://localhost:${port}/api/entities/${createdEntityId}/funnel`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(updatePayload)
    });
    assert.strictEqual(putRes.status, 200);

    const editedEntity = db.prepare('SELECT * FROM entities WHERE id = ?').get(createdEntityId);
    assert.strictEqual(editedEntity.funnel_stage, 'fully_completed');
    assert.strictEqual(editedEntity.funnel_progress, 100);
    assert.strictEqual(editedEntity.manual_lock, 1, 'Manual lock must be engaged');
    assert.ok(editedEntity.funnel_notes.includes('Terms agreed'));

    // Step 3: Re-run sync with stale data from the original Google Sheet submission
    const staleSubmissionRow = [
      '2026-11-17 10:00:00',
      'Test Rider QA Stale Name Override Attempt',
      testEmail,
      '1995-06-12',
      '859-555-0123',
      '120 Iron Works Pkwy, Lexington, 40511, USA, KY',
      'Showjumping',
      'Social Media',
      '25,000',
      '100,000',
      'Yes (25k) https://www.instagram.com/testriderqa',
      'PURPLE'
    ];

    await syncFromSheet([headers, staleSubmissionRow]);

    // Assert that the record was NOT reverted
    const preservedEntity = db.prepare('SELECT * FROM entities WHERE id = ?').get(createdEntityId);
    assert.strictEqual(preservedEntity.funnel_stage, 'fully_completed', 'Stage was reverted by sync!');
    assert.strictEqual(preservedEntity.funnel_progress, 100, 'Progress was reverted by sync!');
    assert.strictEqual(preservedEntity.manual_lock, 1, 'manual_lock was cleared by sync!');
    assert.strictEqual(preservedEntity.funnel_notes, 'Spoke with creator on 11/17. Terms agreed for 2026 sponsor campaigns. Locked.');
    assert.strictEqual(preservedEntity.name, 'Test Rider QA', 'Locked name was overwritten by stale sheet row!');

  } finally {
    // Cleanup test entity
    if (createdEntityId) {
      db.prepare('DELETE FROM social_accounts WHERE entity_id = ?').run(createdEntityId);
      db.prepare('DELETE FROM entities WHERE id = ?').run(createdEntityId);
    }
  }
});
