import sqlite3

conn = sqlite3.connect('backend/data/network.db')
c = conn.cursor()

print("Roster entities:", c.execute("""
    SELECT COUNT(*) FROM entities 
    WHERE entity_type = 'creator' OR (entity_type = 'partner' AND partnership_status = 'partner')
""").fetchone()[0])

print("All entities:", c.execute("SELECT COUNT(*) FROM entities").fetchone()[0])
print("Creators:", c.execute("SELECT COUNT(*) FROM entities WHERE entity_type = 'creator'").fetchone()[0])
print("Active Partners:", c.execute("SELECT COUNT(*) FROM entities WHERE entity_type = 'partner' AND partnership_status = 'partner'").fetchone()[0])
print("All Partners:", c.execute("SELECT COUNT(*) FROM entities WHERE entity_type = 'partner'").fetchone()[0])

conn.close()
