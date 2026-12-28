'use client';

import React, { forwardRef, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { syncRakaAmbientAnimations } from './platform/rakaSync';

const useIsomorphicLayoutEffect = typeof window !== 'undefined' ? useLayoutEffect : useEffect;

type ProduceId = 'tomat' | 'paprika_kuning' | 'paprika_merah' | 'wortel' | 'daun' | 'timun';

interface ProducePreviewMeta {
  label: string;
  score: string;
  shelfLife: string;
  bay: string;
  temp: string;
}

const PRODUCE_META: Record<ProduceId, ProducePreviewMeta> = {
  tomat: {
    label: 'CV GRADE · TOMAT (DEMO)',
    score: 'Freshness 91/100',
    shelfLife: 'Est. 4.2 hari tersisa',
    bay: 'CHILLER B2 · SENSOR',
    temp: '4.0°C · 86% RH',
  },
  paprika_kuning: {
    label: 'CV GRADE · PAPRIKA KUNING',
    score: 'Freshness 94/100',
    shelfLife: 'Est. 5.5 hari tersisa',
    bay: 'CHILLER B2 · SENSOR',
    temp: '4.2°C · 87% RH',
  },
  paprika_merah: {
    label: 'CV GRADE · PAPRIKA MERAH',
    score: 'Freshness 89/100',
    shelfLife: 'Est. 4.8 hari tersisa',
    bay: 'CHILLER B2 · SENSOR',
    temp: '4.2°C · 87% RH',
  },
  wortel: {
    label: 'CV GRADE · WORTEL MANIS',
    score: 'Freshness 96/100',
    shelfLife: 'Est. 7.1 hari tersisa',
    bay: 'CHILLER B1 · SENSOR',
    temp: '4.0°C · 88% RH',
  },
  daun: {
    label: 'CV GRADE · BAYAM & SELADA',
    score: 'Freshness 86/100',
    shelfLife: 'Est. 2.6 hari tersisa',
    bay: 'CHILLER A1 · SENSOR',
    temp: '3.8°C · 91% RH',
  },
  timun: {
    label: 'CV GRADE · TIMUN SEGAR',
    score: 'Freshness 93/100',
    shelfLife: 'Est. 5.0 hari tersisa',
    bay: 'CHILLER A1 · SENSOR',
    temp: '4.5°C · 89% RH',
  },
};

interface HeroProduceArtworkProps {
  hideMascot?: boolean;
  svgRef?: React.RefObject<SVGSVGElement | null>;
}

export const HeroProduceArtwork = forwardRef<SVGSVGElement, HeroProduceArtworkProps>(
  function HeroProduceArtwork({ hideMascot = false, svgRef }, forwardedRef) {
    const containerRef = useRef<HTMLDivElement | null>(null);
    const rakaAnchorRef = useRef<SVGGElement | null>(null);
    const [hoveredItem, setHoveredItem] = useState<ProduceId | null>(null);
    const [isClusterHovered, setIsClusterHovered] = useState(false);
    const [parallax, setParallax] = useState({ x: 0, y: 0 });
    const [gaze, setGaze] = useState({ x: 0, y: 0 });

    const setCombinedSvgRef = (node: SVGSVGElement | null) => {
      if (typeof forwardedRef === 'function') {
        forwardedRef(node);
      } else if (forwardedRef) {
        forwardedRef.current = node;
      }
      if (svgRef) {
        svgRef.current = node;
      }
    };

  const activeMeta = PRODUCE_META[hoveredItem ?? 'tomat'];
  const isInteractiveActive = !hideMascot && (isClusterHovered || hoveredItem !== null);

  // Keep Hero Raka's ambient CSS animations phase-locked to document.timeline startTime = 0
  // so atomic handoff from WelcomeIntro has 0.00deg / 0.00px discontinuity on every limb & reticle.
  useIsomorphicLayoutEffect(() => {
    const anchor = rakaAnchorRef.current;
    if (!anchor) return;
    syncRakaAmbientAnimations(anchor);
    const raf = window.requestAnimationFrame(() => syncRakaAmbientAnimations(anchor));
    return () => window.cancelAnimationFrame(raf);
  }, [hideMascot]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    if (hideMascot) {
      // Keep Hero Raka eyes & parallax locked at exact resting (-3.2, 0) / (0, 0) during intro
      // so handoff never snaps toward a stale cursor position!
      setGaze({ x: 0, y: 0 });
      setParallax({ x: 0, y: 0 });
      return;
    }
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduced) return;

    // Brief 280ms grace period after landing before cursor tracking engages smoothly
    let trackingReady = false;
    const readyTimer = window.setTimeout(() => {
      trackingReady = true;
    }, 280);

    let rafId = 0;
    const handleMove = (e: MouseEvent) => {
      if (!trackingReady || rafId) return;
      rafId = window.requestAnimationFrame(() => {
        rafId = 0;
        const box = containerRef.current;
        if (!box) return;
        const rect = box.getBoundingClientRect();
        const nx = ((e.clientX - rect.left) / rect.width - 0.5) * 2;
        const ny = ((e.clientY - rect.top) / rect.height - 0.5) * 2;
        const clampedX = Math.max(-1, Math.min(1, nx));
        const clampedY = Math.max(-1, Math.min(1, ny));

        setParallax({ x: clampedX * 5.5, y: clampedY * 4.0 });

        const rakaCenterX = rect.left + rect.width * 0.8;
        const rakaCenterY = rect.top + rect.height * 0.55;
        const dx = e.clientX - rakaCenterX;
        const dy = e.clientY - rakaCenterY;
        const dist = Math.hypot(dx, dy) || 1;
        const pull = Math.min(1, dist / 240);
        setGaze({
          x: (dx / dist) * 3.2 * pull,
          y: (dy / dist) * 2.2 * pull,
        });
      });
    };

    window.addEventListener('mousemove', handleMove, { passive: true });
    return () => {
      window.clearTimeout(readyTimer);
      window.removeEventListener('mousemove', handleMove);
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, [hideMascot]);

  const eyeShiftX = hideMascot ? -3.2 : Math.max(-5, Math.min(3.5, -3.2 + gaze.x * 0.68));
  const eyeShiftY = hideMascot ? 0 : Math.max(-2.6, Math.min(2.6, gaze.y * 0.68));
  const activeParallaxX = hideMascot ? 0 : parallax.x;
  const activeParallaxY = hideMascot ? 0 : parallax.y;

  const itemHoverStyle = (id: ProduceId) => {
    const active = hoveredItem === id;
    return {
      transform: active ? 'translate3d(0, -6px, 0) scale(1.045)' : 'translate3d(0, 0, 0) scale(1)',
      filter: active ? 'drop-shadow(0 8px 14px rgba(132, 184, 38, 0.32))' : 'none',
      transformBox: 'fill-box' as const,
      transformOrigin: 'center',
      transition: 'transform 260ms cubic-bezier(0.22, 1, 0.36, 1), filter 260ms ease',
      cursor: 'pointer',
    };
  };

  return (
    <div ref={containerRef} className="relative mx-auto w-full max-w-[640px] select-none">
      <svg
        ref={setCombinedSvgRef}
        width="660"
        height="444"
        viewBox="0 10 660 444"
        fill="none"
        role="img"
        aria-label="Maskot Raka menunjuk ke arah hasil panen segar interaktif: tomat tangkai, paprika kuning dan merah, wortel, bayam, selada, dan irisan timun"
        className="h-auto w-full overflow-visible"
      >
        <defs>
          {/* Produce Gradients (Preserved) */}
          <radialGradient id="tomMain" cx="35%" cy="30%" r="70%">
            <stop offset="0%" stopColor="#FF7A59" />
            <stop offset="32%" stopColor="#E0281B" />
            <stop offset="82%" stopColor="#9B110D" />
            <stop offset="100%" stopColor="#5C0706" />
          </radialGradient>
          <radialGradient id="tomSub" cx="36%" cy="28%" r="70%">
            <stop offset="0%" stopColor="#FF8866" />
            <stop offset="35%" stopColor="#D92418" />
            <stop offset="85%" stopColor="#8F100C" />
            <stop offset="100%" stopColor="#570606" />
          </radialGradient>
          <linearGradient id="pepperYellow" x1="15%" y1="10%" x2="85%" y2="90%">
            <stop offset="0%" stopColor="#FFE466" />
            <stop offset="48%" stopColor="#F2B818" />
            <stop offset="100%" stopColor="#B87606" />
          </linearGradient>
          <linearGradient id="pepperRed" x1="20%" y1="10%" x2="85%" y2="92%">
            <stop offset="0%" stopColor="#FF6B4F" />
            <stop offset="45%" stopColor="#D62319" />
            <stop offset="100%" stopColor="#7C0B0A" />
          </linearGradient>
          <linearGradient id="carrotBody" x1="15%" y1="10%" x2="85%" y2="90%">
            <stop offset="0%" stopColor="#FF9A44" />
            <stop offset="52%" stopColor="#E86614" />
            <stop offset="100%" stopColor="#A63A05" />
          </linearGradient>
          <linearGradient id="leafLight" x1="10%" y1="0%" x2="90%" y2="100%">
            <stop offset="0%" stopColor="#9CE052" />
            <stop offset="55%" stopColor="#4F9C2E" />
            <stop offset="100%" stopColor="#1D5C27" />
          </linearGradient>
          <linearGradient id="leafDeep" x1="15%" y1="5%" x2="85%" y2="95%">
            <stop offset="0%" stopColor="#429E48" />
            <stop offset="58%" stopColor="#1A6A34" />
            <stop offset="100%" stopColor="#0C3B1E" />
          </linearGradient>
          <radialGradient id="cucSlice" cx="45%" cy="42%" r="55%">
            <stop offset="0%" stopColor="#F1FBE2" />
            <stop offset="68%" stopColor="#BCE694" />
            <stop offset="90%" stopColor="#468C3B" />
            <stop offset="100%" stopColor="#1B5627" />
          </radialGradient>

          {/* Official Raka Mascot Gradients (Exact Identity from raksa-mascot-raka.svg) */}
          <radialGradient id="heroRakaHeadBody" cx="38%" cy="28%" r="72%">
            <stop offset="0%" stopColor="#358554" />
            <stop offset="48%" stopColor="#1B5E3A" />
            <stop offset="92%" stopColor="#113F26" />
            <stop offset="100%" stopColor="#0D311D" />
          </radialGradient>
          <radialGradient id="heroRakaBelly" cx="46%" cy="35%" r="68%">
            <stop offset="0%" stopColor="#FFFFFF" />
            <stop offset="68%" stopColor="#F6F7F2" />
            <stop offset="100%" stopColor="#E2E6DC" />
          </radialGradient>
          <linearGradient id="heroRakaWing" x1="15%" y1="10%" x2="85%" y2="90%">
            <stop offset="0%" stopColor="#9BD13B" />
            <stop offset="45%" stopColor="#84B826" />
            <stop offset="100%" stopColor="#4A7E1B" />
          </linearGradient>
          <linearGradient id="heroRakaWingPoint" x1="100%" y1="20%" x2="0%" y2="80%">
            <stop offset="0%" stopColor="#4A7E1B" />
            <stop offset="48%" stopColor="#84B826" />
            <stop offset="100%" stopColor="#B8E84B" />
          </linearGradient>
          <linearGradient id="heroRakaCrest" x1="20%" y1="0%" x2="80%" y2="100%">
            <stop offset="0%" stopColor="#B0E048" />
            <stop offset="60%" stopColor="#84B826" />
            <stop offset="100%" stopColor="#3B7222" />
          </linearGradient>
          <linearGradient id="heroRakaBeak" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#34423D" />
            <stop offset="55%" stopColor="#16201D" />
            <stop offset="100%" stopColor="#0C1210" />
          </linearGradient>
          <radialGradient id="heroRakaEyeIris" cx="35%" cy="30%" r="70%">
            <stop offset="0%" stopColor="#364640" />
            <stop offset="45%" stopColor="#16201D" />
            <stop offset="100%" stopColor="#0A0F0E" />
          </radialGradient>
          <radialGradient id="heroRakaGround" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#16201D" stopOpacity="0.2" />
            <stop offset="65%" stopColor="#16201D" stopOpacity="0.06" />
            <stop offset="100%" stopColor="#16201D" stopOpacity="0" />
          </radialGradient>

          {/* Soft Studio Lighting & Ambient Depth calibrated for Figma #191919 */}
          <radialGradient id="heroBackdropGlow" cx="46%" cy="46%" r="54%">
            <stop offset="0%" stopColor="#262626" stopOpacity="0.95" />
            <stop offset="62%" stopColor="#1F1F1F" stopOpacity="0.55" />
            <stop offset="100%" stopColor="#191919" stopOpacity="0" />
          </radialGradient>
          <radialGradient id="heroHoverLight" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#9EFF00" stopOpacity="0.2" />
            <stop offset="58%" stopColor="#9EFF00" stopOpacity="0.06" />
            <stop offset="100%" stopColor="#9EFF00" stopOpacity="0" />
          </radialGradient>
          <linearGradient id="guideArcGrad" x1="100%" y1="50%" x2="0%" y2="50%">
            <stop offset="0%" stopColor="#9EFF00" stopOpacity="0.72" />
            <stop offset="55%" stopColor="#C5FF66" stopOpacity="0.88" />
            <stop offset="100%" stopColor="#9EFF00" stopOpacity="0" />
          </linearGradient>

          <filter id="produceShadow" x="-15%" y="-15%" width="130%" height="135%">
            <feDropShadow dx="0" dy="14" stdDeviation="12" floodColor="#000000" floodOpacity="0.45" />
          </filter>
          <filter id="rakaShadowFilter" x="-16%" y="-14%" width="132%" height="136%">
            <feDropShadow dx="0" dy="14" stdDeviation="14" floodColor="#000000" floodOpacity="0.42" />
          </filter>
          <filter id="tagShadow" x="-12%" y="-15%" width="124%" height="145%">
            <feDropShadow dx="0" dy="8" stdDeviation="10" floodColor="#000000" floodOpacity="0.48" />
          </filter>
        </defs>

        {/* Soft Studio Ambient Backdrop (subtle parallax depth) */}
        <g
          style={{
            transform: `translate3d(${(-parallax.x * 0.35).toFixed(2)}px, ${(-parallax.y * 0.35).toFixed(2)}px, 0)`,
            transition: 'transform 180ms ease-out',
          }}
        >
          <ellipse cx="235" cy="248" rx="205" ry="164" fill="url(#heroBackdropGlow)" />
          <ellipse
            cx="228"
            cy="262"
            rx="168"
            ry="136"
            fill="url(#heroHoverLight)"
            style={{
              opacity: isInteractiveActive ? 1 : 0.32,
              transition: 'opacity 340ms cubic-bezier(0.22, 1, 0.36, 1)',
            }}
          />
        </g>

        {/* Subtle Botanical Light Motes / Ambient Particles */}
        <g aria-hidden="true">
          <circle cx="98" cy="146" r="3.4" fill="#9CE052" className="hero-particle" style={{ animationDelay: '0s', animationDuration: '5.8s' }} />
          <circle cx="176" cy="96" r="2.6" fill="#D4F542" className="hero-particle" style={{ animationDelay: '-1.7s', animationDuration: '6.4s' }} />
          <circle cx="352" cy="138" r="3.1" fill="#D4F542" className="hero-particle" style={{ animationDelay: '-2.9s', animationDuration: '5.2s' }} />
          <circle cx="404" cy="212" r="2.8" fill="#84B826" className="hero-particle" style={{ animationDelay: '-0.8s', animationDuration: '4.9s' }} />
          <circle cx="382" cy="272" r="2.3" fill="#D4F542" className="hero-particle" style={{ animationDelay: '-3.6s', animationDuration: '6.1s' }} />
          <circle cx="116" cy="348" r="2.6" fill="#9CE052" className="hero-particle" style={{ animationDelay: '-2.2s', animationDuration: '6.7s' }} />
          <circle cx="468" cy="132" r="2.4" fill="#9CE052" className="hero-particle" style={{ animationDelay: '-4.1s', animationDuration: '5.5s' }} />
        </g>

        {/* Subtle Guiding Optical Arc from Raka's Pointing Wing Toward Produce */}
        <g
          aria-hidden="true"
          style={{
            opacity: isInteractiveActive ? 0.95 : 0.55,
            transition: 'opacity 320ms cubic-bezier(0.22, 1, 0.36, 1)',
          }}
        >
          <path
            d="M412 246 Q362 232 308 264"
            stroke="url(#guideArcGrad)"
            strokeWidth={isInteractiveActive ? '2.2' : '1.6'}
            strokeDasharray="4 5"
            strokeLinecap="round"
            fill="none"
          />
          <circle cx="412" cy="246" r={isInteractiveActive ? '3.4' : '2.5'} fill="#D4F542" />
        </g>

        {/* =====================================================================
            LEFT STAGE: INTERACTIVE FLOATING FRESH PRODUCE COMPOSITION
            Individual items respond smoothly to hover and keyboard focus
            ===================================================================== */}
        <g
          role="group"
          aria-label="Komposisi buah dan sayur segar interaktif"
          className="produce-interactive-stage"
          onMouseEnter={() => setIsClusterHovered(true)}
          onMouseLeave={() => {
            setIsClusterHovered(false);
            setHoveredItem(null);
          }}
          style={{
            transform: `translate3d(${(parallax.x * 0.55).toFixed(2)}px, ${(parallax.y * 0.55 + (isInteractiveActive ? -4 : 0)).toFixed(2)}px, 0) scale(${isInteractiveActive ? 1.012 : 1})`,
          }}
        >
          <g transform="translate(-36, 12) scale(0.91)">
            <g filter="url(#produceShadow)">
              {/* Back lettuce & spinach foliage */}
              <g
                className="produce-leaf-sway"
                tabIndex={0}
                role="button"
                aria-label="Inspeksi selada dan bayam segar"
                onMouseEnter={() => setHoveredItem('daun')}
                onFocus={() => setHoveredItem('daun')}
                onBlur={() => setHoveredItem(null)}
                style={itemHoverStyle('daun')}
              >
                <path
                  d="M172 225 C128 174 134 92 188 76 C228 64 252 108 242 162 C236 196 208 228 172 225 Z"
                  fill="url(#leafLight)"
                />
                <path d="M180 218 C178 164 185 120 198 86" stroke="#D6F4A8" strokeWidth="2.5" strokeLinecap="round" opacity="0.8" />
                <path
                  d="M224 210 C196 156 204 68 258 54 C306 42 324 98 308 156 C296 196 258 224 224 210 Z"
                  fill="url(#leafLight)"
                />
                <path d="M242 204 C250 150 258 102 266 64" stroke="#E3F8BD" strokeWidth="2.8" strokeLinecap="round" opacity="0.85" />
                <path d="M168 272 C108 262 84 214 102 190 C124 166 178 192 192 240 Z" fill="url(#leafDeep)" />
                <path d="M166 266 L112 202" stroke="#7FD17A" strokeWidth="1.6" strokeLinecap="round" opacity="0.65" />
                <path d="M362 288 C426 274 472 224 452 194 C428 166 368 196 350 254 Z" fill="url(#leafDeep)" />
                <path d="M368 278 L442 206" stroke="#7FD17A" strokeWidth="1.6" strokeLinecap="round" opacity="0.65" />
                <path d="M204 374 C162 396 138 358 158 322 C178 288 224 308 232 346 Z" fill="url(#leafDeep)" />
                <path d="M396 346 C440 326 462 362 440 392 C416 422 372 396 372 360 Z" fill="url(#leafDeep)" />
              </g>

              {/* Twin Carrots */}
              <g className="produce-float-slow">
                <g
                  tabIndex={0}
                  role="button"
                  aria-label="Inspeksi wortel manis"
                  onMouseEnter={() => setHoveredItem('wortel')}
                  onFocus={() => setHoveredItem('wortel')}
                  onBlur={() => setHoveredItem(null)}
                  style={itemHoverStyle('wortel')}
                >
                  <g transform="translate(362 54) rotate(22)">
                    <path d="M22 44 L14 6 M26 44 L28 2 M30 44 L44 10" stroke="#2D7E36" strokeWidth="2.8" strokeLinecap="round" />
                    <path d="M10 46 C8 38 40 38 38 46 L29 178 C28 184 20 184 19 178 Z" fill="url(#carrotBody)" />
                    <path d="M14 70 L28 70 M15 98 L26 98 M17 126 L27 126" stroke="#B84408" strokeWidth="1.5" strokeLinecap="round" opacity="0.55" />
                  </g>
                  <g transform="translate(402 82) rotate(32)">
                    <path d="M18 36 L10 4 M22 36 L26 0 M26 36 L40 12" stroke="#2D7E36" strokeWidth="2.5" strokeLinecap="round" />
                    <path d="M8 38 C7 31 35 31 33 38 L25 156 C24 162 17 162 16 156 Z" fill="url(#carrotBody)" />
                    <path d="M12 62 L24 62 M13 88 L23 88 M15 114 L23 114" stroke="#B84408" strokeWidth="1.4" strokeLinecap="round" opacity="0.55" />
                  </g>
                </g>
              </g>

              {/* Yellow Bell Pepper */}
              <g className="produce-float-mid">
                <g
                  tabIndex={0}
                  role="button"
                  aria-label="Inspeksi paprika kuning"
                  onMouseEnter={() => setHoveredItem('paprika_kuning')}
                  onFocus={() => setHoveredItem('paprika_kuning')}
                  onBlur={() => setHoveredItem(null)}
                  style={itemHoverStyle('paprika_kuning')}
                >
                  <g transform="translate(292 104)">
                    <path d="M40 24 C42 8 54 2 62 4" stroke="#2D7632" strokeWidth="5.5" strokeLinecap="round" />
                    <rect x="6" y="24" width="38" height="84" rx="19" fill="url(#pepperYellow)" />
                    <rect x="44" y="24" width="38" height="84" rx="19" fill="url(#pepperYellow)" />
                    <rect x="23" y="20" width="42" height="92" rx="21" fill="url(#pepperYellow)" />
                    <ellipse cx="33" cy="46" rx="7" ry="18" fill="#FFF7BA" opacity="0.55" />
                  </g>
                </g>
              </g>

              {/* Red Bell Pepper */}
              <g className="produce-float-alt">
                <g
                  tabIndex={0}
                  role="button"
                  aria-label="Inspeksi paprika merah"
                  onMouseEnter={() => setHoveredItem('paprika_merah')}
                  onFocus={() => setHoveredItem('paprika_merah')}
                  onBlur={() => setHoveredItem(null)}
                  style={itemHoverStyle('paprika_merah')}
                >
                  <g transform="translate(342 192) rotate(12)">
                    <path d="M36 20 C36 6 48 0 56 2" stroke="#2D7632" strokeWidth="5" strokeLinecap="round" />
                    <rect x="6" y="20" width="32" height="72" rx="16" fill="url(#pepperRed)" />
                    <rect x="38" y="20" width="32" height="72" rx="16" fill="url(#pepperRed)" />
                    <rect x="20" y="16" width="36" height="78" rx="18" fill="url(#pepperRed)" />
                    <ellipse cx="29" cy="40" rx="5.5" ry="15" fill="#FFAB96" opacity="0.5" />
                  </g>
                </g>
              </g>

              {/* Secondary Left Tomato */}
              <g className="produce-float-mid" style={{ animationDelay: '-0.8s', animationDuration: '5.9s' }}>
                <g
                  onMouseEnter={() => setHoveredItem('tomat')}
                  style={itemHoverStyle('tomat')}
                >
                  <g transform="translate(132 206)">
                    <circle cx="48" cy="54" r="44" fill="url(#tomSub)" />
                    <ellipse cx="32" cy="36" rx="14" ry="8" transform="rotate(-24 32 36)" fill="#FFA88E" opacity="0.55" />
                    <path d="M48 16 C38 4 22 10 28 24 C40 19 56 19 68 24 C74 10 58 4 48 16 Z" fill="#1C6E34" />
                    <circle cx="36" cy="64" r="2.2" fill="#FFFFFF" opacity="0.8" />
                    <circle cx="62" cy="48" r="1.8" fill="#FFFFFF" opacity="0.7" />
                  </g>
                </g>
              </g>

              {/* Primary Center-Front Heirloom Tomato (Hero Focus + Reticle) */}
              <g className="produce-float-hero">
                <g
                  tabIndex={0}
                  role="button"
                  aria-label="Inspeksi tomat merah tangkai"
                  onMouseEnter={() => setHoveredItem('tomat')}
                  onFocus={() => setHoveredItem('tomat')}
                  onBlur={() => setHoveredItem(null)}
                  style={itemHoverStyle('tomat')}
                >
                  <g transform="translate(216 226)">
                    <circle cx="66" cy="70" r="62" fill="url(#tomMain)" />
                    <ellipse cx="44" cy="44" rx="20" ry="11" transform="rotate(-24 44 44)" fill="#FFB098" opacity="0.58" />
                    <path d="M66 16 C52 2 30 10 40 28 C54 20 78 20 92 28 C102 10 80 2 66 16 Z" fill="#186830" />
                    <path d="M66 16 L66 4" stroke="#186830" strokeWidth="4.5" strokeLinecap="round" />
                    <circle cx="46" cy="84" r="2.8" fill="#FFFFFF" opacity="0.85" />
                    <circle cx="88" cy="62" r="2.4" fill="#FFFFFF" opacity="0.82" />
                    <circle cx="96" cy="88" r="2" fill="#FFFFFF" opacity="0.72" />
                  </g>

                  {/* Minimal Computer Vision Reticle locked onto primary tomato */}
                  <g
                    className="produce-reticle"
                    stroke="#D4F542"
                    strokeWidth={isInteractiveActive ? '2.8' : '2.2'}
                    strokeLinecap="round"
                  >
                    <path d="M222 246 L222 232 L236 232" />
                    <path d="M332 232 L346 232 L346 246" />
                    <path d="M222 346 L222 360 L236 360" />
                    <path d="M332 360 L346 360 L346 346" />
                    <path d="M282 292 L282 302 M277 297 L287 297" strokeWidth="1.5" opacity="0.92" />
                  </g>
                </g>
              </g>

              {/* Right Foreground Tomato */}
              <g className="produce-float-slow" style={{ animationDelay: '-2.5s', animationDuration: '6.5s' }}>
                <g onMouseEnter={() => setHoveredItem('tomat')} style={itemHoverStyle('tomat')}>
                  <g transform="translate(324 294)">
                    <circle cx="42" cy="46" r="38" fill="url(#tomSub)" />
                    <ellipse cx="29" cy="32" rx="12" ry="7" transform="rotate(-22 29 32)" fill="#FFA88E" opacity="0.55" />
                    <path d="M42 14 C33 4 20 9 25 21 C35 16 49 16 59 21 C64 9 51 4 42 14 Z" fill="#1C6E34" />
                  </g>
                </g>
              </g>

              {/* Horizon-crossing Cucumber Slices */}
              <g className="produce-float-alt" style={{ animationDelay: '-1.3s', animationDuration: '7.4s' }}>
                <g
                  tabIndex={0}
                  role="button"
                  aria-label="Inspeksi irisan timun segar"
                  onMouseEnter={() => setHoveredItem('timun')}
                  onFocus={() => setHoveredItem('timun')}
                  onBlur={() => setHoveredItem(null)}
                  style={itemHoverStyle('timun')}
                >
                  <g transform="translate(214 368)">
                    <circle cx="34" cy="34" r="32" fill="url(#cucSlice)" />
                    <ellipse cx="26" cy="24" rx="5" ry="2.6" transform="rotate(-40 26 24)" fill="#FFFFFF" opacity="0.6" />
                    <ellipse cx="43" cy="25" rx="5" ry="2.6" transform="rotate(35 43 25)" fill="#FFFFFF" opacity="0.6" />
                    <ellipse cx="34" cy="44" rx="5" ry="2.6" fill="#FFFFFF" opacity="0.6" />
                  </g>
                </g>
              </g>
              <g className="produce-float-mid" style={{ animationDelay: '-4.2s', animationDuration: '6.1s' }}>
                <g onMouseEnter={() => setHoveredItem('timun')} style={itemHoverStyle('timun')}>
                  <g transform="translate(314 396)">
                    <circle cx="24" cy="24" r="22" fill="url(#cucSlice)" />
                    <ellipse cx="19" cy="18" rx="3.5" ry="2" transform="rotate(-35 19 18)" fill="#FFFFFF" opacity="0.6" />
                    <ellipse cx="30" cy="19" rx="3.5" ry="2" transform="rotate(35 30 19)" fill="#FFFFFF" opacity="0.6" />
                    <ellipse cx="24" cy="31" rx="3.5" ry="2" fill="#FFFFFF" opacity="0.6" />
                  </g>
                </g>
              </g>
            </g>
          </g>
        </g>

        {/* Floating Callout 1: Dynamic CV Grade (updates on individual produce hover) */}
        <g className="hero-callout-a" filter="url(#tagShadow)">
          <g transform="translate(2 196)">
            <rect
              x="0"
              y="0"
              width="178"
              height="62"
              rx="10"
              fill="#1F1F1F"
              stroke={isInteractiveActive ? '#9EFF00' : '#333333'}
              strokeWidth={isInteractiveActive ? '1.6' : '1.2'}
              style={{ transition: 'stroke 240ms ease, stroke-width 240ms ease' }}
            />
            <circle cx="164" cy="15" r="3.5" fill="#9EFF00" />
            <text
              x="12"
              y="19"
              fill="#98989A"
              fontSize="8.2"
              fontWeight="600"
              fontFamily="var(--font-mono), monospace"
              letterSpacing="0.03em"
            >
              {activeMeta.label}
            </text>
            <text
              x="12"
              y="38"
              fill="#FFFFFF"
              fontSize="13.5"
              fontWeight="700"
              fontFamily="var(--font-sans), sans-serif"
            >
              {activeMeta.score}
            </text>
            <text
              x="12"
              y="52"
              fill="#C5FF66"
              fontSize="9.5"
              fontWeight="600"
              fontFamily="var(--font-mono), monospace"
            >
              {activeMeta.shelfLife}
            </text>
            <path d="M178 31 L194 31" stroke="#9EFF00" strokeWidth="1.2" strokeDasharray="3 3" opacity="0.65" />
          </g>
        </g>

        {/* Floating Callout 2: Bay Telemetry */}
        <g className="hero-callout-b" filter="url(#tagShadow)">
          <g transform="translate(274 16)">
            <rect x="0" y="0" width="168" height="52" rx="10" fill="#1F1F1F" stroke="#333333" strokeWidth="1.2" />
            <text
              x="14"
              y="21"
              fill="#98989A"
              fontSize="9.2"
              fontWeight="600"
              fontFamily="var(--font-mono), monospace"
              letterSpacing="0.05em"
            >
              {activeMeta.bay}
            </text>
            <text
              x="14"
              y="40"
              fill="#FFFFFF"
              fontSize="14"
              fontWeight="700"
              fontFamily="var(--font-sans), sans-serif"
            >
              {activeMeta.temp}
            </text>
            <path d="M34 52 L16 84" stroke="#9EFF00" strokeWidth="1.2" strokeDasharray="3 3" opacity="0.65" />
          </g>
        </g>

        {/* =====================================================================
            RIGHT STAGE: OFFICIAL RAKA MASCOT WITH CURSOR-TRACKING GAZE
            Geometry & resting coordinates match RakaMascot 1:1 for zero-jump handoff
            ===================================================================== */}
        <g
          id="hero-raka-anchor"
          ref={rakaAnchorRef}
          style={{
            opacity: hideMascot ? 0 : 1,
          }}
        >
          <g
            transform="translate(534, 272) scale(0.88)"
            style={{
              transform: `translate(534px, 272px) scale(0.88) translate3d(${(-activeParallaxX * 0.25).toFixed(2)}px, ${(-activeParallaxY * 0.2).toFixed(2)}px, 0)`,
              transition: hideMascot
                ? 'none'
                : 'transform 520ms cubic-bezier(0.22, 1, 0.36, 1)',
            }}
          >
            <ellipse
              cx="0"
              cy="148"
              rx="88"
              ry="16"
              fill="url(#heroRakaGround)"
              className="raka-shadow"
            />

            <g className="raka-idle">
              {/* Tail Feathers (Outer static mirror + inner wag prevents CSS transform override!) */}
              <g transform="scale(-1, 1)">
                <g className="raka-tail">
                  <path d="M-54 78 L-106 108 C-98 118 -82 118 -68 110 L-42 96 Z" fill="#13452A" />
                  <path d="M-58 70 L-112 92 C-108 102 -94 106 -78 100 L-46 86 Z" fill="#1B5E3A" />
                </g>
              </g>

              {/* Botanical Leaf-Feather Crown Crest */}
              <g className="raka-crest">
                <path d="M-6 -112 C-24 -146 6 -166 24 -138 C14 -124 4 -116 -6 -112 Z" fill="url(#heroRakaCrest)" />
                <path
                  d="M-2 -114 C-10 -132 4 -144 16 -134"
                  stroke="#F6F7F2"
                  strokeOpacity="0.55"
                  strokeWidth="2"
                  strokeLinecap="round"
                  fill="none"
                />
                <path d="M12 -108 C28 -136 52 -130 42 -106 C30 -104 20 -105 12 -108 Z" fill="#84B826" />
              </g>

              {/* Perch Feet */}
              <g stroke="#16201D" strokeWidth="4.2" strokeLinecap="round" fill="none">
                <line x1="-26" y1="122" x2="-26" y2="140" />
                <path d="M-38 142 L-26 140 L-16 143" />
                <line x1="26" y1="122" x2="26" y2="140" />
                <path d="M16 143 L26 140 L38 142" />
              </g>

              {/* Body */}
              <g filter="url(#rakaShadowFilter)">
                <path
                  d="M0 -116 C64 -116 102 -66 102 4 C102 78 60 128 0 128 C-60 128 -102 78 -102 4 C-102 -66 -64 -116 0 -116 Z"
                  fill="url(#heroRakaHeadBody)"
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
                  fill="url(#heroRakaBelly)"
                />
              </g>

              {/* Right Wing (continuously phase-locked to global epoch) */}
              <g transform="translate(88, 18) rotate(8)">
                <g className="raka-rest-wing">
                  <path
                    d="M-12 -44 C22 -26 30 24 10 62 C-6 76 -26 60 -30 28 C-34 -4 -28 -34 -12 -44 Z"
                    fill="url(#heroRakaWing)"
                  />
                  <path
                    d="M-4 -26 C12 -12 16 20 4 48"
                    stroke="#C5EC69"
                    strokeOpacity="0.52"
                    strokeWidth="2.5"
                    strokeLinecap="round"
                    fill="none"
                  />
                </g>
              </g>

              {/* Left Wing Pointing Toward Fruits (starts cleanly from 0deg after landing) */}
              <g
                className="raka-hover-tilt"
                style={{
                  transform:
                    isInteractiveActive
                      ? 'rotate(7deg) translate3d(-5px, -3px, 0)'
                      : 'rotate(0deg) translate3d(0, 0, 0)',
                }}
              >
                <g className={hideMascot ? '' : 'raka-point-wing'}>
                  <path
                    d="M-74 6 C-102 -12 -136 -24 -158 -22 C-164 -21 -165 -14 -159 -10 C-144 2 -128 18 -102 28 C-84 34 -68 24 -74 6 Z"
                    fill="url(#heroRakaWingPoint)"
                  />
                  <path
                    d="M-86 10 C-112 2 -134 -6 -150 -14"
                    stroke="#D9F684"
                    strokeOpacity="0.68"
                    strokeWidth="2.6"
                    strokeLinecap="round"
                    fill="none"
                  />
                  <path
                    d="M-88 22 C-108 18 -126 12 -138 6"
                    stroke="#C5EC69"
                    strokeOpacity="0.48"
                    strokeWidth="2"
                    strokeLinecap="round"
                    fill="none"
                  />
                </g>
              </g>

              {/* Face + Cursor-Tracking Eyes + Continuously Synced Concentric CV Reticle */}
              <g transform="translate(-3, -26)">
                <ellipse cx="-52" cy="24" rx="11" ry="6" fill="#C9674B" fillOpacity="0.26" />
                <ellipse cx="52" cy="24" rx="11" ry="6" fill="#C9674B" fillOpacity="0.26" />
                <circle cx="-32" cy="-2" r="26" fill="#F6F7F2" stroke="#DCE3D8" strokeWidth="1" />
                <circle cx="32" cy="-2" r="26" fill="#F6F7F2" />

                <g className="raka-lens-ring">
                  <circle
                    cx="32"
                    cy="-2"
                    r="29.5"
                    stroke={isInteractiveActive ? '#D4F542' : '#84B826'}
                    strokeWidth="2.4"
                    strokeDasharray="18 8"
                    fill="none"
                    style={{ transition: 'stroke 240ms ease' }}
                  />
                  <g
                    stroke={isInteractiveActive ? '#D4F542' : '#84B826'}
                    strokeWidth="2"
                    strokeLinecap="round"
                    fill="none"
                  >
                    <line x1="32" y1="-35" x2="32" y2="-31" />
                    <line x1="32" y1="27" x2="32" y2="31" />
                    <line x1="61" y1="-2" x2="65" y2="-2" />
                  </g>
                </g>

                <g
                  style={{
                    transform: `translate3d(${eyeShiftX.toFixed(2)}px, ${eyeShiftY.toFixed(2)}px, 0)`,
                    transition: hideMascot ? 'none' : 'transform 260ms cubic-bezier(0.22, 1, 0.36, 1)',
                  }}
                >
                  <g className="raka-eye-blink">
                    <circle cx="-30" cy="-2" r="15.5" fill="url(#heroRakaEyeIris)" />
                    <circle cx="-35" cy="-7" r="5" fill="#FFFFFF" />
                    <circle cx="-25" cy="4" r="2" fill="#FFFFFF" fillOpacity="0.72" />
                  </g>
                  <g className="raka-eye-blink">
                    <circle cx="30" cy="-2" r="15.5" fill="url(#heroRakaEyeIris)" />
                    <circle cx="25" cy="-7" r="5" fill="#FFFFFF" />
                    <circle cx="35" cy="4" r="2" fill="#FFFFFF" fillOpacity="0.72" />
                  </g>
                </g>

                <path d="M-12 12 C-4 8 4 8 12 12 L0 30 Z" fill="url(#heroRakaBeak)" />
                <path
                  d="M-7 13 L0 21 L7 13"
                  stroke="#53665E"
                  strokeOpacity="0.45"
                  strokeWidth="1.2"
                  fill="none"
                />
              </g>
            </g>
          </g>
        </g>
      </svg>
    </div>
  );
});
