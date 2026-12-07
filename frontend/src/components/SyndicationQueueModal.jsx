import React, { useState, useEffect } from 'react';
import {
  Smartphone,
  Loader2,
  RefreshCw,
  X,
  Info,
  Inbox,
  AtSign,
  MessageSquare,
  Video,
  Copy,
  Check,
  ChevronDown,
  ChevronUp,
  ExternalLink
} from 'lucide-react';

export default function SyndicationQueueModal({ isOpen, onClose }) {
  const [queue, setQueue] = useState([]);
  const [loading, setLoading] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [copiedKey, setCopiedKey] = useState(null);
  const [statusMsg, setStatusMsg] = useState(null);
  const [showAdminSetup, setShowAdminSetup] = useState(false);

  const fetchQueue = async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/syndication/queue');
      const data = await res.json();
      if (data.success) {
        setQueue(data.queue || []);
      }
    } catch (err) {
      console.error('Failed to load syndication queue:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (isOpen) {
      fetchQueue();
    }
  }, [isOpen]);

  const handleSync = async () => {
    setSyncing(true);
    setStatusMsg('Checking for accepted Instagram collaborations and preparing captions...');
    try {
      const res = await fetch('/api/syndication/sync', { method: 'POST' });
      const data = await res.json();
      if (data.success) {
        setStatusMsg(`Synced successfully! ${data.addedCount} new collaborator post(s) ready.`);
        await fetchQueue();
        setTimeout(() => setStatusMsg(null), 5000);
      } else {
        alert('Sync error: ' + (data.error || 'Failed to sync'));
        setStatusMsg(null);
      }
    } catch (err) {
      alert('Network error syncing media: ' + err.message);
      setStatusMsg(null);
    } finally {
      setSyncing(false);
    }
  };

  const handleCopy = async (text, key) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(null), 2500);
    } catch (err) {
      alert('Failed to copy text: ' + err.message);
    }
  };

  const handleUpdateStatus = async (id, status) => {
    try {
      await fetch(`/api/syndication/${id}/status`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status })
      });
      await fetchQueue();
    } catch (err) {
      console.error('Failed to update status:', err);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 md:p-6 bg-slate-950/70 backdrop-blur-xs animate-fadeIn">
      <div className="bg-white dark:bg-[#131c31] rounded-2xl shadow-2xl max-w-5xl w-full border border-slate-200 dark:border-[rgba(148,163,184,0.18)] flex flex-col max-h-[92vh] overflow-hidden">
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-200 dark:border-[rgba(148,163,184,0.14)] flex items-center justify-between gap-4 bg-slate-50 dark:bg-[#0f172a]">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-lg bg-slate-100 dark:bg-[#162033] border border-slate-200 dark:border-[rgba(148,163,184,0.18)] text-slate-600 dark:text-slate-300 flex items-center justify-center shrink-0">
              <Smartphone className="w-4 h-4" strokeWidth={1.75} />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-900 dark:text-[#f8fafc] tracking-tight">
                Instagram Collaborator Syndication Queue
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Automatically pulls accepted Instagram collab reels and prepares captions for TikTok, YouTube Shorts, X, and Threads.
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              onClick={handleSync}
              disabled={syncing}
              className="px-3.5 py-1.5 bg-[#4f46e5] hover:bg-[#4338ca] disabled:opacity-50 text-white rounded-lg text-xs font-semibold transition-colors flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              {syncing ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" strokeWidth={1.75} />
              ) : (
                <RefreshCw className="w-3.5 h-3.5" strokeWidth={1.75} />
              )}
              <span>{syncing ? 'Checking Collabs...' : 'Check for New Collabs'}</span>
            </button>
            <button
              onClick={onClose}
              className="p-1.5 text-slate-400 hover:text-slate-600 dark:hover:text-white rounded-lg hover:bg-slate-100 dark:hover:bg-[#1e293b] transition-colors cursor-pointer"
              aria-label="Close modal"
            >
              <X className="w-4 h-4" strokeWidth={1.75} />
            </button>
          </div>
        </div>

        {/* Status Notification */}
        {statusMsg && (
          <div className="px-6 py-2 bg-indigo-50 dark:bg-[rgba(99,102,241,0.16)] border-b border-indigo-200 dark:border-[#6366f1]/30 text-indigo-800 dark:text-indigo-200 text-xs font-medium flex items-center justify-between">
            <span>{statusMsg}</span>
            <button
              onClick={() => setStatusMsg(null)}
              className="text-slate-400 hover:text-slate-700 dark:hover:text-white ml-4 cursor-pointer"
              aria-label="Dismiss message"
            >
              <X className="w-3.5 h-3.5" strokeWidth={1.75} />
            </button>
          </div>
        )}

        {/* Layperson Status Bar + Collapsible Connection Setup (Admin) Accordion */}
        <div className="px-6 py-2.5 bg-slate-100/80 dark:bg-[#0f172a]/70 border-b border-slate-200 dark:border-[rgba(148,163,184,0.14)] text-xs">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-slate-600 dark:text-slate-300">
              <Info className="w-3.5 h-3.5 text-slate-400 shrink-0" strokeWidth={1.75} />
              <span>
                {queue.length > 0
                  ? 'Collaborator account connected — new accepted collab reels appear below.'
                  : 'Instagram not connected yet — open Connection Setup to link your account.'}
              </span>
            </div>

            <div className="flex items-center gap-3">
              <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400 whitespace-nowrap tabular-nums">
                Queue items: {queue.length}
              </span>
              <button
                type="button"
                onClick={() => setShowAdminSetup(prev => !prev)}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-medium bg-white dark:bg-[#162033] text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-[rgba(148,163,184,0.18)] hover:bg-slate-50 dark:hover:bg-[#1c2940] cursor-pointer"
              >
                <span>Connection Setup (Admin)</span>
                {showAdminSetup ? (
                  <ChevronUp className="w-3 h-3 text-slate-400" strokeWidth={1.75} />
                ) : (
                  <ChevronDown className="w-3 h-3 text-slate-400" strokeWidth={1.75} />
                )}
              </button>
            </div>
          </div>

          {showAdminSetup && (
            <div className="mt-2.5 pt-2.5 border-t border-slate-200 dark:border-[rgba(148,163,184,0.12)] text-slate-600 dark:text-slate-400 text-[11px] leading-relaxed">
              Configure <code className="bg-white dark:bg-[#131c31] px-1.5 py-0.5 rounded border border-slate-300 dark:border-[rgba(148,163,184,0.2)] font-mono">META_ACCESS_TOKEN</code> and{' '}
              <code className="bg-white dark:bg-[#131c31] px-1.5 py-0.5 rounded border border-slate-300 dark:border-[rgba(148,163,184,0.2)] font-mono">INSTAGRAM_USER_ID</code> in{' '}
              <code className="bg-white dark:bg-[#131c31] px-1.5 py-0.5 rounded border border-slate-300 dark:border-[rgba(148,163,184,0.2)] font-mono">backend/.env</code> for automatic Meta Graph API / webhook cross-posting.
            </div>
          )}
        </div>

        {/* Queue List Content */}
        <div className="flex-1 overflow-y-auto p-6 space-y-5 custom-scrollbar">
          {loading ? (
            <div className="text-center py-16 text-slate-400 text-sm">
              Loading collaborator queue...
            </div>
          ) : queue.length === 0 ? (
            <div className="text-center py-16 flex flex-col items-center">
              <div className="w-11 h-11 rounded-xl bg-slate-100 dark:bg-[#0f172a] border border-slate-200 dark:border-[rgba(148,163,184,0.14)] flex items-center justify-center mb-3 text-slate-400">
                <Inbox className="w-5 h-5" strokeWidth={1.75} />
              </div>
              <h3 className="text-sm font-semibold text-slate-800 dark:text-[#f8fafc]">
                No collaborator reels in queue yet
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 max-w-md mx-auto">
                Click <strong className="text-slate-700 dark:text-slate-200">&quot;Check for New Collabs&quot;</strong> above to pull accepted Instagram collaborations and prepare captions.
              </p>
            </div>
          ) : (
            queue.map(item => (
              <div
                key={item.id}
                className="bg-white dark:bg-[#0f172a] border border-slate-200 dark:border-[rgba(148,163,184,0.14)] rounded-xl p-5 flex flex-col gap-4"
              >
                {/* Header Row */}
                <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100 dark:border-[rgba(148,163,184,0.12)]">
                  <div className="flex items-center gap-2">
                    <span className="font-semibold text-slate-900 dark:text-[#f8fafc] text-sm">
                      {item.creator_name}
                    </span>
                    <a
                      href={item.video_url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-xs font-medium text-indigo-600 dark:text-indigo-400 hover:underline"
                    >
                      <span>@{item.creator_handle}</span>
                      <ExternalLink className="w-3 h-3" strokeWidth={1.75} />
                    </a>
                    <span className="px-2 py-0.5 rounded-md text-[11px] font-medium bg-indigo-50 text-indigo-700 dark:bg-[rgba(99,102,241,0.16)] dark:text-indigo-200 border border-indigo-200 dark:border-[rgba(99,102,241,0.3)]">
                      {item.channel_name || `${item.world_name} Channel`}
                    </span>
                  </div>

                  <div className="flex items-center gap-2">
                    <span
                      className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md text-[11px] font-medium capitalize border ${
                        item.syndication_status === 'published'
                          ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/25'
                          : 'bg-amber-500/10 text-amber-700 dark:text-amber-300 border-amber-500/25'
                      }`}
                    >
                      <span
                        className={`w-1.5 h-1.5 rounded-full ${
                          item.syndication_status === 'published' ? 'bg-emerald-400' : 'bg-amber-400'
                        }`}
                      ></span>
                      {item.syndication_status}
                    </span>
                    {item.syndication_status !== 'published' ? (
                      <button
                        onClick={() => handleUpdateStatus(item.id, 'published')}
                        className="px-2.5 py-1 text-[11px] font-medium bg-slate-100 hover:bg-slate-200 dark:bg-[#162033] dark:hover:bg-[#1c2940] text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-[rgba(148,163,184,0.18)] rounded-md transition-colors cursor-pointer"
                      >
                        Mark Published
                      </button>
                    ) : (
                      <button
                        onClick={() => handleUpdateStatus(item.id, 'queued')}
                        className="px-2.5 py-1 text-[11px] font-medium bg-slate-100 hover:bg-slate-200 dark:bg-[#162033] dark:hover:bg-[#1c2940] text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-[rgba(148,163,184,0.18)] rounded-md transition-colors cursor-pointer"
                      >
                        Re-queue
                      </button>
                    )}
                  </div>
                </div>

                {/* Original Caption */}
                {item.original_caption && (
                  <div className="text-xs text-slate-600 dark:text-slate-400 bg-slate-50 dark:bg-[#131c31] p-2.5 rounded-lg border border-slate-100 dark:border-[rgba(148,163,184,0.12)]">
                    <strong className="text-slate-700 dark:text-slate-300 font-medium">Original Instagram Caption:</strong> &quot;{item.original_caption}&quot;
                  </div>
                )}

                {/* 3 Adapted Captions Grid */}
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                  {/* Threads Column */}
                  <div className="bg-slate-50 dark:bg-[#131c31] p-3.5 rounded-xl border border-slate-200 dark:border-[rgba(148,163,184,0.14)] flex flex-col justify-between">
                    <div>
                      <div className="flex items-center justify-between mb-2">
                        <span className="text-[11px] font-semibold text-slate-800 dark:text-slate-200 uppercase tracking-wider flex items-center gap-1.5">
                          <AtSign className="w-3.5 h-3.5 text-slate-400" strokeWidth={1.75} />
                          <span>Threads</span>
                        </span>
                        <span className="text-[10px] text-slate-400 font-mono tabular-nums">
                          {item.caption_threads?.length || 0}/500 chars
                        </span>
                      </div>
                      <p className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed whitespace-pre-wrap">
                        {item.caption_threads}
                      </p>
                    </div>
                    <button
                      onClick={() => handleCopy(item.caption_threads, `threads-${item.id}`)}
                      className="mt-3 w-full py-1.5 bg-white dark:bg-[#162033] hover:bg-slate-100 dark:hover:bg-[#1c2940] text-slate-700 dark:text-[#e2e8f0] text-xs font-medium rounded-lg border border-slate-200 dark:border-[rgba(148,163,184,0.2)] transition-colors cursor-pointer flex items-center justify-center gap-1.5"
                    >
                      {copiedKey === `threads-${item.id}` ? (
                        <Check className="w-3.5 h-3.5 text-emerald-400" strokeWidth={1.75} />
                      ) : (
                        <Copy className="w-3.5 h-3.5 text-slate-400" strokeWidth={1.75} />
                      )}
                      <span>{copiedKey === `threads-${item.id}` ? 'Copied Threads' : 'Copy Threads'}</span>
                    </button>
                  </div>

                  {/* X / Twitter Column */}
                  <div className="bg-slate-50 dark:bg-[#131c31] p-3.5 rounded-xl border border-slate-200 dark:border-[rgba(148,163,184,0.14)] flex flex-col justify-between">
                    <div>
                      <div className="flex items-center justify-between mb-2">
                        <span className="text-[11px] font-semibold text-slate-800 dark:text-slate-200 uppercase tracking-wider flex items-center gap-1.5">
                          <MessageSquare className="w-3.5 h-3.5 text-slate-400" strokeWidth={1.75} />
                          <span>X (Twitter)</span>
                        </span>
                        <span className="text-[10px] text-slate-400 font-mono tabular-nums">
                          {item.caption_x?.length || 0}/280 chars
                        </span>
                      </div>
                      <p className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed whitespace-pre-wrap">
                        {item.caption_x}
                      </p>
                    </div>
                    <button
                      onClick={() => handleCopy(item.caption_x, `x-${item.id}`)}
                      className="mt-3 w-full py-1.5 bg-white dark:bg-[#162033] hover:bg-slate-100 dark:hover:bg-[#1c2940] text-slate-700 dark:text-[#e2e8f0] text-xs font-medium rounded-lg border border-slate-200 dark:border-[rgba(148,163,184,0.2)] transition-colors cursor-pointer flex items-center justify-center gap-1.5"
                    >
                      {copiedKey === `x-${item.id}` ? (
                        <Check className="w-3.5 h-3.5 text-emerald-400" strokeWidth={1.75} />
                      ) : (
                        <Copy className="w-3.5 h-3.5 text-slate-400" strokeWidth={1.75} />
                      )}
                      <span>{copiedKey === `x-${item.id}` ? 'Copied X' : 'Copy X'}</span>
                    </button>
                  </div>

                  {/* YouTube Shorts Column */}
                  <div className="bg-slate-50 dark:bg-[#131c31] p-3.5 rounded-xl border border-slate-200 dark:border-[rgba(148,163,184,0.14)] flex flex-col justify-between">
                    <div>
                      <div className="flex items-center justify-between mb-2">
                        <span className="text-[11px] font-semibold text-slate-800 dark:text-slate-200 uppercase tracking-wider flex items-center gap-1.5">
                          <Video className="w-3.5 h-3.5 text-slate-400" strokeWidth={1.75} />
                          <span>YouTube #Shorts</span>
                        </span>
                        <span className="text-[10px] text-slate-400 font-mono tabular-nums">
                          {item.caption_youtube_shorts?.length || 0} chars
                        </span>
                      </div>
                      <p className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed whitespace-pre-wrap">
                        {item.caption_youtube_shorts}
                      </p>
                    </div>
                    <button
                      onClick={() => handleCopy(item.caption_youtube_shorts, `shorts-${item.id}`)}
                      className="mt-3 w-full py-1.5 bg-white dark:bg-[#162033] hover:bg-slate-100 dark:hover:bg-[#1c2940] text-slate-700 dark:text-[#e2e8f0] text-xs font-medium rounded-lg border border-slate-200 dark:border-[rgba(148,163,184,0.2)] transition-colors cursor-pointer flex items-center justify-center gap-1.5"
                    >
                      {copiedKey === `shorts-${item.id}` ? (
                        <Check className="w-3.5 h-3.5 text-emerald-400" strokeWidth={1.75} />
                      ) : (
                        <Copy className="w-3.5 h-3.5 text-slate-400" strokeWidth={1.75} />
                      )}
                      <span>{copiedKey === `shorts-${item.id}` ? 'Copied Shorts' : 'Copy Shorts'}</span>
                    </button>
                  </div>
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
