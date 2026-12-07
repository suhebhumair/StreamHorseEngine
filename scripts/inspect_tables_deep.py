import sqlite3

conn = sqlite3.connect('backend/data/network.db')
c = conn.cursor()

for tname in ['social_accounts', 'entities', 'suggested_social_links', 'social_enrichment_audit']:
    print(f"=== {tname} columns ===")
    for col in c.execute(f"PRAGMA table_info({tname})").fetchall():
        print(f"  {col[1]}: {col[2]}")

conn.close()
