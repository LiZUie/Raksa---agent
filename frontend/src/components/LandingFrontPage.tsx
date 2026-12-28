'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import {
  ArrowRight,
  ArrowUpRight,
  ChevronRight,
  Cpu,
  Eye,
  EyeOff,
  FileText,
  PlayCircle,
  ScanLine,
  ShieldCheck,
  Store,
  Thermometer,
} from 'lucide-react';
import { formatIdr } from '@/lib/quant-engine';
import { ProduceThumb, RaksaLogo } from './RaksaBrand';
import { DomicileWeatherPicker } from './DomicileWeatherPicker';
import { ThemeToggle } from './ThemeToggle';
import { FaqSection } from './FaqSection';
import {
  AnimatedCounter,
  KineticLine,
  ScrollRevealLine,
  SmoothSectionReveal,
  useScrollProgress,
  useSmoothParallax,
} from './KineticMotion';
import type { AuditLogEntry, IotReading, Product, WeatherSnapshot } from '@/lib/types';

type MarketTab = 'priority' | 'promo' | 'chiller' | 'storefront';

function priorityScore(p: Product): number {
  if (p.status === 'KRITIS') return 100;
  if (p.status === 'MULAI_LAYU') return 80;
  if (p.stock_kg <= p.min_stock_kg) return 60;
  if (p.remaining_days <= 2.5) return 45;
  return 10;
}

const DEFAULT_BULLETINS = [
  {
    id: 'b-1',
    title: 'Batas margin aman aktif 5% di atas HPP pada seluruh perhitungan diskon promo',
    meta: 'PROTEKSI MARGIN · AKTIF',
  },
  {
    id: 'b-2',
    title: 'Restok otomatis ditahan saat skor kesegaran komoditas mulai menurun',
    meta: 'STOK & KESEGARAN · AKTIF',
  },
  {
    id: 'b-3',
    title: 'Pemeringkatan pemasok lokal siap membantu pengadaan cepat saat permintaan naik',
    meta: 'PENGADAAN · TERHUBUNG',
  },
  {
    id: 'b-4',
    title: 'Pemindai kamera penerimaan siap menilai kondisi dan skor kesegaran harian',
    meta: 'INSPEKSI KAMERA · SIAP',
  },
];

interface LandingFrontPageProps {
  initialProducts?: Product[];
  initialTelemetry?: IotReading[];
  initialWeather?: WeatherSnapshot | null;
  initialAuditLogs?: AuditLogEntry[];
}

