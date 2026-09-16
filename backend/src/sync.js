const fs = require('fs');
const path = require('path');
const db = require('./db');
const { getSheetsClient } = require('./sheetsClient');
const { parseRowWithHeaders } = require('./parser');
const {
  enrichInstagramFollowers,
  recalculateEntityFollowers,
  verifyInstagramAccount,
  verifyDiscrepantInstagramAccounts
} = require('./scrapers/enrich');

function readCsvRows(filePath) {
  const content = fs.readFileSync(filePath, 'utf8');
  const rows = [];
  let currentRow = [];
  let currentVal = '';
  let inQuotes = false;

  for (let i = 0; i < content.length; i++) {
    const char = content[i];
    const nextChar = content[i + 1];

    if (char === '"') {
      if (inQuotes && nextChar === '"') {
        currentVal += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (char === ',' && !inQuotes) {
      currentRow.push(currentVal);
      currentVal = '';
    } else if ((char === '\r' || char === '\n') && !inQuotes) {
      if (char === '\r' && nextChar === '\n') {
        i++;
      }
      currentRow.push(currentVal);
      if (currentRow.some(c => c.trim().length > 0)) {
        rows.push(currentRow);
      }
      currentRow = [];
      currentVal = '';
    } else {
      currentVal += char;
    }
  }
  if (currentVal.length > 0 || currentRow.length > 0) {
    currentRow.push(currentVal);
    if (currentRow.some(c => c.trim().length > 0)) {
      rows.push(currentRow);
    }
  }
  return rows;
}

function buildHeaderMap(headers) {
  const map = {};
  headers.forEach((h, idx) => {
    const col = String(h).toLowerCase();
    if (col.includes('name') && !col.includes('user') && map.name === undefined) map.name = idx;
    else if (col.includes('email') && map.email === undefined) map.email = idx;
    else if (col.includes('phone') && map.phone === undefined) map.phone = idx;
    else if ((col.includes('birth') || col.includes('formation')) && map.dob === undefined) map.dob = idx;
    else if (col.includes('address') && map.address === undefined) map.address = idx;
    else if (col.includes('discipline') && map.disciplines === undefined) map.disciplines = idx;
    else if (col.includes('content medium') && map.mediums === undefined) map.mediums = idx;
    else if ((col.includes('total followers') || col.includes('across all social')) && map.total_followers === undefined) map.total_followers = idx;
    else if ((col.includes('monthly impressions') || col.includes('average across all')) && map.impressions === undefined) map.impressions = idx;
    else if (col.includes('instagram') && map.instagram === undefined) map.instagram = idx;
    else if (col.includes('tiktok') && map.tiktok === undefined) map.tiktok = idx;
    else if (col.includes('facebook') && map.facebook === undefined) map.facebook = idx;
    else if (col.includes('youtube') && map.youtube === undefined) map.youtube = idx;
    else if (col.includes('twitter') && map.twitter === undefined) map.twitter = idx;
  });
  return map;
}

async function syncFromSheet() {
  const logStmt = db.prepare("INSERT INTO sync_log (status) VALUES (?)");
  const updateLogStmt = db.prepare(
    "UPDATE sync_log SET finished_at = datetime('now'), rows_read = ?, rows_created = ?, rows_updated = ?, status = ?, error_message = ? WHERE id = ?"
  );

  const logResult = logStmt.run('running');
  const logId = logResult.lastInsertRowid;
  let rowsRead = 0, rowsCreated = 0, rowsUpdated = 0;

  try {
    let allRows = [];
    try {
      const sheets = getSheetsClient();
      const response = await sheets.spreadsheets.values.get({
        spreadsheetId: process.env.GOOGLE_SHEET_ID,
        range: 'Form Responses 1!A1:ZZ'
      });
      allRows = response.data.values || [];
    } catch (apiErr) {
      console.warn('[sync] Google Sheets API error, falling back to bundled CSV:', apiErr.message);
      const csvPaths = [
        path.resolve(__dirname, '../../StreamHorsEngage (Responses) - Form Responses 1 (1).csv'),
        path.resolve(__dirname, '../StreamHorsEngage (Responses) - Form Responses 1 (1).csv'),
        path.resolve(process.cwd(), 'StreamHorsEngage (Responses) - Form Responses 1 (1).csv')
      ];
      const foundPath = csvPaths.find(p => fs.existsSync(p));
      if (foundPath) {
        console.log('[sync] Reading from local CSV:', foundPath);
        allRows = readCsvRows(foundPath);
      } else {
        throw apiErr;
      }
    }

    if (allRows.length === 0) {
      updateLogStmt.run(0, 0, 0, 'success', 'Empty data', logId);
      return { rowsRead: 0, rowsCreated: 0, rowsUpdated: 0 };
    }

    const headers = allRows[0];
    const headerMap = buildHeaderMap(headers);
    const dataRows = allRows.slice(1);
    rowsRead = dataRows.length;

    const findEntityStmt = db.prepare('SELECT id, category_tag, category_source FROM entities WHERE source_row_number = ?');
    const insertEntityStmt = db.prepare(
      "INSERT INTO entities (source_row_number, name, email, phone, date_of_birth_or_formation, address_raw, city, state, country, disciplines, category_tag, category_source, content_mediums, total_followers, monthly_impressions, last_synced_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))"
    );

    const updateEntityStmt = db.prepare(`
      UPDATE entities
      SET name = ?,
          email = ?,
          phone = ?,
          date_of_birth_or_formation = ?,
          address_raw = ?,
          city = ?,
          state = ?,
          country = ?,
          disciplines = ?,
          category_tag = CASE
            WHEN category_source = 'manual' THEN category_tag
            ELSE ?
          END,
          category_source = CASE
            WHEN category_source = 'manual' THEN category_source
            ELSE ?
          END,
          content_mediums = ?,
          total_followers = ?,
          monthly_impressions = ?,
          last_synced_at = datetime('now')
      WHERE source_row_number = ?
    `);

    const pruneGhostSocialsStmt = db.prepare(`
      DELETE FROM social_accounts
      WHERE (handle_source IS NULL OR handle_source != 'manual')
        AND (follower_source IS NULL OR follower_source != 'manual')
        AND (
          profile_url LIKE '%/yes%'
          OR profile_url LIKE '%/no%'
          OR profile_url LIKE '%/n/a%'
          OR profile_url LIKE '%/na%'
          OR profile_url LIKE '%/none%'
          OR profile_url LIKE '%/personal%'
          OR (handle IS NULL AND (current_followers IS NULL OR current_followers = 0))
          OR LOWER(COALESCE(handle, '')) IN ('yes', 'no', 'true', 'false', 'n/a', 'na', 'none', 'nil', 'username', 'around', 'days', 'recommend', 'retreats', 'permonth', 'personal', 'personally', 'times')
          OR LOWER(COALESCE(handle, '')) GLOB '[0-9]*[kmKM]'
          OR LOWER(COALESCE(handle, '')) GLOB '[0-9]*[mM][iI]'
        )
    `);

    const findExistingSocialStmt = db.prepare(`
      SELECT * FROM social_accounts
      WHERE entity_id = ? AND platform = ? AND (handle = ? OR sheet_handle = ?)
    `);

    const findExistingNullHandleStmt = db.prepare(`
      SELECT * FROM social_accounts
      WHERE entity_id = ? AND platform = ? AND (handle IS NULL OR handle = '')
    `);

    const updateSocialStmt = db.prepare(`
      UPDATE social_accounts
      SET handle = ?,
          sheet_handle = ?,
          profile_url = ?,
          current_followers = ?,
          follower_source = ?,
          last_updated_at = datetime('now')
      WHERE id = ?
    `);

    const insertSocialStmt = db.prepare(`
      INSERT INTO social_accounts (
        entity_id, platform, handle, sheet_handle, profile_url, current_followers, handle_source, follower_source, last_updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, 'sheet', 'sheet', datetime('now'))
    `);

    dataRows.forEach((row, idx) => {
      const rowNum = idx + 2;
      const parsed = parseRowWithHeaders(row, headerMap, rowNum);
      const existing = findEntityStmt.get(rowNum);

      let entityId;
      if (existing) {
        updateEntityStmt.run(
          parsed.entity.name, parsed.entity.email, parsed.entity.phone, parsed.entity.date_of_birth_or_formation,
          parsed.entity.address_raw, parsed.entity.city, parsed.entity.state, parsed.entity.country,
          parsed.entity.disciplines, parsed.entity.category_tag, parsed.entity.category_source || 'auto_corrected',
          parsed.entity.content_mediums, parsed.entity.total_followers, parsed.entity.monthly_impressions, rowNum
        );
        entityId = existing.id;
        rowsUpdated++;
      } else {
        const res = insertEntityStmt.run(
          rowNum, parsed.entity.name, parsed.entity.email, parsed.entity.phone, parsed.entity.date_of_birth_or_formation,
          parsed.entity.address_raw, parsed.entity.city, parsed.entity.state, parsed.entity.country,
          parsed.entity.disciplines, parsed.entity.category_tag, parsed.entity.category_source || 'auto_corrected',
          parsed.entity.content_mediums, parsed.entity.total_followers, parsed.entity.monthly_impressions
        );
        entityId = res.lastInsertRowid;
        rowsCreated++;
      }

      parsed.socialAccounts.forEach(acc => {
        let existingAcc = acc.handle
          ? findExistingSocialStmt.get(entityId, acc.platform, acc.handle, acc.handle)
          : findExistingNullHandleStmt.get(entityId, acc.platform);

        if (existingAcc) {
          // Sync Shield: Protect manual locks and live scraped counts
          const finalHandle = existingAcc.handle_source === 'manual' ? existingAcc.handle : acc.handle;
          const finalSheetHandle = acc.handle || existingAcc.sheet_handle;
          const finalProfileUrl = existingAcc.handle_source === 'manual' ? existingAcc.profile_url : acc.profile_url;

          let finalFollowers = acc.followers;
          let finalSource = 'sheet';

          if (existingAcc.follower_source === 'manual') {
            finalFollowers = existingAcc.current_followers;
            finalSource = 'manual';
          } else if (existingAcc.follower_source === 'scraped' && existingAcc.current_followers > 0) {
            finalFollowers = existingAcc.current_followers;
            finalSource = 'scraped';
          }

          updateSocialStmt.run(
            finalHandle,
            finalSheetHandle,
            finalProfileUrl,
            finalFollowers,
            finalSource,
            existingAcc.id
          );
        } else {
          try {
            insertSocialStmt.run(
              entityId,
              acc.platform,
              acc.handle,
              acc.handle,
              acc.profile_url,
              acc.followers
            );
          } catch (insertErr) {
            // In case of unique constraint conflict with another existing handle
            console.warn('[sync] Could not insert social account:', acc, insertErr.message);
          }
        }
      });

      // Synchronize entity total followers with the sum of social accounts
      recalculateEntityFollowers(entityId);
    });

    // Prune legacy ghost accounts and placeholder records
    pruneGhostSocialsStmt.run();

    updateLogStmt.run(rowsRead, rowsCreated, rowsUpdated, 'success', null, logId);

    // Live verify high-priority discrepancy accounts across YouTube, TikTok, Instagram
    verifyDiscrepantInstagramAccounts(10).catch(() => {});
    const { verifyDiscrepantAccounts } = require('./scrapers/enrich');
    verifyDiscrepantAccounts(['youtube', 'tiktok', 'instagram'], 20).catch(() => {});

    return { rowsRead, rowsCreated, rowsUpdated, verification: 'started' };
  } catch (err) {
    updateLogStmt.run(rowsRead, rowsCreated, rowsUpdated, 'failed', err.message, logId);
    throw err;
  }
}

module.exports = { syncFromSheet, buildHeaderMap, readCsvRows };
