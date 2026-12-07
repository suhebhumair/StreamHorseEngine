const db = require('./db');
const { createCohortBackup } = require('./backup');
const { normalizeDomain, scrapeTechnicalSignals } = require('./scrapers/domain_authority');
const { extractCleanHandle, formatProfileUrl, passesEquineGate } = require('./parser');
const { recalculateEntityFollowers } = require('./scrapers/enrich');
const { DESKTOP_USER_AGENTS } = require('./scrapers/constants');

const LINK_IN_BIO_HOSTS = ['linktr.ee', 'beacons.ai', 'campsite.bio', 'bio.link', 'milkshake.app', 'hoo.be', 'stan.store'];
const SUPPORTED_PLATFORMS = ['instagram', 'tiktok', 'youtube', 'facebook', 'twitter'];

/**
 * Extracts normalized social platform links from raw HTML content.
 */
function extractSocialLinksFromHtml(html) {
  if (!html || typeof html !== 'string') return {};
  const found = {};

  const patterns = [
    { platform: 'instagram', regex: /https?:\/\/(?:www\.)?instagram\.com\/([A-Za-z0-9_.-]+)/gi, skip: new Set(['p', 'reel', 'reels', 'explore', 'stories', 'accounts', 'share']) },
    { platform: 'tiktok', regex: /https?:\/\/(?:www\.)?tiktok\.com\/@([A-Za-z0-9_.-]+)/gi, skip: new Set(['discover', 'tag', 'music']) },
    { platform: 'youtube', regex: /https?:\/\/(?:www\.)?youtube\.com\/(@[A-Za-z0-9_.-]+|channel\/UC[A-Za-z0-9_-]+|c\/[A-Za-z0-9_.-]+)/gi, skip: new Set(['watch', 'shorts', 'results', 'feed']) },
    { platform: 'facebook', regex: /https?:\/\/(?:www\.)?facebook\.com\/([A-Za-z0-9_.-]+)/gi, skip: new Set(['sharer', 'share', 'dialog', 'tr', 'watch', 'groups', 'events', 'profile.php']) },
    { platform: 'twitter', regex: /https?:\/\/(?:www\.)?(?:twitter|x)\.com\/([A-Za-z0-9_.-]+)/gi, skip: new Set(['intent', 'share', 'home', 'search', 'i']) }
  ];

  for (const { platform, regex, skip } of patterns) {
    let match;
    while ((match = regex.exec(html)) !== null) {
      const rawSeg = match[1];
      if (!rawSeg) continue;
      const clean = extractCleanHandle(rawSeg, platform);
      if (!clean || skip.has(clean.toLowerCase())) continue;
      if (!found[platform]) {
        found[platform] = {
          platform,
          handle: clean,
          url: formatProfileUrl(platform, clean)
        };
      }
    }
  }

  return found;
}

/**
 * Extracts outbound social & Link-in-Bio URLs embedded inside YouTube channel ytInitialData JSON.
 */
function extractYouTubeExternalLinks(html) {
  if (!html || typeof html !== 'string') return { socials: {}, bioLinks: [], pageText: '' };
  const ytMatch = html.match(/var ytInitialData\s*=\s*(\{.+?\});<\/script>/s);
  const targetText = ytMatch ? ytMatch[1] : html;
  const socials = extractSocialLinksFromHtml(targetText);

  const bioLinks = [];
  const bioRegex = /https?:\/\/(?:linktr\.ee|beacons\.ai|campsite\.bio|bio\.link|milkshake\.app|hoo\.be|stan\.store)\/[A-Za-z0-9_.-]+/gi;
  let m;
  while ((m = bioRegex.exec(targetText)) !== null) {
    if (!bioLinks.includes(m[0])) bioLinks.push(m[0]);
  }

  const titleMatch = html.match(/<title>([^<]+)<\/title>/i);
  const descMatch = html.match(/<meta[^>]+name="description"[^>]+content="([^"]+)"/i);
  const pageText = `${titleMatch?.[1] || ''} ${descMatch?.[1] || ''}`;

  return { socials, bioLinks, pageText };
}

