'use client';

import React from 'react';

export function RaksaLogo({ dark = true }: { dark?: boolean }) {
  return (
    <span className="inline-flex items-center gap-2.5 select-none">
      <svg
        width="32"
        height="32"
        viewBox="0 0 32 32"
        fill="none"
        aria-hidden="true"
        className="shrink-0"
      >
        <rect width="32" height="32" rx="8" fill="#9EFF00" />
        <path
          d="M9.5 21.5 C9.5 13.5 14.6 9.2 22.5 9.5 C22.2 17.4 17.6 22.5 9.5 21.5 Z"
          fill="#191919"
        />
        <path
          d="M10.5 20.8 L19.0 12.6"
          stroke="#9EFF00"
          strokeWidth="1.8"
          strokeLinecap="round"
        />
        <circle cx="24" cy="8" r="2.2" fill="#191919" />
      </svg>
      <span className="flex flex-col leading-none">
        <span
          className={`text-[20px] font-bold tracking-[-0.03em] ${
            dark ? 'text-white' : 'text-[#191919]'
          }`}
        >
          RAKSA
        </span>
      </span>
    </span>
  );
}

export function RakaAvatar({ size = 34 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 100 100"
      fill="none"
      aria-hidden="true"
      className="shrink-0"
    >
      <circle cx="50" cy="50" r="48" fill="#1F1F1F" stroke="#9EFF00" strokeWidth="3" />
      <path d="M46 10 C38 -4 52 -10 62 4 C56 10 52 12 46 10 Z" fill="#9EFF00" />
      <path d="M14 58 C16 82 32 94 50 94 C68 94 84 82 86 58 C70 66 30 66 14 58 Z" fill="#E6E6E6" />
      <circle cx="34" cy="46" r="14" fill="#FFFFFF" />
      <circle cx="66" cy="46" r="14" fill="#FFFFFF" />
      <circle
        cx="66"
        cy="46"
        r="16.5"
        stroke="#9EFF00"
        strokeWidth="2.2"
        strokeDasharray="6 4"
      />
      <circle cx="35" cy="46" r="8" fill="#191919" />
      <circle cx="65" cy="46" r="8" fill="#191919" />
      <circle cx="32" cy="43" r="2.6" fill="#FFFFFF" />
      <circle cx="62" cy="43" r="2.6" fill="#FFFFFF" />
      <path d="M43 56 L50 66 L57 56 C53 54 47 54 43 56 Z" fill="#191919" />
    </svg>
  );
}

export function ProduceThumb({
  kind,
  size = 56,
}: {
  kind: 'tomat' | 'bayam' | 'wortel' | 'paprika' | 'selada' | 'paket';
  size?: number;
}) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      fill="none"
      aria-hidden="true"
      className="preserve-dark shrink-0 rounded-lg border border-[#333333] bg-[#191919]"
    >
      <rect width="64" height="64" rx="10" fill="#191919" />
      {kind === 'tomat' && (
        <g>
          <circle cx="32" cy="36" r="17" fill="#E0433E" />
          <circle cx="26" cy="30" r="4" fill="#FF8C82" opacity="0.45" />
          <path d="M32 19 C27 12 22 15 24 21 C29 19 35 19 40 21 C42 15 37 12 32 19 Z" fill="#9EFF00" />
          <path d="M32 19 L32 13" stroke="#9EFF00" strokeWidth="2.4" strokeLinecap="round" />
        </g>
      )}
      {kind === 'bayam' && (
        <g>
          <path d="M25 48 C16 38 17 22 28 16 C32 24 31 38 25 48 Z" fill="#2E9E47" />
          <path d="M39 48 C48 38 47 22 36 16 C32 24 33 38 39 48 Z" fill="#9EFF00" opacity="0.88" />
          <path d="M25 48 L26 24 M39 48 L38 24" stroke="#141414" strokeWidth="1.5" strokeLinecap="round" />
        </g>
      )}
      {kind === 'wortel' && (
        <g>
          <path d="M23 47 L38 19 C41 18 45 21 44 24 L27 49 C25 51 22 49 23 47 Z" fill="#F2852E" />
          <path d="M32 30 L38 33 M28 38 L33 40" stroke="#A84C0A" strokeWidth="1.6" strokeLinecap="round" />
          <path d="M40 19 L46 12 M41 20 L50 18 M38 18 L40 10" stroke="#9EFF00" strokeWidth="2.2" strokeLinecap="round" />
        </g>
      )}
      {kind === 'paprika' && (
        <g>
          <rect x="18" y="21" width="16" height="27" rx="8" fill="#F5B942" />
          <rect x="30" y="21" width="16" height="27" rx="8" fill="#E0433E" />
          <path d="M32 21 C32 16 36 13 40 15" stroke="#9EFF00" strokeWidth="2.5" strokeLinecap="round" />
        </g>
      )}
      {kind === 'selada' && (
        <g>
          <circle cx="32" cy="34" r="16" fill="#4BA84E" />
          <path d="M21 31 C24 22 33 20 40 24 C44 28 44 37 38 43 C32 47 22 43 21 31 Z" fill="#9EFF00" opacity="0.72" />
          <path d="M32 48 L32 24" stroke="#191919" strokeWidth="1.6" strokeLinecap="round" />
        </g>
      )}
      {kind === 'paket' && (
        <g>
          <rect x="15" y="28" width="34" height="22" rx="6" fill="#262626" stroke="#9EFF00" strokeWidth="1.5" />
          <circle cx="26" cy="26" r="7" fill="#E0433E" />
          <path d="M32 26 C35 16 44 16 45 26 Z" fill="#9EFF00" />
          <path d="M21 38 H43" stroke="#9EFF00" strokeWidth="2.2" strokeLinecap="round" />
        </g>
      )}
    </svg>
  );
}

