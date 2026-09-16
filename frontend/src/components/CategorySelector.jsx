import React, { useRef, useState, useEffect, useCallback } from 'react';

/**
 * CategorySelector with custom styled replacement scrollbar.
 * Completely eliminates the default OS horizontal scrollbar and provides:
 * - Sleek, slim custom scrollbar track matching the current theme CSS
 * - Interactive draggable and clickable scroll thumb
 * - Smooth Left / Right chevron navigation buttons
 * - Edge fade masks to indicate scrollable content
 * - Mouse wheel horizontal scrolling
 */
export default function CategorySelector({
  categories = [],
  selectedCategory = 'All',
  onSelectCategory
}) {
  const scrollContainerRef = useRef(null);
  const trackRef = useRef(null);

  const [isOverflowing, setIsOverflowing] = useState(false);
  const [canScrollLeft, setCanScrollLeft] = useState(false);
  const [canScrollRight, setCanScrollRight] = useState(false);
  const [thumbWidthPct, setThumbWidthPct] = useState(20);
  const [thumbLeftPct, setThumbLeftPct] = useState(0);
  const [isDragging, setIsDragging] = useState(false);

  const updateScrollState = useCallback(() => {
    const el = scrollContainerRef.current;
    if (!el) return;

    const { scrollLeft, scrollWidth, clientWidth } = el;
    const maxScroll = Math.max(0, scrollWidth - clientWidth);
    const overflowing = maxScroll > 1;

    setIsOverflowing(overflowing);
    setCanScrollLeft(scrollLeft > 2);
    setCanScrollRight(scrollLeft < maxScroll - 2);

    if (overflowing && scrollWidth > 0) {
      // Proportional thumb width (bounded between 12% and 80%)
      const widthPct = Math.max(12, Math.min(80, (clientWidth / scrollWidth) * 100));
      const leftPct = maxScroll > 0 ? (scrollLeft / maxScroll) * (100 - widthPct) : 0;
      setThumbWidthPct(widthPct);
      setThumbLeftPct(leftPct);
    }
  }, []);

  // Update on mount, scroll, and resize
  useEffect(() => {
    const el = scrollContainerRef.current;
    if (!el) return;

    updateScrollState();
    el.addEventListener('scroll', updateScrollState, { passive: true });

    const resizeObserver = new ResizeObserver(() => {
      updateScrollState();
    });
    resizeObserver.observe(el);

    // Also observe window resize as fallback
    window.addEventListener('resize', updateScrollState);

    return () => {
      el.removeEventListener('scroll', updateScrollState);
      resizeObserver.disconnect();
      window.removeEventListener('resize', updateScrollState);
    };
  }, [updateScrollState, categories]);

  // Horizontal scroll via mouse wheel
  useEffect(() => {
    const el = scrollContainerRef.current;
    if (!el) return;

    const handleWheel = (e) => {
      if (el.scrollWidth > el.clientWidth) {
        if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) {
          e.preventDefault();
          el.scrollLeft += e.deltaY;
        }
      }
    };

    el.addEventListener('wheel', handleWheel, { passive: false });
    return () => el.removeEventListener('wheel', handleWheel);
  }, []);

  // Scroll by step (for chevron buttons)
  const scrollBy = (amount) => {
    if (scrollContainerRef.current) {
      scrollContainerRef.current.scrollBy({
        left: amount,
        behavior: 'smooth'
      });
    }
  };

  // Click on track to jump
  const handleTrackClick = (e) => {
    const trackEl = trackRef.current;
    const scrollEl = scrollContainerRef.current;
    if (!trackEl || !scrollEl || isDragging) return;

    const rect = trackEl.getBoundingClientRect();
    const clickX = e.clientX - rect.left;
    const maxScroll = scrollEl.scrollWidth - scrollEl.clientWidth;
    if (maxScroll <= 0) return;

    const availableTrackWidth = rect.width * (1 - thumbWidthPct / 100);
    const thumbCenterOffset = (rect.width * (thumbWidthPct / 100)) / 2;
    const adjustedClick = clickX - thumbCenterOffset;
    const ratio = Math.max(0, Math.min(1, adjustedClick / availableTrackWidth));

    scrollEl.scrollTo({
      left: ratio * maxScroll,
      behavior: 'smooth'
    });
  };

  // Drag thumb
  const handleThumbMouseDown = (e) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(true);

    const startX = e.clientX;
    const scrollEl = scrollContainerRef.current;
    const trackEl = trackRef.current;
    if (!scrollEl || !trackEl) return;

    const startScrollLeft = scrollEl.scrollLeft;
    const maxScroll = scrollEl.scrollWidth - scrollEl.clientWidth;
    const trackWidth = trackEl.clientWidth;
    const availableTrackWidth = trackWidth * (1 - thumbWidthPct / 100);

    const handleMouseMove = (moveEvent) => {
      if (availableTrackWidth <= 0) return;
      const deltaX = moveEvent.clientX - startX;
      const scrollRatio = deltaX / availableTrackWidth;
      scrollEl.scrollLeft = Math.max(0, Math.min(maxScroll, startScrollLeft + scrollRatio * maxScroll));
    };

    const handleMouseUp = () => {
      setIsDragging(false);
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mouseup', handleMouseUp);
    };

    window.addEventListener('mousemove', handleMouseMove);
    window.addEventListener('mouseup', handleMouseUp);
  };

  // When a category is clicked, ensure it's comfortably visible
  const handleCategoryClick = (cat, e) => {
    onSelectCategory(cat);
    if (e?.target && e.target.scrollIntoView) {
      e.target.scrollIntoView({
        behavior: 'smooth',
        block: 'nearest',
        inline: 'nearest'
      });
    }
  };

  return (
    <div className="flex flex-col w-full min-w-0">
      {/* Category Pills Container with Edge Fade Masks */}
      <div className="relative w-full">
        {/* Left Fade Gradient Mask */}
        <div
          className={`pointer-events-none absolute left-0 top-0 bottom-0 w-8 bg-gradient-to-r from-slate-50 dark:from-slate-900 to-transparent z-10 transition-opacity duration-200 ${
            canScrollLeft ? 'opacity-100' : 'opacity-0'
          }`}
        />

        {/* Scrollable Category Pills (default scrollbar hidden via .no-scrollbar) */}
        <div
          ref={scrollContainerRef}
          className="flex items-center gap-2 overflow-x-auto no-scrollbar scroll-smooth py-1 w-full"
        >
          {categories.map((cat) => {
            const isSelected = selectedCategory === cat;
            return (
              <button
                key={cat}
                type="button"
                onClick={(e) => handleCategoryClick(cat, e)}
                className={
                  'px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-all whitespace-nowrap shrink-0 shadow-2xs ' +
                  (isSelected
                    ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-900 ring-1 ring-slate-900/10 dark:ring-white/20'
                    : 'bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-700 hover:text-slate-900 dark:hover:text-slate-200')
                }
              >
                {cat}
              </button>
            );
          })}
        </div>

        {/* Right Fade Gradient Mask */}
        <div
          className={`pointer-events-none absolute right-0 top-0 bottom-0 w-8 bg-gradient-to-l from-slate-50 dark:from-slate-900 to-transparent z-10 transition-opacity duration-200 ${
            canScrollRight ? 'opacity-100' : 'opacity-0'
          }`}
        />
      </div>

      {/* Replacement Custom Scrollbar & Nav Chevrons (matching current CSS style) */}
      {isOverflowing && (
        <div className="flex items-center gap-2 mt-2 px-0.5 select-none animate-fadeIn">
          {/* Left Chevron Button */}
          <button
            type="button"
            onClick={() => scrollBy(-220)}
            disabled={!canScrollLeft}
            aria-label="Scroll categories left"
            title="Scroll categories left"
            className="w-5 h-5 flex items-center justify-center rounded-md text-slate-500 dark:text-slate-400 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700 hover:text-slate-900 dark:hover:text-white disabled:opacity-30 disabled:cursor-not-allowed transition-all shadow-2xs shrink-0 cursor-pointer"
          >
            <svg className="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M15 19l-7-7 7-7" />
            </svg>
          </button>

          {/* Custom Styled Track Bar */}
          <div
            ref={trackRef}
            onClick={handleTrackClick}
            className="flex-1 h-1.5 bg-slate-200/90 dark:bg-slate-700/80 rounded-full cursor-pointer relative overflow-hidden group hover:bg-slate-300/80 dark:hover:bg-slate-700 transition-colors"
            title="Click or drag to scroll categories"
          >
            {/* Custom Styled Thumb */}
            <div
              onMouseDown={handleThumbMouseDown}
              style={{
                width: `${thumbWidthPct}%`,
                left: `${thumbLeftPct}%`,
              }}
              className={`absolute top-0 h-full rounded-full transition-colors cursor-grab active:cursor-grabbing ${
                isDragging
                  ? 'bg-indigo-600 dark:bg-indigo-500 cursor-grabbing'
                  : 'bg-slate-400 dark:bg-slate-500 group-hover:bg-slate-500 dark:group-hover:bg-slate-400'
              }`}
            />
          </div>

          {/* Right Chevron Button */}
          <button
            type="button"
            onClick={() => scrollBy(220)}
            disabled={!canScrollRight}
            aria-label="Scroll categories right"
            title="Scroll categories right"
            className="w-5 h-5 flex items-center justify-center rounded-md text-slate-500 dark:text-slate-400 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700 hover:text-slate-900 dark:hover:text-white disabled:opacity-30 disabled:cursor-not-allowed transition-all shadow-2xs shrink-0 cursor-pointer"
          >
            <svg className="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M9 5l7 7-7 7" />
            </svg>
          </button>
        </div>
      )}
    </div>
  );
}
