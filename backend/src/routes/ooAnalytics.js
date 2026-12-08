const path = require('path');
const fs = require('fs');
const express = require('express');
const db = require('../db');
const {
  buildOAuthAuthorizationUrl,
  completeOAuthCallback,
  disconnectPlatform,
  syncPlatformSnapshot,
  syncAllConnectedChannels,
  getConnectionsOverview,
  getOOAnalyticsOverview,
  buildSponsorCsvReport,
  getCallbackUrl
} = require('../services/ooAnalyticsSync');

const router = express.Router();

function escapeHtml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/**
 * GET /api/oo/connections
 * Lists all 7 O&O channels, config readiness, token expiry status, and account names.
 */
router.get('/connections', (req, res) => {
  try {
    const connections = getConnectionsOverview().map((c) => ({
      ...c,
      callback_url: getCallbackUrl(c.platform, req)
    }));
    res.json({ success: true, connections });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * GET /api/oo/auth/:platform
 * Returns official first-party OAuth authorization URL (or setup instructions if unconfigured).
 */
router.get('/auth/:platform', (req, res) => {
  try {
    const platform = String(req.params.platform || '').toLowerCase();
    const result = buildOAuthAuthorizationUrl(platform, req);
    if (!result.ok) {
      return res.status(result.statusCode || 400).json({
        success: false,
        configured: false,
        missingKeys: result.missingKeys || [],
        error: result.error
      });
    }

    if (req.query.mode === 'redirect') {
      return res.redirect(result.authUrl);
    }

    return res.json({
      success: true,
      configured: true,
      platform: result.platform,
      authUrl: result.authUrl,
      redirectUri: result.redirectUri
    });
  } catch (err) {
    return res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * GET /api/oo/callback/:platform
 * Handles OAuth provider redirect, stores verified tokens, performs initial sync, and notifies popup opener.
 */
router.get('/callback/:platform', async (req, res) => {
  const platform = String(req.params.platform || '').toLowerCase();
  const { code, state, error, error_description: errorDesc } = req.query;

  if (error) {
    return res.status(400).send(`
      <!doctype html>
      <html><body style="background:#0b1120;color:#e2e8f0;font-family:sans-serif;padding:32px;">
        <h2 style="color:#f87171;">Authorization Declined</h2>
        <p>${escapeHtml(errorDesc || error)}</p>
        <script>
          if (window.opener) window.opener.postMessage({ type: 'oo_oauth_error', platform: ${JSON.stringify(platform)}, error: ${JSON.stringify(errorDesc || error)} }, '*');
        </script>
      </body></html>
    `);
  }

  try {
    const conn = await completeOAuthCallback({ platform, code, state }, req);
    let syncSummary = null;
    try {
      syncSummary = await syncPlatformSnapshot(platform);
    } catch {}

    const reqHost = req.get('host') || '';
    const isLocalBackend = /^localhost(?::\d+)?$/i.test(reqHost) || /^127\.0\.0\.1(?::\d+)?$/i.test(reqHost);
    const hasDist = fs.existsSync(path.resolve(__dirname, '../../../frontend/dist'));
    const frontendRedirect = process.env.FRONTEND_URL
      ? `${process.env.FRONTEND_URL.replace(/\/+$/, '')}/?tab=audience&connected=${encodeURIComponent(platform)}`
      : isLocalBackend && !hasDist
      ? `http://localhost:5173/?tab=audience&connected=${encodeURIComponent(platform)}`
      : `/?tab=audience&connected=${encodeURIComponent(platform)}`;

    return res.send(`
      <!doctype html>
      <html><body style="background:#0b1120;color:#e2e8f0;font-family:sans-serif;padding:32px;">
        <h2 style="color:#34d399;">${escapeHtml(platform.toUpperCase())} Connected</h2>
        <p>Verified admin connection active for <strong>${escapeHtml(conn.accountName)}</strong>.</p>
        <p style="font-size:13px;color:#94a3b8;">Returning to StreamHorse Engine Audience &amp; KPIs...</p>
        <script>
          if (window.opener) {
            window.opener.postMessage({
              type: 'oo_oauth_connected',
              platform: ${JSON.stringify(platform)},
              accountName: ${JSON.stringify(conn.accountName)},
              syncStatus: ${JSON.stringify(syncSummary?.status || 'connected')}
            }, '*');
            setTimeout(function () { window.close(); }, 600);
          } else {
            setTimeout(function () { window.location.href = ${JSON.stringify(frontendRedirect)}; }, 800);
          }
        </script>
      </body></html>
    `);
  } catch (err) {
    return res.status(500).send(`
      <!doctype html>
      <html><body style="background:#0b1120;color:#e2e8f0;font-family:sans-serif;padding:32px;">
        <h2 style="color:#f87171;">OAuth Connection Failed</h2>
        <p>${escapeHtml(err.message)}</p>
        <script>
          if (window.opener) window.opener.postMessage({ type: 'oo_oauth_error', platform: ${JSON.stringify(platform)}, error: ${JSON.stringify(err.message)} }, '*');
        </script>
      </body></html>
    `);
  }
});

/**
 * POST /api/oo/disconnect/:platform & DELETE /api/oo/connections/:platform
 * Disconnects stored OAuth credentials cleanly without deleting historical analytics snapshots.
 */
function handleDisconnect(req, res) {
  try {
    const platform = String(req.params.platform || '').toLowerCase();
    disconnectPlatform(platform);
    const connections = getConnectionsOverview().map((c) => ({
      ...c,
      callback_url: getCallbackUrl(c.platform, req)
    }));
    res.json({ success: true, platform, connections });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
}

router.post('/disconnect/:platform', handleDisconnect);
router.delete('/connections/:platform', handleDisconnect);

/**
 * POST /api/oo/sync
 * Queries official Insights APIs for all connected channels (or a specified single platform).
 */
router.post('/sync', async (req, res) => {
  try {
    const targetPlatform = req.body?.platform ? String(req.body.platform).toLowerCase() : null;
    const syncResult = await syncAllConnectedChannels(targetPlatform);
    const overview = getOOAnalyticsOverview();
    res.json({ success: true, syncResult, overview });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * GET /api/oo/overview
 * Unified first-party KPIs, 35-44 audience breakdown, age/gender/geo distributions, and LinkedIn B2B metrics.
 */
router.get('/overview', (req, res) => {
  try {
    const overview = getOOAnalyticsOverview();
    overview.connections = overview.connections.map((c) => ({
      ...c,
      callback_url: getCallbackUrl(c.platform, req)
    }));
    res.json({ success: true, ...overview });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * GET /api/oo/export.csv (and alias /api/oo/export-csv)
 * Exports a clean Sponsor Media Kit CSV from latest first-party O&O snapshots.
 */
function handleExportCsv(req, res) {
  try {
    const csv = buildSponsorCsvReport();
    const dateStamp = new Date().toISOString().slice(0, 10);
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="streamhorse_oo_sponsor_report_${dateStamp}.csv"`);
    res.send(csv);
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
}

router.get('/export.csv', handleExportCsv);
router.get('/export-csv', handleExportCsv);

module.exports = router;
