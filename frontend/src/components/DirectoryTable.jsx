import React from 'react';
import SocialBadges from './SocialBadges';

function formatNum(n) {
  if (!n) return '0';
  if (n >= 1_000_000) return (n / 1_000_000).toFixed(1) + 'M';
  if (n >= 1_000) return (n / 1_000).toFixed(1) + 'K';
  return n.toLocaleString();
}

export default function DirectoryTable({ entities, sort, order, onSort, onEditAccount }) {
  const getSortIndicator = (field) => {
    if (sort !== field) return ' ↕';
    return order === 'asc' ? ' ↑' : ' ↓';
  };

  return (
    <div className="w-full overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-700 shadow-sm bg-white dark:bg-slate-800">
      <table className="w-full text-left text-sm border-collapse">
        <thead>
          <tr className="bg-slate-50 dark:bg-slate-900/60 border-b border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 font-semibold text-xs tracking-wider uppercase">
            <th className="py-3.5 px-4 cursor-pointer hover:text-indigo-600" onClick={() => onSort('name')}>
              Name / Contact {getSortIndicator('name')}
            </th>
            <th className="py-3.5 px-4">Category</th>
            <th className="py-3.5 px-4">Disciplines</th>
            <th className="py-3.5 px-4">Connected Platforms</th>
            <th className="py-3.5 px-4 text-right cursor-pointer hover:text-indigo-600" onClick={() => onSort('monthly_impressions')}>
              Mo. Impressions {getSortIndicator('monthly_impressions')}
            </th>
            <th className="py-3.5 px-4 text-right cursor-pointer hover:text-indigo-600" onClick={() => onSort('total_followers')}>
              Total Followers {getSortIndicator('total_followers')}
            </th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100 dark:divide-slate-700/60">
          {entities.map(e => (
            <tr key={e.id} className="hover:bg-slate-50/80 dark:hover:bg-slate-700/30 transition-colors">
              <td className="py-3.5 px-4">
                <div className="font-bold text-slate-900 dark:text-white leading-snug">{e.name}</div>
                {e.email && <div className="text-xs text-slate-500 dark:text-slate-400">{e.email}</div>}
              </td>
              <td className="py-3.5 px-4">
                <span
                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-xs font-medium border ${
                    e.category_source === 'manual'
                      ? 'bg-amber-50 text-amber-800 dark:bg-amber-950/40 dark:text-amber-200 border-amber-300 dark:border-amber-800 font-semibold'
                      : 'bg-indigo-50 text-indigo-700 dark:bg-indigo-900/40 dark:text-indigo-300 border-indigo-100 dark:border-indigo-800'
                  }`}
                  title={e.category_source === 'manual' ? 'Category manually locked (provenance shielded)' : 'Auto-classified from disciplines'}
                >
                  {e.category_tag || 'Creator'}
                  {e.category_source === 'manual' && <span className="text-[10px]" title="Manual lock">🔒</span>}
                </span>
              </td>
              <td className="py-3.5 px-4 text-xs text-slate-600 dark:text-slate-300 max-w-xs truncate" title={e.disciplines?.join(', ')}>
                {e.disciplines?.length > 0 ? e.disciplines.join(', ') : '—'}
              </td>
              <td className="py-3.5 px-4">
                <SocialBadges
                  accounts={e.social_accounts}
                  onEditAccount={(acc) => onEditAccount && onEditAccount(acc, e)}
                />
              </td>
              <td className="py-3.5 px-4 text-right font-semibold text-emerald-600 dark:text-emerald-400 text-xs">
                {formatNum(e.monthly_impressions)}
              </td>
              <td className="py-3.5 px-4 text-right font-bold text-slate-900 dark:text-white">
                {formatNum(e.total_followers)}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
