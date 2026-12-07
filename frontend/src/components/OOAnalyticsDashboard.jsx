import React, { useState, useEffect, useCallback } from 'react';
import {
  BarChart3,
  RefreshCw,
  Download,
  Link2,
  Unlink,
  CheckCircle2,
  AlertTriangle,
  ChevronDown,
  ChevronUp,
  Users,
  Eye,
  Target,
  Activity,
  Globe2,
  Briefcase,
  ShieldCheck,
  KeyRound,
  Info,
  Share2,
  Camera,
  AtSign,
  PlaySquare,
  Music2,
  MessageSquare
} from 'lucide-react';

const PLATFORM_ICONS = {
  facebook: Share2,
  instagram: Camera,
  threads: AtSign,
  youtube: PlaySquare,
  tiktok: Music2,
  linkedin: Briefcase,
  x: MessageSquare
};

function formatCompact(num) {
  const n = Number(num) || 0;
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1)}K`;
  return n.toLocaleString();
}

function formatDateShort(iso) {
  if (!iso) return 'Never';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
}

export default function OOAnalyticsDashboard() {
  const [overview, setOverview] = useState(null);
  const [loading, setLoading] = useState(true);
  const [syncing, setSyncing] = useState(false);
  const [connectingPlatform, setConnectingPlatform] = useState(null);
  const [isDevDrawerOpen, setIsDevDrawerOpen] = useState(false);
  const [banner, setBanner] = useState(null);

  const fetchOverview = useCallback(async () => {
    try {
      const res = await fetch('/api/oo/overview');
      const data = await res.json();
      if (res.ok && data.success) {
        setOverview(data);
      } else {
        setBanner({ type: 'error', text: data.error || 'Unable to load first-party O&O overview.' });
      }
    } catch (err) {
      setBanner({ type: 'error', text: `Failed to reach analytics API: ${err.message}` });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchOverview();
  }, [fetchOverview]);

  // Listen for OAuth popup completion
  useEffect(() => {
    const onMessage = (event) => {
      if (!event?.data || typeof event.data !== 'object') return;
      if (event.data.type === 'oo_oauth_connected') {
        setBanner({
          type: 'success',
          text: `Connected ${event.data.platform.toUpperCase()} (${event.data.accountName || 'Verified Admin'}) and synced insights.`
        });
        fetchOverview();
      } else if (event.data.type === 'oo_oauth_error') {
        setBanner({
          type: 'error',
          text: `Authorization failed for ${event.data.platform}: ${event.data.error}`
        });
      }
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, [fetchOverview]);

  const handleConnect = async (platform) => {
    setConnectingPlatform(platform);
    setBanner(null);
    try {
      const res = await fetch(`/api/oo/auth/${platform}`);
      const data = await res.json();
      if (!res.ok || !data.authUrl) {
        setBanner({
          type: 'warn',
          text: data.error || `OAuth app setup required for ${platform}. Expand Admin Setup & Owner Checklist below to view instructions.`
        });
        if (data.configured === false) {
          setIsDevDrawerOpen(true);
        }
        return;
      }

      const popup = window.open(data.authUrl, `oo_auth_${platform}`, 'width=620,height=720');
      if (!popup) {
        window.location.href = data.authUrl;
      }
    } catch (err) {
      setBanner({ type: 'error', text: `Could not initiate OAuth flow: ${err.message}` });
    } finally {
      setConnectingPlatform(null);
    }
  };

  const handleDisconnect = async (platform, label) => {
    try {
      const res = await fetch(`/api/oo/disconnect/${platform}`, { method: 'POST' });
      const data = await res.json();
      if (res.ok && data.success) {
        setBanner({ type: 'success', text: `Disconnected ${label}. Historical snapshot data remains preserved.` });
        fetchOverview();
      }
    } catch (err) {
      setBanner({ type: 'error', text: err.message });
    }
  };

  const handleSyncAll = async (targetPlatform = null) => {
    setSyncing(true);
    setBanner(null);
    try {
      const res = await fetch('/api/oo/sync', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(targetPlatform ? { platform: targetPlatform } : {})
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        setBanner({ type: 'error', text: data.error || 'Sync failed.' });
        return;
      }
      if (data.overview) setOverview(data.overview);

      const { attempted = 0, syncedCount = 0, results = [] } = data.syncResult || {};
      if (attempted === 0) {
        setBanner({
          type: 'warn',
          text: 'No owned channels are connected yet. Connect at least one channel as a Page or Channel Admin first.'
        });
      } else {
        const failed = results.filter((r) => r.status === 'error');
        setBanner({
          type: failed.length > 0 ? 'warn' : 'success',
          text:
            failed.length > 0
              ? `Synced ${syncedCount} of ${attempted} connected channels. Errors: ${failed.map((f) => `${f.platform}: ${f.error}`).join('; ')}`
              : `Synced verified first-party metrics for ${syncedCount} connected channel(s).`
        });
      }
    } catch (err) {
      setBanner({ type: 'error', text: `Sync request failed: ${err.message}` });
    } finally {
      setSyncing(false);
    }
  };

  const handleExportCsv = () => {
    window.location.href = '/api/oo/export.csv';
  };

  const connections = overview?.connections || [];
  const kpis = overview?.kpis || {
    connected_channels: 0,
    total_channels: 7,
    total_following: 0,
    total_impressions: 0,
    total_reach: 0,
    total_engagements: 0,
    avg_engagement_rate: 0,
    total_35_44_audience: 0,
    age_35_44_breakdown: {},
    linkedin_x_impressions: 0,
    linkedin_x_clicks: 0
  };
  const demographics = overview?.demographics || {
    age_brackets: [],
    gender_split: [],
    top_locations: [],
    b2b: { industries: [], seniorities: [], functions: [] }
  };
  const snapshots = overview?.platform_snapshots || [];

  const age3544TooltipLines = Object.entries(kpis.age_35_44_breakdown || {}).map(
    ([plat, count]) => `${plat.toUpperCase()}: ${Number(count).toLocaleString()}`
  );

  const maxLocCount = Math.max(1, ...(demographics.top_locations || []).map((l) => Number(l.count) || 0));
  const maxIndustryCount = Math.max(1, ...(demographics.b2b?.industries || []).map((i) => Number(i.count) || 0));
  const maxSeniorityCount = Math.max(1, ...(demographics.b2b?.seniorities || []).map((s) => Number(s.count) || 0));
  const maxFunctionCount = Math.max(1, ...(demographics.b2b?.functions || []).map((f) => Number(f.count) || 0));

  return (
    <div className="space-y-4">
      {/* Workspace Header & Primary Actions */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 bg-white dark:bg-[#131c31] border border-slate-200 dark:border-[rgba(148,163,184,0.14)] rounded-xl p-4">
        <div>
          <div className="flex items-center gap-2">
            <BarChart3 className="w-4 h-4 text-[#6366f1]" strokeWidth={1.75} />
            <h2 className="text-base font-semibold text-slate-900 dark:text-[#f8fafc]">
              Owned &amp; Operated Audience &amp; KPIs
            </h2>
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-medium bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20">
              <ShieldCheck className="w-3 h-3" strokeWidth={1.75} />
              <span>First-Party OAuth Only</span>
            </span>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            Direct Insights telemetry across StreamHorse’s 7 owned channels powered strictly by verified admin OAuth grants—never public scraping.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleExportCsv}
            className="px-3 py-1.5 bg-white hover:bg-slate-100 dark:bg-[#162033] dark:hover:bg-[#1c2940] text-slate-700 dark:text-[#e2e8f0] border border-slate-200 dark:border-[rgba(148,163,184,0.2)] rounded-lg text-xs font-medium transition-all flex items-center gap-1.5 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5 text-slate-400" strokeWidth={1.75} />
            <span>Export Sponsor Report (CSV)</span>
          </button>

          <button
            type="button"
            onClick={() => handleSyncAll()}
            disabled={syncing}
            className="px-3.5 py-1.5 bg-[#4f46e5] hover:bg-[#4338ca] disabled:opacity-50 text-white rounded-lg text-xs font-semibold transition-all flex items-center gap-1.5 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${syncing ? 'animate-spin' : ''}`} strokeWidth={1.75} />
            <span>{syncing ? 'Syncing Insights...' : 'Sync Connected Channels'}</span>
          </button>
        </div>
      </div>

      {/* Inline Status / Feedback Banner */}
      {banner && (
        <div
          className={`px-3.5 py-2.5 rounded-xl border text-xs flex items-center justify-between gap-3 ${
            banner.type === 'success'
              ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-700 dark:text-emerald-300'
              : banner.type === 'warn'
              ? 'bg-amber-500/10 border-amber-500/30 text-amber-800 dark:text-amber-300'
              : 'bg-rose-500/10 border-rose-500/30 text-rose-700 dark:text-rose-300'
          }`}
        >
          <span>{banner.text}</span>
          <button
            type="button"
            onClick={() => setBanner(null)}
            className="text-xs opacity-70 hover:opacity-100 cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* 1. Unified KPI Strip (tabular-nums) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-white dark:bg-[#131c31] border border-slate-200 dark:border-[rgba(148,163,184,0.14)] rounded-xl p-4">
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span>Total Verified Following</span>
            <Users className="w-4 h-4 text-slate-400" strokeWidth={1.75} />
          </div>
          <div className="mt-2 text-2xl font-bold text-slate-900 dark:text-[#f8fafc] tabular-nums">
            {formatCompact(kpis.total_following)}
          </div>
          <div className="mt-1 text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
            {kpis.connected_channels} of {kpis.total_channels} owned channels connected
          </div>
        </div>

        <div className="bg-white dark:bg-[#131c31] border border-slate-200 dark:border-[rgba(148,163,184,0.14)] rounded-xl p-4">
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span>30-Day Impressions &amp; Reach</span>
            <Eye className="w-4 h-4 text-slate-400" strokeWidth={1.75} />
          </div>
          <div className="mt-2 text-2xl font-bold text-slate-900 dark:text-[#f8fafc] tabular-nums">
            {formatCompact(kpis.total_impressions)}
          </div>
          <div className="mt-1 text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
            Unique Reach: {formatCompact(kpis.total_reach)} · Avg. Eng: {Number(kpis.avg_engagement_rate || 0).toFixed(2)}%
          </div>
        </div>

        <div
          className="bg-white dark:bg-[#131c31] border border-indigo-200 dark:border-[rgba(99,102,241,0.35)] rounded-xl p-4 group relative"
          title={
            age3544TooltipLines.length > 0
              ? `Platform Breakdown:\n${age3544TooltipLines.join('\n')}`
              : 'Connect Instagram, Facebook, YouTube, or TikTok to measure verified 35-44 audience'
          }
        >
          <div className="flex items-center justify-between text-xs text-indigo-700 dark:text-indigo-300 font-medium">
            <span>Verified 35–44 Audience</span>
            <span className="inline-flex items-center gap-1 text-slate-400">
              <Info className="w-3.5 h-3.5" strokeWidth={1.75} />
              <Target className="w-4 h-4 text-[#6366f1]" strokeWidth={1.75} />
            </span>
          </div>
          <div className="mt-2 text-2xl font-bold text-slate-900 dark:text-[#f8fafc] tabular-nums">
            {formatCompact(kpis.total_35_44_audience)}
          </div>
          <div className="mt-1 text-[11px] text-slate-500 dark:text-slate-400 truncate">
            {age3544TooltipLines.length > 0
              ? age3544TooltipLines.join(' · ')
              : 'Meta + YouTube + TikTok unified core demographic'}
          </div>
        </div>

        <div className="bg-white dark:bg-[#131c31] border border-slate-200 dark:border-[rgba(148,163,184,0.14)] rounded-xl p-4">
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span>LinkedIn &amp; X Owned Performance</span>
            <Activity className="w-4 h-4 text-slate-400" strokeWidth={1.75} />
          </div>
          <div className="mt-2 text-2xl font-bold text-slate-900 dark:text-[#f8fafc] tabular-nums">
            {formatCompact(kpis.linkedin_x_impressions)}
          </div>
          <div className="mt-1 text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
            Organic Impressions · {formatCompact(kpis.linkedin_x_clicks)} Link Clicks
          </div>
        </div>
      </div>

      {/* Clean Non-Technical Empty State when no channels are connected */}
      {!loading && kpis.connected_channels === 0 && (
        <div className="bg-white dark:bg-[#131c31] border border-slate-200 dark:border-[rgba(148,163,184,0.14)] rounded-xl p-4 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-lg bg-indigo-500/15 text-[#6366f1] shrink-0">
              <Link2 className="w-4 h-4" strokeWidth={1.75} />
            </div>
            <div>
              <h3 className="text-xs font-semibold text-slate-900 dark:text-[#f8fafc]">
                Ready to connect StreamHorse&apos;s owned channels
              </h3>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                Click <strong>Connect</strong> on any channel card below while signed into your Page or Channel Admin account—no password sharing needed.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setIsDevDrawerOpen(true)}
            className="px-3 py-1.5 rounded-lg text-xs font-medium bg-slate-100 hover:bg-slate-200 dark:bg-[#162033] dark:hover:bg-[#1c2940] text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-[rgba(148,163,184,0.2)] cursor-pointer shrink-0"
          >
            View Owner Checklist
          </button>
        </div>
      )}

      {/* 2. Connected Channels Bar + Collapsible Developer App Keys Setup */}
      <div className="bg-white dark:bg-[#131c31] border border-slate-200 dark:border-[rgba(148,163,184,0.14)] rounded-xl p-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-3">
          <div>
            <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Owned Channel Connections (7 Platforms)
            </h3>
          </div>
          <button
            type="button"
            onClick={() => setIsDevDrawerOpen((prev) => !prev)}
            className="text-xs font-medium text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white inline-flex items-center gap-1.5 cursor-pointer self-start sm:self-auto"
          >
            <KeyRound className="w-3.5 h-3.5 text-slate-400" strokeWidth={1.75} />
            <span>Admin Setup &amp; Owner Checklist</span>
            {isDevDrawerOpen ? (
              <ChevronUp className="w-3.5 h-3.5 text-slate-400" strokeWidth={1.75} />
            ) : (
              <ChevronDown className="w-3.5 h-3.5 text-slate-400" strokeWidth={1.75} />
            )}
          </button>
        </div>

        {loading ? (
          <div className="py-8 text-center text-xs text-slate-400">Loading connected channels...</div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-7 gap-2.5">
            {connections.map((c) => {
              const Icon = PLATFORM_ICONS[c.platform] || Globe2;
              const isConnected = c.connected && c.status !== 'needs_reauth';
              const needsReauth = c.status === 'needs_reauth';
              const isExpiring = c.expiring_soon || c.status === 'expiring_soon';

              const dotColor = isConnected
                ? isExpiring
                  ? 'bg-amber-400'
                  : 'bg-emerald-400'
                : needsReauth
                ? 'bg-amber-400'
                : 'bg-slate-500';

              const statusLabel = isConnected
                ? isExpiring && c.days_until_expiry !== null
                  ? `Expiring Soon (${c.days_until_expiry}d)`
                  : 'Connected'
                : needsReauth
                ? 'Reconnect Needed'
                : c.configured
                ? 'Not Connected'
                : 'Not Connected (Needs App Setup)';

              return (
                <div
                  key={c.platform}
                  className="bg-slate-50 dark:bg-[#0f172a] border border-slate-200 dark:border-[rgba(148,163,184,0.14)] rounded-lg p-3 flex flex-col justify-between gap-2.5"
                >
                  <div>
                    <div className="flex items-center justify-between gap-1.5">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <Icon className="w-3.5 h-3.5 text-slate-400 shrink-0" strokeWidth={1.75} />
                        <span className="text-xs font-semibold text-slate-900 dark:text-[#f8fafc] truncate">
                          {c.label}
                        </span>
                      </div>
                      <span className={`w-2 h-2 rounded-full shrink-0 ${dotColor}`} title={statusLabel} />
                    </div>

                    <div className="mt-1.5 text-[11px] text-slate-600 dark:text-slate-300 truncate font-medium">
                      {c.account_name || 'Not connected'}
                    </div>

                    <div className="mt-1 flex items-center gap-1 text-[10px] text-slate-400">
                      {c.expiring_soon || needsReauth ? (
                        <AlertTriangle className="w-3 h-3 text-amber-400 shrink-0" strokeWidth={1.75} />
                      ) : isConnected ? (
                        <CheckCircle2 className="w-3 h-3 text-emerald-400 shrink-0" strokeWidth={1.75} />
                      ) : null}
                      <span className={c.expiring_soon || needsReauth ? 'text-amber-500 dark:text-amber-300 font-medium' : ''}>
                        {statusLabel}
                      </span>
                    </div>

                    {c.last_synced_at && (
                      <div className="mt-0.5 text-[10px] text-slate-500 tabular-nums">
                        Synced {formatDateShort(c.last_synced_at)}
                      </div>
                    )}
                  </div>

                  <div className="flex items-center gap-1.5 pt-1 border-t border-slate-200/70 dark:border-[rgba(148,163,184,0.1)]">
                    <button
                      type="button"
                      onClick={() => handleConnect(c.platform)}
                      disabled={connectingPlatform === c.platform}
                      className={`flex-1 px-2 py-1 rounded-md text-[11px] font-medium transition-all cursor-pointer inline-flex items-center justify-center gap-1 ${
                        isConnected
                          ? 'bg-white dark:bg-[#162033] hover:bg-slate-100 dark:hover:bg-[#1c2940] text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-[rgba(148,163,184,0.2)]'
                          : 'bg-[#4f46e5] hover:bg-[#4338ca] text-white'
                      }`}
                    >
                      <Link2 className="w-3 h-3" strokeWidth={1.75} />
                      <span>{connectingPlatform === c.platform ? 'Opening...' : isConnected ? 'Reconnect' : 'Connect'}</span>
                    </button>

                    {c.connected && (
                      <button
                        type="button"
                        onClick={() => handleDisconnect(c.platform, c.label)}
                        title={`Disconnect ${c.label}`}
                        className="p-1 rounded-md bg-white dark:bg-[#162033] hover:bg-rose-500/15 text-slate-400 hover:text-rose-400 border border-slate-200 dark:border-[rgba(148,163,184,0.2)] cursor-pointer"
                      >
                        <Unlink className="w-3 h-3" strokeWidth={1.75} />
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* Collapsible Admin Setup & Owner Checklist Drawer */}
        {isDevDrawerOpen && (
          <div className="mt-3 pt-3 border-t border-slate-200 dark:border-[rgba(148,163,184,0.14)] bg-slate-50 dark:bg-[#0f172a] rounded-lg p-4 text-xs space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <div className="bg-white dark:bg-[#131c31] border border-slate-200 dark:border-[rgba(148,163,184,0.14)] rounded-lg p-3.5 space-y-2">
                <div className="font-semibold text-slate-900 dark:text-[#f8fafc]">
                  Thomas&apos;s 1-Time Corporate Setup
                </div>
                <ol className="list-decimal pl-4 space-y-1 text-[11px] text-slate-600 dark:text-slate-300">
                  <li><strong>Meta Business Verification:</strong> Verify <span className="font-medium">streamhorse.tv</span> + LLC/EIN inside Meta Business Manager for Facebook, Instagram &amp; Threads Insights.</li>
                  <li><strong>LinkedIn &amp; TikTok Business Sign-Off:</strong> Approve StreamHorse developer apps for Organization Insights and Business API access.</li>
                  <li><strong>X Developer Console:</strong> Attach a company card (~$0.001/post for owned tweet impressions &amp; clicks).</li>
                  <li><strong>Google Cloud Project:</strong> Enable YouTube Analytics API &amp; Gemini under StreamHorse&apos;s Google Workspace project.</li>
                </ol>
              </div>

              <div className="bg-white dark:bg-[#131c31] border border-slate-200 dark:border-[rgba(148,163,184,0.14)] rounded-lg p-3.5 space-y-2">
                <div className="font-semibold text-slate-900 dark:text-[#f8fafc]">
                  Lewis&apos;s 10-Minute Admin Login
                </div>
                <ol className="list-decimal pl-4 space-y-1 text-[11px] text-slate-600 dark:text-slate-300">
                  <li>Confirm you hold Business/Company Page admin access on all 7 StreamHorse accounts.</li>
                  <li>Click <strong>Connect</strong> on each platform card above and approve read-only Insights (zero password sharing required).</li>
                  <li>Click <strong>Sync Connected Channels</strong> anytime to pull fresh sponsor metrics and verified 35–44 headcounts.</li>
                  <li>Click <strong>Reconnect</strong> every 60 days when Meta or LinkedIn shows an <em>Expiring Soon</em> countdown.</li>
                </ol>
              </div>
            </div>

            <div>
              <div className="font-semibold text-slate-800 dark:text-[#f8fafc] mb-1">
                Technical OAuth App Keys &amp; Redirect URIs (<span className="font-mono text-slate-400">backend/.env</span>)
              </div>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 mb-2.5">
                Register each OAuth app with the exact Redirect URI below, add the Client ID and Secret to <span className="font-mono text-slate-300">backend/.env</span>, and restart the backend server.
              </p>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                {connections.map((c) => (
                  <div
                    key={`dev_${c.platform}`}
                    className="px-3 py-2 rounded-md bg-white dark:bg-[#131c31] border border-slate-200 dark:border-[rgba(148,163,184,0.14)] flex flex-col gap-1"
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-slate-800 dark:text-slate-100">{c.label}</span>
                      <span
                        className={`text-[10px] font-medium px-1.5 py-0.5 rounded ${
                          c.configured
                            ? 'bg-emerald-500/15 text-emerald-400'
                            : 'bg-amber-500/15 text-amber-300'
                        }`}
                      >
                        {c.configured ? 'Keys Loaded' : `Missing: ${c.missingKeys.join(', ')}`}
                      </span>
                    </div>
                    <div className="text-[11px] text-slate-400 font-mono truncate" title={c.callback_url}>
                      Callback: {c.callback_url}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* 3. Audience Demographics Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Card A: Age Brackets (Highlighting 35-44) */}
        <div className="bg-white dark:bg-[#131c31] border border-slate-200 dark:border-[rgba(148,163,184,0.14)] rounded-xl p-4">
          <div className="flex items-center justify-between mb-3">
            <div className="flex items-center gap-2">
              <Users className="w-4 h-4 text-[#6366f1]" strokeWidth={1.75} />
              <h3 className="text-sm font-semibold text-slate-900 dark:text-[#f8fafc]">
                Age Brackets
              </h3>
            </div>
            <span className="text-[11px] font-medium text-indigo-500 dark:text-indigo-300">
              Target Highlight: 35–44
            </span>
          </div>

          {demographics.age_brackets.every((b) => b.count === 0) ? (
            <p className="text-xs text-slate-400 py-6 text-center">
              Connect Meta (IG/FB/Threads), YouTube, or TikTok and sync to populate verified age demographics.
            </p>
          ) : (
            <div className="space-y-2.5">
              {demographics.age_brackets.map((b) => (
                <div key={b.bracket} className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span
                      className={`font-medium ${
                        b.highlight
                          ? 'text-indigo-600 dark:text-indigo-300 font-semibold'
                          : 'text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      {b.bracket}
                      {b.highlight ? ' (Sponsor Core)' : ''}
                    </span>
                    <span className="text-slate-700 dark:text-slate-200 tabular-nums font-medium">
                      {b.count.toLocaleString()} ({b.percentage.toFixed(1)}%)
                    </span>
                  </div>
                  <div className="w-full h-2 bg-slate-100 dark:bg-[#0f172a] rounded-full overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all ${
                        b.highlight ? 'bg-[#4f46e5]' : 'bg-slate-400 dark:bg-slate-600'
                      }`}
                      style={{ width: `${Math.max(2, b.percentage)}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Card B: Gender Split */}
        <div className="bg-white dark:bg-[#131c31] border border-slate-200 dark:border-[rgba(148,163,184,0.14)] rounded-xl p-4">
          <div className="flex items-center justify-between mb-3">
            <div className="flex items-center gap-2">
              <Activity className="w-4 h-4 text-[#6366f1]" strokeWidth={1.75} />
              <h3 className="text-sm font-semibold text-slate-900 dark:text-[#f8fafc]">
                Gender Split
              </h3>
            </div>
            <span className="text-[11px] text-slate-400">Meta · YouTube · TikTok</span>
          </div>

          {demographics.gender_split.length === 0 ? (
            <p className="text-xs text-slate-400 py-6 text-center">
              No verified gender breakdown synced yet.
            </p>
          ) : (
            <div className="space-y-3">
              {demographics.gender_split.map((g, idx) => (
                <div key={g.label} className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium text-slate-700 dark:text-slate-200">{g.label}</span>
                    <span className="text-slate-600 dark:text-slate-300 tabular-nums font-medium">
                      {g.count.toLocaleString()} ({g.percentage.toFixed(1)}%)
                    </span>
                  </div>
                  <div className="w-full h-2 bg-slate-100 dark:bg-[#0f172a] rounded-full overflow-hidden">
                    <div
                      className={`h-full rounded-full ${idx === 0 ? 'bg-[#6366f1]' : 'bg-slate-500'}`}
                      style={{ width: `${Math.max(2, g.percentage)}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Card C: Top Cities & Countries */}
        <div className="bg-white dark:bg-[#131c31] border border-slate-200 dark:border-[rgba(148,163,184,0.14)] rounded-xl p-4">
          <div className="flex items-center justify-between mb-3">
            <div className="flex items-center gap-2">
              <Globe2 className="w-4 h-4 text-[#6366f1]" strokeWidth={1.75} />
              <h3 className="text-sm font-semibold text-slate-900 dark:text-[#f8fafc]">
                Top Cities &amp; Countries
              </h3>
            </div>
            <span className="text-[11px] text-slate-400">Follower Geography</span>
          </div>

          {demographics.top_locations.length === 0 ? (
            <p className="text-xs text-slate-400 py-6 text-center">
              No location breakdowns synced yet.
            </p>
          ) : (
            <div className="space-y-2.5">
              {demographics.top_locations.slice(0, 8).map((loc) => {
                const pct = Math.round(((Number(loc.count) || 0) / maxLocCount) * 100);
                return (
                  <div key={loc.label} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium text-slate-700 dark:text-slate-200 truncate pr-2">
                        {loc.label}
                      </span>
                      <span className="text-slate-500 dark:text-slate-300 tabular-nums shrink-0">
                        {Number(loc.count).toLocaleString()}
                      </span>
                    </div>
                    <div className="w-full h-1.5 bg-slate-100 dark:bg-[#0f172a] rounded-full overflow-hidden">
                      <div className="h-full bg-[#4f46e5] rounded-full" style={{ width: `${Math.max(4, pct)}%` }} />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Card D: LinkedIn B2B Audience (Industry, Job Function & Seniority) */}
        <div className="bg-white dark:bg-[#131c31] border border-slate-200 dark:border-[rgba(148,163,184,0.14)] rounded-xl p-4">
          <div className="flex items-center justify-between mb-3 gap-2">
            <div className="flex items-center gap-2">
              <Briefcase className="w-4 h-4 text-[#6366f1]" strokeWidth={1.75} />
              <h3 className="text-sm font-semibold text-slate-900 dark:text-[#f8fafc]">
                LinkedIn B2B Audience (Industry, Function &amp; Seniority)
              </h3>
            </div>
            <span className="text-[11px] text-slate-400 shrink-0">B2B Only (No Age API)</span>
          </div>

          {(demographics.b2b?.industries?.length || 0) === 0 &&
          (demographics.b2b?.seniorities?.length || 0) === 0 &&
          (demographics.b2b?.functions?.length || 0) === 0 ? (
            <p className="text-xs text-slate-400 py-6 text-center">
              Connect your owned LinkedIn Page as an Organization Admin to populate B2B industry, job function &amp; seniority demographics.
            </p>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 mb-2">
                  Top Industries
                </div>
                <div className="space-y-2">
                  {(demographics.b2b?.industries || []).slice(0, 5).map((item) => {
                    const pct = Math.round(((Number(item.count) || 0) / maxIndustryCount) * 100);
                    return (
                      <div key={item.label} className="space-y-1">
                        <div className="flex justify-between text-xs">
                          <span className="text-slate-700 dark:text-slate-200 truncate pr-2">{item.label}</span>
                          <span className="tabular-nums text-slate-400">{item.count.toLocaleString()}</span>
                        </div>
                        <div className="w-full h-1.5 bg-slate-100 dark:bg-[#0f172a] rounded-full overflow-hidden">
                          <div className="h-full bg-[#6366f1] rounded-full" style={{ width: `${Math.max(4, pct)}%` }} />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              <div>
                <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 mb-2">
                  Job Functions
                </div>
                <div className="space-y-2">
                  {(demographics.b2b?.functions || []).slice(0, 5).map((item) => {
                    const pct = Math.round(((Number(item.count) || 0) / maxFunctionCount) * 100);
                    return (
                      <div key={item.label} className="space-y-1">
                        <div className="flex justify-between text-xs">
                          <span className="text-slate-700 dark:text-slate-200 truncate pr-2">{item.label}</span>
                          <span className="tabular-nums text-slate-400">{item.count.toLocaleString()}</span>
                        </div>
                        <div className="w-full h-1.5 bg-slate-100 dark:bg-[#0f172a] rounded-full overflow-hidden">
                          <div className="h-full bg-indigo-400 rounded-full" style={{ width: `${Math.max(4, pct)}%` }} />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              <div>
                <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 mb-2">
                  Seniority Levels
                </div>
                <div className="space-y-2">
                  {(demographics.b2b?.seniorities || []).slice(0, 5).map((item) => {
                    const pct = Math.round(((Number(item.count) || 0) / maxSeniorityCount) * 100);
                    return (
                      <div key={item.label} className="space-y-1">
                        <div className="flex justify-between text-xs">
                          <span className="text-slate-700 dark:text-slate-200 truncate pr-2">{item.label}</span>
                          <span className="tabular-nums text-slate-400">{item.count.toLocaleString()}</span>
                        </div>
                        <div className="w-full h-1.5 bg-slate-100 dark:bg-[#0f172a] rounded-full overflow-hidden">
                          <div className="h-full bg-slate-500 rounded-full" style={{ width: `${Math.max(4, pct)}%` }} />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* 4. Per-Channel Snapshot Table */}
      <div className="bg-white dark:bg-[#131c31] border border-slate-200 dark:border-[rgba(148,163,184,0.14)] rounded-xl overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-200 dark:border-[rgba(148,163,184,0.14)] flex items-center justify-between">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            Channel Performance Breakdown
          </h3>
          <span className="text-[11px] text-slate-400 tabular-nums">
            {snapshots.length} synced channel snapshot{snapshots.length === 1 ? '' : 's'}
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-slate-200 dark:border-[rgba(148,163,184,0.14)] text-[11px] text-slate-500 dark:text-slate-400 bg-slate-50 dark:bg-[#0f172a]">
                <th className="py-2.5 px-4 font-semibold">Platform</th>
                <th className="py-2.5 px-4 font-semibold">Owned Account</th>
                <th className="py-2.5 px-4 font-semibold text-right">Followers</th>
                <th className="py-2.5 px-4 font-semibold text-right">30D Impressions</th>
                <th className="py-2.5 px-4 font-semibold text-right">Reach</th>
                <th className="py-2.5 px-4 font-semibold text-right">Engagements</th>
                <th className="py-2.5 px-4 font-semibold text-right">Eng. Rate</th>
                <th className="py-2.5 px-4 font-semibold text-right">35–44 Audience</th>
                <th className="py-2.5 px-4 font-semibold text-right">Snapshot Date</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-[rgba(148,163,184,0.1)]">
              {snapshots.length === 0 ? (
                <tr>
                  <td colSpan={9} className="py-8 px-4 text-center text-slate-400">
                    No first-party snapshots stored yet. Connect a channel above and click Sync Connected Channels.
                  </td>
                </tr>
              ) : (
                snapshots.map((s) => (
                  <tr key={s.platform} className="hover:bg-slate-50 dark:hover:bg-[#1e293b]/50">
                    <td className="py-2.5 px-4 font-medium text-slate-900 dark:text-[#f8fafc]">{s.label}</td>
                    <td className="py-2.5 px-4 text-slate-600 dark:text-slate-300">{s.account_name || '—'}</td>
                    <td className="py-2.5 px-4 text-right tabular-nums">{Number(s.followers || 0).toLocaleString()}</td>
                    <td className="py-2.5 px-4 text-right tabular-nums">{Number(s.impressions || 0).toLocaleString()}</td>
                    <td className="py-2.5 px-4 text-right tabular-nums">{Number(s.reach || 0).toLocaleString()}</td>
                    <td className="py-2.5 px-4 text-right tabular-nums">{Number(s.engagements || 0).toLocaleString()}</td>
                    <td className="py-2.5 px-4 text-right tabular-nums">{Number(s.engagement_rate || 0).toFixed(2)}%</td>
                    <td className="py-2.5 px-4 text-right tabular-nums font-medium text-indigo-600 dark:text-indigo-300">
                      {Number(s.age_35_44_count || 0).toLocaleString()}
                    </td>
                    <td className="py-2.5 px-4 text-right tabular-nums text-slate-400">{s.snapshot_date}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
