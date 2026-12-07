const fs = require('fs');
const path = require('path');
const db = require('./db');

const BACKUP_DIR = process.env.STREAMHORSE_BACKUP_DIR
  ? path.resolve(process.env.STREAMHORSE_BACKUP_DIR)
  : path.resolve(__dirname, '../backups');
const MAX_BACKUP_RETENTION = 10;

/**
 * Ensures the backup storage directory exists.
 */
function ensureBackupDir() {
  if (!fs.existsSync(BACKUP_DIR)) {
    fs.mkdirSync(BACKUP_DIR, { recursive: true });
  }
}

/**
 * Formats a timestamp into a safe filesystem-friendly string.
 */
function getTimestampString(date = new Date()) {
  const pad = (n) => String(n).padStart(2, '0');
  const yyyy = date.getFullYear();
  const mm = pad(date.getMonth() + 1);
  const dd = pad(date.getDate());
  const hh = pad(date.getHours());
  const min = pad(date.getMinutes());
  const ss = pad(date.getSeconds());
  const ms = String(date.getMilliseconds()).padStart(3, '0');
  return `${yyyy}${mm}${dd}_${hh}${min}${ss}_${ms}`;
}

/**
 * Enforces the rolling retention policy: retain a maximum of 10 backups.
 * Safely deletes the oldest backup(s) when more than 10 exist.
 */
function pruneRollingBackups(dir = BACKUP_DIR, maxRetain = MAX_BACKUP_RETENTION) {
  if (!fs.existsSync(dir)) return [];

  const entries = fs.readdirSync(dir, { withFileTypes: true })
    .filter(dirent => dirent.isDirectory() && dirent.name.startsWith('backup_'))
    .map(dirent => {
      const fullPath = path.join(dir, dirent.name);
      const stats = fs.statSync(fullPath);
      return {
        name: dirent.name,
        path: fullPath,
        birthtimeMs: stats.birthtimeMs || stats.mtimeMs
      };
    })
    .sort((a, b) => a.birthtimeMs - b.birthtimeMs); // Oldest first

  const deleted = [];
  while (entries.length > maxRetain) {
    const oldest = entries.shift();
    try {
      fs.rmSync(oldest.path, { recursive: true, force: true });
      deleted.push(oldest.name);
      console.log(`[backup] Rolling retention: pruned oldest backup ${oldest.name}`);

      try {
        db.prepare('DELETE FROM backup_log WHERE backup_name = ?').run(oldest.name);
      } catch (dbErr) {
        // Ignored if table doesn't have it
      }
    } catch (err) {
      console.error(`[backup] Error pruning backup ${oldest.name}:`, err.message);
    }
  }

  return deleted;
}

/**
 * Collects raw JSON scraper outputs across the cohort to preserve immutable snapshots.
 */
function collectRawScraperOutputs() {
  const accounts = db.prepare(`
    SELECT sa.*, e.name as entity_name
    FROM social_accounts sa
    JOIN entities e ON sa.entity_id = e.id
    ORDER BY e.id ASC, sa.id ASC
  `).all();

  const entities = db.prepare('SELECT * FROM entities ORDER BY id ASC').all();

  return {
    cohortSnapshotTimestamp: new Date().toISOString(),
    totalEntities: entities.length,
    totalAccounts: accounts.length,
    entities: entities.map(e => ({
      ...e,
      raw_scraper_payload: e.raw_scraper_payload ? safeJsonParse(e.raw_scraper_payload) : null
    })),
    socialAccounts: accounts
  };
}

function safeJsonParse(str) {
  try {
    return JSON.parse(str);
  } catch {
    return str;
  }
}

/**
 * Creates a cohort backup with:
 * 1. Database Dump (Primary Target): SQLite network.db snapshot
 * 2. Raw JSON Scraper Output (Source Archive): Immutable snapshot of scraped payloads
 * And applies the rolling retention policy (max 10 backups).
 */
