#!/usr/bin/env node
/**
 * StreamHorse Network — Safe Overnight Scraper Runner
 * 
 * Features:
 * - Round-robin platform interleaving (IG -> TT -> FB -> TW -> ...) to maximize delay per domain.
 * - Gentle ~35s delay with jitter (default 32-38s) to avoid burst rate limiting.
 * - Non-destructive: preserves existing follower counts on private accounts, login walls, or 429s.
 * - Live logging to console and output/overnight_scrape.log.
 * - Incremental progress saving to output/overnight_scrape_summary.json.
 * - Automatic database follower recalculation and Excel export upon completion.
 * 
 * Usage:
 *   node scripts/overnight_scrape.js
 *   node scripts/overnight_scrape.js --delay 30000 --max 50
 */

const fs = require('fs');
const path = require('path');
const { execSync } = require('child_process');
const db = require('../backend/src/db');
const { verifySocialAccount, recalculateEntityFollowers } = require('../backend/src/scrapers/enrich');

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function parseArgs(argv) {
  const options = {
    delay: 32000,          // base delay 32s (+0-6s jitter = 32-38s avg 35s)
    includeYoutube: false, // youtube was already verified today
    max: Infinity,         // max accounts to scrape
    help: false
  };

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--delay' && argv[i + 1]) {
      options.delay = Math.max(1000, parseInt(argv[++i], 10));
    } else if (arg === '--fast') {
      options.delay = 4000;
    } else if (arg === '--include-youtube') {
      options.includeYoutube = true;
    } else if (arg === '--max' && argv[i + 1]) {
      options.max = parseInt(argv[++i], 10);
    } else if (arg === '--help' || arg === '-h') {
      options.help = true;
    }
  }
  return options;
}

function logMessage(msg, logFile) {
  const timestamp = new Date().toISOString();
  const line = `[${timestamp}] ${msg}`;
  console.log(line);
  if (logFile) {
    fs.appendFileSync(logFile, line + '\n');
  }
}

function buildRoundRobinQueue(accountsByPlatform) {
  const queue = [];
  const platforms = Object.keys(accountsByPlatform);
  let hasMore = true;
  let index = 0;

  while (hasMore) {
    hasMore = false;
    for (const platform of platforms) {
      const list = accountsByPlatform[platform];
      if (index < list.length) {
        queue.push(list[index]);
        hasMore = true;
      }
    }
    index++;
  }
  return queue;
}

