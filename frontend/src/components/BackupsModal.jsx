import React, { useState, useEffect } from 'react';
import {
  Database,
  X,
  Loader2,
  Zap,
  Calendar,
  HardDrive,
  Users,
  Check,
  RefreshCw
} from 'lucide-react';

function formatBytes(bytes) {
  if (!bytes || bytes === 0) return '0 B';
  const k = 1024;
  const sizes = ['B', 'KB', 'MB', 'GB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return parseFloat((bytes / Math.pow(k, i)).toFixed(1)) + ' ' + sizes[i];
}

function formatDate(dateStr) {
  if (!dateStr) return '—';
  try {
    const d = new Date(dateStr);
    return d.toLocaleString(undefined, {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    });
  } catch {
    return dateStr;
  }
}

export default function BackupsModal({ isOpen, onClose }) {
  const [backups, setBackups] = useState([]);
  const [loading, setLoading] = useState(false);
  const [runningBackup, setRunningBackup] = useState(false);
  const [message, setMessage] = useState(null);

  // USB Database Merge State
  const [externalDbPath, setExternalDbPath] = useState('');
  const [merging, setMerging] = useState(false);
  const [mergeResult, setMergeResult] = useState(null);

  const fetchBackups = async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/backups');
      const data = await res.json();
      if (data.status === 'success') {
        setBackups(data.backups || []);
      }
    } catch (err) {
      console.error('Failed to fetch backups:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (isOpen) {
      fetchBackups();
      setMessage(null);
      setMergeResult(null);
    }
  }, [isOpen]);

  const handleRunBackup = async () => {
    setRunningBackup(true);
    setMessage(null);
    try {
      const res = await fetch('/api/backups/run', { method: 'POST' });
      const data = await res.json();
      if (data.status === 'success') {
        let msg = `Backup ${data.backupId} created successfully! (Database Dump + Raw Scraper JSON)`;
        if (data.pruned && data.pruned.length > 0) {
          msg += ` · Rolling retention pruned ${data.pruned.length} oldest backup(s).`;
        }
        setMessage({ type: 'success', text: msg });
        fetchBackups();
      } else {
        setMessage({ type: 'error', text: data.error || 'Backup failed' });
      }
    } catch (err) {
      setMessage({ type: 'error', text: 'Error triggering backup: ' + err.message });
    } finally {
      setRunningBackup(false);
    }
  };

  const handleMergeDb = async (e) => {
    e.preventDefault();
    if (!externalDbPath.trim()) {
      alert('Please enter the full file path to the external network.db');
      return;
    }
    setMerging(true);
    setMergeResult(null);
    try {
      const res = await fetch('/api/backups/merge-db', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ externalDbPath: externalDbPath.trim() })
      });
      const data = await res.json();
      if (data.status === 'success') {
        const s = data.stats || {};
        const backupId = data.snapshot_backup_id || s.preMergeBackupId || 'created';
        const merged = data.entities_merged ?? s.entitiesUpdated ?? 0;
        const inserted = data.entities_inserted ?? s.entitiesInserted ?? 0;
        const socials = data.accounts_merged ?? s.socialsInserted ?? 0;
        const locks = data.skipped_manual_locks ?? s.skippedManualLocks ?? 0;
        setMergeResult({
          type: 'success',
          text: `Merge complete! Snapshot taken: ${backupId}. Entities merged: ${merged}, new inserted: ${inserted}, social accounts added: ${socials}. Manual locks preserved: ${locks}.`
        });
        fetchBackups();
      } else {
        setMergeResult({ type: 'error', text: data.error || 'Merge failed' });
      }
    } catch (err) {
      setMergeResult({ type: 'error', text: 'Error during merge: ' + err.message });
    } finally {
      setMerging(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-xs animate-fadeIn">
      <div className="bg-white dark:bg-[#131c31] rounded-2xl shadow-2xl max-w-2xl w-full border border-slate-200 dark:border-[rgba(148,163,184,0.18)] flex flex-col max-h-[92vh] overflow-hidden">
        {/* Header */}
        <div className="p-5 border-b border-slate-100 dark:border-[rgba(148,163,184,0.14)] flex items-center justify-between bg-slate-50 dark:bg-[#0f172a]">
          <div>
            <div className="flex items-center gap-2">
              <Database className="w-4 h-4 text-slate-400" strokeWidth={1.75} />
              <h2 className="text-base font-bold text-slate-900 dark:text-[#f8fafc]">
                Cohort Automated Backups &amp; USB Sync
              </h2>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Weekly automated routine · Primary SQLite DB Dump &amp; Multi-Device Timestamp Merge
            </p>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-slate-600 dark:hover:text-white rounded-lg hover:bg-slate-100 dark:hover:bg-[#1e293b] transition-colors cursor-pointer"
            aria-label="Close backups modal"
          >
            <X className="w-4 h-4" strokeWidth={1.75} />
          </button>
        </div>

        {/* Policy Status Bar */}
        <div className="bg-slate-50 dark:bg-[#0f172a]/70 p-4 border-b border-slate-200 dark:border-[rgba(148,163,184,0.14)] text-xs flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-4 flex-wrap">
            <div>
              <span className="text-slate-400 font-medium">Rolling Retention:</span>{' '}
              <span className="font-semibold text-indigo-600 dark:text-indigo-400">Max 10 Backups</span>
            </div>
            <div>
              <span className="text-slate-400 font-medium">Automated Routine:</span>{' '}
              <span className="font-semibold text-slate-700 dark:text-slate-300">Weekly (Sundays 03:00)</span>
            </div>
            <div>
              <span className="text-slate-400 font-medium">Current Cohort:</span>{' '}
              <span className="font-semibold text-emerald-600 dark:text-emerald-400 tabular-nums">{backups.length} / 10 retained</span>
            </div>
          </div>
          <button
            onClick={handleRunBackup}
            disabled={runningBackup}
            className="px-3.5 py-1.5 bg-[#4f46e5] hover:bg-[#4338ca] disabled:opacity-50 text-white rounded-lg font-semibold transition-colors flex items-center gap-1.5 cursor-pointer text-xs"
          >
            {runningBackup ? (
              <>
                <Loader2 className="w-3.5 h-3.5 animate-spin" strokeWidth={1.75} />
                <span>Generating Dump...</span>
              </>
            ) : (
              <>
                <Zap className="w-3.5 h-3.5" strokeWidth={1.75} />
                <span>Run Backup Now</span>
              </>
            )}
          </button>
        </div>

        {/* Feedback message */}
        {message && (
          <div
            className={`p-3 text-xs border-b ${
              message.type === 'success'
                ? 'bg-emerald-50 dark:bg-emerald-500/10 border-emerald-200 dark:border-emerald-500/25 text-emerald-700 dark:text-emerald-300'
                : 'bg-rose-50 dark:bg-rose-500/10 border-rose-200 dark:border-rose-500/25 text-rose-700 dark:text-rose-300'
            }`}
          >
            {message.text}
          </div>
        )}

        {/* Scrollable Container with Backups List & USB Merge Form */}
        <div className="overflow-y-auto flex-1 divide-y divide-slate-100 dark:divide-[rgba(148,163,184,0.12)] custom-scrollbar">
          {/* Backups List */}
          <div className="p-6 divide-y divide-slate-100 dark:divide-[rgba(148,163,184,0.12)]">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400 mb-3">
              Retained Backup Archives ({backups.length}/10)
            </h3>
            {loading ? (
              <div className="py-8 text-center text-slate-400 text-xs">Loading backup archive...</div>
            ) : backups.length === 0 ? (
              <div className="py-8 text-center text-slate-400 text-xs">
                No backups generated yet. Click &quot;Run Backup Now&quot; to create the initial cohort dump.
              </div>
            ) : (
              backups.map((b, idx) => (
                <div key={b.name} className="py-3 first:pt-0 last:pb-0 flex items-center justify-between gap-4">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-semibold text-xs text-slate-800 dark:text-[#f8fafc] font-mono">
                        {b.name}
                      </span>
                      {idx === 0 && (
                        <span className="px-1.5 py-0.5 rounded text-[10px] font-semibold bg-indigo-50 text-indigo-700 dark:bg-[rgba(99,102,241,0.16)] dark:text-indigo-200 border border-indigo-200 dark:border-[rgba(99,102,241,0.3)]">
                          Latest
                        </span>
                      )}
                    </div>
                    <div className="text-[11px] text-slate-400 mt-0.5 flex items-center gap-3 tabular-nums">
                      <span className="inline-flex items-center gap-1">
                        <Calendar className="w-3 h-3" strokeWidth={1.75} />
                        {formatDate(b.createdAt)}
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <HardDrive className="w-3 h-3" strokeWidth={1.75} />
                        Total: {formatBytes(b.sizeBytes)}
                      </span>
                      {b.manifest?.rawScraperOutput?.entityCount && (
                        <span className="inline-flex items-center gap-1">
                          <Users className="w-3 h-3" strokeWidth={1.75} />
                          {b.manifest.rawScraperOutput.entityCount} entities
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-2 text-[11px]">
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md font-medium bg-slate-100 text-slate-700 border border-slate-200 dark:bg-[#0f172a] dark:text-slate-200 dark:border-[rgba(148,163,184,0.16)]">
                      <Check className="w-3 h-3 text-emerald-400" strokeWidth={1.75} />
                      DB Dump (.db)
                    </span>
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md font-medium bg-slate-100 text-slate-700 border border-slate-200 dark:bg-[#0f172a] dark:text-slate-200 dark:border-[rgba(148,163,184,0.16)]">
                      <Check className="w-3 h-3 text-indigo-400" strokeWidth={1.75} />
                      Scraper Archive (.json)
                    </span>
                  </div>
                </div>
              ))
            )}
          </div>

          {/* USB Database Merge Section */}
          <div className="p-6 bg-slate-50/50 dark:bg-[#0f172a]/40">
            <div className="flex items-center gap-2 mb-2">
              <RefreshCw className="w-4 h-4 text-slate-400" strokeWidth={1.75} />
              <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-700 dark:text-slate-200">
                Multi-Device USB Database Merge
              </h3>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 mb-4 leading-relaxed">
              If an intern or teammate edited records on another laptop or USB drive, enter the path to their{' '}
              <code className="bg-slate-200 dark:bg-[#1e293b] px-1 py-0.5 rounded font-mono">network.db</code>. The merge engine takes a pre-merge safety snapshot, applies newer timestamps (<code className="font-mono">updated_at</code>), and preserves all manual locks.
            </p>

            <form onSubmit={handleMergeDb} className="flex flex-col sm:flex-row gap-2">
              <input
                type="text"
                placeholder="e.g. E:\network.db or D:\backup\network.db"
                value={externalDbPath}
                onChange={(e) => setExternalDbPath(e.target.value)}
                className="flex-1 px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-[rgba(148,163,184,0.2)] bg-white dark:bg-[#0f172a] text-slate-900 dark:text-white font-mono focus:outline-none focus:ring-1 focus:ring-[#6366f1]"
              />
              <button
                type="submit"
                disabled={merging || !externalDbPath.trim()}
                className="px-4 py-2 bg-[#4f46e5] hover:bg-[#4338ca] disabled:opacity-50 text-white rounded-lg text-xs font-semibold transition-colors flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap"
              >
                {merging ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" strokeWidth={1.75} />
                ) : (
                  <Zap className="w-3.5 h-3.5" strokeWidth={1.75} />
                )}
                <span>{merging ? 'Merging Records...' : 'Merge Database'}</span>
              </button>
            </form>

            {mergeResult && (
              <div
                className={`mt-3 p-3 rounded-lg text-xs ${
                  mergeResult.type === 'success'
                    ? 'bg-emerald-50 dark:bg-emerald-500/10 text-emerald-800 dark:text-emerald-200 border border-emerald-300 dark:border-emerald-500/25'
                    : 'bg-rose-50 dark:bg-rose-500/10 text-rose-800 dark:text-rose-200 border border-rose-300 dark:border-rose-500/25'
                }`}
              >
                {mergeResult.text}
              </div>
            )}
          </div>
        </div>

        {/* Footer */}
        <div className="p-4 border-t border-slate-100 dark:border-[rgba(148,163,184,0.14)] bg-slate-50 dark:bg-[#0f172a] flex items-center justify-between text-xs text-slate-500">
          <span>Rolling FIFO retention guarantees safe deletion of oldest dumps once 10 exist.</span>
          <button
            onClick={onClose}
            className="px-4 py-1.5 bg-slate-200 dark:bg-[#162033] hover:bg-slate-300 dark:hover:bg-[#1c2940] text-slate-700 dark:text-slate-200 border border-transparent dark:border-[rgba(148,163,184,0.2)] font-medium rounded-lg transition-colors cursor-pointer"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
}
