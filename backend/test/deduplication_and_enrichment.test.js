const { test, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');

const tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'streamhorse-dedup-test-'));
const tempDbPath = path.join(tempRoot, 'network.db');
const tempBackupDir = path.join(tempRoot, 'backups');
const sourceDbPath = path.resolve(__dirname, '../data/network.db');
if (fs.existsSync(sourceDbPath)) {
  fs.copyFileSync(sourceDbPath, tempDbPath);
}
process.env.STREAMHORSE_DB_PATH = tempDbPath;
process.env.STREAMHORSE_BACKUP_DIR = tempBackupDir;

const db = require('../src/db');

after(() => {
  try { db.close(); } catch (_) {}
  fs.rmSync(tempRoot, { recursive: true, force: true });
});
const {
  normalizeDomainKey,
  normalizeEmailKey,
  normalizeHandleKey,
  normalizeNameKey,
  scoreEntityForPrimary,
  UnionFind,
  runDeduplication
} = require('../src/deduplicate');
const {
  parseDomainFromEmail,
  inferBusinessNameFromDomain,
  inferIndustrySector,
  checkDefunctEvidence,
  enrichSpecialistRecord,
  ingestSpecialistList
} = require('../src/enrich_emails');

test('Task 1: Canonical Fingerprinting Keys for Deduplication', () => {
  // Website Domain Key
  assert.equal(normalizeDomainKey('https://www.blueridgeequinedentistry.com/about-us'), 'blueridgeequinedentistry.com');
  assert.equal(normalizeDomainKey('http://coastal-farriers.org/'), 'coastal-farriers.org');
  assert.equal(normalizeDomainKey('https://linktr.ee/myhorses'), null, 'Generic platforms should not be used as unique domain keys');
  assert.equal(normalizeDomainKey('https://www.facebook.com/pages/horsecare'), null, 'Facebook should not be used as domain key');
  assert.equal(normalizeDomainKey('nan'), null);

  // Email Key
  assert.equal(normalizeEmailKey('  Info@BlueRidgeEquineDentistry.com  '), 'info@blueridgeequinedentistry.com');
  assert.equal(normalizeEmailKey('notanemail'), null);
  assert.equal(normalizeEmailKey('nan'), null);

  // Social Handle Key
  assert.equal(normalizeHandleKey('instagram', '@celinepaolini/'), 'instagram:celinepaolini');
  assert.equal(normalizeHandleKey('facebook', 'https://www.facebook.com/montyroberts'), 'facebook:montyroberts');
  assert.equal(normalizeHandleKey('facebook', 'www.facebook'), null, 'Generic facebook URL fragment must be rejected');
  assert.equal(normalizeHandleKey('youtube', 'nan'), null);

  // Normalized Name Key
  assert.equal(normalizeNameKey('Blue Ridge Equine Dentistry, LLC', 'partner'), 'partner:blueridgeequinedentistry');
  assert.equal(normalizeNameKey('Joanne Y. Pierce', 'creator'), 'creator:joanneypierce');
  assert.equal(normalizeNameKey('AJ', 'creator'), null, 'Names under 4 chars should not generate standalone match keys');
});

test('Task 1: Union-Find Disjoint Set Clusters Connected Duplicates', () => {
  const uf = new UnionFind();
  uf.find(1);
  uf.find(2);
  uf.find(3);
  uf.find(4);

  // 1 and 2 share an email
  uf.union(1, 2);
  // 2 and 3 share a social account
  uf.union(2, 3);

  assert.equal(uf.find(1), uf.find(3), 'Transitive matching should cluster 1, 2, and 3 into the same entity set');
  assert.notEqual(uf.find(1), uf.find(4), 'Independent entity 4 should remain in separate set');
});

test('Task 1: Primary Entity Scoring Prioritizes Manual Locks & Funnel Progress', () => {
  const manualEntity = { id: 10, category_source: 'manual', funnel_progress: 35 };
  const autoEntity = { id: 11, category_source: 'auto_corrected', funnel_progress: 100, agreed_terms: 1 };
  
  const scoreManual = scoreEntityForPrimary(manualEntity, []);
  const scoreAuto = scoreEntityForPrimary(autoEntity, []);
  assert.ok(scoreManual > scoreAuto, 'Manual override lock has highest retention priority');

  const completedCreator = { id: 20, category_source: 'auto_corrected', funnel_progress: 100, agreed_terms: 1 };
  const earlyCreator = { id: 21, category_source: 'auto_corrected', funnel_progress: 35 };
  assert.ok(
    scoreEntityForPrimary(completedCreator, []) > scoreEntityForPrimary(earlyCreator, []),
    'Higher funnel progress & terms agreement should win as primary'
  );
});

