const express = require('express');
const router = express.Router();
const db = require('./db');

let directoryMetaCache = {
  aggCounts: null,
  distinctSectors: null,
  scopeStatusByKey: new Map(),
  responseByUrl: new Map(),
  expiresAt: 0
};

function invalidateDirectoryMetaCache() {
  directoryMetaCache = {
    aggCounts: null,
    distinctSectors: null,
    scopeStatusByKey: new Map(),
    responseByUrl: new Map(),
    expiresAt: 0
  };
}

router.use((req, res, next) => {
  if (req.method !== 'GET') {
    invalidateDirectoryMetaCache();
  }
  next();
});
const { publishBlogById, getWpConfig } = require('./services/wpPublisher');
const { syncCollaboratorMedia, getSyndicationQueue, updateSyndicationStatus } = require('./services/collabSyndicator');
const { syncFromSheet } = require('./sync');
const { formatProfileUrl, computeFunnelStage, decipherDisciplines } = require('./parser');
const {
  enrichAllSocialFollowers,
  enrichInstagramFollowers,
  verifySocialAccount,
  verifyEntityAccounts,
  verifyHandleLive,
  verifyInstagramAccount,
  verifyDiscrepantAccounts,
  verifyDiscrepantInstagramAccounts,
  recalculateEntityFollowers
} = require('./scrapers/enrich');
const { runDeepEnrichment } = require('./enrich_all_info');

const stmtAllAccounts = db.prepare(
  "SELECT id, entity_id, platform, handle, sheet_handle, profile_url, current_followers, handle_source, follower_source, last_scraped_at, is_api_authorized, is_unreachable, unreachable_reason, status FROM social_accounts WHERE COALESCE(status, 'active') != 'dead_removed' ORDER BY id ASC"
);

const stmtDistinctSectors = db.prepare(
  "SELECT DISTINCT industry_sector FROM entities WHERE industry_sector IS NOT NULL AND TRIM(industry_sector) != '' ORDER BY industry_sector ASC"
);

const stmtAggCounts = db.prepare(`
  SELECT
    COUNT(*) as all_total,
    COALESCE(SUM(CASE WHEN entity_type = 'creator' OR (entity_type = 'partner' AND partnership_status = 'partner') THEN 1 ELSE 0 END), 0) as scope_roster,
    COALESCE(SUM(CASE WHEN entity_type = 'partner' OR entity_type = 'business' THEN 1 ELSE 0 END), 0) as scope_archive,
    COALESCE(SUM(CASE WHEN entity_type = 'creator' THEN 1 ELSE 0 END), 0) as creators_total,
    COALESCE(SUM(CASE WHEN entity_type = 'partner' AND partnership_status = 'partner' THEN 1 ELSE 0 END), 0) as active_partners,
    COALESCE(SUM(CASE WHEN (entity_type = 'partner' OR entity_type = 'business') AND (partnership_status != 'partner' OR partnership_status IS NULL) THEN 1 ELSE 0 END), 0) as external_businesses,
    COALESCE(SUM(CASE WHEN entity_type = 'creator' AND funnel_stage = 'reach_out_application' THEN 1 ELSE 0 END), 0) as reach_out_application,
    COALESCE(SUM(CASE WHEN entity_type = 'creator' AND funnel_color = 'GREEN' THEN 1 ELSE 0 END), 0) as need_1st_call,
    COALESCE(SUM(CASE WHEN entity_type = 'creator' AND funnel_color = 'ORANGE' THEN 1 ELSE 0 END), 0) as missed_call,
    COALESCE(SUM(CASE WHEN entity_type = 'creator' AND funnel_color = 'BLUE' THEN 1 ELSE 0 END), 0) as wants_to_join,
    COALESCE(SUM(CASE WHEN entity_type = 'creator' AND sent_terms = 1 THEN 1 ELSE 0 END), 0) as terms_sent,
    COALESCE(SUM(CASE WHEN entity_type = 'creator' AND agreed_terms = 1 THEN 1 ELSE 0 END), 0) as terms_agreed,
    COALESCE(SUM(CASE WHEN entity_type = 'creator' AND had_second_call = 1 THEN 1 ELSE 0 END), 0) as had_second_call,
    COALESCE(SUM(CASE WHEN entity_type = 'creator' AND sent_requirements = 1 THEN 1 ELSE 0 END), 0) as requirements_sent,
    COALESCE(SUM(CASE WHEN entity_type = 'creator' AND funnel_stage = 'fully_completed' THEN 1 ELSE 0 END), 0) as fully_completed,
    COALESCE(SUM(CASE WHEN entity_type = 'creator' AND (confirmed_requirements = 1 OR post_deliverables_submitted = 1) THEN 1 ELSE 0 END), 0) as requirements_confirmed,
    COALESCE(SUM(CASE WHEN entity_type = 'creator' AND post_profile_verified = 1 THEN 1 ELSE 0 END), 0) as post_profile_verified,
    COALESCE(SUM(CASE WHEN entity_type = 'creator' AND post_deliverables_submitted = 1 THEN 1 ELSE 0 END), 0) as post_deliverables_submitted,
    COALESCE(SUM(CASE WHEN entity_type = 'creator' AND (signed_exclusive = 1 OR exclusivity_status = 'signed_exclusive') THEN 1 ELSE 0 END), 0) as signed_exclusive,
    COALESCE(SUM(CASE WHEN entity_type = 'creator' AND exclusivity_status = 'interested' THEN 1 ELSE 0 END), 0) as exclusive_interested,
    COALESCE(SUM(CASE WHEN entity_type = 'creator' AND brand_survey_completed = 1 THEN 1 ELSE 0 END), 0) as brand_survey_completed,
    COALESCE(SUM(CASE WHEN entity_type = 'creator' AND funnel_color = 'RED' THEN 1 ELSE 0 END), 0) as not_interested,
    COALESCE(SUM(CASE WHEN entity_type = 'partner' THEN 1 ELSE 0 END), 0) as legacy_partners,
    COALESCE(SUM(CASE WHEN business_status = 'defunct' THEN 1 ELSE 0 END), 0) as defunct_businesses
  FROM entities
`);

// Task 5: Zero-query ultra-fast health check route (<1ms response)
router.get('/health', (req, res) => {
  res.json({ status: 'ok', timestamp: Date.now(), uptime: process.uptime() });
});

