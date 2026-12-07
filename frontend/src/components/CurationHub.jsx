import React, { useState, useEffect } from 'react';
import {
  Home,
  Trophy,
  Smile,
  Briefcase,
  Compass,
  Target,
  Dna,
  Palette,
  Leaf,
  Heart,
  Film,
  Star,
  Sparkles,
  Upload,
  RotateCcw,
  AlertTriangle,
  X,
  CheckCircle2,
  Loader2,
  Shuffle
} from 'lucide-react';
import WorldVideoCard from './WorldVideoCard';
import BlogViewerModal from './BlogViewerModal';
import { WORLD_ORDER } from '../statusLabels';

const WORLD_METADATA = [
  { name: 'Life', Icon: Home, desc: 'Barn vlogs, morning chores, boarding life & equestrian day-in-the-life' },
  { name: 'Compete', Icon: Trophy, desc: 'Dressage, showjumping, eventing, rodeo & high-stakes arena action' },
  { name: 'Fun', Icon: Smile, desc: 'Trick riding, comedy, liberty games & wholesome horse joy' },
  { name: 'Work', Icon: Briefcase, desc: 'Ranching, working cattle, farriers, equine vets & mounted patrol' },
  { name: 'Adventure', Icon: Compass, desc: 'Trail rides, pack trips, beach gallops & wilderness expeditions' },
  { name: 'Train', Icon: Target, desc: 'Horsemanship clinics, problem horses, colt starting & dressage masteries' },
  { name: 'Breed', Icon: Dna, desc: 'Foaling season, stud farms, warmblood genetics & heritage preservation' },
  { name: 'Art', Icon: Palette, desc: 'Cinematic equestrian films, photography, liberty ballet & gear craft' },
  { name: 'Heal', Icon: Leaf, desc: 'Equine-assisted therapy, bodywork, rehab & trauma recovery' },
  { name: 'Purpose', Icon: Heart, desc: 'Rescues, mustang gentling, slaughter rescues & equine advocacy' }
];

const getInitialWeekBatch = () => {
  const d = new Date();
  const year = d.getFullYear();
  const firstDay = new Date(year, 0, 1);
  const pastDays = (d - firstDay) / 86400000;
  const weekNum = Math.ceil((pastDays + firstDay.getDay() + 1) / 7);
  return `${year}-W${String(weekNum).padStart(2, '0')}`;
};

const secondaryBtnClass =
  'px-3 py-1.5 bg-white hover:bg-slate-100 dark:bg-[#162033] dark:hover:bg-[#1c2940] text-slate-700 dark:text-[#e2e8f0] border border-slate-200 dark:border-[rgba(148,163,184,0.2)] rounded-lg text-xs font-medium transition-all flex items-center gap-1.5 cursor-pointer disabled:opacity-50';

