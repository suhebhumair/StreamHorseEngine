const crypto = require('crypto');
const db = require('../db');

const REQUEST_TIMEOUT_MS = 12000;
const DAY_MS = 24 * 60 * 60 * 1000;
const TOKEN_CIPHER_PREFIX = 'enc:v1:';

function getEncryptionKey() {
  const secret =
    (process.env.OAUTH_ENCRYPTION_SECRET && process.env.OAUTH_ENCRYPTION_SECRET.trim()) ||
    'streamhorse-local-oauth-fallback-key-v1';
  return crypto.createHash('sha256').update(secret).digest();
}

function encryptToken(plaintext) {
  if (!plaintext) return null;
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', getEncryptionKey(), iv);
  const encrypted = Buffer.concat([cipher.update(String(plaintext), 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${TOKEN_CIPHER_PREFIX}${iv.toString('hex')}:${tag.toString('hex')}:${encrypted.toString('hex')}`;
}

function decryptToken(stored) {
  if (!stored || typeof stored !== 'string') return null;
  if (!stored.startsWith(TOKEN_CIPHER_PREFIX)) return stored;
  try {
    const rest = stored.slice(TOKEN_CIPHER_PREFIX.length);
    const [ivHex, tagHex, dataHex] = rest.split(':');
    if (!ivHex || !tagHex || !dataHex) return null;
    const decipher = crypto.createDecipheriv(
      'aes-256-gcm',
      getEncryptionKey(),
      Buffer.from(ivHex, 'hex')
    );
    decipher.setAuthTag(Buffer.from(tagHex, 'hex'));
    const decrypted = Buffer.concat([
      decipher.update(Buffer.from(dataHex, 'hex')),
      decipher.final()
    ]);
    return decrypted.toString('utf8');
  } catch {
    return null;
  }
}

/**
 * Canonical definitions for the 7 StreamHorse Owned & Operated (O&O) channels.
 * First-party OAuth only — never public scraping.
 */
const OO_PLATFORMS = [
  {
    id: 'facebook',
    label: 'Facebook Page',
    provider: 'Meta Graph Insights',
    envKeys: ['META_APP_ID', 'META_APP_SECRET'],
    scopes: ['pages_show_list', 'pages_read_engagement', 'read_insights']
  },
  {
    id: 'instagram',
    label: 'Instagram Business',
    provider: 'Meta Graph Insights',
    envKeys: ['META_APP_ID', 'META_APP_SECRET'],
    scopes: ['instagram_basic', 'instagram_manage_insights', 'pages_show_list', 'pages_read_engagement']
  },
  {
    id: 'threads',
    label: 'Threads',
    provider: 'Meta Threads Insights',
    envKeys: ['META_APP_ID', 'META_APP_SECRET'],
    scopes: ['threads_basic', 'threads_manage_insights']
  },
  {
    id: 'youtube',
    label: 'YouTube Channel',
    provider: 'YouTube Analytics API',
    envKeys: ['GOOGLE_CLIENT_ID', 'GOOGLE_CLIENT_SECRET'],
    scopes: [
      'https://www.googleapis.com/auth/yt-analytics.readonly',
      'https://www.googleapis.com/auth/youtube.readonly'
    ]
  },
  {
    id: 'tiktok',
    label: 'TikTok Business',
    provider: 'TikTok Business API',
    envKeys: ['TIKTOK_CLIENT_KEY', 'TIKTOK_CLIENT_SECRET'],
    scopes: ['user.info.basic', 'user.info.stats', 'video.list']
  },
  {
    id: 'linkedin',
    label: 'LinkedIn Page',
    provider: 'LinkedIn Organization API',
    envKeys: ['LINKEDIN_CLIENT_ID', 'LINKEDIN_CLIENT_SECRET'],
    scopes: ['r_organization_social', 'rw_organization_admin', 'r_organization_followers']
  },
  {
    id: 'x',
    label: 'X (Twitter)',
    provider: 'X API v2',
    envKeys: ['X_CLIENT_ID', 'X_CLIENT_SECRET'],
    scopes: ['tweet.read', 'users.read', 'offline.access']
  }
];

const PLATFORM_MAP = new Map(OO_PLATFORMS.map((p) => [p.id, p]));

// Short-lived in-memory CSRF state + PKCE verifier store (15-minute TTL)
const pendingAuthStates = new Map();

function getRedirectBase(req) {
  const configuredBase = process.env.OAUTH_REDIRECT_BASE_URL || process.env.OO_OAUTH_REDIRECT_BASE;
  if (configuredBase && String(configuredBase).trim()) {
    return String(configuredBase).trim().replace(/\/+$/, '');
  }
  if (req && typeof req.get === 'function') {
    const proto = req.headers['x-forwarded-proto'] || req.protocol || 'http';
    const host = req.get('host');
    if (host) return `${proto}://${host}`;
  }
  return `http://localhost:${process.env.PORT || 5000}`;
}

function getCallbackUrl(platform, req) {
  return `${getRedirectBase(req)}/api/oo/callback/${platform}`;
}

function getPlatformConfigStatus(platform) {
  const meta = PLATFORM_MAP.get(platform);
  if (!meta) return { configured: false, missingKeys: [] };
  const missingKeys = meta.envKeys.filter((k) => !process.env[k] || !String(process.env[k]).trim());
  return {
    configured: missingKeys.length === 0,
    missingKeys
  };
}

/**
 * Timeout-safe JSON fetch helper so upstream API stalls never hang the server.
 */
async function fetchJsonWithTimeout(url, options = {}) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  try {
    const res = await fetch(url, { ...options, signal: controller.signal });
    const text = await res.text();
    let json = null;
    try {
      json = text ? JSON.parse(text) : {};
    } catch {
      json = { rawText: text };
    }
    if (!res.ok) {
      const err = new Error(
        json?.error?.message ||
          json?.error_description ||
          json?.message ||
          `HTTP ${res.status} from ${url.split('?')[0]}`
      );
      err.status = res.status;
      err.payload = json;
      throw err;
    }
    return json;
  } finally {
    clearTimeout(timer);
  }
}

function cleanExpiredStates() {
  const now = Date.now();
  for (const [k, v] of pendingAuthStates.entries()) {
    if (now - v.createdAt > 15 * 60 * 1000) {
      pendingAuthStates.delete(k);
    }
  }
}

function toIsoDateDaysAgo(daysAgo) {
  return new Date(Date.now() - daysAgo * DAY_MS).toISOString().slice(0, 10);
}

/**
 * Builds an official first-party OAuth authorization URL for a verified channel admin.
 */
function buildOAuthAuthorizationUrl(platform, req) {
  const meta = PLATFORM_MAP.get(platform);
  if (!meta) {
    return { ok: false, statusCode: 404, error: `Unsupported O&O platform: ${platform}` };
  }

  const { configured, missingKeys } = getPlatformConfigStatus(platform);
  if (!configured) {
    return {
      ok: false,
      statusCode: 400,
      configured: false,
      missingKeys,
      error: `${meta.label} app credentials are not configured yet. Add ${missingKeys.join(', ')} in backend/.env to enable first-party OAuth.`
    };
  }

  cleanExpiredStates();
  const state = crypto.randomBytes(24).toString('hex');
  const redirectUri = getCallbackUrl(platform, req);
  let codeVerifier = null;
  let authUrl = '';

  if (platform === 'facebook' || platform === 'instagram') {
    const params = new URLSearchParams({
      client_id: process.env.META_APP_ID,
      redirect_uri: redirectUri,
      scope: meta.scopes.join(','),
      response_type: 'code',
      state
    });
    authUrl = `https://www.facebook.com/v21.0/dialog/oauth?${params.toString()}`;
  } else if (platform === 'threads') {
    const params = new URLSearchParams({
      client_id: process.env.META_APP_ID,
      redirect_uri: redirectUri,
      scope: meta.scopes.join(','),
      response_type: 'code',
      state
    });
    authUrl = `https://threads.net/oauth/authorize?${params.toString()}`;
  } else if (platform === 'youtube') {
    const params = new URLSearchParams({
      client_id: process.env.GOOGLE_CLIENT_ID,
      redirect_uri: redirectUri,
      response_type: 'code',
      scope: meta.scopes.join(' '),
      access_type: 'offline',
      prompt: 'consent',
      include_granted_scopes: 'true',
      state
    });
    authUrl = `https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`;
  } else if (platform === 'tiktok') {
    codeVerifier = crypto.randomBytes(32).toString('base64url');
    const codeChallenge = crypto.createHash('sha256').update(codeVerifier).digest('base64url');
    const params = new URLSearchParams({
      client_key: process.env.TIKTOK_CLIENT_KEY,
      redirect_uri: redirectUri,
      response_type: 'code',
      scope: meta.scopes.join(','),
      state,
      code_challenge: codeChallenge,
      code_challenge_method: 'S256'
    });
    authUrl = `https://www.tiktok.com/v2/auth/authorize/?${params.toString()}`;
  } else if (platform === 'linkedin') {
    const params = new URLSearchParams({
      response_type: 'code',
      client_id: process.env.LINKEDIN_CLIENT_ID,
      redirect_uri: redirectUri,
      scope: meta.scopes.join(' '),
      state
    });
    authUrl = `https://www.linkedin.com/oauth/v2/authorization?${params.toString()}`;
  } else if (platform === 'x') {
    codeVerifier = crypto.randomBytes(32).toString('base64url');
    const codeChallenge = crypto.createHash('sha256').update(codeVerifier).digest('base64url');
    const params = new URLSearchParams({
      response_type: 'code',
      client_id: process.env.X_CLIENT_ID,
      redirect_uri: redirectUri,
      scope: meta.scopes.join(' '),
      state,
      code_challenge: codeChallenge,
      code_challenge_method: 'S256'
    });
    authUrl = `https://twitter.com/i/oauth2/authorize?${params.toString()}`;
  }

  pendingAuthStates.set(state, {
    platform,
    redirectUri,
    codeVerifier,
    createdAt: Date.now()
  });

  return { ok: true, platform, authUrl, redirectUri, state };
}

/**
 * Exchanges the OAuth authorization code for tokens and identifies the verified Page/Channel ID.
 */
async function completeOAuthCallback({ platform, code, state }, req) {
  const meta = PLATFORM_MAP.get(platform);
  if (!meta) throw new Error(`Unsupported O&O platform: ${platform}`);
  if (!code) throw new Error('Missing authorization code from OAuth provider.');

  const stateEntry = state ? pendingAuthStates.get(state) : null;
  if (state) pendingAuthStates.delete(state);
  const redirectUri = stateEntry?.redirectUri || getCallbackUrl(platform, req);

  let accessToken = null;
  let refreshToken = null;
  let expiresInSec = null;
  let externalAccountId = null;
  let accountName = meta.label;

  if (platform === 'facebook' || platform === 'instagram') {
    const tokenParams = new URLSearchParams({
      client_id: process.env.META_APP_ID,
      client_secret: process.env.META_APP_SECRET,
      redirect_uri: redirectUri,
      code
    });
    const tokenRes = await fetchJsonWithTimeout(
      `https://graph.facebook.com/v21.0/oauth/access_token?${tokenParams.toString()}`
    );
    accessToken = tokenRes.access_token;
    expiresInSec = tokenRes.expires_in || 5184000;

    // Attempt long-lived exchange when short-lived token is returned
    try {
      const longParams = new URLSearchParams({
        grant_type: 'fb_exchange_token',
        client_id: process.env.META_APP_ID,
        client_secret: process.env.META_APP_SECRET,
        fb_exchange_token: accessToken
      });
      const longRes = await fetchJsonWithTimeout(
        `https://graph.facebook.com/v21.0/oauth/access_token?${longParams.toString()}`
      );
      if (longRes.access_token) {
        accessToken = longRes.access_token;
        expiresInSec = longRes.expires_in || expiresInSec;
      }
    } catch {}

    // Discover owned Page and/or connected Instagram Business account
    const pages = await fetchJsonWithTimeout(
      `https://graph.facebook.com/v21.0/me/accounts?fields=id,name,access_token,instagram_business_account{id,username,name}&access_token=${encodeURIComponent(accessToken)}`
    );
    const firstPage = (pages?.data || [])[0];
    if (firstPage) {
      if (platform === 'instagram' && firstPage.instagram_business_account?.id) {
        externalAccountId = firstPage.instagram_business_account.id;
        accountName =
          firstPage.instagram_business_account.username
            ? `@${firstPage.instagram_business_account.username}`
            : firstPage.instagram_business_account.name || firstPage.name;
        if (firstPage.access_token) accessToken = firstPage.access_token;
      } else {
        externalAccountId = firstPage.id;
        accountName = firstPage.name || meta.label;
        if (firstPage.access_token) accessToken = firstPage.access_token;
      }
    }
  } else if (platform === 'threads') {
    const body = new URLSearchParams({
      client_id: process.env.META_APP_ID,
      client_secret: process.env.META_APP_SECRET,
      grant_type: 'authorization_code',
      redirect_uri: redirectUri,
      code
    });
    const tokenRes = await fetchJsonWithTimeout('https://graph.threads.net/oauth/access_token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: body.toString()
    });
    accessToken = tokenRes.access_token;
    externalAccountId = tokenRes.user_id ? String(tokenRes.user_id) : null;
    expiresInSec = tokenRes.expires_in || 5184000;

    try {
      const me = await fetchJsonWithTimeout(
        `https://graph.threads.net/v1.0/me?fields=id,username,name&access_token=${encodeURIComponent(accessToken)}`
      );
      externalAccountId = me.id || externalAccountId;
      accountName = me.username ? `@${me.username}` : me.name || meta.label;
    } catch {}
  } else if (platform === 'youtube') {
    const body = new URLSearchParams({
      code,
      client_id: process.env.GOOGLE_CLIENT_ID,
      client_secret: process.env.GOOGLE_CLIENT_SECRET,
      redirect_uri: redirectUri,
      grant_type: 'authorization_code'
    });
    const tokenRes = await fetchJsonWithTimeout('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: body.toString()
    });
    accessToken = tokenRes.access_token;
    refreshToken = tokenRes.refresh_token || null;
    expiresInSec = tokenRes.expires_in || 3600;

    const chanRes = await fetchJsonWithTimeout(
      'https://www.googleapis.com/youtube/v3/channels?part=snippet&mine=true',
      { headers: { Authorization: `Bearer ${accessToken}` } }
    );
    const ch = (chanRes?.items || [])[0];
    if (ch) {
      externalAccountId = ch.id;
      accountName = ch.snippet?.customUrl || ch.snippet?.title || meta.label;
    }
  } else if (platform === 'tiktok') {
    const bodyParams = {
      client_key: process.env.TIKTOK_CLIENT_KEY,
      client_secret: process.env.TIKTOK_CLIENT_SECRET,
      code,
      grant_type: 'authorization_code',
      redirect_uri: redirectUri
    };
    if (stateEntry?.codeVerifier) {
      bodyParams.code_verifier = stateEntry.codeVerifier;
    }
    const body = new URLSearchParams(bodyParams);
    const tokenRes = await fetchJsonWithTimeout('https://open.tiktokapis.com/v2/oauth/token/', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: body.toString()
    });
    accessToken = tokenRes.access_token;
    refreshToken = tokenRes.refresh_token || null;
    expiresInSec = tokenRes.expires_in || 86400;
    externalAccountId = tokenRes.open_id || null;
  } else if (platform === 'linkedin') {
    const body = new URLSearchParams({
      grant_type: 'authorization_code',
      code,
      redirect_uri: redirectUri,
      client_id: process.env.LINKEDIN_CLIENT_ID,
      client_secret: process.env.LINKEDIN_CLIENT_SECRET
    });
    const tokenRes = await fetchJsonWithTimeout('https://www.linkedin.com/oauth/v2/accessToken', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: body.toString()
    });
    accessToken = tokenRes.access_token;
    refreshToken = tokenRes.refresh_token || null;
    expiresInSec = tokenRes.expires_in || 5184000;

    const acls = await fetchJsonWithTimeout(
      'https://api.linkedin.com/v2/organizationAcls?q=roleAssignee&role=ADMINISTRATOR&state=APPROVED',
      { headers: { Authorization: `Bearer ${accessToken}` } }
    );
    const orgUrn = acls?.elements?.[0]?.organization || null;
    if (orgUrn) {
      externalAccountId = orgUrn;
      const orgNumeric = orgUrn.split(':').pop();
      try {
        const orgInfo = await fetchJsonWithTimeout(`https://api.linkedin.com/v2/organizations/${orgNumeric}`, {
          headers: { Authorization: `Bearer ${accessToken}` }
        });
        accountName = orgInfo?.localizedName || meta.label;
      } catch {
        accountName = `Organization ${orgNumeric}`;
      }
    }
  } else if (platform === 'x') {
    const basicAuth = Buffer.from(
      `${process.env.X_CLIENT_ID}:${process.env.X_CLIENT_SECRET}`
    ).toString('base64');
    const body = new URLSearchParams({
      code,
      grant_type: 'authorization_code',
      redirect_uri: redirectUri,
      code_verifier: stateEntry?.codeVerifier || 'streamhorse_pkce'
    });
    const tokenRes = await fetchJsonWithTimeout('https://api.twitter.com/2/oauth2/token', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
        Authorization: `Basic ${basicAuth}`
      },
      body: body.toString()
    });
    accessToken = tokenRes.access_token;
    refreshToken = tokenRes.refresh_token || null;
    expiresInSec = tokenRes.expires_in || 7200;

    const meRes = await fetchJsonWithTimeout('https://api.twitter.com/2/users/me?user.fields=username,name', {
      headers: { Authorization: `Bearer ${accessToken}` }
    });
    if (meRes?.data) {
      externalAccountId = meRes.data.id;
      accountName = meRes.data.username ? `@${meRes.data.username}` : meRes.data.name || meta.label;
    }
  }

  const expiresAt = expiresInSec ? new Date(Date.now() + expiresInSec * 1000).toISOString() : null;
  const encAccessToken = encryptToken(accessToken);
  const encRefreshToken = encryptToken(refreshToken);
  const scopesText = meta.scopes.join(' ');
  const nowIso = new Date().toISOString();

  db.prepare(`
    INSERT INTO oauth_connections (
      platform, account_name, external_account_id, access_token, refresh_token, scopes, expires_at, status, last_error, last_synced_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, 'connected', NULL, NULL, ?)
    ON CONFLICT(platform) DO UPDATE SET
      account_name = COALESCE(excluded.account_name, oauth_connections.account_name),
      external_account_id = COALESCE(excluded.external_account_id, oauth_connections.external_account_id),
      access_token = excluded.access_token,
      refresh_token = COALESCE(excluded.refresh_token, oauth_connections.refresh_token),
      scopes = excluded.scopes,
      expires_at = excluded.expires_at,
      status = 'connected',
      last_error = NULL,
      updated_at = excluded.updated_at
  `).run(platform, accountName, externalAccountId, encAccessToken, encRefreshToken, scopesText, expiresAt, nowIso);

  return { platform, accountName, externalAccountId, expiresAt, status: 'connected' };
}

