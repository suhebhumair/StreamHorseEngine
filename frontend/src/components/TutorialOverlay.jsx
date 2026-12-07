import React, { useState, useEffect, useLayoutEffect, useRef, useCallback } from 'react';
import {
  X,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  BookOpen,
  Compass,
  Globe,
  TrendingUp,
  ShieldCheck,
  Workflow,
  Info,
  CheckCircle2,
  AlertTriangle,
  Tv,
  BarChart3
} from 'lucide-react';

export const TUTORIAL_STEPS = [
  {
    id: 'hub-switcher',
    title: 'Master Workspace Switcher',
    category: 'Navigation',
    tab: 'network',
    whatItIs: 'The top navigation bar switching between Network CRM, YouTube Studio, Audience & KPIs, and Blog Studio.',
    whatItDoes: 'Use Network CRM to manage creators, partners, and business records; YouTube Studio to curate weekly StreamHorse World videos; Audience & KPIs for verified owned-channel OAuth analytics; and Blog Studio to publish weekly articles and scripts.',
    tip: 'Your CRM filters stay intact when switching between workspaces.',
    selector: '[data-tour="hub-switcher"]'
  },
  {
    id: 'audience-tab',
    title: 'Owned & Operated Audience & KPIs',
    category: 'Audience & KPIs',
    tab: 'audience',
    whatItIs: 'First-party verified OAuth analytics hub across all 7 owned StreamHorse channels.',
    whatItDoes: 'Connects Facebook, Instagram, Threads, YouTube, TikTok, LinkedIn, and X via admin OAuth to pull unified 35–44 audience headcount, age/gender/location demographics, B2B seniority stats, and exportable Sponsor Media Kit CSVs.',
    tip: 'Only verified Page or Channel Admins are authorized—public scraping is never used here.',
    selector: '[data-tour="audience-tab"]'
  },
  {
    id: 'scope-switcher',
    title: 'Directory Scope Switcher',
    category: 'Network CRM',
    tab: 'network',
    scope: 'roster',
    whatItIs: 'Three focused views over your entire StreamHorse database.',
    whatItDoes: 'Creator & Partner Roster focuses on active creators and legacy partners; Greater Business Archive focuses on companies, websites, and Web Authority; All Entities searches across every record at once.',
    tip: 'Switch to Greater Business Archive whenever you want industry sector, website, or Web Authority filters.',
    selector: '[data-tour="scope-switcher"]'
  },
  {
    id: 'metric-cards',
    title: 'Live Telemetry KPI Cards',
    category: 'Network CRM',
    tab: 'network',
    scope: 'roster',
    whatItIs: 'Real-time summary metrics calculated from the currently selected scope and filters.',
    whatItDoes: 'Displays matching profiles, completed creator count, combined cross-platform followers, monthly impressions, and average followers (or Website count, Monthly Pageviews, and Avg. Web Authority in Business Archive).',
    tip: 'Watch these numbers update live as you apply funnel, category, or location filters.',
    selector: '[data-tour="metric-cards"]'
  },
  {
    id: 'funnel-bar',
    title: 'Onboarding Funnel Tracker',
    category: 'Network CRM',
    tab: 'network',
    scope: 'roster',
    whatItIs: 'Pipeline stage pills matching StreamHorse’s recruitment stages.',
    whatItDoes: 'Filter creators by stage: Reach Out, Need 1st Call, Missed Call, Terms Sent, Terms Agreed / Fully Completed, Signed Exclusive, Brand Survey (12Q), or Not Interested.',
    tip: 'Creators in Fully Completed appear in the top completed-cohort tally.',
    selector: '[data-tour="funnel-bar"]'
  },
  {
    id: 'archive-filters',
    title: 'Business Archive Filters & Defunct Toggle',
    category: 'Business Archive',
    tab: 'network',
    scope: 'archive',
    whatItIs: 'Dedicated filtering controls shown inside Greater Business Archive.',
    whatItDoes: 'Filter businesses by Industry Sector, Web Authority tier (High 60+, Medium, Emerging, or Missing), Official Website availability, and toggle closed businesses on or off.',
    tip: 'Pair with column sorting on Web Authority or Monthly Pageviews to spot high-value brand partners.',
    selector: '[data-tour="archive-filters"]'
  },
  {
    id: 'search-status-bar',
    title: 'Search, Category & Live Social Status',
    category: 'Network CRM',
    tab: 'network',
    scope: 'roster',
    whatItIs: 'Text search, category selector, and data-integrity status filters.',
    whatItDoes: 'Search by name, discipline, email, or domain; narrow by equestrian category; and filter by Live Social Status: Needs Review, Broken (links needing cleanup), or Complete Verification.',
    tip: 'Focus on Broken or Needs Review to prioritize handle cleanup.',
    selector: '[data-tour="search-status-bar"]'
  },
  {
    id: 'location-reach-bar',
    title: 'Location Hubs & Min Total Following',
    category: 'Network CRM',
    tab: 'network',
    scope: 'roster',
    whatItIs: 'Geographic and audience-size filters.',
    whatItDoes: 'Search any city, state, or region (or click one-tap regional equestrian hub pills like Long Island, Wellington, Lexington, Ocala, or London) and set a minimum follower threshold from Any up to 500K+.',
    tip: 'Click an active hub pill a second time to clear it quickly.',
    selector: '[data-tour="location-reach-bar"]'
  },
  {
    id: 'directory-table',
    title: 'Interactive Directory Table',
    category: 'Network CRM',
    tab: 'network',
    scope: 'roster',
    whatItIs: 'The sortable, paginated master table of creators, partners, and businesses.',
    whatItDoes: 'Shows verification status, location, funnel progress bar, deciphered disciplines, clickable social account badges, impressions, and total followers. Click any column header to sort.',
    tip: 'Use the pagination bar below the table to switch between 25, 50, or 100 rows per page.',
    selector: '[data-tour="directory-table"]'
  },
  {
    id: 'directory-actions-col',
    title: 'Row Editor, Handle Verifier, Manual Lock & 12Q Survey',
    category: 'Network CRM',
    tab: 'network',
    scope: 'roster',
    whatItIs: 'Per-record editing drawer accessed from the Actions column on every row.',
    whatItDoes: 'Lets you edit funnel stages, enable Manual Lock (preventing Google Sheet syncs from overwriting admin edits), add/edit social handles with live verification checks, and update the 12-Question Brand Survey.',
    tip: 'Manual Lock keeps your curated funnel notes and stages safe across all future sheet syncs.',
    selector: '[data-tour="directory-actions-col"]'
  },
  {
    id: 'discover-creators-btn',
    title: 'Discover New Creators (IG / TikTok / YT)',
    category: 'Discovery & Sync',
    tab: 'network',
    whatItIs: 'Human-in-the-loop multi-platform creator discovery & review report.',
    whatItDoes: 'Checks Instagram, TikTok, and YouTube, deduplicates handles against existing CRM records so duplicates never leak in, and stages fresh candidates for Approve or Dismiss.',
    tip: 'Approved creators enter safely at the initial Reach Out stage.',
    selector: '[data-tour="discover-creators-btn"]'
  },
  {
    id: 'scrape-live-btn',
    title: 'Scrape All Live Followers',
    category: 'Discovery & Sync',
    tab: 'network',
    whatItIs: 'Background cross-platform telemetry verifier.',
    whatItDoes: 'Checks YouTube, TikTok, Instagram, Facebook, and X handles to refresh live follower counts, detect broken links, and recalculate entity totals.',
    tip: 'Run periodically to keep Complete Verification counts current.',
    selector: '[data-tour="scrape-live-btn"]'
  },
  {
    id: 'sync-sheet-btn',
    title: 'Sync from Google Sheet',
    category: 'Discovery & Sync',
    tab: 'network',
    whatItIs: 'Non-destructive Google Forms & Sheet ingestion trigger.',
    whatItDoes: 'Imports new creator applications from Form Responses and updates unlocked records while preserving every entity protected by Manual Lock.',
    tip: 'Safe to run anytime—verified manual edits and partner classifications will not be overwritten.',
    selector: '[data-tour="sync-sheet-btn"]'
  },
  {
    id: 'curation-hero',
    title: '10 Worlds YouTube Curation Studio',
    category: 'YouTube Studio',
    tab: 'youtube',
    whatItIs: 'Weekly StreamHorse World curation command center.',
    whatItDoes: 'Monitors the 60% Trusted / 40% Discovery split across all 10 official channels: Life, Compete, Fun, Work, Adventure, Train, Breed, Art, Heal, and Purpose.',
    tip: 'Star your favorite video in each World before generating the 11 weekly articles and 5-minute script.',
    selector: '[data-tour="curation-hero"]'
  },
  {
    id: 'curation-export-btn',
    title: 'Blog Studio, Spotlight Toggle & Copy for GoDaddy',
    category: 'YouTube Studio',
    tab: 'youtube',
    whatItIs: 'Review studio for weekly articles and the 5-minute broadcast script.',
    whatItDoes: 'Switch cleanly between Ranked Countdown and Unranked Spotlight (in no particular order), use Copy for GoDaddy to paste formatted headings, bold text, lists, and clickable links with zero HTML, or publish directly to WordPress.',
    tip: 'Changes inside Blog Studio keep StreamHorse World channel naming intact.',
    selector: '[data-tour="curation-export-btn"]'
  }
];

