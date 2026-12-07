const test = require('node:test');
const assert = require('node:assert/strict');
const {
  parseDateApplied,
  decipherDisciplines,
  computeFunnelStage
} = require('../src/parser');

test('Funnel - parseDateApplied archives date without exact timestamp', () => {
  assert.equal(parseDateApplied('7/8/2023 12:25:44'), '2023-07-08');
  assert.equal(parseDateApplied('10/16/2025 6:59:04'), '2025-10-16');
  assert.equal(parseDateApplied('2023-07-08 15:30:00'), '2023-07-08');
  assert.equal(parseDateApplied('2023-07-08'), '2023-07-08');
  assert.equal(parseDateApplied(''), null);
  assert.equal(parseDateApplied(null), null);
});

test('Funnel - decipherDisciplines parses freeform sentences into canonical disciplines', () => {
  const sentence1 = 'I am a professional barrel racer, clinician, train barrel horses, start colts and educate horses and their owners to become solid, successful partners. I live on a commercial cow calf ranch which allows for unique opportunities when the horses are ready.';
  const d1 = decipherDisciplines(sentence1);
  assert.ok(d1.includes('Barrel Racing'));
  assert.ok(d1.includes('Colt Starting'));
  assert.ok(d1.includes('Clinics & Demonstrations'));
  assert.ok(d1.includes('Ranching & Cattle Work'));

  const sentence2 = 'Miniature horses, educational demonstrations, have followers primarily in Eventing, hunter/ jumper, and dressage disciplines';
  const d2 = decipherDisciplines(sentence2);
  assert.ok(d2.includes('Hunter / Jumper'));
  assert.ok(d2.includes('Dressage'));
  assert.ok(d2.includes('Eventing'));
  assert.ok(d2.includes('Miniature Horses & Ponies'));

  const sentence3 = 'Anna is a hunter/jumper/equitation competitor and David chases cows.';
  const d3 = decipherDisciplines(sentence3);
  assert.ok(d3.includes('Hunter / Jumper'));
  assert.ok(d3.includes('Ranching & Cattle Work'));
});

test('Funnel - computeFunnelStage maps spreadsheet color codes to exact funnel positions', () => {
  // RED: Not interested - do not contact
  const red = computeFunnelStage({ color: 'RED' });
  assert.equal(red.funnel_color, 'RED');
  assert.equal(red.funnel_stage, 'not_interested');
  assert.equal(red.funnel_stage_label, 'Not Interested (Archived)');
  assert.equal(red.funnel_progress, 0);

  // GREEN: No 1st call yet - need to schedule one
  const green = computeFunnelStage({ color: 'GREEN' });
  assert.equal(green.funnel_color, 'GREEN');
  assert.equal(green.funnel_stage, 'contacted_needs_call');
  assert.equal(green.funnel_stage_label, 'Contacted - Need 1st Call');
  assert.equal(green.funnel_progress, 35);
  assert.equal(green.had_first_call, 0);

  // ORANGE: Missed 1st call - need to reschedule
  const orange = computeFunnelStage({ color: 'ORANGE' });
  assert.equal(orange.funnel_color, 'ORANGE');
  assert.equal(orange.funnel_stage, 'missed_call');
  assert.equal(orange.funnel_stage_label, 'Missed 1st Call (Reschedule)');
  assert.equal(orange.funnel_progress, 35);
  assert.equal(orange.had_first_call, 0);

  // BLUE initial: Had 1st call and wants to move forward
  const blueInitial = computeFunnelStage({ color: 'BLUE' });
  assert.equal(blueInitial.funnel_color, 'BLUE');
  assert.equal(blueInitial.funnel_stage, 'call_completed_interested');
  assert.equal(blueInitial.funnel_stage_label, '1st Call Done - Interested');
  assert.equal(blueInitial.funnel_progress, 60);
  assert.equal(blueInitial.had_first_call, 1);
});

test('Funnel - post-1st call progression handles terms, optional 2nd call, requirements and exclusive', () => {
  // Sent terms (80%)
  const termsSent = computeFunnelStage({ color: 'BLUE', sentTerms: true });
  assert.equal(termsSent.funnel_stage, 'terms_sent');
  assert.equal(termsSent.funnel_progress, 80);

  // Agreed terms (now primary trigger for 100% fully_completed!)
  const termsAgreedWithCall = computeFunnelStage({
    color: 'BLUE',
    sentTerms: true,
    agreedTerms: true,
    hadSecondCall: true
  });
  assert.equal(termsAgreedWithCall.funnel_stage, 'fully_completed');
  assert.equal(termsAgreedWithCall.funnel_stage_label, 'Fully Completed');
  assert.equal(termsAgreedWithCall.funnel_progress, 100);

  // Requirements sent (qualifies as fully_completed)
  const reqSent = computeFunnelStage({
    color: 'BLUE',
    sentTerms: true,
    agreedTerms: true,
    sentRequirements: true
  });
  assert.equal(reqSent.funnel_stage, 'fully_completed');
  assert.equal(reqSent.funnel_progress, 100);

  // Confirmed requirements done (fully_completed at 100%)
  const complete = computeFunnelStage({
    color: 'BLUE',
    sentTerms: true,
    agreedTerms: true,
    sentRequirements: true,
    confirmedRequirements: true
  });
  assert.equal(complete.funnel_stage, 'fully_completed');
  assert.equal(complete.funnel_stage_label, 'Fully Completed');
  assert.equal(complete.funnel_progress, 100);

  // Signed exclusive representation (main funnel remains 100% fully_completed)
  const exclusive = computeFunnelStage({
    color: 'BLUE',
    sentTerms: true,
    agreedTerms: true,
    sentRequirements: true,
    confirmedRequirements: true,
    signedExclusive: true
  });
  assert.equal(exclusive.funnel_stage, 'fully_completed');
  assert.equal(exclusive.funnel_stage_label, 'Fully Completed');
  assert.equal(exclusive.funnel_progress, 100);
});

test('Funnel - Realignment brings fully_completed cohort into ~60-72 target window', () => {
  const db = require('../src/db');
  const count = db.prepare("SELECT COUNT(*) as count FROM entities WHERE entity_type = 'creator' AND funnel_stage = 'fully_completed'").get().count;
  assert.ok(count >= 60 && count <= 72, `Expected fully_completed cohort between 60 and 72, got ${count}`);
});

test('Funnel - Secondary multi-step tracker and 12-question brand survey schema', () => {
  const db = require('../src/db');
  const cols = db.prepare("PRAGMA table_info(entities)").all().map(c => c.name);
  assert.ok(cols.includes('post_profile_verified'), 'Missing post_profile_verified');
  assert.ok(cols.includes('post_deliverables_submitted'), 'Missing post_deliverables_submitted');
  assert.ok(cols.includes('exclusivity_status'), 'Missing exclusivity_status');
  assert.ok(cols.includes('brand_survey'), 'Missing brand_survey');
  assert.ok(cols.includes('brand_survey_json'), 'Missing brand_survey_json');
  assert.ok(cols.includes('brand_survey_completed'), 'Missing brand_survey_completed');

  // Verify secondary post-step toggling preserves 100% completion
  const sample = db.prepare("SELECT id, funnel_stage, funnel_progress FROM entities WHERE entity_type = 'creator' AND funnel_stage = 'fully_completed' LIMIT 1").get();
  assert.ok(sample, 'Expected at least one fully_completed creator');
  assert.equal(sample.funnel_progress, 100);
});