/**
 * Normalizes any platform age label into StreamHorse's standard brackets and counts 35-44.
 */
function normalizeAgeBracketLabel(rawLabel) {
  const s = String(rawLabel || '').toLowerCase();
  if (s.includes('13') && s.includes('17')) return '13-17';
  if (s.includes('18') && s.includes('24')) return '18-24';
  if (s.includes('25') && s.includes('34')) return '25-34';
  if (s.includes('35') && s.includes('44')) return '35-44';
  if (s.includes('45') && s.includes('54')) return '45-54';
  if (s.includes('55') && s.includes('64')) return '55-64';
  if (s.includes('65')) return '65+';
  return 'Other';
}

function normalizeGenderLabel(rawLabel) {
  const s = String(rawLabel || '').toLowerCase();
  if (s === 'f' || s === 'female' || s.includes('women')) return 'Female';
  if (s === 'm' || s === 'male' || s.includes('men')) return 'Male';
  return 'Other / Unspecified';
}

function extractMetaDemographicBreakdowns(resultsArray = []) {
  const counts = {};
  for (const r of resultsArray) {
    const key = (r.dimension_values || []).join(', ') || 'Unknown';
    counts[key] = (counts[key] || 0) + (Number(r.value) || 0);
  }
  return counts;
}

/**
 * Refreshes OAuth access tokens cleanly when expired and refresh_token is available.
 */
