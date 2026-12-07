const fs = require('fs');
const path = require('path');
const db = require('./db');
const { getSheetsClient } = require('./sheetsClient');
const { parseRowWithHeaders, computeHorseCreatorScore } = require('./parser');
const { recalculateEntityFollowers } = require('./scrapers/enrich');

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
    const col = String(h || '').trim().toLowerCase();
    if (col.includes('timestamp') && map.timestamp === undefined) map.timestamp = idx;
    else if (col.includes('name') && !col.includes('user') && map.name === undefined) map.name = idx;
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
    else if (col.includes('sent terms') && map.sent_terms === undefined) map.sent_terms = idx;
    else if (col.includes('agreed to terms') && map.agreed_terms === undefined) map.agreed_terms = idx;
    else if (col.includes('2nd call') && map.call2 === undefined) map.call2 = idx;
    else if (col.includes('sent req') && map.sent_requirements === undefined) map.sent_requirements = idx;
    else if (col.includes('confirm req') && map.confirmed_requirements === undefined) map.confirmed_requirements = idx;
    else if (col.includes('signed exclusive') && map.signed_exclusive === undefined) map.signed_exclusive = idx;
    else if (col === 'key' && map.key === undefined) map.key = idx;
    // 12-Question Brand Partnership Survey mapping
    else if (col.includes('platforms are you on and agree') && map.survey_platforms === undefined) map.survey_platforms = idx;
    else if (col.includes('primary social media channel') && map.survey_primary_channel === undefined) map.survey_primary_channel = idx;
    else if (col.includes('often do you post to this channel') && map.survey_post_frequency === undefined) map.survey_post_frequency = idx;
    else if (col.includes('follower count on this channel') && map.survey_channel_followers === undefined) map.survey_channel_followers = idx;
    else if (col.includes('gender breakdown of the followers') && map.survey_gender_breakdown === undefined) map.survey_gender_breakdown = idx;
    else if (col.includes('average views on your last 10') && map.survey_avg_views_10 === undefined) map.survey_avg_views_10 = idx;
    else if (col.includes('send screenshots directly from') && map.survey_screenshots === undefined) map.survey_screenshots = idx;
    else if (col.includes('partnership opportunities') && map.survey_opportunities === undefined) map.survey_opportunities = idx;
    else if (col.includes('willing to read exact copy') && map.survey_read_copy === undefined) map.survey_read_copy = idx;
    else if (col.includes('timeframe can you commit') && map.survey_turnaround === undefined) map.survey_turnaround = idx;
    else if (col.includes('prior promotional and sales deals') && map.survey_prior_deals === undefined) map.survey_prior_deals = idx;
    else if (col.includes('minimum of 180 days') && map.survey_keep_180_days === undefined) map.survey_keep_180_days = idx;
    else if (col.includes('send over all analytics') && map.survey_analytics_48h === undefined) map.survey_analytics_48h = idx;
    else if (col.includes('industries, brand categories') && map.survey_disallowed_brands === undefined) map.survey_disallowed_brands = idx;
    else if (col.includes('minimum rate for one brand campaign') && map.survey_rate === undefined) map.survey_rate = idx;
    else if (col.includes('confidential until the time of the campaign') && map.survey_confidentiality === undefined) map.survey_confidentiality = idx;
    else if (col.includes('exclusive brand partnership agent') && map.survey_exclusive_agent === undefined) map.survey_exclusive_agent = idx;
  });

  if (map.timestamp === undefined) map.timestamp = 0;
  return map;
}

function extractColorFromRgb(c) {
  if (!c) return 'NONE';
  const red = c.red || 0;
  const green = c.green || 0;
  const blue = c.blue || 0;

  if (red > 0.8 && green < 0.2 && blue < 0.2) return 'RED';
  if (green > 0.8 && red < 0.2 && blue < 0.2) return 'GREEN';
  if (red > 0.8 && green >= 0.4 && green <= 0.8 && blue < 0.2) return 'ORANGE';
  if (blue > 0.7 && red < 0.5) return 'BLUE';
  return 'NONE';
}

