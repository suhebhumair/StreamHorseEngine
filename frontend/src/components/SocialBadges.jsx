import React from 'react';

const ICONS = {
  instagram: (
    <svg className="w-3.5 h-3.5 fill-[#E4405F]" viewBox="0 0 24 24">
      <path d="M12 2.163c3.204 0 3.584.012 4.85.07 3.252.148 4.771 1.691 4.919 4.919.058 1.265.069 1.645.069 4.849 0 3.205-.012 3.584-.069 4.849-.149 3.225-1.664 4.771-4.919 4.919-1.266.058-1.644.07-4.85.07-3.204 0-3.584-.012-4.849-.07-3.26-.149-4.771-1.699-4.919-4.92-.058-1.265-.07-1.644-.07-4.849 0-3.204.013-3.583.07-4.849.149-3.227 1.664-4.771 4.919-4.919 1.266-.057 1.645-.069 4.849-.069zm0-2.163c-3.259 0-3.667.014-4.947.072-4.358.2-6.78 2.618-6.98 6.98-.059 1.281-.073 1.689-.073 4.948 0 3.259.014 3.668.072 4.948.2 4.358 2.618 6.78 6.98 6.98 1.281.058 1.689.072 4.948.072 3.259 0 3.668-.014 4.948-.072 4.354-.2 6.782-2.618 6.979-6.98.059-1.28.073-1.689.073-4.948 0-3.259-.014-3.667-.072-4.947-.196-4.354-2.617-6.78-6.979-6.98-1.281-.059-1.69-.073-4.949-.073zm0 5.838c-3.403 0-6.162 2.759-6.162 6.162s2.759 6.163 6.162 6.163 6.162-2.759 6.162-6.163c0-3.403-2.759-6.162-6.162-6.162zm0 10.162c-2.209 0-4-1.79-4-4 0-2.209 1.791-4 4-4s4 1.791 4 4c0 2.21-1.791 4-4 4zm6.406-11.845c-.796 0-1.441 645-1.441 1.44s.645 1.44 1.441 1.44c.795 0 1.439-.645 1.439-1.44s-.644-1.44-1.439-1.44z"/>
    </svg>
  ),
  tiktok: (
    <svg className="w-3.5 h-3.5 fill-black dark:fill-white" viewBox="0 0 24 24">
      <path d="M12.525.02c1.31-.02 2.61-.01 3.91-.02.08 1.53.63 3.09 1.75 4.17 1.12 1.11 2.7 1.62 4.24 1.79v4.03c-1.44-.05-2.89-.35-4.2-.97-.57-.26-1.1-.59-1.62-1.01v8.86c0 2.45-1.12 4.88-3.08 6.14-2.34 1.55-5.51 1.48-7.79-.19-2.36-1.72-3.37-4.83-2.43-7.58.92-2.75 3.52-4.64 6.43-4.57.41 0 .82.04 1.22.12v4.06c-.46-.16-.95-.23-1.44-.22-1.28.02-2.5 1.05-2.71 2.33-.29 1.65.91 3.23 2.56 3.44 1.66.21 3.21-1.03 3.32-2.7.04-.63.02-1.26.02-1.89V.02h.07z"/>
    </svg>
  ),
  facebook: (
    <svg className="w-3.5 h-3.5 fill-[#1877F2]" viewBox="0 0 24 24">
      <path d="M24 12.073c0-6.627-5.373-12-12-12s-12 5.373-12 12c0 5.99 4.388 10.954 10.125 11.854v-8.385H7.078v-3.47h3.047V9.43c0-3.007 1.792-4.669 4.533-4.669 1.312 0 2.686.235 2.686.235v2.953H15.83c-1.491 0-1.956.925-1.956 1.874v2.25h3.328l-.532 3.47h-2.796v8.385C19.612 23.027 24 18.062 24 12.073z"/>
    </svg>
  ),
  youtube: (
    <svg className="w-3.5 h-3.5 fill-[#FF0000]" viewBox="0 0 24 24">
      <path d="M23.498 6.186a3.016 3.016 0 0 0-2.122-2.136C19.505 3.545 12 3.545 12 3.545s-7.505 0-9.377.505A3.017 3.017 0 0 0 .502 6.186C0 8.07 0 12 0 12s0 3.93.502 5.814a3.016 3.016 0 0 0 2.122 2.136c1.871.505 9.376.505 9.376.505s7.505 0 9.377-.505a3.015 3.015 0 0 0 2.122-2.136C24 15.93 24 12 24 12s0-3.93-.502-5.814zM9.545 15.568V8.432L15.818 12l-6.273 3.568z"/>
    </svg>
  ),
  twitter: (
    <svg className="w-3.5 h-3.5 fill-slate-800 dark:fill-slate-200" viewBox="0 0 24 24">
      <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z"/>
    </svg>
  )
};