async function ensureFreshToken(conn) {
  if (!conn || !conn.access_token) return conn;
  const expiresMs = conn.expires_at ? Date.parse(conn.expires_at) : NaN;
  const isNearExpiry = !Number.isNaN(expiresMs) && expiresMs - Date.now() < 5 * 60 * 1000;
  if (!isNearExpiry || !conn.refresh_token) return conn;

  if (conn.platform === 'youtube' && process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET) {
    const body = new URLSearchParams({
      client_id: process.env.GOOGLE_CLIENT_ID,
      client_secret: process.env.GOOGLE_CLIENT_SECRET,
      refresh_token: conn.refresh_token,
      grant_type: 'refresh_token'
    });
    const refreshed = await fetchJsonWithTimeout('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: body.toString()
    });
    if (refreshed.access_token) {
      const nextExpires = refreshed.expires_in
        ? new Date(Date.now() + refreshed.expires_in * 1000).toISOString()
        : conn.expires_at;
      db.prepare('UPDATE oauth_connections SET access_token = ?, expires_at = ?, updated_at = ? WHERE platform = ?').run(
        encryptToken(refreshed.access_token),
        nextExpires,
        new Date().toISOString(),
        conn.platform
      );
      return { ...conn, access_token: refreshed.access_token, expires_at: nextExpires };
    }
  } else if (conn.platform === 'tiktok' && process.env.TIKTOK_CLIENT_KEY && process.env.TIKTOK_CLIENT_SECRET) {
    const body = new URLSearchParams({
      client_key: process.env.TIKTOK_CLIENT_KEY,
      client_secret: process.env.TIKTOK_CLIENT_SECRET,
      grant_type: 'refresh_token',
      refresh_token: conn.refresh_token
    });
    const refreshed = await fetchJsonWithTimeout('https://open.tiktokapis.com/v2/oauth/token/', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: body.toString()
    });
    if (refreshed.access_token) {
      const nextExpires = refreshed.expires_in
        ? new Date(Date.now() + refreshed.expires_in * 1000).toISOString()
        : conn.expires_at;
      const nextRefresh = refreshed.refresh_token || conn.refresh_token;
      db.prepare('UPDATE oauth_connections SET access_token = ?, refresh_token = ?, expires_at = ?, updated_at = ? WHERE platform = ?').run(
        encryptToken(refreshed.access_token),
        encryptToken(nextRefresh),
        nextExpires,
        new Date().toISOString(),
        conn.platform
      );
      return { ...conn, access_token: refreshed.access_token, refresh_token: nextRefresh, expires_at: nextExpires };
    }
  } else if (conn.platform === 'x' && process.env.X_CLIENT_ID && process.env.X_CLIENT_SECRET) {
    const basicAuth = Buffer.from(`${process.env.X_CLIENT_ID}:${process.env.X_CLIENT_SECRET}`).toString('base64');
    const body = new URLSearchParams({
      grant_type: 'refresh_token',
      refresh_token: conn.refresh_token
    });
    const refreshed = await fetchJsonWithTimeout('https://api.twitter.com/2/oauth2/token', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
        Authorization: `Basic ${basicAuth}`
      },
      body: body.toString()
    });
    if (refreshed.access_token) {
      const nextExpires = refreshed.expires_in
        ? new Date(Date.now() + refreshed.expires_in * 1000).toISOString()
        : conn.expires_at;
      const nextRefresh = refreshed.refresh_token || conn.refresh_token;
      db.prepare('UPDATE oauth_connections SET access_token = ?, refresh_token = ?, expires_at = ?, updated_at = ? WHERE platform = ?').run(
        encryptToken(refreshed.access_token),
        encryptToken(nextRefresh),
        nextExpires,
        new Date().toISOString(),
        conn.platform
      );
      return { ...conn, access_token: refreshed.access_token, refresh_token: nextRefresh, expires_at: nextExpires };
    }
  }

  return conn;
}

