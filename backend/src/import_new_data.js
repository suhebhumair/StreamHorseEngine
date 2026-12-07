const fs = require('fs');
const path = require('path');
const db = require('./db');
const { getSheetsClient } = require('./sheetsClient');
const {
  cleanCategory,
  deriveCategory,
  deriveWorldTags,
  deriveNicheTags,
  calculateHorseCreatorScore,
  classifyBusinessOrCreator,
  extractCleanHandle,
  formatProfileUrl
} = require('./parser');

try {
  if (typeof process.loadEnvFile === 'function') {
    const envPath = path.resolve(__dirname, '../.env');
    if (fs.existsSync(envPath)) process.loadEnvFile(envPath);
  }
} catch {}

function normalizeUrl(url) {
  if (!url || typeof url !== 'string') return null;
  let clean = url.trim();
  if (!clean || clean === '-' || clean.toLowerCase() === 'n/a') return null;
  if (!/^https?:\/\//i.test(clean)) {
    clean = 'https://' + clean;
  }
  try {
    const parsed = new URL(clean);
    return parsed.origin + parsed.pathname.replace(/\/+$/, '');
  } catch {
    return clean.replace(/\/+$/, '');
  }
}

function normalizeDomainKey(url) {
  if (!url || typeof url !== 'string') return '';
  try {
    let clean = url.trim().toLowerCase();
    if (!/^https?:\/\//i.test(clean)) clean = 'http://' + clean;
    const parsed = new URL(clean);
    return parsed.hostname.replace(/^www\./, '');
  } catch {
    return url.toLowerCase().replace(/^https?:\/\//, '').replace(/^www\./, '').split('/')[0];
  }
}

function parseNumberClean(val) {
  if (val === null || val === undefined || val === '') return null;
  if (typeof val === 'number') return Math.round(val);
  const cleanStr = String(val).replace(/,/g, '').trim();
  const num = parseInt(cleanStr, 10);
  return Number.isFinite(num) ? num : null;
}

function formatHandleName(handle) {
  if (!handle) return 'Equestrian Creator';
  return handle
    .replace(/[._-]+/g, ' ')
    .trim()
    .split(' ')
    .map(w => w.charAt(0).toUpperCase() + w.slice(1))
    .join(' ');
}

/**
 * 1. Parse and ingest NEWDATA_BUSINESSCREATORSANDALLOWED.txt
 */
async function importFromNewDataFile(filePath) {
  const candidatePaths = [
    filePath,
    path.resolve(process.cwd(), 'NEWDATA_BUSINESSCREATORSANDALLOWED.txt'),
    path.resolve(process.cwd(), 'archive/legacy_imports/NEWDATA_BUSINESSCREATORSANDALLOWED.txt'),
    path.resolve(__dirname, '../../NEWDATA_BUSINESSCREATORSANDALLOWED.txt'),
    path.resolve(__dirname, '../../archive/legacy_imports/NEWDATA_BUSINESSCREATORSANDALLOWED.txt'),
    path.resolve(__dirname, '../../VERIFY DB WITH THIS/NEWDATA_BUSINESSCREATORSANDALLOWED.txt'),
    path.resolve(process.cwd(), 'VERIFY DB WITH THIS/NEWDATA_BUSINESSCREATORSANDALLOWED.txt')
  ].filter(Boolean);

  const foundPath = candidatePaths.find(p => fs.existsSync(p));
  if (!foundPath) {
    console.warn('[import] NEWDATA_BUSINESSCREATORSANDALLOWED.txt not found in expected locations.');
    return { success: false, reason: 'File not found' };
  }

  console.log(`[import] Reading NEWDATA from: ${foundPath}`);
  const content = fs.readFileSync(foundPath, 'utf8');
  const lines = content.split(/\r?\n/);

  const stats = {
    bannedSeeded: 0,
    trustedProcessed: 0,
    creatorsProcessed: 0,
    created: 0,
    updated: 0,
    skipped: 0
  };

  // Seed standard blocklist channels
  const blockedInsert = db.prepare(`
    INSERT OR IGNORE INTO blocked_channels (platform, channel_id_or_handle, channel_name, reason)
    VALUES (?, ?, ?, ?)
  `);
  ['HORSEGLOBAL TV', 'Horse + Humane Society', 'horseglobaltv', 'horsehumanesociety'].forEach(h => {
    blockedInsert.run('youtube', h, h, 'Permanent Blocklist');
    stats.bannedSeeded++;
  });

  const findEntityByName = db.prepare('SELECT id, name, category_source, is_trusted_source FROM entities WHERE LOWER(TRIM(name)) = LOWER(TRIM(?))');
  const findEntityByUrl = db.prepare('SELECT id, name, category_source FROM entities WHERE website_url IS NOT NULL AND LOWER(website_url) = LOWER(?)');
  const findSocialAccount = db.prepare('SELECT id, entity_id, handle FROM social_accounts WHERE platform = ? AND LOWER(TRIM(handle)) = LOWER(TRIM(?))');

  const insertEntity = db.prepare(`
    INSERT INTO entities (
      name, entity_type, category_tag, category_source, funnel_color, funnel_stage, funnel_stage_label,
      funnel_progress, is_trusted_source, world_tags, niche_tags, horse_creator_score, date_applied,
      updated_at, first_synced_at, last_synced_at
    ) VALUES (
      ?, ?, ?, ?, ?, ?, ?,
      ?, ?, ?, ?, ?, date('now'),
      datetime('now'), datetime('now'), datetime('now')
    )
  `);

  const insertSocial = db.prepare(`
    INSERT OR IGNORE INTO social_accounts (
      entity_id, platform, handle, sheet_handle, profile_url, current_followers,
      follower_source, handle_source, last_updated_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, 'sheet', 'sheet', datetime('now'), datetime('now'))
  `);

  const updateEntityTrusted = db.prepare(`
    UPDATE entities SET is_trusted_source = 1, updated_at = datetime('now') WHERE id = ?
  `);

  // Section 1: Pre-Approved / Trusted YouTube Channels (Lines with tab or whitespace separating Name and Channel URL)
  // Format: "Channel Name\thttps://www.youtube.com/..."
  let i = 0;
  while (i < lines.length) {
    const line = lines[i].trim();
    if (!line) {
      i++;
      continue;
    }

    // Check for Tab-separated YouTube channel list (e.g. "Erin Williams\thttps://www.youtube.com/@Erinwilliamsofficial")
    if (line.includes('\t') && line.includes('youtube.com')) {
      const parts = line.split('\t').map(p => p.trim()).filter(Boolean);
      if (parts.length >= 2) {
        const name = parts[0];
        const ytUrl = parts[1];
        const ytHandle = extractCleanHandle(ytUrl, 'youtube') || name;

        stats.trustedProcessed++;

        let existingEntity = findEntityByName.get(name);
        const existingSocial = findSocialAccount.get('youtube', ytHandle);
        const entityId = existingEntity ? existingEntity.id : (existingSocial ? existingSocial.entity_id : null);

        if (entityId) {
          updateEntityTrusted.run(entityId);
          stats.updated++;
        } else {
          const worldTags = deriveWorldTags(name);
          const nicheTags = deriveNicheTags(name);
          const cat = deriveCategory(name, name);

          const res = insertEntity.run(
            name,
            'creator',
            cat,
            'auto_corrected',
            'PURPLE',
            'reach_out_application',
            'Reach Out - Send Application',
            10,
            1, // is_trusted_source
            worldTags,
            nicheTags,
            85, // horse_creator_score
          );
          const newId = res.lastInsertRowid;

          insertSocial.run(newId, 'youtube', ytHandle, ytHandle, ytUrl, 0);
          stats.created++;
        }
      }
      i++;
      continue;
    }

    // Check for Numbered YouTube recruitment items (e.g. "1. Karen Bardic (https://www.youtube.com/@KarenBadrick1/featured)")
    const numberedYtMatch = line.match(/^\d+\.\s*([^(]+)\s*\((https?:\/\/[^)]+)\)/i);
    if (numberedYtMatch) {
      const name = numberedYtMatch[1].trim();
      const ytUrl = numberedYtMatch[2].trim();
      const ytHandle = extractCleanHandle(ytUrl, 'youtube') || name;

      let igHandle = null;
      if (i + 1 < lines.length) {
        const nextLine = lines[i + 1].trim();
        const igMatch = nextLine.match(/^[a-z0-9.]*\s*IG:\s*([a-zA-Z0-9._]+)/i);
        if (igMatch) {
          igHandle = igMatch[1].trim();
        }
      }

      stats.creatorsProcessed++;

      let existingEntity = findEntityByName.get(name);
      let entityId = existingEntity ? existingEntity.id : null;

      if (!entityId && igHandle) {
        const exIg = findSocialAccount.get('instagram', igHandle);
        if (exIg) entityId = exIg.entity_id;
      }

      const worldTags = deriveWorldTags(name);
      const nicheTags = deriveNicheTags(name);
      const cat = deriveCategory(name, name);

      if (!entityId) {
        const res = insertEntity.run(
          name,
          'creator',
          cat,
          'auto_corrected',
          'PURPLE',
          'reach_out_application',
          'Reach Out - Send Application',
          10,
          0,
          worldTags,
          nicheTags,
          75
        );
        entityId = res.lastInsertRowid;
        stats.created++;
      } else {
        stats.updated++;
      }

      if (ytHandle) {
        insertSocial.run(entityId, 'youtube', ytHandle, ytHandle, ytUrl, 0);
      }
      if (igHandle) {
        insertSocial.run(entityId, 'instagram', igHandle, igHandle, formatProfileUrl('instagram', igHandle), 0);
      }

      i++;
      continue;
    }

    // Check for Instagram URL lines (e.g. "https://www.instagram.com/celinepaolini/")
    const igUrlMatch = line.match(/(?:https?:\/\/)?(?:www\.)?instagram\.com\/([a-zA-Z0-9._]+)/i);
    if (igUrlMatch && !line.includes('/reel/') && !line.includes('/p/')) {
      const handle = igUrlMatch[1].trim().replace(/^@/, '');
      if (handle && handle.length > 1 && !['p', 'reel', 'reels', 'stories', 'explore'].includes(handle.toLowerCase())) {
        stats.creatorsProcessed++;
        const exSocial = findSocialAccount.get('instagram', handle);

        if (!exSocial) {
          const derivedName = formatHandleName(handle);
          const worldTags = deriveWorldTags(handle);
          const nicheTags = deriveNicheTags(handle);
          const cat = deriveCategory(handle, derivedName);

          const res = insertEntity.run(
            derivedName,
            'creator',
            cat,
            'auto_corrected',
            'PURPLE',
            'reach_out_application',
            'Reach Out - Send Application',
            10,
            0,
            worldTags,
            nicheTags,
            70
          );
          const entityId = res.lastInsertRowid;
          insertSocial.run(entityId, 'instagram', handle, handle, `https://www.instagram.com/${handle}/`, 0);
          stats.created++;
        } else {
          stats.skipped++;
        }
      }
    }

    i++;
  }

  console.log('[import] NEWDATA file import summary:', stats);
  return { success: true, stats };
}

/**
 * 2. Ingest Global Business Google Spreadsheet
 */
async function importFromBusinessSheet(spreadsheetId) {
  const targetId = spreadsheetId || process.env.GOOGLE_BUSINESS_SHEET_ID;
  if (!targetId) {
    console.warn('[import] No GOOGLE_BUSINESS_SHEET_ID configured in .env; skipping business sheet sync.');
    return { success: false, reason: 'GOOGLE_BUSINESS_SHEET_ID not set' };
  }

  console.log(`[import] Connecting to Google Business Spreadsheet: ${targetId}`);
  let sheetsClient;
  try {
    sheetsClient = getSheetsClient();
  } catch (authErr) {
    console.error('[import] Service Account auth error for Business Sheet:', authErr.message);
    return { success: false, reason: authErr.message };
  }

  let metadata;
  try {
    metadata = await sheetsClient.spreadsheets.get({ spreadsheetId: targetId });
  } catch (metaErr) {
    console.error('[import] Could not fetch Business Sheet metadata:', metaErr.message);
    return { success: false, reason: metaErr.message };
  }

  const sheetNames = (metadata.data.sheets || []).map(s => s.properties.title);
  console.log(`[import] Discovered ${sheetNames.length} business category tabs:`, sheetNames.slice(0, 8), '...');

  const stats = {
    tabsRead: sheetNames.length,
    rowsScanned: 0,
    businessesCreated: 0,
    businessesUpdated: 0,
    skipped: 0
  };

  const findEntityByUrl = db.prepare('SELECT id, name, category_tag, category_source, website_url, domain_authority, monthly_pageviews FROM entities WHERE website_url IS NOT NULL AND LOWER(website_url) = LOWER(?)');
  const findEntityByName = db.prepare('SELECT id, name, category_tag, category_source, website_url, domain_authority, monthly_pageviews FROM entities WHERE LOWER(TRIM(name)) = LOWER(TRIM(?))');

  const insertBusiness = db.prepare(`
    INSERT INTO entities (
      name, entity_type, website_url, industry_sector, domain_authority, monthly_pageviews,
      category_tag, category_source, funnel_stage, funnel_stage_label, funnel_color, funnel_progress,
      updated_at, first_synced_at, last_synced_at
    ) VALUES (
      ?, 'partner', ?, ?, ?, ?,
      ?, 'sheet', 'legacy_partner', 'Legacy Partner', 'NONE', NULL,
      datetime('now'), datetime('now'), datetime('now')
    )
  `);

  const updateBusiness = db.prepare(`
    UPDATE entities SET
      website_url = COALESCE(website_url, ?),
      industry_sector = COALESCE(industry_sector, ?),
      domain_authority = COALESCE(?, domain_authority),
      monthly_pageviews = COALESCE(?, monthly_pageviews),
      category_tag = CASE WHEN category_source != 'manual' AND (category_tag IS NULL OR category_tag = 'Creator / Influencer') THEN ? ELSE category_tag END,
      updated_at = datetime('now')
    WHERE id = ?
  `);

  function mapSectorToCanonicalCategory(sector, tabName) {
    const text = `${sector || ''} ${tabName || ''}`.toLowerCase();
    if (/\b(charit|rescue|sanctuary|foundation|humane)\b/i.test(text)) return 'Charity, Rescue & Therapy';
    if (/\b(massage|wellness|dentist|nutrition|health|vet|veterinary|therapy)\b/i.test(text)) return 'Equine Health & Wellness';
    if (/\b(photog|photographer|blog|magazine|media|publishing|tech|streamer)\b/i.test(text)) return 'Media, Photography & Publishing';
    if (/\b(farrier|farriery|fencing|transport|logging|working\s*equine|draft)\b/i.test(text)) return 'Ranching & Working Equines';
    if (/\b(resort|park|dude\s*ranch|guest\s*ranch|motel|travel|tour\b|tourism)\b/i.test(text)) return 'Tourism & Retreats';
    if (/\b(racing|polo|jumper|dressage|rodeo|gambling|sport)\b/i.test(text)) return 'Sporting & Competition';
    if (/\b(training|horsemanship|school|instructor)\b/i.test(text)) return 'Training & Horsemanship';
    return 'Equine Business & Products';
  }

  for (const tabName of sheetNames) {
    try {
      const resp = await sheetsClient.spreadsheets.values.get({
        spreadsheetId: targetId,
        range: `${tabName}!A1:Z500`
      });

      const rows = resp.data.values || [];
      if (rows.length <= 1) continue;

      const headerRow = rows[0].map(h => String(h || '').trim().toLowerCase());
      const colCompany = headerRow.findIndex(h => h.includes('company') || h.includes('name') || h === 'title');
      const colCategory = headerRow.findIndex(h => h.includes('category') || h.includes('sector') || h.includes('type'));
      const colWebsite = headerRow.findIndex(h => h.includes('website') || h.includes('url') || h.includes('link'));
      const colDA = headerRow.findIndex(h => h.includes('domain authority') || h === 'da');
      const colPageviews = headerRow.findIndex(h => h.includes('monthly pageviews') || h.includes('pageviews') || h.includes('visits'));

      const dataRows = rows.slice(1);
      stats.rowsScanned += dataRows.length;

      for (const row of dataRows) {
        const rawCompany = colCompany >= 0 && row[colCompany] ? String(row[colCompany]).trim() : '';
        const rawCategory = colCategory >= 0 && row[colCategory] ? String(row[colCategory]).trim() : tabName;
        const rawWebsite = colWebsite >= 0 && row[colWebsite] ? String(row[colWebsite]).trim() : '';
        const rawDA = colDA >= 0 ? parseNumberClean(row[colDA]) : null;
        const rawPV = colPageviews >= 0 ? parseNumberClean(row[colPageviews]) : null;

        if (!rawCompany && !rawWebsite) {
          stats.skipped++;
          continue;
        }

        const companyName = rawCompany || normalizeDomainKey(rawWebsite) || 'Equestrian Business';
        const cleanWebsite = normalizeUrl(rawWebsite);
        const canonicalCat = mapSectorToCanonicalCategory(rawCategory, tabName);

        let existing = cleanWebsite ? findEntityByUrl.get(cleanWebsite) : null;
        if (!existing && companyName) {
          existing = findEntityByName.get(companyName);
        }

        if (existing) {
          updateBusiness.run(
            cleanWebsite,
            rawCategory || tabName,
            rawDA,
            rawPV,
            canonicalCat,
            existing.id
          );
          stats.businessesUpdated++;
        } else {
          insertBusiness.run(
            companyName,
            cleanWebsite,
            rawCategory || tabName,
            rawDA,
            rawPV,
            canonicalCat
          );
          stats.businessesCreated++;
        }
      }
    } catch (tabErr) {
      console.warn(`[import] Error processing tab "${tabName}":`, tabErr.message);
    }
  }

  console.log('[import] Business Sheet ingestion finished:', stats);
  return { success: true, stats };
}

/**
 * 3. Unified Ingestion Function
 */
async function importAllNewData(options = {}) {
  console.log('[import] Starting unified ingestion for Businesses, Trusted Channels, and Collaborators...');
  const results = {
    startedAt: new Date().toISOString(),
    newDataFile: null,
    businessSheet: null
  };

  try {
    results.newDataFile = await importFromNewDataFile(options.filePath);
  } catch (err) {
    console.error('[import] Error importing NEWDATA file:', err.message);
    results.newDataFile = { success: false, error: err.message };
  }

  try {
    results.businessSheet = await importFromBusinessSheet(options.spreadsheetId);
  } catch (err) {
    console.error('[import] Error importing Business Sheet:', err.message);
    results.businessSheet = { success: false, error: err.message };
  }

  // Cross-List Deduplication post-import
  try {
    const { runDeduplication } = require('./deduplicate');
    results.deduplication = await runDeduplication({ skipBackup: false });
  } catch (dedupeErr) {
    console.warn('[import] Deduplication pass error:', dedupeErr.message);
  }

  results.finishedAt = new Date().toISOString();
  return results;
}

if (require.main === module) {
  importAllNewData()
    .then(res => {
      console.log('[import] Execution complete:', JSON.stringify(res, null, 2));
      process.exit(0);
    })
    .catch(err => {
      console.error('[import] Fatal execution error:', err);
      process.exit(1);
    });
}

module.exports = {
  importAllNewData,
  importFromNewDataFile,
  importFromBusinessSheet
};
