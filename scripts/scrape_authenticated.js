#!/usr/bin/env node
/**
 * StreamHorse Network — Authenticated Instagram & Twitter Live Scraper
 * Uses your active Chrome session credentials to scrape the remaining 142 accounts
 * without login walls or 302 redirects.
 */

const path = require('path');
const fs = require('fs');
const { execSync } = require('child_process');

try { process.loadEnvFile(path.resolve(process.cwd(), 'backend/.env')); } catch {}
const db = require(path.resolve(process.cwd(), 'backend/src/db'));
const { recalculateEntityFollowers } = require(path.resolve(process.cwd(), 'backend/src/scrapers/enrich'));
const puppeteer = require(path.resolve(process.cwd(), 'backend/node_modules/puppeteer-core'));

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function parseFollowerText(str) {
  if (!str || typeof str !== 'string') return null;
  const match = str.match(/([\d][\d.,]*)\s*([kmb])?\s*(?:followers|follower|seguidores)?\b/i);
  if (!match) return null;

  const raw = match[1];
  const suffix = (match[2] || '').toUpperCase();
  let value;

  if (suffix) {
    const normalized = raw.includes(',') && !raw.includes('.')
      ? raw.replace(',', '.')
      : raw.replace(/,/g, '');
    value = parseFloat(normalized);
  } else {
    const stripped = raw.replace(/[^\d]/g, '');
    value = parseInt(stripped, 10);
  }

  if (!Number.isFinite(value) || value < 0) return null;
  if (suffix === 'K') value *= 1_000;
  if (suffix === 'M') value *= 1_000_000;
  if (suffix === 'B') value *= 1_000_000_000;

  const rounded = Math.round(value);
  return rounded > 0 ? rounded : null;
}

