const { DatabaseSync } = require('node:sqlite');
const path = require('path');
const fs = require('fs');

try {
  if (typeof process.loadEnvFile === 'function') {
    const envPath = path.resolve(__dirname, '../.env');
    if (fs.existsSync(envPath)) process.loadEnvFile(envPath);
  }
} catch {}

const defaultDbDir = path.resolve(__dirname, '../data');
const dbPath = process.env.STREAMHORSE_DB_PATH
  ? path.resolve(process.env.STREAMHORSE_DB_PATH)
  : path.resolve(defaultDbDir, 'network.db');
const dbDir = path.dirname(dbPath);
if (!fs.existsSync(dbDir)) fs.mkdirSync(dbDir, { recursive: true });

const db = new DatabaseSync(dbPath);
db.dbPath = dbPath;
module.exports = db;

// Enable WAL mode, memory temp store, page cache, and a 5-second busy timeout
try {
  db.exec('PRAGMA journal_mode = WAL;');
  db.exec('PRAGMA busy_timeout = 5000;');
  db.exec('PRAGMA synchronous = NORMAL;');
  db.exec('PRAGMA temp_store = MEMORY;');
  db.exec('PRAGMA cache_size = -16000;');
  db.exec('PRAGMA mmap_size = 67108864;');
} catch {}

db.exec(`
  CREATE TABLE IF NOT EXISTS entities (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    source_row_number INTEGER,
    entity_type TEXT NOT NULL DEFAULT 'creator',
    name TEXT NOT NULL,
    email TEXT,
    phone TEXT,
    date_of_birth_or_formation TEXT,
    address_raw TEXT,
    city TEXT,
    state TEXT,
    state_region TEXT,
    country TEXT,
    disciplines TEXT,
    sheet_disciplines TEXT,
    disciplines_source TEXT DEFAULT 'auto',
    category_tag TEXT DEFAULT 'Creator / Influencer',
    category_source TEXT DEFAULT 'auto_corrected',
    content_mediums TEXT,
    gender TEXT,
    ethnicity TEXT,
    partnership_status TEXT DEFAULT 'applied',
    source_sheet TEXT DEFAULT 'Form Responses 1',
    sync_state TEXT DEFAULT 'scraped_from_sheet',
    is_locked INTEGER DEFAULT 0,
    manual_lock INTEGER DEFAULT 0,
    locked_fields TEXT DEFAULT NULL,
    review_status TEXT DEFAULT 'needs_review',
    livestream_url TEXT,
    timezone TEXT,
    start_date TEXT,
    health_status TEXT DEFAULT 'healthy',
    health_issue TEXT,
    raw_scraper_payload TEXT,
    date_applied TEXT,
    funnel_color TEXT DEFAULT 'NONE',
    funnel_status_text TEXT,
    had_first_call INTEGER DEFAULT 0,
    sent_terms INTEGER DEFAULT 0,
    agreed_terms INTEGER DEFAULT 0,
    agreed_terms_raw TEXT,
    had_second_call INTEGER DEFAULT 0,
    sent_requirements INTEGER DEFAULT 0,
    confirmed_requirements INTEGER DEFAULT 0,
    signed_exclusive INTEGER DEFAULT 0,
    funnel_stage TEXT DEFAULT 'just_applied',
    funnel_stage_label TEXT DEFAULT 'Just Applied',
    funnel_progress INTEGER DEFAULT 10,
    funnel_notes TEXT,
    funnel_updated_at TEXT,
    website_url TEXT DEFAULT NULL,
    domain_authority INTEGER DEFAULT NULL,
    monthly_pageviews INTEGER DEFAULT NULL,
    industry_sector TEXT DEFAULT NULL,
    is_trusted_source INTEGER DEFAULT 0,
    world_tags TEXT DEFAULT NULL,
    niche_tags TEXT DEFAULT NULL,
    horse_creator_score INTEGER DEFAULT NULL,
    post_profile_verified INTEGER DEFAULT 0,
    post_deliverables_submitted INTEGER DEFAULT 0,
    exclusivity_status TEXT DEFAULT 'none',
    brand_survey TEXT DEFAULT NULL,
    brand_survey_json TEXT DEFAULT NULL,
    brand_survey_completed INTEGER DEFAULT 0,
    business_status TEXT DEFAULT 'active',
    defunct_reason TEXT DEFAULT NULL,
    total_followers INTEGER DEFAULT 0,
    monthly_impressions INTEGER DEFAULT 10000,
    updated_at TEXT DEFAULT NULL,
    first_synced_at TEXT DEFAULT (datetime('now')),
    last_synced_at TEXT DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS social_accounts (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    entity_id INTEGER NOT NULL REFERENCES entities(id) ON DELETE CASCADE,
    platform TEXT NOT NULL,
    handle TEXT,
    sheet_handle TEXT,
    profile_url TEXT,
    current_followers INTEGER DEFAULT 0,
    is_api_authorized INTEGER DEFAULT 0,
    handle_source TEXT DEFAULT 'sheet',
    follower_source TEXT DEFAULT 'sheet',
    is_unreachable INTEGER DEFAULT 0,
    unreachable_reason TEXT,
    proof_type TEXT,
    last_scraped_at TEXT,
    last_updated_at TEXT DEFAULT (datetime('now')),
    updated_at TEXT DEFAULT NULL,
    UNIQUE(entity_id, platform, handle)
  );

  CREATE TABLE IF NOT EXISTS sync_log (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    started_at TEXT DEFAULT (datetime('now')),
    finished_at TEXT,
    rows_read INTEGER DEFAULT 0,
    rows_created INTEGER DEFAULT 0,
    rows_updated INTEGER DEFAULT 0,
    status TEXT,
    error_message TEXT
  );

  CREATE TABLE IF NOT EXISTS backup_log (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    backup_name TEXT NOT NULL,
    backup_dir TEXT,
    db_dump_file TEXT,
    raw_scraper_file TEXT,
    records_count INTEGER DEFAULT 0,
    file_size_bytes INTEGER DEFAULT 0,
    status TEXT DEFAULT 'success',
    created_at TEXT DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS cohort_enrichment_runs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    started_at TEXT DEFAULT (datetime('now')),
    finished_at TEXT,
    status TEXT,
    summary_json TEXT
  );

  CREATE TABLE IF NOT EXISTS oauth_connections (
    platform TEXT PRIMARY KEY,
    account_name TEXT,
    external_account_id TEXT,
    access_token TEXT,
    refresh_token TEXT,
    scopes TEXT,
    expires_at TEXT,
    status TEXT DEFAULT 'disconnected',
    last_error TEXT,
    last_synced_at TEXT,
    updated_at TEXT DEFAULT CURRENT_TIMESTAMP
  );

  CREATE TABLE IF NOT EXISTS oo_analytics_snapshots (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    platform TEXT NOT NULL,
    snapshot_date TEXT NOT NULL,
    followers INTEGER DEFAULT 0,
    impressions INTEGER DEFAULT 0,
    reach INTEGER DEFAULT 0,
    engagements INTEGER DEFAULT 0,
    profile_views INTEGER DEFAULT 0,
    age_35_44_count INTEGER DEFAULT 0,
    age_breakdown_json TEXT,
    gender_breakdown_json TEXT,
    top_locations_json TEXT,
    b2b_demographics_json TEXT,
    raw_metrics_json TEXT,
    created_at TEXT DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(platform, snapshot_date)
  );

  CREATE INDEX IF NOT EXISTS idx_social_accounts_entity_id ON social_accounts(entity_id);
  CREATE INDEX IF NOT EXISTS idx_entities_type_partner ON entities(entity_type, partnership_status);
  CREATE INDEX IF NOT EXISTS idx_entities_funnel_stage ON entities(funnel_stage);
  CREATE INDEX IF NOT EXISTS idx_entities_total_followers ON entities(total_followers DESC);
  CREATE INDEX IF NOT EXISTS idx_oo_snapshots_platform_date ON oo_analytics_snapshots(platform, snapshot_date DESC);
`);

