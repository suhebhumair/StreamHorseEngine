import React, { useState, useEffect } from 'react';
import { Search, Loader2, X, Check, ExternalLink, Plus } from 'lucide-react';
import { WORLD_ORDER } from '../statusLabels';

const PLATFORM_OPTIONS = [
  { id: 'instagram', label: 'Instagram (Priority)' },
  { id: 'tiktok', label: 'TikTok (Priority)' },
  { id: 'youtube', label: 'YouTube' }
];

function formatPlatformName(plat) {
  const key = String(plat || '').toLowerCase();
  if (key === 'tiktok') return 'TikTok';
  if (key === 'instagram') return 'Instagram';
  if (key === 'youtube') return 'YouTube';
  if (key === 'facebook') return 'Facebook';
  if (key === 'twitter' || key === 'x') return 'X';
  return plat ? plat.charAt(0).toUpperCase() + plat.slice(1).toLowerCase() : 'Platform';
}

function formatNumber(n) {
  const num = Number(n || 0);
  if (num >= 1_000_000) return `${(num / 1_000_000).toFixed(1)}M`;
  if (num >= 1_000) return `${(num / 1_000).toFixed(1)}K`;
  return num.toLocaleString();
}

export default function DiscoverCreatorsModal({ isOpen, onClose, onApproved }) {
  const [keywords, setKeywords] = useState('');
  const [world, setWorld] = useState('all');
  const [minFollowers, setMinFollowers] = useState('5000');
  const [selectedPlatforms, setSelectedPlatforms] = useState(['instagram', 'tiktok', 'youtube']);
  const [statusFilter, setStatusFilter] = useState('pending_review');
  const [candidates, setCandidates] = useState([]);
  const [counts, setCounts] = useState({ total: 0, pending: 0, approved: 0, dismissed: 0 });
  const [lastSummary, setLastSummary] = useState(null);
  const [loading, setLoading] = useState(false);
  const [searching, setSearching] = useState(false);
  const [actingId, setActingId] = useState(null);
  const [errorMsg, setErrorMsg] = useState(null);

  const loadCandidates = async (filter = statusFilter) => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await fetch(`/api/discover/creators?status=${encodeURIComponent(filter)}`);
      const data = await res.json();
      if (data.status === 'success') {
        setCandidates(data.candidates || []);
        setCounts(data.counts || { total: 0, pending: 0, approved: 0, dismissed: 0 });
      } else {
        setErrorMsg(data.error || 'Failed to load Discovery Review Report.');
      }
    } catch (err) {
      setErrorMsg(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (isOpen) {
      loadCandidates(statusFilter);
    }
  }, [isOpen, statusFilter]);

  if (!isOpen) return null;

  const togglePlatform = (plat) => {
    setSelectedPlatforms((prev) => {
      if (prev.includes(plat)) {
        return prev.length === 1 ? prev : prev.filter((p) => p !== plat);
      }
      return [...prev, plat];
    });
  };

  const handleRunDiscovery = async (e) => {
    e?.preventDefault();
    setSearching(true);
    setErrorMsg(null);
    try {
      const res = await fetch('/api/discover/creators', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          keywords: keywords.trim(),
          world,
          minFollowers: Number(minFollowers) || 500,
          platforms: selectedPlatforms
        })
      });
      const data = await res.json();
      if (data.status === 'success') {
        setLastSummary({
          scanned: data.scanned || 0,
          excludedDuplicates: data.excludedDuplicates || 0,
          stagedNew: data.stagedNew || 0
        });
        setStatusFilter('pending_review');
        await loadCandidates('pending_review');
      } else {
        setErrorMsg(data.error || 'Discovery search failed.');
      }
    } catch (err) {
      setErrorMsg(err.message);
    } finally {
      setSearching(false);
    }
  };

  const handleApprove = async (id) => {
    setActingId(id);
    setErrorMsg(null);
    try {
      const res = await fetch(`/api/discover/creators/${id}/approve`, { method: 'POST' });
      const data = await res.json();
      if (data.status === 'success') {
        await loadCandidates(statusFilter);
        if (onApproved) onApproved(data);
      } else {
        setErrorMsg(data.error || 'Approval failed.');
      }
    } catch (err) {
      setErrorMsg(err.message);
    } finally {
      setActingId(null);
    }
  };

  const handleDismiss = async (id) => {
    setActingId(id);
    setErrorMsg(null);
    try {
      const res = await fetch(`/api/discover/creators/${id}/dismiss`, { method: 'POST' });
      const data = await res.json();
      if (data.status === 'success') {
        await loadCandidates(statusFilter);
      } else {
        setErrorMsg(data.error || 'Dismiss failed.');
      }
    } catch (err) {
      setErrorMsg(err.message);
    } finally {
      setActingId(null);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-white dark:bg-[#131c31] border border-slate-200 dark:border-[rgba(148,163,184,0.18)] rounded-2xl shadow-2xl w-full max-w-5xl max-h-[90vh] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-200 dark:border-[rgba(148,163,184,0.14)] flex items-center justify-between bg-slate-50 dark:bg-[#0f172a]">
          <div>
            <h2 className="text-base font-bold text-slate-900 dark:text-[#f8fafc] flex items-center gap-2">
              <Search className="w-4 h-4 text-slate-400" strokeWidth={1.75} />
              <span>Discover New Creators — Multi-Platform Review Report</span>
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Searches Instagram, TikTok, and YouTube (prioritizing IG &amp; TikTok), checks for duplicates against CRM records, and stages candidates for approval.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-slate-400 hover:text-slate-700 dark:hover:text-white p-1.5 rounded-lg hover:bg-slate-200/60 dark:hover:bg-[#1e293b] cursor-pointer"
            aria-label="Close modal"
          >
            <X className="w-4 h-4" strokeWidth={1.75} />
          </button>
        </div>

        {/* Discovery Controls */}
        <form
          onSubmit={handleRunDiscovery}
          className="p-4 border-b border-slate-200 dark:border-[rgba(148,163,184,0.14)] bg-white dark:bg-[#131c31] space-y-3"
        >
          <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
            <div className="md:col-span-2">
              <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1">
                Niche / Channel Keywords
              </label>
              <input
                type="text"
                value={keywords}
                onChange={(e) => setKeywords(e.target.value)}
                placeholder="e.g. Train Channel, dressage, mustang, ranch..."
                className="w-full px-3 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-[rgba(148,163,184,0.18)] bg-slate-50 dark:bg-[#0f172a] text-slate-900 dark:text-[#f8fafc] focus:outline-none focus:ring-1 focus:ring-[#6366f1]"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1">
                StreamHorse World
              </label>
              <select
                value={world}
                onChange={(e) => setWorld(e.target.value)}
                className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-[rgba(148,163,184,0.18)] bg-slate-50 dark:bg-[#0f172a] text-slate-900 dark:text-[#f8fafc] focus:outline-none focus:ring-1 focus:ring-[#6366f1]"
              >
                <option value="all">All StreamHorse Worlds</option>
                {WORLD_ORDER.map((w) => (
                  <option key={w} value={w}>
                    {w} Channel
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1">
                Min Followers
              </label>
              <select
                value={minFollowers}
                onChange={(e) => setMinFollowers(e.target.value)}
                className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-[rgba(148,163,184,0.18)] bg-slate-50 dark:bg-[#0f172a] text-slate-900 dark:text-[#f8fafc] focus:outline-none focus:ring-1 focus:ring-[#6366f1]"
              >
                <option value="500">500+</option>
                <option value="5000">5,000+</option>
                <option value="10000">10,000+</option>
                <option value="25000">25,000+</option>
                <option value="100000">100,000+</option>
              </select>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Platforms:
              </span>
              {PLATFORM_OPTIONS.map((p) => {
                const active = selectedPlatforms.includes(p.id);
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => togglePlatform(p.id)}
                    className={`px-2.5 py-1 rounded-md text-xs font-medium border transition-colors cursor-pointer inline-flex items-center gap-1.5 ${
                      active
                        ? 'bg-indigo-50 text-indigo-950 border-indigo-500 dark:bg-[rgba(99,102,241,0.16)] dark:text-[#f8fafc] dark:border-[#6366f1]'
                        : 'bg-slate-100 dark:bg-[#0f172a] text-slate-500 dark:text-slate-400 border-slate-200 dark:border-[rgba(148,163,184,0.14)]'
                    }`}
                  >
                    {active && <Check className="w-3 h-3 text-indigo-500 dark:text-indigo-400" strokeWidth={1.75} />}
                    <span>{p.label}</span>
                  </button>
                );
              })}
            </div>

            <button
              type="submit"
              disabled={searching}
              className="px-3.5 py-1.5 bg-[#4f46e5] hover:bg-[#4338ca] disabled:opacity-50 text-white rounded-lg text-xs font-semibold transition-colors cursor-pointer flex items-center gap-1.5"
            >
              {searching ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" strokeWidth={1.75} />
              ) : (
                <Search className="w-3.5 h-3.5" strokeWidth={1.75} />
              )}
              <span>{searching ? 'Scanning IG / TikTok / YT...' : 'Run Discovery Scan'}</span>
            </button>
          </div>
        </form>

        {/* Summary & Filter Tabs */}
        <div className="px-5 py-2.5 bg-slate-50 dark:bg-[#0f172a]/80 border-b border-slate-200 dark:border-[rgba(148,163,184,0.14)] flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-1.5">
            {[
              { id: 'pending_review', label: `Pending Review (${counts.pending || 0})` },
              { id: 'approved', label: `Approved (${counts.approved || 0})` },
              { id: 'dismissed', label: `Dismissed (${counts.dismissed || 0})` },
              { id: 'all', label: `All (${counts.total || 0})` }
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setStatusFilter(tab.id)}
                className={`px-3 py-1 rounded-md text-xs font-medium cursor-pointer transition-colors border tabular-nums ${
                  statusFilter === tab.id
                    ? 'bg-slate-900 text-white border-slate-900 dark:bg-[rgba(99,102,241,0.16)] dark:text-[#f8fafc] dark:border-[#6366f1]'
                    : 'text-slate-600 dark:text-slate-400 border-transparent hover:bg-slate-200/70 dark:hover:bg-[#1e293b]'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {lastSummary && (
            <div className="text-xs text-emerald-700 dark:text-emerald-300 font-medium tabular-nums">
              Scanned {lastSummary.scanned} · Excluded {lastSummary.excludedDuplicates} existing CRM · Staged {lastSummary.stagedNew} new
            </div>
          )}
        </div>

        {errorMsg && (
          <div className="mx-5 mt-3 p-2.5 rounded-lg bg-rose-50 dark:bg-rose-500/10 border border-rose-200 dark:border-rose-500/25 text-xs text-rose-700 dark:text-rose-300">
            {errorMsg}
          </div>
        )}

        {/* Discovery Review Report Table */}
        <div className="flex-1 overflow-y-auto p-4 custom-scrollbar">
          {loading ? (
            <div className="py-12 text-center text-sm text-slate-400">Loading Discovery Review Report...</div>
          ) : candidates.length === 0 ? (
            <div className="py-12 text-center text-sm text-slate-400">
              No candidates in this view. Click <strong className="text-slate-700 dark:text-slate-200">Run Discovery Scan</strong> above to find new non-CRM creators.
            </div>
          ) : (
            <div className="overflow-x-auto border border-slate-200 dark:border-[rgba(148,163,184,0.14)] rounded-xl">
              <table className="w-full text-left border-collapse text-xs">
                <thead className="bg-slate-50 dark:bg-[#0f172a] text-slate-500 dark:text-slate-400 uppercase text-[11px] font-semibold tracking-wider border-b border-slate-200 dark:border-[rgba(148,163,184,0.14)]">
                  <tr>
                    <th className="py-2.5 px-3">Creator / Handle</th>
                    <th className="py-2.5 px-3">Platforms</th>
                    <th className="py-2.5 px-3 text-right">Followers</th>
                    <th className="py-2.5 px-3">Suggested World</th>
                    <th className="py-2.5 px-3">Profile Link</th>
                    <th className="py-2.5 px-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-[rgba(148,163,184,0.1)]">
                  {candidates.map((c) => {
                    const platformItems =
                      c.platforms && c.platforms.length > 0
                        ? c.platforms
                        : [
                            {
                              platform: c.primary_platform,
                              handle: c.handle,
                              followers: c.followers,
                              profile_url: c.profile_url
                            }
                          ];
                    const cleanPrimaryPlatform = formatPlatformName(c.primary_platform);

                    return (
                      <tr key={c.id} className="hover:bg-slate-50/80 dark:hover:bg-[#1e293b]/40 transition-colors">
                        <td className="py-2.5 px-3">
                          <div className="font-semibold text-slate-900 dark:text-[#f8fafc]">{c.name}</div>
                          <div className="text-slate-500 dark:text-slate-400">
                            @{String(c.handle || '').replace(/^@/, '').toLowerCase()}
                          </div>
                          {c.bio && (
                            <div className="text-[11px] text-slate-400 dark:text-slate-500 line-clamp-1 max-w-xs mt-0.5">
                              {c.bio}
                            </div>
                          )}
                        </td>
                        <td className="py-2.5 px-3">
                          <div className="flex flex-wrap gap-1.5">
                            {platformItems.map((p, idx) => (
                              <span
                                key={`${p.platform}-${idx}`}
                                className="inline-flex items-center whitespace-nowrap px-2 py-0.5 rounded-md text-[11px] font-medium bg-slate-100 dark:bg-[#0f172a] text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-[rgba(148,163,184,0.16)]"
                              >
                                {formatPlatformName(p.platform)} · @{String(p.handle || '').replace(/^@/, '').toLowerCase()}
                              </span>
                            ))}
                          </div>
                        </td>
                        <td className="py-2.5 px-3 text-right font-semibold text-slate-900 dark:text-[#f8fafc] tabular-nums">
                          {formatNumber(c.followers)}
                        </td>
                        <td className="py-2.5 px-3">
                          <span className="inline-flex items-center whitespace-nowrap px-2.5 py-0.5 rounded-md text-xs font-medium bg-indigo-50 dark:bg-[rgba(99,102,241,0.16)] text-indigo-700 dark:text-indigo-200 border border-indigo-200 dark:border-[rgba(99,102,241,0.35)]">
                            {c.world_name} Channel
                          </span>
                        </td>
                        <td className="py-2.5 px-3">
                          {c.profile_url ? (
                            <a
                              href={c.profile_url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 whitespace-nowrap text-indigo-600 dark:text-indigo-400 hover:underline font-medium"
                            >
                              <span>Open {cleanPrimaryPlatform}</span>
                              <ExternalLink className="w-3 h-3 shrink-0" strokeWidth={1.75} />
                            </a>
                          ) : (
                            '—'
                          )}
                        </td>
                        <td className="py-2.5 px-3 text-right">
                          {c.status === 'pending_review' ? (
                            <div className="inline-flex items-center gap-1.5 whitespace-nowrap">
                              <button
                                type="button"
                                disabled={actingId === c.id}
                                onClick={() => handleApprove(c.id)}
                                className="inline-flex items-center gap-1 whitespace-nowrap px-2.5 py-1 bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30 rounded-md font-medium text-[11px] cursor-pointer disabled:opacity-50 transition-colors"
                              >
                                <Plus className="w-3 h-3" strokeWidth={1.75} />
                                <span>Approve</span>
                              </button>
                              <button
                                type="button"
                                disabled={actingId === c.id}
                                onClick={() => handleDismiss(c.id)}
                                className="inline-flex items-center whitespace-nowrap px-2 py-1 bg-slate-100 hover:bg-slate-200 dark:bg-[#162033] dark:hover:bg-[#1c2940] text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-[rgba(148,163,184,0.18)] rounded-md font-medium text-[11px] cursor-pointer disabled:opacity-50 transition-colors"
                              >
                                Dismiss
                              </button>
                            </div>
                          ) : (
                            <span
                              className={`inline-flex items-center whitespace-nowrap px-2 py-0.5 rounded-md text-[11px] font-medium capitalize border ${
                                c.status === 'approved'
                                  ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/25'
                                  : 'bg-slate-100 text-slate-500 dark:bg-[#0f172a] dark:text-slate-400 border-slate-200 dark:border-[rgba(148,163,184,0.14)]'
                              }`}
                            >
                              {c.status}
                            </span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
