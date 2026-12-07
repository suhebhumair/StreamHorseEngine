import sqlite3
import json

conn = sqlite3.connect('backend/data/network.db')
c = conn.cursor()

print("--- Entity Types ---")
for row in c.execute("SELECT entity_type, COUNT(*) FROM entities GROUP BY entity_type").fetchall():
    print(row)

print("\n--- Funnel Stages (all) ---")
for row in c.execute("SELECT entity_type, funnel_stage, COUNT(*) FROM entities GROUP BY entity_type, funnel_stage").fetchall():
    print(row)

print("\n--- Business Status ---")
for row in c.execute("SELECT entity_type, business_status, COUNT(*) FROM entities GROUP BY entity_type, business_status").fetchall():
    print(row)

print("\n--- Columns in entities ---")
cols = [col[1] for col in c.execute("PRAGMA table_info(entities)").fetchall()]
print(cols)

print("\n--- Columns in social_accounts ---")
cols_sa = [col[1] for col in c.execute("PRAGMA table_info(social_accounts)").fetchall()]
print(cols_sa)

print("\n--- Platforms in social_accounts ---")
for row in c.execute("SELECT platform, COUNT(*) FROM social_accounts GROUP BY platform").fetchall():
    print(row)

conn.close()
