import sqlite3

conn = sqlite3.connect('backend/data/network.db')
c = conn.cursor()

print("=== Entities Breakdown ===")
for row in c.execute("""
    SELECT entity_type, business_status, partnership_status, funnel_stage, COUNT(*) 
    FROM entities 
    GROUP BY entity_type, business_status, partnership_status, funnel_stage
""").fetchall():
    print(row)

print("\n=== Check if any partners have social accounts ===")
print("Partners with social accounts:", c.execute("""
    SELECT COUNT(DISTINCT e.id) 
    FROM entities e 
    JOIN social_accounts sa ON e.id = sa.entity_id 
    WHERE e.entity_type = 'partner'
""").fetchone()[0])

print("\n=== Check partners with website_url ===")
print("Partners with website_url:", c.execute("""
    SELECT COUNT(*) 
    FROM entities 
    WHERE entity_type = 'partner' AND website_url IS NOT NULL AND TRIM(website_url) != ''
""").fetchone()[0])

print("\n=== Check creators with website_url ===")
print("Creators with website_url:", c.execute("""
    SELECT COUNT(*) 
    FROM entities 
    WHERE entity_type = 'creator' AND website_url IS NOT NULL AND TRIM(website_url) != ''
""").fetchone()[0])

print("\n=== Check creators with social accounts ===")
print("Creators with social accounts:", c.execute("""
    SELECT COUNT(DISTINCT e.id) 
    FROM entities e 
    JOIN social_accounts sa ON e.id = sa.entity_id 
    WHERE e.entity_type = 'creator'
""").fetchone()[0])

print("\n=== Total social accounts by entity_type ===")
for row in c.execute("""
    SELECT e.entity_type, sa.platform, COUNT(*) 
    FROM social_accounts sa 
    JOIN entities e ON sa.entity_id = e.id 
    GROUP BY e.entity_type, sa.platform
""").fetchall():
    print(row)

conn.close()
