import sqlite3
import math

conn = sqlite3.connect('backend/data/network.db')
c = conn.cursor()

# Query active cohort entities:
# In StreamHorse Network architecture:
# - Creators (1,008 entities)
# - Active Corporate Partners (75 entities with partnership_status = 'partner')
# Total roster cohort: 1,083 entities (~1,014 creators + active corporate partners)
query = """
SELECT id, entity_type, name, website_url, email, manual_lock, review_status, post_profile_verified
FROM entities
WHERE entity_type = 'creator' 
   OR (entity_type = 'partner' AND partnership_status = 'partner')
ORDER BY id ASC
"""

cohort_entities = c.execute(query).fetchall()
total_cohort = len(cohort_entities)

print(f"Total Cohort Entities: {total_cohort}")

# Query existing social accounts for these entities
entity_ids = [e[0] for e in cohort_entities]
sa_query = f"""
SELECT entity_id, platform, handle, profile_url, current_followers, follower_source, is_unreachable
FROM social_accounts
WHERE entity_id IN ({','.join('?' for _ in entity_ids)})
"""
accounts = c.execute(sa_query, entity_ids).fetchall()

from collections import defaultdict
accounts_by_entity = defaultdict(dict)
for a in accounts:
    eid, platform, handle, url, followers, source, unreachable = a
    p = platform.lower()
    accounts_by_entity[eid][p] = {
        'handle': handle,
        'url': url,
        'followers': followers,
        'source': source,
        'unreachable': unreachable,
        'is_verified': (source == 'scraped' and (not unreachable or unreachable == 0))
    }

core_channels = ['youtube', 'instagram', 'tiktok', 'facebook', 'twitter', 'linkedin']

channel_stats = {ch: {'present': 0, 'verified': 0, 'missing': 0} for ch in core_channels}
channel_stats['website'] = {'present': 0, 'verified': 0, 'missing': 0}

entities_needing_work = []

for e in cohort_entities:
    eid, etype, name, web_url, email, manual_lock, review_status, post_verified = e
    e_accs = accounts_by_entity[eid]
    
    needs_work = False
    reasons = []
    
    # Website check
    if web_url and web_url.strip():
        channel_stats['website']['present'] += 1
    else:
        channel_stats['website']['missing'] += 1
        needs_work = True
        reasons.append('missing_website')
        
    for ch in core_channels:
        if ch in e_accs:
            channel_stats[ch]['present'] += 1
            if e_accs[ch]['is_verified']:
                channel_stats[ch]['verified'] += 1
            else:
                needs_work = True
                reasons.append(f'unverified_{ch}')
        else:
            channel_stats[ch]['missing'] += 1
            needs_work = True
            reasons.append(f'missing_{ch}')
            
    if needs_work:
        entities_needing_work.append((eid, name, reasons))

N = len(entities_needing_work)

print("\n--- Platform Inventory across Cohort ---")
for ch, stats in channel_stats.items():
    print(f"  {ch.capitalize():<10}: Present: {stats['present']:<4} | Verified Live: {stats['verified']:<4} | Missing: {stats['missing']:<4}")

print(f"\nExact count N of entities needing platform discovery or verification: {N} / {total_cohort}")

# Phase 0.3 Math:
hard_time_budget_hours = 8.5
total_budget_seconds = int(hard_time_budget_hours * 3600)
max_seconds_per_entity = math.floor(total_budget_seconds / max(N, 1))

print("\n--- Time-Budget Math ---")
print(f"Target completion window: 8.5 to 9.5 hours")
print(f"Hard ceiling: 10 hours")
print(f"Watchdog trigger: 9 hours 15 minutes (33,300 seconds)")
print(f"Max budget seconds: {total_budget_seconds}s")
print(f"max_seconds_per_entity = Math.floor(({hard_time_budget_hours} * 3600) / {N}) = {max_seconds_per_entity} seconds/entity")
print(f"Bounded concurrency: 2–3 workers with 1.5s–3.5s jittered delays")

conn.close()