/**
 * Meta Adapter (Instagram Business, Facebook Page, Threads)
 * Official /{id}/insights endpoint (follower_demographics + reach, views, interactions).
 */
async function syncMetaChannel(conn) {
  const id = conn.external_account_id;
  const token = encodeURIComponent(conn.access_token);
  if (!id) throw new Error(`Missing owned ${conn.platform} ID. Reconnect OAuth as a Page Admin.`);

  let followers = 0;
  let impressions = 0;
  let reach = 0;
  let engagements = 0;
  let profileViews = 0;
  const ageMap = {};
  const genderMap = {};
  const locationMap = {};
  const engagedDemo = { age: {}, gender: {} };

  if (conn.platform === 'threads') {
    const since = Math.floor((Date.now() - 30 * DAY_MS) / 1000);
    const until = Math.floor(Date.now() / 1000);
    const profile = await fetchJsonWithTimeout(
      `https://graph.threads.net/v1.0/${id}?fields=id,username,followers_count&access_token=${token}`
    );
    followers = Number(profile?.followers_count) || 0;

    const insights = await fetchJsonWithTimeout(
      `https://graph.threads.net/v1.0/${id}/threads_insights?metric=views,likes,replies,reposts,quotes&since=${since}&until=${until}&access_token=${token}`
    );
    for (const metric of insights?.data || []) {
      const val = Number(metric?.total_value?.value) || (metric?.values || []).reduce((a, b) => a + (Number(b.value) || 0), 0);
      if (metric.name === 'views') impressions = val;
      if (['likes', 'replies', 'reposts', 'quotes'].includes(metric.name)) engagements += val;
    }
    reach = impressions;

    for (const breakdown of ['age', 'gender', 'city', 'country']) {
      try {
        const demo = await fetchJsonWithTimeout(
          `https://graph.threads.net/v1.0/${id}/threads_insights?metric=follower_demographics&breakdown=${breakdown}&access_token=${token}`
        );
        const results = demo?.data?.[0]?.total_value?.breakdowns?.[0]?.results || [];
        const parsed = extractMetaDemographicBreakdowns(results);
        for (const [k, v] of Object.entries(parsed)) {
          if (breakdown === 'age') {
            const bracket = normalizeAgeBracketLabel(k);
            ageMap[bracket] = (ageMap[bracket] || 0) + v;
          } else if (breakdown === 'gender') {
            const g = normalizeGenderLabel(k);
            genderMap[g] = (genderMap[g] || 0) + v;
          } else {
            locationMap[k] = (locationMap[k] || 0) + v;
          }
        }
      } catch {}
    }
  } else {
    // Instagram or Facebook Page via Graph v21.0
    const profileFields = conn.platform === 'instagram' ? 'followers_count,username' : 'followers_count,fan_count,name';
    const profile = await fetchJsonWithTimeout(
      `https://graph.facebook.com/v21.0/${id}?fields=${profileFields}&access_token=${token}`
    );
    followers = Number(profile?.followers_count || profile?.fan_count) || 0;

    const since = toIsoDateDaysAgo(30);
    const until = toIsoDateDaysAgo(0);

    // Query reach / views / total_interactions / profile_views
    const metricsList =
      conn.platform === 'instagram'
        ? 'reach,views,total_interactions,profile_views'
        : 'page_impressions_unique,page_views_total,page_post_engagements';
    try {
      const perf = await fetchJsonWithTimeout(
        `https://graph.facebook.com/v21.0/${id}/insights?metric=${metricsList}&period=day&metric_type=total_value&since=${since}&until=${until}&access_token=${token}`
      );
      for (const item of perf?.data || []) {
        const val =
          Number(item?.total_value?.value) ||
          (item?.values || []).reduce((acc, v) => acc + (Number(v.value) || 0), 0);
        if (item.name === 'reach' || item.name === 'page_impressions_unique') reach = Math.max(reach, val);
        if (item.name === 'views' || item.name === 'page_views_total') impressions = Math.max(impressions, val);
        if (item.name === 'profile_views' || item.name === 'page_views_total') profileViews = Math.max(profileViews, val);
        if (item.name === 'total_interactions' || item.name === 'page_post_engagements') {
          engagements = Math.max(engagements, val);
        }
      }
      if (!impressions && reach) impressions = reach;
    } catch {}

    // Query follower_demographics across age, gender, city, country
    for (const breakdown of ['age', 'gender', 'city', 'country']) {
      try {
        const demo = await fetchJsonWithTimeout(
          `https://graph.facebook.com/v21.0/${id}/insights?metric=follower_demographics&period=lifetime&timeframe=this_month&metric_type=total_value&breakdown=${breakdown}&access_token=${token}`
        );
        const results = demo?.data?.[0]?.total_value?.breakdowns?.[0]?.results || [];
        const parsed = extractMetaDemographicBreakdowns(results);
        for (const [k, v] of Object.entries(parsed)) {
          if (breakdown === 'age') {
            const bracket = normalizeAgeBracketLabel(k);
            ageMap[bracket] = (ageMap[bracket] || 0) + v;
          } else if (breakdown === 'gender') {
            const g = normalizeGenderLabel(k);
            genderMap[g] = (genderMap[g] || 0) + v;
          } else {
            locationMap[k] = (locationMap[k] || 0) + v;
          }
        }
      } catch {}
    }

    // Also query engaged_audience_demographics (age, gender) for engaged sponsor insight context
    for (const breakdown of ['age', 'gender']) {
      try {
        const engDemo = await fetchJsonWithTimeout(
          `https://graph.facebook.com/v21.0/${id}/insights?metric=engaged_audience_demographics&period=lifetime&timeframe=this_month&metric_type=total_value&breakdown=${breakdown}&access_token=${token}`
        );
        const results = engDemo?.data?.[0]?.total_value?.breakdowns?.[0]?.results || [];
        const parsed = extractMetaDemographicBreakdowns(results);
        for (const [k, v] of Object.entries(parsed)) {
          if (breakdown === 'age') {
            const bracket = normalizeAgeBracketLabel(k);
            engagedDemo.age[bracket] = (engagedDemo.age[bracket] || 0) + v;
          } else {
            const g = normalizeGenderLabel(k);
            engagedDemo.gender[g] = (engagedDemo.gender[g] || 0) + v;
          }
        }
      } catch {}
    }
  }

  return {
    followers,
    impressions,
    reach,
    engagements,
    profile_views: profileViews,
    age_35_44_count: Number(ageMap['35-44']) || 0,
    age_breakdown: ageMap,
    gender_breakdown: genderMap,
    top_locations: Object.entries(locationMap)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 12)
      .map(([label, count]) => ({ label, count })),
    b2b_demographics: null,
    raw_metrics: {
      source: 'meta_graph_v21',
      account_id: id,
      engaged_audience_demographics: engagedDemo
    }
  };
}

