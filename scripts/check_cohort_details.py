import sqlite3

conn = sqlite3.connect('backend/data/network.db')
c = conn.cursor()

print("--- Tables & Views ---")
for row in c.execute("SELECT type, name FROM sqlite_master WHERE type IN ('table', 'view')").fetchall():
    print(row)

print("\n--- Entities by source_sheet ---")
for row in c.execute("SELECT source_sheet, COUNT(*) FROM entities GROUP BY source_sheet").fetchall():
    print(row)

print("\n--- Entities with manual_lock or review_status ---")
for row in c.execute("SELECT manual_lock, review_status, COUNT(*) FROM entities GROUP BY manual_lock, review_status").fetchall():
    print(row)

print("\n--- Post Profile Verified ---")
for row in c.execute("SELECT post_profile_verified, COUNT(*) FROM entities GROUP BY post_profile_verified").fetchall():
    print(row)

print("\n--- Partners details ---")
for row in c.execute("SELECT category_tag, COUNT(*) FROM entities WHERE entity_type = 'partner' GROUP BY category_tag").fetchall():
    print(row)

conn.close()