router.get('/entities', (req, res) => {
  try {
    const cacheKey = `${req.originalUrl || req.url}`;
    if (directoryMetaCache.expiresAt > Date.now() && directoryMetaCache.responseByUrl.has(cacheKey)) {
      res.setHeader('Content-Type', 'application/json');
      return res.send(directoryMetaCache.responseByUrl.get(cacheKey));
    }

    const {
      search,
      category,
      location,
      min_followers,
      min_reach,
      sort = 'total_followers',
      order = 'desc',
      verification,
      entity_type,
      scope,
      industry_sector,
      sector,
      da_range,
      da_score,
      website_status,
      funnel_stage,
      funnel_color,
      business_status,
      show_defunct
    } = req.query;

    const conditions = [];
    const params = [];

    // Scope Architecture: Roster vs Archive vs All
    if (scope === 'roster' || scope === 'creator_partner_roster') {
      conditions.push(db.SCOPE_ROSTER_SQL || "(entity_type = 'creator' OR (entity_type = 'partner' AND partnership_status = 'partner'))");
    } else if (scope === 'archive' || scope === 'business_archive' || scope === 'greater_business_archive') {
      conditions.push(db.SCOPE_ARCHIVE_SQL || "(entity_type = 'partner' OR entity_type = 'business')");
    } else if (entity_type && entity_type !== 'All' && entity_type !== 'all') {
      if (entity_type.toLowerCase() === 'creator') {
        conditions.push("entity_type = 'creator'");
      } else if (entity_type.toLowerCase() === 'partner') {
        conditions.push(db.SCOPE_ARCHIVE_SQL || "(entity_type = 'partner' OR entity_type = 'business')");
      } else {
        conditions.push("entity_type = ?");
        params.push(entity_type.trim().toLowerCase());
      }
    }

    if (search) {
      conditions.push('(name LIKE ? OR email LIKE ? OR disciplines LIKE ? OR website_url LIKE ? OR industry_sector LIKE ?)');
      const term = '%' + search.trim() + '%';
      params.push(term, term, term, term, term);
    }
    if (location && location.trim()) {
      const locTerm = '%' + location.trim() + '%';
      conditions.push('(city LIKE ? OR state_region LIKE ? OR state LIKE ? OR address_raw LIKE ?)');
      params.push(locTerm, locTerm, locTerm, locTerm);
    }
    const minReachVal = parseInt(min_followers || min_reach, 10);
    if (!isNaN(minReachVal) && minReachVal > 0) {
      conditions.push('total_followers >= ?');
      params.push(minReachVal);
    }
    if (category && category !== 'All') {
      conditions.push('category_tag = ?');
      params.push(category.trim());
    }

    // Business-centric filters
    const activeSector = industry_sector || sector;
    if (activeSector && activeSector !== 'All' && activeSector !== 'all') {
      conditions.push('industry_sector = ?');
      params.push(activeSector.trim());
    }

    const activeDa = da_range || da_score;
    if (activeDa && activeDa !== 'All' && activeDa !== 'all') {
      const daLower = activeDa.trim().toLowerCase();
      if (daLower === 'high' || daLower === '60+' || daLower === '60-100') {
        conditions.push('domain_authority >= 60');
      } else if (daLower === 'medium' || daLower === '35-59') {
        conditions.push('domain_authority >= 35 AND domain_authority < 60');
      } else if (daLower === 'low' || daLower === '1-34') {
        conditions.push('domain_authority >= 1 AND domain_authority < 35');
      } else if (daLower === 'missing' || daLower === 'none' || daLower === 'unranked') {
        conditions.push('(domain_authority IS NULL OR domain_authority = 0)');
      }
    }

    if (website_status && website_status !== 'All' && website_status !== 'all') {
      const wsLower = website_status.trim().toLowerCase();
      if (wsLower === 'has_website' || wsLower === 'has' || wsLower === 'yes') {
        conditions.push("(website_url IS NOT NULL AND TRIM(website_url) != '' AND website_url != '-')");
      } else if (wsLower === 'no_website' || wsLower === 'none' || wsLower === 'no') {
        conditions.push("(website_url IS NULL OR TRIM(website_url) = '' OR website_url = '-')");
      } else if (wsLower === 'active') {
        conditions.push("COALESCE(business_status, 'active') = 'active'");
      } else if (wsLower === 'defunct' || wsLower === 'closed') {
        conditions.push("business_status = 'defunct'");
      }
    }

    if (verification === 'needs_review' || verification === 'unverified') {
      conditions.push("(id IN (SELECT entity_id FROM social_accounts WHERE COALESCE(status, 'active') != 'dead_removed' AND (is_unreachable = 1 OR follower_source != 'scraped')) OR id NOT IN (SELECT DISTINCT entity_id FROM social_accounts WHERE COALESCE(status, 'active') != 'dead_removed'))");
    } else if (verification === 'broken') {
      conditions.push("id IN (SELECT entity_id FROM social_accounts WHERE COALESCE(status, 'active') != 'dead_removed' AND is_unreachable = 1)");
    } else if (verification === 'verified') {
      conditions.push("(id NOT IN (SELECT entity_id FROM social_accounts WHERE COALESCE(status, 'active') != 'dead_removed' AND (is_unreachable = 1 OR follower_source != 'scraped')) AND id IN (SELECT DISTINCT entity_id FROM social_accounts WHERE COALESCE(status, 'active') != 'dead_removed'))");
    }

    // Funnel filters
    if (funnel_stage && funnel_stage !== 'all') {
      const fsLower = funnel_stage.trim().toLowerCase();
      if (fsLower === 'reach_out_application' || fsLower === 'needs_application' || fsLower === 'reach_out') {
        conditions.push("(funnel_stage = 'reach_out_application' OR funnel_stage = 'outreach_application')");
      } else if (fsLower === 'need_1st_call' || fsLower === 'green') {
        conditions.push("(funnel_color = 'GREEN' OR funnel_stage = 'contacted_needs_call')");
      } else if (fsLower === 'missed_call' || fsLower === 'orange') {
        conditions.push("(funnel_color = 'ORANGE' OR funnel_stage = 'missed_call')");
      } else if (fsLower === 'wants_to_join' || fsLower === 'blue') {
        conditions.push("funnel_color = 'BLUE'");
      } else if (fsLower === 'not_interested' || fsLower === 'red') {
        conditions.push("(funnel_color = 'RED' OR funnel_stage = 'not_interested')");
      } else if (fsLower === 'complete' || fsLower === 'fully_completed' || fsLower === 'completed') {
        conditions.push("(entity_type = 'creator' AND funnel_stage = 'fully_completed')");
      } else if (fsLower === 'signed_exclusive' || fsLower === 'exclusive') {
        conditions.push("(entity_type = 'creator' AND (signed_exclusive = 1 OR exclusivity_status = 'signed_exclusive'))");
      } else if (fsLower === 'exclusive_interested') {
        conditions.push("(entity_type = 'creator' AND exclusivity_status = 'interested')");
      } else if (fsLower === 'profile_verified') {
        conditions.push("(entity_type = 'creator' AND post_profile_verified = 1)");
      } else if (fsLower === 'deliverables_submitted' || fsLower === 'deliverables_in') {
        conditions.push("(entity_type = 'creator' AND post_deliverables_submitted = 1)");
      } else if (fsLower === 'survey_completed' || fsLower === 'survey_in') {
        conditions.push("(entity_type = 'creator' AND brand_survey_completed = 1)");
      } else if (fsLower === 'terms_sent') {
        conditions.push("funnel_stage = 'terms_sent'");
      } else if (fsLower === 'terms_agreed') {
        conditions.push("(funnel_stage = 'fully_completed' AND agreed_terms = 1)");
      } else if (fsLower === 'requirements_sent') {
        conditions.push("funnel_stage = 'requirements_sent'");
      } else if (fsLower === 'legacy_partner' || fsLower === 'partner') {
        conditions.push("entity_type = 'partner'");
      } else {
        conditions.push("funnel_stage = ?");
        params.push(funnel_stage.trim());
      }
    }

    if (funnel_color && funnel_color !== 'all') {
      conditions.push("funnel_color = ?");
      params.push(funnel_color.trim().toUpperCase());
    }

    if (business_status && business_status !== 'all') {
      conditions.push("business_status = ?");
      params.push(business_status.trim().toLowerCase());
    } else if (show_defunct !== 'true' && show_defunct !== '1') {
      // By default, hide defunct businesses unless explicitly requested
      conditions.push("COALESCE(business_status, 'active') != 'defunct'");
    }

    const whereClause = conditions.length > 0 ? 'WHERE ' + conditions.join(' AND ') : '';
    const allowedSort = [
      'total_followers', 'monthly_impressions', 'name', 'funnel_progress', 'date_applied',
      'domain_authority', 'monthly_pageviews', 'horse_creator_score', 'updated_at',
      'industry_sector', 'website_url'
    ];
    const safeSort = allowedSort.includes(sort) ? sort : 'total_followers';
    const safeOrder = order.toLowerCase() === 'asc' ? 'ASC' : 'DESC';

    const entityColumns = `
      id, source_row_number, entity_type, name, email, phone, date_of_birth_or_formation,
      address_raw, city, state, state_region, country, disciplines, sheet_disciplines,
      disciplines_source, category_tag, category_source, content_mediums, gender, ethnicity,
      partnership_status, source_sheet, sync_state, is_locked, manual_lock, locked_fields,
      review_status, livestream_url, timezone, start_date, health_status, health_issue,
      date_applied, funnel_color, funnel_status_text, had_first_call, sent_terms, agreed_terms,
      agreed_terms_raw, had_second_call, sent_requirements, confirmed_requirements, signed_exclusive,
      funnel_stage, funnel_stage_label, funnel_progress, funnel_notes, funnel_updated_at,
      website_url, domain_authority, monthly_pageviews, industry_sector, is_trusted_source,
      world_tags, niche_tags, horse_creator_score, post_profile_verified,
      post_deliverables_submitted, exclusivity_status, brand_survey, brand_survey_completed,
      business_status, defunct_reason, total_followers, monthly_impressions, updated_at,
      first_synced_at, last_synced_at
    `;
    const entities = db.prepare(`SELECT ${entityColumns} FROM entities ${whereClause} ORDER BY ${safeSort} ${safeOrder} NULLS LAST`).all(...params);

    // Fast batched social accounts retrieval (kills N+1 query loop)
    const accountsByEntity = new Map();
    if (entities.length > 0) {
      const allAccounts = stmtAllAccounts.all();

      for (let i = 0; i < allAccounts.length; i++) {
        const acc = allAccounts[i];
        let list = accountsByEntity.get(acc.entity_id);
        if (!list) {
          list = [];
          accountsByEntity.set(acc.entity_id, list);
        }
        list.push(acc);
      }
    }

    let sumFollowers = 0;
    let sumImpressions = 0;
    let sumPageviews = 0;
    let sumDa = 0;
    let daCount = 0;
    let websiteCount = 0;

    for (let i = 0; i < entities.length; i++) {
      const e = entities[i];
      const accounts = accountsByEntity.get(e.id) || [];
      let brokenCount = 0;
      let unverifiedCount = 0;
      let accFollowers = 0;

      for (let j = 0; j < accounts.length; j++) {
        const a = accounts[j];
        if (a.is_unreachable === 1) {
          brokenCount++;
          unverifiedCount++;
        } else if (a.follower_source !== 'scraped') {
          unverifiedCount++;
        }
        accFollowers += Number(a.current_followers) || 0;
      }

      const verificationStatus = accounts.length === 0
        ? 'no_accounts'
        : brokenCount > 0
        ? 'broken'
        : unverifiedCount > 0
        ? 'unverified'
        : 'verified';

      const totalFol = accFollowers || e.total_followers || 0;
      const parsedSurvey = e.brand_survey
        ? (typeof e.brand_survey === 'string' ? (() => { try { return JSON.parse(e.brand_survey); } catch { return e.brand_survey; } })() : e.brand_survey)
        : null;

      e.city = e.city || null;
      e.state_region = e.state_region || e.state || null;
      e.total_followers = totalFol;
      e.raw_disciplines = e.sheet_disciplines || e.disciplines || '';
      e.disciplines = e.disciplines ? e.disciplines.split(',').map(d => d.trim()).filter(Boolean) : [];
      e.social_accounts = accounts;
      e.verification_status = verificationStatus;
      e.broken_count = brokenCount;
      e.unverified_count = unverifiedCount;
      e.date_applied = e.date_applied || null;
      e.funnel_color = e.funnel_color || 'NONE';
      e.funnel_status_text = e.funnel_status_text || '';
      e.had_first_call = e.had_first_call ? 1 : 0;
      e.sent_terms = e.sent_terms ? 1 : 0;
      e.agreed_terms = e.agreed_terms ? 1 : 0;
      e.agreed_terms_raw = e.agreed_terms_raw || '';
      e.had_second_call = e.had_second_call ? 1 : 0;
      e.sent_requirements = e.sent_requirements ? 1 : 0;
      e.confirmed_requirements = e.confirmed_requirements ? 1 : 0;
      e.signed_exclusive = e.signed_exclusive ? 1 : 0;
      e.post_profile_verified = e.post_profile_verified ? 1 : 0;
      e.post_deliverables_submitted = e.post_deliverables_submitted ? 1 : 0;
      e.exclusivity_status = e.exclusivity_status || (e.signed_exclusive ? 'signed_exclusive' : 'none');
      e.brand_survey = parsedSurvey;
      e.brand_survey_json = parsedSurvey;
      e.brand_survey_completed = e.brand_survey_completed ? 1 : 0;
      e.business_status = e.business_status || 'active';
      e.defunct_reason = e.defunct_reason || null;
      e.funnel_stage = e.funnel_stage || 'just_applied';
      e.funnel_stage_label = e.funnel_stage_label || 'Just Applied';
      e.funnel_progress = e.funnel_progress !== null && e.funnel_progress !== undefined ? e.funnel_progress : 10;
      e.funnel_notes = e.funnel_notes || '';
      e.website_url = e.website_url || null;
      e.domain_authority = e.domain_authority !== null && e.domain_authority !== undefined ? e.domain_authority : null;
      e.monthly_pageviews = e.monthly_pageviews !== null && e.monthly_pageviews !== undefined ? e.monthly_pageviews : null;
      e.industry_sector = e.industry_sector || null;
      e.is_trusted_source = e.is_trusted_source ? 1 : 0;
      e.world_tags = e.world_tags || '';
      e.niche_tags = e.niche_tags || '';
      e.horse_creator_score = e.horse_creator_score !== null && e.horse_creator_score !== undefined ? e.horse_creator_score : (e.entity_type === 'creator' ? 70 : null);
      e.updated_at = e.updated_at || null;

      sumFollowers += totalFol;
      sumImpressions += Number(e.monthly_impressions) || 0;
      sumPageviews += Number(e.monthly_pageviews) || 0;
      if (e.domain_authority && e.domain_authority > 0) {
        sumDa += Number(e.domain_authority);
        daCount++;
      }
      if (e.website_url && e.website_url.trim() && e.website_url.trim() !== '-') {
        websiteCount++;
      }
    }

    const hydrated = entities;
    const summary = {
      entity_count: hydrated.length,
      total_followers: sumFollowers,
      total_reach: sumFollowers,
      total_impressions: sumImpressions,
      avg_followers: hydrated.length > 0 ? sumFollowers / hydrated.length : 0,
      total_pageviews: sumPageviews,
      avg_da: daCount > 0 ? Math.round((sumDa / daCount) * 10) / 10 : 0,
      da_count: daCount,
      website_count: websiteCount
    };

    // Calculate base condition for status pills in active scope
    const baseScopeParts = [];
    const baseScopeParams = [];
    if (scope === 'roster' || scope === 'creator_partner_roster') {
      baseScopeParts.push(db.SCOPE_ROSTER_SQL || "(entity_type = 'creator' OR (entity_type = 'partner' AND partnership_status = 'partner'))");
    } else if (scope === 'archive' || scope === 'business_archive' || scope === 'greater_business_archive') {
      baseScopeParts.push(db.SCOPE_ARCHIVE_SQL || "(entity_type = 'partner' OR entity_type = 'business')");
    } else if (entity_type && entity_type !== 'All' && entity_type !== 'all') {
      if (entity_type.toLowerCase() === 'partner') {
        baseScopeParts.push(db.SCOPE_ARCHIVE_SQL || "(entity_type = 'partner' OR entity_type = 'business')");
      } else {
        baseScopeParts.push('entity_type = ?');
        baseScopeParams.push(entity_type.trim().toLowerCase());
      }
    }
    if (business_status && business_status !== 'all') {
      baseScopeParts.push('business_status = ?');
      baseScopeParams.push(business_status.trim().toLowerCase());
    } else if (show_defunct !== 'true' && show_defunct !== '1') {
      baseScopeParts.push("COALESCE(business_status, 'active') != 'defunct'");
    }
    const baseScopeCondition = baseScopeParts.length > 0 ? 'WHERE ' + baseScopeParts.map(p => p.replace(/\b(entity_type|partnership_status|business_status)\b/g, 'e.$1')).join(' AND ') : '';
    const nowMs = Date.now();
    const isMetaFresh = directoryMetaCache.expiresAt > nowMs;
    const scopeCacheKey = `${baseScopeCondition}|${JSON.stringify(baseScopeParams)}`;

    let scopeStatusCounts = isMetaFresh ? directoryMetaCache.scopeStatusByKey.get(scopeCacheKey) : null;
    if (!scopeStatusCounts) {
      scopeStatusCounts = db.prepare(`
        SELECT
          COUNT(*) as total,
          COALESCE(SUM(CASE WHEN sa_agg.has_unverified = 1 OR sa_agg.entity_id IS NULL THEN 1 ELSE 0 END), 0) as needs_review,
          COALESCE(SUM(CASE WHEN sa_agg.has_broken = 1 THEN 1 ELSE 0 END), 0) as broken
        FROM entities e
        LEFT JOIN (
          SELECT
            entity_id,
            MAX(CASE WHEN is_unreachable = 1 THEN 1 ELSE 0 END) as has_broken,
            MAX(CASE WHEN is_unreachable = 1 OR follower_source != 'scraped' THEN 1 ELSE 0 END) as has_unverified
          FROM social_accounts
          WHERE COALESCE(status, 'active') != 'dead_removed'
          GROUP BY entity_id
        ) sa_agg ON sa_agg.entity_id = e.id
        ${baseScopeCondition}
      `).get(...baseScopeParams);
      directoryMetaCache.scopeStatusByKey.set(scopeCacheKey, scopeStatusCounts);
    }

    const totalInScope = scopeStatusCounts.total || 0;
    const needsReviewInScope = scopeStatusCounts.needs_review || 0;
    const brokenInScope = scopeStatusCounts.broken || 0;
    const verifiedInScope = totalInScope - needsReviewInScope;

    let distinctSectors = isMetaFresh ? directoryMetaCache.distinctSectors : null;
    if (!distinctSectors) {
      distinctSectors = stmtDistinctSectors.all().map(r => r.industry_sector);
      directoryMetaCache.distinctSectors = distinctSectors;
    }

    let aggCounts = isMetaFresh ? directoryMetaCache.aggCounts : null;
    if (!aggCounts) {
      aggCounts = stmtAggCounts.get();
      directoryMetaCache.aggCounts = aggCounts;
    }
    if (!isMetaFresh) {
      directoryMetaCache.expiresAt = nowMs + 1500;
    }

    const scopeCounts = {
      total: aggCounts.all_total,
      all: aggCounts.all_total,
      roster: aggCounts.scope_roster,
      archive: aggCounts.scope_archive,
      creators: aggCounts.creators_total,
      active_partners: aggCounts.active_partners,
      external_businesses: aggCounts.external_businesses
    };

    const funnelCounts = {
      total: aggCounts.creators_total,
      reach_out_application: aggCounts.reach_out_application,
      need_1st_call: aggCounts.need_1st_call,
      missed_call: aggCounts.missed_call,
      wants_to_join: aggCounts.wants_to_join,
      terms_sent: aggCounts.terms_sent,
      terms_agreed: aggCounts.terms_agreed,
      had_second_call: aggCounts.had_second_call,
      requirements_sent: aggCounts.requirements_sent,
      fully_completed: aggCounts.fully_completed,
      requirements_confirmed: aggCounts.requirements_confirmed,
      post_profile_verified: aggCounts.post_profile_verified,
      post_deliverables_submitted: aggCounts.post_deliverables_submitted,
      signed_exclusive: aggCounts.signed_exclusive,
      exclusive_interested: aggCounts.exclusive_interested,
      brand_survey_completed: aggCounts.brand_survey_completed,
      not_interested: aggCounts.not_interested,
      legacy_partners: aggCounts.legacy_partners,
      defunct_businesses: aggCounts.defunct_businesses
    };

    const defunctCount = aggCounts.defunct_businesses;

    const payloadJson = JSON.stringify({
      total: entities.length,
      entities: hydrated,
      summary: {
        entity_count: summary.entity_count,
        total_followers: summary.total_followers,
        total_reach: summary.total_reach,
        total_impressions: summary.total_impressions,
        avg_followers: Math.round(summary.avg_followers || 0),
        total_pageviews: summary.total_pageviews || 0,
        avg_da: summary.avg_da || 0,
        da_count: summary.da_count || 0,
        website_count: summary.website_count || 0,
        defunct_count: defunctCount,
        counts: {
          total: totalInScope,
          needs_review: needsReviewInScope,
          broken: brokenInScope,
          verified: verifiedInScope
        },
        scope_counts: scopeCounts,
        funnel_counts: funnelCounts,
        sectors: distinctSectors
      }
    });

    if (directoryMetaCache.responseByUrl.size > 20) {
      directoryMetaCache.responseByUrl.clear();
    }
    directoryMetaCache.responseByUrl.set(cacheKey, payloadJson);

    res.setHeader('Content-Type', 'application/json');
    res.send(payloadJson);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.patch('/socials/:id', async (req, res) => {
  try {
    const accountId = parseInt(req.params.id, 10);
    const account = db.prepare('SELECT * FROM social_accounts WHERE id = ?').get(accountId);
    if (!account) {
      return res.status(404).json({ error: 'Social account not found' });
    }


    const { handle, current_followers, verifyNow, category, category_tag } = req.body || {};
    let newHandle = account.handle;
    let newUrl = account.profile_url;
    let handleSource = account.handle_source || 'sheet';
    let newFollowers = account.current_followers;
    let followerSource = account.follower_source || 'sheet';


    const newCategory = category || category_tag;
    if (newCategory) {
      db.prepare(`
        UPDATE entities
        SET category_tag = ?,
            category_source = 'manual',
            last_synced_at = datetime('now')
        WHERE id = ?
      `).run(newCategory.trim(), account.entity_id);
    }


    let clean = account.handle;
    let handleChanged = false;


    if (handle !== undefined && handle !== null) {
      clean = String(handle).replace(/^[@#]+/, '').trim();
      if (clean !== account.handle) {
        newHandle = clean;
        newUrl = formatProfileUrl(account.platform, clean) || account.profile_url;
        handleSource = 'manual';
        handleChanged = true;
      }
    }


    if (current_followers !== undefined && current_followers !== null && current_followers !== '') {
      const parsedFollowers = typeof current_followers === 'number'
        ? Math.round(current_followers)
        : parseInt(String(current_followers).replace(/[^\d]/g, ''), 10);
      if (Number.isFinite(parsedFollowers) && parsedFollowers >= 0) {
        newFollowers = parsedFollowers;
        followerSource = 'manual';
      }
    }


    db.prepare(`
      UPDATE social_accounts
      SET handle = ?,
          profile_url = ?,
          handle_source = ?,
          current_followers = ?,
          follower_source = ?,
          is_unreachable = CASE WHEN ? THEN 0 ELSE is_unreachable END,
          unreachable_reason = CASE WHEN ? THEN NULL ELSE unreachable_reason END,
          last_updated_at = datetime('now')
      WHERE id = ?
    `).run(newHandle, newUrl, handleSource, newFollowers, followerSource, handleChanged ? 1 : 0, handleChanged ? 1 : 0, accountId);


    recalculateEntityFollowers(account.entity_id);


    let verifyResult = null;
    if (verifyNow) {
      verifyResult = await verifySocialAccount(accountId, { force: true }).catch((err) => ({
        success: false,
        reason: err.message
      }));
    }


    const updatedAcc = db.prepare('SELECT * FROM social_accounts WHERE id = ?').get(accountId);
    const updatedEntity = db.prepare('SELECT * FROM entities WHERE id = ?').get(account.entity_id);


    res.json({
      status: 'success',
      account: updatedAcc,
      entity: updatedEntity,
      verifyResult
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});


router.patch('/entities/:id', async (req, res) => {
  try {
    const entityId = parseInt(req.params.id, 10);
    const entity = db.prepare('SELECT * FROM entities WHERE id = ?').get(entityId);
    if (!entity) {
      return res.status(404).json({ error: 'Entity not found' });
    }


    const newCategory = req.body.category || req.body.category_tag;
    if (newCategory) {
      db.prepare(`
        UPDATE entities
        SET category_tag = ?,
            category_source = 'manual',
            last_synced_at = datetime('now')
        WHERE id = ?
      `).run(newCategory.trim(), entityId);
    }


    const updated = db.prepare('SELECT * FROM entities WHERE id = ?').get(entityId);
    res.json({ status: 'success', entity: updated });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});


router.post('/entities/:id/socials', async (req, res) => {
  try {
    const entityId = parseInt(req.params.id, 10);
    const entity = db.prepare('SELECT id FROM entities WHERE id = ?').get(entityId);
    if (!entity) {
      return res.status(404).json({ error: 'Entity not found' });
    }
    const { platform, handle, current_followers } = req.body || {};
    if (!platform || !handle) {
      return res.status(400).json({ error: 'Platform and handle are required' });
    }


    const normalizedPlatform = platform.toLowerCase().trim();
    const clean = String(handle).replace(/^[@#]+/, '').trim();
    const url = formatProfileUrl(normalizedPlatform, clean);
    const followers = parseInt(String(current_followers || 0).replace(/[^\d]/g, ''), 10) || 0;

    const existingDup = db.prepare(
      'SELECT * FROM social_accounts WHERE entity_id = ? AND platform = ? AND LOWER(handle) = LOWER(?)'
    ).get(entityId, normalizedPlatform, clean);
    if (existingDup) {
      return res.status(409).json({ error: `Account @${clean} already exists for ${normalizedPlatform}`, account: existingDup });
    }


    const insertStmt = db.prepare(`
      INSERT INTO social_accounts (
        entity_id, platform, handle, sheet_handle, profile_url, current_followers, handle_source, follower_source, last_updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, 'manual', 'manual', datetime('now'))
    `);
    const result = insertStmt.run(entityId, normalizedPlatform, clean, null, url, followers);
    recalculateEntityFollowers(entityId);


    const newAcc = db.prepare('SELECT * FROM social_accounts WHERE id = ?').get(result.lastInsertRowid);
    const updatedEntity = db.prepare('SELECT * FROM entities WHERE id = ?').get(entityId);


    res.json({ status: 'success', account: newAcc, entity: updatedEntity });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});


// Batch update all handles and numbers for a creator
router.put('/entities/:id/socials', async (req, res) => {
  try {
    const entityId = parseInt(req.params.id, 10);
    const entity = db.prepare('SELECT * FROM entities WHERE id = ?').get(entityId);
    if (!entity) return res.status(404).json({ error: 'Entity not found' });


    const { category, accounts, deletedIds } = req.body || {};


    if (category) {
      db.prepare(`
        UPDATE entities
        SET category_tag = ?,
            category_source = 'manual',
            last_synced_at = datetime('now')
        WHERE id = ?
      `).run(category.trim(), entityId);
    }


    if (Array.isArray(deletedIds) && deletedIds.length > 0) {
      for (const delId of deletedIds) {
        if (typeof delId === 'number') {
          db.prepare('DELETE FROM social_accounts WHERE id = ? AND entity_id = ?').run(delId, entityId);
        }
      }
    }


    if (Array.isArray(accounts)) {
      for (const item of accounts) {
        const platform = (item.platform || '').toLowerCase().trim();
        if (!platform) continue;


        const rawHandle = item.handle !== undefined && item.handle !== null ? String(item.handle).trim() : '';
        const cleanHandle = rawHandle.replace(/^[@#]+/, '').trim();
        const followers = item.current_followers !== undefined && item.current_followers !== null && item.current_followers !== ''
          ? (typeof item.current_followers === 'number' ? Math.round(item.current_followers) : parseInt(String(item.current_followers).replace(/[^\d]/g, ''), 10) || 0)
          : null;


        let existing = null;
        if (item.id) {
          existing = db.prepare('SELECT * FROM social_accounts WHERE id = ? AND entity_id = ?').get(item.id, entityId);
        } else if (cleanHandle) {
          existing = db.prepare('SELECT * FROM social_accounts WHERE entity_id = ? AND platform = ? AND LOWER(handle) = LOWER(?)').get(entityId, platform, cleanHandle);
        }


        const newUrl = cleanHandle ? (formatProfileUrl(platform, cleanHandle) || (existing ? existing.profile_url : null)) : null;


        if (existing) {
          const updatedHandle = cleanHandle !== '' ? cleanHandle : existing.handle;
          const updatedFollowers = followers !== null ? followers : existing.current_followers;
          const handleChanged = cleanHandle !== '' && cleanHandle !== existing.handle;

          if (handleChanged) {
            const conflict = db.prepare(
              'SELECT id FROM social_accounts WHERE entity_id = ? AND platform = ? AND handle = ? AND id != ?'
            ).get(entityId, platform, updatedHandle, existing.id);
            if (conflict) {
              continue;
            }
          }


          const followerSource = item.follower_source || (handleChanged ? 'manual' : existing.follower_source);
          const isUnreachable = item.is_unreachable !== undefined
            ? (item.is_unreachable ? 1 : 0)
            : (handleChanged ? 0 : existing.is_unreachable);
          const unreachableReason = item.unreachable_reason !== undefined
            ? item.unreachable_reason
            : (handleChanged ? null : existing.unreachable_reason);

          db.prepare(`
            UPDATE social_accounts
            SET handle = ?,
                profile_url = ?,
                current_followers = ?,
                handle_source = CASE WHEN ? THEN 'manual' ELSE handle_source END,
                follower_source = ?,
                is_unreachable = ?,
                unreachable_reason = ?,
                last_updated_at = datetime('now')
            WHERE id = ?
          `).run(
            updatedHandle,
            newUrl || existing.profile_url,
            updatedFollowers,
            handleChanged ? 1 : 0,
            followerSource,
            isUnreachable,
            unreachableReason,
            existing.id
          );
        } else if (cleanHandle) {
          db.prepare(`
            INSERT OR IGNORE INTO social_accounts (
              entity_id, platform, handle, sheet_handle, profile_url, current_followers, handle_source, follower_source, last_updated_at
            ) VALUES (?, ?, ?, ?, ?, ?, 'manual', 'manual', datetime('now'))
          `).run(
            entityId,
            platform,
            cleanHandle,
            null,
            newUrl,
            followers !== null ? followers : 0
          );
        }
      }
    }


    recalculateEntityFollowers(entityId);


    const updatedEntity = db.prepare('SELECT * FROM entities WHERE id = ?').get(entityId);
    const updatedAccounts = db.prepare(`
      SELECT id, entity_id, platform, handle, sheet_handle, profile_url, current_followers, handle_source, follower_source, last_scraped_at, is_api_authorized, is_unreachable, unreachable_reason, status
      FROM social_accounts
      WHERE entity_id = ? AND COALESCE(status, 'active') != 'dead_removed'
      ORDER BY id ASC
    `).all(entityId);


    res.json({
      status: 'success',
      entity: updatedEntity,
      accounts: updatedAccounts
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});


// Verify all platforms for a creator
router.post('/entities/:id/verify-all', async (req, res) => {
  try {
    const entityId = parseInt(req.params.id, 10);
    const result = await verifyEntityAccounts(entityId);
    if (!result.success) {
      return res.status(400).json(result);
    }
    res.json({ status: 'success', ...result });
  } catch (err) {
    res.status(500).json({ status: 'failed', error: err.message });
  }
});


// Live-verify an arbitrary handle on the fly
router.post('/socials/test-verify', async (req, res) => {
  try {
    const { platform, handle } = req.body || {};
    const result = await verifyHandleLive(platform, handle);
    res.json({ status: 'success', result });
  } catch (err) {
    res.status(500).json({ status: 'failed', error: err.message });
  }
});


router.post('/socials/:id/verify', async (req, res) => {
  try {
    const accountId = parseInt(req.params.id, 10);
    const { handle } = req.body || {};


    if (handle && typeof handle === 'string' && handle.trim()) {
      const cleanHandle = handle.replace(/^[@#]+/, '').trim();
      const existing = db.prepare('SELECT * FROM social_accounts WHERE id = ?').get(accountId);
      if (existing) {
        const platform = (existing.platform || '').toLowerCase();
        const newUrl = formatProfileUrl(platform, cleanHandle);
        const handleChanged = cleanHandle.toLowerCase() !== (existing.handle || '').toLowerCase();
        db.prepare(`
          UPDATE social_accounts
          SET handle = ?,
              profile_url = COALESCE(?, profile_url),
              handle_source = CASE WHEN ? THEN 'manual' ELSE handle_source END,
              is_unreachable = CASE WHEN ? THEN 0 ELSE is_unreachable END,
              unreachable_reason = CASE WHEN ? THEN NULL ELSE unreachable_reason END,
              last_updated_at = datetime('now')
          WHERE id = ?
        `).run(cleanHandle, newUrl, handleChanged ? 1 : 0, handleChanged ? 1 : 0, handleChanged ? 1 : 0, accountId);
      }
    }


    const result = await verifySocialAccount(accountId, { force: true });
    const updatedAcc = db.prepare('SELECT * FROM social_accounts WHERE id = ?').get(accountId);
    res.json({ status: 'success', result, account: updatedAcc });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});


router.post('/sync/manual', async (req, res) => {
  try {
    const result = await syncFromSheet();
    res.json({ status: 'success', ...result });
  } catch (err) {
    res.status(500).json({ status: 'failed', error: err.message });
  }
});


router.post('/sync/enrich', (req, res) => {
  enrichAllSocialFollowers(['youtube', 'tiktok', 'instagram', 'facebook', 'twitter']).catch((err) => {
    console.error('[sync] Social enrichment failed:', err.message);
  });
  res.json({ status: 'success', enrichment: 'started' });
});


router.post('/entities/:id/verify-instagram', async (req, res) => {
  try {
    const entityId = parseInt(req.params.id, 10);
    const igAccount = db.prepare("SELECT id FROM social_accounts WHERE entity_id = ? AND platform = 'instagram' LIMIT 1").get(entityId);
    if (!igAccount) {
      return res.status(404).json({ success: false, reason: 'No Instagram account found for this creator' });
    }
    const result = await verifyInstagramAccount(igAccount.id);
    if (!result.success) {
      return res.status(400).json(result);
    }
    res.json({ status: 'success', ...result });
  } catch (err) {
    res.status(500).json({ status: 'failed', error: err.message });
  }
});


router.post('/social/verify-instagram', async (req, res) => {
  try {
    const { handle, accountId } = req.body || {};
    if (handle || accountId) {
      const result = await verifyInstagramAccount(handle || accountId);
      return res.json({ status: 'success', ...result });
    }
    const results = await verifyDiscrepantInstagramAccounts(20);
    res.json({ status: 'success', results });
  } catch (err) {
    res.status(500).json({ status: 'failed', error: err.message });
  }
});


const { createCohortBackup, listBackups } = require('./backup');


router.get('/backups', (req, res) => {
  try {
    const data = listBackups();
    res.json({ status: 'success', ...data });
  } catch (err) {
    res.status(500).json({ status: 'failed', error: err.message });
  }
});


router.post('/backups/run', async (req, res) => {
  try {
    const result = await createCohortBackup();
    res.json({ status: 'success', ...result });
  } catch (err) {
    res.status(500).json({ status: 'failed', error: err.message });
  }
});


const path = require('path');
const fs = require('fs');
const { execSync } = require('child_process');


function shouldRegenerateExport(filePath, forceRefresh) {
  if (forceRefresh || !fs.existsSync(filePath)) return true;
  try {
    const fileMtime = fs.statSync(filePath).mtimeMs;
    const dbPath = db.dbPath || path.resolve(__dirname, '../data/network.db');
    if (fs.existsSync(dbPath) && fs.statSync(dbPath).mtimeMs > fileMtime) {
      return true;
    }
  } catch {}
  return false;
}

router.get('/export/unverified-csv', (req, res) => {
  try {
    const csvPath = path.resolve(__dirname, '../../output/unverified_creators_review.csv');
    if (shouldRegenerateExport(csvPath, req.query.refresh === '1')) {
      execSync('python scripts/export_unverified_review.py', { cwd: path.resolve(__dirname, '../..') });
    }
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="unverified_creators_review.csv"');
    fs.createReadStream(csvPath).pipe(res);
  } catch (err) {
    res.status(500).json({ error: 'Failed to export CSV: ' + err.message });
  }
});


router.get('/export/unverified-xlsx', (req, res) => {
  try {
    const xlsxPath = path.resolve(__dirname, '../../output/unverified_creators_review.xlsx');
    if (shouldRegenerateExport(xlsxPath, req.query.refresh === '1')) {
      execSync('python scripts/export_unverified_review.py', { cwd: path.resolve(__dirname, '../..') });
    }
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', 'attachment; filename="unverified_creators_review.xlsx"');
    fs.createReadStream(xlsxPath).pipe(res);
  } catch (err) {
    res.status(500).json({ error: 'Failed to export Excel workbook: ' + err.message });
  }
});


router.get('/creators/review-list', (req, res) => {
  try {
    const { entity_type, scope } = req.query;
    let whereClause = '';
    const params = [];
    if (scope === 'roster' || scope === 'creator_partner_roster') {
      whereClause = "WHERE (e.entity_type = 'creator' OR (e.entity_type = 'partner' AND e.partnership_status = 'partner'))";
    } else if (scope === 'archive' || scope === 'business_archive' || scope === 'greater_business_archive') {
      whereClause = "WHERE (e.entity_type = 'partner' OR e.entity_type = 'business')";
    } else if (entity_type && entity_type !== 'All' && entity_type !== 'all') {
      whereClause = 'WHERE e.entity_type = ?';
      params.push(entity_type.trim().toLowerCase());
    }


    const query = `
      SELECT 
        e.id as entity_id, e.name as entity_name, e.entity_type, e.category_tag, e.email, e.total_followers,
        sa.id as account_id, sa.platform, sa.handle, sa.sheet_handle, sa.profile_url,
        sa.current_followers, sa.follower_source, sa.is_unreachable, sa.unreachable_reason
      FROM entities e
      LEFT JOIN social_accounts sa ON e.id = sa.entity_id
      ${whereClause}
      ORDER BY e.entity_type ASC, e.name ASC, sa.platform ASC
    `;
    const rows = db.prepare(query).all(...params);


    const entitiesMap = new Map();
    for (const r of rows) {
      if (!entitiesMap.has(r.entity_id)) {
        entitiesMap.set(r.entity_id, {
          id: r.entity_id,
          name: r.entity_name,
          entity_type: r.entity_type,
          category: r.category_tag,
          email: r.email,
          total_followers: r.total_followers,
          accounts: []
        });
      }
      if (r.account_id) {
        entitiesMap.get(r.entity_id).accounts.push({
          id: r.account_id,
          platform: r.platform,
          handle: r.handle,
          sheet_handle: r.sheet_handle,
          profile_url: r.profile_url,
          current_followers: r.current_followers,
          follower_source: r.follower_source,
          is_unreachable: r.is_unreachable,
          unreachable_reason: r.unreachable_reason
        });
      }
    }


    const reviewList = [];
    for (const ent of entitiesMap.values()) {
      const brokenAccs = ent.accounts.filter(a => a.is_unreachable === 1);
      const unverifiedAccs = ent.accounts.filter(a => a.follower_source !== 'scraped' || a.is_unreachable === 1);
      if (ent.accounts.length === 0 || unverifiedAccs.length > 0) {
        reviewList.push({
          ...ent,
          broken_count: brokenAccs.length,
          unverified_count: unverifiedAccs.length,
          has_broken: brokenAccs.length > 0,
          unverified_accounts: unverifiedAccs
        });
      }
    }


    res.json({
      total: reviewList.length,
      creators: reviewList
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});


// Update a creator's funnel status & milestones (or partner notes/category safely)
router.put('/entities/:id/funnel', async (req, res) => {
  try {
    const entityId = parseInt(req.params.id, 10);
    const entity = db.prepare('SELECT * FROM entities WHERE id = ?').get(entityId);
    if (!entity) return res.status(404).json({ error: 'Entity not found' });

    const body = req.body || {};
    const newCategory = body.category || body.category_tag;
    const funnelNotes = body.funnel_notes !== undefined ? body.funnel_notes : entity.funnel_notes;
    const manualLock = body.manual_lock !== undefined ? (body.manual_lock ? 1 : 0) : 1;

    if (entity.entity_type === 'partner') {
      db.prepare(`
        UPDATE entities SET
          category_tag = CASE WHEN ? IS NOT NULL THEN ? ELSE category_tag END,
          category_source = CASE WHEN ? IS NOT NULL THEN 'manual' ELSE category_source END,
          funnel_stage = 'legacy_partner',
          funnel_stage_label = 'Legacy Partner',
          funnel_progress = NULL,
          funnel_color = 'NONE',
          funnel_status_text = 'Legacy Partner / Brand Collaboration',
          funnel_notes = ?,
          manual_lock = ?,
          is_locked = ?,
          updated_at = datetime('now')
        WHERE id = ?
      `).run(
        newCategory ? newCategory.trim() : null,
        newCategory ? newCategory.trim() : null,
        newCategory ? newCategory.trim() : null,
        funnelNotes,
        manualLock,
        manualLock,
        entityId
      );

      const updated = db.prepare('SELECT * FROM entities WHERE id = ?').get(entityId);
      return res.json({ status: 'success', entity: updated });
    }

    const color = body.color !== undefined ? body.color : (body.funnel_color !== undefined ? body.funnel_color : entity.funnel_color);
    const sentTerms = body.sent_terms !== undefined ? !!body.sent_terms : !!entity.sent_terms;
    const agreedTerms = body.agreed_terms !== undefined ? !!body.agreed_terms : !!entity.agreed_terms;
    const agreedTermsRaw = body.agreed_terms_raw !== undefined ? body.agreed_terms_raw : entity.agreed_terms_raw;
    const hadSecondCall = body.had_second_call !== undefined ? !!body.had_second_call : !!entity.had_second_call;
    const sentRequirements = body.sent_requirements !== undefined ? !!body.sent_requirements : !!entity.sent_requirements;
    const confirmedRequirements = body.confirmed_requirements !== undefined ? !!body.confirmed_requirements : !!entity.confirmed_requirements;
    const signedExclusive = body.signed_exclusive !== undefined ? !!body.signed_exclusive : !!entity.signed_exclusive;
    const dateApplied = body.date_applied !== undefined ? body.date_applied : entity.date_applied;

    // Secondary Post-Onboarding Milestones
    const postProfileVerified = body.post_profile_verified !== undefined
      ? (body.post_profile_verified ? 1 : 0)
      : (entity.post_profile_verified || 0);
    const postDeliverablesSubmitted = body.post_deliverables_submitted !== undefined
      ? (body.post_deliverables_submitted ? 1 : 0)
      : (confirmedRequirements ? 1 : (entity.post_deliverables_submitted || 0));
    let exclusivityStatus = body.exclusivity_status !== undefined
      ? body.exclusivity_status
      : (entity.exclusivity_status || (signedExclusive ? 'signed_exclusive' : 'none'));
    if (signedExclusive && exclusivityStatus !== 'signed_exclusive') {
      exclusivityStatus = 'signed_exclusive';
    }

    const computed = computeFunnelStage({
      color,
      sentTerms,
      agreedTerms,
      hadSecondCall,
      sentRequirements,
      confirmedRequirements,
      signedExclusive
    });

    const stage = body.funnel_stage || computed.funnel_stage;
    const stageLabel = body.funnel_stage_label || computed.funnel_stage_label;
    const progress = body.funnel_progress !== undefined ? body.funnel_progress : computed.funnel_progress;

    db.prepare(`
      UPDATE entities SET
        date_applied = ?,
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
        post_profile_verified = ?,
        post_deliverables_submitted = ?,
        exclusivity_status = ?,
        funnel_stage = ?,
        funnel_stage_label = ?,
        funnel_progress = ?,
        funnel_notes = ?,
        category_tag = CASE WHEN ? IS NOT NULL THEN ? ELSE category_tag END,
        category_source = CASE WHEN ? IS NOT NULL THEN 'manual' ELSE category_source END,
        manual_lock = ?,
        is_locked = ?,
        funnel_updated_at = datetime('now'),
        updated_at = datetime('now')
      WHERE id = ?
    `).run(
      dateApplied,
      computed.funnel_color,
      computed.funnel_status_text,
      computed.had_first_call ? 1 : 0,
      sentTerms ? 1 : 0,
      agreedTerms ? 1 : 0,
      agreedTermsRaw,
      hadSecondCall ? 1 : 0,
      sentRequirements ? 1 : 0,
      confirmedRequirements ? 1 : 0,
      signedExclusive ? 1 : 0,
      postProfileVerified,
      postDeliverablesSubmitted,
      exclusivityStatus,
      stage,
      stageLabel,
      progress,
      funnelNotes,
      newCategory ? newCategory.trim() : null,
      newCategory ? newCategory.trim() : null,
      newCategory ? newCategory.trim() : null,
      manualLock,
      manualLock,
      entityId
    );

    const updated = db.prepare('SELECT * FROM entities WHERE id = ?').get(entityId);
    res.json({ status: 'success', entity: updated });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Update secondary post-onboarding steps independently without modifying main funnel progress
router.put('/entities/:id/post-steps', async (req, res) => {
  try {
    const entityId = parseInt(req.params.id, 10);
    const entity = db.prepare('SELECT * FROM entities WHERE id = ?').get(entityId);
    if (!entity) return res.status(404).json({ error: 'Entity not found' });

    const body = req.body || {};
    const postProfileVerified = body.post_profile_verified !== undefined
      ? (body.post_profile_verified ? 1 : 0)
      : entity.post_profile_verified;
    const postDeliverablesSubmitted = body.post_deliverables_submitted !== undefined
      ? (body.post_deliverables_submitted ? 1 : 0)
      : entity.post_deliverables_submitted;
    const exclusivityStatus = body.exclusivity_status !== undefined
      ? body.exclusivity_status
      : (entity.exclusivity_status || 'none');
    const isSignedExclusive = exclusivityStatus === 'signed_exclusive' ? 1 : 0;
    const isConfirmedReqs = postDeliverablesSubmitted ? 1 : entity.confirmed_requirements;

    db.prepare(`
      UPDATE entities SET
        post_profile_verified = ?,
        post_deliverables_submitted = ?,
        exclusivity_status = ?,
        signed_exclusive = ?,
        confirmed_requirements = ?,
        updated_at = datetime('now')
      WHERE id = ?
    `).run(
      postProfileVerified,
      postDeliverablesSubmitted,
      exclusivityStatus,
      isSignedExclusive,
      isConfirmedReqs,
      entityId
    );

    const updated = db.prepare('SELECT * FROM entities WHERE id = ?').get(entityId);
    res.json({ status: 'success', entity: updated });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Get a creator's brand survey responses
router.get('/entities/:id/survey', (req, res) => {
  try {
    const entityId = parseInt(req.params.id, 10);
    const entity = db.prepare('SELECT id, name, brand_survey, brand_survey_completed, exclusivity_status FROM entities WHERE id = ?').get(entityId);
    if (!entity) return res.status(404).json({ error: 'Entity not found' });

    let survey = null;
    if (entity.brand_survey) {
      try { survey = JSON.parse(entity.brand_survey); } catch { survey = entity.brand_survey; }
    }
    res.json({
      entity_id: entity.id,
      name: entity.name,
      brand_survey_completed: Boolean(entity.brand_survey_completed),
      exclusivity_status: entity.exclusivity_status,
      survey,
      brand_survey_json: survey
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Update a creator's brand survey responses
router.put('/entities/:id/survey', (req, res) => {
  try {
    const entityId = parseInt(req.params.id, 10);
    const entity = db.prepare('SELECT * FROM entities WHERE id = ?').get(entityId);
    if (!entity) return res.status(404).json({ error: 'Entity not found' });

    const surveyData = req.body || {};
    const surveyJson = JSON.stringify(surveyData);
    const completed = Object.keys(surveyData).some(k => Boolean(surveyData[k])) ? 1 : 0;

    let exclusivityStatus = entity.exclusivity_status || 'none';
    if (surveyData.exclusive_agent_interest && String(surveyData.exclusive_agent_interest).toLowerCase().includes('yes')) {
      if (exclusivityStatus !== 'signed_exclusive') {
        exclusivityStatus = 'interested';
      }
    }

    db.prepare(`
      UPDATE entities SET
        brand_survey = ?,
        brand_survey_json = ?,
        brand_survey_completed = ?,
        exclusivity_status = ?,
        updated_at = datetime('now')
      WHERE id = ?
    `).run(surveyJson, surveyJson, completed, exclusivityStatus, entityId);

    const updated = db.prepare('SELECT * FROM entities WHERE id = ?').get(entityId);
    res.json({ status: 'success', entity: updated, survey: surveyData });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ==========================================
// Phase 7: Local USB Database Merge Route
// ==========================================
const { mergeExternalDatabase } = require('./backup');

router.post('/backups/merge-db', async (req, res) => {
  try {
    const { externalDbPath } = req.body || {};
    if (!externalDbPath) {
      return res.status(400).json({ status: 'failed', error: 'externalDbPath is required' });
    }
    const result = await mergeExternalDatabase(externalDbPath);
    res.json({ status: 'success', ...result });
  } catch (err) {
    res.status(500).json({ status: 'failed', error: err.message });
  }
});

// ==========================================
// Phase 2: Unified Ingestion & Business Sheet Sync
// ==========================================
const { importAllNewData, importFromBusinessSheet } = require('./import_new_data');

router.post('/sync/import-all', async (req, res) => {
  try {
    const result = await importAllNewData(req.body);
    res.json({ status: 'success', ...result });
  } catch (err) {
    res.status(500).json({ status: 'failed', error: err.message });
  }
});

router.post('/sync/business', async (req, res) => {
  try {
    const result = await importFromBusinessSheet(req.body?.spreadsheetId);
    res.json({ status: 'success', ...result });
  } catch (err) {
    res.status(500).json({ status: 'failed', error: err.message });
  }
});

// ==========================================
// Priority 2: Cross-List Deduplication & Specialist Enrichment
// ==========================================
const { runDeduplication } = require('./deduplicate');
const { ingestSpecialistList, enrichSpecialistRecord } = require('./enrich_emails');

router.post('/sync/deduplicate', async (req, res) => {
  try {
    const summary = await runDeduplication(req.body);
    res.json(summary);
  } catch (err) {
    console.error('[deduplicate] API Error:', err);
    res.status(500).json({ status: 'failed', error: err.message });
  }
});

router.post('/enrich/specialists', async (req, res) => {
  try {
    const { records, filePath, crawl = false } = req.body || {};
    const target = records || filePath;
    if (!target) {
      return res.status(400).json({ status: 'failed', error: 'records array or filePath is required' });
    }
    const result = await ingestSpecialistList(target, { crawl });
    res.json(result);
  } catch (err) {
    console.error('[enrich_emails] API Error:', err);
    res.status(500).json({ status: 'failed', error: err.message });
  }
});

router.post('/enrich/deep-scrape', async (req, res) => {
  try {
    const { websiteLimit, daLimit, overwrite } = req.body || {};
    const result = await runDeepEnrichment({ websiteLimit, daLimit, overwrite });
    res.json(result);
  } catch (err) {
    console.error('[deep-scrape] API Error:', err);
    res.status(500).json({ status: 'failed', error: err.message });
  }
});

router.put('/entities/:id/business-status', (req, res) => {
  try {
    const entityId = parseInt(req.params.id, 10);
    const existing = db.prepare('SELECT id FROM entities WHERE id = ?').get(entityId);
    if (!existing) {
      return res.status(404).json({ error: 'Entity not found' });
    }
    const { business_status, defunct_reason } = req.body || {};
    if (!['active', 'needs_review', 'defunct'].includes(business_status)) {
      return res.status(400).json({ error: 'business_status must be one of: active, needs_review, defunct' });
    }

    db.prepare(`
      UPDATE entities
      SET business_status = ?,
          defunct_reason = ?,
          updated_at = datetime('now')
      WHERE id = ?
    `).run(
      business_status,
      business_status === 'defunct' ? (defunct_reason || 'Marked defunct by curator') : null,
      entityId
    );

    const updated = db.prepare('SELECT * FROM entities WHERE id = ?').get(entityId);
    res.json({ status: 'success', entity: updated });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ==========================================
// Phase 3: Creator Discovery & Tourist Filter Routes
// ==========================================
const {
  runDiscoveryBatch,
  evaluateAndIngestCandidate,
  discoverCreatorsAcrossPlatforms,
  listDiscoveredCreators,
  approveDiscoveredCreator,
  dismissDiscoveredCreator
} = require('./scrapers/discover');
const { runCheckpointedSocialEnrichment, getLatestEnrichmentRun } = require('./socialEnricher');

router.get('/discover/creators', (req, res) => {
  try {
    const data = listDiscoveredCreators({ status: req.query.status || 'all' });
    res.json({ status: 'success', ...data });
  } catch (err) {
    res.status(500).json({ status: 'failed', error: err.message });
  }
});

router.post('/discover/creators', async (req, res) => {
  try {
    const result = await discoverCreatorsAcrossPlatforms(req.body || {});
    res.json({ status: 'success', ...result });
  } catch (err) {
    res.status(500).json({ status: 'failed', error: err.message });
  }
});

router.post('/discover/creators/:id/approve', (req, res) => {
  try {
    const result = approveDiscoveredCreator(req.params.id);
    if (!result.success) {
      return res.status(result.status || 400).json(result);
    }
    res.json({ status: 'success', ...result });
  } catch (err) {
    res.status(500).json({ status: 'failed', error: err.message });
  }
});

router.post('/discover/creators/:id/dismiss', (req, res) => {
  try {
    const result = dismissDiscoveredCreator(req.params.id);
    if (!result.success) {
      return res.status(result.status || 400).json(result);
    }
    res.json({ status: 'success', ...result });
  } catch (err) {
    res.status(500).json({ status: 'failed', error: err.message });
  }
});

router.get('/enrich/cohort-socials/status', (req, res) => {
  try {
    const run = getLatestEnrichmentRun();
    res.json({ status: 'success', run });
  } catch (err) {
    res.status(500).json({ status: 'failed', error: err.message });
  }
});

router.post('/enrich/cohort-socials', async (req, res) => {
  try {
    const limit = parseInt(req.body?.limit || 25, 10);
    const resume = req.body?.resume !== false;
    const result = await runCheckpointedSocialEnrichment({ limit, resume });
    res.json({ status: 'success', ...result });
  } catch (err) {
    res.status(500).json({ status: 'failed', error: err.message });
  }
});

router.post('/discover/run', async (req, res) => {
  try {
    const candidates = req.body?.candidates || [];
    const result = runDiscoveryBatch(candidates);
    res.json({ status: 'success', ...result });
  } catch (err) {
    res.status(500).json({ status: 'failed', error: err.message });
  }
});

router.post('/discover/evaluate', async (req, res) => {
  try {
    const candidate = req.body || {};
    const result = evaluateAndIngestCandidate(candidate);
    res.json({ status: 'success', ...result });
  } catch (err) {
    res.status(500).json({ status: 'failed', error: err.message });
  }
});

// ==========================================
// Phase 4: 10 Worlds YouTube Curation Routes
// ==========================================
const {
  WORLDS,
  getCurrentWeekBatch,
  get10WorldsDisplay,
  getBucketsForAllWorlds,
  seedOrScrapeWorldVideos,
  refreshWorldBatch,
  starVideoForWeek,
  swapSingleCard,
  promoteDiscoveryChannelToCRM,
  seedCurationQueue,
  enrichWorldVideosWithGemini
} = require('./scrapers/youtube_worlds');

router.get('/worlds', async (req, res) => {
  try {
    const weekBatch = req.query.week_batch || getCurrentWeekBatch();
    const data = await getBucketsForAllWorlds(weekBatch);
    res.json({ status: 'success', ...data });
  } catch (err) {
    console.error('[routes] Error in GET /worlds:', err);
    res.status(500).json({ status: 'failed', error: err.message || 'Internal server error' });
  }
});

router.get('/worlds/buckets', async (req, res) => {
  try {
    const weekBatch = req.query.week_batch || getCurrentWeekBatch();
    const data = await getBucketsForAllWorlds(weekBatch);
    res.json({ status: 'success', ...data });
  } catch (err) {
    console.error('[routes] Error in GET /worlds/buckets:', err);
    res.status(500).json({ status: 'failed', error: err.message || 'Internal server error' });
  }
});

router.post('/worlds/:world/shuffle', async (req, res) => {
  try {
    const worldName = req.params.world;
    const weekBatch = req.body?.week_batch || getCurrentWeekBatch();
    const result = refreshWorldBatch(worldName, weekBatch);
    try {
      await enrichWorldVideosWithGemini(worldName, weekBatch, { useGemini: true });
      const updatedDisplay = getBucketsForAllWorlds(weekBatch).worlds[worldName];
      if (updatedDisplay) {
        result.display = updatedDisplay;
        result.videos = updatedDisplay.displayed || result.videos;
      }
    } catch {}
    res.json(result);
  } catch (err) {
    console.error('[routes] Error in POST /worlds/:world/shuffle:', err);
    res.status(500).json({ status: 'failed', error: err.message || 'Internal server error' });
  }
});

router.post('/worlds/:world/enrich-ai', async (req, res) => {
  try {
    const worldName = req.params.world;
    const weekBatch = req.body?.week_batch || getCurrentWeekBatch();
    const result = await enrichWorldVideosWithGemini(worldName, weekBatch, { useGemini: true });
    res.json(result);
  } catch (err) {
    console.error('[routes] Error in POST /worlds/:world/enrich-ai:', err);
    res.status(500).json({ status: 'failed', error: err.message || 'Internal server error' });
  }
});

router.post('/worlds/video/:id/star', async (req, res) => {
  try {
    const videoId = req.params.id;
    const result = await starVideoForWeek(videoId);
    res.json(result);
  } catch (err) {
    console.error('[routes] Error in POST /worlds/video/:id/star:', err);
    res.status(500).json({ status: 'failed', error: err.message || 'Internal server error' });
  }
});

router.post('/worlds/video/:id/swap', async (req, res) => {
  try {
    const videoId = req.params.id;
    const result = await swapSingleCard(videoId);
    res.json(result);
  } catch (err) {
    console.error('[routes] Error in POST /worlds/video/:id/swap:', err);
    res.status(500).json({ status: 'failed', error: err.message || 'Internal server error' });
  }
});

router.post('/worlds/video/:id/promote-to-crm', async (req, res) => {
  try {
    const videoId = req.params.id;
    const result = await promoteDiscoveryChannelToCRM(videoId);
    res.json(result);
  } catch (err) {
    console.error('[routes] Error in POST /worlds/video/:id/promote-to-crm:', err);
    res.status(500).json({ status: 'failed', error: err.message || 'Internal server error' });
  }
});

router.post('/worlds/seed', async (req, res) => {
  try {
    const weekBatch = req.body?.week_batch || getCurrentWeekBatch();
    const result = await seedCurationQueue(weekBatch);
    res.json({ status: 'success', ...result });
  } catch (err) {
    console.error('[routes] Error in POST /worlds/seed:', err);
    res.status(500).json({ status: 'failed', error: err.message || 'Internal server error' });
  }
});

// ==========================================
// Phase 5: Push-Button 11-Blog & AI Show Script Generator Routes
// ==========================================
const { generateAll11BlogsAndScript, generateAICountdownShowScript } = require('./blog_generator');

router.post('/blogs/generate-all', async (req, res) => {
  try {
    const weekBatch = req.body?.week_batch || getCurrentWeekBatch();
    const listMode = req.body?.listMode || req.body?.list_mode || 'ranked';
    const useGemini = req.body?.use_gemini !== false;
    const result = await generateAll11BlogsAndScript(weekBatch, { listMode, useGemini });
    res.json(result);
  } catch (err) {
    res.status(500).json({ status: 'failed', error: err.message });
  }
});

router.post('/blogs/generate-script', async (req, res) => {
  try {
    const weekBatch = req.body?.week_batch || getCurrentWeekBatch();
    const listMode = req.body?.listMode || req.body?.list_mode || 'ranked';
    const useGemini = req.body?.use_gemini !== false;
    const script = await generateAICountdownShowScript(null, weekBatch, { listMode, useGemini });
    res.json({ status: 'success', script });
  } catch (err) {
    res.status(500).json({ status: 'failed', error: err.message });
  }
});

router.get('/blogs', (req, res) => {
  try {
    const { week_batch, blog_type, world_name } = req.query;
    const conditions = [];
    const params = [];
    if (week_batch) {
      conditions.push('week_batch = ?');
      params.push(week_batch);
    }
    if (blog_type) {
      conditions.push('blog_type = ?');
      params.push(blog_type);
    }
    if (world_name) {
      conditions.push('world_name = ?');
      params.push(world_name);
    }
    const where = conditions.length > 0 ? 'WHERE ' + conditions.join(' AND ') : '';
    const blogs = db.prepare(`SELECT id, week_batch, blog_type, world_name, title, list_mode, engine_used, created_at FROM generated_blogs ${where} ORDER BY id DESC`).all(...params);
    res.json({ status: 'success', blogs });
  } catch (err) {
    res.status(500).json({ status: 'failed', error: err.message });
  }
});

router.get('/blogs/:id', (req, res) => {
  try {
    const blog = db.prepare('SELECT * FROM generated_blogs WHERE id = ?').get(req.params.id);
    if (!blog) return res.status(404).json({ error: 'Blog not found' });
    res.json({ status: 'success', blog });
  } catch (err) {
    res.status(500).json({ status: 'failed', error: err.message });
  }
});

router.put('/blogs/:id', (req, res) => {
  try {
    const blog = db.prepare('SELECT * FROM generated_blogs WHERE id = ?').get(req.params.id);
    if (!blog) return res.status(404).json({ error: 'Blog not found' });
    const { title, html_content, markdown_content } = req.body || {};
    db.prepare(`
      UPDATE generated_blogs
      SET title = COALESCE(?, title),
          html_content = COALESCE(?, html_content),
          markdown_content = COALESCE(?, markdown_content)
      WHERE id = ?
    `).run(
      title !== undefined ? title : null,
      html_content !== undefined ? html_content : null,
      markdown_content !== undefined ? markdown_content : null,
      req.params.id
    );
    const updated = db.prepare('SELECT * FROM generated_blogs WHERE id = ?').get(req.params.id);
    res.json({ status: 'success', blog: updated });
  } catch (err) {
    res.status(500).json({ status: 'failed', error: err.message });
  }
});

// ==========================================
// Phase 6: WordPress REST API 1-Click Publisher
// ==========================================
router.get('/wp/status', (req, res) => {
  const config = getWpConfig();
  res.json({
    isConfigured: config.isConfigured,
    siteUrl: config.siteUrl,
    username: config.username ? config.username.slice(0, 3) + '***' : null
  });
});

router.post('/blogs/:id/publish-wp', async (req, res) => {
  try {
    const status = req.body?.status || 'draft';
    const result = await publishBlogById(req.params.id, status);
    res.json(result);
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// ==========================================
// Phase 7: Instagram Collaborator Syndication Queue
// ==========================================
router.get('/syndication/queue', (req, res) => {
  try {
    const queue = getSyndicationQueue();
    res.json({ success: true, queue });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

router.post('/syndication/sync', async (req, res) => {
  try {
    const result = await syncCollaboratorMedia();
    res.json(result);
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

router.post('/syndication/:id/status', (req, res) => {
  try {
    const { status } = req.body;
    const result = updateSyndicationStatus(req.params.id, status);
    res.json(result);
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// ==========================================
// Livestreams Subsystem - Cleanly Deprecated
// Aggregation handled by standalone streamHorseScraper desktop application
// ==========================================
router.all('/livestreams*', (req, res) => {
  res.status(410).json({
    status: 'deprecated',
    message: 'Livestream aggregation has moved to the standalone streamHorseScraper desktop application.'
  });
});

module.exports = router;