function cleanHandle(raw) {
  if (!raw || typeof raw !== 'string') return null;
  let clean = raw.trim();
  if (clean.startsWith('http://') || clean.startsWith('https://')) {
    try {
      const url = new URL(clean);
      const parts = url.pathname.split('/').filter(Boolean);
      if (parts.length > 0) clean = parts[0];
    } catch {}
  }
  clean = clean.replace(/^[@#]+/, '').replace(/[.,:;!?)"']+$/, '').trim();
  return clean.length > 0 ? clean : null;
}

async function main() {
  const sessionId = process.env.INSTAGRAM_SESSION_ID;
  const authToken = process.env.TWITTER_AUTH_TOKEN;

  if (!sessionId && !authToken) {
    console.error('Error: Neither INSTAGRAM_SESSION_ID nor TWITTER_AUTH_TOKEN found in backend/.env');
    process.exit(1);
  }

  // Find target unverified accounts
  const accounts = db.prepare(`
    SELECT sa.id, sa.entity_id, sa.platform, sa.handle, sa.current_followers, sa.follower_source, e.name as entity_name
    FROM social_accounts sa
    JOIN entities e ON sa.entity_id = e.id
    WHERE sa.platform IN ('instagram', 'twitter')
      AND sa.handle IS NOT NULL
      AND TRIM(sa.handle) != ''
      AND sa.follower_source != 'scraped'
    ORDER BY sa.platform ASC, sa.id ASC
  `).all();

  console.log(`=== Starting Authenticated Scrape for ${accounts.length} Accounts ===\n`);

  console.log('Launching Headless Chrome...');
  const browser = await puppeteer.launch({
    executablePath: 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    headless: 'new',
    args: ['--no-sandbox', '--disable-setuid-sandbox', '--disable-dev-shm-usage', '--window-size=1280,800']
  });

  const page = await browser.newPage();
  await page.setViewport({ width: 1280, height: 800 });

  // Set Instagram Cookies
  if (sessionId) {
    const dsUserId = sessionId.split('%3A')[0];
    await page.setCookie(
      { name: 'sessionid', value: sessionId, domain: '.instagram.com', path: '/' },
      { name: 'ds_user_id', value: dsUserId, domain: '.instagram.com', path: '/' }
    );
  }

  // Set Twitter Cookies
  if (authToken) {
    await page.setCookie(
      { name: 'auth_token', value: authToken, domain: '.x.com', path: '/' },
      { name: 'auth_token', value: authToken, domain: '.twitter.com', path: '/' }
    );
  }

  const results = {
    total: accounts.length,
    scraped: 0,
    updated: 0,
    preserved: 0,
    notFound404: 0,
    failed: 0,
    details: []
  };

  const updateStmt = db.prepare(`
    UPDATE social_accounts
    SET current_followers = ?,
        follower_source = 'scraped',
        is_unreachable = 0,
        unreachable_reason = NULL,
        last_scraped_at = datetime('now'),
        last_updated_at = datetime('now')
    WHERE id = ?
  `);

  const unreachableStmt = db.prepare(`
    UPDATE social_accounts
    SET is_unreachable = 1,
        unreachable_reason = ?,
        last_scraped_at = datetime('now'),
        last_updated_at = datetime('now')
    WHERE id = ?
  `);

  for (let i = 0; i < accounts.length; i++) {
    const acc = accounts[i];
    const p = acc.platform.toLowerCase();
    const handle = cleanHandle(acc.handle);
    const prefix = `[${i + 1}/${accounts.length}] [${p.toUpperCase()}] ${acc.entity_name} (@${handle || acc.handle})`;

    if (!handle) {
      console.log(`${prefix} -> SKIPPED (invalid handle format)`);
      results.failed++;
      continue;
    }

    const targetUrl = p === 'instagram'
      ? `https://www.instagram.com/${encodeURIComponent(handle)}/`
      : `https://x.com/${encodeURIComponent(handle)}`;

    try {
      await page.goto(targetUrl, { waitUntil: 'networkidle2', timeout: 25000 });

      const evaluation = await page.evaluate((platform) => {
        const text = document.body ? document.body.innerText : '';
        const title = document.title || '';

        // Check 404 / deleted
        const isInstagram404 = text.includes("Sorry, this page isn't available") || text.includes('link you followed may be broken');
        const isTwitter404 = text.includes("This account doesn’t exist") || text.includes("Hmm...this page doesn’t exist") || text.includes("Account suspended");

        if (isInstagram404 || isTwitter404) {
          return { notFound: true };
        }

        if (platform === 'instagram') {
          // Look for follower link or text
          const links = Array.from(document.querySelectorAll('a')).map(a => a.innerText);
          const followerLink = links.find(l => /followers/i.test(l));
          const match = (followerLink || text).match(/([\d.,]+[kmb]?)\s+followers/i);
          return {
            followerString: match ? match[0] : (followerLink || null),
            title
          };
        } else {
          // Twitter / X
          const links = Array.from(document.querySelectorAll('a')).map(a => a.innerText);
          const followerLink = links.find(l => /followers/i.test(l));
          const match = (followerLink || text).match(/([\d.,]+[kmb]?)\s+Followers/i);
          return {
            followerString: match ? match[0] : (followerLink || null),
            title
          };
        }
      }, p);

      if (evaluation.notFound) {
        results.notFound404++;
        unreachableStmt.run('Account not found (404) or suspended', acc.id);
        console.log(`${prefix} -> 404 NOT FOUND (marked unreachable, count preserved: ${acc.current_followers.toLocaleString()})`);
        results.details.push({ entity: acc.entity_name, platform: p, handle, status: '404' });
      } else if (evaluation.followerString) {
        const liveCount = parseFollowerText(evaluation.followerString);
        if (liveCount !== null && liveCount > 0) {
          results.scraped++;
          const differed = liveCount !== acc.current_followers;
          updateStmt.run(liveCount, acc.id);
          if (differed) {
            results.updated++;
            console.log(`${prefix} -> UPDATED: ${acc.current_followers.toLocaleString()} to ${liveCount.toLocaleString()}`);
          } else {
            results.preserved++;
            console.log(`${prefix} -> VERIFIED: ${liveCount.toLocaleString()} (matches baseline)`);
          }
          results.details.push({ entity: acc.entity_name, platform: p, handle, status: 'success', followers: liveCount });
        } else {
          results.preserved++;
          console.log(`${prefix} -> PRESERVED: ${acc.current_followers.toLocaleString()} (could not parse string: ${evaluation.followerString})`);
        }
      } else {
        results.preserved++;
        console.log(`${prefix} -> PRESERVED: ${acc.current_followers.toLocaleString()} (follower count hidden or protected)`);
      }
    } catch (err) {
      results.failed++;
      console.log(`${prefix} -> ERROR: ${err.message}`);
    }

    if (i < accounts.length - 1) {
      await sleep(1500 + Math.floor(Math.random() * 1000));
    }
  }

  await browser.close();

  // Recalculate entity totals
  console.log('\n=== Recalculating Total Follower Aggregates ===');
  const entityIds = [...new Set(accounts.map(a => a.entity_id))];
  for (const eid of entityIds) {
    recalculateEntityFollowers(eid);
  }

  console.log('=== Regenerating Excel Workbooks ===');
  try {
    execSync('python scripts/export_to_excel.py', { stdio: 'inherit' });
  } catch (e) {
    console.error('Excel export error:', e.message);
  }

  fs.writeFileSync('output/authenticated_scrape_results.json', JSON.stringify(results, null, 2));

  console.log('\n=== Authenticated Scrape Complete ===');
  console.log(`Total Accounts Processed: ${results.total}`);
  console.log(`Successfully Scraped & Verified: ${results.scraped}`);
  console.log(`Follower Counts Updated: ${results.updated}`);
  console.log(`Counts Preserved / Matching: ${results.preserved}`);
  console.log(`404 Unreachable / Suspended: ${results.notFound404}`);
  console.log(`Failed / Timed Out: ${results.failed}\n`);
}

main().catch(err => {
  console.error('Fatal scrape error:', err);
  process.exit(1);
});