test('Task 1 & Task 3: Deduplication Run Preserves Completed Cohort and Leaves 0 Duplicate Clusters', async () => {
  const summary = await runDeduplication({ skipBackup: false });
  assert.equal(summary.success, true);
  assert.ok(summary.completedCohortCount >= 60 && summary.completedCohortCount <= 72, 'Completed cohort must remain in target window');

  // Verify database schema columns for Task 3
  const entityCols = db.prepare('PRAGMA table_info(entities)').all().map(c => c.name);
  assert.ok(entityCols.includes('business_status'), 'business_status column must exist');
  assert.ok(entityCols.includes('defunct_reason'), 'defunct_reason column must exist');

  // Rerun should find 0 duplicates (idempotency)
  const rerun = await runDeduplication({ skipBackup: true });
  assert.equal(rerun.duplicatesMerged, 0, 'Subsequent deduplication run should find 0 duplicates');
  assert.equal(rerun.finalEntityCount, summary.finalEntityCount);
});

test('Task 2: Reverse-Email Domain Parsing & Generic Provider Guard', () => {
  // Custom Business Domain
  const custom = parseDomainFromEmail('info@blueridgeequinedentistry.com');
  assert.equal(custom.isGeneric, false);
  assert.equal(custom.domain, 'blueridgeequinedentistry.com');
  assert.equal(custom.localPart, 'info');

  // Generic Email Providers (Must NEVER become website_url)
  const genericGmail = parseDomainFromEmail('dr.smith@gmail.com');
  assert.equal(genericGmail.isGeneric, true);
  assert.equal(genericGmail.domain, 'gmail.com');

  const genericYahoo = parseDomainFromEmail('farrier_mike@yahoo.com');
  assert.equal(genericYahoo.isGeneric, true);

  const genericIcloud = parseDomainFromEmail('equinetherapy@icloud.com');
  assert.equal(genericIcloud.isGeneric, true);
});

test('Task 2: Specialist Name Inference & Sector Tagging', () => {
  assert.equal(inferBusinessNameFromDomain('blueridgeequinedentistry.com'), 'Blue Ridge Equine Dentistry');
  assert.equal(inferBusinessNameFromDomain('coastal-equine-farriers.com'), 'Coastal Equine Farriers');
  assert.equal(inferBusinessNameFromDomain('valleyvetclinic.org'), 'Valley Vet Clinic');

  assert.equal(inferIndustrySector('blueridgeequinedentistry.com'), 'Equine Dentistry');
  assert.equal(inferIndustrySector('hoofcare-farrier.com'), 'Farriery');
  assert.equal(inferIndustrySector('equinevetclinic.org'), 'Veterinary');
  assert.equal(inferIndustrySector('equine-chiro-and-massage.com'), 'Equine Therapy & Rehabilitation');
  assert.equal(inferIndustrySector('custom-saddles.com'), 'Saddlery & Tack');
  assert.equal(inferIndustrySector('equine-nutrition-supplements.com'), 'Equine Nutrition');
});

test('Task 2: Reverse-Email Record Enrichment Without Crawl', async () => {
  // Custom domain specialist
  const customRes = await enrichSpecialistRecord(
    { email: 'appointments@blueridgeequinedentistry.com' },
    { crawl: false }
  );
  assert.equal(customRes.name, 'Blue Ridge Equine Dentistry');
  assert.equal(customRes.website_url, 'https://blueridgeequinedentistry.com');
  assert.equal(customRes.industry_sector, 'Equine Dentistry');
  assert.equal(customRes.business_status, 'active');

  // Generic email provider specialist
  const genericRes = await enrichSpecialistRecord(
    { email: 'dr.sarah.jenkins@gmail.com' },
    { crawl: false }
  );
  assert.equal(genericRes.name, 'Dr Sarah Jenkins');
  assert.equal(genericRes.website_url, null, 'Generic email providers must NEVER set website_url to gmail.com');
  assert.equal(genericRes.business_status, 'active');
});

test('Task 3: Ultra-Conservative Defunct Business Criteria', () => {
  // Explicit permanent closure
  const closedHtml1 = '<html><body><h1>NOTICE: We are permanently closed.</h1></body></html>';
  const check1 = checkDefunctEvidence(closedHtml1);
  assert.equal(check1.isDefunct, true);
  assert.ok(check1.reason.includes('permanently closed'));

  const closedHtml2 = '<html><body><p>We have closed our doors permanently after 30 years.</p></body></html>';
  const check2 = checkDefunctEvidence(closedHtml2);
  assert.equal(check2.isDefunct, true);

  // Active or normal pages
  const activeHtml = '<html><body><h1>Welcome to Blue Ridge Equine Dentistry</h1><p>Call us at 555-1234 to book.</p></body></html>';
  const check3 = checkDefunctEvidence(activeHtml);
  assert.equal(check3.isDefunct, false);

  // Script tags with false positive keywords should be ignored
  const scriptHtml = '<html><head><script>var isClosed = false; function permanentlyClosed() {}</script></head><body><h1>Open Today</h1></body></html>';
  const check4 = checkDefunctEvidence(scriptHtml);
  assert.equal(check4.isDefunct, false);
});
