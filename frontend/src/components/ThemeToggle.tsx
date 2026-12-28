'use client';

import React, { useEffect, useState } from 'react';
import { Moon, Sun } from 'lucide-react';

export type ThemeMode = 'dark' | 'light';

const THEME_STORAGE_KEY = 'raksa_theme';
const THEME_EVENT = 'raksa-theme-change';

function applyThemeInstant(mode: ThemeMode) {
  const root = document.documentElement;
  // Disable all CSS transitions for this exact paint frame so switching is 100% instant (0ms delay)
  root.classList.add('theme-switching');
  if (mode === 'light') {
    root.classList.add('light');
    root.classList.remove('dark');
    root.style.colorScheme = 'light';
  } else {
    root.classList.add('dark');
    root.classList.remove('light');
    root.style.colorScheme = 'dark';
  }
  try {
    window.localStorage.setItem(THEME_STORAGE_KEY, mode);
  } catch {
    // Ignore private browsing storage error
  }
  // Force synchronous style flush before removing transition lock on next frame
  void root.offsetHeight;
  window.requestAnimationFrame(() => {
    root.classList.remove('theme-switching');
  });
}

export function ThemeToggle({ compact = false }: { compact?: boolean }) {
  const [mode, setMode] = useState<ThemeMode>('dark');

  useEffect(() => {
    const isLight = document.documentElement.classList.contains('light');
    setMode(isLight ? 'light' : 'dark');

    const onSync = (e: Event) => {
      const next = (e as CustomEvent<ThemeMode>).detail;
      if (next === 'light' || next === 'dark') {
        setMode(next);
      }
    };
    window.addEventListener(THEME_EVENT, onSync);
    return () => window.removeEventListener(THEME_EVENT, onSync);
  }, []);

  function toggleTheme() {
    const next: ThemeMode = mode === 'dark' ? 'light' : 'dark';
    applyThemeInstant(next);
    setMode(next);
    window.dispatchEvent(new CustomEvent(THEME_EVENT, { detail: next }));
  }

  return (
    <button
      type="button"
      onClick={toggleTheme}
      aria-label={mode === 'dark' ? 'Ubah ke mode terang' : 'Ubah ke mode gelap'}
      title={mode === 'dark' ? 'Mode Terang' : 'Mode Gelap'}
      className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[#262626] bg-[#1F1F1F] px-2.5 text-xs font-medium text-[#E6E6E6] hover:border-[#3A3A3A] hover:text-white"
    >
      {mode === 'dark' ? (
        <Sun className="h-3.5 w-3.5 text-[#9EFF00]" aria-hidden="true" />
      ) : (
        <Moon className="h-3.5 w-3.5 text-[#9EFF00]" aria-hidden="true" />
      )}
      {!compact && (
        <span className="hidden sm:inline">{mode === 'dark' ? 'Terang' : 'Gelap'}</span>
      )}
    </button>
  );
}
