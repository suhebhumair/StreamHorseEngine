import React, { useState, useEffect, useRef } from 'react';
import {
  ArrowUpDown,
  ArrowUp,
  ArrowDown,
  Pencil,
  MapPin,
  Star,
  Ban,
  AlertTriangle,
  Globe,
  Check,
  Link2,
  Handshake,
  Phone,
  Package,
  Award,
  ClipboardCheck,
  ChevronLeft,
  ChevronRight
} from 'lucide-react';
import SocialBadges from './SocialBadges';

function getPaginationItems(currentPage, totalPages) {
  if (totalPages <= 7) {
    return Array.from({ length: totalPages }, (_, i) => i + 1);
  }

  const items = [1];
  let windowStart = currentPage - 2;
  let windowEnd = currentPage + 2;

  if (currentPage <= 4) {
    windowStart = 2;
    windowEnd = 5;
  } else if (currentPage >= totalPages - 3) {
    windowStart = totalPages - 4;
    windowEnd = totalPages - 1;
  }

  if (windowStart > 2) {
    items.push('ellipsis-start');
  }

  for (let p = windowStart; p <= windowEnd; p++) {
    items.push(p);
  }

  if (windowEnd < totalPages - 1) {
    items.push('ellipsis-end');
  }

  items.push(totalPages);
  return items;
}

function formatNum(n) {
  if (!n && n !== 0) return '—';
  if (n >= 1_000_000) return (n / 1_000_000).toFixed(1) + 'M';
  if (n >= 1_000) return (n / 1_000).toFixed(1) + 'K';
  return n.toLocaleString();
}

function formatDate(d) {
  if (!d) return null;
  try {
    const parts = d.split('-');
    if (parts.length === 3) {
      const year = parseInt(parts[0], 10);
      const monthIdx = parseInt(parts[1], 10) - 1;
      const day = parseInt(parts[2], 10);
      const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
      return `${months[monthIdx]} ${day}, ${year}`;
    }
  } catch {}
  return d;
}

const quietStatusBadge =
  'inline-flex items-center gap-1.5 text-[11px] font-medium px-2 py-0.5 rounded-md border bg-slate-100 text-slate-700 border-slate-200 dark:bg-[#0f172a] dark:text-slate-200 dark:border-[rgba(148,163,184,0.16)]';