function ensureColumn(table, column, definition) {
  const cols = db.prepare('PRAGMA table_info(' + table + ')').all();
  if (!cols.some((c) => c.name === column)) {
    db.exec('ALTER TABLE ' + table + ' ADD COLUMN ' + column + ' ' + definition);
  }
}

ensureColumn('entities', 'sheet_disciplines', 'TEXT');
ensureColumn('entities', 'disciplines_source', "TEXT DEFAULT 'auto'");
ensureColumn('entities', 'source_sheet', "TEXT DEFAULT 'Form Responses 1'");
ensureColumn('entities', 'sync_state', "TEXT DEFAULT 'scraped_from_sheet'");
ensureColumn('entities', 'is_locked', 'INTEGER DEFAULT 0');
ensureColumn('entities', 'review_status', "TEXT DEFAULT 'needs_review'");
ensureColumn('entities', 'livestream_url', 'TEXT');
ensureColumn('entities', 'timezone', 'TEXT');
ensureColumn('entities', 'start_date', 'TEXT');
ensureColumn('entities', 'health_status', "TEXT DEFAULT 'healthy'");
ensureColumn('entities', 'health_issue', 'TEXT');
ensureColumn('entities', 'raw_scraper_payload', 'TEXT');

ensureColumn('social_accounts', 'is_api_authorized', 'INTEGER DEFAULT 0');
ensureColumn('social_accounts', 'follower_source', "TEXT DEFAULT 'sheet'");
ensureColumn('social_accounts', 'last_scraped_at', 'TEXT');
ensureColumn('social_accounts', 'is_unreachable', 'INTEGER DEFAULT 0');
ensureColumn('social_accounts', 'unreachable_reason', 'TEXT');
ensureColumn('social_accounts', 'proof_type', 'TEXT');
ensureColumn('social_accounts', 'status', "TEXT DEFAULT 'active'");

ensureColumn('oauth_connections', 'scopes', 'TEXT');
ensureColumn('oauth_connections', 'last_error', 'TEXT');
ensureColumn('oauth_connections', 'updated_at', 'TEXT DEFAULT NULL');

ensureColumn('oo_analytics_snapshots', 'profile_views', 'INTEGER DEFAULT 0');
ensureColumn('oo_analytics_snapshots', 'created_at', 'TEXT DEFAULT NULL');

function migrateSocialAccountsConstraint() {
  const indices = db.prepare("PRAGMA index_list('social_accounts')").all();
  let needsMigration = false;
  for (const idx of indices) {
    if (idx.unique) {
      const info = db.prepare(`PRAGMA index_info('${idx.name}')`).all();
      const colNames = info.map((c) => c.name);
      if (colNames.length === 2 && colNames.includes('entity_id') && colNames.includes('platform')) {
        needsMigration = true;
        break;
      }
    }
  }

  if (needsMigration) {
    db.exec(`
      PRAGMA foreign_keys = OFF;
      CREATE TABLE IF NOT EXISTS social_accounts_new (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        entity_id INTEGER NOT NULL REFERENCES entities(id) ON DELETE CASCADE,
        platform TEXT NOT NULL,
        handle TEXT,
        profile_url TEXT,
        current_followers INTEGER DEFAULT 0,
        is_api_authorized INTEGER DEFAULT 0,
        follower_source TEXT DEFAULT 'sheet',
        last_scraped_at TEXT,
        last_updated_at TEXT DEFAULT (datetime('now')),
        UNIQUE(entity_id, platform, handle)
      );

      INSERT OR IGNORE INTO social_accounts_new (
        id, entity_id, platform, handle, profile_url, current_followers, is_api_authorized, follower_source, last_scraped_at, last_updated_at
      )
      SELECT id, entity_id, platform, handle, profile_url, current_followers, is_api_authorized, follower_source, last_scraped_at, last_updated_at
      FROM social_accounts;

      DROP TABLE social_accounts;
      ALTER TABLE social_accounts_new RENAME TO social_accounts;
      PRAGMA foreign_keys = ON;
    `);
  }
}