export function ProduceBanner({
  kind,
}: {
  kind: 'tomat' | 'bayam' | 'wortel' | 'paprika' | 'selada' | 'paket';
}) {
  return (
    <svg
      viewBox="0 0 360 112"
      preserveAspectRatio="xMidYMid slice"
      fill="none"
      aria-hidden="true"
      className="preserve-dark h-full w-full"
    >
      <defs>
        <linearGradient id={`bg-${kind}`} x1="0" y1="0" x2="360" y2="112" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#161A14" />
          <stop offset="55%" stopColor="#1D221A" />
          <stop offset="100%" stopColor="#141414" />
        </linearGradient>
        <radialGradient id={`glow-${kind}`} cx="50%" cy="46%" r="55%">
          <stop
            offset="0%"
            stopColor={
              kind === 'tomat'
                ? '#E0433E'
                : kind === 'wortel'
                ? '#F2852E'
                : kind === 'paprika'
                ? '#F5B942'
                : '#9EFF00'
            }
            stopOpacity="0.28"
          />
          <stop offset="100%" stopColor="#141414" stopOpacity="0" />
        </radialGradient>
      </defs>

      <rect width="360" height="112" fill={`url(#bg-${kind})`} />
      <rect width="360" height="112" fill={`url(#glow-${kind})`} />
      {/* Subtle architectural grid lines */}
      <path d="M0 56 H360 M120 0 V112 M240 0 V112" stroke="#FFFFFF" strokeOpacity="0.04" strokeWidth="1" />

      {kind === 'tomat' && (
        <g>
          <path d="M98 20 C145 10 210 10 262 24" stroke="#4D9E38" strokeWidth="4" strokeLinecap="round" />
          <circle cx="132" cy="66" r="30" fill="#B92522" />
          <circle cx="122" cy="54" r="7" fill="#FF928A" opacity="0.38" />
          <circle cx="226" cy="64" r="28" fill="#C92E2A" />
          <circle cx="217" cy="53" r="6" fill="#FF928A" opacity="0.36" />
          <circle cx="180" cy="62" r="35" fill="#E33E38" />
          <ellipse cx="166" cy="48" rx="10" ry="6" transform="rotate(-24 166 48)" fill="#FFA199" opacity="0.48" />
          <path d="M180 28 C170 16 158 21 163 32 C173 28 187 28 197 32 C202 21 190 16 180 28 Z" fill="#84CC16" />
          <path d="M132 36 C125 28 116 31 120 39 C127 36 137 36 144 39 C148 31 139 28 132 36 Z" fill="#65A30D" />
          <path d="M226 36 C219 28 210 31 214 39 C221 36 231 36 238 39 C242 31 233 28 226 36 Z" fill="#65A30D" />
        </g>
      )}

      {kind === 'bayam' && (
        <g>
          <path d="M142 98 C108 74 114 30 144 18 C162 40 160 72 142 98 Z" fill="#1F7A38" />
          <path d="M218 98 C252 74 246 30 216 18 C198 40 200 72 218 98 Z" fill="#2E9E47" />
          <path d="M180 100 C152 72 154 24 180 10 C206 24 208 72 180 100 Z" fill="#65C93B" />
          <path d="M180 100 L180 26 M142 96 L144 32 M218 96 L216 32" stroke="#142614" strokeWidth="2.2" strokeLinecap="round" />
          <path d="M180 68 L166 56 M180 52 L194 40 M180 82 L193 72" stroke="#C5FF66" strokeOpacity="0.45" strokeWidth="1.6" strokeLinecap="round" />
        </g>
      )}

      {kind === 'wortel' && (
        <g>
          <path d="M116 92 L196 34 C205 30 214 40 208 49 L126 98 C119 102 112 97 116 92 Z" fill="#D46016" />
          <path d="M142 96 L224 28 C234 23 246 36 238 46 L154 102 C146 106 138 100 142 96 Z" fill="#F2852E" />
          <path d="M184 62 L198 72 M168 76 L180 84 M204 46 L216 54" stroke="#9A3B08" strokeWidth="2.4" strokeLinecap="round" />
          <path d="M234 32 L254 14 M238 36 L264 26 M230 28 L242 8" stroke="#9EFF00" strokeWidth="3.2" strokeLinecap="round" />
          <path d="M204 38 L220 20 M200 35 L208 14" stroke="#65A30D" strokeWidth="2.6" strokeLinecap="round" />
        </g>
      )}

      {kind === 'paprika' && (
        <g>
          <rect x="122" y="26" width="32" height="64" rx="16" fill="#EAB308" />
          <rect x="144" y="24" width="34" height="68" rx="17" fill="#FACC15" />
          <path d="M150 24 C150 14 159 10 167 14" stroke="#84CC16" strokeWidth="4" strokeLinecap="round" />
          <rect x="184" y="26" width="34" height="66" rx="17" fill="#DC2626" />
          <rect x="206" y="28" width="32" height="62" rx="16" fill="#B91C1C" />
          <path d="M210 26 C210 15 220 11 228 15" stroke="#84CC16" strokeWidth="4" strokeLinecap="round" />
          <ellipse cx="155" cy="46" rx="4" ry="12" fill="#FEF08A" opacity="0.55" />
          <ellipse cx="195" cy="46" rx="4" ry="12" fill="#FCA5A5" opacity="0.42" />
        </g>
      )}

      {kind === 'selada' && (
        <g>
          <circle cx="152" cy="58" r="36" fill="#2F8542" />
          <circle cx="210" cy="60" r="32" fill="#3D9A4B" />
          <path d="M126 52 C132 30 154 24 172 34 C184 44 184 68 168 82 C152 90 128 80 126 52 Z" fill="#84CC16" opacity="0.72" />
          <path d="M190 54 C196 36 214 32 228 42 C236 52 234 72 222 82 C208 88 190 78 190 54 Z" fill="#A3E635" opacity="0.65" />
          <path d="M152 92 L152 38 M210 88 L210 42" stroke="#18301B" strokeWidth="2.2" strokeLinecap="round" />
        </g>
      )}

      {kind === 'paket' && (
        <g>
          <rect x="116" y="42" width="128" height="54" rx="12" fill="#22281E" stroke="#9EFF00" strokeOpacity="0.55" strokeWidth="2" />
          <circle cx="148" cy="40" r="18" fill="#E0433E" />
          <path d="M168 42 C176 16 202 16 210 42 Z" fill="#65C93B" />
          <path d="M204 42 L226 20" stroke="#F2852E" strokeWidth="8" strokeLinecap="round" />
          <path d="M138 68 H222" stroke="#9EFF00" strokeOpacity="0.65" strokeWidth="3" strokeLinecap="round" />
        </g>
      )}
    </svg>
  );
}