/**
 * YouTube Analytics Adapter (reports.query: ageGroup, gender, country, views, watch time, subs gained)
 */
async function syncYouTubeChannel(conn) {
  const headers = { Authorization: `Bearer ${conn.access_token}` };
  const chanRes = await fetchJsonWithTimeout(
    'https://www.googleapis.com/youtube/v3/channels?part=snippet,statistics&mine=true',
    { headers }
  );
  const ch = (chanRes?.items || [])[0];
  const subscribers = Number(ch?.statistics?.subscriberCount) || 0;

  const startDate = toIsoDateDaysAgo(30);
  const endDate = toIsoDateDaysAgo(0);

  const summaryReport = await fetchJsonWithTimeout(
    `https://youtubeanalytics.googleapis.com/v2/reports?ids=channel==MINE&startDate=${startDate}&endDate=${endDate}&metrics=views,estimatedMinutesWatched,averageViewDuration,subscribersGained,likes,comments,shares`,
    { headers }
  );
  const row = summaryReport?.rows?.[0] || [];
  const views = Number(row[0]) || 0;
  const watchMinutes = Number(row[1]) || 0;
  const avgViewDuration = Number(row[2]) || 0;
  const subsGained = Number(row[3]) || 0;
  const engagements = (Number(row[4]) || 0) + (Number(row[5]) || 0) + (Number(row[6]) || 0);

  const ageMap = {};
  const genderMap = {};
  const locationList = [];

  try {
    const demoReport = await fetchJsonWithTimeout(
      `https://youtubeanalytics.googleapis.com/v2/reports?ids=channel==MINE&startDate=${startDate}&endDate=${endDate}&dimensions=ageGroup,gender&metrics=viewerPercentage`,
      { headers }
    );
    for (const [ageGroup, gender, pct] of demoReport?.rows || []) {
      const share = (Number(pct) || 0) / 100;
      const estimatedCount = Math.round(subscribers * share);
      const bracket = normalizeAgeBracketLabel(ageGroup);
      const gLabel = normalizeGenderLabel(gender);
      ageMap[bracket] = (ageMap[bracket] || 0) + estimatedCount;
      genderMap[gLabel] = (genderMap[gLabel] || 0) + estimatedCount;
    }
  } catch {}

  try {
    const geoReport = await fetchJsonWithTimeout(
      `https://youtubeanalytics.googleapis.com/v2/reports?ids=channel==MINE&startDate=${startDate}&endDate=${endDate}&dimensions=country&metrics=views&sort=-views&maxResults=10`,
      { headers }
    );
    for (const [country, cViews] of geoReport?.rows || []) {
      locationList.push({ label: country, count: Number(cViews) || 0 });
    }
  } catch {}

  return {
    followers: subscribers,
    impressions: views,
    reach: views,
    engagements,
    profile_views: 0,
    age_35_44_count: Number(ageMap['35-44']) || 0,
    age_breakdown: ageMap,
    gender_breakdown: genderMap,
    top_locations: locationList,
    b2b_demographics: null,
    raw_metrics: {
      source: 'youtube_analytics_v2',
      estimated_minutes_watched: watchMinutes,
      average_view_duration_sec: avgViewDuration,
      subscribers_gained_30d: subsGained
    }
  };
}

/**
 * TikTok Business API Adapter (/business/get/)
 */
