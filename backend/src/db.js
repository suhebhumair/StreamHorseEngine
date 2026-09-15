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
    UNIQUE(entity_id, platform)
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

module.exports = db;