function formatBadgeCount(n) {
  if (!n || n === 0) return '';
  if (n >= 1_000_000) return (n / 1_000_000).toFixed(1) + 'M';
  if (n >= 1_000) return (n / 1_000).toFixed(1) + 'K';
  return String(n);
}

export default function SocialBadges({ accounts, onEditAccount }) {
  if (!accounts || accounts.length === 0) return <span className="text-slate-400 text-xs">—</span>;

  return (
    <div className="flex flex-wrap items-center gap-1.5">
      {accounts.map(acc => {
        const icon = ICONS[acc.platform.toLowerCase()];
        if (!icon) return null;
        if (!acc.profile_url && (!acc.current_followers || acc.current_followers === 0)) return null;
        if (acc.profile_url && /\/(yes|no|none|na|nil)\/?$/i.test(acc.profile_url)) return null;

        const isManual = acc.follower_source === 'manual' || acc.handle_source === 'manual';
        const isScraped = acc.follower_source === 'scraped';
        const uniqueKey = acc.id ? `acc-${acc.id}` : `${acc.platform}-${acc.handle || ''}`;

        let badgeStyle = 'bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700';
        let tooltipText = 'Self-reported follower count from sheet';

        if (isManual) {
          badgeStyle = 'bg-amber-50 hover:bg-amber-100 dark:bg-amber-950/40 dark:hover:bg-amber-900/50 text-amber-800 dark:text-amber-200 border-amber-300 dark:border-amber-800 font-semibold';
          tooltipText = `Manual Override · Data Provenance Locked (Protected from sheet sync)`;
        } else if (isScraped) {
          badgeStyle = 'bg-emerald-50 hover:bg-emerald-100 dark:bg-emerald-950/40 dark:hover:bg-emerald-900/50 text-emerald-800 dark:text-emerald-200 border-emerald-300 dark:border-emerald-800 font-semibold';
          tooltipText = `Live verified follower count (${acc.last_scraped_at ? 'scraped ' + acc.last_scraped_at : 'scraped'})`;
        }

        return (
          <div
            key={uniqueKey}
            className={`group inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[11px] transition-all shadow-sm border ${badgeStyle}`}
            title={tooltipText}
          >
            {acc.profile_url ? (
              <a
                href={acc.profile_url}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-inherit no-underline hover:underline"
              >
                {icon}
                {acc.current_followers > 0 && <span>{formatBadgeCount(acc.current_followers)}</span>}
              </a>
            ) : (
              <span className="inline-flex items-center gap-1">
                {icon}
                {acc.current_followers > 0 && <span>{formatBadgeCount(acc.current_followers)}</span>}
              </span>
            )}

            {/* Status indicators */}
            {isManual && (
              <span className="text-[10px] leading-none" title="Data provenance locked">🔒</span>
            )}
            {isScraped && !isManual && (
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 inline-block" title="Live verified" />
            )}

            {/* Edit pencil trigger */}
            {onEditAccount && acc.id && (
              <button
                type="button"
                onClick={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  onEditAccount(acc);
                }}
                className="opacity-40 group-hover:opacity-100 hover:text-indigo-600 dark:hover:text-indigo-400 p-0.5 rounded transition-opacity"
                title={`Edit ${acc.platform} handle or follower count`}
              >
                <svg className="w-2.5 h-2.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
                  <path d="M12 20h9M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z" />
                </svg>
              </button>
            )}
          </div>
        );
      })}
    </div>
  );
}