const DA_BENCHMARKS = [
  {
    range: '15 – 34',
    tier: 'Emerging / Personal Site',
    desc: 'Newer trainer websites, local boarding barns, clinics, or personal equestrian blogs.'
  },
  {
    range: '35 – 54',
    tier: 'Established Niche Brand',
    desc: 'Active equestrian businesses, regional show circuits, podcasts, and specialty tack/retailers.'
  },
  {
    range: '55 – 69',
    tier: 'National Industry Authority',
    desc: 'National equine associations, major championship venues, and widely recognized equine brands.'
  },
  {
    range: '70+',
    tier: 'Tier-1 Media & Institutions',
    desc: 'High-traffic publications and national/global governing bodies (e.g., Horse & Hound, BloodHorse, Chronicle of the Horse, USEF, FEI).'
  }
];

const GUIDE_SECTIONS = [
  { id: 'authority', label: 'Web Authority (0–100)', icon: Globe },
  { id: 'reach', label: 'Pageviews & Impressions', icon: TrendingUp },
  { id: 'verification', label: 'Verification & Quality', icon: ShieldCheck },
  { id: 'workflows', label: 'Quick-Start Workflows', icon: Workflow }
];

export default function TutorialOverlay({
  isOpen,
  onClose,
  activeMainTab,
  setActiveMainTab,
  scope,
  setScope
}) {
  const [overlayMode, setOverlayMode] = useState('guide'); // 'guide' | 'tour'
  const [guideSection, setGuideSection] = useState('authority');
  const [stepIndex, setStepIndex] = useState(0);
  const [targetRect, setTargetRect] = useState(null);
  const [isTopicsOpen, setIsTopicsOpen] = useState(false);
  const [viewport, setViewport] = useState({
    width: typeof window !== 'undefined' ? window.innerWidth : 1280,
    height: typeof window !== 'undefined' ? window.innerHeight : 800
  });
  const [measuredCardHeight, setMeasuredCardHeight] = useState(340);
  const dialogRef = useRef(null);
  const nextBtnRef = useRef(null);
  const restoreStateRef = useRef(null);

  const step = TUTORIAL_STEPS[stepIndex] || TUTORIAL_STEPS[0];

  const handleClose = useCallback(() => {
    setIsTopicsOpen(false);
    if (restoreStateRef.current) {
      setActiveMainTab(restoreStateRef.current.tab);
      setScope(restoreStateRef.current.scope);
      restoreStateRef.current = null;
    }
    onClose();
  }, [onClose, setActiveMainTab, setScope]);

  // Capture initial tab/scope on open and open directly on the scannable Data & Metric Guide
  useEffect(() => {
    if (isOpen) {
      restoreStateRef.current = { tab: activeMainTab, scope };
      setOverlayMode('guide');
      setGuideSection('authority');
      setStepIndex(0);
      setIsTopicsOpen(false);
    }
  }, [isOpen]);

  // Ensure the UI matches the active spotlight step when running Interactive Tour
  useEffect(() => {
    if (!isOpen || overlayMode !== 'tour' || !step) return;
    if (step.tab && activeMainTab !== step.tab) {
      setActiveMainTab(step.tab);
    }
    if (step.scope && scope !== step.scope) {
      setScope(step.scope);
    }
  }, [isOpen, overlayMode, step, activeMainTab, scope, setActiveMainTab, setScope]);

  const measureTarget = useCallback(() => {
    if (!isOpen || overlayMode !== 'tour' || !step) {
      setTargetRect(null);
      return;
    }
    setViewport({ width: window.innerWidth, height: window.innerHeight });
    const el = document.querySelector(step.selector);
    if (!el) {
      setTargetRect(null);
      return;
    }
    const r = el.getBoundingClientRect();
    if (r.width === 0 && r.height === 0) {
      setTargetRect(null);
      return;
    }
    setTargetRect({
      top: r.top,
      left: r.left,
      width: r.width,
      height: r.height,
      bottom: r.bottom,
      right: r.right
    });
  }, [isOpen, overlayMode, step]);

  // Scroll highlighted element into view during Interactive Tour
  useEffect(() => {
    if (!isOpen || overlayMode !== 'tour' || !step) return;
    let cancelled = false;

    const locateAndScroll = () => {
      if (cancelled) return;
      const el = document.querySelector(step.selector);
      if (el) {
        const rect = el.getBoundingClientRect();
        const isTall = rect.height > window.innerHeight * 0.55;
        el.scrollIntoView({
          behavior: 'smooth',
          block: isTall ? 'start' : 'center',
          inline: rect.width < window.innerWidth * 0.7 ? 'center' : 'nearest'
        });
        measureTarget();
      } else {
        setTargetRect(null);
      }
    };

    const t1 = setTimeout(locateAndScroll, 60);
    const t2 = setTimeout(() => {
      if (!cancelled) measureTarget();
    }, 280);
    const t3 = setTimeout(() => {
      if (!cancelled) measureTarget();
    }, 550);

    return () => {
      cancelled = true;
      clearTimeout(t1);
      clearTimeout(t2);
      clearTimeout(t3);
    };
  }, [isOpen, overlayMode, stepIndex, step, activeMainTab, scope, measureTarget]);

  useLayoutEffect(() => {
    if (!isOpen || overlayMode !== 'tour' || !dialogRef.current) return;
    const h = dialogRef.current.getBoundingClientRect().height;
    if (h > 0 && Math.abs(h - measuredCardHeight) > 2) {
      setMeasuredCardHeight(h);
    }
  }, [isOpen, overlayMode, stepIndex, isTopicsOpen, viewport.width, viewport.height, measuredCardHeight]);

  useEffect(() => {
    if (!isOpen || overlayMode !== 'tour') return;
    const onUpdate = () => measureTarget();
    window.addEventListener('resize', onUpdate);
    window.addEventListener('scroll', onUpdate, true);
    return () => {
      window.removeEventListener('resize', onUpdate);
      window.removeEventListener('scroll', onUpdate, true);
    };
  }, [isOpen, overlayMode, measureTarget]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        handleClose();
      } else if (overlayMode === 'tour' && e.key === 'ArrowRight') {
        e.preventDefault();
        if (stepIndex < TUTORIAL_STEPS.length - 1) {
          setStepIndex((i) => i + 1);
        }
      } else if (overlayMode === 'tour' && e.key === 'ArrowLeft') {
        e.preventDefault();
        if (stepIndex > 0) {
          setStepIndex((i) => i - 1);
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, overlayMode, stepIndex, handleClose]);

  if (!isOpen) return null;

  // =========================================================================
  // MODE 1: HOW DATA & ESTIMATES WORK + QUICK-START WORKFLOW GUIDE (DEFAULT)
  // =========================================================================
  if (overlayMode === 'guide') {
    return (
      <div
        className="fixed inset-0 z-[9990] flex items-center justify-center p-4 bg-slate-950/75 backdrop-blur-xs"
        role="dialog"
        aria-modal="true"
        aria-labelledby="tutorial-guide-title"
        onClick={(e) => {
          if (e.target === e.currentTarget) handleClose();
        }}
      >
        <div className="w-full max-w-4xl max-h-[90vh] flex flex-col bg-white dark:bg-[#131c31] text-slate-900 dark:text-slate-100 rounded-2xl shadow-2xl border border-slate-200 dark:border-[rgba(148,163,184,0.2)] overflow-hidden">
          {/* Header */}
          <div className="shrink-0 px-5 py-4 border-b border-slate-200 dark:border-[rgba(148,163,184,0.14)] flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-slate-50 dark:bg-[#0f172a]">
            <div className="flex items-center gap-2.5">
              <div className="p-2 rounded-lg bg-indigo-500/15 text-[#6366f1]">
                <BookOpen className="w-4 h-4" strokeWidth={1.75} />
              </div>
              <div>
                <h2 id="tutorial-guide-title" className="text-base font-semibold text-slate-900 dark:text-[#f8fafc]">
                  How Data &amp; Estimates Work · Quick-Start Guide
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Plain-English transparency on Web Authority, Pageviews &amp; Impressions, Verification tiers, and daily workflows.
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 self-end sm:self-auto">
              <button
                type="button"
                onClick={() => {
                  setStepIndex(0);
                  setOverlayMode('tour');
                }}
                className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-[#4f46e5] hover:bg-[#4338ca] text-white cursor-pointer inline-flex items-center gap-1.5 transition-colors"
              >
                <Compass className="w-3.5 h-3.5" strokeWidth={1.75} />
                <span>Interactive UI Tour</span>
              </button>
              <button
                type="button"
                onClick={handleClose}
                aria-label="Close tutorial"
                className="p-1.5 rounded-lg text-slate-500 hover:text-slate-800 dark:hover:text-white hover:bg-slate-200/70 dark:hover:bg-[#1e293b] cursor-pointer"
              >
                <X className="w-4 h-4" strokeWidth={1.75} />
              </button>
            </div>
          </div>

          {/* Scannable Category Tabs */}
          <div className="shrink-0 px-5 pt-3 pb-2.5 border-b border-slate-200 dark:border-[rgba(148,163,184,0.14)] flex flex-wrap items-center gap-1.5 bg-white dark:bg-[#131c31]">
            {GUIDE_SECTIONS.map((sec) => {
              const Icon = sec.icon;
              const active = guideSection === sec.id;
              return (
                <button
                  key={sec.id}
                  type="button"
                  onClick={() => setGuideSection(sec.id)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer border transition-all ${
                    active
                      ? 'bg-[#4f46e5] text-white border-[#4f46e5]'
                      : 'bg-slate-100 hover:bg-slate-200 dark:bg-[#0f172a] dark:hover:bg-[#1e293b] text-slate-700 dark:text-slate-300 border-slate-200 dark:border-[rgba(148,163,184,0.14)]'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" strokeWidth={1.75} />
                  <span>{sec.label}</span>
                </button>
              );
            })}
          </div>

          {/* Scrollable Tab Body */}
          <div className="flex-1 min-h-0 overflow-y-auto p-5 space-y-4 text-xs leading-relaxed text-slate-700 dark:text-slate-300">
            {guideSection === 'authority' && (
              <div className="space-y-4">
                <div className="bg-slate-50 dark:bg-[#0f172a] border border-slate-200 dark:border-[rgba(148,163,184,0.14)] rounded-xl p-4">
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-[#f8fafc] mb-1.5">
                    What Web Authority (0–100) Measures
                  </h3>
                  <p>
                    Web Authority (also labeled Domain Authority or DA) is a comparative <strong className="tabular-nums text-slate-900 dark:text-white">0–100</strong> estimate of how established and credible a website is across search engines—driven by inbound link reputation, historical site longevity, and site infrastructure rather than being a direct Google ranking factor.
                  </p>
                </div>

                <div className="bg-slate-50 dark:bg-[#0f172a] border border-slate-200 dark:border-[rgba(148,163,184,0.14)] rounded-xl p-4 space-y-2">
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-[#f8fafc]">
                    How StreamHorse Calculates It
                  </h3>
                  <ul className="space-y-1.5 list-disc pl-4">
                    <li>
                      <strong className="text-slate-900 dark:text-white">Industry Reference Benchmarks:</strong> Major verified equestrian media outlets and governing bodies (such as FEI, USEF, and Chronicle of the Horse) use anchored reference scores.
                    </li>
                    <li>
                      <strong className="text-slate-900 dark:text-white">Web-Graph &amp; Historical Archive Signals:</strong> Starting from a base score of <span className="tabular-nums font-medium">12</span> for any valid domain, the engine applies OpenPageRank (<span className="tabular-nums">PageRank × 10</span> when enabled) or Wayback Machine archive longevity (up to <span className="tabular-nums">+26</span> pts) and snapshot volume (<span className="tabular-nums">+2 to +19</span> pts).
                    </li>
                    <li>
                      <strong className="text-slate-900 dark:text-white">Site Infrastructure &amp; Corroborating Reach:</strong> Adds points for live reachability (<span className="tabular-nums">+5</span>), HTTPS/SSL (<span className="tabular-nums">+3</span>), CDN (<span className="tabular-nums">+4</span>), Organization schema (<span className="tabular-nums">+5</span>), meta description (<span className="tabular-nums">+2</span>), outbound social links (<span className="tabular-nums">+3</span>), and verified brand social reach (<span className="tabular-nums">+3 to +15</span> for <span className="tabular-nums">5K+</span> to <span className="tabular-nums">500K+</span> followers), clamped <span className="tabular-nums">1–99</span>.
                    </li>
                    <li>
                      <strong className="text-slate-900 dark:text-white">No Website Penalty Protection:</strong> Creators without a standalone domain—or accounts using personal consumer email addresses such as Gmail or Yahoo—simply display no web score (<span className="font-semibold">Not measured</span>) without lowering their creator standing.
                    </li>
                  </ul>
                </div>

                <div className="bg-slate-50 dark:bg-[#0f172a] border border-slate-200 dark:border-[rgba(148,163,184,0.14)] rounded-xl p-4">
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-[#f8fafc] mb-3">
                    Benchmark Guide: How to Read the Score
                  </h3>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {DA_BENCHMARKS.map((row) => (
                      <div
                        key={row.range}
                        className="p-3 rounded-lg bg-white dark:bg-[#131c31] border border-slate-200 dark:border-[rgba(148,163,184,0.14)]"
                      >
                        <div className="flex items-center justify-between gap-2 mb-1">
                          <span className="font-semibold text-slate-900 dark:text-[#f8fafc]">{row.tier}</span>
                          <span className="px-2 py-0.5 rounded bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 font-semibold tabular-nums text-[11px]">
                            {row.range}
                          </span>
                        </div>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400">{row.desc}</p>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {guideSection === 'reach' && (
              <div className="space-y-4">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  <div className="bg-slate-50 dark:bg-[#0f172a] border border-slate-200 dark:border-[rgba(148,163,184,0.14)] rounded-xl p-4 space-y-2">
                    <h3 className="text-sm font-semibold text-slate-900 dark:text-[#f8fafc]">
                      Verified &amp; Self-Reported Reach
                    </h3>
                    <p>
                      When a creator submits monthly reach in the StreamHorse recruitment application or 12-question Brand Survey, the engine parses those reported figures (such as <span className="tabular-nums font-medium">500K</span> or <span className="tabular-nums font-medium">1.2M</span>) directly into Monthly Impressions.
                    </p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      For StreamHorse’s own 7 channels inside the <strong className="text-slate-700 dark:text-slate-200">Audience &amp; KPIs</strong> tab, numbers are pulled directly from verified admin OAuth APIs—never estimated.
                    </p>
                  </div>

                  <div className="bg-slate-50 dark:bg-[#0f172a] border border-slate-200 dark:border-[rgba(148,163,184,0.14)] rounded-xl p-4 space-y-2">
                    <h3 className="text-sm font-semibold text-slate-900 dark:text-[#f8fafc]">
                      Baseline Placeholders &amp; Web Pageview Estimates
                    </h3>
                    <p>
                      When an imported applicant row leaves monthly reach blank or enters <span className="font-medium">N/A</span>, the directory assigns a neutral <span className="tabular-nums font-semibold text-slate-900 dark:text-white">10,000</span> baseline placeholder so unmeasured creators are not penalized at zero during sorting.
                    </p>
                    <p>
                      <strong className="text-slate-900 dark:text-white">Monthly Pageviews</strong> in the Business Archive use known media benchmarks (where available) or tier estimates derived from Web Authority: <span className="tabular-nums font-medium">800–3.6K/mo</span> (<span className="tabular-nums">DA &lt; 15</span>), <span className="tabular-nums font-medium">4K–11K/mo</span> (<span className="tabular-nums">DA 15–24</span>), <span className="tabular-nums font-medium">12K–33K/mo</span> (<span className="tabular-nums">DA 25–39</span>), <span className="tabular-nums font-medium">35K–95K/mo</span> (<span className="tabular-nums">DA 40–54</span>), <span className="tabular-nums font-medium">100K–480K/mo</span> (<span className="tabular-nums">DA 55–74</span>), and <span className="tabular-nums font-medium">500K+/mo</span> (<span className="tabular-nums">DA 75+</span>).
                    </p>
                  </div>
                </div>

                <div className="bg-indigo-500/10 border border-indigo-500/25 rounded-xl p-4 flex items-start gap-3">
                  <Info className="w-4 h-4 text-[#6366f1] shrink-0 mt-0.5" strokeWidth={1.75} />
                  <div>
                    <h4 className="font-semibold text-slate-900 dark:text-[#f8fafc] mb-0.5">
                      Sponsor Pitch Tip
                    </h4>
                    <p className="text-slate-700 dark:text-slate-300">
                      Estimated Monthly Pageviews and directory impression baselines are designed for partner discovery and shortlisting. When building confirmed sponsor media kits, always pair CRM figures with creator analytics screenshots or verified first-party OAuth metrics from <strong className="text-slate-900 dark:text-white">Audience &amp; KPIs</strong>.
                    </p>
                  </div>
                </div>
              </div>
            )}

            {guideSection === 'verification' && (
              <div className="space-y-4">
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                  <div className="bg-slate-50 dark:bg-[#0f172a] border border-slate-200 dark:border-[rgba(148,163,184,0.14)] rounded-xl p-4 space-y-1.5">
                    <div className="flex items-center gap-1.5 text-emerald-600 dark:text-emerald-400 font-semibold">
                      <CheckCircle2 className="w-4 h-4" strokeWidth={1.75} />
                      <span>Complete Verification</span>
                    </div>
                    <p className="text-[11px]">
                      Profile has active social accounts, zero broken links, and live confirmed follower counts (not solely unverified sheet text). Automatically marks creator profiles as post-verified unless manually locked.
                    </p>
                  </div>

                  <div className="bg-slate-50 dark:bg-[#0f172a] border border-slate-200 dark:border-[rgba(148,163,184,0.14)] rounded-xl p-4 space-y-1.5">
                    <div className="flex items-center gap-1.5 text-indigo-600 dark:text-indigo-400 font-semibold">
                      <ShieldCheck className="w-4 h-4" strokeWidth={1.75} />
                      <span>Live Social Status</span>
                    </div>
                    <p className="text-[11px]">
                      Directory telemetry filter tracking real-time link health across Instagram, TikTok, YouTube, Facebook, and X. Login walls or rate limits never falsely trigger broken link alerts.
                    </p>
                  </div>

                  <div className="bg-slate-50 dark:bg-[#0f172a] border border-slate-200 dark:border-[rgba(148,163,184,0.14)] rounded-xl p-4 space-y-1.5">
                    <div className="flex items-center gap-1.5 text-amber-600 dark:text-amber-400 font-semibold">
                      <AlertTriangle className="w-4 h-4" strokeWidth={1.75} />
                      <span>Needs Review / 1 Link Needs Fix</span>
                    </div>
                    <p className="text-[11px]">
                      Flags imported sheet accounts awaiting live handle confirmation, missing handles, or links returning a genuine Page Not Found error so team members can fix typos quickly.
                    </p>
                  </div>
                </div>

                <div className="bg-slate-50 dark:bg-[#0f172a] border border-slate-200 dark:border-[rgba(148,163,184,0.14)] rounded-xl p-4 space-y-2">
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-[#f8fafc]">
                    Creator Quality Score (<span className="tabular-nums">0–100</span> Scale)
                  </h3>
                  <p>
                    During creator discovery and YouTube Studio filtering, candidates are evaluated on a <strong className="tabular-nums text-slate-900 dark:text-white">0–100</strong> equine creator quality scale requiring a minimum threshold of <strong className="tabular-nums">40</strong> (existing CRM creators default to <strong className="tabular-nums">70</strong> until rescored):
                  </p>
                  <ul className="space-y-1 list-disc pl-4 text-[11px]">
                    <li>Profiles must meet the minimum <strong className="tabular-nums">500+</strong> follower floor and consistent equestrian post history (tourists with few equine posts are filtered out).</li>
                    <li>Non-equestrian hobby or video-game tags (such as gaming edits or toy models) are automatically disqualified.</li>
                    <li>Within CRM onboarding, confirmed email, verified multi-platform handles, signed terms, and completed deliverables drive funnel progression cleanly to <strong className="tabular-nums">100%</strong>.</li>
                  </ul>
                </div>
              </div>
            )}

            {guideSection === 'workflows' && (
              <div className="space-y-3">
                <div className="bg-slate-50 dark:bg-[#0f172a] border border-slate-200 dark:border-[rgba(148,163,184,0.14)] rounded-xl p-4 space-y-1.5">
                  <div className="flex items-center gap-2 font-semibold text-sm text-slate-900 dark:text-[#f8fafc]">
                    <Globe className="w-4 h-4 text-[#6366f1]" strokeWidth={1.75} />
                    <span>Network CRM &amp; Creator Discovery</span>
                  </div>
                  <p>
                    Switch cleanly between <strong>Creator &amp; Partner Roster</strong> and <strong>Greater Business Archive</strong>, narrow by Location Hubs or Minimum Total Following, and launch <strong>Discover New Creators</strong> to scan Instagram, TikTok, and YouTube. All candidates are deduplicated against existing CRM entities first and staged for human approval before entering outreach.
                  </p>
                </div>

                <div className="bg-slate-50 dark:bg-[#0f172a] border border-slate-200 dark:border-[rgba(148,163,184,0.14)] rounded-xl p-4 space-y-1.5">
                  <div className="flex items-center gap-2 font-semibold text-sm text-slate-900 dark:text-[#f8fafc]">
                    <Tv className="w-4 h-4 text-[#6366f1]" strokeWidth={1.75} />
                    <span>YouTube Studio (10 Official StreamHorse Worlds)</span>
                  </div>
                  <p>
                    Curates weekly videos using a <strong className="tabular-nums">60% Trusted / 40% Discovery</strong> split across all 10 official channels in exact order: <strong>Life, Compete, Fun, Work, Adventure, Train, Breed, Art, Heal, Purpose</strong>. Starring one pick per channel feeds all 11 weekly SEO articles and the 5-minute broadcast script—and you can toggle <strong>Ranked Countdown</strong> vs. <strong>Unranked Spotlight</strong> (in no particular order) and use <strong>Copy for GoDaddy</strong> inside Blog Studio to paste cleanly formatted articles without HTML.
                  </p>
                </div>

                <div className="bg-slate-50 dark:bg-[#0f172a] border border-slate-200 dark:border-[rgba(148,163,184,0.14)] rounded-xl p-4 space-y-1.5">
                  <div className="flex items-center gap-2 font-semibold text-sm text-slate-900 dark:text-[#f8fafc]">
                    <BarChart3 className="w-4 h-4 text-[#6366f1]" strokeWidth={1.75} />
                    <span>Audience &amp; KPIs (Direct Owned-Channel OAuth)</span>
                  </div>
                  <p>
                    Connects StreamHorse’s 7 owned channels (Facebook, Instagram, Threads, YouTube, TikTok, LinkedIn, and X) via official admin OAuth to aggregate unified following, 30-day reach, <strong>Verified 35–44 Audience</strong> headcount, LinkedIn B2B demographics, and 1-click Sponsor Report CSV exports.
                  </p>
                </div>
              </div>
            )}
          </div>

          {/* Footer */}
          <div className="shrink-0 px-5 py-3 border-t border-slate-200 dark:border-[rgba(148,163,184,0.14)] bg-slate-50 dark:bg-[#0f172a] flex items-center justify-between gap-2">
            <span className="text-[11px] text-slate-400">
              Press Esc anytime to close
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setStepIndex(0);
                  setOverlayMode('tour');
                }}
                className="px-3 py-1.5 rounded-lg text-xs font-medium bg-white dark:bg-[#162033] hover:bg-slate-100 dark:hover:bg-[#1c2940] text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-[rgba(148,163,184,0.2)] cursor-pointer inline-flex items-center gap-1.5"
              >
                <Compass className="w-3.5 h-3.5 text-slate-400" strokeWidth={1.75} />
                <span>Start Interactive Walkthrough</span>
              </button>
              <button
                type="button"
                onClick={handleClose}
                className="px-4 py-1.5 rounded-lg text-xs font-semibold bg-[#4f46e5] hover:bg-[#4338ca] text-white cursor-pointer"
              >
                Done
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // =========================================================================
  // MODE 2: INTERACTIVE UI SPOTLIGHT TOUR
  // =========================================================================
  const pad = 8;
  const hasHighlight = Boolean(targetRect);
  const spotlightStyle = (() => {
    if (!hasHighlight) return null;
    const visTop = Math.max(4, targetRect.top - pad);
    const visLeft = Math.max(4, targetRect.left - pad);
    const visRight = Math.min(viewport.width - 4, targetRect.right + pad);
    const visBottom = Math.min(viewport.height - 4, targetRect.bottom + pad);
    return {
      top: visTop,
      left: visLeft,
      width: Math.max(24, visRight - visLeft),
      height: Math.max(24, visBottom - visTop),
      boxShadow: '0 0 0 9999px rgba(15, 23, 42, 0.74)'
    };
  })();

  const margin = 14;
  const cardWidth = Math.min(440, viewport.width - margin * 2);
  const maxCardHeight = Math.max(220, viewport.height - margin * 2);
  const effectiveHeight = Math.min(measuredCardHeight, maxCardHeight);

  let cardTop = Math.round((viewport.height - effectiveHeight) / 2);
  let cardLeft = Math.round((viewport.width - cardWidth) / 2);

  if (hasHighlight) {
    const visTop = Math.max(4, targetRect.top - pad);
    const visBottom = Math.min(viewport.height - 4, targetRect.bottom + pad);
    const spaceBelow = viewport.height - visBottom - margin;
    const spaceAbove = visTop - margin;

    if (spaceBelow >= effectiveHeight + 12) {
      cardTop = visBottom + 12;
      cardLeft = targetRect.left;
    } else if (spaceAbove >= effectiveHeight + 12) {
      cardTop = visTop - effectiveHeight - 12;
      cardLeft = targetRect.left;
    } else if (visTop > viewport.height * 0.4) {
      cardTop = margin;
      cardLeft = viewport.width - cardWidth - margin;
    } else {
      cardTop = viewport.height - effectiveHeight - margin;
      cardLeft = viewport.width - cardWidth - margin;
    }
  }

  cardTop = Math.max(margin, Math.min(cardTop, viewport.height - effectiveHeight - margin));
  cardLeft = Math.max(margin, Math.min(cardLeft, viewport.width - cardWidth - margin));

  const progressPct = Math.round(((stepIndex + 1) / TUTORIAL_STEPS.length) * 100);
  const isLast = stepIndex === TUTORIAL_STEPS.length - 1;

  return (
    <div
      className="fixed inset-0 z-[9990]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="tutorial-step-title"
      aria-describedby="tutorial-step-desc"
    >
      {!hasHighlight && (
        <div
          className="fixed inset-0 z-[9990] bg-slate-950/75 transition-opacity"
          onClick={handleClose}
        />
      )}

      {hasHighlight && (
        <div
          className="fixed inset-0 z-[9991] bg-transparent"
          aria-hidden="true"
        />
      )}

      {hasHighlight && (
        <div
          aria-hidden="true"
          className="fixed z-[9995] rounded-xl pointer-events-none ring-4 ring-indigo-400 border-2 border-white transition-all duration-200 ease-out"
          style={spotlightStyle}
        />
      )}

      <div
        ref={dialogRef}
        className="fixed z-[10000] pointer-events-auto flex flex-col bg-white dark:bg-[#131c31] text-slate-900 dark:text-slate-100 rounded-2xl shadow-2xl border border-indigo-500/60 p-5 transition-all duration-200 ease-out"
        style={{
          top: `${cardTop}px`,
          left: `${cardLeft}px`,
          width: `${cardWidth}px`,
          maxHeight: `${maxCardHeight}px`
        }}
      >
        <div className="shrink-0 flex items-center justify-between gap-2 mb-2">
          <div className="flex items-center gap-2">
            <span className="px-2 py-0.5 rounded-md text-[10px] font-semibold uppercase tracking-wider bg-indigo-100 text-indigo-800 dark:bg-[rgba(99,102,241,0.16)] dark:text-indigo-200">
              {step.category}
            </span>
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400 tabular-nums" aria-live="polite">
              Step {stepIndex + 1} of {TUTORIAL_STEPS.length}
            </span>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setOverlayMode('guide')}
              className="px-2 py-1 rounded-lg text-[11px] font-medium bg-indigo-500/15 hover:bg-indigo-500/25 text-indigo-700 dark:text-indigo-200 cursor-pointer inline-flex items-center gap-1"
            >
              <BookOpen className="w-3 h-3" strokeWidth={1.75} />
              <span>Metrics Guide</span>
            </button>
            <button
              type="button"
              onClick={() => setIsTopicsOpen((o) => !o)}
              className="px-2 py-1 rounded-lg text-[11px] font-medium bg-slate-100 hover:bg-slate-200 dark:bg-[#162033] dark:hover:bg-[#1c2940] text-slate-700 dark:text-slate-200 border border-transparent dark:border-[rgba(148,163,184,0.18)] cursor-pointer inline-flex items-center gap-1"
              aria-expanded={isTopicsOpen}
            >
              <span>{isTopicsOpen ? 'Hide' : 'Topics'}</span>
              {!isTopicsOpen && <ChevronDown className="w-3 h-3 text-slate-400" strokeWidth={1.75} />}
            </button>
            <button
              type="button"
              onClick={handleClose}
              aria-label="Close tutorial"
              className="p-1 rounded-lg text-slate-500 hover:text-slate-800 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-[#1e293b] cursor-pointer"
            >
              <X className="w-3.5 h-3.5" strokeWidth={1.75} />
            </button>
          </div>
        </div>

        <div className="shrink-0 w-full h-1.5 bg-slate-200 dark:bg-slate-800 rounded-full overflow-hidden mb-3">
          <div
            className="h-full bg-[#4f46e5] transition-all duration-300"
            style={{ width: `${progressPct}%` }}
          />
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto pr-1">
          {isTopicsOpen && (
            <div className="mb-3 p-2 rounded-xl bg-slate-50 dark:bg-[#0f172a] border border-slate-200 dark:border-[rgba(148,163,184,0.14)] max-h-40 overflow-y-auto space-y-1">
              {TUTORIAL_STEPS.map((s, idx) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => {
                    setStepIndex(idx);
                    setIsTopicsOpen(false);
                  }}
                  className={`w-full text-left px-2.5 py-1.5 rounded-lg text-xs flex items-center justify-between gap-2 cursor-pointer transition-colors ${
                    idx === stepIndex
                      ? 'bg-[#4f46e5] text-white font-semibold'
                      : 'hover:bg-slate-200/70 dark:hover:bg-[#1e293b] text-slate-700 dark:text-slate-200'
                  }`}
                >
                  <span className="truncate">{idx + 1}. {s.title}</span>
                  <span className="text-[10px] opacity-80 shrink-0">{s.category}</span>
                </button>
              ))}
            </div>
          )}

          <h3 id="tutorial-step-title" className="text-base font-semibold text-slate-900 dark:text-white mb-2">
            {step.title}
          </h3>

          <div id="tutorial-step-desc" className="space-y-2 text-xs leading-relaxed text-slate-700 dark:text-slate-300">
            <p>
              <strong className="text-indigo-700 dark:text-indigo-300">What it is: </strong>
              {step.whatItIs}
            </p>
            <p>
              <strong className="text-emerald-700 dark:text-emerald-300">What it does: </strong>
              {step.whatItDoes}
            </p>
            {step.tip && (
              <p className="p-2 rounded-lg bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 text-amber-900 dark:text-amber-200 text-[11px]">
                <strong>Tip: </strong>{step.tip}
              </p>
            )}
          </div>
        </div>

        <div className="shrink-0 flex items-center justify-between gap-2 mt-4 pt-3 border-t border-slate-200 dark:border-slate-800">
          <span className="text-[11px] text-slate-400 dark:text-slate-500 hidden sm:inline">
            Arrow keys navigate · Esc exits
          </span>
          <div className="flex items-center gap-2 ml-auto">
            <button
              type="button"
              onClick={handleClose}
              className="px-3 py-1.5 rounded-lg text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            >
              Close
            </button>
            <button
              type="button"
              disabled={stepIndex === 0}
              onClick={() => setStepIndex((i) => Math.max(0, i - 1))}
              className="px-3 py-1.5 rounded-lg text-xs font-medium border border-slate-300 dark:border-[rgba(148,163,184,0.2)] text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-[#162033] disabled:opacity-40 cursor-pointer inline-flex items-center gap-1"
            >
              <ChevronLeft className="w-3.5 h-3.5" strokeWidth={1.75} />
              <span>Back</span>
            </button>
            <button
              ref={nextBtnRef}
              type="button"
              onClick={() => {
                if (isLast) {
                  handleClose();
                } else {
                  setStepIndex((i) => Math.min(TUTORIAL_STEPS.length - 1, i + 1));
                }
              }}
              className="px-4 py-1.5 rounded-lg text-xs font-semibold bg-[#4f46e5] hover:bg-[#4338ca] text-white cursor-pointer inline-flex items-center gap-1"
            >
              <span>{isLast ? 'Finish Tour' : 'Next'}</span>
              {isLast ? (
                <Check className="w-3.5 h-3.5" strokeWidth={1.75} />
              ) : (
                <ChevronRight className="w-3.5 h-3.5" strokeWidth={1.75} />
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
