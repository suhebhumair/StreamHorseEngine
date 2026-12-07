const { test, after } = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');

const tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'streamhorse-backup-test-'));
const tempDbPath = path.join(tempRoot, 'network.db');
const tempBackupDir = path.join(tempRoot, 'backups');
const sourceDbPath = path.resolve(__dirname, '../data/network.db');
if (fs.existsSync(sourceDbPath)) {
  fs.copyFileSync(sourceDbPath, tempDbPath);
}
process.env.STREAMHORSE_DB_PATH = tempDbPath;
process.env.STREAMHORSE_BACKUP_DIR = tempBackupDir;

const db = require('../src/db');
const {
  createCohortBackup,
  listBackups,
  pruneRollingBackups,
  BACKUP_DIR,
  MAX_BACKUP_RETENTION
} = require('../src/backup');

after(() => {
  try { db.close(); } catch (_) {}
  fs.rmSync(tempRoot, { recursive: true, force: true });
});

test('Automated Backups - Generates Database Dump, Raw JSON Scraper Output, and Manifest', async () => {
  const result = await createCohortBackup();
  assert.strictEqual(result.success, true);
  assert(result.backupId, 'Backup ID generated');
  assert(fs.existsSync(result.backupFolder), 'Backup folder exists');

  const dbDumpPath = path.join(result.backupFolder, 'network.db');
  const rawScraperPath = path.join(result.backupFolder, 'raw_scraper_output.json');
  const manifestPath = path.join(result.backupFolder, 'manifest.json');

  assert(fs.existsSync(dbDumpPath), 'Primary target: Database dump (network.db) must exist');
  assert(fs.statSync(dbDumpPath).size > 0, 'Database dump must have non-zero size');

  assert(fs.existsSync(rawScraperPath), 'Source archive: Raw JSON scraper output must exist');
  assert(fs.statSync(rawScraperPath).size > 0, 'Raw JSON scraper output must have non-zero size');

  const rawJson = JSON.parse(fs.readFileSync(rawScraperPath, 'utf8'));
  assert(rawJson.cohortSnapshotTimestamp, 'Must contain snapshot timestamp');
  assert(Array.isArray(rawJson.entities), 'Must contain entities array');
  assert(Array.isArray(rawJson.socialAccounts), 'Must contain socialAccounts array');

  assert(fs.existsSync(manifestPath), 'Backup manifest must exist');
  const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
  assert.strictEqual(manifest.status, 'success');
  assert.strictEqual(manifest.databaseDump.fileName, 'network.db');
  assert.strictEqual(manifest.rawScraperOutput.fileName, 'raw_scraper_output.json');
});

test('Rolling Retention Policy - Retains a maximum of 10 backups and deletes oldest', () => {
  const testDir = path.join(tempRoot, 'backups_test_retention');
  if (fs.existsSync(testDir)) {
    fs.rmSync(testDir, { recursive: true, force: true });
  }
  fs.mkdirSync(testDir, { recursive: true });

  // Create 12 mock backup folders with staggered timestamps
  const createdNames = [];
  for (let i = 1; i <= 12; i++) {
    const pad = String(i).padStart(2, '0');
    const folderName = `backup_20261001_1200${pad}_000`;
    const folderPath = path.join(testDir, folderName);
    fs.mkdirSync(folderPath);
    fs.writeFileSync(path.join(folderPath, 'dummy.txt'), `Backup ${i}`);
    // Adjust file mtime/birthtime to simulate chronological order
    const mockTime = new Date(2026, 9, 1, 12, i, 0);
    fs.utimesSync(folderPath, mockTime, mockTime);
    createdNames.push(folderName);
  }

  // Pre-condition: 12 backups exist
  const beforeEntries = fs.readdirSync(testDir).filter(n => n.startsWith('backup_'));
  assert.strictEqual(beforeEntries.length, 12, '12 backups initially exist');

  // Run rolling retention pruning (max 10)
  const pruned = pruneRollingBackups(testDir, 10);

  // Assertions
  assert.strictEqual(pruned.length, 2, 'Exactly 2 oldest backups must be deleted');
  assert.strictEqual(pruned[0], createdNames[0], 'Oldest backup (1) deleted');
  assert.strictEqual(pruned[1], createdNames[1], 'Second oldest backup (2) deleted');

  // Verify exactly 10 backups remain
  const remaining = fs.readdirSync(testDir).filter(n => n.startsWith('backup_'));
  assert.strictEqual(remaining.length, 10, 'Exactly 10 backups must remain after rolling retention');

  // Clean up test directory
  fs.rmSync(testDir, { recursive: true, force: true });
});

test('List Backups API - Returns sorted backups list and retention limits', () => {
  const list = listBackups();
  assert(typeof list.totalBackups === 'number');
  assert.strictEqual(list.maxRetention, 10);
  assert(Array.isArray(list.backups));
  assert(list.totalBackups <= 10, 'Total backups must not exceed retention maximum');
});