/**
 * Evaluates 5 independent identity signals to enforce a strict 3-point confirmation threshold
 * before automatically attaching a discovered social handle to a cohort entity.
 */
function scoreIdentityMatch(entity, existingSocials = [], candidate = {}) {
  let points = 0;
  const reasons = [];

  const handleNorm = (candidate.handle || '').toLowerCase().replace(/[^a-z0-9]/g, '');
  const entityNameTokens = (entity.name || '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter(t => t.length >= 3);

  // 1. Name token match against handle or discovered page title/text
  const pageCorpus = `${candidate.handle || ''} ${candidate.pageText || ''}`.toLowerCase();
  const matchedTokens = entityNameTokens.filter(t => pageCorpus.includes(t));
  if (matchedTokens.length > 0 && (matchedTokens.length >= 2 || (entityNameTokens.length === 1 && matchedTokens.length === 1))) {
    points++;
    reasons.push('name_token_match');
  }

  // 2. Existing handle affinity across platforms
  const sharesHandleStem = existingSocials.some(s => {
    const existingNorm = (s.handle || '').toLowerCase().replace(/[^a-z0-9]/g, '');
    return existingNorm.length >= 4 && (existingNorm === handleNorm || existingNorm.includes(handleNorm) || handleNorm.includes(existingNorm));
  });
  if (sharesHandleStem) {
    points++;
    reasons.push('cross_platform_handle_match');
  }

  // 3. Official website / bidirectional source confirmation
  const siteDomain = normalizeDomain(entity.website_url);
  if (candidate.sourceType === 'website' && siteDomain && (candidate.sourceUrl || '').toLowerCase().includes(siteDomain)) {
    points++;
    reasons.push('official_website_backlink');
  } else if (siteDomain && pageCorpus.includes(siteDomain)) {
    points++;
    reasons.push('bio_references_official_website');
  }

  // 4. Email domain / contact match
  const emailDomain = normalizeDomain(entity.email);
  if (emailDomain && (candidate.contactEmail?.toLowerCase().endsWith(`@${emailDomain}`) || (entity.email && candidate.contactEmail?.toLowerCase() === entity.email.toLowerCase()) || pageCorpus.includes(emailDomain))) {
    points++;
    reasons.push('email_or_domain_match');
  }

  // 5. Equine industry gate on surrounding bio/page metadata
  if (passesEquineGate(`${entity.disciplines || ''} ${candidate.pageText || ''}`)) {
    points++;
    reasons.push('equine_context_verified');
  }

  return {
    points,
    confirmed: points >= 3,
    reasons
  };
}

async function fetchHtmlSafe(url, timeoutMs = 6000) {
  try {
    const res = await fetch(url, {
      headers: {
        'User-Agent': DESKTOP_USER_AGENTS[0],
        'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8'
      },
      signal: AbortSignal.timeout(timeoutMs)
    });
    if (!res.ok) return null;
    const text = await res.text();
    return text.slice(0, 250000);
  } catch {
    return null;
  }
}

function getLatestEnrichmentRun() {
  return db.prepare('SELECT * FROM cohort_enrichment_runs ORDER BY id DESC LIMIT 1').get() || null;
}

/**
 * Resumable, checkpointed batch cohort enricher.
 * 1. Creates a SQLite .backup snapshot before execution.
 * 2. Resumes from latest checkpoint in cohort_enrichment_runs (if resume=true).
 * 3. Crawls official websites, Link-in-Bio pages, and YouTube ytInitialData.
 * 4. Requires strict 3-point identity confirmation before linking missing platforms;
 *    routes uncertain discoveries (< 3 signals) to suggested_social_links + Needs Review.
 * 5. Never overwrites manual_lock = 1 entities or locked_fields.
 */
async function runCheckpointedSocialEnrichment(options = {}) {
  const {
    limit = 25,
    resume = true,
    skipBackup = false,
    batchSize = 5,
    customFetcher = null
  } = options;

  let backupInfo = null;
  if (!skipBackup) {
    backupInfo = await createCohortBackup();
  }

  let runRow = null;
  let lastProcessedId = 0;
  let stats = {
    processedCount: 0,
    confirmedCount: 0,
    needsReviewCount: 0,
    skippedLockedCount: 0,
    discoveredLinksCount: 0,
    backupId: backupInfo?.backupId || null
  };

  if (resume) {
    const prev = db.prepare("SELECT * FROM cohort_enrichment_runs WHERE status = 'running' ORDER BY id DESC LIMIT 1").get();
    if (prev && prev.summary_json) {
      try {
        const parsed = JSON.parse(prev.summary_json);
        lastProcessedId = parsed.lastProcessedId || 0;
        stats = { ...stats, ...parsed };
        runRow = prev;
      } catch {}
    }
  }

  if (!runRow) {
    const ins = db.prepare(`
      INSERT INTO cohort_enrichment_runs (started_at, status, summary_json)
      VALUES (datetime('now'), 'running', ?)
    `).run(JSON.stringify({ lastProcessedId, ...stats }));
    runRow = db.prepare('SELECT * FROM cohort_enrichment_runs WHERE id = ?').get(ins.lastInsertRowid);
  }

  const entities = db.prepare(`
    SELECT id, name, email, website_url, disciplines, manual_lock, locked_fields, review_status
    FROM entities
    WHERE id > ?
      AND (entity_type = 'creator' OR partnership_status = 'partner')
    ORDER BY id ASC
    LIMIT ?
  `).all(lastProcessedId, limit);

  const insertSocialStmt = db.prepare(`
    INSERT OR IGNORE INTO social_accounts (
      entity_id, platform, handle, sheet_handle, profile_url, current_followers,
      follower_source, handle_source, proof_type, last_updated_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, 0, 'discovered', 'social_enricher', ?, datetime('now'), datetime('now'))
  `);

  const insertSuggestedStmt = db.prepare(`
    INSERT INTO suggested_social_links (entity_id, platform, suggested_handle, suggested_url, confidence, status, created_at)
    VALUES (?, ?, ?, ?, ?, 'pending', datetime('now'))
  `);

  const updateCheckpoint = db.prepare(`
    UPDATE cohort_enrichment_runs
    SET summary_json = ?
    WHERE id = ?
  `);

  const fetchHtml = customFetcher || fetchHtmlSafe;

  for (let i = 0; i < entities.length; i++) {
    const entity = entities[i];
    lastProcessedId = entity.id;
    stats.processedCount++;

    let lockedFields = [];
    try { lockedFields = entity.locked_fields ? JSON.parse(entity.locked_fields) : []; } catch {}
    const isSocialsLocked = entity.manual_lock === 1 || (Array.isArray(lockedFields) && lockedFields.includes('social_accounts'));
    if (isSocialsLocked) {
      stats.skippedLockedCount++;
      if ((i + 1) % batchSize === 0) {
        updateCheckpoint.run(JSON.stringify({ lastProcessedId, ...stats }), runRow.id);
      }
      continue;
    }

    const existingSocials = db.prepare('SELECT * FROM social_accounts WHERE entity_id = ?').all(entity.id);
    const existingPlatforms = new Set(existingSocials.map(s => (s.platform || '').toLowerCase()));
    const discoveredCandidates = [];

    // Source 1: Official Website + Link-in-Bio extraction
    const domain = normalizeDomain(entity.website_url);
    if (domain) {
      if (LINK_IN_BIO_HOSTS.some(h => domain.includes(h))) {
        const html = await fetchHtml(entity.website_url);
        const extracted = extractSocialLinksFromHtml(html || '');
        for (const item of Object.values(extracted)) {
          discoveredCandidates.push({
            ...item,
            sourceType: 'link_in_bio',
            sourceUrl: entity.website_url,
            pageText: html ? html.slice(0, 4000) : ''
          });
        }
      } else {
        const tech = await scrapeTechnicalSignals(domain);
        if (tech?.discoveredSocials) {
          for (const [plat, info] of Object.entries(tech.discoveredSocials)) {
            discoveredCandidates.push({
              platform: plat,
              handle: info.handle,
              url: info.url,
              sourceType: 'website',
              sourceUrl: `https://${domain}`,
              contactEmail: tech.contactEmail || null,
              pageText: `${entity.name} ${domain} ${tech.contactEmail || ''}`
            });
          }
        }
      }
    }

    // Source 2: YouTube ytInitialData links for entities that already have YouTube
    const ytAcc = existingSocials.find(s => (s.platform || '').toLowerCase() === 'youtube');
    if (ytAcc && (ytAcc.profile_url || ytAcc.handle)) {
      const ytUrl = ytAcc.profile_url || formatProfileUrl('youtube', ytAcc.handle);
      const ytHtml = await fetchHtml(ytUrl);
      if (ytHtml) {
        const { socials, bioLinks, pageText } = extractYouTubeExternalLinks(ytHtml);
        for (const item of Object.values(socials)) {
          discoveredCandidates.push({
            ...item,
            sourceType: 'youtube_ytInitialData',
            sourceUrl: ytUrl,
            pageText
          });
        }
        for (const bUrl of bioLinks.slice(0, 2)) {
          const bioHtml = await fetchHtml(bUrl);
          const bioSocials = extractSocialLinksFromHtml(bioHtml || '');
          for (const item of Object.values(bioSocials)) {
            discoveredCandidates.push({
              ...item,
              sourceType: 'link_in_bio',
              sourceUrl: bUrl,
              pageText: `${pageText} ${(bioHtml || '').slice(0, 2000)}`
            });
          }
        }
      }
    }

    // Deduplicate & apply 3-point identity confirmation per missing platform
    const seenPlatHandle = new Set();
    for (const cand of discoveredCandidates) {
      const plat = (cand.platform || '').toLowerCase();
      if (!SUPPORTED_PLATFORMS.includes(plat) || existingPlatforms.has(plat)) continue;

      const key = `${plat}:${(cand.handle || '').toLowerCase()}`;
      if (seenPlatHandle.has(key)) continue;
      seenPlatHandle.add(key);
      stats.discoveredLinksCount++;

      const verdict = scoreIdentityMatch(entity, existingSocials, cand);
      if (verdict.confirmed) {
        insertSocialStmt.run(
          entity.id,
          plat,
          cand.handle,
          cand.handle,
          cand.url || formatProfileUrl(plat, cand.handle),
          `3pt:${verdict.reasons.join(',')}`
        );
        existingPlatforms.add(plat);
        stats.confirmedCount++;
      } else {
        const existingSuggestion = db.prepare(`
          SELECT id FROM suggested_social_links
          WHERE entity_id = ? AND platform = ? AND LOWER(suggested_handle) = LOWER(?)
        `).get(entity.id, plat, cand.handle);

        if (!existingSuggestion) {
          insertSuggestedStmt.run(
            entity.id,
            plat,
            cand.handle,
            cand.url || formatProfileUrl(plat, cand.handle),
            verdict.points >= 2 ? 'medium' : 'low'
          );
        }
        db.prepare(`
          UPDATE entities SET review_status = 'needs_review', updated_at = datetime('now')
          WHERE id = ? AND (manual_lock = 0 OR manual_lock IS NULL)
        `).run(entity.id);
        stats.needsReviewCount++;
      }
    }

    recalculateEntityFollowers(entity.id);

    if ((i + 1) % batchSize === 0 || i === entities.length - 1) {
      updateCheckpoint.run(JSON.stringify({ lastProcessedId, ...stats }), runRow.id);
    }
  }

  db.prepare(`
    UPDATE cohort_enrichment_runs
    SET finished_at = datetime('now'),
        status = 'completed',
        summary_json = ?
    WHERE id = ?
  `).run(JSON.stringify({ lastProcessedId, ...stats }), runRow.id);

  return {
    success: true,
    runId: runRow.id,
    lastProcessedId,
    stats
  };
}

if (require.main === module) {
  runCheckpointedSocialEnrichment({ limit: 50 })
    .then((res) => {
      console.log(JSON.stringify(res, null, 2));
      process.exit(0);
    })
    .catch((err) => {
      console.error('[socialEnricher] Error:', err);
      process.exit(1);
    });
}

module.exports = {
  runCheckpointedSocialEnrichment,
  scoreIdentityMatch,
  extractSocialLinksFromHtml,
  extractYouTubeExternalLinks,
  getLatestEnrichmentRun
};
