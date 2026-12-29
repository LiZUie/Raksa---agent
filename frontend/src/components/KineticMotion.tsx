'use client';

import React, { useEffect, useRef, useState } from 'react';

/**
 * Masked editorial text line reveal on mount (Hero choreography).
 */
export function KineticLine({
  children,
  delayMs = 0,
  className = '',
}: {
  children: React.ReactNode;
  delayMs?: number;
  className?: string;
}) {
  return (
    <span className="epic-line-mask">
      <span
        className={`epic-line-rise ${className}`}
        style={{ animationDelay: `${delayMs}ms` }}
      >
        {children}
      </span>
    </span>
  );
}

/**
 * Scroll-triggered masked text line reveal for section headings.
 */
export function ScrollRevealLine({
  children,
  delayMs = 0,
  className = '',
}: {
  children: React.ReactNode;
  delayMs?: number;
  className?: string;
}) {
  const ref = useRef<HTMLSpanElement | null>(null);
  const [shown, setShown] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      setShown(true);
      return;
    }
    const obs = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          setShown(true);
          obs.disconnect();
        }
      },
      { threshold: 0.2, rootMargin: '0px 0px -30px 0px' }
    );
    obs.observe(el);
    return () => obs.disconnect();
  }, []);

  return (
    <span ref={ref} className="epic-line-mask">
      <span
        className={`block ${className}`}
        style={{
          opacity: shown ? 1 : 0,
          transform: shown ? 'translate3d(0, 0%, 0)' : 'translate3d(0, 108%, 0)',
          transition: `transform 860ms cubic-bezier(0.16, 1, 0.3, 1) ${delayMs}ms, opacity 640ms ease ${delayMs}ms`,
          willChange: 'transform, opacity',
        }}
      >
        {children}
      </span>
    </span>
  );
}

/**
 * Smooth section-level entrance container (rise, scale, curtain, left, or right).
 */
export function SmoothSectionReveal({
  children,
  className = '',
  delayMs = 0,
  variant = 'rise',
}: {
  children: React.ReactNode;
  className?: string;
  delayMs?: number;
  variant?: 'rise' | 'scale' | 'curtain' | 'left' | 'right';
}) {
  const ref = useRef<HTMLDivElement | null>(null);
  const [shown, setShown] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      setShown(true);
      return;
    }
    const obs = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          setShown(true);
          obs.disconnect();
        }
      },
      { threshold: 0.12, rootMargin: '0px 0px -40px 0px' }
    );
    obs.observe(el);
    return () => obs.disconnect();
  }, []);

  const initialTransform =
    variant === 'scale'
      ? 'translate3d(0, 26px, 0) scale(0.97)'
      : variant === 'left'
      ? 'translate3d(-28px, 0, 0)'
      : variant === 'right'
      ? 'translate3d(28px, 0, 0)'
      : 'translate3d(0, 28px, 0)';

  return (
    <div
      ref={ref}
      className={className}
      style={{
        opacity: shown ? 1 : 0,
        transform: shown ? 'translate3d(0, 0, 0) scale(1)' : initialTransform,
        clipPath:
          variant === 'curtain'
            ? shown
              ? 'inset(0% 0% 0% 0% round 16px)'
              : 'inset(8% 0% 0% 0% round 16px)'
            : undefined,
        transition: `opacity 760ms cubic-bezier(0.16, 1, 0.3, 1) ${delayMs}ms, transform 900ms cubic-bezier(0.16, 1, 0.3, 1) ${delayMs}ms, clip-path 940ms cubic-bezier(0.16, 1, 0.3, 1) ${delayMs}ms`,
        willChange: 'transform, opacity',
      }}
    >
      {children}
    </div>
  );
}

/**
 * Silky 60fps top reading-progress hairline bar pinned under sticky navbar.
 */
export function PageScrollProgressBar() {
  const barRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

    let current = 0;
    let target = 0;
    let rafId = 0;

    const updateTarget = () => {
      const doc = document.documentElement;
      const maxScroll = Math.max(1, doc.scrollHeight - window.innerHeight);
      target = Math.max(0, Math.min(1, window.scrollY / maxScroll));
    };

    const tick = () => {
      current += (target - current) * 0.14;
      if (barRef.current) {
        barRef.current.style.transform = `scaleX(${current.toFixed(4)})`;
      }
      rafId = window.requestAnimationFrame(tick);
    };

    updateTarget();
    window.addEventListener('scroll', updateTarget, { passive: true });
    window.addEventListener('resize', updateTarget, { passive: true });
    rafId = window.requestAnimationFrame(tick);

    return () => {
      window.removeEventListener('scroll', updateTarget);
      window.removeEventListener('resize', updateTarget);
      window.cancelAnimationFrame(rafId);
    };
  }, []);

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute right-0 bottom-0 left-0 h-[2px] bg-transparent"
    >
      <div
        ref={barRef}
        className="h-full w-full origin-left bg-[#9EFF00]"
        style={{ transform: 'scaleX(0)' }}
      />
    </div>
  );
}

