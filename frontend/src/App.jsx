import React, { useState, useEffect, useRef } from 'react';
import {
  Globe,
  Tv,
  PenTool,
  Settings,
  ChevronDown,
  ChevronUp,
  Download,
  FileSpreadsheet,
  Layers,
  HardDrive,
  Search,
  Zap,
  RefreshCw,
  Smartphone,
  Compass,
  Star,
  Archive,
  Eye,
  EyeOff,
  Target,
  MapPin,
  Users,
  Check,
  X,
  AlertTriangle,
  SlidersHorizontal,
  BarChart3
} from 'lucide-react';
import MetricCards from './components/MetricCards';
import DirectoryTable from './components/DirectoryTable';
import OverrideModal from './components/OverrideModal';
import BackupsModal from './components/BackupsModal';
import CurationHub from './components/CurationHub';
import BlogViewerModal from './components/BlogViewerModal';
import SyndicationQueueModal from './components/SyndicationQueueModal';
import DiscoverCreatorsModal from './components/DiscoverCreatorsModal';
import OOAnalyticsDashboard from './components/OOAnalyticsDashboard';
import TutorialOverlay from './components/TutorialOverlay';

const CATEGORIES = [
  'All',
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

const secondaryBtnClass =
  'px-2.5 py-1.5 bg-white hover:bg-slate-100 dark:bg-[#162033] dark:hover:bg-[#1c2940] text-slate-700 dark:text-[#e2e8f0] border border-slate-200 dark:border-[rgba(148,163,184,0.2)] rounded-lg text-xs font-medium transition-all flex items-center gap-1.5 cursor-pointer disabled:opacity-50 hover:-translate-y-px';

const primaryBtnClass =
  'px-3 py-1.5 bg-[#4f46e5] hover:bg-[#4338ca] disabled:opacity-50 text-white rounded-lg text-xs font-semibold shadow-xs transition-all flex items-center gap-1.5 cursor-pointer';

const quietPillBase =
  'px-2.5 py-1 rounded-lg text-xs font-medium transition-all cursor-pointer inline-flex items-center gap-1.5 shrink-0 border';

const quietPillInactive =
  'bg-slate-100 hover:bg-slate-200/80 text-slate-700 border-slate-200 dark:bg-[#0f172a] dark:hover:bg-[#1e293b] dark:text-slate-300 dark:border-[rgba(148,163,184,0.14)]';

const quietPillActive =
  'bg-indigo-50 text-indigo-950 border-indigo-500 dark:bg-[rgba(99,102,241,0.16)] dark:text-[#f8fafc] dark:border-[#6366f1]';

export default function App() {
  const [activeMainTab, setActiveMainTab] = useState(() => {
    try {
      const p = new URLSearchParams(window.location.search).get('tab');
      if (p === 'audience' || p === 'youtube') return p;
    } catch {}
    return 'network';
  }); // 'network' | 'youtube' | 'audience'
  const [entities, setEntities] = useState([]);
  const [summary, setSummary] = useState(null);
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('All');
  const [verificationFilter, setVerificationFilter] = useState('all'); // 'all' | 'needs_review' | 'broken' | 'verified'
  const [scope, setScope] = useState('roster'); // 'all' | 'roster' | 'archive'
  const [sectorFilter, setSectorFilter] = useState('all');
  const [daFilter, setDaFilter] = useState('all');
  const [websiteFilter, setWebsiteFilter] = useState('all');
  const [entityTypeFilter, setEntityTypeFilter] = useState('all'); // backward compatibility
  const [funnelFilter, setFunnelFilter] = useState('all'); // 'all' | 'need_1st_call' | 'missed_call' | 'wants_to_join' | 'terms_agreed' | 'complete' | 'signed_exclusive' | 'not_interested'
  const [locationSearch, setLocationSearch] = useState('');
  const [minFollowersFilter, setMinFollowersFilter] = useState('all');
  const [isSyndicationOpen, setIsSyndicationOpen] = useState(false);
  const [sort, setSort] = useState('total_followers');
  const [order, setOrder] = useState('desc');
  const [loading, setLoading] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [scraping, setScraping] = useState(false);
  const [statusMessage, setStatusMessage] = useState(null);
  const [isBackupsOpen, setIsBackupsOpen] = useState(false);
  const [isBlogModalOpen, setIsBlogModalOpen] = useState(false);
  const [isDiscoverModalOpen, setIsDiscoverModalOpen] = useState(false);
  const [isTutorialOpen, setIsTutorialOpen] = useState(false);
  const [showDefunct, setShowDefunct] = useState(false);
  const [deduplicating, setDeduplicating] = useState(false);
  const [isAdminMenuOpen, setIsAdminMenuOpen] = useState(false);
  const [isFunnelExpanded, setIsFunnelExpanded] = useState(true);
  const adminMenuRef = useRef(null);

  // Close admin menu on click outside
  useEffect(() => {
    function handleClickOutside(event) {
      if (adminMenuRef.current && !adminMenuRef.current.contains(event.target)) {
        setIsAdminMenuOpen(false);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // Manual Override Modal state
  const [modalConfig, setModalConfig] = useState({
    isOpen: false,
    account: null,
    entity: null
  });

  const fetchData = async () => {
    setLoading(true);
    try {
      const q = new URLSearchParams({ search, category, sort, order });
      if (scope !== 'all') {
        q.set('scope', scope);
      }
      if (verificationFilter !== 'all') {
        q.set('verification', verificationFilter);
      }
      if (scope === 'archive') {
        if (sectorFilter !== 'all') {
          q.set('industry_sector', sectorFilter);
        }
        if (daFilter !== 'all') {
          q.set('da_range', daFilter);
        }
        if (websiteFilter !== 'all') {
          q.set('website_status', websiteFilter);
        }
      } else {
        if (funnelFilter !== 'all') {
          q.set('funnel_stage', funnelFilter);
        }
      }
      if (showDefunct) {
        q.set('show_defunct', 'true');
      }
      if (locationSearch && locationSearch.trim()) {
        q.set('location', locationSearch.trim());
      }
      if (minFollowersFilter && minFollowersFilter !== 'all') {
        q.set('min_followers', minFollowersFilter);
      }
      const res = await fetch('/api/entities?' + q.toString());
      const data = await res.json();
      setEntities(data.entities || []);
      setSummary(data.summary || null);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, [search, category, sort, order, verificationFilter, scope, sectorFilter, daFilter, websiteFilter, funnelFilter, showDefunct, locationSearch, minFollowersFilter]);

  const handleSort = (field) => {
    if (sort === field) {
      setOrder(order === 'asc' ? 'desc' : 'asc');
    } else {
      setSort(field);
      setOrder('desc');
    }
  };

  const triggerSync = async () => {
    setSyncing(true);
    setStatusMessage('Syncing data from Google Sheets & Local Ingestion...');
    try {
      await fetch('/api/sync/manual', { method: 'POST' });
      await fetchData();
      setStatusMessage('Sync complete! Cohort and Funnel positions updated.');
      setTimeout(() => setStatusMessage(null), 5000);
    } catch (err) {
      alert('Sync failed: ' + err.message);
      setStatusMessage(null);
    } finally {
      setSyncing(false);
    }
  };

  const triggerScrapeAll = async () => {
    setScraping(true);
    setStatusMessage('Initiating background scraping across YouTube, TikTok & Instagram...');
    try {
      await fetch('/api/sync/enrich', { method: 'POST' });
      setStatusMessage('Live scrape job started in background. Refreshing live numbers periodically.');
      setTimeout(async () => {
        await fetchData();
        setScraping(false);
        setStatusMessage('Background live enrichment is running; refreshed latest counts.');
        setTimeout(() => setStatusMessage(null), 4000);
      }, 10000);
    } catch (err) {
      alert('Enrichment failed: ' + err.message);
      setScraping(false);
      setStatusMessage(null);
    }
  };

  const triggerDeduplicate = async () => {
    setDeduplicating(true);
    setStatusMessage('Running Cross-List Deduplication with safety backup...');
    try {
      const res = await fetch('/api/sync/deduplicate', { method: 'POST' });
      const data = await res.json();
      await fetchData();
      setStatusMessage(`Deduplication finished: Merged ${data.duplicatesMerged} duplicates, consolidated ${data.socialAccountsConsolidated} accounts. Clean records: ${data.finalEntityCount}.`);
      setTimeout(() => setStatusMessage(null), 6000);
    } catch (err) {
      alert('Deduplication failed: ' + err.message);
      setStatusMessage(null);
    } finally {
      setDeduplicating(false);
    }
  };

  const handleOpenEdit = (account = null, entity = null) => {
    setModalConfig({
      isOpen: true,
      account,
      entity: entity || (account ? entities.find(e => e.id === account.entity_id) : null)
    });
  };

  const handleCloseEdit = () => {
    setModalConfig({ isOpen: false, account: null, entity: null });
  };

  const handleAccountSaved = (updatedAccounts, updatedEntity) => {
    setStatusMessage(`Saved updates for ${updatedEntity.name} (${updatedEntity.funnel_stage_label || 'Funnel updated'}).`);
    setTimeout(() => setStatusMessage(null), 5000);
    fetchData();
  };

  const counts = summary?.counts || {};
  const funnelCounts = summary?.funnel_counts || {};
  const isYouTubeTab = activeMainTab === 'youtube' || activeMainTab === 'curation';
  const isAudienceTab = activeMainTab === 'audience';
  const isNetworkTab = !isYouTubeTab && !isAudienceTab;

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-[#0b1120] text-slate-800 dark:text-slate-100 px-4 py-4 md:px-6 md:py-5 font-sans">
      {/* Top Header: Branding Left, Segmented Switcher Center, Context-Aware Actions Right */}
      <header className="flex flex-col xl:flex-row xl:items-center justify-between gap-3 mb-4 pb-3.5 border-b border-slate-200 dark:border-[rgba(148,163,184,0.14)]">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-slate-900 dark:text-[#f8fafc]">
            StreamHorse Engine
          </h1>
          <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
            Creator &amp; Partner CRM · 10 Worlds Studio · v3.0 Local-First
          </p>
        </div>

        {/* Top-Level Workspace Switcher */}
        <div
          data-tour="hub-switcher"
          className="inline-flex items-center gap-1 bg-slate-200/80 dark:bg-[#131c31] p-1 rounded-xl self-start xl:self-auto border border-slate-300/60 dark:border-[rgba(148,163,184,0.14)]"
        >
          <button
            type="button"
            onClick={() => setActiveMainTab('network')}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer flex items-center gap-1.5 ${
              isNetworkTab
                ? 'bg-white dark:bg-[#4f46e5] text-slate-900 dark:text-white shadow-xs'
                : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
            }`}
          >
            <Globe className="w-3.5 h-3.5 shrink-0" strokeWidth={1.75} />
            <span>Network CRM</span>
            <span
              className={`px-1.5 py-0.2 rounded text-[10px] font-semibold tabular-nums ${
                isNetworkTab
                  ? 'bg-slate-100 text-slate-700 dark:bg-white/15 dark:text-white'
                  : 'bg-slate-300/60 dark:bg-slate-800 text-slate-600 dark:text-slate-400'
              }`}
            >
              {summary?.scope_counts?.all ? summary.scope_counts.all.toLocaleString() : '—'}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setActiveMainTab('youtube')}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer flex items-center gap-1.5 ${
              isYouTubeTab
                ? 'bg-white dark:bg-[#4f46e5] text-slate-900 dark:text-white shadow-xs'
                : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
            }`}
          >
            <Tv className="w-3.5 h-3.5 shrink-0" strokeWidth={1.75} />
            <span>YouTube Studio</span>
            <span
              className={`px-1.5 py-0.2 rounded text-[10px] font-semibold ${
                isYouTubeTab
                  ? 'bg-slate-100 text-slate-700 dark:bg-white/15 dark:text-white'
                  : 'bg-slate-300/60 dark:bg-slate-800 text-slate-600 dark:text-slate-400'
              }`}
            >
              10 Worlds
            </span>
          </button>

          <button
            type="button"
            onClick={() => setActiveMainTab('audience')}
            data-tour="audience-tab"
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer flex items-center gap-1.5 ${
              isAudienceTab
                ? 'bg-white dark:bg-[#4f46e5] text-slate-900 dark:text-white shadow-xs'
                : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
            }`}
            title="Owned & Operated First-Party OAuth Analytics & Audience Demographics"
          >
            <BarChart3 className="w-3.5 h-3.5 shrink-0" strokeWidth={1.75} />
            <span>Audience &amp; KPIs</span>
          </button>

          <button
            type="button"
            onClick={() => setIsBlogModalOpen(true)}
            className="px-3 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer flex items-center gap-1.5 text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100 hover:bg-white/60 dark:hover:bg-[#1e293b]"
            title="Open 11-Article Studio & AI Countdown Show Script"
          >
            <PenTool className="w-3.5 h-3.5 shrink-0" strokeWidth={1.75} />
            <span>Blog Studio</span>
          </button>
        </div>

        {/* Context-Aware Action Toolbar */}
        <div className="flex flex-wrap items-center gap-1.5">
          {/* Network Tab Actions */}
          {isNetworkTab && (
            <>
              {/* Grouped Data & Admin Dropdown */}
              <div className="relative" ref={adminMenuRef}>
                <button
                  type="button"
                  data-tour="admin-menu-btn"
                  onClick={() => setIsAdminMenuOpen(prev => !prev)}
                  className={secondaryBtnClass}
                  title="Export sheets, clean duplicates, and manage USB cohort backups"
                >
                  <Settings className="w-3.5 h-3.5 text-slate-400" strokeWidth={1.75} />
                  <span>Data &amp; Admin</span>
                  {isAdminMenuOpen ? (
                    <ChevronUp className="w-3 h-3 text-slate-400" strokeWidth={1.75} />
                  ) : (
                    <ChevronDown className="w-3 h-3 text-slate-400" strokeWidth={1.75} />
                  )}
                </button>

                {isAdminMenuOpen && (
                  <div className="absolute right-0 top-full mt-1.5 w-60 bg-white dark:bg-[#131c31] border border-slate-200 dark:border-[rgba(148,163,184,0.2)] rounded-xl shadow-xl py-1.5 z-50 text-xs">
                    <div className="px-3 py-1 text-[10px] font-semibold text-slate-400 uppercase tracking-wider">
                      Reports &amp; Offline Review
                    </div>
                    <a
                      href="/api/export/unverified-csv"
                      download="unverified_creators_review.csv"
                      className="px-3.5 py-2 hover:bg-slate-50 dark:hover:bg-[#1e293b] text-slate-700 dark:text-slate-200 flex items-center gap-2 no-underline"
                      onClick={() => setIsAdminMenuOpen(false)}
                    >
                      <Download className="w-3.5 h-3.5 text-slate-400" strokeWidth={1.75} />
                      <span>Review CSV</span>
                    </a>
                    <a
                      href="/api/export/unverified-xlsx"
                      download="unverified_creators_review.xlsx"
                      className="px-3.5 py-2 hover:bg-slate-50 dark:hover:bg-[#1e293b] text-slate-700 dark:text-slate-200 flex items-center gap-2 no-underline"
                      onClick={() => setIsAdminMenuOpen(false)}
                    >
                      <FileSpreadsheet className="w-3.5 h-3.5 text-slate-400" strokeWidth={1.75} />
                      <span>Review Excel</span>
                    </a>

                    <div className="my-1 border-t border-slate-100 dark:border-[rgba(148,163,184,0.14)]"></div>
                    <div className="px-3 py-1 text-[10px] font-semibold text-slate-400 uppercase tracking-wider">
                      Hygiene &amp; Safety
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setIsAdminMenuOpen(false);
                        triggerDeduplicate();
                      }}
                      disabled={deduplicating || syncing || scraping}
                      className="w-full text-left px-3.5 py-2 hover:bg-slate-50 dark:hover:bg-[#1e293b] text-slate-700 dark:text-slate-200 flex items-center gap-2 cursor-pointer disabled:opacity-50"
                    >
                      <Layers className="w-3.5 h-3.5 text-slate-400" strokeWidth={1.75} />
                      <span>{deduplicating ? 'Deduplicating...' : 'Deduplicate Records'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setIsAdminMenuOpen(false);
                        setIsBackupsOpen(true);
                      }}
                      className="w-full text-left px-3.5 py-2 hover:bg-slate-50 dark:hover:bg-[#1e293b] text-slate-700 dark:text-slate-200 flex items-center gap-2 cursor-pointer"
                    >
                      <HardDrive className="w-3.5 h-3.5 text-slate-400" strokeWidth={1.75} />
                      <span>Backups &amp; USB Sync</span>
                    </button>
                  </div>
                )}
              </div>

              <button
                data-tour="scrape-live-btn"
                onClick={triggerScrapeAll}
                disabled={scraping || syncing}
                className={secondaryBtnClass}
                title="Scrape live follower counts across YouTube, TikTok, and Instagram"
              >
                <Zap className="w-3.5 h-3.5 text-slate-400" strokeWidth={1.75} />
                <span>{scraping ? 'Scraping...' : 'Scrape All Live'}</span>
              </button>

              <button
                data-tour="sync-sheet-btn"
                onClick={triggerSync}
                disabled={syncing || scraping}
                className={secondaryBtnClass}
              >
                <RefreshCw className={`w-3.5 h-3.5 text-slate-400 ${syncing ? 'animate-spin' : ''}`} strokeWidth={1.75} />
                <span>{syncing ? 'Syncing...' : 'Sync from Sheet'}</span>
              </button>
            </>
          )}

          {/* YouTube Curation Tab Secondary Actions */}
          {isYouTubeTab && (
            <button
              onClick={() => setIsBackupsOpen(true)}
              className={secondaryBtnClass}
              title="Manage weekly cohort backups & multi-device USB merges"
            >
              <HardDrive className="w-3.5 h-3.5 text-slate-400" strokeWidth={1.75} />
              <span>Backups &amp; USB Sync</span>
            </button>
          )}

          {/* Instagram Collaborator Syndication Queue Button */}
          <button
            data-tour="syndication-btn"
            onClick={() => setIsSyndicationOpen(true)}
            className={secondaryBtnClass}
            title="Open Instagram Collaborator Syndication Queue (Threads, X, Shorts)"
          >
            <Smartphone className="w-3.5 h-3.5 text-slate-400" strokeWidth={1.75} />
            <span>Collaborator Syndication</span>
          </button>

          {/* Interactive Guided Tutorial Button */}
          <button
            type="button"
            onClick={() => setIsTutorialOpen(true)}
            aria-label="Start interactive application tutorial"
            className={secondaryBtnClass}
            title="Start interactive guided walkthrough of every feature"
          >
            <Compass className="w-3.5 h-3.5 text-slate-400" strokeWidth={1.75} />
            <span>Tutorial</span>
          </button>

          {/* Single Primary CTA on Network CRM */}
          {isNetworkTab && (
            <button
              type="button"
              data-tour="discover-creators-btn"
              onClick={() => setIsDiscoverModalOpen(true)}
              className={primaryBtnClass}
              title="Discover new equestrian creators across Instagram, TikTok, and YouTube"
            >
              <Search className="w-3.5 h-3.5" strokeWidth={1.75} />
              <span>Discover New Creators</span>
            </button>
          )}
        </div>
      </header>

      {/* Global Status Message Toast */}
      {statusMessage && (
        <div className="mb-4 px-3.5 py-2.5 rounded-lg bg-indigo-50 dark:bg-[#131c31] border border-indigo-200 dark:border-[#6366f1]/40 text-indigo-800 dark:text-indigo-200 text-xs font-medium flex items-center justify-between">
          <span>{statusMessage}</span>
          <button
            onClick={() => setStatusMessage(null)}
            className="text-slate-400 hover:text-slate-700 dark:hover:text-white ml-4 cursor-pointer"
            aria-label="Dismiss status message"
          >
            <X className="w-3.5 h-3.5" strokeWidth={1.75} />
          </button>
        </div>
      )}

      {/* TAB CONTENT 1: 10 WORLDS CURATION STUDIO */}
      {isYouTubeTab && <CurationHub />}

      {/* TAB CONTENT 2: O&O FIRST-PARTY AUDIENCE & KPIS */}
      {isAudienceTab && <OOAnalyticsDashboard />}

      {/* TAB CONTENT 3: NETWORK DIRECTORY CRM & WORKFLOW */}
      {isNetworkTab && (
        <>
          {/* Row 1: Top Scope Control Bar */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 mb-3">
            <div className="flex items-center gap-2">
              <div
                data-tour="scope-switcher"
                className="inline-flex rounded-lg border border-slate-200 dark:border-[rgba(148,163,184,0.14)] p-0.5 bg-white dark:bg-[#131c31]"
              >
                <button
                  type="button"
                  onClick={() => {
                    setScope('all');
                    setEntityTypeFilter('all');
                    if (['domain_authority', 'monthly_pageviews'].includes(sort)) {
                      setSort('total_followers');
                    }
                  }}
                  className={`px-3 py-1 rounded-md text-xs font-medium transition-all cursor-pointer flex items-center gap-1.5 ${
                    scope === 'all'
                      ? 'bg-slate-900 text-white dark:bg-[#4f46e5] shadow-2xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  <span>All Entities</span>
                  <span className="text-[11px] opacity-75 tabular-nums">
                    ({summary?.scope_counts?.all ? summary.scope_counts.all.toLocaleString() : '—'})
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setScope('roster');
                    setEntityTypeFilter('creator');
                    if (['domain_authority', 'monthly_pageviews'].includes(sort)) {
                      setSort('total_followers');
                    }
                  }}
                  className={`px-3 py-1 rounded-md text-xs font-medium transition-all cursor-pointer flex items-center gap-1.5 ${
                    scope === 'roster'
                      ? 'bg-slate-900 text-white dark:bg-[#4f46e5] shadow-2xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  <Star className="w-3.5 h-3.5 shrink-0" strokeWidth={1.75} />
                  <span>Creator &amp; Partner Roster</span>
                  {summary?.scope_counts?.roster && (
                    <span
                      className={`px-1.5 py-0.2 rounded text-[10px] font-semibold tabular-nums ${
                        scope === 'roster'
                          ? 'bg-white/20 text-white'
                          : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400'
                      }`}
                    >
                      {summary.scope_counts.roster.toLocaleString()}
                    </span>
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setScope('archive');
                    setEntityTypeFilter('partner');
                    if (sort === 'funnel_progress' || sort === 'monthly_impressions') {
                      setSort('domain_authority');
                    }
                  }}
                  className={`px-3 py-1 rounded-md text-xs font-medium transition-all cursor-pointer flex items-center gap-1.5 ${
                    scope === 'archive'
                      ? 'bg-slate-900 text-white dark:bg-[#4f46e5] shadow-2xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  <Archive className="w-3.5 h-3.5 shrink-0" strokeWidth={1.75} />
                  <span>Greater Business Archive</span>
                  {summary?.scope_counts?.archive && (
                    <span
                      className={`px-1.5 py-0.2 rounded text-[10px] font-semibold tabular-nums ${
                        scope === 'archive'
                          ? 'bg-white/20 text-white'
                          : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400'
                      }`}
                    >
                      {summary.scope_counts.archive.toLocaleString()}
                    </span>
                  )}
                </button>
              </div>
            </div>

            <div className="text-xs text-slate-500 dark:text-slate-400 font-medium tabular-nums">
              Showing <strong className="text-slate-800 dark:text-[#f8fafc]">{entities.length}</strong> matching records
            </div>
          </div>

          {/* Row 2: Compact KPI Strip */}
          <MetricCards summary={summary} scope={scope} />

          {/* Row 3: Unified Filter Bar + Funnel/Archive Bar */}
          <div className="mb-4 p-3 bg-white dark:bg-[#131c31] border border-slate-200 dark:border-[rgba(148,163,184,0.14)] rounded-xl space-y-2.5">
            {/* Search, Category & Live Social Status */}
            <div data-tour="search-status-bar" className="flex flex-col xl:flex-row items-stretch xl:items-center justify-between gap-2.5">
              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 flex-1 min-w-0">
                <div className="relative w-full sm:w-72">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" strokeWidth={1.75} />
                  <input
                    type="text"
                    placeholder={
                      scope === 'archive'
                        ? 'Search businesses, sector, domain, email...'
                        : scope === 'roster'
                        ? 'Search creators, partners, discipline, email...'
                        : 'Search all entities, domain, discipline, email...'
                    }
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    className="w-full pl-8 pr-3 py-1.5 rounded-lg border border-slate-200 dark:border-[rgba(148,163,184,0.18)] bg-slate-50 dark:bg-[#0f172a] text-xs text-slate-800 dark:text-slate-100 placeholder:text-slate-500 focus:outline-none focus:ring-1 focus:ring-[#6366f1]"
                  />
                </div>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  className="w-full sm:w-52 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-[rgba(148,163,184,0.18)] bg-slate-50 dark:bg-[#0f172a] text-xs font-medium text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-1 focus:ring-[#6366f1] cursor-pointer"
                >
                  {CATEGORIES.map(c => (
                    <option key={c} value={c}>
                      {c === 'All' ? 'All Categories' : c}
                    </option>
                  ))}
                </select>
              </div>

              {/* Live Social Status Segmented Pills */}
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider mr-0.5">
                  Live Social Status:
                </span>
                <button
                  onClick={() => setVerificationFilter('all')}
                  className={`${quietPillBase} ${
                    verificationFilter === 'all' ? quietPillActive : quietPillInactive
                  }`}
                >
                  <span>All</span>
                  <span className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                    {counts.total ?? '—'}
                  </span>
                </button>
                <button
                  onClick={() => setVerificationFilter('needs_review')}
                  className={`${quietPillBase} ${
                    verificationFilter === 'needs_review' ? quietPillActive : quietPillInactive
                  }`}
                >
                  <span className="w-1.5 h-1.5 rounded-full bg-amber-400 shrink-0"></span>
                  <span>Needs Review</span>
                  <span className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                    {counts.needs_review ?? '—'}
                  </span>
                </button>
                <button
                  onClick={() => setVerificationFilter('broken')}
                  className={`${quietPillBase} ${
                    verificationFilter === 'broken' ? quietPillActive : quietPillInactive
                  }`}
                >
                  <span className="w-1.5 h-1.5 rounded-full bg-rose-500 shrink-0"></span>
                  <span>Broken</span>
                  <span className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                    {counts.broken ?? '—'}
                  </span>
                </button>
                <button
                  onClick={() => setVerificationFilter('verified')}
                  className={`${quietPillBase} ${
                    verificationFilter === 'verified' ? quietPillActive : quietPillInactive
                  }`}
                >
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 shrink-0"></span>
                  <span>Complete Verification</span>
                  <span className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                    {counts.verified ?? '—'}
                  </span>
                </button>
              </div>
            </div>

            {/* Compact Sub-row: Location, Min Following & Filters/Funnel Toggle */}
            <div
              data-tour="location-reach-bar"
              className="flex flex-col lg:flex-row lg:items-center justify-between gap-2 pt-2.5 border-t border-slate-100 dark:border-[rgba(148,163,184,0.1)]"
            >
              <div className="flex flex-wrap items-center gap-1.5 flex-1">
                <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider inline-flex items-center gap-1 mr-0.5">
                  <MapPin className="w-3.5 h-3.5 text-slate-400" strokeWidth={1.75} />
                  <span>Location:</span>
                </span>
                <div className="relative">
                  <input
                    type="text"
                    placeholder="City, state, or hub..."
                    value={locationSearch}
                    onChange={(e) => setLocationSearch(e.target.value)}
                    className="pl-2.5 pr-6 py-1 text-xs rounded-lg border border-slate-200 dark:border-[rgba(148,163,184,0.18)] bg-slate-50 dark:bg-[#0f172a] text-slate-800 dark:text-slate-100 w-40 focus:outline-none focus:ring-1 focus:ring-[#6366f1]"
                  />
                  {locationSearch && (
                    <button
                      onClick={() => setLocationSearch('')}
                      className="absolute right-1.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
                      aria-label="Clear location filter"
                    >
                      <X className="w-3 h-3" strokeWidth={1.75} />
                    </button>
                  )}
                </div>
                <div className="flex flex-wrap items-center gap-1">
                  {['Long Island', 'Wellington', 'Lexington', 'Ocala', 'London'].map(hub => (
                    <button
                      key={hub}
                      onClick={() => setLocationSearch(locationSearch.toLowerCase() === hub.toLowerCase() ? '' : hub)}
                      className={`px-2 py-0.5 rounded-md text-[11px] font-medium transition-all cursor-pointer border ${
                        locationSearch.toLowerCase() === hub.toLowerCase()
                          ? 'bg-indigo-50 text-indigo-950 border-indigo-500 dark:bg-[rgba(99,102,241,0.16)] dark:text-[#f8fafc] dark:border-[#6366f1]'
                          : 'bg-slate-100 dark:bg-[#0f172a] text-slate-600 dark:text-slate-300 border-slate-200 dark:border-[rgba(148,163,184,0.14)] hover:bg-slate-200/70 dark:hover:bg-[#1e293b]'
                      }`}
                    >
                      {hub}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <div className="flex items-center gap-1.5">
                  <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider inline-flex items-center gap-1">
                    <Users className="w-3.5 h-3.5 text-slate-400" strokeWidth={1.75} />
                    <span>Min Following:</span>
                  </span>
                  <select
                    value={minFollowersFilter}
                    onChange={(e) => setMinFollowersFilter(e.target.value)}
                    className="px-2.5 py-1 rounded-lg border border-slate-200 dark:border-[rgba(148,163,184,0.18)] bg-slate-50 dark:bg-[#0f172a] text-xs font-medium text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-1 focus:ring-[#6366f1] cursor-pointer"
                  >
                    <option value="all">Any</option>
                    <option value="10000">10K+</option>
                    <option value="25000">25K+</option>
                    <option value="100000">100K+</option>
                    <option value="500000">500K+</option>
                  </select>
                </div>

                <button
                  type="button"
                  onClick={() => setIsFunnelExpanded(prev => !prev)}
                  className="px-2.5 py-1 rounded-lg border border-slate-200 dark:border-[rgba(148,163,184,0.18)] bg-slate-100 dark:bg-[#162033] hover:bg-slate-200/70 dark:hover:bg-[#1c2940] text-slate-700 dark:text-slate-200 text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <SlidersHorizontal className="w-3.5 h-3.5 text-slate-400" strokeWidth={1.75} />
                  <span>{scope === 'archive' ? 'Filters' : 'Filters & Funnel'}</span>
                  {isFunnelExpanded ? (
                    <ChevronUp className="w-3 h-3 text-slate-400" strokeWidth={1.75} />
                  ) : (
                    <ChevronDown className="w-3 h-3 text-slate-400" strokeWidth={1.75} />
                  )}
                </button>
              </div>
            </div>

            {/* Conditional Workflow Row: Business Filters (Archive) vs Creator Funnel (Roster/All) */}
            {isFunnelExpanded && (
              <div className="pt-2.5 border-t border-slate-100 dark:border-[rgba(148,163,184,0.1)]">
                {scope === 'archive' ? (
                  <div
                    data-tour="archive-filters"
                    className="flex flex-wrap items-center justify-between w-full gap-2.5 text-xs text-slate-700 dark:text-slate-300"
                  >
                    <div className="flex flex-wrap items-center gap-2.5">
                      <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 flex items-center gap-1 shrink-0">
                        <Archive className="w-3.5 h-3.5 text-slate-400" strokeWidth={1.75} />
                        <span>Business Filters:</span>
                      </span>

                      {/* Industry Sector Filter */}
                      <div className="flex items-center gap-1.5">
                        <label className="text-[11px] font-medium text-slate-500 dark:text-slate-400 shrink-0">Sector:</label>
                        <select
                          value={sectorFilter}
                          onChange={(e) => setSectorFilter(e.target.value)}
                          className="px-2.5 py-1 rounded-lg border border-slate-200 dark:border-[rgba(148,163,184,0.18)] bg-slate-50 dark:bg-[#0f172a] text-xs font-medium text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-1 focus:ring-[#6366f1] cursor-pointer max-w-[200px]"
                        >
                          <option value="all">All Sectors ({summary?.scope_counts?.archive?.toLocaleString() ?? '—'})</option>
                          {(summary?.sectors || []).map(s => (
                            <option key={s} value={s}>{s}</option>
                          ))}
                        </select>
                      </div>

                      {/* Web Authority Score Range */}
                      <div className="flex items-center gap-1.5">
                        <label className="text-[11px] font-medium text-slate-500 dark:text-slate-400 shrink-0">Web Authority:</label>
                        <select
                          value={daFilter}
                          onChange={(e) => setDaFilter(e.target.value)}
                          className="px-2.5 py-1 rounded-lg border border-slate-200 dark:border-[rgba(148,163,184,0.18)] bg-slate-50 dark:bg-[#0f172a] text-xs font-medium text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-1 focus:ring-[#6366f1] cursor-pointer"
                        >
                          <option value="all">All Scores</option>
                          <option value="high">High Authority (60+)</option>
                          <option value="medium">Medium Authority (35–59)</option>
                          <option value="low">Emerging Authority (1–34)</option>
                          <option value="missing">Unranked / No Score</option>
                        </select>
                      </div>

                      {/* Website Status Filter */}
                      <div className="flex items-center gap-1.5">
                        <label className="text-[11px] font-medium text-slate-500 dark:text-slate-400 shrink-0">Website:</label>
                        <select
                          value={websiteFilter}
                          onChange={(e) => setWebsiteFilter(e.target.value)}
                          className="px-2.5 py-1 rounded-lg border border-slate-200 dark:border-[rgba(148,163,184,0.18)] bg-slate-50 dark:bg-[#0f172a] text-xs font-medium text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-1 focus:ring-[#6366f1] cursor-pointer"
                        >
                          <option value="all">All Websites</option>
                          <option value="has_website">Has Official Website</option>
                          <option value="no_website">Missing Website</option>
                        </select>
                      </div>

                      {/* Reset Filters button if active */}
                      {(sectorFilter !== 'all' || daFilter !== 'all' || websiteFilter !== 'all') && (
                        <button
                          onClick={() => {
                            setSectorFilter('all');
                            setDaFilter('all');
                            setWebsiteFilter('all');
                          }}
                          className="px-2 py-0.5 rounded text-[11px] font-medium text-slate-500 hover:text-slate-700 dark:hover:text-slate-200 underline cursor-pointer"
                        >
                          Reset Filters
                        </button>
                      )}
                    </div>

                    {/* Defunct Toggle */}
                    <div className="flex items-center gap-2">
                      <button
                        onClick={() => setShowDefunct(prev => !prev)}
                        className={`${quietPillBase} ${showDefunct ? quietPillActive : quietPillInactive}`}
                        title="Toggle displaying permanently closed or defunct business listings"
                      >
                        {showDefunct ? (
                          <Eye className="w-3.5 h-3.5 text-slate-400" strokeWidth={1.75} />
                        ) : (
                          <EyeOff className="w-3.5 h-3.5 text-slate-400" strokeWidth={1.75} />
                        )}
                        <span>{showDefunct ? 'Showing Defunct / Closed' : 'Show Defunct / Closed'}</span>
                        {summary?.defunct_count > 0 && (
                          <span className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                            {summary.defunct_count}
                          </span>
                        )}
                      </button>
                    </div>
                  </div>
                ) : (
                  <div data-tour="funnel-bar" className="flex flex-wrap items-center gap-1.5">
                    <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider mr-1 inline-flex items-center gap-1 shrink-0">
                      <Target className="w-3.5 h-3.5 text-slate-400" strokeWidth={1.75} />
                      <span>Funnel:</span>
                    </span>

                    <button
                      onClick={() => setFunnelFilter('all')}
                      className={`${quietPillBase} ${funnelFilter === 'all' ? quietPillActive : quietPillInactive}`}
                    >
                      <span>All</span>
                      <span className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                        {funnelCounts.total ?? '—'}
                      </span>
                    </button>

                    <button
                      onClick={() => setFunnelFilter('reach_out_application')}
                      className={`${quietPillBase} ${
                        funnelFilter === 'reach_out_application' ? quietPillActive : quietPillInactive
                      }`}
                      title="Regular content collaborators awaiting formal application outreach"
                    >
                      <span className="w-1.5 h-1.5 rounded-full bg-violet-400 shrink-0"></span>
                      <span>Reach Out</span>
                      <span className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                        {funnelCounts.reach_out_application ?? 0}
                      </span>
                    </button>

                    <button
                      onClick={() => setFunnelFilter('need_1st_call')}
                      className={`${quietPillBase} ${
                        funnelFilter === 'need_1st_call' ? quietPillActive : quietPillInactive
                      }`}
                      title="Contacted once with scheduling calendar link, waiting for 1st call"
                    >
                      <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 shrink-0"></span>
                      <span>Need 1st Call</span>
                      <span className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                        {funnelCounts.need_1st_call ?? 0}
                      </span>
                    </button>

                    <button
                      onClick={() => setFunnelFilter('missed_call')}
                      className={`${quietPillBase} ${
                        funnelFilter === 'missed_call' ? quietPillActive : quietPillInactive
                      }`}
                      title="Missed 1st call, needs rescheduling"
                    >
                      <span className="w-1.5 h-1.5 rounded-full bg-amber-400 shrink-0"></span>
                      <span>Missed Call</span>
                      <span className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                        {funnelCounts.missed_call ?? 0}
                      </span>
                    </button>

                    <button
                      onClick={() => setFunnelFilter('wants_to_join')}
                      className={`${quietPillBase} ${
                        funnelFilter === 'wants_to_join' ? quietPillActive : quietPillInactive
                      }`}
                      title="Had 1st call, interested in moving forward into the rest of the funnel"
                    >
                      <span className="w-1.5 h-1.5 rounded-full bg-blue-400 shrink-0"></span>
                      <span>Call Done</span>
                      <span className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                        {funnelCounts.wants_to_join ?? 0}
                      </span>
                    </button>

                    <button
                      onClick={() => setFunnelFilter('terms_sent')}
                      className={`${quietPillBase} ${
                        funnelFilter === 'terms_sent' ? quietPillActive : quietPillInactive
                      }`}
                      title="Terms & Conditions Document Sent (80% Progress)"
                    >
                      <span className="w-1.5 h-1.5 rounded-full bg-indigo-400 shrink-0"></span>
                      <span>Terms Sent</span>
                      <span className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                        {funnelCounts.terms_sent ?? 0}
                      </span>
                    </button>

                    <button
                      onClick={() => setFunnelFilter('complete')}
                      className={`${quietPillBase} ${
                        funnelFilter === 'complete' ? quietPillActive : quietPillInactive
                      }`}
                      title="Fully Completed: Agreed to Terms & Conditions (100% Funnel Completion)"
                    >
                      <span className="w-1.5 h-1.5 rounded-full bg-teal-400 shrink-0"></span>
                      <span>Fully Completed</span>
                      <span className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                        {funnelCounts.fully_completed ?? 0}
                      </span>
                    </button>

                    {/* Secondary Follow-On Milestones Divider */}
                    <div className="h-4 w-px bg-slate-200 dark:bg-[rgba(148,163,184,0.18)] mx-0.5 hidden sm:block shrink-0"></div>

                    <button
                      onClick={() => setFunnelFilter('signed_exclusive')}
                      className={`${quietPillBase} ${
                        funnelFilter === 'signed_exclusive' ? quietPillActive : quietPillInactive
                      }`}
                      title="Signed Exclusive Representation: Creator only works with StreamHorse"
                    >
                      <span className="w-1.5 h-1.5 rounded-full bg-amber-400 shrink-0"></span>
                      <span>Signed Exclusive</span>
                      <span className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                        {funnelCounts.signed_exclusive ?? 0}
                      </span>
                    </button>

                    <button
                      onClick={() => setFunnelFilter('exclusive_interested')}
                      className={`${quietPillBase} ${
                        funnelFilter === 'exclusive_interested' ? quietPillActive : quietPillInactive
                      }`}
                      title="Exclusive Interest: Creator indicated interest in exclusive agency representation via survey"
                    >
                      <span className="w-1.5 h-1.5 rounded-full bg-purple-400 shrink-0"></span>
                      <span>Exclusive: Interested</span>
                      <span className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                        {funnelCounts.exclusive_interested ?? 0}
                      </span>
                    </button>

                    <button
                      onClick={() => setFunnelFilter('survey_completed')}
                      className={`${quietPillBase} ${
                        funnelFilter === 'survey_completed' ? quietPillActive : quietPillInactive
                      }`}
                      title="Brand Partnership Survey Completed: 12 Commercial & Channel Questions on File"
                    >
                      <span className="w-1.5 h-1.5 rounded-full bg-sky-400 shrink-0"></span>
                      <span>Brand Survey (12Q)</span>
                      <span className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                        {funnelCounts.brand_survey_completed ?? 0}
                      </span>
                    </button>

                    <button
                      onClick={() => setFunnelFilter('not_interested')}
                      className={`${quietPillBase} ${
                        funnelFilter === 'not_interested' ? quietPillActive : quietPillInactive
                      }`}
                      title="Not interested - do not contact"
                    >
                      <span className="w-1.5 h-1.5 rounded-full bg-rose-500 shrink-0"></span>
                      <span>Not Interested</span>
                      <span className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                        {funnelCounts.not_interested ?? 0}
                      </span>
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Review Mode Banner */}
          {(verificationFilter === 'needs_review' || verificationFilter === 'broken') && (
            <div className="mb-4 px-3.5 py-2.5 rounded-xl bg-amber-50/70 dark:bg-[#131c31] border border-amber-200 dark:border-amber-500/25 text-amber-900 dark:text-slate-200 text-xs flex flex-col md:flex-row md:items-center justify-between gap-3">
              <div className="flex items-start md:items-center gap-2.5">
                <AlertTriangle className="w-4 h-4 text-amber-500 shrink-0 mt-0.5 md:mt-0" strokeWidth={1.75} />
                <div>
                  <span className="font-semibold text-amber-950 dark:text-[#f8fafc]">
                    {verificationFilter === 'broken' ? 'Links Needing Fix Active:' : 'Review Mode Active:'}
                  </span>{' '}
                  Showing <strong className="tabular-nums">{entities.length}</strong>{' '}
                  {scope === 'archive' ? 'businesses' : scope === 'roster' ? 'creators & partners' : 'entities'} pending verification due to broken links, changed handles, or unverified sheet data.
                  Click <strong className="text-indigo-600 dark:text-indigo-400">Manage / Funnel</strong> on any row to fix typos and verify live.
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <a
                  href="/api/export/unverified-csv"
                  download="unverified_creators_review.csv"
                  className={secondaryBtnClass + ' no-underline'}
                >
                  <Download className="w-3.5 h-3.5 text-slate-400" strokeWidth={1.75} />
                  <span>Download CSV</span>
                </a>
                <a
                  href="/api/export/unverified-xlsx"
                  download="unverified_creators_review.xlsx"
                  className={secondaryBtnClass + ' no-underline'}
                >
                  <FileSpreadsheet className="w-3.5 h-3.5 text-slate-400" strokeWidth={1.75} />
                  <span>Download Excel</span>
                </a>
              </div>
            </div>
          )}

          {loading ? (
            <div className="py-20 text-center text-sm text-slate-400">Loading directory...</div>
          ) : (
            <DirectoryTable
              entities={entities}
              sort={sort}
              order={order}
              onSort={handleSort}
              onEditAccount={handleOpenEdit}
              scope={scope}
              entityTypeFilter={entityTypeFilter}
              search={search}
              category={category}
              verificationFilter={verificationFilter}
              funnelFilter={funnelFilter}
            />
          )}
        </>
      )}

      {/* Override / Funnel Modal */}
      <OverrideModal
        isOpen={modalConfig.isOpen}
        account={modalConfig.account}
        entity={modalConfig.entity}
        entityName={modalConfig.entity?.name}
        onClose={handleCloseEdit}
        onSave={handleAccountSaved}
      />

      {/* Backups & USB Sync Management Modal */}
      <BackupsModal
        isOpen={isBackupsOpen}
        onClose={() => setIsBackupsOpen(false)}
      />

      {/* Blog & Show Script Viewer Modal */}
      <BlogViewerModal
        isOpen={isBlogModalOpen}
        onClose={() => setIsBlogModalOpen(false)}
      />

      {/* Collaborator Syndication Queue Modal */}
      <SyndicationQueueModal
        isOpen={isSyndicationOpen}
        onClose={() => setIsSyndicationOpen(false)}
      />

      {/* Multi-Platform Creator Discovery & Review Report Modal */}
      <DiscoverCreatorsModal
        isOpen={isDiscoverModalOpen}
        onClose={() => setIsDiscoverModalOpen(false)}
        onApproved={(data) => {
          fetchData();
          setStatusMessage(`Approved "${data?.candidate?.name || 'Creator'}" to CRM under Reach Out (Send Application).`);
        }}
      />

      {/* Interactive Accessible Tutorial Overlay */}
      <TutorialOverlay
        isOpen={isTutorialOpen}
        onClose={() => setIsTutorialOpen(false)}
        activeMainTab={activeMainTab}
        setActiveMainTab={setActiveMainTab}
        scope={scope}
        setScope={setScope}
      />
    </div>
  );
}
