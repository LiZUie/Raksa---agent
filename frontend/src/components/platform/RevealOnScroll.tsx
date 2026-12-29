'use client';

import React, { useEffect, useRef, useState } from 'react';

interface RevealOnScrollProps {
  children: React.ReactNode;
  className?: string;
  delayMs?: number;
  variant?: 'up' | 'left' | 'right' | 'scale';
  threshold?: number;
}

export function RevealOnScroll({
  children,
  className = '',
  delayMs = 0,
  variant = 'up',
  threshold = 0.14,
}: RevealOnScrollProps) {
  const ref = useRef<HTMLDivElement | null>(null);
  const [shown, setShown] = useState(false);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      setShown(true);
      return;
    }

    const node = ref.current;
    if (!node || !('IntersectionObserver' in window)) {
      setShown(true);
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            setShown(true);
            observer.unobserve(entry.target);
          }
        }
      },
      {
        threshold,
        rootMargin: '0px 0px -48px 0px',
      }
    );

    observer.observe(node);
    return () => observer.disconnect();
  }, [threshold]);

  const hiddenTransform =
    variant === 'left'
      ? 'translate3d(-24px, 0, 0)'
      : variant === 'right'
      ? 'translate3d(24px, 0, 0)'
      : variant === 'scale'
      ? 'translate3d(0, 14px, 0) scale(0.975)'
      : 'translate3d(0, 22px, 0)';

  return (
    <div
      ref={ref}
      className={`reveal-on-scroll ${className}`}
      style={{
        opacity: shown ? 1 : 0,
        transform: shown ? 'translate3d(0, 0, 0) scale(1)' : hiddenTransform,
        transitionDelay: shown ? `${delayMs}ms` : '0ms',
      }}
    >
      {children}
    </div>
  );
}
