#!/usr/bin/env node
/**
 * StreamHorse Network - Handle & Metrics CLI Manager
 * Allows operators to easily update creator handles and follower numbers from terminal,
 * with optional instant live verification.
 * 
 * Usage:
 *   node scripts/manage_handle.js --entity "Jenn Zeller" --platform instagram --handle "new_handle"
 *   node scripts/manage_handle.js --id 25 --platform facebook --handle "new_handle" --followers 12000
 *   node scripts/manage_handle.js --id 25 --verify-all
 */

const path = require('path');
const db = require('../backend/src/db');
const { formatProfileUrl } = require('../backend/src/parser');
const { verifySocialAccount, verifyEntityAccounts, recalculateEntityFollowers } = require('../backend/src/scrapers/enrich');

const args = process.argv.slice(2);

function parseArgs(args) {
  const result = {};
  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    if (arg.startsWith('--')) {
      const key = arg.slice(2);
      const next = args[i + 1];
      if (next && !next.startsWith('--')) {
        result[key] = next;
        i++;
      } else {
        result[key] = true;
      }
    }
  }
  return result;
}

async function main() {
  const options = parseArgs(args);

  if (args.length === 0 || options.help) {
    console.log(`
StreamHorse Network - Handle & Metrics CLI Manager

Usage:
  node scripts/manage_handle.js [options]

Options:
  --id <number>            Entity ID
  --entity <name>          Entity Name (or partial search)
  --platform <platform>    Platform: instagram | tiktok | youtube | facebook | twitter
  --account-id <number>    Target specific social account ID (for multi-account creators)
  --target-handle <handle> Target specific handle to update (for multi-account creators)
  --handle <handle>        New handle string (e.g. "my_new_handle")
  --followers <number>     New follower count (e.g. 15000)
  --verify                 Immediately run live verification after updating handle
  --verify-all             Run live verification across ALL platforms for this creator
  --list                   List all social accounts and handles for the entity

Examples:
  node scripts/manage_handle.js --entity "Jenn Zeller" --list
  node scripts/manage_handle.js --entity "Jenn Zeller" --platform instagram --handle "new_jenn" --verify
  node scripts/manage_handle.js --id 25 --verify-all
`);
    process.exit(0);
  }

  // Find entity
  let entity = null;
  if (options.id) {
    entity = db.prepare('SELECT * FROM entities WHERE id = ?').get(parseInt(options.id, 10));
  } else if (options.entity) {
    const matches = db.prepare('SELECT * FROM entities WHERE name LIKE ?').all(`%${options.entity.trim()}%`);
    if (matches.length === 0) {
      console.error(`Error: No creator found matching "${options.entity}".`);
      process.exit(1);
    }
    if (matches.length > 1) {
      console.log(`Multiple creators matched "${options.entity}":`);
      matches.forEach(m => console.log(`  [ID ${m.id}] ${m.name} (${m.category_tag})`));
      console.log(`Please specify using --id <number>`);
      process.exit(1);
    }
    entity = matches[0];
  }

  if (!entity) {
    console.error('Error: Please specify --id <number> or --entity <name>');
    process.exit(1);
  }

  console.log(`\nFound Creator: ${entity.name} (ID: ${entity.id}, Category: ${entity.category_tag}, Total Followers: ${entity.total_followers?.toLocaleString()})`);

  // Handle --verify-all
  if (options['verify-all']) {
    console.log(`Verifying all platform accounts for "${entity.name}"...`);
    const res = await verifyEntityAccounts(entity.id);
    console.log('\nVerification Results:');
    res.verificationDetails?.forEach(d => {
      if (d.success) {
        console.log(`  ✔ [${d.platform.toUpperCase()}] @${d.handle} -> ${d.newFollowers?.toLocaleString()} followers ${d.verifiedActive ? '(Verified Active)' : ''}`);
      } else {
        console.log(`  ✖ [${d.platform.toUpperCase()}] @${d.handle} -> Failed: ${d.reason}`);
      }
    });
    console.log(`\nUpdated Total Reach: ${res.entity?.total_followers?.toLocaleString()} followers\n`);
    process.exit(0);
  }

  // Handle --list
  if (options.list) {
    const socials = db.prepare('SELECT * FROM social_accounts WHERE entity_id = ? ORDER BY platform ASC').all(entity.id);
    console.log(`\nConnected Social Accounts for ${entity.name}:`);
    socials.forEach(s => {
      const status = s.is_unreachable ? '⚠️ UNREACHABLE (404)' : (s.follower_source === 'scraped' ? '🟢 LIVE VERIFIED' : '📄 SHEET SOURCED');
      console.log(`  - ${s.platform.toUpperCase()}: @${s.handle || '(no handle)'} | Followers: ${s.current_followers?.toLocaleString()} | Status: ${status}`);
    });
    console.log('');
    process.exit(0);
  }

  // Handle handle or follower updates
  if (!options.platform) {
    console.error('Error: Please specify --platform (instagram, tiktok, youtube, facebook, twitter)');
    process.exit(1);
  }

  const platform = options.platform.toLowerCase().trim();
  const rawHandle = options.handle !== undefined && options.handle !== null ? String(options.handle).trim() : null;
  const cleanHandle = rawHandle ? rawHandle.replace(/^[@#]+/, '').trim() : null;
  const followers = options.followers !== undefined ? parseInt(String(options.followers).replace(/[^\d]/g, ''), 10) : null;

  let account = null;
  if (options['account-id']) {
    account = db.prepare('SELECT * FROM social_accounts WHERE id = ? AND entity_id = ?').get(parseInt(options['account-id'], 10), entity.id);
  } else if (options['target-handle']) {
    const cleanTarget = String(options['target-handle']).replace(/^[@#]+/, '').trim();
    account = db.prepare('SELECT * FROM social_accounts WHERE entity_id = ? AND platform = ? AND LOWER(handle) = LOWER(?)').get(entity.id, platform, cleanTarget);
  } else {
    const matching = db.prepare('SELECT * FROM social_accounts WHERE entity_id = ? AND platform = ?').all(entity.id, platform);
    if (matching.length > 1) {
      console.log(`\nNote: Creator has ${matching.length} accounts on ${platform.toUpperCase()}:`);
      matching.forEach(m => console.log(`  [ID ${m.id}] @${m.handle} (${m.current_followers?.toLocaleString()} followers)`));
      console.log(`Specify which account to update with --account-id <id> or --target-handle <handle>.\n`);
      process.exit(1);
    }
    account = matching[0] || null;
  }

  if (account) {
    const newHandle = cleanHandle !== null ? cleanHandle : account.handle;
    const newUrl = formatProfileUrl(platform, newHandle) || account.profile_url;
    const newFollowers = followers !== null ? followers : account.current_followers;
    const handleChanged = cleanHandle !== null && cleanHandle !== account.handle;

    db.prepare(`
      UPDATE social_accounts
      SET handle = ?,
          profile_url = ?,
          current_followers = ?,
          handle_source = CASE WHEN ? THEN 'manual' ELSE handle_source END,
          follower_source = CASE WHEN ? THEN 'manual' ELSE follower_source END,
          is_unreachable = CASE WHEN ? THEN 0 ELSE is_unreachable END,
          unreachable_reason = CASE WHEN ? THEN NULL ELSE unreachable_reason END,
          last_updated_at = datetime('now')
      WHERE id = ?
    `).run(
      newHandle,
      newUrl,
      newFollowers,
      handleChanged ? 1 : 0,
      followers !== null ? 1 : 0,
      handleChanged ? 1 : 0,
      handleChanged ? 1 : 0,
      account.id
    );

    console.log(`✔ Updated ${platform.toUpperCase()} account for ${entity.name}:`);
    console.log(`   Handle: @${newHandle}`);
    console.log(`   Followers: ${newFollowers.toLocaleString()}`);
    console.log(`   URL: ${newUrl}`);

    account = db.prepare('SELECT * FROM social_accounts WHERE id = ?').get(account.id);
  } else {
    if (!cleanHandle) {
      console.error(`Error: No existing ${platform} account for ${entity.name}. Please provide --handle <handle> to add it.`);
      process.exit(1);
    }
    const newUrl = formatProfileUrl(platform, cleanHandle);
    const newFollowers = followers !== null ? followers : 0;

    const res = db.prepare(`
      INSERT INTO social_accounts (
        entity_id, platform, handle, sheet_handle, profile_url, current_followers, handle_source, follower_source, last_updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, 'manual', 'manual', datetime('now'))
    `).run(entity.id, platform, cleanHandle, null, newUrl, newFollowers);

    console.log(`✔ Created new ${platform.toUpperCase()} account for ${entity.name}:`);
    console.log(`   Handle: @${cleanHandle}`);
    console.log(`   Followers: ${newFollowers.toLocaleString()}`);
    console.log(`   URL: ${newUrl}`);

    account = db.prepare('SELECT * FROM social_accounts WHERE id = ?').get(res.lastInsertRowid);
  }

  recalculateEntityFollowers(entity.id);

  // If --verify requested
  if (options.verify) {
    console.log(`\nRunning live verification for ${platform} @${account.handle}...`);
    const vRes = await verifySocialAccount(account.id, { force: true });
    if (vRes.success) {
      console.log(`✔ Live Verified! Followers updated to: ${vRes.newFollowers?.toLocaleString()}`);
    } else {
      console.log(`✖ Verification note: ${vRes.reason}`);
    }
  }

  const finalEntity = db.prepare('SELECT * FROM entities WHERE id = ?').get(entity.id);
  console.log(`\nEntity Total Reach now: ${finalEntity.total_followers?.toLocaleString()} followers\n`);
}

main().catch(err => {
  console.error('Execution error:', err);
  process.exit(1);
});
