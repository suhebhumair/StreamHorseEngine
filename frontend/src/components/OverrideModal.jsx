import React, { useState } from 'react';

const PLATFORM_CONFIG = {
  instagram: { name: 'Instagram', color: '#E4405F', prefix: '@' },
  tiktok: { name: 'TikTok', color: '#000000', prefix: '@' },
  youtube: { name: 'YouTube', color: '#FF0000', prefix: '@' },
  facebook: { name: 'Facebook', color: '#1877F2', prefix: '' },
  twitter: { name: 'X / Twitter', color: '#1DA1F2', prefix: '@' }
};

const TAXONOMY = [
  'Equine Health & Wellness',
  'Tourism & Retreats',
  'Charity, Rescue & Therapy',
  'Media, Photography & Publishing',
  'Ranching & Working Equines',
  'Rodeo & Western Performance',
  'Sporting & Competition',
  'Equine Business & Products',
  'Training & Horsemanship',
  'Creator / Influencer'
];

export default function OverrideModal({ account, entity, entityName, isOpen, onClose, onSave }) {
  if (!isOpen || !account) return null;

  const config = PLATFORM_CONFIG[account.platform?.toLowerCase()] || { name: account.platform, color: '#6366F1', prefix: '@' };

  const [handle, setHandle] = useState(account.handle || '');
  const [followers, setFollowers] = useState(account.current_followers !== null && account.current_followers !== undefined ? String(account.current_followers) : '0');
  const [category, setCategory] = useState(entity?.category_tag || 'Creator / Influencer');
  const [saving, setSaving] = useState(false);
  const [scraping, setScraping] = useState(false);
  const [feedback, setFeedback] = useState(null);

  const handleScrapeNow = async () => {
    setScraping(true);
    setFeedback(null);
    try {
      const res = await fetch(`http://localhost:5000/api/socials/${account.id}/verify`, {
        method: 'POST'
      });
      const data = await res.json();
      if (data.status === 'success' && data.result?.success) {
        setFollowers(String(data.result.newFollowers));
        setFeedback({
          type: 'success',
          msg: `Live verified: Scraped ${data.result.newFollowers?.toLocaleString()} followers from ${config.name}!`
        });
      } else {
        setFeedback({
          type: 'error',
          msg: data.result?.reason || data.error || `Could not fetch live count from ${config.name} (login wall or private account). You can manually enter the verified count.`
        });
      }
    } catch (err) {
      setFeedback({ type: 'error', msg: 'Network error while attempting live scrape: ' + err.message });
    } finally {
      setScraping(false);
    }
  };

  const handleSave = async (e) => {
    e.preventDefault();
    setSaving(true);
    setFeedback(null);
    try {
      const res = await fetch(`http://localhost:5000/api/socials/${account.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          handle: handle.trim(),
          current_followers: followers,
          category: category.trim()
        })
      });
      const data = await res.json();
      if (data.status === 'success') {
        onSave(data.account, data.entity);
        onClose();
      } else {
        setFeedback({ type: 'error', msg: data.error || 'Failed to save manual override.' });
      }
    } catch (err) {
      setFeedback({ type: 'error', msg: 'Failed to save: ' + err.message });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm animate-fadeIn">
      <div className="relative w-full max-w-lg bg-white dark:bg-slate-800 rounded-2xl shadow-2xl border border-slate-200 dark:border-slate-700 overflow-hidden">
        
        {/* Header */}
        <div className="px-6 py-5 border-b border-slate-100 dark:border-slate-700 flex items-center justify-between">
          <div>
            <div className="flex items-center gap-2">
              <span
                className="w-3 h-3 rounded-full"
                style={{ backgroundColor: config.color }}
              />
              <h3 className="text-lg font-bold text-slate-900 dark:text-white">
                Edit {config.name} Account & Category
              </h3>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              {entityName || entity?.name} · Account ID #{account.id}
            </p>
          </div>
          <button
            onClick={onClose}
            className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors"
          >
            ✕
          </button>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSave} className="p-6 space-y-4">
          
          {/* Provenance Lock Banner */}
          <div className="p-3.5 bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/60 rounded-xl text-xs text-amber-900 dark:text-amber-200 flex items-start gap-2.5">
            <span className="text-base leading-none">🔒</span>
            <div>
              <p className="font-semibold">Data Provenance Lock Active</p>
              <p className="mt-0.5 text-amber-800 dark:text-amber-300 leading-relaxed">
                Manual edits entered here are permanently shielded. Automated Google Sheet syncs will never overwrite your manual corrections.
              </p>
            </div>
          </div>

          {feedback && (
            <div
              className={`p-3 rounded-xl text-xs font-medium ${
                feedback.type === 'success'
                  ? 'bg-emerald-50 text-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800'
                  : 'bg-red-50 text-red-800 dark:bg-red-950/40 dark:text-red-300 border border-red-200 dark:border-red-800'
              }`}
            >
              {feedback.msg}
            </div>
          )}

          {/* Industry Category Dropdown */}
          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="text-xs font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider">
                Industry Category
              </label>
              <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-700 text-slate-600 dark:text-slate-300">
                {entity?.category_source === 'manual' ? 'Manual Lock 🔒' : 'Auto-Classified ⚡'}
              </span>
            </div>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="w-full px-3 py-2.5 text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-white focus:ring-2 focus:ring-indigo-500 focus:outline-none"
            >
              {TAXONOMY.map(cat => (
                <option key={cat} value={cat}>{cat}</option>
              ))}
            </select>
          </div>

          {/* Handle Input */}
          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="text-xs font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider">
                Account Handle
              </label>
              <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-700 text-slate-600 dark:text-slate-300">
                Source: {account.handle_source === 'manual' ? 'Manual Lock 🔒' : 'Sheet Sourced 📄'}
              </span>
            </div>
            <div className="relative">
              <span className="absolute inset-y-0 left-0 flex items-center pl-3 text-slate-400 text-sm">
                {config.prefix}
              </span>
              <input
                type="text"
                value={handle}
                onChange={(e) => setHandle(e.target.value)}
                placeholder="e.g. bootypoppinponies"
                className="w-full pl-8 pr-3 py-2.5 text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-white focus:ring-2 focus:ring-indigo-500 focus:outline-none"
              />
            </div>
          </div>

          {/* Follower Count Input */}
          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="text-xs font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider">
                Followers / Subscribers
              </label>
              <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-700 text-slate-600 dark:text-slate-300">
                Source: {account.follower_source === 'manual' ? 'Manual Lock 🔒' : account.follower_source === 'scraped' ? 'Live Verified 🟢' : 'Sheet Sourced 📄'}
              </span>
            </div>
            <div className="flex gap-2">
              <input
                type="number"
                min="0"
                value={followers}
                onChange={(e) => setFollowers(e.target.value)}
                placeholder="e.g. 63200"
                className="flex-1 px-3 py-2.5 text-sm font-semibold rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-white focus:ring-2 focus:ring-indigo-500 focus:outline-none"
              />
              <button
                type="button"
                onClick={handleScrapeNow}
                disabled={scraping || !handle}
                className="px-3.5 py-2.5 bg-slate-100 hover:bg-slate-200 dark:bg-slate-700 dark:hover:bg-slate-600 text-slate-700 dark:text-slate-200 rounded-xl text-xs font-bold transition-all disabled:opacity-50 flex items-center gap-1.5 whitespace-nowrap shadow-sm"
                title="Attempt live scrape for this handle"
              >
                {scraping ? 'Scraping...' : '⚡ Scrape Live'}
              </button>
            </div>
          </div>

          {/* Action Footer */}
          <div className="pt-3 flex items-center justify-end gap-2.5 border-t border-slate-100 dark:border-slate-700">
            <button
              type="button"
              onClick={onClose}
              disabled={saving}
              className="px-4 py-2 text-xs font-semibold text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-700 rounded-xl transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2 text-xs font-bold text-white bg-indigo-600 hover:bg-indigo-700 rounded-xl shadow-md hover:shadow-lg transition-all disabled:opacity-50 flex items-center gap-1.5"
            >
              {saving ? 'Saving Lock...' : 'Save & Lock Provenance'}
            </button>
          </div>

        </form>

      </div>
    </div>
  );
}