async function syncTikTokChannel(conn) {
  const startDate = toIsoDateDaysAgo(30);
  const endDate = toIsoDateDaysAgo(0);
  const fields = encodeURIComponent(
    JSON.stringify([
      'display_name',
      'followers_count',
      'audience_ages',
      'audience_genders',
      'audience_countries',
      'video_views',
      'profile_views',
      'likes',
      'comments',
      'shares'
    ])
  );
  const businessId = encodeURIComponent(conn.external_account_id || '');
  const url = `https://business-api.tiktok.com/open_api/v1.3/business/get/?business_id=${businessId}&start_date=${startDate}&end_date=${endDate}&fields=${fields}`;

  const res = await fetchJsonWithTimeout(url, {
    headers: { 'Access-Token': conn.access_token }
  });
  const data = res?.data || {};
  const followers = Number(data.followers_count) || 0;
  const metricsRows = Array.isArray(data.metrics) ? data.metrics : [];

  let impressions = 0;
  let reach = 0;
  let engagements = 0;
  for (const m of metricsRows) {
    impressions += Number(m.video_views) || 0;
    reach += Number(m.profile_views) || 0;
    engagements += (Number(m.likes) || 0) + (Number(m.comments) || 0) + (Number(m.shares) || 0);
  }

  const ageMap = {};
  for (const a of data.audience_ages || []) {
    const bracket = normalizeAgeBracketLabel(a.age);
    const pct = Number(a.percentage) || 0;
    const est = pct <= 1 ? Math.round(followers * pct) : Math.round(followers * (pct / 100));
    ageMap[bracket] = (ageMap[bracket] || 0) + est;
  }

  const genderMap = {};
  for (const g of data.audience_genders || []) {
    const label = normalizeGenderLabel(g.gender);
    const pct = Number(g.percentage) || 0;
    const est = pct <= 1 ? Math.round(followers * pct) : Math.round(followers * (pct / 100));
    genderMap[label] = (genderMap[label] || 0) + est;
  }

  const topLocations = (data.audience_countries || [])
    .map((c) => {
      const pct = Number(c.percentage) || 0;
      const count = pct <= 1 ? Math.round(followers * pct) : Math.round(followers * (pct / 100));
      return { label: c.country || 'Unknown', count };
    })
    .sort((a, b) => b.count - a.count)
    .slice(0, 12);

  return {
    followers,
    impressions,
    reach: reach || impressions,
    engagements,
    profile_views: reach,
    age_35_44_count: Number(ageMap['35-44']) || 0,
    age_breakdown: ageMap,
    gender_breakdown: genderMap,
    top_locations: topLocations,
    b2b_demographics: null,
    raw_metrics: { source: 'tiktok_business_v1.3', profile_views: reach }
  };
}

/**
 * LinkedIn Organization Insights Adapter
 */
