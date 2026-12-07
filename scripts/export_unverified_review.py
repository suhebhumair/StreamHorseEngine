#!/usr/bin/env python3
"""
StreamHorse Network — Unverified Creators Review Compilation
Compiles all creators and partners who are not live verified (due to broken links,
deleted accounts, 404 not found, or unverified sheet data) into a dedicated
multi-tab Excel review workbook, a flat CSV for Google Sheets, and a Markdown dossier.
"""

import os
import sys
import sqlite3
import pandas as pd
import openpyxl
from openpyxl.styles import Font, PatternFill, Alignment, Border, Side
from openpyxl.utils import get_column_letter
from datetime import datetime

BASE_DIR = os.path.abspath(os.path.join(os.path.dirname(__file__), '..'))
DB_PATH = os.path.join(BASE_DIR, 'backend', 'data', 'network.db')
OUTPUT_DIR = os.path.join(BASE_DIR, 'output')
EXCEL_OUTPUT = os.path.join(OUTPUT_DIR, 'unverified_creators_review.xlsx')
CSV_OUTPUT = os.path.join(OUTPUT_DIR, 'unverified_creators_review.csv')
MD_OUTPUT = os.path.join(OUTPUT_DIR, 'unverified_creators_review.md')

def main():
    print(f"Connecting to database at {DB_PATH}...")
    if not os.path.exists(DB_PATH):
        print(f"Error: Database not found at {DB_PATH}")
        sys.exit(1)

    os.makedirs(OUTPUT_DIR, exist_ok=True)
    conn = sqlite3.connect(DB_PATH)
    cur = conn.cursor()
    cur.execute("PRAGMA wal_checkpoint(FULL);")

    # Load entities and social accounts
    entities_df = pd.read_sql_query("SELECT * FROM entities ORDER BY entity_type ASC, name ASC", conn)
    socials_df = pd.read_sql_query("SELECT * FROM social_accounts ORDER BY entity_id ASC, platform ASC, id ASC", conn)

    # Group social accounts by entity_id
    socials_by_entity = {}
    for _, s in socials_df.iterrows():
        eid = s['entity_id']
        if eid not in socials_by_entity:
            socials_by_entity[eid] = []
        socials_by_entity[eid].append(s)

    # Prepare review records
    review_rows_all = []
    creators_review_rows = []
    partners_review_rows = []
    broken_rows = []

    entity_summary_stats = {
        'total_entities': len(entities_df),
        'total_creators': len(entities_df[entities_df['entity_type'] == 'creator']),
        'total_partners': len(entities_df[entities_df['entity_type'] == 'partner']),
        'unverified_creators_count': 0,
        'unverified_partners_count': 0,
        'broken_creators_count': 0,
        'broken_partners_count': 0,
        'total_unverified_accounts': 0,
        'broken_accounts_count': 0,
        'unverified_sheet_accounts_count': 0
    }

    for _, e in entities_df.iterrows():
        eid = e['id']
        e_socials = socials_by_entity.get(eid, [])
        e_type = e['entity_type'] or 'creator'
        
        # Check verified vs unverified
        verified_accs = [s for s in e_socials if s['follower_source'] == 'scraped' and (not s['is_unreachable'] or s['is_unreachable'] == 0)]
        unverified_accs = [s for s in e_socials if s['follower_source'] != 'scraped' or s['is_unreachable'] == 1]
        broken_accs = [s for s in e_socials if s['is_unreachable'] == 1]

        # Verified accounts summary string (helps reviewer know other active platforms)
        other_verified_str = '; '.join([f"{s['platform'].capitalize()}: @{s['handle']} ({int(s['current_followers']):,} fols)" for s in verified_accs])
        if not other_verified_str:
            other_verified_str = "None"

        is_unverified_entity = (len(e_socials) == 0) or (len(unverified_accs) > 0)
        has_broken_accounts = len(broken_accs) > 0

        if is_unverified_entity:
            if e_type == 'creator':
                entity_summary_stats['unverified_creators_count'] += 1
                if has_broken_accounts:
                    entity_summary_stats['broken_creators_count'] += 1
            else:
                entity_summary_stats['unverified_partners_count'] += 1
                if has_broken_accounts:
                    entity_summary_stats['broken_partners_count'] += 1

            # Case A: Entity has 0 social accounts submitted
            if len(e_socials) == 0:
                row = {
                    'Entity ID': eid,
                    'Entity Name': e['name'],
                    'Entity Type': e_type.capitalize(),
                    'Category': e['category_tag'],
                    'Email': e['email'] or '',
                    'Phone': e['phone'] or '',
                    'Country': e['country'] or '',
                    'Disciplines': e['disciplines'] or '',
                    'Total Followers': e['total_followers'] or 0,
                    'Platform': 'None',
                    'Current Handle': 'None',
                    'Original Sheet Handle': 'None',
                    'Profile URL': '',
                    'Followers on Platform': 0,
                    'Issue Category': 'No Social Accounts',
                    'Error / Reason': 'No social handles were submitted or found for this creator',
                    'Other Verified Platforms': 'None',
                    'Review Status': 'Needs Investigation',
                    'Assigned Reviewer': '',
                    'Proposed Handle / Fix': '',
                    'Reviewer Notes': ''
                }
                review_rows_all.append(row)
                if e_type == 'creator':
                    creators_review_rows.append(row)
                else:
                    partners_review_rows.append(row)

            # Case B: Entity has 1 or more unverified / broken accounts
            for s in unverified_accs:
                entity_summary_stats['total_unverified_accounts'] += 1
                is_unreach = bool(s['is_unreachable'])
                
                if is_unreach:
                    entity_summary_stats['broken_accounts_count'] += 1
                    issue_category = 'Broken Link / Deleted (404)'
                    error_reason = s['unreachable_reason'] or 'Account not found (404) or handle changed'
                else:
                    entity_summary_stats['unverified_sheet_accounts_count'] += 1
                    issue_category = 'Unverified Sheet Data'
                    error_reason = f"Unverified from sheet (source: {s['follower_source']})"

                handle = str(s['handle'] or '').strip()
                sheet_handle = str(s['sheet_handle'] or handle or '').strip()
                url = str(s['profile_url'] or '').strip()

                row = {
                    'Entity ID': eid,
                    'Entity Name': e['name'],
                    'Entity Type': e_type.capitalize(),
                    'Category': e['category_tag'],
                    'Email': e['email'] or '',
                    'Phone': e['phone'] or '',
                    'Country': e['country'] or '',
                    'Disciplines': e['disciplines'] or '',
                    'Total Followers': e['total_followers'] or 0,
                    'Platform': (s['platform'] or '').capitalize(),
                    'Current Handle': handle,
                    'Original Sheet Handle': sheet_handle,
                    'Profile URL': url,
                    'Followers on Platform': s['current_followers'] or 0,
                    'Issue Category': issue_category,
                    'Error / Reason': error_reason,
                    'Other Verified Platforms': other_verified_str,
                    'Review Status': 'Needs Review',
                    'Assigned Reviewer': '',
                    'Proposed Handle / Fix': '',
                    'Reviewer Notes': ''
                }
                review_rows_all.append(row)
                if is_unreach:
                    broken_rows.append(row)

                if e_type == 'creator':
                    creators_review_rows.append(row)
                else:
                    partners_review_rows.append(row)

    df_all = pd.DataFrame(review_rows_all)
    df_creators = pd.DataFrame(creators_review_rows)
    df_partners = pd.DataFrame(partners_review_rows)
    df_broken = pd.DataFrame(broken_rows)

    print(f"Total unverified rows compiled: {len(df_all)}")
    print(f"Creators rows: {len(df_creators)} (across {entity_summary_stats['unverified_creators_count']} creators)")
    print(f"Partners rows: {len(df_partners)} (across {entity_summary_stats['unverified_partners_count']} partners)")
    print(f"Broken / 404 rows: {len(df_broken)}")

    # 1. Export CSV
    df_all.to_csv(CSV_OUTPUT, index=False, encoding='utf-8')
    print(f"Saved CSV review file to: {CSV_OUTPUT}")

    # 2. Build Multi-tab Excel Workbook with OpenPyXL
    wb = openpyxl.Workbook()
    wb.remove(wb.active) # Remove default sheet

    # Typography & Styles
    font_family = "Segoe UI"
    header_font = Font(name=font_family, size=11, bold=True, color="FFFFFF")
    navy_fill = PatternFill(start_color="1E3A8A", end_color="1E3A8A", fill_type="solid") # Royal Navy
    red_header_fill = PatternFill(start_color="991B1B", end_color="991B1B", fill_type="solid") # Red for Broken sheet
    gold_header_fill = PatternFill(start_color="B45309", end_color="B45309", fill_type="solid") # Amber for Creators
    partner_header_fill = PatternFill(start_color="065F46", end_color="065F46", fill_type="solid") # Emerald for Partners

    header_alignment = Alignment(horizontal="center", vertical="center", wrap_text=True)
    thin_side = Side(style='thin', color='CBD5E1')
    cell_border = Border(left=thin_side, right=thin_side, top=thin_side, bottom=thin_side)
    thick_bottom = Side(style='medium', color='1E3A8A')
    header_border = Border(left=thin_side, right=thin_side, top=thin_side, bottom=thick_bottom)

    title_font = Font(name=font_family, size=16, bold=True, color="1E3A8A")
    subtitle_font = Font(name=font_family, size=10, italic=True, color="64748B")
    section_font = Font(name=font_family, size=12, bold=True, color="0F172A")
    body_font = Font(name=font_family, size=10, color="0F172A")
    bold_body_font = Font(name=font_family, size=10, bold=True, color="0F172A")
    kpi_number_font = Font(name=font_family, size=16, bold=True, color="1E3A8A")
    kpi_label_font = Font(name=font_family, size=9, bold=True, color="475569")

    zebra_fill = PatternFill(start_color="F8FAFC", end_color="F8FAFC", fill_type="solid")
    white_fill = PatternFill(start_color="FFFFFF", end_color="FFFFFF", fill_type="solid")
    rose_highlight_fill = PatternFill(start_color="FEE2E2", end_color="FEE2E2", fill_type="solid") # Soft rose for 404
    amber_highlight_fill = PatternFill(start_color="FEF3C7", end_color="FEF3C7", fill_type="solid") # Soft amber for unverified sheet

    # ----------------------------------------------------
    # TAB 1: Review Guide & Summary
    # ----------------------------------------------------
    ws_ov = wb.create_sheet(title="Review Guide & Summary")
    ws_ov.views.sheetView[0].showGridLines = True

    # Title
    ws_ov.cell(row=2, column=2, value="StreamHorse Network — Creator Verification Review Dossier").font = title_font
    now_str = datetime.now().strftime("%B %d, %Y at %I:%M %p")
    ws_ov.cell(row=3, column=2, value=f"Generated on {now_str} | Database: backend/data/network.db | Prepared for 2-Person Quality Review").font = subtitle_font

    # Overview Metrics Table
    ws_ov.cell(row=5, column=2, value="Review Scope & Key Metrics").font = section_font
    
    kpis = [
        ("Total Cohort Entities", entity_summary_stats['total_entities']),
        ("Fully Live Verified Entities", entity_summary_stats['total_entities'] - (entity_summary_stats['unverified_creators_count'] + entity_summary_stats['unverified_partners_count'])),
        ("Total Entities Needing Review", entity_summary_stats['unverified_creators_count'] + entity_summary_stats['unverified_partners_count']),
        ("Creators Needing Review (Form Responses 1)", entity_summary_stats['unverified_creators_count']),
        ("Creators with Broken / 404 Links", entity_summary_stats['broken_creators_count']),
        ("Legacy Partners Needing Review", entity_summary_stats['unverified_partners_count']),
        ("Partners with Broken / 404 Links", entity_summary_stats['broken_partners_count']),
        ("Total Problematic Social Accounts", entity_summary_stats['total_unverified_accounts']),
        ("Confirmed 404 / Broken Handles", entity_summary_stats['broken_accounts_count']),
        ("Unverified Sheet Handles (Pending Scrape)", entity_summary_stats['unverified_sheet_accounts_count'])
    ]

    r_idx = 7
    ws_ov.cell(row=6, column=2, value="Metric Description").font = Font(name=font_family, size=10, bold=True, color="FFFFFF")
    ws_ov.cell(row=6, column=2).fill = navy_fill
    ws_ov.cell(row=6, column=2).alignment = Alignment(horizontal="left", vertical="center")

    ws_ov.cell(row=6, column=3, value="Count").font = Font(name=font_family, size=10, bold=True, color="FFFFFF")
    ws_ov.cell(row=6, column=3).fill = navy_fill
    ws_ov.cell(row=6, column=3).alignment = Alignment(horizontal="center", vertical="center")

    for label, val in kpis:
        c_fill = rose_highlight_fill if "Broken" in label else (amber_highlight_fill if "Needing Review" in label else (zebra_fill if r_idx % 2 == 1 else white_fill))
        c1 = ws_ov.cell(row=r_idx, column=2, value=label)
        c1.font = bold_body_font if "Needing Review" in label or "Broken" in label else body_font
        c1.border = cell_border
        c1.fill = c_fill

        c2 = ws_ov.cell(row=r_idx, column=3, value=val)
        c2.font = bold_body_font
        c2.border = cell_border
        c2.alignment = Alignment(horizontal="right", vertical="center")
        c2.number_format = "#,##0"
        c2.fill = c_fill
        r_idx += 1

    # Review Instructions & SOP
    ws_ov.cell(row=r_idx + 2, column=2, value="Standard Operating Procedure (SOP) for Reviewers").font = section_font
    
    sop_steps = [
        ("Step 1: Assign Rows", "Assign creators between Reviewer 1 and Reviewer 2 using the 'Assigned Reviewer' column in tabs 2 or 3."),
        ("Step 2: Inspect Error Reason", "Check column 'Error / Reason'. If it says 'Account not found (404) or suspended', the creator changed their handle, the link has a typo, or the account was deleted."),
        ("Step 3: Cross-Reference Active Identity", "Check 'Other Verified Platforms' column to see their active handles on Instagram/TikTok/YouTube. Many creators rebrand to the same handle across platforms."),
        ("Step 4: Search & Confirm New Handle", "Open the platform or search Google: '[Creator Name] [Platform] equestrian'. Identify their active profile URL and current handle."),
        ("Step 5: Apply & Live-Verify Fix", "Use the StreamHorse Web App (Click 'Edit Handles' on the creator's row -> enter new handle -> click '⚡ Verify') or run: node scripts/manage_handle.js --id <ID> --platform <platform> --handle <new_handle> --verify"),
        ("Step 6: Update Review Status", "Mark status as: 'Resolved', 'Account Deleted', 'Contacted Creator', or 'Could Not Find'.")
    ]

    r_sop = r_idx + 4
    for step_num, step_desc in sop_steps:
        ws_ov.cell(row=r_sop, column=2, value=step_num).font = bold_body_font
        ws_ov.cell(row=r_sop, column=2).alignment = Alignment(vertical="center")
        ws_ov.cell(row=r_sop, column=3, value=step_desc).font = body_font
        ws_ov.cell(row=r_sop, column=3).alignment = Alignment(vertical="center", wrap_text=True)
        r_sop += 1

    ws_ov.column_dimensions['A'].width = 4
    ws_ov.column_dimensions['B'].width = 38
    ws_ov.column_dimensions['C'].width = 85

    # Helper function to add structured review data sheet
    def add_review_sheet(title, df, header_bg_fill):
        ws = wb.create_sheet(title=title)
        ws.views.sheetView[0].showGridLines = True
        ws.freeze_panes = 'C2' # Freeze Entity ID & Name

        if df.empty or len(df.columns) == 0:
            ws.cell(row=1, column=1, value="Status").font = header_font
            ws.cell(row=2, column=1, value="All accounts in this category have been successfully verified!").font = body_font
            return

        headers = list(df.columns)
        for col_idx, h in enumerate(headers, start=1):
            cell = ws.cell(row=1, column=col_idx, value=str(h))
            cell.font = header_font
            cell.fill = header_bg_fill
            cell.alignment = header_alignment
            cell.border = header_border

        last_col = get_column_letter(len(headers))
        ws.auto_filter.ref = f"A1:{last_col}{len(df) + 1}"

        for r_num, row_data in df.iterrows():
            current_r = r_num + 2
            is_404 = '404' in str(row_data.get('Issue Category', '')) or '404' in str(row_data.get('Error / Reason', ''))
            
            # Row fill
            if is_404:
                row_fill = rose_highlight_fill if r_num % 2 == 1 else PatternFill(start_color="FFF1F2", end_color="FFF1F2", fill_type="solid")
            else:
                row_fill = zebra_fill if r_num % 2 == 1 else white_fill

            for col_idx, h in enumerate(headers, start=1):
                val = row_data[h]
                cell_val = "" if pd.isna(val) or val is None else val
                cell = ws.cell(row=current_r, column=col_idx, value=cell_val)
                cell.font = body_font
                cell.fill = row_fill
                cell.border = cell_border

                # Formatting
                if h in ['Total Followers', 'Followers on Platform']:
                    cell.number_format = "#,##0"
                    cell.alignment = Alignment(horizontal="right", vertical="center")
                elif h in ['Entity ID', 'Platform', 'Review Status', 'Issue Category', 'Assigned Reviewer']:
                    cell.alignment = Alignment(horizontal="center", vertical="center")
                    if h == 'Issue Category' and is_404:
                        cell.font = bold_body_font
                elif h in ['Profile URL'] and str(cell_val).startswith('http'):
                    cell.hyperlink = str(cell_val)
                    cell.font = Font(name=font_family, size=10, color="2563EB", underline="single")
                    cell.alignment = Alignment(horizontal="left", vertical="center")
                else:
                    cell.alignment = Alignment(horizontal="left", vertical="center")

        # Auto column widths
        for col_idx, h in enumerate(headers, start=1):
            col_letter = get_column_letter(col_idx)
            header_len = len(str(h))
            sample_vals = df[h].dropna().head(60).astype(str)
            max_len = header_len
            for s in sample_vals:
                if len(s) > max_len:
                    max_len = len(s)
            ws.column_dimensions[col_letter].width = min(max(max_len + 3, 13), 48)

    # ----------------------------------------------------
    # TAB 2: Creators Needing Review (52 Creators)
    # ----------------------------------------------------
    add_review_sheet(
        title=f"Creators Review ({len(df_creators)})"[:31],
        df=df_creators,
        header_bg_fill=gold_header_fill
    )

    # ----------------------------------------------------
    # TAB 3: Broken & 404 Links Only (89 Accounts)
    # ----------------------------------------------------
    add_review_sheet(
        title=f"Broken & 404 Links ({len(df_broken)})"[:31],
        df=df_broken,
        header_bg_fill=red_header_fill
    )

    # ----------------------------------------------------
    # TAB 4: Legacy Partners Review (50 Partners)
    # ----------------------------------------------------
    add_review_sheet(
        title=f"Legacy Partners ({len(df_partners)})"[:31],
        df=df_partners,
        header_bg_fill=partner_header_fill
    )

    # ----------------------------------------------------
    # TAB 5: All Unverified Accounts (139 Accounts)
    # ----------------------------------------------------
    add_review_sheet(
        title=f"All Unverified ({len(df_all)})"[:31],
        df=df_all,
        header_bg_fill=navy_fill
    )

    wb.save(EXCEL_OUTPUT)
    print(f"Saved Excel review workbook to: {EXCEL_OUTPUT}")

    # 3. Build Markdown Report Dossier
    generate_markdown_report(df_creators, df_partners, df_broken, entity_summary_stats)
    print(f"Saved Markdown dossier to: {MD_OUTPUT}")