function migrateSocialAccountsProvenance() {
  const columns = db.prepare("PRAGMA table_info(social_accounts)").all().map(c => c.name);
  if (!columns.includes('handle_source')) {
    db.exec("ALTER TABLE social_accounts ADD COLUMN handle_source TEXT DEFAULT 'sheet'");
  }
  if (!columns.includes('sheet_handle')) {
    db.exec("ALTER TABLE social_accounts ADD COLUMN sheet_handle TEXT");
    db.exec("UPDATE social_accounts SET sheet_handle = handle WHERE sheet_handle IS NULL");
  }

  // De-duplicate any multiple NULL/empty handle rows per entity + platform
  db.exec(`
    DELETE FROM social_accounts
    WHERE id NOT IN (
      SELECT MAX(id)
      FROM social_accounts
      GROUP BY entity_id, platform, COALESCE(handle, '')
    );
  `);
}

function migrateEntityCategorySource() {
  const columns = db.prepare("PRAGMA table_info(entities)").all().map(c => c.name);
  if (!columns.includes('category_source')) {
    db.exec("ALTER TABLE entities ADD COLUMN category_source TEXT DEFAULT 'auto_corrected'");
  }
}

function migrateFunnelSchema() {
  ensureColumn('entities', 'date_applied', 'TEXT');
  ensureColumn('entities', 'funnel_color', "TEXT DEFAULT 'NONE'");
  ensureColumn('entities', 'funnel_status_text', 'TEXT');
  ensureColumn('entities', 'had_first_call', 'INTEGER DEFAULT 0');
  ensureColumn('entities', 'sent_terms', 'INTEGER DEFAULT 0');
  ensureColumn('entities', 'agreed_terms', 'INTEGER DEFAULT 0');
  ensureColumn('entities', 'agreed_terms_raw', 'TEXT');
  ensureColumn('entities', 'had_second_call', 'INTEGER DEFAULT 0');
  ensureColumn('entities', 'sent_requirements', 'INTEGER DEFAULT 0');
  ensureColumn('entities', 'confirmed_requirements', 'INTEGER DEFAULT 0');
  ensureColumn('entities', 'signed_exclusive', 'INTEGER DEFAULT 0');
  ensureColumn('entities', 'funnel_stage', "TEXT DEFAULT 'just_applied'");
  ensureColumn('entities', 'funnel_stage_label', "TEXT DEFAULT 'Just Applied'");
  ensureColumn('entities', 'funnel_progress', 'INTEGER DEFAULT 10');
  ensureColumn('entities', 'funnel_notes', 'TEXT');
  ensureColumn('entities', 'funnel_updated_at', 'TEXT');
}

function fixFunnelAndPartnerData() {
  // 1. Ensure Legacy Partners are marked as distinct collaborative partners, NOT in creator funnel and NOT signed exclusive
  db.exec(`
    UPDATE entities
    SET
      funnel_stage = 'legacy_partner',
      funnel_stage_label = 'Legacy Partner',
      funnel_progress = NULL,
      funnel_color = 'NONE',
      funnel_status_text = 'Legacy Partner / Brand Collaboration',
      had_first_call = 0,
      sent_terms = 0,
      agreed_terms = 0,
      had_second_call = 0,
      sent_requirements = 0,
      confirmed_requirements = 0,
      signed_exclusive = 0,
      date_applied = NULL
    WHERE entity_type = 'partner';
  `);

  // 2. Creators who completed all requirements are "Fully Completed" at 100%
  db.exec(`
    UPDATE entities
    SET
      funnel_stage = 'fully_completed',
      funnel_stage_label = 'Fully Completed',
      funnel_progress = 100
    WHERE entity_type = 'creator'
      AND confirmed_requirements = 1
      AND (signed_exclusive = 0 OR signed_exclusive IS NULL);
  `);

  // 3. Creators with signed exclusive have clean label 'Signed Exclusive'
  db.exec(`
    UPDATE entities
    SET
      funnel_stage = 'signed_exclusive',
      funnel_stage_label = 'Signed Exclusive',
      funnel_progress = 100
    WHERE entity_type = 'creator'
      AND signed_exclusive = 1;
  `);
}

