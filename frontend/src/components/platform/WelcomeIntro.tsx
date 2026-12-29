'use client';

import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { RakaMascot } from './RakaMascot';

const useIsomorphicLayoutEffect = typeof window !== 'undefined' ? useLayoutEffect : useEffect;

export type IntroPhase = 'intro' | 'flying' | 'settling' | 'done';

interface TargetMetrics {
  destLeft: number;
  destTop: number;
  destSize: number;
  flyDx: number;
  flyDy: number;
  startScale: number;
}

interface WelcomeIntroProps {
  phase: IntroPhase;
  runKey: number;
  heroSvgRef: React.RefObject<SVGSVGElement | null>;
  onFlightComplete: () => void;
  onSkip: () => void;
}

const STAGE_CAPTIONS = [
  { code: '01', text: 'Preparing Freshness Vision' },
  { code: '02', text: 'Meet Raka, Your Fresh-Produce Guide' },
  { code: '03', text: 'Entering RAKSA Platform' },
] as const;

export function WelcomeIntro({
  phase,
  runKey,
  heroSvgRef,
  onFlightComplete,
  onSkip,
}: WelcomeIntroProps) {
  const [captionIdx, setCaptionIdx] = useState(0);
  const [readyToPoint, setReadyToPoint] = useState(false);
  const [metrics, setMetrics] = useState<TargetMetrics | null>(null);
  const flightDoneRef = useRef(false);

  // Measure EXACT 0.00px viewport coordinates of Hero Raka inside HeroProduceArtwork SVG
  const measure = useCallback(() => {
    const svg = heroSvgRef.current;
    if (!svg) return;

    const vw = document.documentElement.clientWidth || window.innerWidth;
    const vh = document.documentElement.clientHeight || window.innerHeight;
    const rect = svg.getBoundingClientRect();
    if (rect.width < 20 || rect.height < 20) return;

    // Exact SVG preserveAspectRatio="xMidYMid meet" mapping for viewBox="0 10 660 444"
    // Hero Raka sits at transform="translate(534, 272) scale(0.88)"
    const pxPerUnit = Math.min(rect.width / 660, rect.height / 444);
    const renderedW = 660 * pxPerUnit;
    const renderedH = 444 * pxPerUnit;
    const offsetX = (rect.width - renderedW) * 0.5;
    const offsetY = (rect.height - renderedH) * 0.5;

    const destOriginX = rect.left + offsetX + 534 * pxPerUnit;
    const destOriginY = rect.top + offsetY + (272 - 10) * pxPerUnit;

    // RakaMascot uses square viewBox="-178 -184 356 356" => exact 1:1 size with Hero Raka
    const destSize = 356 * 0.88 * pxPerUnit;
    const destLeft = destOriginX - destSize * 0.5;
    const destTop = destOriginY - destSize * (184 / 356);

    const startOriginX = vw * 0.5;
    const startOriginY = vh * 0.56;
    const desiredIntroPx = vw < 640 ? 168 : 196;
    // Exact un-clamped scale so destSize * startScale === desiredIntroPx (0.00px size shift from SSR fallback!)
    const startScale = desiredIntroPx / destSize;

    setMetrics({
      destLeft,
      destTop,
      destSize,
      flyDx: startOriginX - destOriginX,
      flyDy: startOriginY - destOriginY,
      startScale,
    });
  }, [heroSvgRef]);

  useIsomorphicLayoutEffect(() => {
    if (phase === 'done') return;
    measure();
    const raf = window.requestAnimationFrame(measure);
    const tRecheck = window.setTimeout(measure, 350);
    // Re-measure right before liftoff (~1450ms) so destination is guaranteed 0.00px accurate
    const tPreFlight = window.setTimeout(measure, 1450);
    window.addEventListener('resize', measure, { passive: true });
    return () => {
      window.cancelAnimationFrame(raf);
      window.clearTimeout(tRecheck);
      window.clearTimeout(tPreFlight);
      window.removeEventListener('resize', measure);
    };
  }, [phase, runKey, measure]);

  // Orchestrate caption progression & smooth wave -> point-left pose BEFORE liftoff
  useEffect(() => {
    if (phase !== 'intro') return;
    flightDoneRef.current = false;
    setCaptionIdx(0);
    setReadyToPoint(false);

    const tCap2 = window.setTimeout(() => setCaptionIdx(1), 540);
    // Finite wave finishes cleanly at 860ms -> 60ms breathing beat -> smoothly lower wing at 920ms (finishes 1560ms)
    const tPoint = window.setTimeout(() => setReadyToPoint(true), 920);
    const tCap3 = window.setTimeout(() => setCaptionIdx(2), 1240);

    return () => {
      window.clearTimeout(tCap2);
      window.clearTimeout(tPoint);
      window.clearTimeout(tCap3);
    };
  }, [phase, runKey]);

  // Fallback timer ONLY if onTransitionEnd ever fails to fire (e.g. background tab)
  useEffect(() => {
    if (phase !== 'flying') return;
    const fallback = window.setTimeout(() => {
      if (!flightDoneRef.current) {
        flightDoneRef.current = true;
        onFlightComplete();
      }
    }, 1260);
    return () => window.clearTimeout(fallback);
  }, [phase, runKey, onFlightComplete]);

  // ESC keyboard shortcut
  useEffect(() => {
    if (phase === 'done') return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onSkip();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [phase, onSkip]);

  if (phase === 'done') return null;

  const isIntro = phase === 'intro';
  const isFlying = phase === 'flying';
  const isSettling = phase === 'settling';
  const activeCaption = STAGE_CAPTIONS[captionIdx];

  const handleTransformEnd = (e: React.TransitionEvent<HTMLDivElement>) => {
    if (!isFlying || e.target !== e.currentTarget || e.propertyName !== 'transform') return;
    if (flightDoneRef.current) return;
    flightDoneRef.current = true;
    onFlightComplete();
  };

  return (
    <div
      key={runKey}
      role="dialog"
      aria-modal="true"
      aria-label="Pembukaan sinematik platform RAKSA"
      className={`fixed inset-0 z-50 overflow-hidden ${!isIntro ? 'pointer-events-none' : ''}`}
    >
      {/* Dark Charcoal Intro Overlay matching raksa-app.zip theme */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_50%_44%,rgba(38,38,38,0.92)_0%,rgba(25,25,25,0.96)_52%,rgba(14,14,14,0.98)_100%)] transition-opacity duration-[1050ms] ease-[cubic-bezier(0.22,1,0.36,1)]"
        style={{ opacity: isIntro ? 1 : 0 }}
      />

      {/* Soft Lime Ambient Glow Behind Center Stage */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute top-[55%] left-1/2 h-[420px] w-[420px] transition-all duration-[850ms] ease-[cubic-bezier(0.22,1,0.36,1)] sm:h-[520px] sm:w-[520px]"
        style={{
          opacity: isIntro ? 1 : 0,
          transform: isIntro
            ? 'translate3d(-50%, -50%, 0) scale(1)'
            : 'translate3d(-50%, -50%, 0) scale(0.88)',
        }}
      >
        <div className="intro-aura h-full w-full rounded-full bg-[radial-gradient(circle,rgba(158,255,0,0.18)_0%,rgba(158,255,0,0.06)_46%,transparent_72%)]" />
      </div>

      {/* Top Bar: Brand Label + Skip Intro Button */}
      <div className="relative z-30 mx-auto flex w-full max-w-[1240px] items-center justify-between px-5 py-5 lg:px-8">
        <div
          className="inline-flex items-center gap-2.5 transition-opacity duration-400"
          style={{ opacity: isIntro ? 1 : 0 }}
        >
          <svg width="28" height="28" viewBox="0 0 32 32" fill="none" aria-hidden="true">
            <rect width="32" height="32" rx="8" fill="#9EFF00" />
            <path d="M9.5 21.5 C9.5 13.5 14.6 9.2 22.5 9.5 C22.2 17.4 17.6 22.5 9.5 21.5 Z" fill="#191919" />
            <path d="M10.5 20.8 L19.0 12.6" stroke="#9EFF00" strokeWidth="1.8" strokeLinecap="round" />
          </svg>
          <span className="font-mono-data text-[11px] font-semibold tracking-[0.14em] text-[#98989A]">
            FRESH-PRODUCE CO-PILOT
          </span>
        </div>

        <button
          type="button"
          onClick={onSkip}
          className="btn-tactile group inline-flex min-h-[44px] items-center gap-2.5 rounded-lg border border-[#333333] bg-[#262626] px-4 py-2 text-xs font-semibold text-[#E6E6E6] backdrop-blur-sm transition-all duration-350 hover:border-[#9EFF00]/60 hover:text-white"
          style={{
            opacity: isIntro ? 1 : 0,
            pointerEvents: isIntro ? 'auto' : 'none',
          }}
        >
          <span>Skip Intro</span>
          <span className="rounded border border-[#333333] bg-[#191919] px-1.5 py-0.5 font-mono-data text-[10px] font-bold text-[#9EFF00]">
            ESC
          </span>
        </button>
      </div>

      {/* Prominent RAKSA Title & Tagline (renders immediately on SSR frame 0) */}
      <div
        className={`pointer-events-none absolute inset-x-0 top-[15vh] z-20 mx-auto flex max-w-[680px] flex-col items-center px-6 text-center transition-all duration-450 ease-[cubic-bezier(0.22,1,0.36,1)] sm:top-[16vh] ${
          isIntro ? 'intro-text-reveal' : ''
        }`}
        style={{
          opacity: isIntro ? 1 : 0,
          transform: isIntro ? 'translate3d(0, 0, 0) scale(1)' : 'translate3d(0, -14px, 0) scale(0.97)',
        }}
      >
        <div className="inline-flex items-center gap-3.5 sm:gap-4">
          <svg
            width="48"
            height="48"
            viewBox="0 0 32 32"
            fill="none"
            aria-hidden="true"
            className="h-10 w-10 shrink-0 sm:h-12 sm:w-12"
          >
            <rect width="32" height="32" rx="8" fill="#9EFF00" />
            <path d="M9.5 21.5 C9.5 13.5 14.6 9.2 22.5 9.5 C22.2 17.4 17.6 22.5 9.5 21.5 Z" fill="#191919" />
            <path d="M10.5 20.8 L19.0 12.6" stroke="#9EFF00" strokeWidth="1.8" strokeLinecap="round" />
          </svg>
          <span className="text-5xl leading-none font-extrabold tracking-[-0.045em] text-white sm:text-6xl lg:text-[66px]">
            RAKSA
          </span>
        </div>
        <p className="mt-3.5 text-base font-medium tracking-[-0.01em] text-[#E6E6E6] sm:text-lg">
          Your Smarter Way to Manage Fresh Produce.
        </p>
      </div>

      {/* =====================================================================
          ZERO-BLINK SINGLE-CURVE GLIDE + ATOMIC 0.00px HANDOFF
          - Renders immediately at center (50vw, 56vh) on SSR frame 0 (zero blank wait!)
          - Seamless switch to measured exact Hero destination before liftoff
          - Single unified transform (translate3d + scale) on ONE GPU curve (1120ms)
          - Fires exact onTransitionEnd when transform reaches (0, 0, scale 1)
          - All 7 ambient motions stay phase-locked (startTime = 0) with Hero Raka
          ===================================================================== */}
      <div
        onTransitionEnd={handleTransformEnd}
        className="pointer-events-none fixed z-30"
        style={
          metrics
            ? {
                left: `${metrics.destLeft}px`,
                top: `${metrics.destTop}px`,
                width: `${metrics.destSize}px`,
                height: `${metrics.destSize}px`,
                transformOrigin: '50% 51.685%',
                opacity: 1,
                transform: isIntro
                  ? `translate3d(${metrics.flyDx.toFixed(2)}px, ${metrics.flyDy.toFixed(2)}px, 0) scale(${metrics.startScale.toFixed(5)})`
                  : 'translate3d(0px, 0px, 0) scale(1)',
                transition: isFlying
                  ? 'transform 1120ms cubic-bezier(0.22, 1, 0.36, 1)'
                  : 'none',
                willChange: 'transform',
              }
            : {
                left: '50%',
                top: '56%',
                width: '196px',
                height: '196px',
                transform: 'translate3d(-50%, -51.685%, 0)',
                opacity: 1,
                willChange: 'transform',
              }
        }
      >
        <RakaMascot
          pose={readyToPoint || isFlying || isSettling ? 'point-left' : 'welcome'}
          size={metrics ? metrics.destSize : 196}
          onDark={false}
          excited={false}
          pauseIdle={readyToPoint || isFlying || isSettling}
          trackCursor={false}
          ariaLabel="Maskot Raka meluncur masuk ke hero RAKSA"
        />
      </div>

      {/* Bottom Sleek Lime Progress Indicator */}
      <div
        className="pointer-events-none absolute inset-x-0 bottom-7 z-20 mx-auto w-full max-w-[440px] px-6 transition-all duration-400 ease-out sm:bottom-9"
        style={{
          opacity: isIntro ? 1 : 0,
          transform: isIntro ? 'translate3d(0, 0, 0)' : 'translate3d(0, 10px, 0)',
        }}
      >
        <div className="mb-2.5 flex items-center justify-between gap-3 font-mono-data text-[11px]">
          <span className="inline-flex items-center gap-2 text-[#9EFF00]">
            <span className="h-1.5 w-1.5 rounded-full bg-[#9EFF00]" aria-hidden="true" />
            <span>
              {activeCaption.code} · {activeCaption.text}
            </span>
          </span>
          <span className="text-[#98989A]">RAKSA 2026</span>
        </div>

        <div className="relative h-1.5 w-full overflow-hidden rounded-full bg-[#262626]">
          <div
            className="relative h-full w-full rounded-full bg-[linear-gradient(90deg,#C5FF66_0%,#9EFF00_100%)]"
            style={{
              transformOrigin: 'left center',
              animation: 'intro-progress-fill 1620ms cubic-bezier(0.25, 0.46, 0.45, 0.94) forwards',
            }}
          >
            <div className="intro-progress-shimmer absolute inset-y-0 left-0 w-1/3 bg-[linear-gradient(90deg,transparent_0%,rgba(255,255,255,0.65)_50%,transparent_100%)]" />
          </div>
        </div>
      </div>
    </div>
  );
}