function colorFromKeyText(keyText) {
  if (!keyText || typeof keyText !== 'string') return 'NONE';
  const lower = keyText.toLowerCase().trim();
  if (lower.includes('not interested') || lower.includes('do not contact')) return 'RED';
  if (lower.includes('no 1st call') || lower.includes('need to schedule')) return 'GREEN';
  if (lower.includes('missed 1st call') || lower.includes('missed call')) return 'ORANGE';
  if (lower.includes('wants to join') || lower.includes('already fully accepted')) return 'BLUE';
  return 'NONE';
}

async function syncFromSheet(customRows = null) {
  const logStmt = db.prepare("INSERT INTO sync_log (status) VALUES (?)");
  const updateLogStmt = db.prepare(
    "UPDATE sync_log SET finished_at = datetime('now'), rows_read = ?, rows_created = ?, rows_updated = ?, status = ?, error_message = ? WHERE id = ?"
  );

  const logResult = logStmt.run('running');
  const logId = logResult.lastInsertRowid;
  let rowsRead = 0, rowsCreated = 0, rowsUpdated = 0;

  try {
    let allRows = customRows;
    let usedApi = false;

    if (!allRows) {
      try {
        const sheets = getSheetsClient();
        // Fetch cell values AND userEnteredFormat (backgroundColor)
        const response = await sheets.spreadsheets.get({
          spreadsheetId: process.env.GOOGLE_SHEET_ID,
          ranges: ['Form Responses 1!A1:ZZ'],
          fields: 'sheets(data(rowData(values(userEnteredFormat/backgroundColor,formattedValue))))'
        });

        const sheetData = response.data.sheets?.[0]?.data?.[0]?.rowData || [];
        if (sheetData.length > 0) {
          usedApi = true;
          allRows = [];
          sheetData.forEach((r, rowIdx) => {
            const cells = (r.values || []).map(v => (v?.formattedValue !== undefined && v?.formattedValue !== null) ? v.formattedValue : '');
            const col0Color = r.values?.[0]?.userEnteredFormat?.backgroundColor;
            const color = extractColorFromRgb(col0Color);
            cells._color = color;
            allRows.push(cells);
          });
        }
      } catch (apiErr) {
        console.warn('[sync] Google Sheets API error, falling back to bundled CSV:', apiErr.message);
        const csvPaths = [
          path.resolve(__dirname, '../../StreamHorsEngage (Responses) - Form Responses 1 (1).csv'),
          path.resolve(__dirname, '../../archive/legacy_imports/StreamHorsEngage (Responses) - Form Responses 1 (1).csv'),
          path.resolve(__dirname, '../StreamHorsEngage (Responses) - Form Responses 1 (1).csv'),
          path.resolve(process.cwd(), 'StreamHorsEngage (Responses) - Form Responses 1 (1).csv'),
          path.resolve(process.cwd(), 'archive/legacy_imports/StreamHorsEngage (Responses) - Form Responses 1 (1).csv')
        ];
        const foundPath = csvPaths.find(p => fs.existsSync(p));
        if (foundPath) {
          console.log('[sync] Reading from local CSV:', foundPath);
          allRows = readCsvRows(foundPath);
        } else {
          throw apiErr;
        }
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

    const findByEmailStmt = db.prepare(`
      SELECT id, source_row_number, name, email, phone, address_raw, city, state, state_region, country,
             category_source, disciplines_source, date_applied, funnel_color, funnel_stage, funnel_stage_label,
             funnel_progress, funnel_notes, manual_lock, locked_fields, is_locked, review_status
      FROM entities
      WHERE email IS NOT NULL AND TRIM(email) != '' AND LOWER(TRIM(email)) = LOWER(TRIM(?))
      LIMIT 1
    `);

    const findByNameStmt = db.prepare(`
      SELECT id, source_row_number, name, email, phone, address_raw, city, state, state_region, country,
             category_source, disciplines_source, date_applied, funnel_color, funnel_stage, funnel_stage_label,
             funnel_progress, funnel_notes, manual_lock, locked_fields, is_locked, review_status
      FROM entities
      WHERE name IS NOT NULL AND TRIM(name) != '' AND LOWER(TRIM(name)) = LOWER(TRIM(?))
      LIMIT 1
    `);

    const findByRowStmt = db.prepare(`
      SELECT id, source_row_number, name, email, phone, address_raw, city, state, state_region, country,
             category_source, disciplines_source, date_applied, funnel_color, funnel_stage, funnel_stage_label,
             funnel_progress, funnel_notes, manual_lock, locked_fields, is_locked, review_status
      FROM entities
      WHERE source_row_number = ?
      LIMIT 1
    `);

    const insertEntityStmt = db.prepare(`
      INSERT INTO entities (
        source_row_number, name, email, phone, date_of_birth_or_formation, address_raw, city, state, state_region, country,
        disciplines, sheet_disciplines, disciplines_source, category_tag, category_source, content_mediums,
        total_followers, monthly_impressions, date_applied, funnel_color, funnel_status_text, had_first_call,
        sent_terms, agreed_terms, agreed_terms_raw, had_second_call, sent_requirements, confirmed_requirements,
        signed_exclusive, funnel_stage, funnel_stage_label, funnel_progress, horse_creator_score,
        post_profile_verified, post_deliverables_submitted, exclusivity_status, brand_survey, brand_survey_json, brand_survey_completed,
        review_status, manual_lock, locked_fields, funnel_updated_at, last_synced_at
      ) VALUES (
        ?, ?, ?, ?, ?, ?, ?, ?, ?, ?,
        ?, ?, ?, ?, ?, ?,
        ?, ?, ?, ?, ?, ?,
        ?, ?, ?, ?, ?, ?,
        ?, ?, ?, ?, ?,
        ?, ?, ?, ?, ?, ?,
        ?, ?, ?,
        datetime('now'), datetime('now')
      )
    `);

    const updateEntityFunnelStmt = db.prepare(`
      UPDATE entities SET
        source_row_number = ?,
        date_applied = COALESCE(?, date_applied),
        funnel_color = ?,
        funnel_status_text = ?,
        had_first_call = ?,
        sent_terms = ?,
        agreed_terms = ?,
        agreed_terms_raw = ?,
        had_second_call = ?,
        sent_requirements = ?,
        confirmed_requirements = ?,
        signed_exclusive = ?,
        funnel_stage = ?,
        funnel_stage_label = ?,
        funnel_progress = ?,
        post_profile_verified = COALESCE(?, post_profile_verified),
        post_deliverables_submitted = CASE WHEN ? = 1 THEN 1 ELSE post_deliverables_submitted END,
        exclusivity_status = CASE WHEN ? != 'none' AND (exclusivity_status IS NULL OR exclusivity_status = 'none') THEN ? ELSE exclusivity_status END,
        brand_survey = COALESCE(?, brand_survey),
        brand_survey_json = COALESCE(?, brand_survey_json),
        brand_survey_completed = CASE WHEN ? = 1 THEN 1 ELSE brand_survey_completed END,
        category_tag = CASE WHEN category_source != 'manual' THEN ? ELSE category_tag END,
        category_source = CASE WHEN category_source != 'manual' THEN ? ELSE category_source END,
        disciplines = CASE WHEN disciplines_source != 'manual' THEN ? ELSE disciplines END,
        sheet_disciplines = COALESCE(?, sheet_disciplines),
        horse_creator_score = COALESCE(horse_creator_score, ?),
        city = COALESCE(?, city),
        state = COALESCE(?, state),
        state_region = COALESCE(?, state_region),
        country = COALESCE(?, country),
        funnel_updated_at = datetime('now'),
        last_synced_at = datetime('now')
      WHERE id = ?
    `);

    const pruneGhostSocialsStmt = db.prepare(`
      DELETE FROM social_accounts
      WHERE (handle_source IS NULL OR handle_source != 'manual')
        AND (follower_source IS NULL OR follower_source != 'manual')
        AND (
          (handle IS NULL AND (current_followers IS NULL OR current_followers = 0))
          OR LOWER(COALESCE(handle, '')) IN ('yes', 'no', 'true', 'false', 'n/a', 'na', 'none', 'nil', 'username', 'around', 'days', 'recommend', 'retreats', 'permonth', 'personal', 'personally', 'times', 'private', '0', '-')
          OR LOWER(COALESCE(handle, '')) GLOB '[0-9]*[kmKM]'
          OR LOWER(COALESCE(handle, '')) GLOB '[0-9]*[mM][iI]'
        )
    `);

    const insertSocialStmt = db.prepare(`
      INSERT INTO social_accounts (
        entity_id, platform, handle, sheet_handle, profile_url, current_followers, handle_source, follower_source, last_updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, 'sheet', 'sheet', datetime('now'))
    `);

    dataRows.forEach((row, idx) => {
      if (!row || !Array.isArray(row) || !row.some(c => c && String(c).trim().length > 0)) {
        return;
      }
      let rowNum = idx + 2;
      if (customRows) {
        const maxRow = db.prepare('SELECT COALESCE(MAX(source_row_number), 1000) as maxRow FROM entities').get().maxRow;
        rowNum = maxRow + idx + 1;
      }

      // Determine color if not already populated via API format
      if (!row._color || row._color === 'NONE') {
        const keyIdx = headerMap.key;
        if (keyIdx !== undefined && row[keyIdx]) {
          row._color = colorFromKeyText(row[keyIdx]);
        }
      }

      const parsed = parseRowWithHeaders(row, headerMap, rowNum);
      const rowEmail = (parsed.entity.email || '').trim();
      const rowName = (parsed.entity.name || '').trim();
      let existing = null;
      if (rowEmail) {
        existing = findByEmailStmt.get(rowEmail);
      }
      if (!existing && rowName && rowName !== 'Unnamed Creator') {
        existing = findByNameStmt.get(rowName);
      }
      if (!existing && !customRows) {
        const rowMatch = findByRowStmt.get(rowNum);
        if (rowMatch) {
          const matchEmail = (rowMatch.email || '').trim().toLowerCase();
          const matchName = (rowMatch.name || '').trim().toLowerCase();
          const curEmail = rowEmail.toLowerCase();
          const curName = rowName.toLowerCase();
          if ((curEmail && matchEmail && curEmail === matchEmail) || (curName && matchName && curName === matchName)) {
            existing = rowMatch;
          }
        }
      }
      const scoreResult = computeHorseCreatorScore(parsed.entity);
      const creatorScore = scoreResult ? scoreResult.score : 70;

      if (existing) {
        const isLocked = Boolean(existing.manual_lock === 1 || existing.is_locked === 1);

        if (isLocked) {
          // Manually edited / locked records (manual_lock = 1):
          // NEVER overwrite existing non-empty fields, funnel stage progressions, or admin notes.
          // Only backfill currently NULL/empty fields if incoming Sheet row provides new data.
          const backfills = [];
          const bParams = [];
          const checkBackfill = (col, val) => {
            if ((existing[col] === null || existing[col] === undefined || existing[col] === '') && val !== null && val !== undefined && val !== '') {
              backfills.push(`${col} = ?`);
              bParams.push(val);
            }
          };

          checkBackfill('phone', parsed.entity.phone);
          checkBackfill('date_of_birth_or_formation', parsed.entity.date_of_birth_or_formation);
          checkBackfill('address_raw', parsed.entity.address_raw);
          checkBackfill('city', parsed.entity.city);
          checkBackfill('state', parsed.entity.state);
          checkBackfill('state_region', parsed.entity.state_region || parsed.entity.state);
          checkBackfill('country', parsed.entity.country);
          checkBackfill('content_mediums', parsed.entity.content_mediums);
          checkBackfill('brand_survey', parsed.entity.brand_survey);
          checkBackfill('brand_survey_json', parsed.entity.brand_survey);

          // Keep source_row_number synchronized with current sheet row
          backfills.push("source_row_number = ?");
          bParams.push(rowNum);

          backfills.push("last_synced_at = datetime('now')");
          bParams.push(existing.id);

          db.prepare(`UPDATE entities SET ${backfills.join(', ')} WHERE id = ?`).run(...bParams);

          // For social accounts: only add new platform accounts that don't exist yet
          const existingAccs = db.prepare('SELECT platform FROM social_accounts WHERE entity_id = ?').all(existing.id);
          const platforms = new Set(existingAccs.map(a => a.platform));
          for (const acc of parsed.socialAccounts) {
            if (!platforms.has(acc.platform) && acc.handle) {
              try {
                insertSocialStmt.run(existing.id, acc.platform, acc.handle, acc.handle, acc.profile_url, acc.followers);
              } catch {}
            }
          }
          rowsUpdated++;
        } else {
          // Existing unlocked records (manual_lock = 0): update cleanly from Sheet
          updateEntityFunnelStmt.run(
            rowNum,
            parsed.entity.date_applied,
            parsed.entity.funnel_color,
            parsed.entity.funnel_status_text,
            parsed.entity.had_first_call,
            parsed.entity.sent_terms,
            parsed.entity.agreed_terms,
            parsed.entity.agreed_terms_raw,
            parsed.entity.had_second_call,
            parsed.entity.sent_requirements,
            parsed.entity.confirmed_requirements,
            parsed.entity.signed_exclusive,
            parsed.entity.funnel_stage,
            parsed.entity.funnel_stage_label,
            parsed.entity.funnel_progress,
            parsed.entity.post_profile_verified,
            parsed.entity.post_deliverables_submitted,
            parsed.entity.exclusivity_status,
            parsed.entity.exclusivity_status,
            parsed.entity.brand_survey,
            parsed.entity.brand_survey,
            parsed.entity.brand_survey_completed,
            parsed.entity.category_tag,
            parsed.entity.category_source || 'auto_corrected',
            parsed.entity.disciplines,
            parsed.entity.sheet_disciplines,
            creatorScore,
            parsed.entity.city,
            parsed.entity.state,
            parsed.entity.state_region || parsed.entity.state,
            parsed.entity.country,
            existing.id
          );
          // Add any newly provided platform accounts that did not exist yet
          const existingAccs = db.prepare('SELECT platform, LOWER(COALESCE(handle, \'\')) as lh FROM social_accounts WHERE entity_id = ?').all(existing.id);
          const existingKeys = new Set(existingAccs.map(a => `${a.platform}:${a.lh}`));
          let addedNewSocial = false;
          for (const acc of parsed.socialAccounts) {
            if (acc.handle && !existingKeys.has(`${acc.platform}:${acc.handle.toLowerCase()}`)) {
              try {
                insertSocialStmt.run(existing.id, acc.platform, acc.handle, acc.handle, acc.profile_url, acc.followers);
                addedNewSocial = true;
              } catch {}
            }
          }
          if (addedNewSocial) {
            recalculateEntityFollowers(existing.id);
          }
          rowsUpdated++;
        }
      } else {
        // Brand-new applicants: Insert into entities under initial outreach stage (PURPLE / reach_out_application)
        // and flag for admin review (Needs Review)
        const initialColor = 'PURPLE';
        const initialStage = 'reach_out_application';
        const initialLabel = 'Reach Out - Send Application';
        const initialProgress = 10;
        const initialStatusText = 'New applicant - awaiting review and reach out';

        const res = insertEntityStmt.run(
          rowNum,
          parsed.entity.name,
          parsed.entity.email,
          parsed.entity.phone,
          parsed.entity.date_of_birth_or_formation,
          parsed.entity.address_raw,
          parsed.entity.city,
          parsed.entity.state,
          parsed.entity.state_region || parsed.entity.state,
          parsed.entity.country,
          parsed.entity.disciplines,
          parsed.entity.sheet_disciplines,
          parsed.entity.disciplines_source || 'auto',
          parsed.entity.category_tag,
          parsed.entity.category_source || 'auto_corrected',
          parsed.entity.content_mediums,
          parsed.entity.total_followers,
          parsed.entity.monthly_impressions,
          parsed.entity.date_applied || new Date().toISOString(),
          initialColor,
          initialStatusText,
          0, // had_first_call
          0, // sent_terms
          0, // agreed_terms
          '', // agreed_terms_raw
          0, // had_second_call
          0, // sent_requirements
          0, // confirmed_requirements
          0, // signed_exclusive
          initialStage,
          initialLabel,
          initialProgress,
          creatorScore,
          0, // post_profile_verified
          0, // post_deliverables_submitted
          'none', // exclusivity_status
          parsed.entity.brand_survey,
          parsed.entity.brand_survey,
          parsed.entity.brand_survey_completed || 0,
          'needs_review', // review_status (flag for admin review)
          0, // manual_lock
          '[]' // locked_fields
        );
        const entityId = res.lastInsertRowid;
        rowsCreated++;

        parsed.socialAccounts.forEach(acc => {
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
            console.warn('[sync] Could not insert social account:', acc, insertErr.message);
          }
        });

        recalculateEntityFollowers(entityId);
      }
    });

    // Ensure Legacy Partners are marked as distinct collaborative partners, NOT in creator funnel and NOT signed exclusive
    db.exec(`
      UPDATE entities
      SET
        funnel_stage = 'legacy_partner',
        funnel_stage_label = 'Legacy Partner',
        funnel_progress = NULL,
        funnel_color = 'NONE',
        funnel_status_text = 'Legacy Partner / Brand Collaboration',
        had_first_call = 0,
        sent_terms = 0,
        agreed_terms = 0,
        had_second_call = 0,
        sent_requirements = 0,
        confirmed_requirements = 0,
        signed_exclusive = 0,
        date_applied = NULL
      WHERE entity_type = 'partner'
        AND (manual_lock = 0 OR manual_lock IS NULL)
        AND (funnel_stage IS NULL OR funnel_stage != 'legacy_partner');
    `);

    // Prune legacy ghost accounts and placeholder records
    pruneGhostSocialsStmt.run();

    // Ingest or update Business Sheet if configured
    let businessSyncResult = null;
    if (process.env.GOOGLE_BUSINESS_SHEET_ID && !customRows) {
      try {
        const { importFromBusinessSheet } = require('./import_new_data');
        businessSyncResult = await importFromBusinessSheet(process.env.GOOGLE_BUSINESS_SHEET_ID);
      } catch (bizErr) {
        console.warn('[sync] Business sheet sync warning:', bizErr.message);
      }
    }

    updateLogStmt.run(rowsRead, rowsCreated, rowsUpdated, 'success', null, logId);

    return { rowsRead, rowsCreated, rowsUpdated, businessSyncResult };
  } catch (err) {
    updateLogStmt.run(rowsRead, rowsCreated, rowsUpdated, 'failed', err.message, logId);
    throw err;
  }
}

async function syncBusinessSheet(sheetId) {
  const { importFromBusinessSheet } = require('./import_new_data');
  return importFromBusinessSheet(sheetId || process.env.GOOGLE_BUSINESS_SHEET_ID);
}

module.exports = { syncFromSheet, syncBusinessSheet, buildHeaderMap, readCsvRows, extractColorFromRgb };