function migrateBusinessAndCurationSchema() {
  ensureColumn('entities', 'website_url', 'TEXT DEFAULT NULL');
  ensureColumn('entities', 'domain_authority', 'INTEGER DEFAULT NULL');
  ensureColumn('entities', 'monthly_pageviews', 'INTEGER DEFAULT NULL');
  ensureColumn('entities', 'industry_sector', 'TEXT DEFAULT NULL');
  ensureColumn('entities', 'is_trusted_source', 'INTEGER DEFAULT 0');
  ensureColumn('entities', 'world_tags', 'TEXT DEFAULT NULL');
  ensureColumn('entities', 'niche_tags', 'TEXT DEFAULT NULL');
  ensureColumn('entities', 'horse_creator_score', 'INTEGER DEFAULT NULL');
  ensureColumn('entities', 'updated_at', 'TEXT DEFAULT NULL');
  ensureColumn('entities', 'city', 'TEXT DEFAULT NULL');
  ensureColumn('entities', 'state_region', 'TEXT DEFAULT NULL');
  ensureColumn('entities', 'manual_lock', 'INTEGER DEFAULT 0');
  ensureColumn('entities', 'locked_fields', 'TEXT DEFAULT NULL');
  ensureColumn('social_accounts', 'updated_at', 'TEXT DEFAULT NULL');

  // Set existing updated_at to now if null
  try {
    db.exec(`UPDATE entities SET updated_at = datetime('now') WHERE updated_at IS NULL;`);
    db.exec(`UPDATE social_accounts SET updated_at = datetime('now') WHERE updated_at IS NULL;`);
    db.exec(`UPDATE entities SET manual_lock = is_locked WHERE is_locked IS NOT NULL AND (manual_lock = 0 OR manual_lock IS NULL);`);
    db.exec(`UPDATE entities SET state_region = state WHERE state_region IS NULL AND state IS NOT NULL;`);
  } catch {}

  db.exec(`
    CREATE TABLE IF NOT EXISTS social_enrichment_audit (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      entity_id INTEGER NOT NULL,
      platform TEXT NOT NULL,
      handle TEXT NOT NULL,
      profile_url TEXT,
      confidence TEXT DEFAULT 'high',
      source_url TEXT,
      followers INTEGER DEFAULT 0,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS suggested_social_links (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      entity_id INTEGER NOT NULL,
      platform TEXT NOT NULL,
      suggested_handle TEXT NOT NULL,
      suggested_url TEXT,
      confidence TEXT DEFAULT 'low',
      status TEXT DEFAULT 'pending',
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS discovered_creators (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      primary_platform TEXT NOT NULL,
      handle TEXT NOT NULL,
      channel_id TEXT,
      profile_url TEXT,
      followers INTEGER DEFAULT 0,
      total_posts INTEGER DEFAULT 0,
      world_name TEXT DEFAULT 'Life',
      category_tag TEXT DEFAULT 'Creator / Influencer',
      niche_tags TEXT,
      bio TEXT,
      platforms_json TEXT,
      score INTEGER DEFAULT 0,
      status TEXT DEFAULT 'pending_review',
      approved_entity_id INTEGER,
      discovered_at TEXT DEFAULT (datetime('now')),
      reviewed_at TEXT
    );
    CREATE UNIQUE INDEX IF NOT EXISTS idx_discovered_platform_handle
      ON discovered_creators(primary_platform, LOWER(TRIM(handle)));
    CREATE TABLE IF NOT EXISTS blocked_channels (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      platform TEXT NOT NULL,
      channel_id_or_handle TEXT NOT NULL UNIQUE,
      channel_name TEXT,
      reason TEXT DEFAULT 'Permanent Blocklist',
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS youtube_buckets (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      world_name TEXT NOT NULL,
      video_id TEXT NOT NULL UNIQUE,
      video_title TEXT NOT NULL,
      channel_id TEXT NOT NULL,
      channel_name TEXT NOT NULL,
      channel_url TEXT,
      source_type TEXT NOT NULL,
      view_count INTEGER DEFAULT 0,
      like_count INTEGER DEFAULT 0,
      published_at TEXT,
      duration_seconds INTEGER DEFAULT 0,
      thumbnail_url TEXT,
      storyline_score INTEGER DEFAULT 0,
      llm_observation TEXT,
      video_description TEXT,
      status TEXT DEFAULT 'queued',
      week_batch TEXT NOT NULL,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS generated_blogs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      week_batch TEXT NOT NULL,
      blog_type TEXT NOT NULL,
      world_name TEXT,
      title TEXT NOT NULL,
      html_content TEXT NOT NULL,
      markdown_content TEXT NOT NULL,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS livestreams (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      stream_id TEXT UNIQUE,
      title TEXT NOT NULL,
      channel_or_organizer TEXT,
      platform TEXT,
      stream_url TEXT,
      thumbnail_url TEXT,
      world_name TEXT,
      viewer_count INTEGER DEFAULT 0,
      scheduled_start TEXT,
      start_time TEXT,
      end_time TEXT,
      status TEXT DEFAULT 'upcoming',
      updated_at TEXT DEFAULT (datetime('now'))
    );

    -- Fast Composite Performance Indexes (Task 5)
    CREATE INDEX IF NOT EXISTS idx_entities_type_funnel ON entities(entity_type, funnel_color, funnel_stage);
    CREATE INDEX IF NOT EXISTS idx_entities_scope ON entities(entity_type, partnership_status);
    CREATE INDEX IF NOT EXISTS idx_entities_da_sector ON entities(domain_authority, industry_sector);
    CREATE INDEX IF NOT EXISTS idx_socials_entity_id ON social_accounts(entity_id, platform);
    CREATE INDEX IF NOT EXISTS idx_yt_buckets_world_status ON youtube_buckets(world_name, status, source_type);
    CREATE INDEX IF NOT EXISTS idx_livestreams_status ON livestreams(status, scheduled_start);
  `);

  ensureColumn('youtube_buckets', 'video_description', 'TEXT DEFAULT NULL');

  // Ensure columns on generated_blogs
  try {
    ensureColumn('generated_blogs', 'list_mode', "TEXT DEFAULT 'ranked'");
    ensureColumn('generated_blogs', 'engine_used', "TEXT DEFAULT 'gemini'");
  } catch (colErr) {
    console.warn('[db] generated_blogs column check warning:', colErr.message);
  }

  // Seed blocked channels automatically
  try {
    const seedStmt = db.prepare(`
      INSERT OR IGNORE INTO blocked_channels (platform, channel_id_or_handle, channel_name, reason)
      VALUES (?, ?, ?, ?)
    `);
    seedStmt.run('youtube', 'HORSEGLOBAL TV', 'HORSEGLOBAL TV', 'Permanent Blocklist');
    seedStmt.run('youtube', 'Horse + Humane Society', 'Horse + Humane Society', 'Permanent Blocklist');
    seedStmt.run('youtube', 'horseglobaltv', 'HORSEGLOBAL TV', 'Permanent Blocklist');
    seedStmt.run('youtube', 'horsehumanesociety', 'Horse + Humane Society', 'Permanent Blocklist');
  } catch (err) {
    console.warn('[db] Blocked channel seed warning:', err.message);
  }

  // Purge any legacy mock or hallucinated video records with invalid video IDs
  try {
    const FAKE_LEGACY_IDS = [
      'VicRos_fn01', 'FrlyFw_hl01', 'Fl0cArt_e02', 'BbPrem_tr01', 'ChrRae_lf01',
      'Hambl_pr_01', 'Fl0cArt_e01', 'EqTher_hl01', 'Recyc_wk_01', 'PayLor_ad01',
      'W_gKjB0u_d0', 'X8vLqT9_k1A', 'q9kL2mR4vXy', 'b7Np8wX3qZ1', 'm4Kl9wP2xY8',
      'v7Rt5nL8kP3', 'd8Qm3vX7zW2', 'k2Pl8rN4xY6', 'w9Nr4kL8qX1', 'x5Vm2pT7zL9',
      'j7Kp9vR3wX2', 't4Lq8mN2yP5', 'h8Nl3xW7vK2', 'c5Pq9vR2kX8', 'y6Rm4tL8wP1',
      'n3Kq7vX9zW5', 's8Pl2vN4xK7', 'r5Wq8tL2mP9', 'z4Kl9rV7wN2', 'g8Np3xL6vR1'
    ];
    const placeholders = FAKE_LEGACY_IDS.map(() => '?').join(',');
    db.prepare(`
      DELETE FROM youtube_buckets
      WHERE length(video_id) != 11
         OR video_id LIKE '%fresh%'
         OR LOWER(channel_name) LIKE '%sunnyacres%'
         OR video_id IN (${placeholders})
    `).run(...FAKE_LEGACY_IDS);
  } catch (err) {
    console.warn('[db] Mock video purge warning:', err.message);
  }
}