export function LandingFrontPage({
  initialProducts = [],
  initialTelemetry = [],
  initialWeather = null,
  initialAuditLogs = [],
}: LandingFrontPageProps) {
  const hasInitialData = initialProducts.length > 0;
  const [products, setProducts] = useState<Product[]>(initialProducts);
  const [telemetry, setTelemetry] = useState<IotReading[]>(initialTelemetry);
  const [weather, setWeather] = useState<WeatherSnapshot | null>(initialWeather);
  const [auditLogs, setAuditLogs] = useState<AuditLogEntry[]>(initialAuditLogs);
  const [loading, setLoading] = useState(!hasInitialData);

  const [marketTab, setMarketTab] = useState<MarketTab>('priority');
  const [hideBalance, setHideBalance] = useState(false);

  const heroSectionRef = useRef<HTMLElement | null>(null);
  const pipelineRef = useRef<HTMLElement | null>(null);
  const ctaBannerRef = useRef<HTMLDivElement | null>(null);

  const heroParallaxRef = useSmoothParallax(heroSectionRef, {
    scrollSpeed: 28,
    pointerStrength: 5,
  });
  const ctaParallaxRef = useSmoothParallax(ctaBannerRef, {
    scrollSpeed: 22,
    pointerStrength: 4,
  });
  const scrollProgress = useScrollProgress(pipelineRef);

  useEffect(() => {
    let active = true;
    async function fetchLiveSnapshot() {
      try {
        const [storeRes, auditRes] = await Promise.all([
          fetch('/api/storefront/products', { cache: 'no-store' }),
          fetch('/api/audit-logs', { cache: 'no-store' }),
        ]);
        const storeData = await storeRes.json();
        const auditData = await auditRes.json();
        if (!active) return;
        if (storeData.ok) {
          setProducts(storeData.products || []);
          setTelemetry(storeData.telemetry || []);
          setWeather(storeData.weather || null);
        }
        if (auditData.ok) {
          setAuditLogs(auditData.audit_logs || []);
        }
      } catch {
        // Keep initial snapshot if refresh temporarily fails
      } finally {
        if (active) setLoading(false);
      }
    }
    fetchLiveSnapshot();
    return () => {
      active = false;
    };
  }, []);

  const baseProducts = useMemo(
    () => products.filter((p) => p.category !== 'Paket Hemat'),
    [products]
  );

  const prioritizedProducts = useMemo(() => {
    return [...baseProducts].sort(
      (a, b) => priorityScore(b) - priorityScore(a) || a.remaining_days - b.remaining_days
    );
  }, [baseProducts]);

  const promoProducts = useMemo(
    () => products.filter((p) => p.promo_active || p.category === 'Paket Hemat'),
    [products]
  );

  const totalInventoryValue = useMemo(
    () => baseProducts.reduce((sum, p) => sum + Math.round(p.stock_kg * p.hpp_per_kg), 0),
    [baseProducts]
  );

  const totalAtRiskValue = useMemo(
    () =>
      baseProducts.reduce((sum, p) => {
        const riskFactor = p.status === 'KRITIS' ? 1 : p.status === 'MULAI_LAYU' ? 0.65 : 0.12;
        return sum + Math.round(p.stock_kg * p.hpp_per_kg * riskFactor);
      }, 0),
    [baseProducts]
  );

  const totalStockKg = useMemo(
    () => baseProducts.reduce((sum, p) => sum + p.stock_kg, 0),
    [baseProducts]
  );

  const avgFreshness = useMemo(() => {
    if (baseProducts.length === 0) return 88;
    return Math.round(
      baseProducts.reduce((sum, p) => sum + p.freshness_score, 0) / baseProducts.length
    );
  }, [baseProducts]);

  const criticalCount = baseProducts.filter((p) => p.status !== 'SEGAR').length;
  const activePromoCount = products.filter((p) => p.promo_active).length;

  const bulletins = useMemo(() => {
    if (auditLogs.length >= 2) {
      return auditLogs.slice(0, 4).map((l) => ({
        id: l.id,
        title: `${l.summary} — ${l.details}`,
        meta: new Date(l.timestamp).toLocaleTimeString('id-ID', {
          hour: '2-digit',
          minute: '2-digit',
        }),
      }));
    }
    return DEFAULT_BULLETINS;
  }, [auditLogs]);

  const activeStageIndex = scrollProgress < 0.34 ? 0 : scrollProgress < 0.7 ? 1 : 2;

  const featureModules = [
    {
      num: '01',
      title: 'Pemindai Kesegaran',
      desc: 'Nilai kondisi dan skor kesegaran komoditas langsung dari foto atau kamera ruang penerimaan.',
      metric: 'Skor 0–100',
      href: '/dashboard?view=vision',
      icon: ScanLine,
    },
    {
      num: '02',
      title: 'Monitor Ruang Dingin',
      desc: 'Pantau suhu dan kelembapan setiap chiller untuk menjaga daya simpan sayur dan buah.',
      metric: `${telemetry.length || 4} Sensor Aktif`,
      href: '/dashboard?view=iot',
      icon: Thermometer,
    },
    {
      num: '03',
      title: 'Asisten Operasional',
      desc: 'Rekomendasi otomatis saat stok perlu promo penyelamatan atau pengadaan ulang ke pemasok.',
      metric: 'Analisis Real-Time',
      href: '/dashboard?view=agent',
      icon: Cpu,
    },
    {
      num: '04',
      title: 'Kendali Persetujuan',
      desc: 'Tinjau proyeksi margin, atur besaran diskon atau paket hemat, lalu setujui sebelum tayang.',
      metric: 'Margin Terjaga',
      href: '/dashboard?scenario=rem',
      icon: ShieldCheck,
    },
    {
      num: '05',
      title: 'Etalase Toko Live',
      desc: 'Perubahan harga, label promo, dan paket masak langsung tampil di etalase pelanggan.',
      metric: `${products.length || 5} SKU Aktif`,
      href: '/dashboard?view=storefront',
      icon: Store,
    },
    {
      num: '06',
      title: 'Dokumen PO & Riwayat',
      desc: 'Terbitkan surat pesanan PDF ke pemasok, kelola impor stok harian, dan ekspor laporan.',
      metric: 'PO PDF & Ekspor',
      href: '/dashboard?view=audit',
      icon: FileText,
    },
  ];

  return (
    <div className="min-h-screen bg-[#191919] text-white">
      {/* =====================================================================
          TOP NAVIGATION BAR + SMOOTH READING PROGRESS LINE
          ===================================================================== */}
      <header className="sticky top-0 z-40 border-b border-[#262626] bg-[#141414]/92 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-[1360px] items-center justify-between gap-3 px-4 sm:px-5 lg:px-6">
          <div className="flex min-w-0 items-center gap-3.5 xl:gap-5">
            <Link href="/" aria-label="RAKSA Platform" className="shrink-0">
              <RaksaLogo dark />
            </Link>

            <nav
              aria-label="Navigasi utama"
              className="hidden flex-nowrap items-center gap-0.5 lg:flex"
            >
              <Link
                href="/"
                className="shrink-0 whitespace-nowrap rounded-lg px-2 py-1.5 text-[13px] font-medium text-[#98989A] transition-colors hover:bg-[#262626] hover:text-white xl:px-2.5"
              >
                Platform
              </Link>
              <Link
                href="/dashboard"
                className="shrink-0 whitespace-nowrap rounded-lg px-2 py-1.5 text-[13px] font-medium text-[#E6E6E6] transition-colors hover:bg-[#262626] hover:text-white xl:px-2.5"
              >
                Dashboard
              </Link>
              <Link
                href="/dashboard?view=vision"
                className="shrink-0 whitespace-nowrap rounded-lg px-2 py-1.5 text-[13px] font-medium text-[#98989A] transition-colors hover:bg-[#262626] hover:text-white xl:px-2.5"
              >
                Pemindai
              </Link>
              <Link
                href="/dashboard?view=iot"
                className="shrink-0 whitespace-nowrap rounded-lg px-2 py-1.5 text-[13px] font-medium text-[#98989A] transition-colors hover:bg-[#262626] hover:text-white xl:px-2.5"
              >
                Ruang Dingin
              </Link>
              <Link
                href="/dashboard?view=agent"
                className="shrink-0 whitespace-nowrap rounded-lg px-2 py-1.5 text-[13px] font-medium text-[#98989A] transition-colors hover:bg-[#262626] hover:text-white xl:px-2.5"
              >
                Asisten Harga
              </Link>
              <Link
                href="/dashboard?view=storefront"
                className="shrink-0 whitespace-nowrap rounded-lg px-2 py-1.5 text-[13px] font-medium text-[#98989A] transition-colors hover:bg-[#262626] hover:text-white xl:px-2.5"
              >
                Toko Live
              </Link>
              <Link
                href="/dashboard?view=audit"
                className="shrink-0 whitespace-nowrap rounded-lg px-2 py-1.5 text-[13px] font-medium text-[#98989A] transition-colors hover:bg-[#262626] hover:text-white xl:px-2.5"
              >
                Riwayat &amp; PO
              </Link>
              <a
                href="#faq"
                className="shrink-0 whitespace-nowrap rounded-lg px-2 py-1.5 text-[13px] font-medium text-[#98989A] transition-colors hover:bg-[#262626] hover:text-white xl:px-2.5"
              >
                FAQ
              </a>
            </nav>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            <div className="hidden sm:block">
              <DomicileWeatherPicker compact weather={weather} onWeatherChange={setWeather} />
            </div>

            <ThemeToggle compact />

            <Link
              href="/dashboard"
              className="btn-tactile group inline-flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg bg-[#9EFF00] px-3.5 text-xs font-semibold text-[#191919] transition-colors hover:bg-[#B1FF33]"
            >
              <span>Buka Dashboard</span>
              <ArrowRight
                className="h-3.5 w-3.5 shrink-0 transition-transform duration-200 group-hover:translate-x-0.5"
                aria-hidden="true"
              />
            </Link>
          </div>
        </div>
      </header>

      <main>
        {/* =====================================================================
            HERO SECTION: ANIMATED PRODUCE PHOTO BACKDROP + LOCKED TAB HEIGHT
            ===================================================================== */}
        <section
          ref={heroSectionRef}
          className="preserve-dark relative min-h-[700px] overflow-hidden border-b border-[#262626] pt-14 pb-16 lg:pt-20 lg:pb-24"
        >
          {/* Smooth Parallax Fresh Vegetables Photo (exact same scale across all tabs via fixed h-[352px] card) */}
          <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
            <div ref={heroParallaxRef} className="absolute -inset-8 will-change-transform">
              <img
                src="/images/hero-produce-bg.jpg"
                alt=""
                className="hero-photo-settle h-full w-full object-cover object-center brightness-[0.82] contrast-[1.06]"
              />
            </div>

            <div
              className="absolute inset-0"
              style={{
                background:
                  'radial-gradient(ellipse 68% 72% at 38% 48%, rgba(20, 20, 20, 0.86) 0%, rgba(20, 20, 20, 0.64) 55%, rgba(16, 16, 16, 0.42) 100%)',
              }}
            />
            <div className="absolute inset-x-0 top-0 h-28 bg-gradient-to-b from-[#141414]/85 to-transparent" />
            <div className="absolute inset-x-0 bottom-0 h-36 bg-gradient-to-t from-[#191919] via-[#191919]/75 to-transparent" />
          </div>

          <div className="relative z-10 mx-auto grid max-w-[1360px] grid-cols-1 items-start gap-10 px-5 lg:grid-cols-12 lg:gap-12 lg:px-8">
            {/* LEFT HERO COLUMN */}
            <div className="flex flex-col justify-between lg:col-span-6 lg:pt-4">
              <div>
                <h1 className="text-[44px] leading-[1.05] font-bold tracking-[-0.03em] text-white drop-shadow-[0_4px_20px_rgba(0,0,0,0.45)] sm:text-[58px] xl:text-[66px]">
                  <KineticLine delayMs={0}>
                    <span className="text-[#9EFF00]">Jaga Kesegaran</span> dan
                  </KineticLine>
                  <KineticLine delayMs={55}>Lindungi Margin</KineticLine>
                  <KineticLine delayMs={110}>Toko Segar Anda</KineticLine>
                </h1>

                {/* Estimated Store Inventory Value Block */}
                <div
                  className="epic-fade-up mt-8 rounded-2xl border border-[#2E2E2E]/90 bg-[#141414]/75 p-5 backdrop-blur-md"
                  style={{ animationDelay: '90ms' }}
                >
                  <div className="flex items-center gap-2 text-xs font-medium text-[#C2C2C4]">
                    <span>Estimasi Nilai Stok Terpantau</span>
                    <button
                      type="button"
                      onClick={() => setHideBalance((v) => !v)}
                      aria-label={hideBalance ? 'Tampilkan nilai stok' : 'Sembunyikan nilai stok'}
                      className="rounded p-1 text-[#98989A] transition-colors hover:bg-[#262626] hover:text-white"
                    >
                      {hideBalance ? (
                        <EyeOff className="h-3.5 w-3.5" aria-hidden="true" />
                      ) : (
                        <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                      )}
                    </button>
                  </div>

                  <div className="mt-2 flex flex-wrap items-baseline gap-2.5 tabular-nums">
                    <span className="font-mono-data text-3xl font-bold tracking-[-0.02em] text-white sm:text-[40px]">
                      {hideBalance ? (
                        'Rp •••••••'
                      ) : loading ? (
                        'Rp —'
                      ) : (
                        <AnimatedCounter value={totalInventoryValue} formatter={formatIdr} />
                      )}
                    </span>
                    <span className="font-mono-data text-sm font-medium text-[#E6E6E6]">IDR</span>
                    <span className="font-mono-data text-xs text-[#98989A]">
                      {totalStockKg || 0} kg · {baseProducts.length || 0} komoditas
                    </span>
                  </div>

                  <div className="mt-2.5 flex flex-wrap items-center gap-x-3 gap-y-1 font-mono-data text-xs">
                    <span className="text-[#98989A]">Nilai Berisiko Hari Ini:</span>
                    <span
                      className={`font-semibold ${
                        criticalCount > 0 ? 'text-[#FF5C5C]' : 'text-[#9EFF00]'
                      }`}
                    >
                      {hideBalance ? 'Rp •••••' : formatIdr(totalAtRiskValue)}
                    </span>
                    <span className="text-[#4C4C4D]">·</span>
                    <span className="text-[#C5FF66]">Skor Rata-Rata {avgFreshness}/100</span>
                    {activePromoCount > 0 && (
                      <>
                        <span className="text-[#4C4C4D]">·</span>
                        <span className="text-[#9EFF00]">{activePromoCount} Promo Aktif</span>
                      </>
                    )}
                  </div>
                </div>

                {/* Clean Action Pair */}
                <div
                  className="epic-fade-up mt-7 flex flex-wrap items-center gap-4"
                  style={{ animationDelay: '140ms' }}
                >
                  <Link
                    href="/dashboard"
                    className="btn-tactile group inline-flex h-12 items-center gap-2 rounded-xl bg-[#9EFF00] px-7 text-sm font-semibold text-[#191919] transition-colors hover:bg-[#B1FF33]"
                  >
                    <span>Masuk Dashboard</span>
                    <ArrowRight
                      className="h-4 w-4 transition-transform duration-200 group-hover:translate-x-0.5"
                      aria-hidden="true"
                    />
                  </Link>

                  <Link
                    href="/dashboard?scenario=rem"
                    className="group inline-flex h-12 items-center gap-2.5 rounded-xl border border-[#333333] bg-[#141414]/80 px-5 text-sm font-medium text-[#E6E6E6] backdrop-blur-md transition-colors duration-200 hover:border-[#4C4C4D] hover:bg-[#1F1F1F] hover:text-white"
                  >
                    <PlayCircle
                      className="h-4 w-4 text-[#9EFF00] transition-transform duration-200 group-hover:scale-105"
                      aria-hidden="true"
                    />
                    <span>Lihat Simulasi</span>
                  </Link>
                </div>
              </div>
            </div>

            {/* RIGHT HERO COLUMN: BINANCE DUAL STACKED LIVE CARDS */}
            <div className="space-y-5 lg:col-span-6">
              {/* Card 1: Live Commodity Watchlist */}
              <div
                className="epic-card-enter rounded-2xl border border-[#333333]/85 bg-[#191919]/88 p-5 shadow-[0_24px_56px_-26px_rgba(0,0,0,0.9)] backdrop-blur-md"
                style={{ animationDelay: '60ms' }}
              >
                <div className="mb-4 flex flex-wrap items-center justify-between gap-2 border-b border-[#2E2E2E] pb-3">
                  <div
                    role="tablist"
                    aria-label="Kategori daftar komoditas"
                    className="flex flex-wrap items-center gap-5"
                  >
                    {(
                      [
                        ['priority', 'Prioritas'],
                        ['promo', 'Promo'],
                        ['chiller', 'Ruang Dingin'],
                        ['storefront', 'Etalase'],
                      ] as const
                    ).map(([key, label]) => (
                      <button
                        key={key}
                        type="button"
                        role="tab"
                        aria-selected={marketTab === key}
                        onClick={() => setMarketTab(key)}
                        className={`relative pb-1 text-sm font-semibold transition-colors duration-200 ${
                          marketTab === key ? 'text-white' : 'text-[#98989A] hover:text-[#E6E6E6]'
                        }`}
                      >
                        {label}
                        <span
                          className={`absolute right-0 bottom-[-13px] left-0 h-[2px] rounded-full bg-[#9EFF00] transition-transform duration-300 ease-out ${
                            marketTab === key ? 'scale-x-100' : 'scale-x-0'
                          }`}
                        />
                      </button>
                    ))}
                  </div>

                  <Link
                    href="/dashboard"
                    className="inline-flex items-center gap-1 text-xs font-medium text-[#98989A] transition-colors hover:text-white"
                  >
                    Lihat Semua
                    <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </Link>
                </div>

                {/* Exact Fixed Height Tab Body — guarantees 0.00px hero height or background change */}
                <div key={marketTab} className="epic-tab-in flex h-[352px] flex-col overflow-hidden">
                  {(marketTab === 'priority' || marketTab === 'storefront') && (
                    <div className="flex-1 space-y-1">
                      {loading ? (
                        <div className="space-y-2.5 py-4">
                          {[1, 2, 3, 4, 5].map((n) => (
                            <div
                              key={n}
                              className="h-11 animate-pulse rounded-lg bg-[#262626]/70"
                            />
                          ))}
                        </div>
                      ) : (
                        (marketTab === 'priority' ? prioritizedProducts : products)
                          .slice(0, 5)
                          .map((item, idx) => {
                            const scoreTone =
                              item.status === 'KRITIS'
                                ? 'text-[#FF5C5C]'
                                : item.status === 'MULAI_LAYU'
                                ? 'text-[#F5B942]'
                                : 'text-[#9EFF00]';
                            return (
                              <Link
                                key={item.id}
                                href={`/dashboard?view=agent&product=${item.id}`}
                                style={{ animationDelay: `${idx * 25}ms` }}
                                className="epic-row-stagger group flex items-center justify-between gap-3 rounded-xl px-2.5 py-2.5 transition-colors duration-200 hover:bg-[#262626]/90"
                              >
                                <div className="flex min-w-0 items-center gap-3">
                                  <ProduceThumb kind={item.image_key} size={34} />
                                  <div className="min-w-0">
                                    <div className="flex items-center gap-2">
                                      <span className="truncate text-sm font-semibold text-white">
                                        {item.name.split(' ')[0]}
                                      </span>
                                      <span className="truncate text-xs text-[#98989A]">
                                        {item.name.split(' ').slice(1).join(' ') || item.batch_code}
                                      </span>
                                    </div>
                                    <span className="font-mono-data text-[11px] text-[#656567]">
                                      {item.batch_code} · {item.stock_kg} kg
                                    </span>
                                  </div>
                                </div>

                                <div className="flex shrink-0 items-center gap-5 tabular-nums">
                                  <span className="font-mono-data text-sm font-semibold text-white">
                                    {formatIdr(item.active_price)}
                                  </span>
                                  <span
                                    className={`w-16 text-right font-mono-data text-xs font-semibold ${scoreTone}`}
                                  >
                                    {item.freshness_score}/100
                                  </span>
                                </div>
                              </Link>
                            );
                          })
                      )}
                    </div>
                  )}

                  {marketTab === 'promo' && (
                    <div className="flex flex-1 flex-col justify-center space-y-2 py-1">
                      {promoProducts.length === 0 ? (
                        <div className="flex flex-1 flex-col items-center justify-center rounded-xl border border-dashed border-[#333333] bg-[#141414]/80 px-4 py-7 text-center">
                          <p className="text-xs font-medium text-[#E6E6E6]">
                            Belum ada promo aktif saat ini.
                          </p>
                          <p className="mt-1 text-[11px] text-[#98989A]">
                            Atur promo penyelamatan atau paket hemat dari menu Asisten Harga.
                          </p>
                          <Link
                            href="/dashboard?scenario=rem"
                            className="mt-3 inline-flex items-center gap-1.5 rounded-lg bg-[#9EFF00] px-3.5 py-1.5 text-xs font-semibold text-[#191919] transition-colors hover:bg-[#B1FF33]"
                          >
                            Buka Asisten Harga
                            <ArrowRight className="h-3.5 w-3.5" />
                          </Link>
                        </div>
                      ) : (
                        <div className="flex-1 space-y-1">
                          {promoProducts.slice(0, 5).map((item, idx) => (
                            <Link
                              key={item.id}
                              href="/dashboard?view=storefront"
                              style={{ animationDelay: `${idx * 45}ms` }}
                              className="epic-row-stagger flex items-center justify-between gap-3 rounded-xl px-2.5 py-2.5 transition-colors hover:bg-[#262626]/90"
                            >
                              <div className="flex min-w-0 items-center gap-3">
                                <ProduceThumb kind={item.image_key} size={34} />
                                <div className="min-w-0">
                                  <span className="block truncate text-sm font-semibold text-white">
                                    {item.name}
                                  </span>
                                  <span className="font-mono-data text-[10.5px] text-[#9EFF00]">
                                    {item.promo_label || 'PAKET HEMAT'}
                                  </span>
                                </div>
                              </div>
                              <div className="text-right font-mono-data">
                                <span className="block text-sm font-semibold text-white">
                                  {formatIdr(item.active_price)}
                                </span>
                                <span className="text-[11px] text-[#656567] line-through">
                                  {formatIdr(item.normal_price)}
                                </span>
                              </div>
                            </Link>
                          ))}
                        </div>
                      )}
                    </div>
                  )}

                  {marketTab === 'chiller' && (
                    <div className="flex flex-1 flex-col justify-between gap-2.5 py-1">
                      {['Chiller B2', 'Chiller A1', 'Chiller B1'].map((bay, idx) => {
                        const latest = [...telemetry].reverse().find((t) => t.bay === bay);
                        const count = baseProducts.filter((p) => p.bay === bay).length;
                        const hot = latest ? latest.temperature_c >= 30 : false;
                        return (
                          <Link
                            key={bay}
                            href="/dashboard?view=iot"
                            style={{ animationDelay: `${idx * 55}ms` }}
                            className="epic-row-stagger flex flex-1 items-center justify-between gap-3 rounded-xl border border-[#262626] bg-[#141414]/80 px-4 py-3.5 transition-colors hover:border-[#3A3A3A] hover:bg-[#242424]"
                          >
                            <div>
                              <span className="text-sm font-semibold text-white">{bay}</span>
                              <span className="block font-mono-data text-[11px] text-[#98989A]">
                                {count} SKU tersimpan · RH{' '}
                                {latest ? `${latest.humidity_pct}%` : '86%'}
                              </span>
                            </div>
                            <div className="text-right font-mono-data">
                              <span
                                className={`block text-sm font-bold ${
                                  hot ? 'text-[#FF5C5C]' : 'text-white'
                                }`}
                              >
                                {latest ? `${latest.temperature_c}°C` : '4.2°C'}
                              </span>
                              <span className="text-[11px] text-[#9EFF00]">
                                Susut {latest ? `${latest.decay_multiplier}x` : '1.0x'}
                              </span>
                            </div>
                          </Link>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>

              {/* Card 2: Recent Activity Feed */}
              <div
                className="epic-card-enter rounded-2xl border border-[#333333]/85 bg-[#191919]/88 p-5 shadow-[0_24px_56px_-26px_rgba(0,0,0,0.9)] backdrop-blur-md"
                style={{ animationDelay: '120ms' }}
              >
                <div className="mb-3.5 flex items-center justify-between">
                  <h2 className="text-sm font-semibold text-white">Aktivitas Terbaru</h2>
                  <Link
                    href="/dashboard?view=audit"
                    className="inline-flex items-center gap-1 text-xs font-medium text-[#98989A] transition-colors hover:text-white"
                  >
                    Semua Riwayat
                    <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </Link>
                </div>

                <div className="divide-y divide-[#262626]">
                  {bulletins.map((b) => (
                    <Link
                      key={b.id}
                      href="/dashboard?view=audit"
                      className="group block py-2.5 transition-colors first:pt-1 last:pb-0"
                    >
                      <p className="line-clamp-2 text-[13px] leading-snug font-medium text-[#E6E6E6] transition-colors group-hover:text-white">
                        {b.title}
                      </p>
                      <span className="mt-1 block font-mono-data text-[10px] text-[#656567]">
                        {b.meta}
                      </span>
                    </Link>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* =====================================================================
            SECTION 2: SMOOTH SCROLL-SCRUBBED 3-STEP WORKFLOW
            ===================================================================== */}
        <section
          ref={pipelineRef}
          aria-labelledby="pipeline-heading"
          className="border-b border-[#262626] bg-[#191919] py-20 lg:py-24"
        >
          <div className="mx-auto max-w-[1360px] px-5 lg:px-8">
            <div className="flex flex-col justify-between gap-4 md:flex-row md:items-end">
              <div>
                <h2
                  id="pipeline-heading"
                  className="text-3xl font-bold tracking-[-0.025em] text-white sm:text-4xl"
                >
                  <ScrollRevealLine delayMs={40}>
                    Dari pantauan kesegaran sayur
                  </ScrollRevealLine>
                  <ScrollRevealLine delayMs={140}>
                    ke aksi etalase dalam 3 langkah.
                  </ScrollRevealLine>
                </h2>
              </div>
              <SmoothSectionReveal variant="right" delayMs={100}>
                <p className="max-w-md text-sm text-[#98989A]">
                  Pantau kondisi stok secara real-time, tinjau rekomendasi harga aman margin, lalu sinkronkan langsung ke etalase.
                </p>
              </SmoothSectionReveal>
            </div>

            {/* Clean Static Section Divider */}
            <div className="mt-10 h-px w-full bg-[#262626]" />

            <div className="mt-8 grid grid-cols-1 gap-6 md:grid-cols-3">
              {[
                {
                  step: '01',
                  title: 'Pantau Kondisi & Suhu',
                  desc: 'Nilai tingkat kesegaran sayur melalui kamera penerimaan dan pantau suhu setiap ruang dingin secara terus-menerus.',
                  cta: 'Buka Pemindai & Suhu',
                  href: '/dashboard?view=vision',
                  icon: ScanLine,
                },
                {
                  step: '02',
                  title: 'Tinjau Rekomendasi Harga',
                  desc: 'Dapatkan saran diskon aman di atas HPP, opsi paket hemat, atau rekomendasi pengadaan ulang sebelum disetujui.',
                  cta: 'Buka Asisten Harga',
                  href: '/dashboard?view=agent',
                  icon: Cpu,
                },
                {
                  step: '03',
                  title: 'Sinkron ke Toko & PO',
                  desc: 'Begitu disetujui, harga etalase langsung diperbarui, dokumen PO pemasok terbit otomatis, dan riwayat tercatat rapi.',
                  cta: 'Lihat Toko Live',
                  href: '/dashboard?view=storefront',
                  icon: Store,
                },
              ].map((stage, idx) => {
                const Icon = stage.icon;
                const isLit = idx <= activeStageIndex;
                return (
                  <SmoothSectionReveal key={stage.step} delayMs={idx * 110} variant="curtain">
                    <Link
                      href={stage.href}
                      className={`surface-card-hover group flex h-full flex-col justify-between rounded-2xl border p-6 ${
                        isLit
                          ? 'border-[#333333] bg-[#1F1F1F]'
                          : 'border-[#262626] bg-[#181818] opacity-80'
                      }`}
                    >
                      <div>
                        <div className="flex items-center justify-between">
                          <span className="figma-icon-box inline-flex h-11 w-11 items-center justify-center rounded-xl">
                            <Icon className="h-5 w-5 text-[#9EFF00]" aria-hidden="true" />
                          </span>
                          <span
                            className={`font-mono-data text-xs font-semibold transition-colors duration-300 ${
                              isLit ? 'text-[#9EFF00]' : 'text-[#656567]'
                            }`}
                          >
                            0{idx + 1}
                          </span>
                        </div>

                        <h3 className="mt-5 text-lg font-semibold text-white">{stage.title}</h3>
                        <p className="mt-2 text-sm leading-relaxed text-[#98989A]">{stage.desc}</p>
                      </div>

                      <div className="mt-6 inline-flex items-center gap-1.5 text-xs font-semibold text-[#C5FF66] transition-colors duration-200 group-hover:text-[#9EFF00]">
                        <span>{stage.cta}</span>
                        <ArrowUpRight
                          className="h-3.5 w-3.5 transition-transform duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5"
                          aria-hidden="true"
                        />
                      </div>
                    </Link>
                  </SmoothSectionReveal>
                );
              })}
            </div>
          </div>
        </section>

        {/* =====================================================================
            SECTION 3: EVEN 3x2 FEATURE EXPLORER (CLEAN, RESTRAINED HOVER)
            ===================================================================== */}
        <section
          aria-labelledby="modules-heading"
          className="border-b border-[#262626] bg-[#141414] py-20 lg:py-24"
        >
          <div className="mx-auto max-w-[1360px] px-5 lg:px-8">
            <div className="flex flex-col justify-between gap-4 md:flex-row md:items-end">
              <div>
                <h2
                  id="modules-heading"
                  className="text-3xl font-bold tracking-[-0.025em] text-white sm:text-4xl"
                >
                  <ScrollRevealLine delayMs={40}>
                    Masuk langsung ke fitur yang Anda butuhkan.
                  </ScrollRevealLine>
                </h2>
              </div>
              <SmoothSectionReveal variant="right" delayMs={80}>
                <Link
                  href="/dashboard"
                  className="group inline-flex items-center gap-1.5 text-sm font-medium text-[#C5FF66] transition-colors hover:text-[#9EFF00]"
                >
                  <span>Buka seluruh workspace</span>
                  <ArrowRight
                    className="h-4 w-4 transition-transform duration-200 group-hover:translate-x-0.5"
                    aria-hidden="true"
                  />
                </Link>
              </SmoothSectionReveal>
            </div>

            <div className="mt-10 grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
              {featureModules.map((mod, idx) => {
                const Icon = mod.icon;
                return (
                  <SmoothSectionReveal key={mod.num} delayMs={idx * 75} variant="rise">
                    <Link
                      href={mod.href}
                      className="surface-card-hover group flex h-full flex-col justify-between rounded-2xl border border-[#262626] bg-[#1F1F1F] p-6"
                    >
                      <div>
                        <div className="flex items-center justify-between">
                          <span className="figma-icon-box inline-flex h-11 w-11 items-center justify-center rounded-xl">
                            <Icon className="h-5 w-5 text-[#9EFF00]" aria-hidden="true" />
                          </span>
                          <span className="rounded-md border border-[#2E2E2E] bg-[#191919] px-2.5 py-1 font-mono-data text-[10.5px] font-medium text-[#98989A]">
                            {mod.metric}
                          </span>
                        </div>

                        <h3 className="mt-5 text-lg font-semibold text-white">{mod.title}</h3>
                        <p className="mt-2 text-sm leading-relaxed text-[#98989A]">{mod.desc}</p>
                      </div>

                      <div className="mt-6 flex items-center justify-between border-t border-[#262626] pt-4 text-xs font-semibold">
                        <span className="font-mono-data text-[11px] text-[#656567]">{mod.num}</span>
                        <span className="inline-flex items-center gap-1.5 text-[#C5FF66] transition-colors duration-200 group-hover:text-[#9EFF00]">
                          <span>Buka Fitur</span>
                          <ArrowRight
                            className="h-3.5 w-3.5 transition-transform duration-200 group-hover:translate-x-0.5"
                            aria-hidden="true"
                          />
                        </span>
                      </div>
                    </Link>
                  </SmoothSectionReveal>
                );
              })}
            </div>
          </div>
        </section>

        {/* =====================================================================
            SECTION 4: DEDICATED COMPLETE FAQ SECTION
            ===================================================================== */}
        <FaqSection />

        {/* =====================================================================
            SECTION 5: FINAL FRESH-PRODUCE PARALLAX CTA BANNER
            ===================================================================== */}
        <section className="bg-[#141414] py-16 lg:py-22">
          <div className="mx-auto max-w-[1360px] px-5 lg:px-8">
            <SmoothSectionReveal variant="curtain">
              <div
                ref={ctaBannerRef}
                className="preserve-dark relative overflow-hidden rounded-2xl border border-[#333333] p-8 md:p-10 lg:p-12"
              >
                <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
                  <div ref={ctaParallaxRef} className="absolute -inset-8 will-change-transform">
                    <img
                      src="/images/hero-produce-bg.jpg"
                      alt=""
                      className="h-full w-full -scale-x-100 object-cover object-bottom brightness-[0.65]"
                    />
                  </div>
                  <div
                    className="absolute inset-0"
                    style={{
                      background:
                        'linear-gradient(95deg, rgba(18, 18, 18, 0.92) 0%, rgba(18, 18, 18, 0.78) 55%, rgba(18, 18, 18, 0.58) 100%)',
                    }}
                  />
                </div>

                <div className="relative z-10 flex flex-col items-start justify-between gap-6 md:flex-row md:items-center">
                  <div className="max-w-xl">
                    <h2 className="text-2xl font-bold tracking-[-0.02em] text-white sm:text-3xl">
                      Kelola stok segar lebih presisi hari ini.
                    </h2>
                    <p className="mt-2 text-sm leading-relaxed text-[#D4D4D8]">
                      Pantau kesegaran komoditas, jaga margin penjualan, dan sinkronkan etalase toko dalam satu dashboard terpadu.
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-3">
                    <Link
                      href="/dashboard"
                      className="btn-tactile group inline-flex h-12 items-center gap-2 rounded-xl bg-[#9EFF00] px-6 text-sm font-semibold text-[#191919] transition-colors hover:bg-[#B1FF33]"
                    >
                      <span>Masuk Dashboard</span>
                      <ArrowRight
                        className="h-4 w-4 transition-transform duration-200 group-hover:translate-x-0.5"
                        aria-hidden="true"
                      />
                    </Link>

                    <Link
                      href="/dashboard?view=storefront"
                      className="btn-tactile inline-flex h-12 items-center gap-2 rounded-xl border border-[#3A3A3A] bg-[#141414]/85 px-5 text-sm font-medium text-[#E6E6E6] backdrop-blur-md transition-colors hover:border-[#525252] hover:text-white"
                    >
                      Lihat Toko Live
                    </Link>
                  </div>
                </div>
              </div>
            </SmoothSectionReveal>
          </div>
        </section>
      </main>

      {/* Minimalist Production Footer */}
      <footer className="border-t border-[#262626] bg-[#141414] py-6">
        <div className="mx-auto flex max-w-[1360px] flex-col items-center justify-between gap-4 px-5 text-xs text-[#98989A] sm:flex-row lg:px-8">
          <div className="flex items-center gap-3">
            <RaksaLogo dark />
            <span>© 2026 RAKSA</span>
          </div>
          <div className="flex flex-wrap items-center gap-5">
            <Link href="/dashboard" className="font-semibold text-white hover:text-[#9EFF00]">
              Dashboard
            </Link>
            <Link href="/dashboard?view=vision" className="hover:text-white">
              Pemindai
            </Link>
            <Link href="/dashboard?view=iot" className="hover:text-white">
              Ruang Dingin
            </Link>
            <Link href="/dashboard?view=storefront" className="hover:text-white">
              Toko Live
            </Link>
            <a href="#faq" className="hover:text-white">
              FAQ
            </a>
          </div>
        </div>
      </footer>
    </div>
  );
}
