const express = require('express');
const router = express.Router();
const db = require('./db');
const { syncFromSheet } = require('./sync');
const { formatProfileUrl } = require('./parser');
const {
  enrichAllSocialFollowers,
  enrichInstagramFollowers,
  verifySocialAccount,
  verifyInstagramAccount,
  verifyDiscrepantAccounts,
  verifyDiscrepantInstagramAccounts,
  recalculateEntityFollowers
} = require('./scrapers/enrich');

router.get('/entities', (req, res) => {
  try {
    const { search, category, sort = 'total_followers', order = 'desc' } = req.query;
    const conditions = [];
    const params = [];

    if (search) {
      conditions.push('(name LIKE ? OR email LIKE ? OR disciplines LIKE ?)');
      const term = '%' + search.trim() + '%';
      params.push(term, term, term);
    }
    if (category && category !== 'All') {
      conditions.push('category_tag = ?');
      params.push(category.trim());
    }

    const whereClause = conditions.length > 0 ? 'WHERE ' + conditions.join(' AND ') : '';
    const allowedSort = ['total_followers', 'monthly_impressions', 'name'];
    const safeSort = allowedSort.includes(sort) ? sort : 'total_followers';
    const safeOrder = order.toLowerCase() === 'asc' ? 'ASC' : 'DESC';

    const entities = db.prepare('SELECT * FROM entities ' + whereClause + ' ORDER BY ' + safeSort + ' ' + safeOrder).all(...params);
    const accountStmt = db.prepare(
      'SELECT id, entity_id, platform, handle, sheet_handle, profile_url, current_followers, handle_source, follower_source, last_scraped_at, is_api_authorized FROM social_accounts WHERE entity_id = ? ORDER BY id ASC'
    );

    const hydrated = entities.map(e => ({
      ...e,
      disciplines: e.disciplines ? e.disciplines.split(',').map(d => d.trim()) : [],
      social_accounts: accountStmt.all(e.id)
    }));

    const summaryQuery = 'SELECT COUNT(*) as entity_count, COALESCE(SUM(total_followers), 0) as total_followers, COALESCE(SUM(total_followers), 0) as total_reach, COALESCE(SUM(monthly_impressions), 0) as total_impressions, COALESCE(AVG(total_followers), 0) as avg_followers FROM entities ' + whereClause;
    const summary = db.prepare(summaryQuery).get(...params);

    res.json({
      total: entities.length,
      entities: hydrated,
      summary: {
        entity_count: summary.entity_count,
        total_followers: summary.total_followers,
        total_reach: summary.total_reach,
        total_impressions: summary.total_impressions,
        avg_followers: Math.round(summary.avg_followers || 0)
      }
    });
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

    if (handle !== undefined && handle !== null) {
      const clean = String(handle).replace(/^[@#]+/, '').trim();
      if (clean !== account.handle) {
        newHandle = clean;
        newUrl = formatProfileUrl(account.platform, clean) || account.profile_url;
        handleSource = 'manual';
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
          last_updated_at = datetime('now')
      WHERE id = ?
    `).run(newHandle, newUrl, handleSource, newFollowers, followerSource, accountId);

    recalculateEntityFollowers(account.entity_id);

    // If verifyNow requested and follower count wasn't explicitly manually overridden in this request
    if (verifyNow && (!current_followers || followerSource !== 'manual')) {
      await verifySocialAccount(accountId, { force: true }).catch(() => {});
    }

    const updatedAcc = db.prepare('SELECT * FROM social_accounts WHERE id = ?').get(accountId);
    const updatedEntity = db.prepare('SELECT * FROM entities WHERE id = ?').get(account.entity_id);

    res.json({
      status: 'success',
      account: updatedAcc,
      entity: updatedEntity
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
    const { platform, handle, current_followers } = req.body || {};
    if (!platform || !handle) {
      return res.status(400).json({ error: 'Platform and handle are required' });
    }

    const clean = String(handle).replace(/^[@#]+/, '').trim();
    const url = formatProfileUrl(platform, clean);
    const followers = parseInt(String(current_followers || 0).replace(/[^\d]/g, ''), 10) || 0;

    const insertStmt = db.prepare(`
      INSERT INTO social_accounts (
        entity_id, platform, handle, sheet_handle, profile_url, current_followers, handle_source, follower_source, last_updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, 'manual', 'manual', datetime('now'))
    `);
    const result = insertStmt.run(entityId, platform.toLowerCase(), clean, null, url, followers);
    recalculateEntityFollowers(entityId);

    const newAcc = db.prepare('SELECT * FROM social_accounts WHERE id = ?').get(result.lastInsertRowid);
    const updatedEntity = db.prepare('SELECT * FROM entities WHERE id = ?').get(entityId);

    res.json({ status: 'success', account: newAcc, entity: updatedEntity });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.post('/socials/:id/verify', async (req, res) => {
  try {
    const accountId = parseInt(req.params.id, 10);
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
  enrichAllSocialFollowers(['youtube', 'tiktok', 'instagram']).catch((err) => {
    console.error('[sync] Social enrichment failed:', err.message);
  });
  res.json({ status: 'success', enrichment: 'started' });
});

router.post('/entities/:id/verify-instagram', async (req, res) => {
  try {
    const entityId = parseInt(req.params.id, 10);
    const result = await verifyInstagramAccount(entityId);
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

module.exports = router;