// Schema v5 Migration: Business status and defunct reason for Task 3
function migrateBusinessStatusSchema() {
  ensureColumn('entities', 'business_status', "TEXT DEFAULT 'active'");
  ensureColumn('entities', 'defunct_reason', "TEXT DEFAULT NULL");
  try {
    db.exec("UPDATE entities SET business_status = 'active' WHERE business_status IS NULL;");
  } catch {}
}

function backfillCreatorScores() {
  try {
    const { computeHorseCreatorScore } = require('./parser');
    const unscored = db.prepare(`
      SELECT id, name, category_tag, disciplines, world_tags, niche_tags, is_trusted_source, total_followers
      FROM entities
      WHERE entity_type = 'creator' AND (horse_creator_score IS NULL OR horse_creator_score = 0)
    `).all();

    if (unscored.length > 0) {
      const updateStmt = db.prepare('UPDATE entities SET horse_creator_score = ? WHERE id = ?');
      for (const e of unscored) {
        const res = computeHorseCreatorScore(e);
        updateStmt.run(res.score, e.id);
      }
    }
  } catch (err) {
    console.warn('[db] Backfill creator scores warning:', err.message);
  }
}

function migrateFunnelRealignmentAndPostSteps() {
  // 1. Ensure new columns exist
  ensureColumn('entities', 'post_profile_verified', 'INTEGER DEFAULT 0');
  ensureColumn('entities', 'post_deliverables_submitted', 'INTEGER DEFAULT 0');
  ensureColumn('entities', 'exclusivity_status', "TEXT DEFAULT 'none'");
  ensureColumn('entities', 'brand_survey', "TEXT DEFAULT NULL");
  ensureColumn('entities', 'brand_survey_json', "TEXT DEFAULT NULL");
  ensureColumn('entities', 'brand_survey_completed', "INTEGER DEFAULT 0");

  // Keep brand_survey and brand_survey_json synced
  try {
    db.exec(`
      UPDATE entities SET brand_survey_json = brand_survey WHERE brand_survey IS NOT NULL AND brand_survey_json IS NULL;
      UPDATE entities SET brand_survey = brand_survey_json WHERE brand_survey_json IS NOT NULL AND brand_survey IS NULL;
    `);
  } catch {}

  // 2. Realignment: Terms Agreed is the primary trigger that marks a creator as fully_completed (100%)
  // Respects RED ("not_interested") and manual locks
  db.exec(`
    UPDATE entities
    SET
      funnel_stage = 'fully_completed',
      funnel_stage_label = 'Fully Completed',
      funnel_progress = 100,
      funnel_color = 'BLUE',
      funnel_status_text = 'Wants to join and/or already fully accepted'
    WHERE entity_type = 'creator'
      AND (agreed_terms = 1 OR confirmed_requirements = 1 OR sent_requirements = 1)
      AND (funnel_color != 'RED' OR funnel_color IS NULL)
      AND (manual_lock = 0 OR manual_lock IS NULL);
  `);

  // 3. Adjust pre-completion progress values to match the new funnel scale
  db.exec(`
    UPDATE entities SET funnel_progress = 10 WHERE entity_type = 'creator' AND (funnel_stage = 'reach_out_application' OR funnel_color = 'PURPLE') AND (manual_lock = 0 OR manual_lock IS NULL);
    UPDATE entities SET funnel_progress = 35 WHERE entity_type = 'creator' AND (funnel_stage = 'contacted_needs_call' OR funnel_color = 'GREEN') AND (manual_lock = 0 OR manual_lock IS NULL);
    UPDATE entities SET funnel_progress = 35 WHERE entity_type = 'creator' AND (funnel_stage = 'missed_call' OR funnel_color = 'ORANGE') AND (manual_lock = 0 OR manual_lock IS NULL);
    UPDATE entities SET funnel_progress = 60 WHERE entity_type = 'creator' AND funnel_stage = 'call_completed_interested' AND (manual_lock = 0 OR manual_lock IS NULL);
    UPDATE entities SET funnel_progress = 80 WHERE entity_type = 'creator' AND funnel_stage = 'terms_sent' AND (manual_lock = 0 OR manual_lock IS NULL);
    UPDATE entities SET funnel_progress = 0 WHERE entity_type = 'creator' AND (funnel_stage = 'not_interested' OR funnel_color = 'RED') AND (manual_lock = 0 OR manual_lock IS NULL);
  `);

  // 4. Secondary Milestones Backfill:
  db.exec(`
    -- Mark deliverables submitted if confirmed_requirements is 1
    UPDATE entities SET post_deliverables_submitted = 1 WHERE confirmed_requirements = 1 AND (manual_lock = 0 OR manual_lock IS NULL);

    -- Mark exclusivity_status = 'signed_exclusive' if signed_exclusive is 1
    UPDATE entities SET exclusivity_status = 'signed_exclusive' WHERE signed_exclusive = 1 AND (manual_lock = 0 OR manual_lock IS NULL);

    -- Mark profile verified if creator has active social accounts and none are unreachable
    UPDATE entities
    SET post_profile_verified = 1
    WHERE entity_type = 'creator'
      AND (agreed_terms = 1 OR confirmed_requirements = 1)
      AND (manual_lock = 0 OR manual_lock IS NULL)
      AND id NOT IN (
        SELECT DISTINCT entity_id FROM social_accounts WHERE is_unreachable = 1
      );
  `);

  // 5. Backfill 12-Question Brand Survey from bundled CSV if available
  try {
    const csvPaths = [
      path.resolve(__dirname, '../../StreamHorsEngage (Responses) - Form Responses 1 (1).csv'),
      path.resolve(__dirname, '../../archive/legacy_imports/StreamHorsEngage (Responses) - Form Responses 1 (1).csv'),
      path.resolve(__dirname, '../StreamHorsEngage (Responses) - Form Responses 1 (1).csv'),
      path.resolve(process.cwd(), 'StreamHorsEngage (Responses) - Form Responses 1 (1).csv'),
      path.resolve(process.cwd(), 'archive/legacy_imports/StreamHorsEngage (Responses) - Form Responses 1 (1).csv')
    ];
    const foundCsv = csvPaths.find(p => fs.existsSync(p));
    if (foundCsv) {
      const content = fs.readFileSync(foundCsv, 'utf8');
      const rows = [];
      let currentRow = [];
      let currentVal = '';
      let inQuotes = false;
      for (let i = 0; i < content.length; i++) {
        const char = content[i];
        const nextChar = content[i + 1];
        if (char === '"') {
          if (inQuotes && nextChar === '"') { currentVal += '"'; i++; }
          else { inQuotes = !inQuotes; }
        } else if (char === ',' && !inQuotes) {
          currentRow.push(currentVal);
          currentVal = '';
        } else if ((char === '\r' || char === '\n') && !inQuotes) {
          if (char === '\r' && nextChar === '\n') i++;
          currentRow.push(currentVal);
          if (currentRow.some(c => c.trim().length > 0)) rows.push(currentRow);
          currentRow = [];
          currentVal = '';
        } else {
          currentVal += char;
        }
      }
      if (currentVal.length > 0 || currentRow.length > 0) {
        currentRow.push(currentVal);
        if (currentRow.some(c => c.trim().length > 0)) rows.push(currentRow);
      }

      if (rows.length > 1) {
        const headers = rows[0];
        const map = {};
        headers.forEach((h, idx) => {
          const col = String(h || '').trim().toLowerCase();
          if (col.includes('platforms are you on and agree')) map.survey_platforms = idx;
          else if (col.includes('primary social media channel')) map.survey_primary_channel = idx;
          else if (col.includes('often do you post to this channel')) map.survey_post_frequency = idx;
          else if (col.includes('follower count on this channel')) map.survey_channel_followers = idx;
          else if (col.includes('gender breakdown of the followers')) map.survey_gender_breakdown = idx;
          else if (col.includes('average views on your last 10')) map.survey_avg_views_10 = idx;
          else if (col.includes('send screenshots directly from')) map.survey_screenshots = idx;
          else if (col.includes('partnership opportunities')) map.survey_opportunities = idx;
          else if (col.includes('willing to read exact copy')) map.survey_read_copy = idx;
          else if (col.includes('timeframe can you commit')) map.survey_turnaround = idx;
          else if (col.includes('prior promotional and sales deals')) map.survey_prior_deals = idx;
          else if (col.includes('minimum of 180 days')) map.survey_keep_180_days = idx;
          else if (col.includes('send over all analytics')) map.survey_analytics_48h = idx;
          else if (col.includes('industries, brand categories')) map.survey_disallowed_brands = idx;
          else if (col.includes('minimum rate for one brand campaign')) map.survey_rate = idx;
          else if (col.includes('confidential until the time of the campaign')) map.survey_confidentiality = idx;
          else if (col.includes('exclusive brand partnership agent')) map.survey_exclusive_agent = idx;
        });

        const updateSurveyStmt = db.prepare(`
          UPDATE entities
          SET
            brand_survey = COALESCE(?, brand_survey),
            brand_survey_json = COALESCE(?, brand_survey_json),
            brand_survey_completed = CASE WHEN ? = 1 THEN 1 ELSE brand_survey_completed END,
            exclusivity_status = CASE WHEN ? != 'none' AND (exclusivity_status IS NULL OR exclusivity_status = 'none') THEN ? ELSE exclusivity_status END
          WHERE id = ?
        `);

        for (let i = 1; i < rows.length; i++) {
          const r = rows[i];
          const getCol = (k) => {
            const idx = map[k];
            return (idx !== undefined && r[idx] !== undefined) ? String(r[idx]).trim() : '';
          };
          const surveyPlatforms = getCol('survey_platforms');
          const surveyPrimaryChannel = getCol('survey_primary_channel');
          const surveyPostFrequency = getCol('survey_post_frequency');
          const surveyChannelFollowers = getCol('survey_channel_followers');
          const surveyGenderBreakdown = getCol('survey_gender_breakdown');
          const surveyAvgViews10 = getCol('survey_avg_views_10');
          const surveyScreenshots = getCol('survey_screenshots');
          const surveyOpportunities = getCol('survey_opportunities');
          const surveyReadCopy = getCol('survey_read_copy');
          const surveyTurnaround = getCol('survey_turnaround');
          const surveyPriorDeals = getCol('survey_prior_deals');
          const surveyKeep180 = getCol('survey_keep_180_days');
          const surveyAnalytics48h = getCol('survey_analytics_48h');
          const surveyDisallowedBrands = getCol('survey_disallowed_brands');
          const surveyRate = getCol('survey_rate');
          const surveyConfidentiality = getCol('survey_confidentiality');
          const surveyExclusiveAgent = getCol('survey_exclusive_agent');

          const hasSurveyData = Boolean(
            surveyPlatforms || surveyPrimaryChannel || surveyOpportunities || surveyRate ||
            surveyTurnaround || surveyReadCopy || surveyScreenshots || surveyExclusiveAgent
          );

          if (hasSurveyData) {
            const surveyObj = {
              platforms_agreed: surveyPlatforms,
              primary_channel: surveyPrimaryChannel,
              post_frequency: surveyPostFrequency,
              channel_followers: surveyChannelFollowers,
              gender_breakdown: surveyGenderBreakdown,
              avg_views_last_10: surveyAvgViews10,
              agree_screenshots: surveyScreenshots,
              partnership_opportunities: surveyOpportunities,
              willing_read_copy: surveyReadCopy,
              turnaround_timeframe: surveyTurnaround,
              prior_deals_links: surveyPriorDeals,
              keep_assets_180_days: surveyKeep180,
              send_analytics_48h: surveyAnalytics48h,
              disallowed_brands: surveyDisallowedBrands,
              minimum_rate: surveyRate,
              confidentiality_agreed: surveyConfidentiality,
              exclusive_agent_interest: surveyExclusiveAgent
            };
            const surveyJson = JSON.stringify(surveyObj);
            const isInterested = surveyExclusiveAgent && surveyExclusiveAgent.toLowerCase().includes('yes');
            const exclStatus = isInterested ? 'interested' : 'none';

            // Multi-key matching: 1. email, 2. name, 3. source_row_number
            let matchedEntity = null;
            if (r[2] && r[2].trim()) {
              matchedEntity = db.prepare('SELECT id FROM entities WHERE LOWER(TRIM(email)) = LOWER(TRIM(?)) LIMIT 1').get(r[2].trim());
            }
            if (!matchedEntity && r[1] && r[1].trim()) {
              matchedEntity = db.prepare('SELECT id FROM entities WHERE LOWER(TRIM(name)) = LOWER(TRIM(?)) LIMIT 1').get(r[1].trim());
            }
            if (!matchedEntity) {
              matchedEntity = db.prepare('SELECT id FROM entities WHERE source_row_number = ? LIMIT 1').get(i + 1);
            }

            if (matchedEntity) {
              updateSurveyStmt.run(surveyJson, surveyJson, 1, exclStatus, exclStatus, matchedEntity.id);
            }
          }
        }
      }
    }
  } catch (surveyErr) {
    console.warn('[db] Survey backfill notice:', surveyErr.message);
  }

  // 6. Log exact count of creators in fully_completed and full funnel breakdown
  try {
    const res = db.prepare("SELECT COUNT(*) as count FROM entities WHERE entity_type = 'creator' AND funnel_stage = 'fully_completed'").get();
    console.log(`[funnel] Realignment complete: ${res.count} creators currently in 'fully_completed' (Target Window: 60–72).`);
    const breakdown = db.prepare("SELECT funnel_stage, funnel_color, funnel_progress, COUNT(*) as count FROM entities WHERE entity_type = 'creator' GROUP BY funnel_stage, funnel_color, funnel_progress ORDER BY count DESC").all();
    console.log('[funnel] Full Creator Cohort Breakdown:');
    console.table(breakdown);
  } catch {}
}