async function createCohortBackup(options = {}) {
  ensureBackupDir();
  const timestamp = getTimestampString();
  const backupName = `backup_${timestamp}`;
  const backupFolder = path.join(BACKUP_DIR, backupName);
  fs.mkdirSync(backupFolder, { recursive: true });

  const dbSourcePath = db.dbPath || path.resolve(__dirname, '../data/network.db');
  const dbDumpFileName = 'network.db';
  const dbDumpFilePath = path.join(backupFolder, dbDumpFileName);
  const rawScraperFileName = 'raw_scraper_output.json';
  const rawScraperFilePath = path.join(backupFolder, rawScraperFileName);
  const manifestFileName = 'manifest.json';
  const manifestFilePath = path.join(backupFolder, manifestFileName);

  // 1. Flush SQLite WAL to ensure clean copy of database
  try {
    db.exec('PRAGMA wal_checkpoint(TRUNCATE);');
  } catch (walErr) {
    console.warn('[backup] WAL checkpoint warning:', walErr.message);
  }

  // 1. Database Dump (Primary Target)
  fs.copyFileSync(dbSourcePath, dbDumpFilePath);
  const dbStats = fs.statSync(dbDumpFilePath);

  // 2. Raw JSON Scraper Output (Source Archive)
  const rawData = collectRawScraperOutputs();
  fs.writeFileSync(rawScraperFilePath, JSON.stringify(rawData, null, 2), 'utf8');
  const jsonStats = fs.statSync(rawScraperFilePath);

  // 3. Backup Manifest
  const manifest = {
    id: backupName,
    createdAt: new Date().toISOString(),
    databaseDump: {
      fileName: dbDumpFileName,
      sizeBytes: dbStats.size
    },
    rawScraperOutput: {
      fileName: rawScraperFileName,
      sizeBytes: jsonStats.size,
      entityCount: rawData.totalEntities,
      accountCount: rawData.totalAccounts
    },
    totalSizeBytes: dbStats.size + jsonStats.size,
    status: 'success'
  };

  fs.writeFileSync(manifestFilePath, JSON.stringify(manifest, null, 2), 'utf8');

  // Record in SQLite backup_log table
  try {
    db.prepare(`
      INSERT INTO backup_log (backup_name, backup_dir, db_dump_file, raw_scraper_file, records_count, file_size_bytes, status)
      VALUES (?, ?, ?, ?, ?, ?, 'success')
    `).run(backupName, backupFolder, dbDumpFileName, rawScraperFileName, rawData.totalEntities, manifest.totalSizeBytes);
  } catch (logErr) {
    console.warn('[backup] Could not insert to backup_log:', logErr.message);
  }

  // 4. Enforce rolling retention policy (max 10 backups)
  const maxRetention = options.maxRetention || MAX_BACKUP_RETENTION;
  const pruned = pruneRollingBackups(BACKUP_DIR, maxRetention);

  return {
    success: true,
    backupId: backupName,
    backupFolder,
    manifest,
    pruned
  };
}

/**
 * Lists all existing backups sorted by newest first.
 */
function listBackups() {
  ensureBackupDir();
  pruneRollingBackups(BACKUP_DIR, MAX_BACKUP_RETENTION);
  const entries = fs.readdirSync(BACKUP_DIR, { withFileTypes: true })
    .filter(dirent => dirent.isDirectory() && dirent.name.startsWith('backup_'))
    .map(dirent => {
      const folderPath = path.join(BACKUP_DIR, dirent.name);
      const manifestPath = path.join(folderPath, 'manifest.json');
      let manifest = null;
      if (fs.existsSync(manifestPath)) {
        try {
          manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
        } catch {}
      }

      const stats = fs.statSync(folderPath);
      return {
        name: dirent.name,
        path: folderPath,
        createdAt: manifest?.createdAt || new Date(stats.birthtimeMs || stats.mtimeMs).toISOString(),
        manifest,
        sizeBytes: manifest?.totalSizeBytes || 0
      };
    })
    .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt)); // Newest first

  return {
    totalBackups: entries.length,
    maxRetention: MAX_BACKUP_RETENTION,
    backups: entries
  };
}

function parseUtcTimestampMs(ts) {
  if (!ts) return 0;
  const s = String(ts).trim();
  if (!s) return 0;
  // SQLite datetime('now') produces 'YYYY-MM-DD HH:MM:SS' in UTC without a 'Z' suffix
  const normalized = /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(s)
    ? s.replace(' ', 'T') + 'Z'
    : s;
  const ms = new Date(normalized).getTime();
  return Number.isFinite(ms) ? ms : 0;
}

