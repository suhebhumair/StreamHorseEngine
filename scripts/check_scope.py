import sqlite3

conn = sqlite3.connect('backend/data/network.db')
c = conn.cursor()

print("--- Review Status breakdown ---")
for r in c.execute("SELECT entity_type, review_status, COUNT(*) FROM entities GROUP BY entity_type, review_status"):
    print(r)

print("\n--- Manual Lock breakdown ---")
for r in c.execute("SELECT entity_type, manual_lock, COUNT(*) FROM entities GROUP BY entity_type, manual_lock"):
    print(r)

print("\n--- Post Profile Verified breakdown ---")
for r in c.execute("SELECT entity_type, post_profile_verified, COUNT(*) FROM entities GROUP BY entity_type, post_profile_verified"):
    print(r)

print("\n--- Partnership status breakdown for partners ---")
for r in c.execute("SELECT partnership_status, COUNT(*) FROM entities WHERE entity_type='partner' GROUP BY partnership_status"):
    print(r)

print("\n--- Source sheet breakdown ---")
for r in c.execute("SELECT entity_type, source_sheet, COUNT(*) FROM entities GROUP BY entity_type, source_sheet"):
    print(r)

conn.close()
