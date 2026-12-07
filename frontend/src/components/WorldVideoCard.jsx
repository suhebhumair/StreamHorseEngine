import React, { useState } from 'react';
import {
  Play,
  Star,
  RefreshCw,
  Copy,
  Check,
  ExternalLink,
  Plus
} from 'lucide-react';

function formatViews(n) {
  if (!n) return '0 views';
  if (n >= 1_000_000) return (n / 1_000_000).toFixed(1) + 'M views';
  if (n >= 1_000) return (n / 1_000).toFixed(1) + 'K views';
  return n.toLocaleString() + ' views';
}

function normalizeText(str) {
  return String(str || '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function isObservationDuplicate(description, observation) {
  const d = normalizeText(description);
  const o = normalizeText(observation);
  if (!d || !o) return false;
  if (d === o) return true;
  if (d.startsWith(o.slice(0, 60)) || o.startsWith(d.slice(0, 60))) return true;
  if (d.includes(o) || o.includes(d)) return true;

  const dWords = new Set(d.split(' ').filter(w => w.length > 2));
  const oWords = o.split(' ').filter(w => w.length > 2);
  if (oWords.length === 0 || dWords.size === 0) return false;
  const overlap = oWords.filter(w => dWords.has(w)).length;
  return overlap / oWords.length >= 0.72;
}

export default function WorldVideoCard({
  video,
  onStar,
  onSwap,
  onPromote
}) {
  const [isPlaying, setIsPlaying] = useState(false);
  const [showFullDesc, setShowFullDesc] = useState(false);
  const [loadingAction, setLoadingAction] = useState(null);
  const [copied, setCopied] = useState(false);

  const isStarred = video.status === 'starred_for_week';
  const isTrusted = video.source_type === 'trusted';
  const embedUrl = `https://www.youtube.com/embed/${video.video_id}?autoplay=1`;
  const watchUrl = `https://www.youtube.com/watch?v=${video.video_id}`;

  const hasDesc = Boolean(video.video_description && video.video_description.trim());
  const hasObservation = Boolean(video.llm_observation && video.llm_observation.trim());
  const hideDuplicateObservation = hasDesc && hasObservation && isObservationDuplicate(video.video_description, video.llm_observation);

  const handleCopyLink = async (e) => {
    e.stopPropagation();
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(watchUrl);
      } else {
        const input = document.createElement('input');
        input.value = watchUrl;
        document.body.appendChild(input);
        input.select();
        document.execCommand('copy');
        document.body.removeChild(input);
      }
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch (err) {
      console.error('Failed to copy video URL:', err);
    }
  };

  const handleStarClick = async (e) => {
    e.stopPropagation();
    setLoadingAction('star');
    try {
      await onStar(video.video_id);
    } finally {
      setLoadingAction(null);
    }
  };

  const handleSwapClick = async (e) => {
    e.stopPropagation();
    setLoadingAction('swap');
    try {
      await onSwap(video.video_id);
    } finally {
      setLoadingAction(null);
    }
  };

  const handlePromoteClick = async (e) => {
    e.stopPropagation();
    setLoadingAction('promote');
    try {
      await onPromote(video.video_id);
    } finally {
      setLoadingAction(null);
    }
  };

  return (
    <div
      className={`flex-none w-80 rounded-xl overflow-hidden border transition-colors flex flex-col bg-white dark:bg-[#0f172a] ${
        isStarred
          ? 'ring-1 ring-amber-400/70 border-amber-400/70 dark:border-amber-400/60'
          : 'border-slate-200 dark:border-[rgba(148,163,184,0.14)] hover:border-slate-300 dark:hover:border-[rgba(148,163,184,0.3)]'
      }`}
    >
      {/* Video Preview or Click-to-Play Embed */}
      <div className="relative aspect-video bg-slate-950 overflow-hidden cursor-pointer group shrink-0">
        {isPlaying ? (
          <iframe
            src={embedUrl}
            title={video.video_title}
            className="w-full h-full border-0"
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
            allowFullScreen
          ></iframe>
        ) : (
          <div className="w-full h-full relative" onClick={() => setIsPlaying(true)} title="Click to play preview inline">
            <img
              src={video.thumbnail_url || `https://i.ytimg.com/vi/${video.video_id}/hqdefault.jpg`}
              alt={video.video_title}
              className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
              loading="lazy"
              onError={(e) => {
                e.target.src = 'https://images.unsplash.com/photo-1553284965-83fd3e82fa5a?auto=format&fit=crop&w=600&q=70';
              }}
            />
            {/* Play Button Overlay */}
            <div className="absolute inset-0 bg-black/25 group-hover:bg-black/15 transition-colors flex items-center justify-center">
              <div className="w-10 h-10 rounded-full bg-slate-950/80 backdrop-blur-xs border border-white/20 text-white flex items-center justify-center shadow-md group-hover:scale-105 transition-transform">
                <Play className="w-4 h-4 fill-current ml-0.5" strokeWidth={1.75} />
              </div>
            </div>

            {/* Single Subtle Frosted Corner Badge */}
            <div className="absolute top-2 left-2">
              <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md text-[10px] font-medium bg-slate-950/75 backdrop-blur-xs border border-white/15 text-slate-100">
                <span className={`w-1.5 h-1.5 rounded-full ${isTrusted ? 'bg-indigo-400' : 'bg-emerald-400'}`}></span>
                <span>{isTrusted ? 'Trusted' : 'Discovery'}</span>
              </span>
            </div>
          </div>
        )}
      </div>

      {/* Video Information & Actions */}
      <div className="p-3.5 flex-1 flex flex-col">
        <div>
          <h4 className="text-xs font-semibold text-slate-900 dark:text-[#f8fafc] line-clamp-2 leading-snug mb-1.5">
            <a
              href={watchUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="hover:text-indigo-600 dark:hover:text-indigo-300 transition-colors"
              title={`Watch "${video.video_title}" on YouTube`}
            >
              {video.video_title}
            </a>
          </h4>

          {/* Metadata Line: Channel + Views + Storyline Score */}
          <div className="flex items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-slate-400">
            <a
              href={video.channel_url || `https://www.youtube.com/channel/${video.channel_id}`}
              target="_blank"
              rel="noopener noreferrer"
              className="font-medium text-slate-700 dark:text-slate-300 hover:text-indigo-600 dark:hover:text-indigo-300 truncate"
              title={video.channel_name}
            >
              {video.channel_name}
            </a>
            <span className="shrink-0 tabular-nums">
              {formatViews(video.view_count)}
              {video.storyline_score > 0 ? ` · Storyline ${video.storyline_score}/10` : ''}
            </span>
          </div>

          {/* Flat Summary / Creator Description separated by 1px hairline */}
          {hasDesc && (
            <div className="mt-2.5 pt-2.5 border-t border-slate-200 dark:border-white/[0.06] text-[11px] text-slate-600 dark:text-slate-300 leading-relaxed">
              <div className="flex items-center justify-between mb-1">
                <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                  Summary
                </span>
                <button
                  type="button"
                  onClick={() => setShowFullDesc(prev => !prev)}
                  className="text-[10px] font-medium text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer"
                >
                  {showFullDesc ? 'Show Less' : 'Read Full'}
                </button>
              </div>
              <p className={showFullDesc ? 'whitespace-pre-line' : 'line-clamp-2'}>
                {video.video_description}
              </p>
            </div>
          )}

          {/* Distinct AI Note separated by 1px hairline (collapsed automatically if duplicate of description) */}
          {hasObservation && !hideDuplicateObservation && (
            <div
              className="mt-2.5 pt-2.5 border-t border-slate-200 dark:border-white/[0.06] text-[11px] text-slate-600 dark:text-slate-300 leading-relaxed"
              title={video.llm_observation}
            >
              <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400 mb-1">
                AI Note
              </div>
              <p className="line-clamp-2 text-slate-500 dark:text-slate-400">
                {video.llm_observation}
              </p>
            </div>
          )}
        </div>

        {/* Uniform Single-Row Action Footer pinned to bottom */}
        <div className="mt-auto pt-3">
          <div className="pt-2.5 border-t border-slate-200 dark:border-white/[0.06] flex items-center justify-between gap-1 flex-nowrap whitespace-nowrap">
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={handleStarClick}
                disabled={loadingAction === 'star'}
                className={`px-2 py-1 rounded-md text-[11px] font-medium transition-colors inline-flex items-center gap-1 cursor-pointer border ${
                  isStarred
                    ? 'bg-amber-500/15 text-amber-700 border-amber-400/50 dark:bg-amber-500/15 dark:text-amber-300 dark:border-amber-400/50'
                    : 'bg-slate-100 hover:bg-slate-200 text-slate-700 border-slate-200 dark:bg-[#162033] dark:hover:bg-[#1c2940] dark:text-[#e2e8f0] dark:border-[rgba(148,163,184,0.18)]'
                }`}
                title="Star this video for StreamHorse Weekly Top 10 Refresh & AI Countdown"
              >
                <Star className={`w-3 h-3 ${isStarred ? 'fill-current text-amber-400' : 'text-slate-400'}`} strokeWidth={1.75} />
                <span>{isStarred ? 'Starred' : 'Star'}</span>
              </button>

              <button
                type="button"
                onClick={handleSwapClick}
                disabled={loadingAction === 'swap'}
                className="px-2 py-1 rounded-md text-[11px] font-medium bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-200 dark:bg-[#162033] dark:hover:bg-[#1c2940] dark:text-[#e2e8f0] dark:border-[rgba(148,163,184,0.18)] transition-colors inline-flex items-center gap-1 cursor-pointer"
                title="Swap this single card with another queued video from this World"
              >
                <RefreshCw className={`w-3 h-3 text-slate-400 ${loadingAction === 'swap' ? 'animate-spin' : ''}`} strokeWidth={1.75} />
                <span>Swap</span>
              </button>
            </div>

            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={handleCopyLink}
                className={`px-2 py-1 rounded-md text-[11px] font-medium transition-colors inline-flex items-center gap-1 cursor-pointer border ${
                  copied
                    ? 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-500/15 dark:text-emerald-300 dark:border-emerald-500/30'
                    : 'bg-slate-100 hover:bg-slate-200 text-slate-700 border-slate-200 dark:bg-[#162033] dark:hover:bg-[#1c2940] dark:text-[#e2e8f0] dark:border-[rgba(148,163,184,0.18)]'
                }`}
                title="Copy YouTube video link to clipboard"
              >
                {copied ? (
                  <Check className="w-3 h-3 text-emerald-400" strokeWidth={1.75} />
                ) : (
                  <Copy className="w-3 h-3 text-slate-400" strokeWidth={1.75} />
                )}
                <span>{copied ? 'Copied' : 'Copy'}</span>
              </button>

              <a
                href={watchUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="px-2 py-1 rounded-md text-[11px] font-medium bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-200 dark:bg-[#162033] dark:hover:bg-[#1c2940] dark:text-[#e2e8f0] dark:border-[rgba(148,163,184,0.18)] transition-colors inline-flex items-center gap-1 no-underline cursor-pointer"
                title="Watch video on YouTube"
              >
                <ExternalLink className="w-3 h-3 text-slate-400" strokeWidth={1.75} />
                <span>Watch</span>
              </a>

              {!isTrusted && (
                <button
                  type="button"
                  onClick={handlePromoteClick}
                  disabled={loadingAction === 'promote'}
                  className="px-2 py-1 rounded-md text-[11px] font-medium bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 dark:bg-[rgba(99,102,241,0.16)] dark:hover:bg-[rgba(99,102,241,0.24)] dark:text-indigo-200 dark:border-[#6366f1]/40 transition-colors inline-flex items-center gap-1 cursor-pointer"
                  title="Add this new discovery creator into CRM under Reach Out"
                >
                  <Plus className="w-3 h-3" strokeWidth={1.75} />
                  <span>CRM</span>
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
