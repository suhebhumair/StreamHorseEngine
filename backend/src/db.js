const { DatabaseSync } = require('node:sqlite');
const path = require('path');
const fs = require('fs');

const dbDir = path.resolve(__dirname, '../data');
if (!fs.existsSync(dbDir)) fs.mkdirSync(dbDir, { recursive: true });

const dbPath = path.resolve(dbDir, 'network.db');
const db = new DatabaseSync(dbPath);

db.exec(`
  CREATE TABLE IF NOT EXISTS entities (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    source_row_number INTEGER UNIQUE,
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
    last_synced_at TEXT DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS social_accounts (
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
`);

function ensureColumn(table, column, definition) {
  const cols = db.prepare('PRAGMA table_info(' + table + ')').all();
  if (!cols.some((c) => c.name === column)) {
    db.exec('ALTER TABLE ' + table + ' ADD COLUMN ' + column + ' ' + definition);
  }
}

ensureColumn('social_accounts', 'is_api_authorized', 'INTEGER DEFAULT 0');
ensureColumn('social_accounts', 'follower_source', "TEXT DEFAULT 'sheet'");
ensureColumn('social_accounts', 'last_scraped_at', 'TEXT');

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

migrateSocialAccountsConstraint();
migrateSocialAccountsProvenance();
migrateEntityCategorySource();

module.exports = db;

