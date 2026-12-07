import React from 'react';

function formatMetric(n) {
  if (!n) return '0';
  if (n >= 1_000_000_000) return (n / 1_000_000_000).toFixed(1) + 'B';
  if (n >= 1_000_000) return (n / 1_000_000).toFixed(1) + 'M';
  if (n >= 1_000) return (n / 1_000).toFixed(1) + 'K';
  return n.toLocaleString();
}

export default function MetricCards({ summary, scope = 'all' }) {
  const isBusinessView = scope === 'archive';

  if (isBusinessView) {
    return (
      <div data-tour="metric-cards" className="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-3.5">
        <div className="bg-white dark:bg-[#131c31] rounded-xl px-4 py-3 border border-slate-200 dark:border-[rgba(148,163,184,0.14)]">
          <div className="flex items-center justify-between gap-2">
            <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
              Business Archive
            </p>
            {summary?.website_count !== undefined && (
              <span
                className="text-[11px] font-medium text-slate-500 dark:text-slate-400 tabular-nums"
                title="Entities with official website URLs on file"
              >
                {summary.website_count} websites
              </span>
            )}
          </div>
          <p className="text-2xl font-bold tracking-tight text-slate-900 dark:text-[#f8fafc] tabular-nums mt-1">
            {summary?.entity_count || 0}
          </p>
          <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
            {summary?.da_count || 0} scored domains · {summary?.defunct_count || 0} defunct
          </p>
        </div>

        <div className="bg-white dark:bg-[#131c31] rounded-xl px-4 py-3 border border-slate-200 dark:border-[rgba(148,163,184,0.14)]">
          <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
            Combined Followers
          </p>
          <p className="text-2xl font-bold tracking-tight text-slate-900 dark:text-[#f8fafc] tabular-nums mt-1">
            {formatMetric(summary?.total_followers ?? summary?.total_reach)}
          </p>
          <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
            Cross-platform business reach
          </p>
        </div>

        <div className="bg-white dark:bg-[#131c31] rounded-xl px-4 py-3 border border-slate-200 dark:border-[rgba(148,163,184,0.14)]">
          <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
            Monthly Pageviews
          </p>
          <p className="text-2xl font-bold tracking-tight text-slate-900 dark:text-[#f8fafc] tabular-nums mt-1">
            {formatMetric(summary?.total_pageviews)}
          </p>
          <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
            Estimated monthly web volume
          </p>
        </div>

        <div className="bg-white dark:bg-[#131c31] rounded-xl px-4 py-3 border border-slate-200 dark:border-[rgba(148,163,184,0.14)]">
          <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
            Avg. Web Authority
          </p>
          <p className="text-2xl font-bold tracking-tight text-slate-900 dark:text-[#f8fafc] tabular-nums mt-1">
            {summary?.avg_da ? `${summary.avg_da}` : '—'}
          </p>
          <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
            {summary?.da_count || 0} verified domain scores (1–100)
          </p>
        </div>
      </div>
    );
  }

  return (
    <div data-tour="metric-cards" className="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-3.5">
      <div className="bg-white dark:bg-[#131c31] rounded-xl px-4 py-3 border border-slate-200 dark:border-[rgba(148,163,184,0.14)]">
        <div className="flex items-center justify-between gap-2">
          <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
            Matching Profiles
          </p>
          {summary?.funnel_counts?.fully_completed !== undefined && (
            <span
              className="inline-flex items-center gap-1.5 text-[11px] font-medium text-slate-500 dark:text-slate-400 tabular-nums"
              title="Creators who agreed to terms & completed onboarding"
            >
              <span className="w-1.5 h-1.5 rounded-full bg-teal-500"></span>
              {summary.funnel_counts.fully_completed} completed
            </span>
          )}
        </div>
        <p className="text-2xl font-bold tracking-tight text-slate-900 dark:text-[#f8fafc] tabular-nums mt-1">
          {summary?.entity_count || 0}
        </p>
        <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
          {summary?.funnel_counts?.fully_completed || 0} completed · {summary?.funnel_counts?.terms_sent || 0} terms sent
        </p>
      </div>

      <div className="bg-white dark:bg-[#131c31] rounded-xl px-4 py-3 border border-slate-200 dark:border-[rgba(148,163,184,0.14)]">
        <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
          Combined Followers
        </p>
        <p className="text-2xl font-bold tracking-tight text-slate-900 dark:text-[#f8fafc] tabular-nums mt-1">
          {formatMetric(summary?.total_followers ?? summary?.total_reach)}
        </p>
        <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
          Across connected platforms
        </p>
      </div>

      <div className="bg-white dark:bg-[#131c31] rounded-xl px-4 py-3 border border-slate-200 dark:border-[rgba(148,163,184,0.14)]">
        <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
          Monthly Impressions
        </p>
        <p className="text-2xl font-bold tracking-tight text-slate-900 dark:text-[#f8fafc] tabular-nums mt-1">
          {formatMetric(summary?.total_impressions)}
        </p>
        <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
          Estimated monthly views
        </p>
      </div>

      <div className="bg-white dark:bg-[#131c31] rounded-xl px-4 py-3 border border-slate-200 dark:border-[rgba(148,163,184,0.14)]">
        <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
          Avg. Followers
        </p>
        <p className="text-2xl font-bold tracking-tight text-slate-900 dark:text-[#f8fafc] tabular-nums mt-1">
          {formatMetric(summary?.avg_followers)}
        </p>
        <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
          Per matching profile
        </p>
      </div>
    </div>
  );
}
