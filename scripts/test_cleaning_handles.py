import sqlite3
import re

conn = sqlite3.connect('backend/data/network.db')
c = conn.cursor()

# Find all accounts where handle contains URL or delimiters
rows = c.execute("""
    SELECT id, entity_id, platform, handle, profile_url 
    FROM social_accounts 
    WHERE handle LIKE '%/%' OR handle LIKE '%http%' OR handle LIKE '%www%' OR handle LIKE 'channel/%'
""").fetchall()

print(f"Found {len(rows)} accounts with URLs or path prefixes in handle:")
for r in rows[:15]:
    aid, eid, plat, h, url = r
    # Test cleaning
    clean_h = h.strip()
    if 'youtube.com/channel/' in clean_h:
        clean_h = clean_h.split('youtube.com/channel/')[1].split('/')[0].split('?')[0]
    elif 'youtube.com/user/' in clean_h:
        clean_h = clean_h.split('youtube.com/user/')[1].split('/')[0].split('?')[0]
    elif 'youtube.com/@' in clean_h:
        clean_h = clean_h.split('youtube.com/@')[1].split('/')[0].split('?')[0]
    elif clean_h.startswith('channel/'):
        clean_h = clean_h[len('channel/'):].split('/')[0].split('?')[0]
    elif clean_h.startswith('user/'):
        clean_h = clean_h[len('user/'):].split('/')[0].split('?')[0]
    elif clean_h.startswith('@'):
        clean_h = clean_h[1:]
    
    print(f"  ID {aid} ({plat}): '{h}' -> Cleaned: '{clean_h}'")

conn.close()