function migrateRemoveSourceRowUniqueConstraint() {
  try {
    const indexes = db.prepare("PRAGMA index_list('entities')").all();
    const hasUniqueSourceRow = indexes.some(idx => {
      if (!idx.unique) return false;
      const cols = db.prepare(`PRAGMA index_info('${idx.name}')`).all();
      return cols.some(c => c.name === 'source_row_number');
    });

    if (hasUniqueSourceRow) {
      db.exec('PRAGMA foreign_keys = OFF;');
      db.exec(`
        CREATE TABLE entities_migration_tmp (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          source_row_number INTEGER,
          entity_type TEXT NOT NULL DEFAULT 'creator',
          name TEXT NOT NULL,
          email TEXT,
          phone TEXT,
          date_of_birth_or_formation TEXT,
          address_raw TEXT,
          city TEXT,
          state TEXT,
          country TEXT,
          disciplines TEXT,
          category_tag TEXT DEFAULT 'Creator / Influencer',
          content_mediums TEXT,
          gender TEXT,
          ethnicity TEXT,
          partnership_status TEXT DEFAULT 'applied',
          total_followers INTEGER DEFAULT 0,
          monthly_impressions INTEGER DEFAULT 10000,
          first_synced_at TEXT DEFAULT (datetime('now')),
          last_synced_at TEXT DEFAULT (datetime('now')),
          category_source TEXT DEFAULT 'auto_corrected',
          sheet_disciplines TEXT,
          disciplines_source TEXT DEFAULT 'auto',
          source_sheet TEXT DEFAULT 'Form Responses 1',
          sync_state TEXT DEFAULT 'scraped_from_sheet',
          is_locked INTEGER DEFAULT 0,
          review_status TEXT DEFAULT 'needs_review',
          livestream_url TEXT,
          timezone TEXT,
          start_date TEXT,
          health_status TEXT DEFAULT 'healthy',
          health_issue TEXT,
          raw_scraper_payload TEXT,
          date_applied TEXT,
          funnel_color TEXT DEFAULT 'NONE',
          funnel_status_text TEXT,
          had_first_call INTEGER DEFAULT 0,
          sent_terms INTEGER DEFAULT 0,
          agreed_terms INTEGER DEFAULT 0,
          agreed_terms_raw TEXT,
          had_second_call INTEGER DEFAULT 0,
          sent_requirements INTEGER DEFAULT 0,
          confirmed_requirements INTEGER DEFAULT 0,
          signed_exclusive INTEGER DEFAULT 0,
          funnel_stage TEXT DEFAULT 'just_applied',
          funnel_stage_label TEXT DEFAULT 'Just Applied',
          funnel_progress INTEGER DEFAULT 10,
          funnel_notes TEXT,
          funnel_updated_at TEXT,
          website_url TEXT DEFAULT NULL,
          domain_authority INTEGER DEFAULT NULL,
          monthly_pageviews INTEGER DEFAULT NULL,
          industry_sector TEXT DEFAULT NULL,
          is_trusted_source INTEGER DEFAULT 0,
          world_tags TEXT DEFAULT NULL,
          niche_tags TEXT DEFAULT NULL,
          horse_creator_score INTEGER DEFAULT NULL,
          updated_at TEXT DEFAULT NULL,
          post_profile_verified INTEGER DEFAULT 0,
          post_deliverables_submitted INTEGER DEFAULT 0,
          exclusivity_status TEXT DEFAULT 'none',
          brand_survey TEXT DEFAULT NULL,
          brand_survey_completed INTEGER DEFAULT 0,
          business_status TEXT DEFAULT 'active',
          defunct_reason TEXT DEFAULT NULL,
          brand_survey_json TEXT DEFAULT NULL,
          state_region TEXT DEFAULT NULL,
          manual_lock INTEGER DEFAULT 0,
          locked_fields TEXT DEFAULT NULL
        );
      `);
      db.exec('INSERT INTO entities_migration_tmp SELECT * FROM entities;');
      db.exec('DROP TABLE entities;');
      db.exec('ALTER TABLE entities_migration_tmp RENAME TO entities;');
      db.exec('CREATE INDEX IF NOT EXISTS idx_entities_da_sector ON entities(domain_authority, industry_sector);');
      db.exec('CREATE INDEX IF NOT EXISTS idx_entities_scope ON entities(entity_type, partnership_status);');
      db.exec('CREATE INDEX IF NOT EXISTS idx_entities_type_funnel ON entities(entity_type, funnel_stage);');
      db.exec('CREATE INDEX IF NOT EXISTS idx_entities_source_row ON entities(source_row_number);');
      db.exec('CREATE INDEX IF NOT EXISTS idx_entities_email ON entities(email);');
      db.exec('CREATE INDEX IF NOT EXISTS idx_entities_name ON entities(name);');
      db.exec('PRAGMA foreign_keys = ON;');
      console.log('[db] Successfully removed UNIQUE constraint from entities.source_row_number.');
    }
  } catch (migErr) {
    console.warn('[db] Migration note:', migErr.message);
  }
}

