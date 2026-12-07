import sqlite3
import re
from urllib.parse import urlparse

conn = sqlite3.connect('backend/data/network.db')
c = conn.cursor()

print("=================================================================")
print("          DEEP CASE-BY-CASE REVERIFICATION & AUDIT               ")
print("=================================================================")

# 1. Fetch all social accounts
accounts = c.execute("""
    SELECT sa.id, sa.entity_id, e.name, e.entity_type, e.website_url, e.email,
           sa.platform, sa.handle, sa.profile_url, sa.current_followers,
           sa.follower_source, sa.is_unreachable, sa.unreachable_reason,
           sa.proof_type
    FROM social_accounts sa
    JOIN entities e ON sa.entity_id = e.id
    ORDER BY sa.id ASC
""").fetchall()

print(f"Total Social Accounts in DB: {len(accounts)}")

# Blacklists
GENERIC_HANDLES = {
    'watch', 'channel', 'user', 'videos', 'video', 'shorts', 'playlist', 'feed',
    'embed', 'live', 'results', 'gaming', 'groups', 'pages', 'people', 'events',
    'media', 'photos', 'login', 'sharer', 'share', 'story', 'reel', 'reels',
    'stories', 'explore', 'accounts', 'developer', 'about', 'home', 'contact',
    'privacy', 'terms', 'help', 'intent', 'hashtag', 'search', 'domainmarket',
    'domainmarketcom', 'dan.com', 'sedo', 'hugedomains', 'wix', 'squarespace',
    'wordpress', 'shopify', 'webflow', 'godaddy', 'weebly', 'null', 'undefined',
    'www.facebook', 'www.instagram', 'www.youtube', 'www.tiktok', 'www.twitter',
    'facebook', 'instagram', 'youtube', 'tiktok', 'twitter', 'linkedin'
}

anomalies = []

for acc in accounts:
    aid, eid, name, etype, web, email, plat, handle, url, followers, f_src, unreachable, unreach_reason, proof = acc
    p = plat.lower() if plat else ''
    h = (handle or '').strip().lower()
    
    # Check 1: Generic / Template / Parked Handle
    if h in GENERIC_HANDLES or any(g in h for g in ['domainmarket', 'hugedomains', 'sedo.com']):
        anomalies.append({
            'type': 'GENERIC_OR_PARKED_HANDLE',
            'account_id': aid,
            'entity_id': eid,
            'entity_name': name,
            'platform': plat,
            'handle': handle,
            'url': url,
            'followers': followers,
            'reason': f"Handle '{handle}' matches generic, path, or parked domain keyword"
        })
        continue

    # Check 2: Malformed URL or Handle
    if not handle or handle.strip() == '' or handle.strip() == '@':
        anomalies.append({
            'type': 'EMPTY_HANDLE',
            'account_id': aid,
            'entity_id': eid,
            'entity_name': name,
            'platform': plat,
            'handle': handle,
            'url': url,
            'followers': followers,
            'reason': "Empty handle"
        })
        continue
        
    if '/' in handle or '?' in handle or '&' in handle or '=' in handle:
        anomalies.append({
            'type': 'MALFORMED_HANDLE',
            'account_id': aid,
            'entity_id': eid,
            'entity_name': name,
            'platform': plat,
            'handle': handle,
            'url': url,
            'followers': followers,
            'reason': f"Handle contains URL delimiters: '{handle}'"
        })
        continue

    # Check 3: Check URL structure
    if url:
        parsed = urlparse(url)
        path = parsed.path.strip('/')
        if not path or path in ['', 'www', 'en']:
            anomalies.append({
                'type': 'ROOT_URL_NO_PROFILE',
                'account_id': aid,
                'entity_id': eid,
                'entity_name': name,
                'platform': plat,
                'handle': handle,
                'url': url,
                'followers': followers,
                'reason': f"Profile URL is a generic root URL with no handle path: '{url}'"
            })
            continue

print(f"\nTotal Anomalous Accounts Detected: {len(anomalies)}")
for a in anomalies:
    print(f"[{a['type']}] ID:{a['account_id']} Entity:{a['entity_id']} ({a['entity_name']}) | {a['platform']}: @{a['handle']} -> {a['reason']}")

conn.close()
