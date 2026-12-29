'use client';

import React, { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { syncRakaAmbientAnimations } from './rakaSync';

const useIsomorphicLayoutEffect = typeof window !== 'undefined' ? useLayoutEffect : useEffect;

export type RakaPose = 'welcome' | 'point-left' | 'point-right' | 'alert' | 'celebrate';

interface RakaMascotProps {
  pose?: RakaPose;
  size?: number;
  className?: string;
  trackCursor?: boolean;
  excited?: boolean;
  onDark?: boolean;
  enterAnimation?: boolean;
  pauseIdle?: boolean;
  ariaLabel?: string;
}

export function RakaMascot({
  pose = 'point-left',
  size = 180,
  className = '',
  trackCursor = true,
  excited = false,
  onDark = false,
  enterAnimation = false,
  pauseIdle = false,
  ariaLabel = 'Maskot Raka, pemandu kesegaran hasil panen RAKSA',
}: RakaMascotProps) {
  const uid = useId().replace(/:/g, '');
  const svgRef = useRef<SVGSVGElement | null>(null);
  const [gaze, setGaze] = useState({ x: 0, y: 0 });

  const baseGazeX = pose === 'point-left' ? -3.2 : pose === 'point-right' ? 3.2 : 0;

  // Phase-lock all continuous ambient animations (reticle, right wing, float, shadow, crest, tail, blink)
  // Adopt the already-running SSR startTime on first mount so hydration has 0.00px / 0.00deg jump!
  useIsomorphicLayoutEffect(() => {
    const svg = svgRef.current;
    if (!svg) return;
    syncRakaAmbientAnimations(svg, true);
    const raf = window.requestAnimationFrame(() => syncRakaAmbientAnimations(svg, true));
    return () => window.cancelAnimationFrame(raf);
  }, [pose]);

  useEffect(() => {
    if (!trackCursor) return;
    if (typeof window === 'undefined') return;
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduced) return;

    let rafId = 0;
    const handleMove = (e: MouseEvent) => {
      if (rafId) return;
      rafId = window.requestAnimationFrame(() => {
        rafId = 0;
        const el = svgRef.current;
        if (!el) return;
        const rect = el.getBoundingClientRect();
        const cx = rect.left + rect.width / 2;
        const cy = rect.top + rect.height * 0.42;
        const dx = e.clientX - cx;
        const dy = e.clientY - cy;
        const dist = Math.hypot(dx, dy) || 1;
        const strength = Math.min(1, dist / 260);
        setGaze({
          x: (dx / dist) * 3.8 * strength,
          y: (dy / dist) * 2.6 * strength,
        });
      });
    };

    window.addEventListener('mousemove', handleMove, { passive: true });
    return () => {
      window.removeEventListener('mousemove', handleMove);
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, [trackCursor]);

  const eyeShiftX = Math.max(-4.5, Math.min(4.5, baseGazeX + gaze.x * 0.72));
  const eyeShiftY = Math.max(-3.0, Math.min(3.0, gaze.y * 0.72));
  const isPointLeft = pose === 'point-left';
  const isPointRight = pose === 'point-right';
  const isWelcome = pose === 'welcome';
  const isAlert = pose === 'alert';
  const isCelebrate = pose === 'celebrate';

  const reticleStroke = isAlert
    ? '#F2B818'
    : excited || onDark
    ? '#D4F542'
    : '#84B826';

  const tailOnRight = isPointLeft || isWelcome;

  return (
    <svg
      ref={svgRef}
      width={size}
      height={size}
      viewBox="-178 -184 356 356"
      fill="none"
      role="img"
      aria-label={ariaLabel}
      className={`overflow-visible select-none ${enterAnimation ? 'raka-enter' : ''} ${className}`}
    >
      <defs>
        <radialGradient id={`rakaBody-${uid}`} cx="38%" cy="28%" r="72%">
          <stop offset="0%" stopColor="#358554" />
          <stop offset="48%" stopColor="#1B5E3A" />
          <stop offset="92%" stopColor="#113F26" />
          <stop offset="100%" stopColor="#0D311D" />
        </radialGradient>
        <radialGradient id={`rakaBelly-${uid}`} cx="46%" cy="35%" r="68%">
          <stop offset="0%" stopColor="#FFFFFF" />
          <stop offset="68%" stopColor="#F6F7F2" />
          <stop offset="100%" stopColor="#E2E6DC" />
        </radialGradient>
        <linearGradient id={`rakaWing-${uid}`} x1="15%" y1="10%" x2="85%" y2="90%">
          <stop offset="0%" stopColor="#9BD13B" />
          <stop offset="45%" stopColor="#84B826" />
          <stop offset="100%" stopColor="#4A7E1B" />
        </linearGradient>
        <linearGradient id={`rakaWingExt-${uid}`} x1="100%" y1="20%" x2="0%" y2="80%">
          <stop offset="0%" stopColor="#4A7E1B" />
          <stop offset="48%" stopColor="#84B826" />
          <stop offset="100%" stopColor="#B8E84B" />
        </linearGradient>
        <linearGradient id={`rakaCrest-${uid}`} x1="20%" y1="0%" x2="80%" y2="100%">
          <stop offset="0%" stopColor="#B0E048" />
          <stop offset="60%" stopColor="#84B826" />
          <stop offset="100%" stopColor="#3B7222" />
        </linearGradient>
        <linearGradient id={`rakaBeak-${uid}`} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#34423D" />
          <stop offset="55%" stopColor="#16201D" />
          <stop offset="100%" stopColor="#0C1210" />
        </linearGradient>
        <radialGradient id={`rakaIris-${uid}`} cx="35%" cy="30%" r="70%">
          <stop offset="0%" stopColor="#364640" />
          <stop offset="45%" stopColor="#16201D" />
          <stop offset="100%" stopColor="#0A0F0E" />
        </radialGradient>
        <radialGradient id={`rakaGround-${uid}`} cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor={onDark ? '#020805' : '#16201D'} stopOpacity={onDark ? '0.45' : '0.2'} />
          <stop offset="65%" stopColor={onDark ? '#020805' : '#16201D'} stopOpacity={onDark ? '0.16' : '0.06'} />
          <stop offset="100%" stopColor="#16201D" stopOpacity="0" />
        </radialGradient>
        <filter id={`rakaElev-${uid}`} x="-16%" y="-14%" width="132%" height="136%">
          <feDropShadow
            dx="0"
            dy="14"
            stdDeviation="14"
            floodColor="#000000"
            floodOpacity="0.42"
          />
        </filter>
      </defs>

      {/* Ground Contact Shadow (always synced to global epoch) */}
      <ellipse
        cx="0"
        cy="148"
        rx="88"
        ry="16"
        fill={`url(#rakaGround-${uid})`}
        className="raka-shadow"
      />

      {/* Main Animated Idle Rig (always synced to global epoch — never snaps mid-cycle!) */}
      <g className="raka-idle">
        {/* Tail Feathers (Outer static mirror + inner animated wag prevents CSS override bug!) */}
        <g transform={tailOnRight ? 'scale(-1, 1)' : undefined}>
          <g className="raka-tail">
            <path d="M-54 78 L-106 108 C-98 118 -82 118 -68 110 L-42 96 Z" fill="#13452A" />
            <path d="M-58 70 L-112 92 C-108 102 -94 106 -78 100 L-46 86 Z" fill="#1B5E3A" />
          </g>
        </g>

        {/* Botanical Leaf-Feather Crown Crest */}
        <g className="raka-crest">
          <path d="M-6 -112 C-24 -146 6 -166 24 -138 C14 -124 4 -116 -6 -112 Z" fill={`url(#rakaCrest-${uid})`} />
          <path
            d="M-2 -114 C-10 -132 4 -144 16 -134"
            stroke="#F6F7F2"
            strokeOpacity="0.55"
            strokeWidth="2"
            strokeLinecap="round"
          />
          <path d="M12 -108 C28 -136 52 -130 42 -106 C30 -104 20 -105 12 -108 Z" fill="#84B826" />
        </g>

        {/* Minimal Clean Perch Feet */}
        <g stroke={onDark ? '#C5DDD0' : '#16201D'} strokeWidth="4.2" strokeLinecap="round">
          <line x1="-26" y1="122" x2="-26" y2="140" />
          <path d="M-38 142 L-26 140 L-16 143" />
          <line x1="26" y1="122" x2="26" y2="140" />
          <path d="M16 143 L26 140 L38 142" />
        </g>

        {/* Main Sculptural Oval-Round Bird Body */}
        <g filter={`url(#rakaElev-${uid})`}>
          <path
            d="M0 -116 C64 -116 102 -66 102 4 C102 78 60 128 0 128 C-60 128 -102 78 -102 4 C-102 -66 -64 -116 0 -116 Z"
            fill={`url(#rakaBody-${uid})`}
          />
          <ellipse
            cx="-38"
            cy="-64"
            rx="44"
            ry="26"
            transform="rotate(-24 -38 -64)"
            fill="#59AB72"
            fillOpacity="0.22"
          />
          <path
            d="M-74 16 C-68 82 -38 122 0 122 C38 122 68 82 74 16 C44 36 -44 36 -74 16 Z"
            fill={`url(#rakaBelly-${uid})`}
          />
        </g>

        {/* LEFT WING: Unified single botanical wing for welcome + point-left (zero DOM swap, zero snap!) */}
        {isPointLeft || isWelcome || isCelebrate ? (
          <g
            style={{
              transformBox: 'fill-box',
              transformOrigin: '88% 46%',
              transform: isWelcome
                ? 'rotate(30deg) translate3d(2px, -5px, 0)'
                : isCelebrate
                ? 'rotate(42deg) translate3d(4px, -8px, 0)'
                : excited
                ? 'rotate(5deg) translate3d(-4px, -2px, 0)'
                : 'rotate(0deg) translate3d(0, 0, 0)',
              transition: 'transform 640ms cubic-bezier(0.22, 1, 0.36, 1)',
            }}
          >
            <g
              className={
                isWelcome
                  ? 'raka-wave-wing-finite'
                  : pauseIdle
                  ? ''
                  : isCelebrate
                  ? 'raka-wave-wing-left'
                  : 'raka-point-wing'
              }
            >
              <path
                d="M-74 6 C-102 -12 -136 -24 -158 -22 C-164 -21 -165 -14 -159 -10 C-144 2 -128 18 -102 28 C-84 34 -68 24 -74 6 Z"
                fill={`url(#rakaWingExt-${uid})`}
              />
              <path
                d="M-86 10 C-112 2 -134 -6 -150 -14"
                stroke="#D9F684"
                strokeOpacity="0.68"
                strokeWidth="2.6"
                strokeLinecap="round"
              />
              <path
                d="M-88 22 C-108 18 -126 12 -138 6"
                stroke="#C5EC69"
                strokeOpacity="0.48"
                strokeWidth="2"
                strokeLinecap="round"
              />
            </g>
          </g>
        ) : (
          <g transform="translate(-88, 18) rotate(-8)">
            <g className={pauseIdle ? '' : 'raka-rest-wing'}>
              <path
                d="M12 -44 C-22 -26 -30 24 -10 62 C6 76 26 60 30 28 C34 -4 28 -34 12 -44 Z"
                fill={`url(#rakaWing-${uid})`}
              />
              <path
                d="M4 -26 C-12 -12 -16 20 -4 48"
                stroke="#C5EC69"
                strokeOpacity="0.52"
                strokeWidth="2.5"
                strokeLinecap="round"
              />
            </g>
          </g>
        )}

        {/* RIGHT WING (Adapts per contextual pose) */}
        {isPointRight ? (
          <g
            className="raka-hover-tilt"
            style={{
              transform: excited
                ? 'rotate(-7deg) translate3d(5px, -3px, 0)'
                : 'rotate(0deg) translate3d(0, 0, 0)',
            }}
          >
            <g className="raka-point-wing-right">
              <path
                d="M74 6 C102 -12 136 -24 158 -22 C164 -21 165 -14 159 -10 C144 2 128 18 102 28 C84 34 68 24 74 6 Z"
                fill={`url(#rakaWing-${uid})`}
              />
              <path
                d="M86 10 C112 2 134 -6 150 -14"
                stroke="#D9F684"
                strokeOpacity="0.68"
                strokeWidth="2.6"
                strokeLinecap="round"
              />
            </g>
          </g>
        ) : isAlert ? (
          <g className="raka-alert-wing">
            <path
              d="M78 4 C106 -14 126 -42 122 -64 C120 -72 111 -72 106 -64 C92 -44 78 -22 70 -2 C66 10 72 12 78 4 Z"
              fill={`url(#rakaWing-${uid})`}
            />
            <path
              d="M84 -6 C98 -22 108 -40 113 -56"
              stroke="#FFE466"
              strokeOpacity="0.7"
              strokeWidth="2.4"
              strokeLinecap="round"
            />
          </g>
        ) : isCelebrate ? (
          <g className="raka-wave-wing-right">
            <path
              d="M76 4 C104 -18 124 -50 120 -72 C118 -80 109 -81 104 -74 C88 -54 74 -28 66 -4 C62 8 68 12 76 4 Z"
              fill={`url(#rakaWing-${uid})`}
            />
            <path
              d="M82 -6 C96 -24 108 -46 112 -64"
              stroke="#D9F684"
              strokeOpacity="0.68"
              strokeWidth="2.4"
              strokeLinecap="round"
            />
          </g>
        ) : (
          <g transform="translate(88, 18) rotate(8)">
            <g className="raka-rest-wing">
              <path
                d="M-12 -44 C22 -26 30 24 10 62 C-6 76 -26 60 -30 28 C-34 -4 -28 -34 -12 -44 Z"
                fill={`url(#rakaWing-${uid})`}
              />
              <path
                d="M-4 -26 C12 -12 16 20 4 48"
                stroke="#C5EC69"
                strokeOpacity="0.52"
                strokeWidth="2.5"
                strokeLinecap="round"
              />
            </g>
          </g>
        )}

        {/* Signature Javan White-Eye ("Kacamata") Face + Optical Vision Reticle */}
        <g transform="translate(0, -26)">
          <g
            style={{
              transform: `translate3d(${isPointLeft ? -3 : isPointRight ? 3 : 0}px, 0px, 0)`,
              transition: 'transform 560ms cubic-bezier(0.22, 1, 0.36, 1)',
            }}
          >
            <ellipse cx="-52" cy="24" rx="11" ry="6" fill="#C9674B" fillOpacity="0.26" />
            <ellipse cx="52" cy="24" rx="11" ry="6" fill="#C9674B" fillOpacity="0.26" />

            {/* Left White-Eye Feather Ring */}
            <circle cx="-32" cy="-2" r="26" fill="#F6F7F2" stroke="#DCE3D8" strokeWidth="1" />

            {/* Right White-Eye Feather Ring + Continuously Synced Concentric Optical CV Reticle */}
            <circle cx="32" cy="-2" r="26" fill="#F6F7F2" />
            <g className="raka-lens-ring">
              <circle
                cx="32"
                cy="-2"
                r="29.5"
                stroke={reticleStroke}
                strokeWidth="2.4"
                strokeDasharray="18 8"
                fill="none"
                style={{ transition: 'stroke 240ms ease' }}
              />
              <g stroke={reticleStroke} strokeWidth="2" strokeLinecap="round">
                <line x1="32" y1="-35" x2="32" y2="-31" />
                <line x1="32" y1="27" x2="32" y2="31" />
                <line x1="61" y1="-2" x2="65" y2="-2" />
              </g>
            </g>

            {/* Expressive Cursor-Following Eyes with Synced Natural Blink */}
            <g
              style={{
                transform: `translate3d(${eyeShiftX.toFixed(2)}px, ${eyeShiftY.toFixed(2)}px, 0)`,
                transition: 'transform 560ms cubic-bezier(0.22, 1, 0.36, 1)',
              }}
            >
              <g className="raka-eye-blink">
                <circle cx="-30" cy="-2" r="15.5" fill={`url(#rakaIris-${uid})`} />
                <circle cx="-35" cy="-7" r="5" fill="#FFFFFF" />
                <circle cx="-25" cy="4" r="2" fill="#FFFFFF" fillOpacity="0.72" />
              </g>
              <g className="raka-eye-blink">
                <circle cx="30" cy="-2" r="15.5" fill={`url(#rakaIris-${uid})`} />
                <circle cx="25" cy="-7" r="5" fill="#FFFFFF" />
                <circle cx="35" cy="4" r="2" fill="#FFFFFF" fillOpacity="0.72" />
              </g>
            </g>

            {/* Subtle Alert Brow Accent when in Alert Pose */}
            {isAlert && (
              <g stroke="#113F26" strokeWidth="3.2" strokeLinecap="round">
                <line x1="-44" y1="-24" x2="-22" y2="-20" />
                <line x1="44" y1="-24" x2="22" y2="-20" />
              </g>
            )}

            {/* Clean Sculptural Beak */}
            <path d="M-12 12 C-4 8 4 8 12 12 L0 30 Z" fill={`url(#rakaBeak-${uid})`} />
            <path d="M-7 13 L0 21 L7 13" stroke="#53665E" strokeOpacity="0.45" strokeWidth="1.2" />
          </g>
        </g>
      </g>
    </svg>
  );
}