function runMigrationsIfNeeded() {
  migrateRemoveSourceRowUniqueConstraint();
  const currentVersion = db.prepare('PRAGMA user_version').get().user_version;
  if (currentVersion < 4) {
    migrateSocialAccountsConstraint();
    migrateSocialAccountsProvenance();
    migrateEntityCategorySource();
    migrateFunnelSchema();
    fixFunnelAndPartnerData();
    migrateBusinessAndCurationSchema();
    backfillCreatorScores();
    migrateFunnelRealignmentAndPostSteps();
    migrateBusinessStatusSchema();
    db.exec('PRAGMA user_version = 5;');
  } else if (currentVersion < 5) {
    migrateBusinessAndCurationSchema();
    migrateFunnelRealignmentAndPostSteps();
    migrateBusinessStatusSchema();
    db.exec('PRAGMA user_version = 5;');
  } else {
    ensureColumn('entities', 'post_profile_verified', 'INTEGER DEFAULT 0');
    ensureColumn('entities', 'post_deliverables_submitted', 'INTEGER DEFAULT 0');
    ensureColumn('entities', 'exclusivity_status', "TEXT DEFAULT 'none'");
    ensureColumn('entities', 'brand_survey', 'TEXT DEFAULT NULL');
    ensureColumn('entities', 'brand_survey_json', 'TEXT DEFAULT NULL');
    ensureColumn('entities', 'brand_survey_completed', 'INTEGER DEFAULT 0');
    migrateBusinessAndCurationSchema();
    migrateBusinessStatusSchema();
  }
}