/**
 * Smooth lerped scroll + subtle pointer parallax hook for hero & banner photography.
 */
export function useSmoothParallax(
  ref: React.RefObject<HTMLElement | null>,
  { scrollSpeed = 42, pointerStrength = 8 }: { scrollSpeed?: number; pointerStrength?: number } = {}
) {
  const layerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

    const target = { x: 0, y: 0 };
    const current = { x: 0, y: 0 };
    let rafId = 0;

    const computeScroll = () => {
      const el = ref.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const vh = window.innerHeight || 800;
      const normalized = (vh * 0.5 - (rect.top + rect.height * 0.5)) / Math.max(1, vh + rect.height);
      target.y = Math.max(-scrollSpeed, Math.min(scrollSpeed, normalized * scrollSpeed * 1.35));
    };

    const onPointerMove = (e: MouseEvent) => {
      const nx = (e.clientX / (window.innerWidth || 1440) - 0.5) * 2;
      target.x = Math.max(-pointerStrength, Math.min(pointerStrength, -nx * pointerStrength));
    };

    const tick = () => {
      current.x += (target.x - current.x) * 0.08;
      current.y += (target.y - current.y) * 0.1;
      if (layerRef.current) {
        layerRef.current.style.transform = `translate3d(${current.x.toFixed(2)}px, ${current.y.toFixed(2)}px, 0)`;
      }
      rafId = window.requestAnimationFrame(tick);
    };

    computeScroll();
    window.addEventListener('scroll', computeScroll, { passive: true });
    window.addEventListener('resize', computeScroll, { passive: true });
    window.addEventListener('mousemove', onPointerMove, { passive: true });
    rafId = window.requestAnimationFrame(tick);

    return () => {
      window.removeEventListener('scroll', computeScroll);
      window.removeEventListener('resize', computeScroll);
      window.removeEventListener('mousemove', onPointerMove);
      window.cancelAnimationFrame(rafId);
    };
  }, [ref, scrollSpeed, pointerStrength]);

  return layerRef;
}

/**
 * Smooth eased numeric count-up for live currency / KPI anchors.
 */
export function AnimatedCounter({
  value,
  formatter,
}: {
  value: number;
  formatter: (n: number) => string;
}) {
  const [display, setDisplay] = useState(value);
  const prevRef = useRef(value);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      setDisplay(value);
      prevRef.current = value;
      return;
    }

    const startVal = prevRef.current;
    const diff = value - startVal;
    if (diff === 0) return;

    const duration = 840;
    const startTime = performance.now();
    let rafId = 0;

    const tick = (now: number) => {
      const progress = Math.min(1, (now - startTime) / duration);
      const eased = 1 - Math.pow(1 - progress, 4);
      setDisplay(Math.round(startVal + diff * eased));
      if (progress < 1) {
        rafId = window.requestAnimationFrame(tick);
      } else {
        prevRef.current = value;
      }
    };

    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [value]);

  return <>{formatter(display)}</>;
}

/**
 * Smooth lerped scroll progress hook for the 3-step progress rail.
 */
export function useScrollProgress(ref: React.RefObject<HTMLElement | null>) {
  const [progress, setProgress] = useState(0);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    let target = 0;
    let current = 0;
    let rafId = 0;

    const compute = () => {
      const el = ref.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const vh = window.innerHeight || 800;
      const start = vh * 0.88;
      const end = vh * 0.18;
      const raw = (start - rect.top) / Math.max(1, start - end + rect.height * 0.35);
      target = Math.max(0, Math.min(1, raw));
    };

    const tick = () => {
      const diff = target - current;
      if (Math.abs(diff) > 0.001) {
        current += diff * 0.12;
        setProgress(current);
      }
      rafId = window.requestAnimationFrame(tick);
    };

    compute();
    window.addEventListener('scroll', compute, { passive: true });
    window.addEventListener('resize', compute, { passive: true });
    rafId = window.requestAnimationFrame(tick);

    return () => {
      window.removeEventListener('scroll', compute);
      window.removeEventListener('resize', compute);
      window.cancelAnimationFrame(rafId);
    };
  }, [ref]);

  return progress;
}
