const express = require('express');
const router = express.Router();
const db = require('./db');
const { syncFromSheet } = require('./sync');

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
    const accountStmt = db.prepare('SELECT platform, handle, profile_url, current_followers FROM social_accounts WHERE entity_id = ?');

    const hydrated = entities.map(e => ({
      ...e,
      disciplines: e.disciplines ? e.disciplines.split(',').map(d => d.trim()) : [],
      social_accounts: accountStmt.all(e.id)
    }));

    const summaryQuery = 'SELECT COUNT(*) as entity_count, COALESCE(SUM(total_followers), 0) as total_reach, COALESCE(SUM(monthly_impressions), 0) as total_impressions, COALESCE(AVG(total_followers), 0) as avg_followers FROM entities ' + whereClause;
    const summary = db.prepare(summaryQuery).get(...params);

    res.json({
      total: entities.length,
      entities: hydrated,
      summary: {
        entity_count: summary.entity_count,
        total_reach: summary.total_reach,
        total_impressions: summary.total_impressions,
        avg_followers: Math.round(summary.avg_followers || 0)
      }
    });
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

module.exports = router;