def generate_markdown_report(df_creators, df_partners, df_broken, stats):
    no_social_creators = (
        df_creators[df_creators['Issue Category'] == 'No Social Accounts']
        if not df_creators.empty and 'Issue Category' in df_creators.columns
        else df_creators.iloc[0:0]
    )
    no_social_count = int(no_social_creators['Entity ID'].nunique()) if len(no_social_creators) > 0 else 0
    if no_social_count > 0:
        no_social_names = ", ".join(f"`{n}`" for n in no_social_creators['Entity Name'].drop_duplicates().head(5))
        if no_social_count > 5:
            no_social_names += f", +{no_social_count - 5} more"
        no_social_line = f"- **{no_social_count} creator(s)** submitted the application form without any social media accounts attached ({no_social_names})."
    else:
        no_social_line = "- **0 creators** are missing social media accounts."

    md_lines = [
        "# StreamHorse Network — Unverified Creators & Partners Review Compilation",
        "",
        f"**Date:** {datetime.now().strftime('%B %d, %Y')}  ",
        "**Purpose:** Quality review compilation for StreamHorse Network directory verification.  ",
        f"**Files Created:**  ",
        f"- Excel Multi-Tab Workbook: `output/unverified_creators_review.xlsx`  ",
        f"- Flat CSV File: `output/unverified_creators_review.csv`  ",
        f"- Markdown Dossier: `output/unverified_creators_review.md`  ",
        "",
        "---",
        "",
        "## 1. Executive Summary & Verification Breakdown",
        "",
        "| Scope Category | Total Entities | Live Verified | Needing Review | Broken / 404 Links |",
        "| :--- | :---: | :---: | :---: | :---: |",
        f"| **Creators Cohort (Form Responses 1)** | **{stats['total_creators']}** | **{stats['total_creators'] - stats['unverified_creators_count']}** | **{stats['unverified_creators_count']}** | **{stats['broken_creators_count']}** |",
        f"| **Legacy Partners** | **{stats['total_partners']}** | **{stats['total_partners'] - stats['unverified_partners_count']}** | **{stats['unverified_partners_count']}** | **{stats['broken_partners_count']}** |",
        f"| **All Combined Network Directory** | **{stats['total_entities']}** | **{stats['total_entities'] - (stats['unverified_creators_count'] + stats['unverified_partners_count'])}** | **{stats['unverified_creators_count'] + stats['unverified_partners_count']}** | **{stats['broken_creators_count'] + stats['broken_partners_count']}** |",
        "",
        "### Key Insights for Reviewers",
        f"- **{stats['broken_accounts_count']} social accounts** returned **HTTP 404 (Not Found)**. The creator either changed their handle, rebranded, had a typo in their Google Form submission, or deleted their profile.",
        f"- **{stats['unverified_sheet_accounts_count']} social accounts** contain unverified sheet data (pending live verification / private profile).",
        no_social_line,
        "",
        "---",
        "",
        f"## 2. Creators Cohort Needing Review (Form Responses 1 — {stats['unverified_creators_count']} Creators)",
        "",
        "The following creators from the primary application cohort have at least one account that is not live verified:",
        "",
        "| ID | Creator Name | Category | Problem Platform | Current Handle | Sheet Handle | Followers | Issue / Error | Other Active Verified Channels |",
        "| :---: | :--- | :--- | :---: | :--- | :--- | :---: | :--- | :--- |"
    ]

    for _, r in df_creators.iterrows():
        eid = r['Entity ID']
        name = r['Entity Name']
        cat = r['Category']
        plat = r['Platform']
        h = f"`@{r['Current Handle']}`" if r['Current Handle'] != 'None' else 'None'
        sh = f"`@{r['Original Sheet Handle']}`" if r['Original Sheet Handle'] != 'None' and r['Original Sheet Handle'] != r['Current Handle'] else 'Same'
        fols = f"{int(r['Followers on Platform']):,}" if r['Followers on Platform'] > 0 else '0'
        issue = f"🔴 **404:** {r['Error / Reason']}" if '404' in str(r['Issue Category']) else f"⏳ {r['Issue Category']}"
        other = r['Other Verified Platforms']
        if len(other) > 40:
            other = other[:37] + "..."
        md_lines.append(f"| {eid} | **{name}** | {cat} | {plat} | {h} | {sh} | {fols} | {issue} | {other} |")

    md_lines.extend([
        "",
        "---",
        "",
        f"## 3. High-Priority Broken & 404 Accounts ({stats['broken_accounts_count']} Accounts)",
        "",
        "These accounts failed scraper verification with explicit HTTP 404 (Page Not Found). Reviewers should search Google or Instagram/TikTok/YouTube to find the creator's updated handle:",
        "",
        "| Entity ID | Entity Name | Type | Platform | Broken Handle | Reason / Error | Profile Link |",
        "| :---: | :--- | :---: | :---: | :--- | :--- | :--- |"
    ] )

    for _, r in df_broken.iterrows():
        eid = r['Entity ID']
        name = r['Entity Name']
        etype = r['Entity Type']
        plat = r['Platform']
        h = f"`@{r['Current Handle']}`"
        reason = r['Error / Reason']
        url = f"[{plat} Profile]({r['Profile URL']})" if r['Profile URL'] else "—"
        md_lines.append(f"| {eid} | **{name}** | {etype} | {plat} | {h} | {reason} | {url} |")

    md_lines.extend([
        "",
        "---",
        "",
        "## 4. How to Update & Verify Handles",
        "",
        "### In the Web Application (Recommended for UI Pairing)",
        "1. Open the dashboard at `http://localhost:5173`.",
        "2. Select the **'Needs Review'** or **'Broken Links'** tab to filter specifically for these accounts.",
        "3. Click **'Edit Handles'** on the creator row.",
        "4. Paste the updated handle and click **'⚡ Verify'**.",
        "5. If active, the badge turns green immediately and updates the follower count automatically.",
        "",
        "### Via Terminal CLI (Recommended for Fast Batch Operations)",
        "```bash",
        "# List all accounts for a creator",
        "node scripts/manage_handle.js --id <ID> --list",
        "",
        "# Update handle and immediately test live verification",
        "node scripts/manage_handle.js --id <ID> --platform instagram --handle <new_handle> --verify",
        "",
        "# Verify all platforms for a creator in 1 command",
        "node scripts/manage_handle.js --id <ID> --verify-all",
        "```",
        ""
    ])

    with open(MD_OUTPUT, 'w', encoding='utf-8') as f:
        f.write('\n'.join(md_lines))

if __name__ == '__main__':
    main()