async function syncLinkedInChannel(conn) {
  const orgUrn = conn.external_account_id;
  if (!orgUrn) throw new Error('Missing LinkedIn Organization URN. Reconnect OAuth as a Page Admin.');

  const headers = {
    Authorization: `Bearer ${conn.access_token}`,
    'X-Restli-Protocol-Version': '2.0.0'
  };
  const encodedOrg = encodeURIComponent(orgUrn);

  const followerStats = await fetchJsonWithTimeout(
    `https://api.linkedin.com/v2/organizationalEntityFollowerStatistics?q=organizationalEntity&organizationalEntity=${encodedOrg}`,
    { headers }
  );
  const fElem = followerStats?.elements?.[0] || {};

  const parseCounts = (arr = [], keyName) =>
    arr
      .map((item) => ({
        label: String(item[keyName] || 'Unknown').split(':').pop(),
        count:
          (Number(item?.followerCounts?.organicFollowerCount) || 0) +
          (Number(item?.followerCounts?.paidFollowerCount) || 0)
      }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 10);

  const industries = parseCounts(fElem.followerCountsByIndustry, 'industry');
  const seniorities = parseCounts(fElem.followerCountsBySeniority, 'seniority');
  const functions = parseCounts(fElem.followerCountsByFunction, 'function');
  const topLocations = parseCounts(fElem.followerCountsByGeoCountry, 'geo');
  const followers = industries.reduce((sum, i) => sum + i.count, 0) || topLocations.reduce((s, l) => s + l.count, 0);

  let impressions = 0;
  let reach = 0;
  let engagements = 0;
  let linkClicks = 0;
  try {
    const shareStats = await fetchJsonWithTimeout(
      `https://api.linkedin.com/v2/organizationalEntityShareStatistics?q=organizationalEntity&organizationalEntity=${encodedOrg}`,
      { headers }
    );
    const totalShare = shareStats?.elements?.[0]?.totalShareStatistics || {};
    impressions = Number(totalShare.impressionCount) || 0;
    reach = Number(totalShare.uniqueImpressionsCount) || impressions;
    linkClicks = Number(totalShare.clickCount) || 0;
    engagements =
      linkClicks +
      (Number(totalShare.likeCount) || 0) +
      (Number(totalShare.commentCount) || 0) +
      (Number(totalShare.shareCount) || 0);
  } catch {}

  return {
    followers,
    impressions,
    reach,
    engagements,
    profile_views: 0,
    age_35_44_count: 0,
    age_breakdown: {},
    gender_breakdown: {},
    top_locations: topLocations,
    b2b_demographics: { industries, seniorities, functions },
    raw_metrics: { source: 'linkedin_org_stats_v2', org_urn: orgUrn, link_clicks: linkClicks }
  };
}

/**
 * X (Twitter) API v2 Adapter (/2/users/me + /2/users/:id/tweets non_public_metrics & organic_metrics)
 */
async function syncXChannel(conn) {
  const headers = { Authorization: `Bearer ${conn.access_token}` };
  const me = await fetchJsonWithTimeout(
    'https://api.twitter.com/2/users/me?user.fields=public_metrics,name,username',
    { headers }
  );
  const userId = me?.data?.id || conn.external_account_id;
  const followers = Number(me?.data?.public_metrics?.followers_count) || 0;

  let impressions = 0;
  let engagements = 0;
  let linkClicks = 0;
  let profileClicks = 0;
  if (userId) {
    const tweets = await fetchJsonWithTimeout(
      `https://api.twitter.com/2/users/${userId}/tweets?max_results=100&tweet.fields=non_public_metrics,organic_metrics,public_metrics,created_at`,
      { headers }
    );
    for (const t of tweets?.data || []) {
      const m = t.organic_metrics || t.non_public_metrics || t.public_metrics || {};
      const tUrlClicks = Number(m.url_link_clicks) || 0;
      const tProfClicks = Number(m.user_profile_clicks) || 0;
      impressions += Number(m.impression_count) || 0;
      linkClicks += tUrlClicks;
      profileClicks += tProfClicks;
      engagements +=
        (Number(m.like_count) || 0) +
        (Number(m.reply_count) || 0) +
        (Number(m.retweet_count) || 0) +
        tProfClicks +
        tUrlClicks;
    }
  }

  return {
    followers,
    impressions,
    reach: impressions,
    engagements,
    profile_views: profileClicks,
    age_35_44_count: 0,
    age_breakdown: {},
    gender_breakdown: {},
    top_locations: [],
    b2b_demographics: null,
    raw_metrics: { source: 'x_api_v2', user_id: userId, link_clicks: linkClicks, profile_clicks: profileClicks }
  };
}

async function syncPlatformSnapshot(platform) {
  const row = db.prepare('SELECT * FROM oauth_connections WHERE platform = ?').get(platform);
  const decryptedAccess = decryptToken(row?.access_token);
  const decryptedRefresh = decryptToken(row?.refresh_token);
  if (!row || !decryptedAccess) {
    return { platform, status: 'skipped', reason: 'Channel is not connected via OAuth.' };
  }

  let activeConn = { ...row, access_token: decryptedAccess, refresh_token: decryptedRefresh };
  try {
    activeConn = await ensureFreshToken(activeConn);
    let data;
    if (['facebook', 'instagram', 'threads'].includes(platform)) {
      data = await syncMetaChannel(activeConn);
    } else if (platform === 'youtube') {
      data = await syncYouTubeChannel(activeConn);
    } else if (platform === 'tiktok') {
      data = await syncTikTokChannel(activeConn);
    } else if (platform === 'linkedin') {
      data = await syncLinkedInChannel(activeConn);
    } else if (platform === 'x') {
      data = await syncXChannel(activeConn);
    } else {
      throw new Error(`Unsupported platform: ${platform}`);
    }

    const snapshotDate = new Date().toISOString().slice(0, 10);
    const nowIso = new Date().toISOString();
    db.prepare(`
      INSERT INTO oo_analytics_snapshots (
        platform, snapshot_date, followers, impressions, reach, engagements, profile_views,
        age_35_44_count, age_breakdown_json, gender_breakdown_json,
        top_locations_json, b2b_demographics_json, raw_metrics_json, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(platform, snapshot_date) DO UPDATE SET
        followers = excluded.followers,
        impressions = excluded.impressions,
        reach = excluded.reach,
        engagements = excluded.engagements,
        profile_views = excluded.profile_views,
        age_35_44_count = excluded.age_35_44_count,
        age_breakdown_json = excluded.age_breakdown_json,
        gender_breakdown_json = excluded.gender_breakdown_json,
        top_locations_json = excluded.top_locations_json,
        b2b_demographics_json = excluded.b2b_demographics_json,
        raw_metrics_json = excluded.raw_metrics_json
    `).run(
      platform,
      snapshotDate,
      data.followers || 0,
      data.impressions || 0,
      data.reach || 0,
      data.engagements || 0,
      data.profile_views || 0,
      data.age_35_44_count || 0,
      JSON.stringify(data.age_breakdown || {}),
      JSON.stringify(data.gender_breakdown || {}),
      JSON.stringify(data.top_locations || []),
      data.b2b_demographics ? JSON.stringify(data.b2b_demographics) : null,
      JSON.stringify(data.raw_metrics || {}),
      nowIso
    );

    db.prepare(
      "UPDATE oauth_connections SET status = 'connected', last_error = NULL, last_synced_at = ?, updated_at = ? WHERE platform = ?"
    ).run(nowIso, nowIso, platform);

    return { platform, status: 'synced', snapshotDate, ...data };
  } catch (err) {
    const isAuthErr = err.status === 401 || err.status === 403 || /token|expired|unauthorized/i.test(err.message || '');
    db.prepare(
      `UPDATE oauth_connections SET ${isAuthErr ? "status = 'needs_reauth', " : ''}last_error = ?, updated_at = ? WHERE platform = ?`
    ).run(err.message || 'Sync error', new Date().toISOString(), platform);
    return { platform, status: 'error', error: err.message };
  }
}

function disconnectPlatform(platform) {
  const nowIso = new Date().toISOString();
  db.prepare(`
    INSERT INTO oauth_connections (platform, account_name, external_account_id, access_token, refresh_token, scopes, expires_at, status, last_error, updated_at)
    VALUES (?, NULL, NULL, NULL, NULL, NULL, NULL, 'disconnected', NULL, ?)
    ON CONFLICT(platform) DO UPDATE SET
      account_name = NULL,
      external_account_id = NULL,
      access_token = NULL,
      refresh_token = NULL,
      scopes = NULL,
      expires_at = NULL,
      status = 'disconnected',
      last_error = NULL,
      updated_at = excluded.updated_at
  `).run(platform, nowIso);
}

async function syncAllConnectedChannels(targetPlatform = null) {
  const targets = targetPlatform
    ? [targetPlatform]
    : db
        .prepare("SELECT platform FROM oauth_connections WHERE access_token IS NOT NULL AND TRIM(access_token) != ''")
        .all()
        .map((r) => r.platform);

  const results = [];
  for (const p of targets) {
    results.push(await syncPlatformSnapshot(p));
  }
  return {
    syncedAt: new Date().toISOString(),
    attempted: targets.length,
    syncedCount: results.filter((r) => r.status === 'synced').length,
    results
  };
}

/**
 * Returns sanitized connection metadata for all 7 owned channels (never returns raw tokens).
 */
function getConnectionsOverview() {
  const rows = db
    .prepare(
      'SELECT platform, account_name, external_account_id, expires_at, status, last_error, last_synced_at, access_token FROM oauth_connections'
    )
    .all();
  const rowByPlatform = new Map(rows.map((r) => [r.platform, r]));

  return OO_PLATFORMS.map((meta) => {
    const conn = rowByPlatform.get(meta.id) || null;
    const { configured, missingKeys } = getPlatformConfigStatus(meta.id);

    let daysUntilExpiry = null;
    let expiringSoon = false;
    if (conn?.expires_at) {
      const diffMs = Date.parse(conn.expires_at) - Date.now();
      if (!Number.isNaN(diffMs)) {
        daysUntilExpiry = Math.max(0, Math.ceil(diffMs / DAY_MS));
        expiringSoon = daysUntilExpiry < 7;
      }
    }

    const hasToken = Boolean(conn && conn.access_token && conn.status !== 'disconnected');
    let computedStatus = 'disconnected';
    if (hasToken) {
      if (conn.status === 'needs_reauth') computedStatus = 'needs_reauth';
      else if (expiringSoon) computedStatus = 'expiring_soon';
      else computedStatus = 'connected';
    } else if (!configured) {
      computedStatus = 'app_not_configured';
    }

    return {
      platform: meta.id,
      label: meta.label,
      provider: meta.provider,
      envKeys: meta.envKeys,
      configured,
      missingKeys,
      connected: hasToken && computedStatus !== 'needs_reauth',
      account_name: hasToken ? conn?.account_name || null : null,
      external_account_id: hasToken ? conn?.external_account_id || null : null,
      expires_at: hasToken ? conn?.expires_at || null : null,
      days_until_expiry: hasToken ? daysUntilExpiry : null,
      expiring_soon: hasToken && expiringSoon,
      status: computedStatus,
      last_error: conn?.last_error || null,
      last_synced_at: conn?.last_synced_at || null
    };
  });
}

function safeParseJson(raw, fallback) {
  if (!raw) return fallback;
  try {
    return JSON.parse(raw);
  } catch {
    return fallback;
  }
}

/**
 * Builds the aggregated unified Audience & KPIs summary from latest O&O snapshots.
 */
function getOOAnalyticsOverview() {
  const connections = getConnectionsOverview();
  const latestRows = db
    .prepare(`
      SELECT s.*
      FROM oo_analytics_snapshots s
      INNER JOIN (
        SELECT platform, MAX(snapshot_date) AS max_date
        FROM oo_analytics_snapshots
        GROUP BY platform
      ) latest
      ON s.platform = latest.platform AND s.snapshot_date = latest.max_date
    `)
    .all();

  let totalFollowing = 0;
  let totalImpressions = 0;
  let totalReach = 0;
  let totalEngagements = 0;
  let total3544 = 0;
  let linkedinXImpressions = 0;
  let linkedinXClicks = 0;

  const age3544ByPlatform = {};
  const ageTotals = { '13-17': 0, '18-24': 0, '25-34': 0, '35-44': 0, '45-54': 0, '55-64': 0, '65+': 0 };
  const genderTotals = {};
  const locationTotals = {};
  const b2bIndustries = {};
  const b2bSeniorities = {};
  const b2bFunctions = {};

  const connMap = new Map(connections.map((c) => [c.platform, c]));

  const platformSnapshots = latestRows.map((row) => {
    const followers = Number(row.followers) || 0;
    const impressions = Number(row.impressions) || 0;
    const reach = Number(row.reach) || 0;
    const engagements = Number(row.engagements) || 0;
    const age3544 = Number(row.age_35_44_count) || 0;
    const rawMetrics = safeParseJson(row.raw_metrics_json, {});

    totalFollowing += followers;
    totalImpressions += impressions;
    totalReach += reach;
    totalEngagements += engagements;

    if (row.platform === 'linkedin' || row.platform === 'x') {
      linkedinXImpressions += impressions;
      linkedinXClicks += Number(rawMetrics?.link_clicks) || 0;
    }

    if (age3544 > 0) {
      total3544 += age3544;
      age3544ByPlatform[row.platform] = age3544;
    }

    const ageObj = safeParseJson(row.age_breakdown_json, {});
    for (const [k, v] of Object.entries(ageObj)) {
      if (ageTotals[k] !== undefined) ageTotals[k] += Number(v) || 0;
    }

    const genderObj = safeParseJson(row.gender_breakdown_json, {});
    for (const [k, v] of Object.entries(genderObj)) {
      genderTotals[k] = (genderTotals[k] || 0) + (Number(v) || 0);
    }

    const locs = safeParseJson(row.top_locations_json, []);
    for (const loc of Array.isArray(locs) ? locs : []) {
      if (loc?.label) {
        locationTotals[loc.label] = (locationTotals[loc.label] || 0) + (Number(loc.count) || 0);
      }
    }

    const b2b = safeParseJson(row.b2b_demographics_json, null);
    if (b2b) {
      for (const item of b2b.industries || []) {
        b2bIndustries[item.label] = (b2bIndustries[item.label] || 0) + (Number(item.count) || 0);
      }
      for (const item of b2b.seniorities || []) {
        b2bSeniorities[item.label] = (b2bSeniorities[item.label] || 0) + (Number(item.count) || 0);
      }
      for (const item of b2b.functions || []) {
        b2bFunctions[item.label] = (b2bFunctions[item.label] || 0) + (Number(item.count) || 0);
      }
    }

    const connInfo = connMap.get(row.platform);
    const engDenominator = impressions > 0 ? impressions : reach > 0 ? reach : followers;
    const engagementRate = engDenominator > 0 ? Number(((engagements / engDenominator) * 100).toFixed(2)) : 0;

    return {
      platform: row.platform,
      label: connInfo?.label || row.platform,
      account_name: connInfo?.account_name || null,
      snapshot_date: row.snapshot_date,
      followers,
      impressions,
      reach,
      engagements,
      engagement_rate: engagementRate,
      age_35_44_count: age3544
    };
  });

  const ageDenominator = Object.values(ageTotals).reduce((a, b) => a + b, 0);
  const ageBrackets = Object.entries(ageTotals).map(([bracket, count]) => ({
    bracket,
    count,
    percentage: ageDenominator > 0 ? Number(((count / ageDenominator) * 100).toFixed(1)) : 0,
    highlight: bracket === '35-44'
  }));

  const genderDenominator = Object.values(genderTotals).reduce((a, b) => a + b, 0);
  const genderSplit = Object.entries(genderTotals)
    .map(([label, count]) => ({
      label,
      count,
      percentage: genderDenominator > 0 ? Number(((count / genderDenominator) * 100).toFixed(1)) : 0
    }))
    .sort((a, b) => b.count - a.count);

  const topLocations = Object.entries(locationTotals)
    .map(([label, count]) => ({ label, count }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 10);

  const sortB2B = (obj) =>
    Object.entries(obj)
      .map(([label, count]) => ({ label, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 8);

  const avgEngagementRate =
    totalImpressions > 0
      ? Number(((totalEngagements / totalImpressions) * 100).toFixed(2))
      : totalFollowing > 0
      ? Number(((totalEngagements / totalFollowing) * 100).toFixed(2))
      : 0;

  const history = db
    .prepare(`
      SELECT
        snapshot_date,
        COALESCE(SUM(followers), 0) AS total_followers,
        COALESCE(SUM(impressions), 0) AS total_impressions,
        COALESCE(SUM(reach), 0) AS total_reach,
        COALESCE(SUM(engagements), 0) AS total_engagements,
        COALESCE(SUM(age_35_44_count), 0) AS total_35_44
      FROM oo_analytics_snapshots
      GROUP BY snapshot_date
      ORDER BY snapshot_date ASC
      LIMIT 90
    `)
    .all();

  return {
    connections,
    kpis: {
      connected_channels: connections.filter((c) => c.connected).length,
      total_channels: connections.length,
      total_following: totalFollowing,
      total_impressions: totalImpressions,
      total_reach: totalReach,
      total_engagements: totalEngagements,
      avg_engagement_rate: avgEngagementRate,
      total_35_44_audience: total3544,
      age_35_44_breakdown: age3544ByPlatform,
      linkedin_x_impressions: linkedinXImpressions,
      linkedin_x_clicks: linkedinXClicks
    },
    demographics: {
      age_brackets: ageBrackets,
      gender_split: genderSplit,
      top_locations: topLocations,
      b2b: {
        industries: sortB2B(b2bIndustries),
        seniorities: sortB2B(b2bSeniorities),
        functions: sortB2B(b2bFunctions)
      }
    },
    platform_snapshots: platformSnapshots,
    history
  };
}

function buildSponsorCsvReport() {
  const overview = getOOAnalyticsOverview();
  const lines = [
    ['Section', 'Metric / Platform', 'Account', 'Followers', '30D Impressions', 'Reach', 'Engagements', 'Engagement Rate %', 'Verified 35-44 Audience', 'Snapshot Date'].join(',')
  ];

  const esc = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;

  lines.push(
    [
      'Unified KPIs',
      'All Connected O&O Channels',
      `${overview.kpis.connected_channels} of ${overview.kpis.total_channels} Connected`,
      overview.kpis.total_following,
      overview.kpis.total_impressions,
      overview.kpis.total_reach,
      overview.kpis.total_engagements,
      overview.kpis.avg_engagement_rate,
      overview.kpis.total_35_44_audience,
      new Date().toISOString().slice(0, 10)
    ]
      .map(esc)
      .join(',')
  );

  for (const s of overview.platform_snapshots) {
    lines.push(
      [
        'Channel Snapshot',
        s.label,
        s.account_name || '-',
        s.followers,
        s.impressions,
        s.reach,
        s.engagements,
        s.engagement_rate,
        s.age_35_44_count,
        s.snapshot_date
      ]
        .map(esc)
        .join(',')
    );
  }

  for (const b of overview.demographics.age_brackets) {
    lines.push(['Age Breakdown', b.bracket, `${b.percentage}%`, b.count, '', '', '', '', b.highlight ? 'Target Bracket' : '', ''].map(esc).join(','));
  }

  for (const l of overview.demographics.top_locations) {
    lines.push(['Top Location', l.label, '', l.count, '', '', '', '', '', ''].map(esc).join(','));
  }

  return lines.join('\n');
}

module.exports = {
  OO_PLATFORMS,
  getCallbackUrl,
  getPlatformConfigStatus,
  buildOAuthAuthorizationUrl,
  completeOAuthCallback,
  disconnectPlatform,
  syncPlatformSnapshot,
  syncAllConnectedChannels,
  getConnectionsOverview,
  getOOAnalyticsOverview,
  buildSponsorCsvReport
};
