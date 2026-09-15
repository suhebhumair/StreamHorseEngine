import React from 'react';

function formatMetric(n) {
  if (!n) return '0';
  if (n >= 1_000_000_000) return (n / 1_000_000_000).toFixed(1) + 'B';
  if (n >= 1_000_000) return (n / 1_000_000).toFixed(1) + 'M';
  if (n >= 1_000) return (n / 1_000).toFixed(1) + 'K';
  return n.toLocaleString();
}

export default function MetricCards({ summary }) {
  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
      <div className="bg-white dark:bg-slate-800 rounded-xl p-5 border border-slate-200 dark:border-slate-700 shadow-sm">
        <p className="text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">Cohort Size</p>
        <p className="text-3xl font-extrabold text-slate-900 dark:text-white mt-1">{summary?.entity_count || 0}</p>
        <p className="text-xs text-slate-400 mt-1">Creators & organizations</p>
      </div>
      <div className="bg-white dark:bg-slate-800 rounded-xl p-5 border border-slate-200 dark:border-slate-700 shadow-sm">
        <p className="text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">Total Combined Reach</p>
        <p className="text-3xl font-extrabold text-indigo-600 dark:text-indigo-400 mt-1">{formatMetric(summary?.total_reach)}</p>
        <p className="text-xs text-slate-400 mt-1">Aggregate cross-platform followers</p>
      </div>
      <div className="bg-white dark:bg-slate-800 rounded-xl p-5 border border-slate-200 dark:border-slate-700 shadow-sm">
        <p className="text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">Monthly Impressions</p>
        <p className="text-3xl font-extrabold text-emerald-600 dark:text-emerald-400 mt-1">{formatMetric(summary?.total_impressions)}</p>
        <p className="text-xs text-slate-400 mt-1">Baseline min. 10k/month</p>
      </div>
      <div className="bg-white dark:bg-slate-800 rounded-xl p-5 border border-slate-200 dark:border-slate-700 shadow-sm">
        <p className="text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">Avg. Creator Reach</p>
        <p className="text-3xl font-extrabold text-slate-900 dark:text-white mt-1">{formatMetric(summary?.avg_followers)}</p>
        <p className="text-xs text-slate-400 mt-1">Mean followers per entity</p>
      </div>
    </div>
  );
}
