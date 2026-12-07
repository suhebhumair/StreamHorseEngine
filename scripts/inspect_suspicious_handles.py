import sqlite3

conn = sqlite3.connect('backend/data/network.db')
c = conn.cursor()

print("--- Inspecting @watch and @domainmarketcom ---")
for row in c.execute("""
    SELECT sa.id, sa.entity_id, e.name, sa.platform, sa.handle, sa.profile_url, sa.follower_source, sa.is_unreachable
    FROM social_accounts sa
    JOIN entities e ON sa.entity_id = e.id
    WHERE sa.handle IN ('watch', 'domainmarketcom', 'www.facebook', 'null')
       OR sa.handle LIKE '%watch%' OR sa.handle LIKE '%domainmarket%'
""").fetchall():
    print(row)

print("\n--- Any other short or suspicious handles (length <= 3 or common words) ---")
for row in c.execute("""
    SELECT sa.id, sa.entity_id, e.name, sa.platform, sa.handle, sa.profile_url
    FROM social_accounts sa
    JOIN entities e ON sa.entity_id = e.id
    WHERE (LENGTH(sa.handle) <= 2 OR sa.handle IN ('channel', 'user', 'video', 'videos', 'feed', 'share', 'home', 'about', 'contact', 'admin', 'profile', 'pages', 'groups'))
      AND sa.is_unreachable = 0
""").fetchall():
    print(row)

print("\n--- Any other duplicate handles across different entities ---")
for row in c.execute("""
    SELECT platform, LOWER(TRIM(handle)), COUNT(DISTINCT entity_id), GROUP_CONCAT(entity_id), GROUP_CONCAT(DISTINCT e.name)
    FROM social_accounts sa
    JOIN entities e ON sa.entity_id = e.id
    WHERE handle IS NOT NULL AND TRIM(handle) != '' AND is_unreachable = 0
    GROUP BY platform, LOWER(TRIM(handle))
    HAVING COUNT(DISTINCT entity_id) > 1
""").fetchall():
    print(row)

conn.close()
