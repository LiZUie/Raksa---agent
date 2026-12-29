'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  ChevronDown,
  Cloud,
  CloudRain,
  Loader2,
  MapPin,
  Search,
  Sun,
} from 'lucide-react';
import {
  DEFAULT_LOCATION_ID,
  INDONESIA_LOCATIONS,
  findIndonesiaLocation,
} from '@/lib/indonesia-locations';
import type { WeatherSnapshot } from '@/lib/types';

const DOMICILE_STORAGE_KEY = 'raksa_domicile_id';
const WEATHER_SYNC_EVENT = 'raksa-weather-change';

interface DomicileWeatherPickerProps {
  weather: WeatherSnapshot | null;
  onWeatherChange?: (next: WeatherSnapshot) => void;
  compact?: boolean;
  align?: 'left' | 'right';
}

export function DomicileWeatherPicker({
  weather,
  onWeatherChange,
  compact = false,
  align = 'right',
}: DomicileWeatherPickerProps) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [loadingId, setLoadingId] = useState<string | null>(null);
  const [localWeather, setLocalWeather] = useState<WeatherSnapshot | null>(weather);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const searchRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (weather) setLocalWeather(weather);
  }, [weather]);

  // Restore saved domicile on first client mount & fetch live Open-Meteo data if different
  useEffect(() => {
    let active = true;
    try {
      const savedId = window.localStorage.getItem(DOMICILE_STORAGE_KEY);
      if (savedId && savedId !== (weather?.location_id || DEFAULT_LOCATION_ID)) {
        fetch(`/api/weather?locationId=${encodeURIComponent(savedId)}`, { cache: 'no-store' })
          .then((r) => r.json())
          .then((data) => {
            if (!active || !data?.ok || !data.weather) return;
            setLocalWeather(data.weather);
            onWeatherChange?.(data.weather);
          })
          .catch(() => {});
      }
    } catch {
      // Ignore storage access errors
    }

    const onSync = (e: Event) => {
      const detail = (e as CustomEvent<WeatherSnapshot>).detail;
      if (detail) {
        setLocalWeather(detail);
        onWeatherChange?.(detail);
      }
    };
    window.addEventListener(WEATHER_SYNC_EVENT, onSync);
    return () => {
      active = false;
      window.removeEventListener(WEATHER_SYNC_EVENT, onSync);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Close on outside click or Escape
  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    window.addEventListener('mousedown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    const t = window.setTimeout(() => searchRef.current?.focus(), 20);
    return () => {
      window.removeEventListener('mousedown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
      window.clearTimeout(t);
    };
  }, [open]);

  const activeWeather = localWeather || weather;
  const activeLoc = findIndonesiaLocation(activeWeather?.location_id || DEFAULT_LOCATION_ID);

  const filteredLocations = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return INDONESIA_LOCATIONS;
    return INDONESIA_LOCATIONS.filter(
      (loc) =>
        loc.city.toLowerCase().includes(q) ||
        loc.province.toLowerCase().includes(q) ||
        loc.region.toLowerCase().includes(q)
    );
  }, [query]);

  async function selectLocation(locId: string) {
    setLoadingId(locId);
    try {
      window.localStorage.setItem(DOMICILE_STORAGE_KEY, locId);
    } catch {
      // Ignore
    }
    try {
      const res = await fetch(`/api/weather?locationId=${encodeURIComponent(locId)}`, {
        cache: 'no-store',
      });
      const data = await res.json();
      if (data?.ok && data.weather) {
        setLocalWeather(data.weather);
        onWeatherChange?.(data.weather);
        window.dispatchEvent(new CustomEvent(WEATHER_SYNC_EVENT, { detail: data.weather }));
      }
    } catch {
      // Keep previous snapshot on network hiccup
    } finally {
      setLoadingId(null);
      setOpen(false);
      setQuery('');
    }
  }

  const WeatherIcon = activeWeather?.rain_risk
    ? CloudRain
    : activeWeather?.condition?.toLowerCase().includes('cerah') &&
      !activeWeather?.condition?.toLowerCase().includes('berawan')
    ? Sun
    : Cloud;

  return (
    <div ref={containerRef} className="relative shrink-0">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-haspopup="listbox"
        aria-expanded={open}
        title={`${activeWeather?.city || `${activeLoc.city}, ${activeLoc.province}`}${
          activeWeather ? ` · ${activeWeather.temperature_c}°C` : ''
        } — Klik untuk ubah domisili`}
        className={`btn-tactile inline-flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border border-[#262626] bg-[#1F1F1F] px-2.5 text-left font-mono-data text-[11px] text-[#E6E6E6] hover:border-[#3A3A3A] hover:text-white ${
          open ? 'border-[#9EFF00]/70' : ''
        }`}
      >
        {loadingId ? (
          <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin text-[#9EFF00]" aria-hidden="true" />
        ) : (
          <WeatherIcon className="h-3.5 w-3.5 shrink-0 text-[#9EFF00]" aria-hidden="true" />
        )}
        <span
          className={`truncate ${
            compact ? 'max-w-[96px]' : 'max-w-[112px] xl:max-w-[155px]'
          }`}
        >
          {compact ? activeLoc.city : activeWeather?.city || `${activeLoc.city}, ${activeLoc.province}`}
        </span>
        <span className="shrink-0 text-[#4C4C4D]">·</span>
        <span className="shrink-0 font-semibold text-white">
          {activeWeather ? `${activeWeather.temperature_c}°C` : '—'}
        </span>
        <ChevronDown
          className={`h-3.5 w-3.5 shrink-0 text-[#98989A] transition-transform duration-150 ${
            open ? 'rotate-180 text-[#9EFF00]' : ''
          }`}
          aria-hidden="true"
        />
      </button>

      {open && (
        <div
          role="dialog"
          aria-label="Pilih domisili kota dan provinsi"
          className={`absolute top-full z-50 mt-2 w-[310px] overflow-hidden rounded-xl border border-[#333333] bg-[#1F1F1F] shadow-[0_20px_48px_-14px_rgba(0,0,0,0.75)] sm:w-[340px] ${
            align === 'right' ? 'right-0' : 'left-0'
          }`}
        >
          {/* Active Live Weather Readout Header */}
          <div className="border-b border-[#262626] bg-[#191919] px-3.5 py-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex min-w-0 items-center gap-1.5">
                <MapPin className="h-3.5 w-3.5 shrink-0 text-[#9EFF00]" aria-hidden="true" />
                <span className="truncate text-xs font-semibold text-white">
                  {activeLoc.city}, {activeLoc.province}
                </span>
              </div>
              <span className="shrink-0 rounded bg-[#1D2912] px-1.5 py-0.5 font-mono-data text-[10px] font-semibold text-[#9EFF00]">
                LIVE
              </span>
            </div>
            {activeWeather && (
              <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 font-mono-data text-[11px] text-[#98989A]">
                <span className="font-semibold text-white">{activeWeather.temperature_c}°C</span>
                {typeof activeWeather.humidity_pct === 'number' && (
                  <span>RH {activeWeather.humidity_pct}%</span>
                )}
                <span>{activeWeather.condition}</span>
              </div>
            )}
          </div>

          {/* Search Input */}
          <div className="border-b border-[#262626] p-2.5">
            <div className="relative">
              <Search
                className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-[#98989A]"
                aria-hidden="true"
              />
              <input
                ref={searchRef}
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Cari kota atau provinsi..."
                className="h-8 w-full rounded-lg border border-[#333333] bg-[#191919] pr-3 pl-8 text-xs text-white placeholder:text-[#656567] focus:border-[#9EFF00] focus:outline-none"
              />
            </div>
          </div>

          {/* Location List */}
          <ul
            role="listbox"
            aria-label="Daftar kota dan provinsi Indonesia"
            className="max-h-[260px] divide-y divide-[#262626]/60 overflow-y-auto p-1.5"
          >
            {filteredLocations.length === 0 ? (
              <li className="px-3 py-6 text-center text-xs text-[#98989A]">
                Domisili &ldquo;{query}&rdquo; tidak ditemukan.
              </li>
            ) : (
              filteredLocations.map((loc) => {
                const isSelected = loc.id === activeLoc.id;
                const isBusy = loadingId === loc.id;
                return (
                  <li key={loc.id}>
                    <button
                      type="button"
                      role="option"
                      aria-selected={isSelected}
                      disabled={Boolean(loadingId)}
                      onClick={() => selectLocation(loc.id)}
                      className={`flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-left transition-colors ${
                        isSelected
                          ? 'bg-[#262626] text-white'
                          : 'text-[#E6E6E6] hover:bg-[#262626]/70 hover:text-white'
                      }`}
                    >
                      <div className="min-w-0">
                        <p className="truncate text-xs font-semibold">{loc.city}</p>
                        <p className="truncate text-[10.5px] text-[#98989A]">{loc.province}</p>
                      </div>
                      <div className="flex shrink-0 items-center gap-1.5">
                        <span className="rounded border border-[#2E2E2E] bg-[#191919] px-1.5 py-0.5 font-mono-data text-[9.5px] text-[#98989A]">
                          {loc.region}
                        </span>
                        {isBusy ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin text-[#9EFF00]" />
                        ) : isSelected ? (
                          <Check className="h-3.5 w-3.5 text-[#9EFF00]" />
                        ) : null}
                      </div>
                    </button>
                  </li>
                );
              })
            )}
          </ul>
        </div>
      )}
    </div>
  );
}
