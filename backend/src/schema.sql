-- StreamHorse Network Directory — Local SQLite Schema
-- Created automatically by setup script.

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
    category_source TEXT DEFAULT 'auto_corrected',
    content_mediums TEXT,
    gender TEXT,
    ethnicity TEXT,
    partnership_status TEXT DEFAULT 'applied',
    total_followers INTEGER DEFAULT 0,
    monthly_impressions INTEGER DEFAULT 0,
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
