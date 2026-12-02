import React, { useEffect, useState } from 'react';
import { ArrowRight, Building2, ChevronLeft, ChevronRight, Pause, Play } from 'lucide-react';

export interface SlideBannerItem {
  id: string;
  number: string;
  tabLabel: string;
  kicker: string;
  title: string;
  subtitle: string;
  statPrimary: string;
  statSecondary: string;
  imageSrc: string;
  imageAlt: string;
  ctaLabel: string;
  onAction: () => void;
}

interface PhotoSlideBannerProps {
  slides: SlideBannerItem[];
  ariaLabel?: string;
  heightClass?: string;
}

const FOCUS_RING =
  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-500 focus-visible:ring-offset-2';

export const PhotoSlideBanner: React.FC<PhotoSlideBannerProps> = ({
  slides,
  ariaLabel = 'Galeri slide 6 gambar dokumentasi Huntara BNPB NTT',
  heightClass = 'h-[300px] sm:h-[340px] lg:h-[380px]',
}) => {
  const [activeSlide, setActiveSlide] = useState(0);
  const [isSlidePaused, setIsSlidePaused] = useState(false);
  const [failedImages, setFailedImages] = useState<Record<string, boolean>>({});

  useEffect(() => {
    if (isSlidePaused || slides.length <= 1) return;
    if (typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      return;
    }
    const timer = window.setInterval(() => {
      setActiveSlide((prev) => (prev + 1) % slides.length);
    }, 6000);
    return () => window.clearInterval(timer);
  }, [isSlidePaused, slides.length]);

  const goPrev = () => setActiveSlide((prev) => (prev - 1 + slides.length) % slides.length);
  const goNext = () => setActiveSlide((prev) => (prev + 1) % slides.length);

  return (
    <section
      aria-roledescription="carousel"
      aria-label={ariaLabel}
      onMouseEnter={() => setIsSlidePaused(true)}
      onMouseLeave={() => setIsSlidePaused(false)}
      onKeyDown={(e) => {
        if (e.key === 'ArrowLeft') {
          e.preventDefault();
          goPrev();
        } else if (e.key === 'ArrowRight') {
          e.preventDefault();
          goNext();
        }
      }}
      className="overflow-hidden rounded-xl border border-slate-200 bg-slate-900"
    >
      <div className={`relative ${heightClass} overflow-hidden`}>
        {/* Sliding 6-image track */}
        <div
          className="flex h-full transition-transform duration-500 ease-[cubic-bezier(0.16,1,0.3,1)] motion-reduce:transition-none"
          style={{ transform: `translate3d(-${activeSlide * 100}%, 0, 0)` }}
        >
          {slides.map((slide, index) => {
            const isBroken = Boolean(failedImages[slide.id]);
            return (
              <div
                key={slide.id}
                aria-hidden={index !== activeSlide}
                className="relative h-full w-full shrink-0 select-none bg-slate-900"
              >
                {isBroken ? (
                  <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-slate-800 via-slate-900 to-slate-950">
                    <Building2 className="h-14 w-14 text-slate-700" aria-hidden="true" />
                  </div>
                ) : (
                  <img
                    src={slide.imageSrc}
                    alt={slide.imageAlt}
                    referrerPolicy="no-referrer"
                    loading={index === 0 ? 'eager' : 'lazy'}
                    onError={() => setFailedImages((prev) => ({ ...prev, [slide.id]: true }))}
                    className="h-full w-full object-cover object-center"
                  />
                )}

                {/* Measured contrast scrim */}
                <div
                  className="pointer-events-none absolute inset-0 bg-gradient-to-t from-slate-950/92 via-slate-950/50 to-slate-950/20"
                  aria-hidden="true"
                />
                <div
                  className="pointer-events-none absolute inset-0 bg-gradient-to-r from-slate-950/75 via-slate-950/25 to-transparent"
                  aria-hidden="true"
                />

                {/* Slide Content Overlay */}
                <div className="absolute inset-0 flex flex-col justify-between p-5 sm:p-7 lg:p-8">
                  <div className="flex items-center justify-between gap-4">
                    <p className="text-xs font-medium tracking-wide text-slate-200">{slide.kicker}</p>
                    <span className="shrink-0 font-mono text-xs tabular-nums text-slate-200">
                      {slide.number} / {String(slides.length).padStart(2, '0')}
                    </span>
                  </div>

                  <div className="flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
                    <div className="max-w-2xl">
                      <h2 className="font-display text-xl font-semibold tracking-tight text-white text-balance sm:text-2xl lg:text-3xl">
                        {slide.title}
                      </h2>
                      <p className="mt-2 max-w-xl text-sm leading-relaxed text-slate-200 line-clamp-2">
                        {slide.subtitle}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-4 lg:shrink-0 lg:flex-col lg:items-end lg:gap-3">
                      <div className="text-left lg:text-right">
                        <div className="text-base font-semibold tabular-nums text-white sm:text-lg">
                          {slide.statPrimary}
                        </div>
                        <div className="text-xs tabular-nums text-slate-300">{slide.statSecondary}</div>
                      </div>

                      <button
                        type="button"
                        onClick={slide.onAction}
                        tabIndex={index === activeSlide ? 0 : -1}
                        className={`inline-flex shrink-0 cursor-pointer items-center gap-2 whitespace-nowrap rounded-md bg-orange-600 px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-orange-700 ${FOCUS_RING}`}
                      >
                        <span>{slide.ctaLabel}</span>
                        <ArrowRight className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        {/* Left / Right Slide Controls */}
        <div className="pointer-events-none absolute inset-y-0 left-0 right-0 flex items-center justify-between px-3 sm:px-4">
          <button
            type="button"
            onClick={goPrev}
            aria-label="Slide sebelumnya"
            className={`pointer-events-auto flex h-10 w-10 cursor-pointer items-center justify-center rounded-md border border-white/20 bg-slate-950/65 text-white backdrop-blur-sm transition-colors hover:bg-slate-900 ${FOCUS_RING}`}
          >
            <ChevronLeft className="h-5 w-5" />
          </button>
          <button
            type="button"
            onClick={goNext}
            aria-label="Slide berikutnya"
            className={`pointer-events-auto flex h-10 w-10 cursor-pointer items-center justify-center rounded-md border border-white/20 bg-slate-950/65 text-white backdrop-blur-sm transition-colors hover:bg-slate-900 ${FOCUS_RING}`}
          >
            <ChevronRight className="h-5 w-5" />
          </button>
        </div>
      </div>

      {/* Bottom 6-Slide Selector Bar + Auto-Slide Pause Control */}
      <div className="flex flex-col border-t border-slate-800 bg-slate-950 sm:flex-row sm:items-stretch">
        <div className="grid flex-1 grid-cols-3 divide-x divide-y divide-slate-800 sm:grid-cols-6 sm:divide-y-0">
          {slides.map((slide, index) => {
            const isActive = index === activeSlide;
            return (
              <button
                key={slide.id}
                type="button"
                onClick={() => setActiveSlide(index)}
                aria-current={isActive ? 'true' : undefined}
                className={`flex min-h-[44px] cursor-pointer items-center justify-center gap-2 px-3 py-2.5 text-left transition-colors whitespace-nowrap ${
                  isActive
                    ? 'bg-slate-800 text-white font-semibold'
                    : 'bg-slate-950 text-slate-400 hover:bg-slate-900 hover:text-slate-200'
                } ${FOCUS_RING}`}
              >
                <span
                  className={`font-mono text-xs tabular-nums ${
                    isActive ? 'text-orange-400' : 'text-slate-500'
                  }`}
                >
                  {slide.number}
                </span>
                <span className="truncate text-xs">{slide.tabLabel}</span>
              </button>
            );
          })}
        </div>

        <button
          type="button"
          onClick={() => setIsSlidePaused((p) => !p)}
          aria-label={isSlidePaused ? 'Putar slide otomatis' : 'Jeda slide otomatis'}
          className={`flex min-h-[44px] shrink-0 cursor-pointer items-center justify-center gap-2 border-t border-slate-800 bg-slate-950 px-4 text-xs font-medium text-slate-300 transition-colors hover:bg-slate-900 hover:text-white sm:border-t-0 sm:border-l whitespace-nowrap ${FOCUS_RING}`}
        >
          {isSlidePaused ? <Play className="h-3.5 w-3.5" /> : <Pause className="h-3.5 w-3.5" />}
          <span>{isSlidePaused ? 'Putar Slide' : 'Jeda Slide'}</span>
        </button>
      </div>
    </section>
  );
};