runMigrationsIfNeeded();

// Scope Architecture Constants & Queries
const SCOPE_ROSTER_SQL = "(entity_type = 'creator' OR (entity_type = 'partner' AND partnership_status = 'partner'))";
const SCOPE_ARCHIVE_SQL = "(entity_type = 'partner' OR entity_type = 'business')";
const SCOPE_ALL_SQL = "1=1";

function getScopeSql(scope) {
  if (scope === 'roster' || scope === 'creator_partner_roster') {
    return SCOPE_ROSTER_SQL;
  }
  if (scope === 'archive' || scope === 'business_archive' || scope === 'greater_business_archive') {
    return SCOPE_ARCHIVE_SQL;
  }
  return SCOPE_ALL_SQL;
}

function getScopeCounts() {
  try {
    const total = db.prepare("SELECT COUNT(*) as count FROM entities").get().count;
    const roster = db.prepare(`SELECT COUNT(*) as count FROM entities WHERE ${SCOPE_ROSTER_SQL}`).get().count;
    const archive = db.prepare(`SELECT COUNT(*) as count FROM entities WHERE ${SCOPE_ARCHIVE_SQL}`).get().count;
    const creators = db.prepare("SELECT COUNT(*) as count FROM entities WHERE entity_type = 'creator'").get().count;
    const activePartners = db.prepare("SELECT COUNT(*) as count FROM entities WHERE entity_type = 'partner' AND partnership_status = 'partner'").get().count;
    const externalBusinesses = db.prepare("SELECT COUNT(*) as count FROM entities WHERE (entity_type = 'partner' OR entity_type = 'business') AND (partnership_status != 'partner' OR partnership_status IS NULL)").get().count;
    return {
      total,
      all: total,
      roster,
      archive,
      creators,
      active_partners: activePartners,
      external_businesses: externalBusinesses
    };
  } catch (err) {
    return {
      total: 0,
      all: 0,
      roster: 0,
      archive: 0,
      creators: 0,
      active_partners: 0,
      external_businesses: 0
    };
  }
}

db.SCOPE_ROSTER_SQL = SCOPE_ROSTER_SQL;
db.SCOPE_ARCHIVE_SQL = SCOPE_ARCHIVE_SQL;
db.SCOPE_ALL_SQL = SCOPE_ALL_SQL;
db.getScopeSql = getScopeSql;
db.getScopeCounts = getScopeCounts;

module.exports = db;