async function main() {
  const options = parseArgs(process.argv.slice(2));

  if (options.help) {
    console.log(`
StreamHorse Overnight Scraper
Options:
  --delay <ms>          Base delay in milliseconds between requests (default: 32000)
  --fast                Run with 4s delay (for testing small batches)
  --include-youtube     Also re-scrape YouTube channels (skipped by default since scraped today)
  --max <n>             Stop after processing n accounts
    `);
    process.exit(0);
  }

  const logDir = path.resolve(__dirname, '../output');
  if (!fs.existsSync(logDir)) fs.mkdirSync(logDir, { recursive: true });
  const logFile = path.join(logDir, 'overnight_scrape.log');
  const summaryFile = path.join(logDir, 'overnight_scrape_summary.json');

  logMessage('=== StreamHorse Network Overnight Scrape Initiated ===', logFile);
  logMessage(`Configuration: base delay = ${options.delay}ms, include YouTube = ${options.includeYoutube}`, logFile);

  // Fetch accounts needing scraping
  let query = `
    SELECT sa.id, sa.entity_id, sa.platform, sa.handle, sa.current_followers, sa.follower_source, sa.last_scraped_at, e.name as entity_name
    FROM social_accounts sa
    JOIN entities e ON sa.entity_id = e.id
    WHERE sa.handle IS NOT NULL AND TRIM(sa.handle) != ''
  `;

  if (!options.includeYoutube) {
    query += ` AND sa.platform != 'youtube'`;
  }

  query += ` ORDER BY sa.id ASC`;

  const allAccounts = db.prepare(query).all();

  // Group by platform
  const byPlatform = {};
  for (const acc of allAccounts) {
    const p = acc.platform.toLowerCase();
    if (!byPlatform[p]) byPlatform[p] = [];
    byPlatform[p].push(acc);
  }

  logMessage(`Target Accounts Found: ${allAccounts.length}`, logFile);
  for (const [p, list] of Object.entries(byPlatform)) {
    logMessage(`  - ${p.toUpperCase()}: ${list.length} accounts`, logFile);
  }

  // Interleave round-robin
  let queue = buildRoundRobinQueue(byPlatform);
  if (options.max < queue.length) {
    queue = queue.slice(0, options.max);
    logMessage(`Capped queue to first ${options.max} accounts due to --max`, logFile);
  }

  const estSeconds = Math.round((queue.length * (options.delay + 3000)) / 1000);
  const estHours = (estSeconds / 3600).toFixed(1);
  logMessage(`Queue built: ${queue.length} accounts. Estimated duration: ~${estHours} hours (~${estSeconds} seconds).\n`, logFile);

  const stats = {
    startedAt: new Date().toISOString(),
    total: queue.length,
    processed: 0,
    scrapedSuccess: 0,
    countUpdated: 0,
    preservedUnchanged: 0,
    loginWallOrPrivate: 0,
    rateLimited: 0,
    errors: 0,
    lastPlatformBackoff: {}
  };

  const saveSummary = () => {
    stats.lastUpdatedAt = new Date().toISOString();
    fs.writeFileSync(summaryFile, JSON.stringify(stats, null, 2));
  };

  saveSummary();

  // Handle clean exit
  let shutdownRequested = false;
  process.on('SIGINT', () => {
    logMessage('\nReceived SIGINT. Gracefully finalizing current progress...', logFile);
    shutdownRequested = true;
  });
  process.on('SIGTERM', () => {
    logMessage('\nReceived SIGTERM. Gracefully finalizing current progress...', logFile);
    shutdownRequested = true;
  });

  for (let i = 0; i < queue.length; i++) {
    if (shutdownRequested) break;

    const acc = queue[i];
    const p = acc.platform.toLowerCase();
    const prefix = `[${i + 1}/${queue.length}] [${p.toUpperCase()}] ${acc.entity_name} (@${acc.handle})`;

    // Check if platform is in active cooldown due to recent rate limit
    if (stats.lastPlatformBackoff[p] && Date.now() < stats.lastPlatformBackoff[p]) {
      const waitRemaining = Math.round((stats.lastPlatformBackoff[p] - Date.now()) / 1000);
      logMessage(`${prefix} -> SKIPPING for now (${p} in backoff cooldown for ${waitRemaining}s)`, logFile);
      continue;
    }

    try {
      const res = await verifySocialAccount(acc.id, { force: true });
      stats.processed++;

      if (res.success) {
        stats.scrapedSuccess++;
        if (res.differed) {
          stats.countUpdated++;
          logMessage(`${prefix} -> UPDATED: ${acc.current_followers.toLocaleString()} to ${res.newFollowers.toLocaleString()}`, logFile);
        } else {
          stats.preservedUnchanged++;
          logMessage(`${prefix} -> VERIFIED: ${res.newFollowers ? res.newFollowers.toLocaleString() : (acc.current_followers.toLocaleString() + ' (active)')}`, logFile);
        }
      } else if (res.handleNotFound) {
        logMessage(`${prefix} -> 404 NOT FOUND (marked unreachable)`, logFile);
      } else {
        stats.loginWallOrPrivate++;
        const reasonShort = (res.reason || 'Protected / Login Wall').slice(0, 70);
        logMessage(`${prefix} -> PRESERVED: ${acc.current_followers.toLocaleString()} (${reasonShort})`, logFile);
      }
    } catch (err) {
      stats.errors++;
      if (err.status === 429) {
        stats.rateLimited++;
        logMessage(`${prefix} -> RATE LIMITED (HTTP 429). Setting 3-minute backoff for ${p}.`, logFile);
        stats.lastPlatformBackoff[p] = Date.now() + 180000; // 3 min backoff
      } else if (err.status === 302 && p === 'instagram') {
        logMessage(`${prefix} -> INSTAGRAM 302 LOGIN WALL. Setting 2-minute backoff for instagram.`, logFile);
        stats.lastPlatformBackoff[p] = Date.now() + 120000; // 2 min backoff
      } else {
        logMessage(`${prefix} -> ERROR: ${err.message}`, logFile);
      }
    }

    if ((i + 1) % 5 === 0 || i === queue.length - 1) {
      saveSummary();
    }

    if (i < queue.length - 1 && !shutdownRequested) {
      // Calculate delay with random jitter (0 - 6000ms)
      const jitter = Math.floor(Math.random() * 6000);
      const sleepTime = options.delay + jitter;
      await sleep(sleepTime);
    }
  }

  // Final wrap up
  logMessage('\n=== Recalculating Total Follower Aggregates for All Entities ===', logFile);
  const allEntityIds = db.prepare('SELECT id FROM entities').all();
  for (const row of allEntityIds) {
    recalculateEntityFollowers(row.id);
  }

  stats.finishedAt = new Date().toISOString();
  saveSummary();

  logMessage('=== Generating Final Excel Export ===', logFile);
  try {
    execSync('python scripts/export_to_excel.py', { stdio: 'inherit' });
    logMessage('Excel workbooks updated successfully.', logFile);
  } catch (err) {
    logMessage(`Warning: Excel export failed: ${err.message}`, logFile);
  }

  logMessage('=== Overnight Scrape Completed Successfully ===\n', logFile);
}

main().catch(err => {
  console.error('Fatal runner error:', err);
  process.exit(1);
});
