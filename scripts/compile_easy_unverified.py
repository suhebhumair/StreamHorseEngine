#!/usr/bin/env python3
"""
StreamHorse Network — Easy-to-Parse Unverified Creators Compilation
Generates streamlined, clean review files specifically formatted for manual inspection
and subsequent AI/script verification:
  - output/unverified_creators_easy_list.csv (clean CSV for spreadsheet review)
  - output/unverified_creators_easy_list.json (structured JSON for passing back to AI)
  - output/unverified_creators_manual_check.md (human-readable markdown with clickable links)
  - output/unverified_partners_easy_list.csv (clean CSV for legacy partners review)
"""

import os
import sys
import sqlite3
import json
import pandas as pd

BASE_DIR = os.path.abspath(os.path.join(os.path.dirname(__file__), '..'))
DB_PATH = os.path.join(BASE_DIR, 'backend', 'data', 'network.db')
OUTPUT_DIR = os.path.join(BASE_DIR, 'output')

def main():
    if not os.path.exists(DB_PATH):
        print(f"Error: Database not found at {DB_PATH}")
        sys.exit(1)

    os.makedirs(OUTPUT_DIR, exist_ok=True)
    conn = sqlite3.connect(DB_PATH)
    cur = conn.cursor()

    # Load all entities and social accounts
    entities_query = "SELECT * FROM entities ORDER BY entity_type ASC, name ASC"
    socials_query = "SELECT * FROM social_accounts ORDER BY entity_id ASC, platform ASC, id ASC"

    entities_df = pd.read_sql_query(entities_query, conn)
    socials_df = pd.read_sql_query(socials_query, conn)

    socials_by_entity = {}
    for _, s in socials_df.iterrows():
        eid = s['entity_id']
        if eid not in socials_by_entity:
            socials_by_entity[eid] = []
        socials_by_entity[eid].append(s)

    def process_cohort(cohort_type='creator'):
        cohort_entities = entities_df[entities_df['entity_type'] == cohort_type]
        rows = []
        creators_dict = {}

        for _, e in cohort_entities.iterrows():
            eid = e['id']
            name = str(e['name'] or '').strip()
            # Clean possible unicode corruption
            name_clean = name.replace('\ufffd', 'ñ') if 'Nu' in name else name

            cat = str(e['category_tag'] or '').strip()
            email = str(e['email'] or '').strip()
            e_socials = socials_by_entity.get(eid, [])

            verified_accs = [s for s in e_socials if s['follower_source'] == 'scraped' and (not s['is_unreachable'] or s['is_unreachable'] == 0)]
            unverified_accs = [s for s in e_socials if s['follower_source'] != 'scraped' or s['is_unreachable'] == 1]

            verified_str_list = [f"{s['platform'].capitalize()}: @{s['handle']} ({int(s['current_followers']):,} fols)" for s in verified_accs]
            other_verified_str = "; ".join(verified_str_list) if verified_str_list else "None"

            # Check if entity needs review
            if len(e_socials) == 0 or len(unverified_accs) > 0:
                creators_dict[eid] = {
                    "entity_id": eid,
                    "name": name_clean,
                    "category": cat,
                    "email": email,
                    "total_followers": int(e['total_followers'] or 0),
                    "other_verified_platforms": other_verified_str,
                    "unverified_accounts": []
                }

                if len(e_socials) == 0:
                    item = {
                        "Entity ID": eid,
                        "Creator Name": name_clean,
                        "Category": cat,
                        "Email": email,
                        "Unverified Platform": "None",
                        "Issue Type": "No Social Accounts",
                        "Current Handle": "None",
                        "Original Sheet Handle": "None",
                        "Direct Profile URL": "",
                        "Followers Claimed": 0,
                        "Error Details": "No social handles submitted in application",
                        "Other Working Platforms": "None",
                        "Manual Check Status": "Needs Handle",
                        "Updated Handle / URL": "",
                        "Notes": ""
                    }
                    rows.append(item)
                    creators_dict[eid]["unverified_accounts"].append({
                        "platform": "none",
                        "issue_type": "No Social Accounts",
                        "current_handle": None,
                        "profile_url": "",
                        "followers_claimed": 0,
                        "error_details": "No social handles submitted"
                    })
                else:
                    for s in unverified_accs:
                        platform = str(s['platform'] or '').capitalize()
                        handle = str(s['handle'] or '').strip()
                        sheet_handle = str(s['sheet_handle'] or handle or '').strip()
                        url = str(s['profile_url'] or '').strip()
                        fols = int(s['current_followers'] or 0)
                        is_broken = bool(s['is_unreachable'])

                        if is_broken:
                            issue_type = "404 Not Found / Handle Changed"
                            err_reason = s['unreachable_reason'] or "Account not found (404) or handle changed"
                        else:
                            issue_type = "Unverified Sheet Data"
                            err_reason = f"Followers from {s['follower_source']} (pending live bot-free verification)"

                        item = {
                            "Entity ID": eid,
                            "Creator Name": name_clean,
                            "Category": cat,
                            "Email": email,
                            "Unverified Platform": platform,
                            "Issue Type": issue_type,
                            "Current Handle": f"@{handle}" if handle and not handle.startswith('@') else handle,
                            "Original Sheet Handle": f"@{sheet_handle}" if sheet_handle and not sheet_handle.startswith('@') else sheet_handle,
                            "Direct Profile URL": url,
                            "Followers Claimed": fols,
                            "Error Details": err_reason,
                            "Other Working Platforms": other_verified_str,
                            "Manual Check Status": "Pending Check",
                            "Updated Handle / URL": "",
                            "Notes": ""
                        }
                        rows.append(item)
                        creators_dict[eid]["unverified_accounts"].append({
                            "platform": platform.lower(),
                            "issue_type": issue_type,
                            "current_handle": handle,
                            "sheet_handle": sheet_handle,
                            "profile_url": url,
                            "followers_claimed": fols,
                            "error_details": err_reason
                        })

        return rows, creators_dict

    creator_rows, creators_dict = process_cohort('creator')
    partner_rows, partners_dict = process_cohort('partner')

    # 1. Export Clean CSV for Creators
    df_creators = pd.DataFrame(creator_rows)
    csv_creator_path = os.path.join(OUTPUT_DIR, 'unverified_creators_easy_list.csv')
    df_creators.to_csv(csv_creator_path, index=False, encoding='utf-8')
    print(f"Exported: {csv_creator_path} ({len(df_creators)} rows, {len(creators_dict)} creators)")

    # 2. Export Clean CSV for Partners
    df_partners = pd.DataFrame(partner_rows)
    csv_partner_path = os.path.join(OUTPUT_DIR, 'unverified_partners_easy_list.csv')
    df_partners.to_csv(csv_partner_path, index=False, encoding='utf-8')
    print(f"Exported: {csv_partner_path} ({len(df_partners)} rows, {len(partners_dict)} partners)")

    # 3. Export Clean JSON for Machine/AI Parsing
    # Group by platform for instant querying
    by_platform = {}
    for r in creator_rows:
        plat = r['Unverified Platform']
        if plat not in by_platform:
            by_platform[plat] = []
        by_platform[plat].append({
            "entity_id": r['Entity ID'],
            "creator_name": r['Creator Name'],
            "handle": r['Current Handle'],
            "sheet_handle": r['Original Sheet Handle'],
            "profile_url": r['Direct Profile URL'],
            "issue_type": r['Issue Type'],
            "followers_claimed": r['Followers Claimed'],
            "error_details": r['Error Details'],
            "other_working_platforms": r['Other Working Platforms']
        })

    json_payload = {
        "summary": {
            "total_unverified_creators": len(creators_dict),
            "total_unverified_accounts": len(creator_rows),
            "platform_breakdown": {plat: len(items) for plat, items in by_platform.items()},
            "issue_breakdown": {
                "404_not_found_or_handle_changed": len([r for r in creator_rows if "404" in r['Issue Type']]),
                "unverified_sheet_data": len([r for r in creator_rows if "Sheet" in r['Issue Type']]),
                "no_social_accounts": len([r for r in creator_rows if "No Social" in r['Issue Type']])
            }
        },
        "by_platform": by_platform,
        "by_creator": list(creators_dict.values())
    }

    json_path = os.path.join(OUTPUT_DIR, 'unverified_creators_easy_list.json')
    with open(json_path, 'w', encoding='utf-8') as f:
        json.dump(json_payload, f, indent=2, ensure_ascii=False)
    print(f"Exported: {json_path}")

    # 4. Export Dedicated Human-Readable Markdown with Clickable Links
    md_path = os.path.join(OUTPUT_DIR, 'unverified_creators_manual_check.md')
    with open(md_path, 'w', encoding='utf-8') as f:
        f.write("# StreamHorse Network — Easy Manual Verification Guide\n\n")
        f.write(f"**Total Creators Needing Review:** {len(creators_dict)}  \n")
        f.write(f"**Total Unverified Accounts:** {len(creator_rows)}  \n\n")

        f.write("## Quick Platform Jump List\n")
        for plat, items in sorted(by_platform.items(), key=lambda x: len(x[1]), reverse=True):
            f.write(f"- [{plat} ({len(items)} accounts)](#{plat.lower().replace('/', '')})\n")
        f.write("\n---\n\n")

        for plat, items in sorted(by_platform.items(), key=lambda x: len(x[1]), reverse=True):
            f.write(f"## {plat}\n\n")
            if plat == "Instagram":
                f.write("> **Context:** All 30 Instagram accounts returned **HTTP 404 Not Found**. The creator either changed their handle, has a typo in their application submission, or deleted their profile.\n\n")
            elif plat == "Tiktok":
                f.write("> **Context:** TikTok accounts are marked as Unverified Sheet Data because TikTok applies aggressive anti-bot protection. The handle may be active and live, but follower numbers reflect their Google Form submission.\n\n")
            elif plat == "Youtube":
                f.write("> **Context:** 5 YouTube channels returned 404 (channel name changed or placeholder handle like `@active`), and 1 is unverified sheet data.\n\n")
            elif plat == "Twitter":
                f.write("> **Context:** 1 Twitter handle returned 404 (suspended or renamed).\n\n")
            elif plat == "Facebook":
                f.write("> **Context:** 1 Facebook page has manually inputted numbers requiring confirmation.\n\n")
            elif plat == "None":
                f.write("> **Context:** Submitted creator form without specifying any social handles.\n\n")

            f.write("| ID | Creator Name | Handle | Profile Link | Issue | Followers | Other Active Platforms |\n")
            f.write("| :---: | :--- | :--- | :---: | :--- | :---: | :--- |\n")
            for item in items:
                link_str = f"[Open Profile]({item['profile_url']})" if item['profile_url'] else "No Link"
                f.write(f"| {item['entity_id']} | **{item['creator_name']}** | `{item['handle']}` | {link_str} | {item['issue_type']} | {item['followers_claimed']:,} | {item['other_working_platforms']} |\n")
            f.write("\n---\n\n")

        f.write("## How to Manually Review or Update\n\n")
        f.write("### Option 1: Provide Changes Back in Chat\n")
        f.write("You can paste updated handles or list of checked creators directly to Antigravity, or point to `output/unverified_creators_easy_list.csv` after filling in the `Updated Handle / URL` column.\n\n")
        f.write("### Option 2: Live Verify with Single Command\n")
        f.write("Run the handle management CLI script:\n")
        f.write("```bash\n")
        f.write("# Update handle and verify live on the web\n")
        f.write("node scripts/manage_handle.js --id <ID> --platform <PLATFORM> --handle <NEW_HANDLE> --verify\n\n")
        f.write("# Verify all channels for a specific creator\n")
        f.write("node scripts/manage_handle.js --id <ID> --verify-all\n")
        f.write("```\n\n")
        f.write("### Option 3: Web Dashboard UI\n")
        f.write("Launch dashboard with `.\\start.ps1` or `cd frontend; npm run dev` and navigate to `http://localhost:5173` to use the interactive filter and handle editor.\n")

    print(f"Exported: {md_path}")

if __name__ == '__main__':
    main()