/**
 * Merges an external network.db (e.g. from a USB drive) into the local database
 * using timestamp-based last-write-wins resolution, while strictly preserving manual locks.
 */
async function mergeExternalDatabase(externalDbPath) {
  if (!externalDbPath || !fs.existsSync(externalDbPath)) {
    throw new Error(`External database file not found at: ${externalDbPath}`);
  }

  // 1. Create a safe pre-merge cohort snapshot first
  console.log('[merge] Creating pre-merge snapshot...');
  const preMergeBackup = await createCohortBackup();

  const stats = {
    preMergeBackupId: preMergeBackup.backupId,
    entitiesInserted: 0,
    entitiesUpdated: 0,
    socialsInserted: 0,
    skippedManualLocks: 0,
    blockedInserted: 0,
    bucketsInserted: 0,
    blogsInserted: 0
  };

  const safePath = path.resolve(externalDbPath).replace(/\\/g, '/').replace(/'/g, "''");

  try {
    db.exec(`ATTACH DATABASE '${safePath}' AS external_db;`);

    // 1. Merge entities
    const extEntities = db.prepare('SELECT * FROM external_db.entities').all();
    const findLocalByName = db.prepare('SELECT * FROM main.entities WHERE LOWER(TRIM(name)) = LOWER(TRIM(?))');
    const findLocalByUrl = db.prepare('SELECT * FROM main.entities WHERE website_url IS NOT NULL AND LOWER(website_url) = LOWER(?)');
    const extToLocalEntityId = new Map();

    const updateEntityStmt = db.prepare(`
      UPDATE main.entities SET
        website_url = COALESCE(?, website_url),
        domain_authority = COALESCE(?, domain_authority),
        monthly_pageviews = COALESCE(?, monthly_pageviews),
        industry_sector = COALESCE(?, industry_sector),
        funnel_stage = COALESCE(?, funnel_stage),
        funnel_color = COALESCE(?, funnel_color),
        funnel_progress = COALESCE(?, funnel_progress),
        total_followers = COALESCE(?, total_followers),
        monthly_impressions = COALESCE(?, monthly_impressions),
        category_tag = CASE WHEN category_source != 'manual' THEN COALESCE(?, category_tag) ELSE category_tag END,
        world_tags = COALESCE(?, world_tags),
        niche_tags = COALESCE(?, niche_tags),
        updated_at = datetime('now')
      WHERE id = ?
    `);

    const insertEntityStmt = db.prepare(`
      INSERT INTO main.entities (
        name, entity_type, website_url, domain_authority, monthly_pageviews, industry_sector,
        category_tag, category_source, funnel_stage, funnel_stage_label, funnel_color,
        funnel_progress, total_followers, monthly_impressions, is_trusted_source,
        world_tags, niche_tags, horse_creator_score, date_applied, updated_at
      ) VALUES (
        ?, ?, ?, ?, ?, ?,
        ?, ?, ?, ?, ?,
        ?, ?, ?, ?,
        ?, ?, ?, ?, datetime('now')
      )
    `);

    for (const ext of extEntities) {
      let local = ext.website_url ? findLocalByUrl.get(ext.website_url.toLowerCase()) : null;
      if (!local && ext.name) {
        local = findLocalByName.get(ext.name);
      }

      if (local) {
        extToLocalEntityId.set(ext.id, local.id);
        if (local.manual_lock === 1 || local.is_locked === 1) {
          stats.skippedManualLocks++;
          continue;
        }
        const extTime = parseUtcTimestampMs(ext.updated_at);
        const localTime = parseUtcTimestampMs(local.updated_at);

        if (extTime > localTime) {
          updateEntityStmt.run(
            ext.website_url,
            ext.domain_authority,
            ext.monthly_pageviews,
            ext.industry_sector,
            ext.funnel_stage,
            ext.funnel_color,
            ext.funnel_progress,
            ext.total_followers,
            ext.monthly_impressions,
            ext.category_tag,
            ext.world_tags,
            ext.niche_tags,
            local.id
          );
          stats.entitiesUpdated++;
        }
      } else {
        const ins = insertEntityStmt.run(
          ext.name,
          ext.entity_type || 'creator',
          ext.website_url,
          ext.domain_authority,
          ext.monthly_pageviews,
          ext.industry_sector,
          ext.category_tag || 'Creator / Influencer',
          ext.category_source || 'sheet',
          ext.funnel_stage || 'reach_out_application',
          ext.funnel_stage_label || 'Reach Out - Send Application',
          ext.funnel_color || 'PURPLE',
          ext.funnel_progress ?? 10,
          ext.total_followers || 0,
          ext.monthly_impressions || 0,
          ext.is_trusted_source || 0,
          ext.world_tags,
          ext.niche_tags,
          ext.horse_creator_score,
          ext.date_applied
        );
        extToLocalEntityId.set(ext.id, ins.lastInsertRowid);
        stats.entitiesInserted++;
      }
    }

    // 1b. Merge social_accounts
    try {
      const extSocials = db.prepare('SELECT * FROM external_db.social_accounts').all();
      const findSocial = db.prepare(`
        SELECT id FROM main.social_accounts
        WHERE entity_id = ? AND platform = ? AND COALESCE(LOWER(handle), '') = COALESCE(LOWER(?), '')
      `);
      const insertSocial = db.prepare(`
        INSERT OR IGNORE INTO main.social_accounts (
          entity_id, platform, handle, sheet_handle, profile_url, current_followers,
          handle_source, follower_source, is_unreachable, unreachable_reason, last_scraped_at, last_updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, COALESCE(?, datetime('now')))
      `);
      for (const acc of extSocials) {
        const localEntityId = extToLocalEntityId.get(acc.entity_id);
        if (!localEntityId) continue;
        if (!findSocial.get(localEntityId, acc.platform, acc.handle)) {
          const r = insertSocial.run(
            localEntityId,
            acc.platform,
            acc.handle,
            acc.sheet_handle || acc.handle,
            acc.profile_url,
            acc.current_followers || 0,
            acc.handle_source || 'sheet',
            acc.follower_source || 'sheet',
            acc.is_unreachable || 0,
            acc.unreachable_reason || null,
            acc.last_scraped_at || null,
            acc.last_updated_at || null
          );
          if (r.changes > 0) stats.socialsInserted++;
        }
      }
    } catch {}

    // 2. Merge blocked_channels
    try {
      const resBlocked = db.prepare(`
        INSERT OR IGNORE INTO main.blocked_channels (platform, channel_id_or_handle, channel_name, reason)
        SELECT platform, channel_id_or_handle, channel_name, reason FROM external_db.blocked_channels
      `).run();
      stats.blockedInserted = resBlocked.changes || 0;
    } catch {}

    // 3. Merge youtube_buckets
    try {
      const resBuckets = db.prepare(`
        INSERT OR IGNORE INTO main.youtube_buckets (
          world_name, video_id, video_title, channel_id, channel_name, channel_url,
          source_type, view_count, like_count, published_at, duration_seconds,
          thumbnail_url, storyline_score, llm_observation, status, week_batch
        )
        SELECT 
          world_name, video_id, video_title, channel_id, channel_name, channel_url,
          source_type, view_count, like_count, published_at, duration_seconds,
          thumbnail_url, storyline_score, llm_observation, status, week_batch
        FROM external_db.youtube_buckets
      `).run();
      stats.bucketsInserted = resBuckets.changes || 0;
    } catch {}

    // 4. Merge generated_blogs
    try {
      const resBlogs = db.prepare(`
        INSERT OR IGNORE INTO main.generated_blogs (
          week_batch, blog_type, world_name, title, html_content, markdown_content, created_at
        )
        SELECT 
          week_batch, blog_type, world_name, title, html_content, markdown_content, created_at
        FROM external_db.generated_blogs
      `).run();
      stats.blogsInserted = resBlogs.changes || 0;
    } catch {}

  } finally {
    try {
      db.exec('DETACH DATABASE external_db;');
    } catch {}
  }

  console.log('[merge] External database merge complete:', stats);
  return {
    success: true,
    stats,
    snapshot_backup_id: stats.preMergeBackupId,
    entities_merged: stats.entitiesUpdated,
    entities_inserted: stats.entitiesInserted,
    accounts_merged: stats.socialsInserted,
    skipped_manual_locks: stats.skippedManualLocks
  };
}

module.exports = {
  BACKUP_DIR,
  MAX_BACKUP_RETENTION,
  createCohortBackup,
  pruneRollingBackups,
  listBackups,
  collectRawScraperOutputs,
  mergeExternalDatabase
};