export default function DirectoryTable({
  entities = [],
  sort,
  order,
  onSort,
  onEditAccount,
  entityTypeFilter = 'all',
  scope = 'all',
  search = '',
  category = '',
  verificationFilter = 'all',
  funnelFilter = 'all'
}) {
  const [pageSize, setPageSize] = useState(50);
  const [currentPage, setCurrentPage] = useState(1);
  const tableTopRef = useRef(null);

  useEffect(() => {
    setCurrentPage(1);
  }, [search, category, verificationFilter, entityTypeFilter, scope, funnelFilter, sort, order, pageSize]);

  const totalItems = entities.length;
  const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));
  const safeCurrentPage = Math.min(Math.max(1, currentPage), totalPages);
  const startIndex = (safeCurrentPage - 1) * pageSize;
  const paginatedEntities = entities.slice(startIndex, startIndex + pageSize);
  const paginationItems = getPaginationItems(safeCurrentPage, totalPages);

  const handlePageChange = (newPage) => {
    const target = Math.max(1, Math.min(newPage, totalPages));
    setCurrentPage(target);
    tableTopRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const handlePageSizeChange = (e) => {
    const newSize = Number(e.target.value);
    setPageSize(newSize);
    setCurrentPage(1);
    tableTopRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const renderSortIcon = (field) => {
    if (sort !== field) {
      return <ArrowUpDown className="w-3 h-3 inline ml-1 text-slate-400 opacity-60" strokeWidth={1.75} />;
    }
    return order === 'asc' ? (
      <ArrowUp className="w-3 h-3 inline ml-1 text-indigo-500 dark:text-indigo-400" strokeWidth={1.75} />
    ) : (
      <ArrowDown className="w-3 h-3 inline ml-1 text-indigo-500 dark:text-indigo-400" strokeWidth={1.75} />
    );
  };

  const isBusinessView = scope === 'archive' || entityTypeFilter === 'partner';

  return (
    <div
      ref={tableTopRef}
      data-tour="directory-table"
      className="w-full rounded-xl border border-slate-200 dark:border-[rgba(148,163,184,0.14)] bg-white dark:bg-[#131c31] overflow-hidden flex flex-col"
    >
      <div className="w-full overflow-x-auto max-h-[calc(100vh-240px)] overflow-y-auto custom-scrollbar">
        <table className="w-full text-left text-sm border-collapse">
          <thead className="sticky top-0 z-20 bg-slate-50/95 dark:bg-[#0f172a]/95 backdrop-blur">
            <tr className="border-b border-slate-200 dark:border-[rgba(148,163,184,0.14)] text-slate-500 dark:text-slate-400 font-semibold text-[11px] tracking-wider uppercase">
              <th
                className="py-3 px-4 cursor-pointer hover:text-indigo-600 dark:hover:text-indigo-300 transition-colors"
                onClick={() => onSort('name')}
              >
                {isBusinessView ? 'Company / Verification' : 'Name / Verification'}
                {renderSortIcon('name')}
              </th>

              {isBusinessView ? (
                <>
                  <th className="py-3 px-4">Sector &amp; Category</th>
                  <th className="py-3 px-4">Official Website</th>
                  <th
                    className="py-3 px-4 text-center cursor-pointer hover:text-indigo-600 dark:hover:text-indigo-300 transition-colors"
                    onClick={() => onSort('domain_authority')}
                    title="Sort by Web Authority (1-100)"
                  >
                    Web Authority
                    {renderSortIcon('domain_authority')}
                  </th>
                  <th
                    className="py-3 px-4 text-right cursor-pointer hover:text-indigo-600 dark:hover:text-indigo-300 transition-colors"
                    onClick={() => onSort('monthly_pageviews')}
                  >
                    Monthly Pageviews
                    {renderSortIcon('monthly_pageviews')}
                  </th>
                  <th className="py-3 px-4">Connected Platforms</th>
                  <th
                    className="py-3 px-4 text-right cursor-pointer hover:text-indigo-600 dark:hover:text-indigo-300 transition-colors"
                    onClick={() => onSort('total_followers')}
                  >
                    Total Reach
                    {renderSortIcon('total_followers')}
                  </th>
                </>
              ) : (
                <>
                  <th
                    className="py-3 px-4 cursor-pointer hover:text-indigo-600 dark:hover:text-indigo-300 transition-colors"
                    onClick={() => onSort('funnel_progress')}
                  >
                    Funnel Position &amp; Date
                    {renderSortIcon('funnel_progress')}
                  </th>
                  <th className="py-3 px-4">Category / Type</th>
                  <th className="py-3 px-4">Disciplines</th>
                  <th className="py-3 px-4">Connected Platforms</th>
                  <th
                    className="py-3 px-4 text-right cursor-pointer hover:text-indigo-600 dark:hover:text-indigo-300 transition-colors"
                    onClick={() => onSort('monthly_impressions')}
                  >
                    Mo. Impressions
                    {renderSortIcon('monthly_impressions')}
                  </th>
                  <th
                    className="py-3 px-4 text-right cursor-pointer hover:text-indigo-600 dark:hover:text-indigo-300 transition-colors"
                    onClick={() => onSort('total_followers')}
                  >
                    Total Followers
                    {renderSortIcon('total_followers')}
                  </th>
                </>
              )}

              <th data-tour="directory-actions-col" className="py-3 px-4 text-center">
                Actions
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-[rgba(148,163,184,0.1)]">
            {paginatedEntities.length === 0 ? (
              <tr>
                <td colSpan={8} className="py-12 text-center text-slate-500 dark:text-slate-400">
                  No matching entities found.
                </td>
              </tr>
            ) : (
              paginatedEntities.map(e => (
                <tr key={e.id} className="hover:bg-slate-50/80 dark:hover:bg-[#1e293b]/50 transition-colors">
                  {/* Creator/Company Name & Identity */}
                  <td className="py-3 px-4">
                    <button
                      type="button"
                      onClick={() => onEditAccount && onEditAccount(null, e)}
                      className="font-semibold text-slate-900 dark:text-[#f8fafc] leading-snug hover:text-indigo-600 dark:hover:text-indigo-300 text-left transition-colors cursor-pointer group flex items-center gap-1.5"
                      title="Click to view details & manage"
                    >
                      <span>{e.name}</span>
                      <Pencil className="w-3 h-3 opacity-0 group-hover:opacity-100 text-slate-400 transition-opacity" strokeWidth={1.75} />
                    </button>
                    <div className="flex flex-wrap items-center gap-2 mt-0.5">
                      {e.email && <span className="text-xs text-slate-500 dark:text-slate-400">{e.email}</span>}
                      {e.country && <span className="text-xs text-slate-400">({e.country})</span>}
                      {(e.city || e.state_region) && (
                        <span className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-500 dark:text-slate-400">
                          <MapPin className="w-3 h-3 text-slate-400" strokeWidth={1.75} />
                          <span>{[e.city, e.state_region].filter(Boolean).join(', ')}</span>
                        </span>
                      )}
                      {e.is_trusted_source === 1 && (
                        <span className="inline-flex items-center gap-1 px-1.5 py-0.2 rounded text-[10px] font-medium bg-slate-100 text-slate-700 dark:bg-[#0f172a] dark:text-amber-300 border border-slate-200 dark:border-[rgba(148,163,184,0.18)]">
                          <Star className="w-2.5 h-2.5 text-amber-400" strokeWidth={1.75} />
                          <span>Trusted Source</span>
                        </span>
                      )}
                      {e.entity_type === 'creator' && (
                        <span
                          className="text-[11px] font-medium text-slate-500 dark:text-slate-400 tabular-nums"
                          title="Horse Creator Score (0-100)"
                        >
                          Score {e.horse_creator_score !== null && e.horse_creator_score !== undefined ? e.horse_creator_score : 70}/100
                        </span>
                      )}
                      {e.business_status === 'defunct' && (
                        <span
                          className="inline-flex items-center gap-1 px-1.5 py-0.2 rounded text-[10px] font-medium bg-rose-50 text-rose-700 dark:bg-rose-500/10 dark:text-rose-300 border border-rose-200 dark:border-rose-500/20"
                          title={e.defunct_reason || 'Permanently Closed'}
                        >
                          <Ban className="w-2.5 h-2.5" strokeWidth={1.75} />
                          <span>Defunct / Closed</span>
                        </span>
                      )}
                      {e.business_status === 'needs_review' && (
                        <span
                          className="inline-flex items-center gap-1 px-1.5 py-0.2 rounded text-[10px] font-medium bg-amber-50 text-amber-700 dark:bg-amber-500/10 dark:text-amber-300 border border-amber-200 dark:border-amber-500/20"
                          title={e.defunct_reason || 'Status Needs Review'}
                        >
                          <AlertTriangle className="w-2.5 h-2.5" strokeWidth={1.75} />
                          <span>Needs Review</span>
                        </span>
                      )}
                    </div>

                    {/* In non-business / creator view, render Website and muted Web Authority metadata */}
                    {!isBusinessView && e.website_url && (
                      <div className="flex flex-wrap items-center gap-2 mt-1">
                        <a
                          href={e.website_url.startsWith('http') ? e.website_url : `https://${e.website_url}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-xs font-medium text-indigo-600 dark:text-indigo-400 hover:text-indigo-800 dark:hover:text-indigo-300 hover:underline"
                          title={e.website_url}
                        >
                          <Globe className="w-3 h-3 text-slate-400 shrink-0" strokeWidth={1.75} />
                          <span className="truncate max-w-[180px]">
                            {e.website_url.replace(/^https?:\/\//i, '').replace(/^www\./i, '')}
                          </span>
                        </a>
                        {e.domain_authority !== null && e.domain_authority !== undefined && (
                          <span
                            className="text-[11px] font-medium text-slate-500 dark:text-slate-400 tabular-nums"
                            title={`Web Authority: ${e.domain_authority}/100`}
                          >
                            · Web Authority {e.domain_authority}
                          </span>
                        )}
                      </div>
                    )}

                    {/* Verification Status Pills */}
                    <div className="flex flex-wrap items-center gap-1.5 mt-1.5">
                      {e.verification_status === 'broken' && (
                        <span
                          className="inline-flex items-center gap-1.5 text-[11px] font-medium text-rose-700 bg-rose-50 border border-rose-200 dark:bg-rose-500/10 dark:text-rose-300 dark:border-rose-500/20 px-2 py-0.5 rounded-md tabular-nums"
                          title={`${e.broken_count} platform account(s) not found. Click Manage to update.`}
                        >
                          <span className="w-1.5 h-1.5 rounded-full bg-rose-500"></span>
                          <span>
                            {e.broken_count} {e.broken_count === 1 ? 'Link Needs Fix' : 'Links Need Fix'}
                          </span>
                        </span>
                      )}
                      {e.verification_status === 'unverified' && (
                        <span
                          className="inline-flex items-center gap-1.5 text-[11px] font-medium text-slate-600 bg-slate-100 border border-slate-200 dark:bg-[#0f172a] dark:text-slate-300 dark:border-[rgba(148,163,184,0.16)] px-2 py-0.5 rounded-md tabular-nums"
                          title="Unverified sheet data (pending live verification)"
                        >
                          <span className="w-1.5 h-1.5 rounded-full bg-amber-400"></span>
                          <span>
                            {e.unverified_count} Unverified Account{e.unverified_count > 1 ? 's' : ''}
                          </span>
                        </span>
                      )}
                      {e.verification_status === 'no_accounts' && (
                        <span
                          className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-600 bg-slate-100 border border-slate-200 dark:bg-[#0f172a] dark:text-slate-400 dark:border-[rgba(148,163,184,0.16)] px-2 py-0.5 rounded-md"
                          title="No social handles were submitted"
                        >
                          <AlertTriangle className="w-3 h-3 text-slate-400" strokeWidth={1.75} />
                          <span>No Accounts Submitted</span>
                        </span>
                      )}
                      {e.verification_status === 'verified' && (
                        <span
                          className="inline-flex items-center gap-1.5 text-[11px] font-medium text-slate-700 bg-slate-100 border border-slate-200 dark:bg-[#0f172a] dark:text-slate-200 dark:border-[rgba(148,163,184,0.16)] px-2 py-0.5 rounded-md"
                          title="All social platform accounts have complete verification"
                        >
                          <Check className="w-3 h-3 text-emerald-500" strokeWidth={1.75} />
                          <span>Complete Verification</span>
                        </span>
                      )}
                    </div>
                  </td>

                  {/* DEDICATED BUSINESS VIEW COLUMNS */}
                  {isBusinessView ? (
                    <>
                      {/* Sector & Category */}
                      <td className="py-3 px-4">
                        <div className="flex flex-col gap-1 items-start">
                          {e.industry_sector ? (
                            <span className="inline-flex items-center px-2 py-0.5 rounded-md text-xs font-medium bg-slate-100 text-slate-700 dark:bg-[#0f172a] dark:text-slate-200 border border-slate-200 dark:border-[rgba(148,163,184,0.16)]">
                              {e.industry_sector}
                            </span>
                          ) : (
                            <span className="text-xs text-slate-400 font-medium">Business / Enterprise</span>
                          )}
                          <span className="text-[11px] text-slate-500 dark:text-slate-400 font-medium">
                            {e.category_tag || 'Equine Business & Products'}
                          </span>
                          {e.business_status === 'defunct' && (
                            <span
                              className="inline-flex items-center gap-1 px-1.5 py-0.2 rounded text-[10px] font-medium bg-rose-50 text-rose-700 dark:bg-rose-500/10 dark:text-rose-300 border border-rose-200 dark:border-rose-500/20"
                              title={e.defunct_reason || 'Permanently Closed'}
                            >
                              <Ban className="w-2.5 h-2.5" strokeWidth={1.75} />
                              <span>Defunct / Closed</span>
                            </span>
                          )}
                        </div>
                      </td>

                      {/* Official Website */}
                      <td className="py-3 px-4">
                        {e.website_url ? (
                          <a
                            href={e.website_url.startsWith('http') ? e.website_url : `https://${e.website_url}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1.5 text-xs font-medium text-indigo-600 dark:text-indigo-400 hover:text-indigo-800 dark:hover:text-indigo-300 hover:underline max-w-[220px] truncate"
                            title={e.website_url}
                          >
                            <Link2 className="w-3.5 h-3.5 text-slate-400 shrink-0" strokeWidth={1.75} />
                            <span className="truncate">
                              {e.website_url.replace(/^https?:\/\//i, '').replace(/^www\./i, '')}
                            </span>
                          </a>
                        ) : (
                          <span className="text-xs text-slate-400">—</span>
                        )}
                      </td>

                      {/* Web Authority */}
                      <td className="py-3 px-4 text-center">
                        {e.domain_authority !== null && e.domain_authority !== undefined ? (
                          <span
                            className="text-xs font-medium text-slate-600 dark:text-slate-300 tabular-nums"
                            title="Web Authority from 1 to 100"
                          >
                            Web Authority {e.domain_authority}
                          </span>
                        ) : (
                          <span className="text-xs text-slate-400">—</span>
                        )}
                      </td>

                      {/* Monthly Pageviews */}
                      <td className="py-3 px-4 text-right font-semibold text-slate-700 dark:text-slate-200 text-xs tabular-nums">
                        {e.monthly_pageviews !== null && e.monthly_pageviews !== undefined ? (
                          <span>{formatNum(e.monthly_pageviews)}</span>
                        ) : (
                          <span className="text-slate-400">—</span>
                        )}
                      </td>

                      {/* Connected Platforms */}
                      <td className="py-3 px-4">
                        <SocialBadges
                          accounts={e.social_accounts}
                          onEditAccount={(acc) => onEditAccount && onEditAccount(acc, e)}
                        />
                      </td>

                      {/* Total Reach */}
                      <td className="py-3 px-4 text-right font-semibold text-slate-900 dark:text-[#f8fafc] text-xs tabular-nums">
                        {formatNum(e.total_followers)}
                      </td>
                    </>
                  ) : (
                    /* CREATOR VIEW COLUMNS */
                    <>
                      {/* Funnel Position & Progress */}
                      <td
                        className="py-3 px-4 min-w-[210px] cursor-pointer group hover:bg-slate-50 dark:hover:bg-[#1e293b]/40 transition-colors"
                        onClick={() => onEditAccount && onEditAccount(null, e)}
                        title="Click to view & edit Funnel milestones"
                      >
                        <div className="flex flex-col gap-1.5">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            {e.entity_type === 'partner' ? (
                              <span className={quietStatusBadge} title="Established Brand / Partner">
                                <Handshake className="w-3 h-3 text-slate-400" strokeWidth={1.75} />
                                <span>Business / Partner</span>
                              </span>
                            ) : e.funnel_stage === 'reach_out_application' || e.funnel_color === 'PURPLE' ? (
                              <span
                                className={quietStatusBadge}
                                title="Regular Content Collaborator: Reach out to have them fill out formal application"
                              >
                                <span className="w-1.5 h-1.5 rounded-full bg-violet-400 shrink-0"></span>
                                <span>Reach Out</span>
                              </span>
                            ) : e.funnel_color === 'RED' ? (
                              <span
                                className={quietStatusBadge}
                                title="Not interested - do not contact (Archived on file)"
                              >
                                <span className="w-1.5 h-1.5 rounded-full bg-rose-500 shrink-0"></span>
                                <span>Not Interested</span>
                              </span>
                            ) : e.funnel_color === 'GREEN' ? (
                              <span
                                className={quietStatusBadge}
                                title="Contacted once with scheduling calendar - need to schedule 1st call"
                              >
                                <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 shrink-0"></span>
                                <span>Need 1st Call</span>
                              </span>
                            ) : e.funnel_color === 'ORANGE' ? (
                              <span
                                className={quietStatusBadge}
                                title="Missed 1st call - need to reschedule"
                              >
                                <span className="w-1.5 h-1.5 rounded-full bg-amber-400 shrink-0"></span>
                                <span>Missed 1st Call</span>
                              </span>
                            ) : (
                              <>
                                {(e.funnel_stage === 'fully_completed' ||
                                  e.funnel_stage === 'requirements_confirmed' ||
                                  e.agreed_terms === 1 ||
                                  e.confirmed_requirements === 1) && (
                                  <span
                                    className={quietStatusBadge}
                                    title="Fully Completed: Agreed to Terms & Conditions (100% Funnel Progress)"
                                  >
                                    <Check className="w-3 h-3 text-teal-400 shrink-0" strokeWidth={1.75} />
                                    <span>Fully Completed</span>
                                  </span>
                                )}
                                {e.funnel_stage === 'terms_sent' && e.agreed_terms !== 1 && (
                                  <span className={quietStatusBadge} title="Terms & Conditions sent">
                                    <span className="w-1.5 h-1.5 rounded-full bg-indigo-400 shrink-0"></span>
                                    <span>Terms Sent</span>
                                  </span>
                                )}
                                {e.funnel_stage === 'call_completed_interested' && (
                                  <span className={quietStatusBadge} title="1st Call completed - wants to join">
                                    <span className="w-1.5 h-1.5 rounded-full bg-blue-400 shrink-0"></span>
                                    <span>Call Done</span>
                                  </span>
                                )}
                              </>
                            )}

                            {e.had_second_call === 1 && (
                              <span
                                className="inline-flex items-center gap-1 text-[10px] font-medium text-slate-600 bg-slate-100 border border-slate-200 dark:bg-[#0f172a] dark:text-slate-300 dark:border-[rgba(148,163,184,0.14)] px-1.5 py-0.2 rounded"
                                title="Completed 2nd Call"
                              >
                                <Phone className="w-2.5 h-2.5 text-slate-400" strokeWidth={1.75} />
                                <span>2nd Call</span>
                              </span>
                            )}
                          </div>

                          {/* Progress Bar & Subtext */}
                          {e.entity_type === 'partner' ? (
                            <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400 pt-0.5">
                              <span>Brand / Partner Collaboration</span>
                              <span className="font-medium text-slate-600 dark:text-slate-300">Established</span>
                            </div>
                          ) : (
                            <>
                              <div className="w-full bg-slate-100 dark:bg-slate-800 rounded-full h-1.5 overflow-hidden">
                                <div
                                  className={`h-1.5 rounded-full transition-all duration-500 ${
                                    e.funnel_color === 'RED'
                                      ? 'bg-rose-500/80'
                                      : e.funnel_stage === 'reach_out_application' || e.funnel_color === 'PURPLE'
                                      ? 'bg-violet-500/80'
                                      : e.funnel_progress >= 95
                                      ? 'bg-emerald-500/80'
                                      : e.funnel_progress >= 75
                                      ? 'bg-indigo-500/80'
                                      : e.funnel_progress >= 45
                                      ? 'bg-blue-500/80'
                                      : 'bg-amber-500/80'
                                  }`}
                                  style={{ width: `${Math.max(6, e.funnel_progress ?? 10)}%` }}
                                ></div>
                              </div>

                              <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                                <span>
                                  {e.date_applied ? `Applied: ${formatDate(e.date_applied)}` : 'Applied: On file'}
                                </span>
                                <span className="font-medium text-slate-700 dark:text-slate-300">
                                  {e.funnel_progress ?? 10}%
                                </span>
                              </div>

                              {/* Secondary Post-Onboarding Milestones & Brand Survey Checklist */}
                              {(e.funnel_progress >= 100 ||
                                e.agreed_terms === 1 ||
                                e.post_deliverables_submitted === 1 ||
                                e.exclusivity_status !== 'none' ||
                                e.brand_survey_completed === 1) && (
                                <div className="flex items-center gap-1 mt-0.5 flex-wrap">
                                  <span
                                    className={`inline-flex items-center gap-1 text-[10px] font-medium px-1.5 py-0.2 rounded border ${
                                      e.post_profile_verified === 1
                                        ? 'bg-slate-100 text-slate-700 border-slate-200 dark:bg-[#0f172a] dark:text-slate-200 dark:border-[rgba(148,163,184,0.18)]'
                                        : 'bg-slate-50 text-slate-400 border-slate-200 dark:bg-[#0f172a]/50 dark:text-slate-500 dark:border-[rgba(148,163,184,0.1)]'
                                    }`}
                                    title={
                                      e.post_profile_verified === 1
                                        ? 'Profile Verified: All active social accounts confirmed'
                                        : 'Profile Pending Verification'
                                    }
                                  >
                                    {e.post_profile_verified === 1 && (
                                      <Check className="w-2.5 h-2.5 text-emerald-500" strokeWidth={1.75} />
                                    )}
                                    <span>Profile</span>
                                  </span>

                                  <span
                                    className={`inline-flex items-center gap-1 text-[10px] font-medium px-1.5 py-0.2 rounded border ${
                                      e.post_deliverables_submitted === 1
                                        ? 'bg-slate-100 text-slate-700 border-slate-200 dark:bg-[#0f172a] dark:text-slate-200 dark:border-[rgba(148,163,184,0.18)]'
                                        : 'bg-slate-50 text-slate-400 border-slate-200 dark:bg-[#0f172a]/50 dark:text-slate-500 dark:border-[rgba(148,163,184,0.1)]'
                                    }`}
                                    title={
                                      e.post_deliverables_submitted === 1
                                        ? 'Deliverables In: Assets/materials received'
                                        : 'Deliverables Pending'
                                    }
                                  >
                                    {e.post_deliverables_submitted === 1 && (
                                      <Package className="w-2.5 h-2.5 text-teal-400" strokeWidth={1.75} />
                                    )}
                                    <span>Deliverables</span>
                                  </span>

                                  {e.exclusivity_status === 'signed_exclusive' || e.signed_exclusive === 1 ? (
                                    <span
                                      className="inline-flex items-center gap-1 text-[10px] font-medium px-1.5 py-0.2 rounded bg-slate-100 text-slate-700 dark:bg-[#0f172a] dark:text-amber-300 border border-slate-200 dark:border-[rgba(148,163,184,0.18)]"
                                      title="Signed Exclusive Representation"
                                    >
                                      <Award className="w-2.5 h-2.5 text-amber-400" strokeWidth={1.75} />
                                      <span>Signed Exclusive</span>
                                    </span>
                                  ) : e.exclusivity_status === 'interested' ? (
                                    <span
                                      className="inline-flex items-center gap-1 text-[10px] font-medium px-1.5 py-0.2 rounded bg-slate-100 text-slate-700 dark:bg-[#0f172a] dark:text-indigo-300 border border-slate-200 dark:border-[rgba(148,163,184,0.18)]"
                                      title="Exclusive: Indicated interest in exclusive brand partnership representation"
                                    >
                                      <Star className="w-2.5 h-2.5 text-indigo-400" strokeWidth={1.75} />
                                      <span>Exclusive: Interested</span>
                                    </span>
                                  ) : null}

                                  {e.brand_survey_completed === 1 && (
                                    <span
                                      className="inline-flex items-center gap-1 text-[10px] font-medium px-1.5 py-0.2 rounded bg-slate-100 text-slate-700 dark:bg-[#0f172a] dark:text-slate-200 border border-slate-200 dark:border-[rgba(148,163,184,0.18)]"
                                      title="12-Question Brand Partnership Survey Completed"
                                    >
                                      <ClipboardCheck className="w-2.5 h-2.5 text-sky-400" strokeWidth={1.75} />
                                      <span>Brand Survey (12Q)</span>
                                    </span>
                                  )}
                                </div>
                              )}
                            </>
                          )}
                        </div>
                      </td>

                      {/* Category / Type */}
                      <td className="py-3 px-4">
                        <div className="flex flex-col gap-1 items-start">
                          <span className="inline-flex items-center px-2 py-0.5 rounded-md text-xs font-medium border bg-slate-100 text-slate-700 dark:bg-[#0f172a] dark:text-slate-200 border-slate-200 dark:border-[rgba(148,163,184,0.16)]">
                            {e.category_tag || 'Creator'}
                          </span>
                          {e.entity_type === 'partner' ? (
                            <span className="text-[10px] font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">
                              Legacy Partner
                            </span>
                          ) : (
                            <span className="text-[10px] font-medium text-slate-500 dark:text-slate-400">
                              Creator Cohort
                            </span>
                          )}
                        </div>
                      </td>

                      {/* Disciplines */}
                      <td
                        className="py-3 px-4 text-xs text-slate-600 dark:text-slate-300 max-w-xs"
                        title={e.raw_disciplines ? `Original Submission:\n${e.raw_disciplines}` : e.disciplines?.join(', ') || '—'}
                      >
                        {e.disciplines && e.disciplines.length > 0 ? (
                          <div className="flex flex-wrap gap-1 items-center">
                            {e.disciplines.slice(0, 3).map((d, i) => (
                              <span
                                key={i}
                                className="inline-flex items-center px-1.5 py-0.5 rounded text-[11px] bg-slate-100 dark:bg-[#0f172a] text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-[rgba(148,163,184,0.14)]"
                              >
                                {d}
                              </span>
                            ))}
                            {e.disciplines.length > 3 && (
                              <span
                                className="text-[10px] text-slate-400 dark:text-slate-400 font-medium cursor-help"
                                title={e.disciplines.slice(3).join(', ')}
                              >
                                +{e.disciplines.length - 3} more
                              </span>
                            )}
                          </div>
                        ) : (
                          <span className="text-slate-400">—</span>
                        )}
                      </td>

                      {/* Connected Platforms */}
                      <td className="py-3 px-4">
                        <SocialBadges
                          accounts={e.social_accounts}
                          onEditAccount={(acc) => onEditAccount && onEditAccount(acc, e)}
                        />
                      </td>

                      {/* Monthly Impressions */}
                      <td className="py-3 px-4 text-right font-medium text-slate-600 dark:text-slate-300 text-xs tabular-nums">
                        {formatNum(e.monthly_impressions)}
                      </td>

                      {/* Total Followers */}
                      <td className="py-3 px-4 text-right font-semibold text-slate-900 dark:text-[#f8fafc] text-xs tabular-nums">
                        {formatNum(e.total_followers)}
                      </td>
                    </>
                  )}

                  {/* Actions */}
                  <td className="py-3 px-4 text-center whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() => onEditAccount && onEditAccount(null, e)}
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded-lg border transition-colors cursor-pointer ${
                        e.verification_status === 'broken'
                          ? 'bg-rose-50 hover:bg-rose-100 text-rose-700 border-rose-200 dark:bg-rose-500/10 dark:hover:bg-rose-500/20 dark:text-rose-200 dark:border-rose-500/25'
                          : 'bg-slate-100 hover:bg-slate-200 text-slate-700 border-slate-200 dark:bg-[#162033] dark:hover:bg-[#1c2940] dark:text-[#e2e8f0] dark:border-[rgba(148,163,184,0.2)]'
                      }`}
                      title={`Manage category & social handles for ${e.name}`}
                    >
                      <Pencil className="w-3 h-3 text-slate-400" strokeWidth={1.75} />
                      <span>{e.verification_status === 'broken' ? 'Fix Handle' : 'Manage / Funnel'}</span>
                    </button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* Pagination Footer */}
      <div className="px-4 py-3 border-t border-slate-200 dark:border-[rgba(148,163,184,0.14)] bg-slate-50/70 dark:bg-[#0f172a]/70 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs select-none">
        {/* Left Side: Range Summary & Rows-Per-Page */}
        <div className="flex flex-wrap items-center gap-4 text-slate-600 dark:text-slate-400">
          <span className="font-medium tabular-nums">
            {totalItems === 0
              ? 'Showing 0 of 0 entries'
              : `Showing ${(startIndex + 1).toLocaleString()}–${Math.min(startIndex + pageSize, totalItems).toLocaleString()} of ${totalItems.toLocaleString()} entries`}
          </span>

          <div className="flex items-center gap-2">
            <label htmlFor="directory-page-size" className="text-slate-500 dark:text-slate-400 font-medium">
              Rows per page:
            </label>
            <select
              id="directory-page-size"
              value={pageSize}
              onChange={handlePageSizeChange}
              className="px-2 py-1 rounded-lg border border-slate-300 dark:border-[rgba(148,163,184,0.2)] bg-white dark:bg-[#131c31] text-slate-800 dark:text-slate-200 font-medium focus:outline-none focus:ring-1 focus:ring-[#6366f1] transition-colors cursor-pointer tabular-nums"
            >
              <option value={25}>25</option>
              <option value={50}>50</option>
              <option value={100}>100</option>
              <option value={250}>250</option>
            </select>
          </div>
        </div>

        {/* Right Side: Numbered Page Buttons */}
        <div className="flex items-center gap-1.5 flex-wrap justify-center">
          <button
            type="button"
            onClick={() => handlePageChange(safeCurrentPage - 1)}
            disabled={safeCurrentPage <= 1}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-200 dark:border-[rgba(148,163,184,0.2)] bg-white dark:bg-[#162033] text-slate-700 dark:text-slate-300 font-medium hover:bg-slate-50 dark:hover:bg-[#1c2940] disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer"
            title="Previous page"
          >
            <ChevronLeft className="w-3.5 h-3.5" strokeWidth={1.75} />
            <span>Prev</span>
          </button>

          {paginationItems.map((item, idx) => {
            if (typeof item === 'string') {
              return (
                <span key={`ellipsis-${idx}`} className="px-2 py-1 text-slate-400 dark:text-slate-500 font-bold select-none">
                  …
                </span>
              );
            }
            const isActive = item === safeCurrentPage;
            return (
              <button
                key={`page-${item}`}
                type="button"
                onClick={() => handlePageChange(item)}
                className={`min-w-[30px] h-7 px-2 rounded-lg text-xs font-medium tabular-nums transition-all cursor-pointer ${
                  isActive
                    ? 'bg-[#4f46e5] text-white'
                    : 'border border-slate-200 dark:border-[rgba(148,163,184,0.18)] bg-white dark:bg-[#131c31] text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-[#1e293b]'
                }`}
                aria-current={isActive ? 'page' : undefined}
                title={`Go to page ${item}`}
              >
                {item}
              </button>
            );
          })}

          <button
            type="button"
            onClick={() => handlePageChange(safeCurrentPage + 1)}
            disabled={safeCurrentPage >= totalPages}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-200 dark:border-[rgba(148,163,184,0.2)] bg-white dark:bg-[#162033] text-slate-700 dark:text-slate-300 font-medium hover:bg-slate-50 dark:hover:bg-[#1c2940] disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer"
            title="Next page"
          >
            <span>Next</span>
            <ChevronRight className="w-3.5 h-3.5" strokeWidth={1.75} />
          </button>
        </div>
      </div>
    </div>
  );
}