export default function CurationHub() {
  const [worldsData, setWorldsData] = useState({});
  const setBuckets = setWorldsData;
  const [weekBatch, setWeekBatch] = useState(getInitialWeekBatch);
  const [loading, setLoading] = useState(false);
  const [actionLoading, setActionLoading] = useState({});
  const [notification, setNotification] = useState(null);
  const [isBlogModalOpen, setIsBlogModalOpen] = useState(false);
  const [isGeneratingBlogs, setIsGeneratingBlogs] = useState(false);
  const [generationStep, setGenerationStep] = useState('');
  const [generationMeta, setGenerationMeta] = useState(null);
  const [showReviewReminder, setShowReviewReminder] = useState(true);

  const fetchWorlds = async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/worlds');
      const data = await res.json();
      if (data.status === 'success' || data.success) {
        setWorldsData(data.worlds || {});
        if (data.weekBatch || data.week_batch) {
          setWeekBatch(data.weekBatch || data.week_batch);
        }
      }
    } catch (err) {
      console.error('Failed to load worlds:', err);
      showNotification('Failed to load curation worlds: ' + err.message, 'error');
    } finally {
      setLoading(false);
    }
  };
  const fetchBuckets = fetchWorlds;

  useEffect(() => {
    fetchWorlds();
  }, []);

  const showNotification = (text, type = 'success') => {
    setNotification({ text, type });
    setTimeout(() => {
      setNotification(null);
    }, 5000);
  };

  const getVideosForWorld = (worldName) => {
    const entry = worldsData[worldName];
    if (!entry) return [];
    if (Array.isArray(entry)) return entry;
    if (Array.isArray(entry.displayed)) return entry.displayed;
    return [];
  };

  const updateVideosForWorld = (worldName, updateFn) => {
    setWorldsData(prev => {
      const entry = prev[worldName];
      if (Array.isArray(entry)) {
        return { ...prev, [worldName]: updateFn(entry) };
      }
      if (entry && Array.isArray(entry.displayed)) {
        return {
          ...prev,
          [worldName]: {
            ...entry,
            displayed: updateFn(entry.displayed)
          }
        };
      }
      return prev;
    });
  };

  const handleShuffleWorld = async (worldName) => {
    setActionLoading(prev => ({ ...prev, [worldName]: true }));
    try {
      const res = await fetch(`/api/worlds/${worldName}/shuffle`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ week_batch: weekBatch })
      });
      let data;
      try {
        data = await res.json();
      } catch (parseErr) {
        throw new Error(`Server returned HTTP ${res.status}`);
      }
      if (!res.ok) {
        throw new Error(data?.error || data?.message || `Server returned HTTP ${res.status}`);
      }
      if (data.success || data.status === 'success') {
        const returnedVideos =
          (Array.isArray(data.videos) && data.videos) ||
          (data.display && Array.isArray(data.display.displayed) && data.display.displayed) ||
          [];

        if (data.display) {
          setBuckets(prev => ({ ...prev, [worldName]: data.display }));
        } else if (Array.isArray(data.videos)) {
          setBuckets(prev => {
            const entry = prev[worldName];
            if (entry && typeof entry === 'object' && !Array.isArray(entry)) {
              return {
                ...prev,
                [worldName]: {
                  ...entry,
                  displayed: data.videos,
                  trustedCount: data.videos.filter(v => v.source_type === 'trusted').length,
                  discoveryCount: data.videos.filter(v => v.source_type === 'discovery').length
                }
              };
            }
            return { ...prev, [worldName]: data.videos };
          });
        }

        if (returnedVideos && returnedVideos.length > 0) {
          showNotification(`Refreshed ${returnedVideos.length} videos for ${worldName}.`);
        } else {
          showNotification(`No videos found or refreshed for ${worldName}.`, 'error');
        }
      } else {
        showNotification('Shuffle failed: ' + (data.error || 'Unknown error'), 'error');
      }
    } catch (err) {
      showNotification('Shuffle failed: ' + err.message, 'error');
    } finally {
      setActionLoading(prev => ({ ...prev, [worldName]: false }));
    }
  };

  const handleEnrichWorldAI = async (worldName) => {
    setActionLoading(prev => ({ ...prev, [`${worldName}_ai`]: true }));
    try {
      const res = await fetch(`/api/worlds/${worldName}/enrich-ai`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ week_batch: weekBatch })
      });
      const data = await res.json();
      if (data.success && data.observations) {
        setBuckets(prev => {
          const entry = prev[worldName];
          const applyObs = (list) =>
            (list || []).map(v => ({
              ...v,
              llm_observation: data.observations[v.video_id]?.observation || v.llm_observation
            }));
          if (entry && typeof entry === 'object' && !Array.isArray(entry)) {
            return { ...prev, [worldName]: { ...entry, displayed: applyObs(entry.displayed) } };
          }
          if (Array.isArray(entry)) {
            return { ...prev, [worldName]: applyObs(entry) };
          }
          return prev;
        });
        showNotification(`Refreshed AI summary phrases for ${worldName} Channel (${data.updatedCount || 0} videos).`);
      } else {
        showNotification(`Could not refresh AI phrases: ${data.error || 'Unknown error'}`, 'error');
      }
    } catch (err) {
      showNotification(`AI phrase refresh failed: ${err.message}`, 'error');
    } finally {
      setActionLoading(prev => ({ ...prev, [`${worldName}_ai`]: false }));
    }
  };

  const handleStarVideo = async (videoId) => {
    try {
      const res = await fetch(`/api/worlds/video/${videoId}/star`, { method: 'POST' });
      const data = await res.json();
      if (data.success || data.status === 'success') {
        const newStatus = data.status || data.new_status || (data.isStarred ? 'starred_for_week' : 'displayed');
        for (const meta of WORLD_METADATA) {
          updateVideosForWorld(meta.name, (list) =>
            list.map(v => (v.video_id === videoId ? { ...v, status: newStatus } : v))
          );
        }
        showNotification(
          data.isStarred || newStatus === 'starred_for_week'
            ? 'Starred for Top 10 Weekly Refresh & AI countdown.'
            : 'Unstarred video.'
        );
      }
    } catch (err) {
      showNotification('Failed to toggle star: ' + err.message, 'error');
    }
  };

  const handleSwapVideo = async (videoId) => {
    try {
      const res = await fetch(`/api/worlds/video/${videoId}/swap`, { method: 'POST' });
      const data = await res.json();
      if ((data.success || data.status === 'success') && data.new_video) {
        for (const meta of WORLD_METADATA) {
          updateVideosForWorld(meta.name, (list) =>
            list.map(v => (v.video_id === videoId ? data.new_video : v))
          );
        }
        showNotification('Swapped video with fresh candidate from the pool.');
      } else {
        showNotification('Swap failed: ' + (data.error || 'No replacement available'), 'error');
      }
    } catch (err) {
      showNotification('Failed to swap video: ' + err.message, 'error');
    }
  };

  const handlePromoteVideo = async (videoId) => {
    try {
      const res = await fetch(`/api/worlds/video/${videoId}/promote-to-crm`, { method: 'POST' });
      const data = await res.json();
      if (data.success || data.status === 'success') {
        showNotification(`Creator @${data.handle || 'account'} added to CRM under Reach Out.`);
      } else {
        showNotification('Promote failed: ' + (data.error || 'Unknown error'), 'error');
      }
    } catch (err) {
      showNotification('Failed to promote to CRM: ' + err.message, 'error');
    }
  };

  const handleGenerateArticles = async () => {
    setIsGeneratingBlogs(true);
    setGenerationStep('1/4 Video Summaries');
    setGenerationMeta(null);
    showNotification('Generating 11 SEO Articles and AI Show Script...');

    const steps = ['1/4 Video Summaries', '2/4 Script & Roundup', '3/4 World Articles', 'Finishing...'];
    let stepIdx = 0;
    const stepTimer = setInterval(() => {
      stepIdx = Math.min(steps.length - 1, stepIdx + 1);
      setGenerationStep(steps[stepIdx]);
    }, 4000);

    const controller = new AbortController();
    const clientTimeout = setTimeout(() => controller.abort(), 75000);

    try {
      const res = await fetch('/api/blogs/generate-all', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ week_batch: weekBatch }),
        signal: controller.signal
      });
      const data = await res.json();
      if (data.status === 'success' || data.success) {
        setGenerationMeta({
          modelUsed: data.modelUsed || 'gemini',
          durationMs: data.durationMs || 0,
          fallbackTriggered: Boolean(data.fallbackTriggered),
          fallbackReason: data.fallbackReason || null
        });
        const secs = data.durationMs ? ` in ${(data.durationMs / 1000).toFixed(1)}s` : '';
        showNotification(`11 Articles + AI Show Script ready${secs}. Opening Studio.`);
        setIsBlogModalOpen(true);
      } else {
        showNotification('Generation failed: ' + (data.error || 'Unknown error'), 'error');
      }
    } catch (err) {
      const msg = err.name === 'AbortError' ? 'Generation timed out after 75s. Please retry.' : err.message;
      showNotification('Failed to generate blogs: ' + msg, 'error');
    } finally {
      clearInterval(stepTimer);
      clearTimeout(clientTimeout);
      setGenerationStep('');
      setIsGeneratingBlogs(false);
    }
  };

  const handleSeedAll = async () => {
    if (!confirm('Re-seed the 10 Worlds curation queue with default pre-approved and discovery videos?')) return;
    setLoading(true);
    try {
      const res = await fetch('/api/worlds/seed', { method: 'POST' });
      const data = await res.json();
      if (data.status === 'success' || data.success) {
        showNotification(`Seeded ${data.seeded_count || 50} videos across all 10 Worlds.`);
        await fetchWorlds();
      }
    } catch (err) {
      showNotification('Seed failed: ' + err.message, 'error');
    } finally {
      setLoading(false);
    }
  };

  // Compute stats across all worlds
  let totalVideos = 0;
  let totalStarred = 0;
  let totalTrusted = 0;
  let totalDiscovery = 0;

  for (const meta of WORLD_METADATA) {
    const list = getVideosForWorld(meta.name);
    totalVideos += list.length;
    totalStarred += list.filter(v => v.status === 'starred_for_week').length;
    totalTrusted += list.filter(v => v.source_type === 'trusted').length;
    totalDiscovery += list.filter(v => v.source_type === 'discovery').length;
  }

  return (
    <div className="space-y-4">
      {/* Top Banner: Clean 2-Column Header */}
      <div
        data-tour="curation-hero"
        className="rounded-xl bg-gradient-to-br from-[#0f172a] via-[#131c31] to-[#1e1b4b] text-white p-5 shadow-sm border border-[rgba(148,163,184,0.14)]"
      >
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-5">
          {/* Left Column: Title, Subtitle & Inline Stats */}
          <div className="max-w-2xl">
            <div className="inline-flex items-center gap-2 text-[11px] font-medium text-indigo-300 mb-1.5">
              <Film className="w-3.5 h-3.5 text-indigo-400" strokeWidth={1.75} />
              <span className="uppercase tracking-wider">10 Worlds Curation Studio</span>
              <span className="text-slate-500">·</span>
              <span className="tabular-nums text-slate-300">Batch {weekBatch}</span>
            </div>
            <h2 className="text-lg md:text-xl font-bold tracking-tight text-[#f8fafc] leading-tight">
              StreamHorse 10 Worlds YouTube Curation Studio
            </h2>
            <p className="text-xs text-slate-300/85 mt-1 leading-relaxed">
              Balancing the <strong className="text-white font-semibold">60% Trusted / 40% Discovery</strong> split across all 10 StreamHorse Worlds. Star top picks for the weekly blog &amp; AI script, swap candidates on the fly, and promote creators to the CRM funnel.
            </p>

            {/* Inline Studio Metrics */}
            <div className="flex flex-wrap items-center gap-2 mt-3 pt-3 border-t border-[rgba(148,163,184,0.14)] text-xs">
              <span className="px-2.5 py-1 rounded-md bg-[#0b1120]/60 text-slate-200 font-medium inline-flex items-center gap-1.5 border border-[rgba(148,163,184,0.14)] tabular-nums">
                <span className="text-slate-400">Queue:</span>
                <strong className="text-[#f8fafc]">{totalVideos} Active</strong>
                <span className="text-[11px] text-slate-400">(5/world)</span>
              </span>
              <span className="px-2.5 py-1 rounded-md bg-[#0b1120]/60 text-slate-200 font-medium inline-flex items-center gap-1.5 border border-[rgba(148,163,184,0.14)] tabular-nums">
                <span className="w-1.5 h-1.5 rounded-full bg-amber-400"></span>
                <span className="text-slate-400">Weekly Starred:</span>
                <strong className="text-[#f8fafc]">{totalStarred}</strong>
              </span>
              <span className="px-2.5 py-1 rounded-md bg-[#0b1120]/60 text-slate-200 font-medium inline-flex items-center gap-1.5 border border-[rgba(148,163,184,0.14)] tabular-nums">
                <span className="w-1.5 h-1.5 rounded-full bg-indigo-400"></span>
                <span className="text-slate-400">60% Trusted:</span>
                <strong className="text-[#f8fafc]">{totalTrusted}</strong>
              </span>
              <span className="px-2.5 py-1 rounded-md bg-[#0b1120]/60 text-slate-200 font-medium inline-flex items-center gap-1.5 border border-[rgba(148,163,184,0.14)] tabular-nums">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-400"></span>
                <span className="text-slate-400">40% Discovery:</span>
                <strong className="text-[#f8fafc]">{totalDiscovery}</strong>
              </span>
            </div>
          </div>

          {/* Right Column: Master Action Buttons */}
          <div className="flex flex-wrap lg:flex-col items-stretch sm:items-end gap-2 shrink-0">
            <div className="flex items-center gap-2 flex-wrap justify-end">
              {generationMeta && (
                <span
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[11px] font-medium bg-[#0b1120]/70 text-slate-200 border border-[rgba(148,163,184,0.18)] tabular-nums"
                  title={
                    generationMeta.fallbackTriggered
                      ? `Template fallback used${generationMeta.fallbackReason ? `: ${generationMeta.fallbackReason}` : ''}`
                      : `Model: ${generationMeta.modelUsed}${generationMeta.fallbackReason ? ` (${generationMeta.fallbackReason})` : ''}`
                  }
                >
                  {generationMeta.fallbackTriggered ? (
                    <AlertTriangle className="w-3.5 h-3.5 text-amber-400" strokeWidth={1.75} />
                  ) : (
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" strokeWidth={1.75} />
                  )}
                  <span>
                    {generationMeta.fallbackTriggered
                      ? 'Standard Template Used'
                      : `AI Draft Ready · ${(generationMeta.durationMs / 1000).toFixed(1)}s`}
                  </span>
                </span>
              )}

              <button
                onClick={handleGenerateArticles}
                disabled={isGeneratingBlogs}
                className="px-4 py-2 bg-[#4f46e5] hover:bg-[#4338ca] disabled:opacity-60 text-white font-semibold rounded-lg text-xs shadow-sm transition-colors flex items-center justify-center gap-2 cursor-pointer"
                title="Generate 1 Overarching Top 10 Article + 10 World-Specific Articles + 1 5-Min AI Countdown Script"
              >
                {isGeneratingBlogs ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" strokeWidth={1.75} />
                ) : (
                  <Sparkles className="w-3.5 h-3.5" strokeWidth={1.75} />
                )}
                <span>
                  {isGeneratingBlogs
                    ? generationStep || 'Generating Studio...'
                    : 'Generate 11 Articles & AI Script'}
                </span>
              </button>
            </div>

            <div className="flex items-center gap-2">
              <button
                data-tour="curation-export-btn"
                onClick={() => setIsBlogModalOpen(true)}
                className="px-3 py-1.5 bg-[#162033] hover:bg-[#1c2940] text-[#e2e8f0] border border-[rgba(148,163,184,0.2)] rounded-lg text-xs font-medium transition-colors flex items-center gap-1.5 cursor-pointer"
                title="Open Blog Viewer Studio to view, copy, or download generated HTML and Markdown"
              >
                <Upload className="w-3.5 h-3.5 text-slate-400" strokeWidth={1.75} />
                <span>Export for GoDaddy / Doc</span>
              </button>

              <button
                onClick={handleSeedAll}
                className="px-3 py-1.5 bg-[#162033] hover:bg-[#1c2940] text-[#e2e8f0] border border-[rgba(148,163,184,0.2)] rounded-lg text-xs font-medium transition-colors flex items-center gap-1.5 cursor-pointer"
                title="Re-seed all 10 world queues from pre-approved trusted channels and discovery pool"
              >
                <RotateCcw className="w-3.5 h-3.5 text-slate-400" strokeWidth={1.75} />
                <span>Reset &amp; Seed</span>
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Quiet, Slim, Dismissible AI Review Info Line */}
      {showReviewReminder && (
        <div className="px-3.5 py-2 rounded-lg bg-slate-100 dark:bg-[#131c31] border border-slate-200 dark:border-[rgba(148,163,184,0.14)] text-slate-600 dark:text-slate-300 text-xs flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <AlertTriangle className="w-3.5 h-3.5 text-amber-500 dark:text-amber-400 shrink-0" strokeWidth={1.75} />
            <span>
              <strong className="font-semibold text-slate-800 dark:text-slate-100">Human review note:</strong> AI summaries only reference each video’s title and description. Verify the actual video before recording or publishing.
            </span>
          </div>
          <button
            type="button"
            onClick={() => setShowReviewReminder(false)}
            className="text-slate-400 hover:text-slate-700 dark:hover:text-slate-100 p-0.5 rounded cursor-pointer shrink-0"
            aria-label="Dismiss reminder"
          >
            <X className="w-3.5 h-3.5" strokeWidth={1.75} />
          </button>
        </div>
      )}

      {/* Sticky 10 Worlds Quick-Jump Pill Bar (Exact 10 Worlds order preserved) */}
      <div
        data-tour="worlds-jump-bar"
        className="sticky top-0 z-20 bg-slate-50/95 dark:bg-[#0b1120]/95 backdrop-blur-md py-2 px-3 border border-slate-200 dark:border-[rgba(148,163,184,0.14)] rounded-xl flex items-center gap-1.5 overflow-x-auto custom-scrollbar"
      >
        <span className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider mr-1 shrink-0">
          Jump to:
        </span>
        {WORLD_METADATA.map((meta) => {
          const list = getVideosForWorld(meta.name);
          const starCount = list.filter(v => v.status === 'starred_for_week').length;
          const WorldIcon = meta.Icon;
          return (
            <a
              key={meta.name}
              href={`#world-${meta.name.toLowerCase()}`}
              className="px-2.5 py-1 rounded-lg text-xs font-medium transition-colors whitespace-nowrap bg-white dark:bg-[#131c31] hover:bg-slate-100 dark:hover:bg-[#1e293b] text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-[rgba(148,163,184,0.14)] flex items-center gap-1.5 no-underline cursor-pointer shrink-0"
            >
              <WorldIcon className="w-3.5 h-3.5 text-slate-400" strokeWidth={1.75} />
              <span>{meta.name}</span>
              <span
                className={`inline-flex items-center gap-0.5 px-1.5 py-0.2 rounded text-[10px] font-semibold tabular-nums ${
                  starCount > 0
                    ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                    : 'bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400'
                }`}
              >
                {starCount}
                <Star className="w-2.5 h-2.5" strokeWidth={1.75} />
              </span>
            </a>
          );
        })}
      </div>

      {/* Floating / Toast Notification */}
      {notification && (
        <div
          className={`px-3.5 py-2.5 rounded-lg text-xs font-medium flex items-center justify-between border ${
            notification.type === 'error'
              ? 'bg-rose-50 text-rose-800 border-rose-200 dark:bg-rose-500/10 dark:text-rose-200 dark:border-rose-500/25'
              : 'bg-emerald-50 text-emerald-900 border-emerald-200 dark:bg-[#131c31] dark:text-emerald-300 dark:border-emerald-500/25'
          }`}
        >
          <div className="flex items-center gap-2">
            {notification.type === 'error' ? (
              <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0" strokeWidth={1.75} />
            ) : (
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" strokeWidth={1.75} />
            )}
            <span>{notification.text}</span>
          </div>
          <button
            onClick={() => setNotification(null)}
            className="hover:opacity-75 cursor-pointer ml-4 text-slate-400"
            aria-label="Close notification"
          >
            <X className="w-3.5 h-3.5" strokeWidth={1.75} />
          </button>
        </div>
      )}

      {/* 10 Worlds Horizontal Rows */}
      {loading ? (
        <div className="py-24 text-center text-slate-400 text-sm flex flex-col items-center gap-2">
          <Loader2 className="w-6 h-6 animate-spin text-indigo-400" strokeWidth={1.75} />
          <p>Loading 10 Worlds Curation Batches...</p>
        </div>
      ) : (
        <div className="space-y-6">
          {WORLD_METADATA.map((meta, idx) => {
            const videos = getVideosForWorld(meta.name);
            const isRowLoading = actionLoading[meta.name];
            const isAiLoading = actionLoading[`${meta.name}_ai`];
            const trustedCount = videos.filter(v => v.source_type === 'trusted').length;
            const discoveryCount = videos.filter(v => v.source_type === 'discovery').length;
            const WorldIcon = meta.Icon;

            return (
              <div
                key={meta.name}
                id={`world-${meta.name.toLowerCase()}`}
                data-tour={idx === 0 ? 'first-world-row' : undefined}
                className="bg-white dark:bg-[#131c31] rounded-xl border border-slate-200 dark:border-[rgba(148,163,184,0.14)] p-4 scroll-mt-16"
              >
                {/* World Row Header */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-3.5 pb-3 border-b border-slate-100 dark:border-[rgba(148,163,184,0.12)]">
                  <div className="flex items-center gap-3">
                    <div className="w-8 h-8 rounded-lg bg-slate-100 dark:bg-[#0f172a] border border-slate-200 dark:border-[rgba(148,163,184,0.14)] flex items-center justify-center shrink-0">
                      <WorldIcon className="w-4 h-4 text-slate-500 dark:text-slate-300" strokeWidth={1.75} />
                    </div>
                    <div>
                      <div className="flex items-center gap-2">
                        <h3 className="text-sm font-bold text-slate-900 dark:text-[#f8fafc] tracking-tight">
                          {meta.name} Channel
                        </h3>
                        <span className="px-2 py-0.5 rounded-md text-[11px] font-medium bg-slate-100 text-slate-600 dark:bg-[#0f172a] dark:text-slate-400 border border-slate-200 dark:border-[rgba(148,163,184,0.14)] tabular-nums">
                          {trustedCount} Trusted · {discoveryCount} Discovery
                        </span>
                      </div>
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">{meta.desc}</p>
                    </div>
                  </div>

                  {/* World Action Controls */}
                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => handleEnrichWorldAI(meta.name)}
                      disabled={isAiLoading || isRowLoading}
                      className={secondaryBtnClass}
                      title={`Extract grounded summary phrases from titles & descriptions for ${meta.name} Channel`}
                    >
                      {isAiLoading ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin text-slate-400" strokeWidth={1.75} />
                      ) : (
                        <Sparkles className="w-3.5 h-3.5 text-slate-400" strokeWidth={1.75} />
                      )}
                      <span>{isAiLoading ? 'Analyzing...' : 'AI Phrases'}</span>
                    </button>
                    <button
                      onClick={() => handleShuffleWorld(meta.name)}
                      disabled={isRowLoading}
                      className={secondaryBtnClass}
                      title={`Shuffle and load 5 fresh videos for ${meta.name} Channel`}
                    >
                      {isRowLoading ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin text-slate-400" strokeWidth={1.75} />
                      ) : (
                        <Shuffle className="w-3.5 h-3.5 text-slate-400" strokeWidth={1.75} />
                      )}
                      <span>{isRowLoading ? 'Refreshing...' : `Refresh ${meta.name} Batch`}</span>
                    </button>
                  </div>
                </div>

                {/* Horizontal Scrolling Video Cards Container */}
                {videos.length === 0 ? (
                  <div className="py-8 text-center text-slate-400 text-xs bg-slate-50 dark:bg-[#0f172a]/50 rounded-xl border border-dashed border-slate-200 dark:border-[rgba(148,163,184,0.14)]">
                    No videos queued for this World yet. Click &quot;Refresh {meta.name} Batch&quot; above to populate.
                  </div>
                ) : (
                  <div className="flex items-stretch gap-3.5 overflow-x-auto pb-2 pt-0.5 custom-scrollbar">
                    {videos.map((vid) => (
                      <WorldVideoCard
                        key={vid.video_id}
                        video={vid}
                        onStar={handleStarVideo}
                        onSwap={handleSwapVideo}
                        onPromote={handlePromoteVideo}
                      />
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Blog & AI Script Viewer Modal */}
      <BlogViewerModal
        isOpen={isBlogModalOpen}
        onClose={() => setIsBlogModalOpen(false)}
        initialWeekBatch={weekBatch}
        initialGenerationMeta={generationMeta}
      />
    </div>
  );
}
