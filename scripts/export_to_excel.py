#!/usr/bin/env python3
"""
StreamHorse Network Database to Excel Exporter
Exports all tables, relationships, and summary metrics from SQLite (network.db)
into a formatted multi-tab Excel spreadsheet inside the 'output' directory.
"""

import os
import sys
import shutil
import sqlite3
from datetime import datetime
import pandas as pd
import openpyxl
from openpyxl.styles import Font, PatternFill, Alignment, Border, Side
from openpyxl.utils import get_column_letter

# Paths
BASE_DIR = os.path.abspath(os.path.join(os.path.dirname(__file__), '..'))
DB_PATH = os.path.join(BASE_DIR, 'backend', 'data', 'network.db')
OUTPUT_DIR = os.path.join(BASE_DIR, 'output')
PRIMARY_OUTPUT_FILE = os.path.join(OUTPUT_DIR, 'streamhorse_database.xlsx')
SECONDARY_OUTPUT_FILE = os.path.join(OUTPUT_DIR, 'database.xlsx')

def export_database():
    print(f"Connecting to database at: {DB_PATH}")
    if not os.path.exists(DB_PATH):
        raise FileNotFoundError(f"Database not found at {DB_PATH}")

    os.makedirs(OUTPUT_DIR, exist_ok=True)

    conn = sqlite3.connect(DB_PATH)
    cur = conn.cursor()
    # Checkpoint WAL to make sure all transactions are flushed
    cur.execute("PRAGMA wal_checkpoint(FULL);")

    # Load all tables
    entities_df = pd.read_sql_query("SELECT * FROM entities ORDER BY id ASC", conn)
    socials_df = pd.read_sql_query("SELECT * FROM social_accounts ORDER BY entity_id ASC, platform ASC, id ASC", conn)
    sync_log_df = pd.read_sql_query("SELECT * FROM sync_log ORDER BY id DESC", conn)
    backup_log_df = pd.read_sql_query("SELECT * FROM backup_log ORDER BY id DESC", conn)

    # 1. Build Consolidated Directory (Pivoting socials per entity)
    consolidated_rows = []
    
    # Pre-group socials by entity_id
    socials_by_entity = {}
    for _, s in socials_df.iterrows():
        eid = s['entity_id']
        if eid not in socials_by_entity:
            socials_by_entity[eid] = []
        socials_by_entity[eid].append(s)

    for _, e in entities_df.iterrows():
        eid = e['id']
        e_socials = socials_by_entity.get(eid, [])
        
        # Aggregate per platform
        platform_data = {
            'instagram': {'handles': [], 'followers': 0, 'urls': []},
            'tiktok': {'handles': [], 'followers': 0, 'urls': []},
            'youtube': {'handles': [], 'followers': 0, 'urls': []},
            'facebook': {'handles': [], 'followers': 0, 'urls': []},
            'twitter': {'handles': [], 'followers': 0, 'urls': []},
        }

        for s in e_socials:
            p = str(s['platform']).lower()
            if p in platform_data:
                h = s['handle']
                if pd.notnull(h) and str(h).strip():
                    platform_data[p]['handles'].append(str(h).strip())
                f = s['current_followers']
                if pd.notnull(f) and f > 0:
                    platform_data[p]['followers'] += int(f)
                u = s['profile_url']
                if pd.notnull(u) and str(u).strip() and str(u).strip() not in platform_data[p]['urls']:
                    platform_data[p]['urls'].append(str(u).strip())

        row = {
            'Entity ID': eid,
            'Name': e['name'],
            'Category': e['category_tag'],
            'Entity Type': e['entity_type'],
            'Partnership Status': e['partnership_status'],
            'Date Applied': e.get('date_applied') or '',
            'Funnel Color': e.get('funnel_color') or '',
            'Funnel Stage': e.get('funnel_stage_label') or '',
            'Funnel Progress (%)': e.get('funnel_progress') or 0,
            'Had 1st Call': 'Yes' if e.get('had_first_call') else 'No',
            'Sent Terms': 'Yes' if e.get('sent_terms') else 'No',
            'Agreed Terms': 'Yes' if e.get('agreed_terms') else (e.get('agreed_terms_raw') or 'No'),
            'Had 2nd Call': 'Yes' if e.get('had_second_call') else 'No',
            'Sent Requirements': 'Yes' if e.get('sent_requirements') else 'No',
            'Confirmed Requirements': 'Yes' if e.get('confirmed_requirements') else 'No',
            'Signed Exclusive': 'Yes' if e.get('signed_exclusive') else 'No',
            'Funnel Notes': e.get('funnel_notes') or '',
            'Total Followers': e['total_followers'],
            'Monthly Impressions': e['monthly_impressions'],
            'Review Status': e['review_status'],
            'Health Status': e['health_status'],
            'Instagram Handles': ', '.join(platform_data['instagram']['handles']),
            'Instagram Followers': platform_data['instagram']['followers'],
            'Instagram URL': ', '.join(platform_data['instagram']['urls']),
            'TikTok Handles': ', '.join(platform_data['tiktok']['handles']),
            'TikTok Followers': platform_data['tiktok']['followers'],
            'TikTok URL': ', '.join(platform_data['tiktok']['urls']),
            'YouTube Handles': ', '.join(platform_data['youtube']['handles']),
            'YouTube Followers': platform_data['youtube']['followers'],
            'YouTube URL': ', '.join(platform_data['youtube']['urls']),
            'Facebook Handles': ', '.join(platform_data['facebook']['handles']),
            'Facebook Followers': platform_data['facebook']['followers'],
            'Facebook URL': ', '.join(platform_data['facebook']['urls']),
            'Twitter Handles': ', '.join(platform_data['twitter']['handles']),
            'Twitter Followers': platform_data['twitter']['followers'],
            'Twitter URL': ', '.join(platform_data['twitter']['urls']),
            'Email': e['email'] or '',
            'Phone': e['phone'] or '',
            'City': e['city'] or '',
            'State': e['state'] or '',
            'Country': e['country'] or '',
            'Disciplines': e['disciplines'] or '',
            'Content Mediums': e['content_mediums'] or '',
            'Livestream URL': e['livestream_url'] or '',
            'Timezone': e['timezone'] or '',
            'First Synced At': e['first_synced_at'] or '',
            'Last Synced At': e['last_synced_at'] or ''
        }
        consolidated_rows.append(row)
    
    consolidated_df = pd.DataFrame(consolidated_rows)

    # 2. Build All Socials Joined view
    joined_query = """
        SELECT 
            sa.id AS account_id,
            e.id AS entity_id,
            e.name AS entity_name,
            e.category_tag,
            e.entity_type,
            e.partnership_status,
            sa.platform,
            sa.handle,
            sa.current_followers,
            sa.profile_url,
            sa.follower_source,
            sa.handle_source,
            sa.sheet_handle,
            sa.is_api_authorized,
            sa.is_unreachable,
            sa.unreachable_reason,
            sa.last_scraped_at,
            sa.last_updated_at,
            e.email AS entity_email,
            e.phone AS entity_phone,
            e.city AS entity_city,
            e.state AS entity_state,
            e.country AS entity_country,
            e.disciplines AS entity_disciplines
        FROM social_accounts sa
        JOIN entities e ON sa.entity_id = e.id
        ORDER BY e.name ASC, sa.platform ASC, sa.id ASC
    """
    joined_df = pd.read_sql_query(joined_query, conn)

    # Clean entities raw payload column if null/empty
    if 'raw_scraper_payload' in entities_df.columns:
        entities_df['raw_scraper_payload'] = entities_df['raw_scraper_payload'].fillna('')

    # 3. Build Unverified / Needs Review view
    unverified_query = """
        SELECT 
            sa.id AS account_id,
            e.id AS entity_id,
            e.name AS entity_name,
            e.category_tag,
            e.entity_type,
            sa.platform,
            sa.handle,
            sa.sheet_handle,
            sa.current_followers,
            sa.profile_url,
            CASE 
                WHEN sa.is_unreachable = 1 THEN 'Broken Link / Deleted (404)'
                ELSE 'Unverified Sheet Data'
            END AS issue_category,
            COALESCE(sa.unreachable_reason, 'Unverified from sheet') AS error_reason,
            sa.follower_source,
            sa.handle_source,
            e.email AS entity_email,
            e.phone AS entity_phone,
            e.country AS entity_country
        FROM social_accounts sa
        JOIN entities e ON sa.entity_id = e.id
        WHERE sa.is_unreachable = 1 OR sa.follower_source != 'scraped'
        ORDER BY sa.is_unreachable DESC, e.name ASC, sa.platform ASC
    """
    unverified_df = pd.read_sql_query(unverified_query, conn)

    print("Creating Excel workbook with OpenPyXL...")
    wb = openpyxl.Workbook()
    # Remove default sheet
    wb.remove(wb.active)

    # Styles
    font_family = "Segoe UI"
    header_font = Font(name=font_family, size=11, bold=True, color="FFFFFF")
    header_fill = PatternFill(start_color="1E3A8A", end_color="1E3A8A", fill_type="solid") # Deep Royal Navy
    header_alignment = Alignment(horizontal="center", vertical="center", wrap_text=True)

    kpi_title_font = Font(name=font_family, size=16, bold=True, color="1E3A8A")
    kpi_sub_font = Font(name=font_family, size=10, italic=True, color="64748B")
    section_font = Font(name=font_family, size=13, bold=True, color="0F172A")
    card_label_font = Font(name=font_family, size=10, bold=True, color="475569")
    card_val_font = Font(name=font_family, size=14, bold=True, color="1E3A8A")

    data_font = Font(name=font_family, size=10, color="0F172A")
    data_font_bold = Font(name=font_family, size=10, bold=True, color="0F172A")
    zebra_fill = PatternFill(start_color="F8FAFC", end_color="F8FAFC", fill_type="solid") # Very subtle slate tint
    white_fill = PatternFill(start_color="FFFFFF", end_color="FFFFFF", fill_type="solid")

    thin_border_side = Side(style='thin', color='E2E8F0')
    cell_border = Border(left=thin_border_side, right=thin_border_side, top=thin_border_side, bottom=thin_border_side)
    thick_bottom_side = Side(style='medium', color='1E3A8A')
    header_border = Border(left=thin_border_side, right=thin_border_side, top=thin_border_side, bottom=thick_bottom_side)

    # ==========================================
    # SHEET 1: OVERVIEW & SUMMARY
    # ==========================================
    ws_ov = wb.create_sheet(title="Overview")
    ws_ov.views.sheetView[0].showGridLines = True

    # Title Banner
    ws_ov.cell(row=2, column=2, value="StreamHorse Network Directory - Database Export").font = kpi_title_font
    now_str = datetime.now().strftime("%B %d, %Y at %I:%M %p")
    ws_ov.cell(row=3, column=2, value=f"Generated on: {now_str} | Source Database: backend/data/network.db").font = kpi_sub_font

    # KPI Block
    ws_ov.cell(row=5, column=2, value="Database Overview & Key Metrics").font = section_font
    
    kpis = [
        ("Total Entities", len(entities_df), "#,##0"),
        ("Total Social Accounts", len(socials_df), "#,##0"),
        ("Total Audience Reach", int(entities_df['total_followers'].sum()), "#,##0"),
        ("Total Monthly Impressions", int(entities_df['monthly_impressions'].sum()), "#,##0"),
        ("Avg Followers / Entity", int(entities_df['total_followers'].mean()), "#,##0"),
        ("Total Sync Logs Recorded", len(sync_log_df), "#,##0"),
        ("Cohort Backups Recorded", len(backup_log_df), "#,##0"),
        ("Active Distinct Categories", int(entities_df['category_tag'].nunique()), "#,##0")
    ]

    # Render KPI Cards in a neat 2-row grid (columns B through E)
    card_border = Border(
        left=Side(style='thin', color='CBD5E1'),
        right=Side(style='thin', color='CBD5E1'),
        top=Side(style='thin', color='CBD5E1'),
        bottom=Side(style='thin', color='CBD5E1')
    )
    card_bg = PatternFill(start_color="F1F5F9", end_color="F1F5F9", fill_type="solid")

    for i, (label, val, num_fmt) in enumerate(kpis):
        r_start = 7 + (i // 4) * 3
        c = 2 + (i % 4) * 2
        
        # Label cell
        lbl_cell = ws_ov.cell(row=r_start, column=c, value=label.upper())
        lbl_cell.font = card_label_font
        lbl_cell.alignment = Alignment(horizontal="center", vertical="center")
        lbl_cell.fill = card_bg
        lbl_cell.border = card_border

        # Merge 2 columns for card width
        ws_ov.merge_cells(start_row=r_start, start_column=c, end_row=r_start, end_column=c+1)
        ws_ov.cell(row=r_start, column=c+1).border = card_border

        # Value cell
        val_cell = ws_ov.cell(row=r_start+1, column=c, value=val)
        val_cell.font = card_val_font
        val_cell.number_format = num_fmt
        val_cell.alignment = Alignment(horizontal="center", vertical="center")
        val_cell.fill = white_fill
        val_cell.border = card_border
        
        ws_ov.merge_cells(start_row=r_start+1, start_column=c, end_row=r_start+1, end_column=c+1)
        ws_ov.cell(row=r_start+1, column=c+1).border = card_border

    # Platform Breakdown Table
    ws_ov.cell(row=14, column=2, value="Social Accounts by Platform").font = section_font
    plat_headers = ["Platform", "Total Accounts", "Active Handles", "Total Followers", "Avg Followers"]
    for ci, h in enumerate(plat_headers):
        cell = ws_ov.cell(row=16, column=2 + ci, value=h)
        cell.font = header_font
        cell.fill = header_fill
        cell.alignment = Alignment(horizontal="center", vertical="center")
        cell.border = header_border

    plat_summary = socials_df.groupby('platform').agg(
        total_accounts=('id', 'count'),
        active_handles=('handle', lambda x: x.notnull().sum()),
        total_followers=('current_followers', 'sum'),
        avg_followers=('current_followers', 'mean')
    ).reset_index()

    for ri, r in plat_summary.iterrows():
        row_idx = 17 + ri
        fill = zebra_fill if ri % 2 == 1 else white_fill
        vals = [r['platform'].capitalize(), r['total_accounts'], r['active_handles'], r['total_followers'], int(r['avg_followers'])]
        for ci, v in enumerate(vals):
            c = ws_ov.cell(row=row_idx, column=2 + ci, value=v)
            c.font = data_font
            c.fill = fill
            c.border = cell_border
            if ci in [1, 2, 3, 4]:
                c.number_format = "#,##0"
                c.alignment = Alignment(horizontal="right", vertical="center")
            else:
                c.alignment = Alignment(horizontal="left", vertical="center")

    # Category Breakdown Table
    cat_start_row = 17 + len(plat_summary) + 2
    ws_ov.cell(row=cat_start_row, column=2, value="Entities by Category Tag").font = section_font
    cat_headers = ["Category Tag", "Entity Count", "% of Directory", "Total Followers", "Total Monthly Impressions"]
    for ci, h in enumerate(cat_headers):
        cell = ws_ov.cell(row=cat_start_row + 2, column=2 + ci, value=h)
        cell.font = header_font
        cell.fill = header_fill
        cell.alignment = Alignment(horizontal="center", vertical="center")
        cell.border = header_border

    cat_summary = entities_df.groupby('category_tag').agg(
        entity_count=('id', 'count'),
        total_followers=('total_followers', 'sum'),
        total_impressions=('monthly_impressions', 'sum')
    ).reset_index().sort_values(by='entity_count', ascending=False)

    total_e = len(entities_df)
    for ri, r in cat_summary.iterrows():
        row_idx = cat_start_row + 3 + ri
        fill = zebra_fill if ri % 2 == 1 else white_fill
        pct = r['entity_count'] / total_e
        vals = [r['category_tag'], r['entity_count'], pct, r['total_followers'], r['total_impressions']]
        for ci, v in enumerate(vals):
            c = ws_ov.cell(row=row_idx, column=2 + ci, value=v)
            c.font = data_font
            c.fill = fill
            c.border = cell_border
            if ci == 0:
                c.alignment = Alignment(horizontal="left", vertical="center")
            elif ci == 1:
                c.number_format = "#,##0"
                c.alignment = Alignment(horizontal="right", vertical="center")
            elif ci == 2:
                c.number_format = "0.0%"
                c.alignment = Alignment(horizontal="right", vertical="center")
            else:
                c.number_format = "#,##0"
                c.alignment = Alignment(horizontal="right", vertical="center")

    # Set column widths for Overview
    ws_ov.column_dimensions['A'].width = 4
    ws_ov.column_dimensions['B'].width = 32
    ws_ov.column_dimensions['C'].width = 18
    ws_ov.column_dimensions['D'].width = 18
    ws_ov.column_dimensions['E'].width = 20
    ws_ov.column_dimensions['F'].width = 24
    ws_ov.column_dimensions['G'].width = 18
    ws_ov.column_dimensions['H'].width = 18
    ws_ov.column_dimensions['I'].width = 18

    # Helper function to add a standard data sheet
    def add_table_sheet(title, df, integer_cols=None, date_cols=None, center_cols=None):
        print(f"Adding sheet: {title} ({len(df)} rows, {len(df.columns)} columns)...")
        ws = wb.create_sheet(title=title)
        ws.views.sheetView[0].showGridLines = True
        ws.freeze_panes = 'A2'

        integer_cols = integer_cols or []
        date_cols = date_cols or []
        center_cols = center_cols or []

        # Headers
        headers = list(df.columns)
        for col_idx, h in enumerate(headers, start=1):
            cell = ws.cell(row=1, column=col_idx, value=str(h))
            cell.font = header_font
            cell.fill = header_fill
            cell.alignment = header_alignment
            cell.border = header_border

        # Enable auto-filter
        last_col_letter = get_column_letter(len(headers))
        ws.auto_filter.ref = f"A1:{last_col_letter}{len(df) + 1}"

        # Write Data
        for row_idx, row in df.iterrows():
            current_row = row_idx + 2
            fill = zebra_fill if row_idx % 2 == 1 else white_fill
            for col_idx, h in enumerate(headers, start=1):
                val = row[h]
                # Replace None or NaN with empty string
                if pd.isna(val) or val is None:
                    cell_val = ""
                else:
                    cell_val = val

                cell = ws.cell(row=current_row, column=col_idx, value=cell_val)
                cell.font = data_font
                cell.fill = fill
                cell.border = cell_border

                # Formats
                if h in integer_cols and isinstance(cell_val, (int, float)) and not pd.isna(cell_val):
                    cell.number_format = "#,##0"
                    cell.alignment = Alignment(horizontal="right", vertical="center")
                elif h in center_cols:
                    cell.alignment = Alignment(horizontal="center", vertical="center")
                elif isinstance(cell_val, (int, float)) and not pd.isna(cell_val) and h.endswith(('_id', 'id', '_number', 'code', 'zip')):
                    cell.alignment = Alignment(horizontal="center", vertical="center")
                else:
                    cell.alignment = Alignment(horizontal="left", vertical="center")

        # Auto-fit column widths
        for col_idx, h in enumerate(headers, start=1):
            col_letter = get_column_letter(col_idx)
            header_len = len(str(h))
            # sample first 50 rows for max content length
            max_len = header_len
            sample_vals = df[h].dropna().head(100).astype(str)
            for s in sample_vals:
                if len(s) > max_len:
                    max_len = len(s)
            
            # Clamp width between 12 and 50 characters
            calc_width = min(max(max_len + 3, 12), 50)
            ws.column_dimensions[col_letter].width = calc_width

        return ws

    # ==========================================
    # SHEET 2: Consolidated Directory
    # ==========================================
    add_table_sheet(
        title="Consolidated Directory",
        df=consolidated_df,
        integer_cols=['Total Followers', 'Monthly Impressions', 'Instagram Followers', 'TikTok Followers', 'YouTube Followers', 'Facebook Followers', 'Twitter Followers'],
        center_cols=['Entity ID', 'Entity Type', 'Partnership Status', 'Review Status', 'Health Status', 'Country', 'Timezone']
    )

    # ==========================================
    # SHEET 3: Entities (Raw Table)
    # ==========================================
    add_table_sheet(
        title="Entities",
        df=entities_df,
        integer_cols=['total_followers', 'monthly_impressions', 'source_row_number'],
        center_cols=['id', 'entity_type', 'partnership_status', 'category_source', 'disciplines_source', 'sync_state', 'is_locked', 'review_status', 'health_status']
    )

    # ==========================================
    # SHEET 4: Social Accounts (Raw Table)
    # ==========================================
    add_table_sheet(
        title="Social Accounts",
        df=socials_df,
        integer_cols=['current_followers'],
        center_cols=['id', 'entity_id', 'platform', 'is_api_authorized', 'follower_source', 'handle_source', 'is_unreachable']
    )

    # ==========================================
    # SHEET 5: All Socials (Joined)
    # ==========================================
    add_table_sheet(
        title="All Socials Joined",
        df=joined_df,
        integer_cols=['current_followers'],
        center_cols=['account_id', 'entity_id', 'platform', 'follower_source', 'handle_source', 'is_api_authorized', 'is_unreachable']
    )

    # ==========================================
    # SHEET 6: Needs Review (Unverified & Broken)
    # ==========================================
    add_table_sheet(
        title="Needs Review (Unverified)",
        df=unverified_df,
        integer_cols=['current_followers'],
        center_cols=['account_id', 'entity_id', 'platform', 'entity_type', 'issue_category', 'follower_source', 'handle_source']
    )

    # ==========================================
    # SHEET 6: Sync Log
    # ==========================================
    add_table_sheet(
        title="Sync Log",
        df=sync_log_df,
        integer_cols=['rows_read', 'rows_created', 'rows_updated'],
        center_cols=['id', 'status']
    )

    # ==========================================
    # SHEET 7: Backup Log
    # ==========================================
    add_table_sheet(
        title="Backup Log",
        df=backup_log_df,
        integer_cols=['records_count', 'file_size_bytes'],
        center_cols=['id', 'status']
    )

    # Save to files
    print(f"Saving primary Excel file to: {PRIMARY_OUTPUT_FILE}")
    wb.save(PRIMARY_OUTPUT_FILE)

    print(f"Copying to secondary Excel file: {SECONDARY_OUTPUT_FILE}")
    shutil.copyfile(PRIMARY_OUTPUT_FILE, SECONDARY_OUTPUT_FILE)

    print("Export complete!")
    print(f"Primary file size: {os.path.getsize(PRIMARY_OUTPUT_FILE):,} bytes")
    print(f"Location: {PRIMARY_OUTPUT_FILE}")

    conn.close()

if __name__ == '__main__':
    export_database()
