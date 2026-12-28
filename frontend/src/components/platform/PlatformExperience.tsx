'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';
import { RakaAvatar, RaksaLogo } from '@/components/RaksaBrand';
import { HeroProduceArtwork } from '@/components/HeroProduceArtwork';
import { ThemeToggle } from '@/components/ThemeToggle';
import { WelcomeIntro, type IntroPhase } from './WelcomeIntro';
import { RevealOnScroll } from './RevealOnScroll';

const ARCHITECTURE_LAYERS = [
  {
    num: '01',
    layer: 'Frontend Dashboard (Vercel)',
    title: 'Split-Screen Command Center berbasis Next.js 15',
    summary:
      'App Router, TypeScript, Tailwind CSS, HTML5 Canvas (Bounding Box), Recharts real-time, dan streaming SSE Live Agent Trace. Dilengkapi navigasi sidebar terstruktur, ringkasan komoditas seimbang, serta kontrol HITL dan etalase live.',
    tags: ['Next.js 15', 'HTML5 Canvas', 'Recharts', 'SSE Trace'],
  },
  {
    num: '02',
    layer: 'Backend & AI Agent (Railway / Render)',
    title: 'Python FastAPI, LangGraph & Deterministic Quant Engine',
    summary:
      'Supervisor LangGraph menjalankan percabangan adaptif Mode Normal, GAS, dan REM lalu jeda di checkpoint PENDING_APPROVAL. Seluruh perhitungan umur simpan, HPP, break-even, margin paket, dan skor pemasok dihitung deterministik oleh Python Quant Engine dengan Idempotency-Key, Rate Limit, CORS ketat, dan docker-compose.yml.',
    tags: ['FastAPI', 'LangGraph', 'Zero-Math Quant', 'Idempotency-Key'],
  },
  {
    num: '03',
    layer: 'Model AI & Vision',
    title: 'Gemini 2.5 Flash Vision + Roadmap V2 CCTV YOLO',
    summary:
      'V1 memanfaatkan Gemini 2.5 Flash API (Google AI Studio) untuk deteksi objek Bounding Box, skor kesegaran 0 sampai 100, routing agen, dan diskusi harga multi-turn. Roadmap V2 pasca-lomba membuka plug-in model YOLO lokal terhubung langsung ke kamera CCTV gudang.',
    tags: ['Gemini 2.5 Flash', 'Bounding Box V1', 'Roadmap V2: YOLO CCTV'],
  },
  {
    num: '04',
    layer: 'Database & File Storage (Supabase)',
    title: 'Supabase PostgreSQL & Object Storage',
    summary:
      'Supabase PostgreSQL menyimpan tabel stok, IoT logs, checkpoint LangGraph, dan jejak audit secara persisten. Supabase Storage menampung foto hasil scan sayur dan file PO PDF yang diakses lewat signed atau public URL.',
    tags: ['Supabase PostgreSQL', 'LangGraph Checkpoints', 'Supabase Storage'],
  },
  {
    num: '05',
    layer: 'Integrasi Eksternal',
    title: 'Open-Meteo, Endpoint IoT, ReportLab PDF & Telegram',
    summary:
      'Menarik cuaca dan suhu live dari Open-Meteo API, menerima payload sensor ruang dingin melalui POST /api/iot/telemetry, menerbitkan PO resmi lewat ReportLab PDF, serta mengirim notifikasi operasional otomatis ke Telegram Bot API.',
    tags: ['Open-Meteo API', 'POST /api/iot/telemetry', 'ReportLab PDF', 'Telegram Bot'],
  },
];

const E2E_STEPS = [
  {
    step: '01',
    title: 'Input Multi-Sumber',
    detail: 'Import Spreadsheet CSV/Sheets, Scan Foto Sayur (Canvas), dan Sensor Suhu IoT.',
  },
  {
    step: '02',
    title: 'Analisis Agen + Python Quant',
    detail: 'LangGraph menilai risiko & menghitung batas aman HPP secara deterministik via SSE.',
  },
  {
    step: '03',
    title: 'Jeda HITL Gate & Diskusi',
    detail: 'Berhenti di PENDING_APPROVAL. Pemilik berdiskusi lewat chat multi-turn & slider.',
  },
  {
    step: '04',
    title: 'Eksekusi Setelah Approve',
    detail: 'Mutasi Supabase DB, buat PO PDF ke Storage, dan kirim notifikasi Telegram.',
  },
  {
    step: '05',
    title: 'Toko Online Berubah Live',
    detail: 'Harga diskon, Paket Masak Hemat, atau status PO langsung aktif di etalase live.',
  },
];

export function PlatformExperience() {
  // Start directly in 'intro' so frame 0 / SSR never flashes the unblurred Hero before intro begins
  const [introPhase, setIntroPhase] = useState<IntroPhase>('intro');
  const [runKey, setRunKey] = useState(0);
  const heroSvgRef = useRef<SVGSVGElement | null>(null);
  const timersRef = useRef<number[]>([]);

  const clearIntroTimers = useCallback(() => {
    timersRef.current.forEach((id) => window.clearTimeout(id));
    timersRef.current = [];
  }, []);

  const skipIntro = useCallback(() => {
    clearIntroTimers();
    document.body.style.overflow = '';
    setIntroPhase('done');
  }, [clearIntroTimers]);

  const handleFlightComplete = useCallback(() => {
    clearIntroTimers();
    // Single-commit atomic handoff:
    // Hero Raka is already mounted & phase-locked (startTime = 0) at opacity: 0.
    // Flipping directly to 'done' in one batched React commit unmounts WelcomeIntro
    // and sets Hero Raka opacity: 1 in the EXACT same browser paint frame —
    // ZERO missing frames, ZERO double-shadow frames, ZERO jump!
    setIntroPhase('done');
  }, [clearIntroTimers]);

  const startIntroSequence = useCallback(
    (scrollToTopFirst = false, bumpKey = true) => {
      clearIntroTimers();
      if (typeof window === 'undefined') return;
      if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
        setIntroPhase('done');
        return;
      }

      if (scrollToTopFirst) {
        window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
      }

      if (bumpKey) {
        setRunKey((k) => k + 1);
      }
      setIntroPhase('intro');

      // Phase 2 (1.62s): Smooth single-curve glide into exact 0.00px Hero slot (ended via onTransitionEnd)
      const tFly = window.setTimeout(() => setIntroPhase('flying'), 1620);
      // Generous safety fallback ONLY if tab is backgrounded
      const tSafetyDone = window.setTimeout(() => {
        setIntroPhase('done');
      }, 3300);

      timersRef.current = [tFly, tSafetyDone];
    },
    [clearIntroTimers]
  );

  const replayIntro = useCallback(() => {
    startIntroSequence(true, true);
  }, [startIntroSequence]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      setIntroPhase('done');
      return;
    }

    // Play intro immediately on every fresh entry / reload (never skipped by stale sessionStorage)
    startIntroSequence(false, false);

    return () => {
      clearIntroTimers();
      document.body.style.overflow = '';
    };
  }, [startIntroSequence, clearIntroTimers]);

  useEffect(() => {
    if (typeof document === 'undefined') return;
    const locked = introPhase === 'intro' || introPhase === 'flying';
    document.body.style.overflow = locked ? 'hidden' : '';
    return () => {
      document.body.style.overflow = '';
    };
  }, [introPhase]);

  const isBlurred = introPhase === 'intro';
  const hideHeroMascot = introPhase === 'intro' || introPhase === 'flying';

  return (
    <div className="min-h-screen bg-[#191919] text-white">
      <WelcomeIntro
        phase={introPhase}
        runKey={runKey}
        heroSvgRef={heroSvgRef}
        onFlightComplete={handleFlightComplete}
        onSkip={skipIntro}
      />

      <div
        aria-hidden={isBlurred || undefined}
        className={isBlurred ? 'landing-stage-blur' : 'landing-stage-clear'}
      >
        {/* Figma SquareUp Dark Header */}
        <header className="sticky top-0 z-30 border-b border-[#262626] bg-[#191919]/95 backdrop-blur-sm">
          <div className="mx-auto flex max-w-[1280px] items-center justify-between gap-4 px-5 py-4 lg:px-8">
            <Link href="/" aria-label="RAKSA Platform" className="shrink-0">
              <RaksaLogo dark />
            </Link>

            <nav
              aria-label="Navigasi Platform"
              className="hidden items-center gap-2 text-sm font-medium text-[#E6E6E6] md:flex"
            >
              <Link
                href="/beranda"
                className="rounded-lg px-4 py-2 text-[#E6E6E6] transition-colors hover:bg-[#262626] hover:text-white"
              >
                Beranda
              </Link>
              {[
                ['#cara-pakai', 'Cara Pakai'],
                ['#platform', 'Platform'],
                ['#technology', 'Architecture'],
                ['#impact', 'Impact'],
              ].map(([href, label]) => (
                <a
                  key={href}
                  href={href}
                  className="rounded-lg px-4 py-2 text-[#E6E6E6] transition-colors hover:bg-[#262626] hover:text-white"
                >
                  {label}
                </a>
              ))}
            </nav>

            <div className="flex items-center gap-2.5">
              <ThemeToggle compact />
              <Link
                href="/dashboard"
                className="btn-tactile inline-flex min-h-[42px] items-center justify-center gap-2 rounded-lg bg-[#9EFF00] px-4 py-2 text-sm font-semibold text-[#191919] hover:bg-[#B1FF33]"
              >
                <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                Open Command Center
              </Link>
            </div>
          </div>
        </header>

        <main>
          {/* HERO SECTION */}
          <section className="relative overflow-x-clip border-b border-[#262626] bg-[#191919] pt-10 pb-10 lg:pt-14 lg:pb-12">
            <div className="mx-auto grid max-w-[1280px] grid-cols-1 items-center gap-10 px-5 lg:grid-cols-12 lg:gap-6 lg:px-8">
              <div className="lg:col-span-6">
                <div className="inline-flex flex-wrap items-center gap-2 rounded-lg border border-[#262626] bg-[#1F1F1F] px-3 py-1.5 text-xs text-[#98989A]">
                  <span>Untuk</span>
                  <span className="rounded bg-[#262626] px-2 py-0.5 font-medium text-white">
                    Toko Segar
                  </span>
                  <span className="rounded bg-[#262626] px-2 py-0.5 font-medium text-white">
                    Cold Storage
                  </span>
                  <span className="rounded bg-[#262626] px-2 py-0.5 font-medium text-white">
                    Agri-Retail
                  </span>
                </div>

                <h1 className="mt-5 text-[42px] leading-[1.05] font-bold tracking-[-0.03em] text-white sm:text-[56px] lg:text-[64px]">
                  <span className="block">See Freshness.</span>
                  <span className="block">Predict Waste.</span>
                  <span className="block">
                    Protect <span className="text-[#9EFF00]">Profit.</span>
                  </span>
                </h1>

                <p className="mt-5 max-w-[530px] text-base leading-relaxed text-[#E6E6E6]">
                  Aplikasi web Split-Screen (Next.js 15 + Python FastAPI &amp; LangGraph) yang membaca data sayur dari
                  Spreadsheet, Foto Vision, dan Sensor Suhu IoT, menghitung batas aman harga secara deterministik, lalu
                  mengeksekusi perubahan ke toko online, PO PDF, dan Telegram setelah disetujui pemilik.
                </p>

                <div className="mt-8 flex flex-wrap items-center gap-3">
                  <Link
                    href="/dashboard"
                    className="btn-tactile inline-flex min-h-[44px] items-center justify-center rounded-lg bg-[#9EFF00] px-5 py-3 text-sm font-semibold text-[#191919] hover:bg-[#B1FF33]"
                  >
                    Buka Command Center
                  </Link>
                  <a
                    href="#technology"
                    className="btn-tactile inline-flex min-h-[44px] items-center justify-center rounded-lg border border-[#333333] bg-[#262626] px-5 py-3 text-sm font-medium text-white hover:border-[#4C4C4D]"
                  >
                    Lihat 5-Layer Architecture
                  </a>
                </div>
              </div>

              <div className="relative z-20 lg:col-span-6">
                <HeroProduceArtwork ref={heroSvgRef} hideMascot={hideHeroMascot} />
              </div>
            </div>
          </section>

          {/* 3 CORE PILLARS (Figma SquareUp bordered column grid + icon tile) */}
          <section
            aria-label="Three core RAKSA pillars"
            className="border-b border-[#262626] bg-[#141414]"
          >
            <div className="mx-auto max-w-[1280px] px-5 lg:px-8">
              <div className="grid grid-cols-1 divide-y divide-[#262626] border-x border-[#262626] md:grid-cols-3 md:divide-x md:divide-y-0">
                <RevealOnScroll delayMs={0} className="p-8">
                  <div className="figma-icon-box inline-flex h-12 w-12 items-center justify-center rounded-xl">
                    <svg width="24" height="24" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                      <path
                        d="M4 8V5a1 1 0 0 1 1-1h3M16 4h3a1 1 0 0 1 1 1v3M20 16v3a1 1 0 0 1-1 1h-3M8 20H5a1 1 0 0 1-1-1v-3"
                        stroke="#9EFF00"
                        strokeWidth="1.9"
                        strokeLinecap="round"
                      />
                      <circle cx="12" cy="12" r="3" stroke="#9EFF00" strokeWidth="1.9" />
                    </svg>
                  </div>
                  <h2 className="mt-5 text-xl font-semibold tracking-[-0.015em] text-white">
                    AI Vision
                  </h2>
                  <p className="mt-1.5 font-mono-data text-xs font-medium text-[#C5FF66]">
                    Gemini 2.5 Flash + Canvas Bounding Box
                  </p>
                  <p className="mt-3 text-sm leading-relaxed text-[#98989A]">
                    Menilai kematangan, kerutan kulit, dan skor kesegaran dari foto penerimaan sayur dengan roadmap V2
                    plug-in YOLO CCTV gudang.
                  </p>
                </RevealOnScroll>

                <RevealOnScroll delayMs={100} className="p-8">
                  <div className="figma-icon-box inline-flex h-12 w-12 items-center justify-center rounded-xl">
                    <svg width="24" height="24" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                      <path
                        d="M12 14V6m0 8a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5Zm-6-2a6 6 0 0 1 12 0"
                        stroke="#9EFF00"
                        strokeWidth="1.9"
                        strokeLinecap="round"
                      />
                    </svg>
                  </div>
                  <h2 className="mt-5 text-xl font-semibold tracking-[-0.015em] text-white">
                    IoT Telemetry
                  </h2>
                  <p className="mt-1.5 font-mono-data text-xs font-medium text-[#C5FF66]">
                    POST /api/iot/telemetry + Open-Meteo
                  </p>
                  <p className="mt-3 text-sm leading-relaxed text-[#98989A]">
                    Menggabungkan sensor suhu ruang simpan dan cuaca live Bogor untuk memperbarui sisa umur simpan batch
                    secara otomatis.
                  </p>
                </RevealOnScroll>

                <RevealOnScroll delayMs={200} className="p-8">
                  <div className="figma-icon-box inline-flex h-12 w-12 items-center justify-center rounded-xl">
                    <svg width="24" height="24" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                      <path
                        d="M4 17 10 11l4 4 6-7m0 0h-5m5 0v5"
                        stroke="#9EFF00"
                        strokeWidth="1.9"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                    </svg>
                  </div>
                  <h2 className="mt-5 text-xl font-semibold tracking-[-0.015em] text-white">
                    Agentic AI
                  </h2>
                  <p className="mt-1.5 font-mono-data text-xs font-medium text-[#C5FF66]">
                    LangGraph HITL + Python Quant Engine
                  </p>
                  <p className="mt-3 text-sm leading-relaxed text-[#98989A]">
                    Menyusun diskon aman margin, Paket Masak Hemat, dan PO petani lokal, lalu jeda di Approval Gate
                    sebelum menyentuh harga etalase.
                  </p>
                </RevealOnScroll>
              </div>
            </div>
          </section>

          {/* SECTION: CARA PAKAI */}
          <section id="cara-pakai" className="border-b border-[#262626] bg-[#191919] py-16 lg:py-20">
            <div className="mx-auto max-w-[1280px] px-5 lg:px-8">
              <RevealOnScroll>
                <div className="flex flex-col justify-between gap-4 border-b border-[#262626] pb-6 md:flex-row md:items-end">
                  <div>
                    <p className="font-mono-data text-xs font-semibold text-[#9EFF00]">
                      CARA PAKAI RAKSA
                    </p>
                    <h2 className="mt-2 text-3xl font-bold tracking-[-0.02em] text-white">
                      4 langkah menjalankan RAKSA Command Center
                    </h2>
                  </div>
                  <Link
                    href="/dashboard"
                    className="btn-tactile inline-flex min-h-[42px] shrink-0 items-center justify-center rounded-lg bg-[#9EFF00] px-4 py-2 text-xs font-semibold text-[#191919] hover:bg-[#B1FF33]"
                  >
                    Mulai Langsung di Command Center
                  </Link>
                </div>
              </RevealOnScroll>

              <ol className="mt-8 grid grid-cols-1 gap-4 md:grid-cols-4">
                {[
                  {
                    tag: 'LANGKAH 01 · INPUT',
                    title: 'Masukkan Data Stok, Foto, atau Suhu',
                    desc: 'Buka Command Center (tanpa login). Pindai foto sayur dengan Canvas Bounding Box, geser slider suhu IoT, atau impor data stok CSV / Google Sheets.',
                  },
                  {
                    tag: 'LANGKAH 02 · ANALISIS',
                    title: 'Pilih Batch & Jalankan Agen SSE',
                    desc: 'Pilih komoditas dari Daftar Prioritas Batch lalu klik Jalankan Agen. Pantau jejak penalaran LangGraph dan kalkulasi floor margin Python Quant secara live.',
                  },
                  {
                    tag: 'LANGKAH 03 · HITL GATE',
                    title: 'Diskusi Harga & Klik Approve',
                    desc: 'Agen berhenti di PENDING_APPROVAL. Geser slider diskon atau tanya Raka lewat chat (misalnya: paket sop Rp15.000), lalu tekan Approve.',
                  },
                  {
                    tag: 'LANGKAH 04 · EKSEKUSI',
                    title: 'Cek Toko Live, Unduh PDF & Audit',
                    desc: 'Harga diskon atau Paket Masak Hemat langsung aktif di Toko Sayur Live, siap dites checkout, disertai dokumen PO PDF dan jejak audit CSV.',
                  },
                ].map((step, idx) => (
                  <li key={step.tag}>
                    <RevealOnScroll delayMs={idx * 80} className="h-full">
                      <div className="h-full rounded-2xl border border-[#262626] bg-[#1F1F1F] p-5">
                        <span className="font-mono-data text-[11px] font-semibold text-[#9EFF00]">
                          {step.tag}
                        </span>
                        <h3 className="mt-2.5 text-base font-semibold text-white">{step.title}</h3>
                        <p className="mt-2 text-sm leading-relaxed text-[#98989A]">{step.desc}</p>
                      </div>
                    </RevealOnScroll>
                  </li>
                ))}
              </ol>
            </div>
          </section>

          {/* SECTION 01 / PLATFORM */}
          <section id="platform" className="border-b border-[#262626] bg-[#141414] py-16 lg:py-22">
            <div className="mx-auto grid max-w-[1280px] grid-cols-1 items-start gap-10 px-5 lg:grid-cols-12 lg:px-8">
              <RevealOnScroll variant="left" className="lg:col-span-5">
                <p className="font-mono-data text-xs font-semibold text-[#9EFF00]">01 / PLATFORM</p>
                <h2 className="mt-3 text-3xl leading-[1.12] font-bold tracking-[-0.025em] text-white sm:text-4xl">
                  Satu alur kerja terpadu dari penerimaan hingga etalase.
                </h2>
                <p className="mt-4 text-sm leading-relaxed text-[#98989A] sm:text-base">
                  Command Center RAKSA langsung terbuka tanpa halaman login dengan navigasi sidebar dan tata letak
                  modular agar pemilik toko dapat menguji seluruh skenario secara live.
                </p>

                <ol className="mt-8 divide-y divide-[#262626] border-y border-[#262626]">
                  <li className="flex gap-4 py-4">
                    <span className="font-mono-data text-xs font-semibold text-[#9EFF00]">01</span>
                    <div>
                      <h3 className="text-sm font-semibold text-white">
                        Spreadsheet, Vision Bounding Box, IoT &amp; Grafik Real-Time
                      </h3>
                      <p className="mt-1 text-sm leading-relaxed text-[#98989A]">
                        Import CSV/Google Sheets, pindai foto sayur dengan bounding box Canvas, simulasikan suhu IoT,
                        dan pantau grafik Recharts secara bersamaan.
                      </p>
                    </div>
                  </li>
                  <li className="flex gap-4 py-4">
                    <span className="font-mono-data text-xs font-semibold text-[#9EFF00]">02</span>
                    <div>
                      <h3 className="text-sm font-semibold text-white">
                        Prioritas Batch, Live SSE Trace &amp; Approval Gate
                      </h3>
                      <p className="mt-1 text-sm leading-relaxed text-[#98989A]">
                        Lihat urutan batch paling berisiko, pantau jejak penalaran LangGraph via SSE, negosiasi lewat
                        slider dan chat multi-turn, lalu klik Approve atau Reject.
                      </p>
                    </div>
                  </li>
                  <li className="flex gap-4 py-4">
                    <span className="font-mono-data text-xs font-semibold text-[#9EFF00]">03</span>
                    <div>
                      <h3 className="text-sm font-semibold text-white">
                        Toko Sayur Online Live, PO PDF &amp; Jejak Audit
                      </h3>
                      <p className="mt-1 text-sm leading-relaxed text-[#98989A]">
                        Etalase berubah seketika setelah Approve (siap dites tambah ke keranjang), lengkap dengan
                        unduhan PO PDF resmi dan audit trail CSV.
                      </p>
                    </div>
                  </li>
                </ol>
              </RevealOnScroll>

              <div className="space-y-5 lg:col-span-7">
                <RevealOnScroll variant="right" delayMs={80}>
                  <div className="overflow-hidden rounded-2xl border border-[#262626] bg-[#1F1F1F]">
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#262626] px-5 py-3.5">
                      <span className="font-mono-data text-xs font-semibold text-[#C5FF66]">
                        COMMAND CENTER · PILOT DATASET (TOKO TANI MANDIRI)
                      </span>
                      <Link
                        href="/dashboard"
                        className="btn-tactile rounded-md bg-[#9EFF00] px-3 py-1.5 font-mono-data text-xs font-semibold text-[#191919] hover:bg-[#B1FF33]"
                      >
                        Buka Live App
                      </Link>
                    </div>

                    <div className="grid grid-cols-1 gap-5 p-5 sm:grid-cols-12">
                      <div className="rounded-xl border border-[#262626] bg-[#141414] p-4 sm:col-span-5">
                        <div className="flex items-center justify-between font-mono-data text-[11px] text-[#98989A]">
                          <span>SKU-TMT-204</span>
                          <span className="text-[#9EFF00]">LOT-204</span>
                        </div>
                        <div className="mt-4 flex flex-col items-center justify-center rounded-lg border border-dashed border-[#9EFF00]/35 bg-[#191919] py-7">
                          <svg
                            width="88"
                            height="88"
                            viewBox="0 0 88 88"
                            fill="none"
                            aria-hidden="true"
                            className="produce-float-hero"
                          >
                            <circle cx="44" cy="48" r="28" fill="#E03B2F" />
                            <ellipse
                              cx="34"
                              cy="36"
                              rx="8"
                              ry="4.5"
                              transform="rotate(-24 34 36)"
                              fill="#FFA88E"
                              opacity="0.55"
                            />
                            <path
                              d="M44 20 C36 12 26 17 31 27 C39 23 49 23 57 27 C62 17 52 12 44 20 Z"
                              fill="#46A64E"
                            />
                            <path
                              d="M12 20V12h8M68 12h8v8M76 68v8h-8M20 76h-8v-8"
                              stroke="#9EFF00"
                              strokeWidth="2"
                              strokeLinecap="round"
                            />
                          </svg>
                          <span className="mt-3 font-mono-data text-xs text-[#9EFF00]">
                            Bounding Box CV Aktif
                          </span>
                        </div>
                      </div>

                      <div className="flex flex-col justify-between sm:col-span-7">
                        <div>
                          <p className="font-mono-data text-[11px] text-[#98989A]">
                            CONTOH INSPEKSI LIVE
                          </p>
                          <h3 className="mt-1 text-xl font-bold text-white">Tomat Merah Tangkai</h3>
                          <p className="text-xs text-[#98989A]">28 kg tersedia di Chiller B2</p>
                        </div>

                        <dl className="mt-4 divide-y divide-[#262626] text-sm">
                          <div className="flex items-center justify-between py-2.5">
                            <dt className="text-[#98989A]">HPP / Harga Normal</dt>
                            <dd className="font-mono-data font-semibold text-white">
                              Rp11.000 / Rp18.000
                            </dd>
                          </div>
                          <div className="flex items-center justify-between py-2.5">
                            <dt className="text-[#98989A]">Kondisi Chiller B2</dt>
                            <dd className="font-mono-data font-semibold text-white">
                              4.0°C · 86% RH
                            </dd>
                          </div>
                          <div className="flex items-center justify-between py-2.5">
                            <dt className="text-[#98989A]">Estimasi Sisa Umur</dt>
                            <dd className="font-mono-data font-semibold text-[#9EFF00]">
                              4.2 Hari (Pilot)
                            </dd>
                          </div>
                        </dl>
                      </div>
                    </div>
                  </div>
                </RevealOnScroll>

                <RevealOnScroll variant="right" delayMs={160}>
                  <div className="rounded-2xl border border-[#262626] bg-[#1F1F1F] p-5">
                    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#262626] pb-3.5">
                      <div className="flex items-center gap-3">
                        <RakaAvatar size={36} />
                        <div>
                          <p className="text-sm font-semibold text-white">
                            Raka Co-Pilot · Human-in-the-Loop Gate
                          </p>
                          <p className="text-xs text-[#98989A]">
                            Harga etalase dan PO petani tidak berubah sebelum operator menekan Setujui.
                          </p>
                        </div>
                      </div>
                      <span className="rounded-md border border-[#333333] bg-[#262626] px-2.5 py-1 font-mono-data text-[11px] font-semibold text-[#9EFF00]">
                        CHECKPOINT · HITL
                      </span>
                    </div>

                    <div className="mt-4 flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
                      <div>
                        <p className="text-sm font-semibold text-white">
                          Simulasi Mode REM: Diskon Aman atau Paket Masak Hemat Rp15.000
                        </p>
                        <p className="mt-1 text-xs text-[#98989A]">
                          Setiap angka HPP, break-even, margin paket, dan skor pemasok dihitung deterministik oleh
                          Python Quant Engine.
                        </p>
                      </div>
                      <Link
                        href="/dashboard?view=agent"
                        className="btn-tactile inline-flex min-h-[42px] shrink-0 items-center justify-center rounded-lg border border-[#333333] bg-[#262626] px-4 py-2 text-sm font-medium text-[#9EFF00] hover:border-[#9EFF00]/50"
                      >
                        Coba Simulasi HITL
                      </Link>
                    </div>
                  </div>
                </RevealOnScroll>
              </div>
            </div>
          </section>

          {/* SECTION 02 / ARCHITECTURE */}
          <section id="technology" className="border-b border-[#262626] bg-[#191919] py-16 lg:py-22">
            <div className="mx-auto max-w-[1280px] px-5 lg:px-8">
              <RevealOnScroll className="max-w-3xl">
                <p className="font-mono-data text-xs font-semibold text-[#9EFF00]">
                  02 / ARSITEKTUR SISTEM RAKSA
                </p>
                <h2 className="mt-3 text-3xl leading-[1.12] font-bold tracking-[-0.025em] text-white sm:text-4xl">
                  5 lapisan arsitektur produksi dengan disiplin Zero-Math LLM.
                </h2>
                <p className="mt-3 text-sm leading-relaxed text-[#98989A] sm:text-base">
                  Dirancang memisahkan antarmuka real-time di Vercel, orkestrasi agen FastAPI &amp; LangGraph di Railway
                  atau Render, AI Vision Gemini 2.5 Flash, persistensi Supabase, serta integrasi cuaca, PDF, dan
                  Telegram.
                </p>
              </RevealOnScroll>

              <div className="mt-10 grid grid-cols-1 gap-6 lg:grid-cols-12">
                <RevealOnScroll variant="up" delayMs={40} className="lg:col-span-7">
                  <article className="h-full rounded-2xl border border-[#262626] bg-[#1F1F1F] p-6 lg:p-8">
                    <span className="font-mono-data text-xs font-semibold text-[#9EFF00]">
                      {ARCHITECTURE_LAYERS[0].num} · {ARCHITECTURE_LAYERS[0].layer.toUpperCase()}
                    </span>
                    <h3 className="mt-3 text-2xl font-semibold tracking-[-0.02em] text-white">
                      {ARCHITECTURE_LAYERS[0].title}
                    </h3>
                    <p className="mt-3 text-sm leading-relaxed text-[#E6E6E6]">
                      {ARCHITECTURE_LAYERS[0].summary}
                    </p>
                    <div className="mt-6 flex flex-wrap gap-2 border-t border-[#262626] pt-5">
                      {ARCHITECTURE_LAYERS[0].tags.map((tag) => (
                        <span
                          key={tag}
                          className="rounded-md border border-[#333333] bg-[#262626] px-2.5 py-1 font-mono-data text-xs font-medium text-[#E6E6E6]"
                        >
                          {tag}
                        </span>
                      ))}
                    </div>
                  </article>
                </RevealOnScroll>

                <RevealOnScroll variant="up" delayMs={120} className="lg:col-span-5">
                  <article className="flex h-full flex-col justify-between rounded-2xl border border-[#333333] bg-[#141414] p-6 lg:p-8">
                    <div>
                      <span className="font-mono-data text-xs font-semibold text-[#9EFF00]">
                        {ARCHITECTURE_LAYERS[1].num} · {ARCHITECTURE_LAYERS[1].layer.toUpperCase()}
                      </span>
                      <h3 className="mt-3 text-2xl font-semibold tracking-[-0.02em] text-white">
                        {ARCHITECTURE_LAYERS[1].title}
                      </h3>
                      <p className="mt-3 text-sm leading-relaxed text-[#98989A]">
                        {ARCHITECTURE_LAYERS[1].summary}
                      </p>
                    </div>
                    <div className="mt-6 rounded-xl border border-[#262626] bg-[#191919] p-4 font-mono-data text-xs text-[#E6E6E6]">
                      <p className="text-[#9EFF00]">floor_price = hpp_per_kg * 1.05</p>
                      <p className="mt-1">bundle_profit = Rp15.000 - (Rp11.000 * 0.5 + Rp6.000)</p>
                      <p className="mt-1 font-semibold text-white">
                        =&gt; +Rp3.500 / paket (Margin Aman)
                      </p>
                    </div>
                  </article>
                </RevealOnScroll>
              </div>

              <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-12">
                {ARCHITECTURE_LAYERS.slice(2).map((item, idx) => (
                  <RevealOnScroll key={item.num} delayMs={idx * 90} className="lg:col-span-4">
                    <article className="h-full rounded-2xl border border-[#262626] bg-[#1F1F1F] p-6">
                      <span className="font-mono-data text-xs font-semibold text-[#9EFF00]">
                        {item.num} · {item.layer.toUpperCase()}
                      </span>
                      <h3 className="mt-3 text-lg font-semibold tracking-[-0.015em] text-white">
                        {item.title}
                      </h3>
                      <p className="mt-2.5 text-sm leading-relaxed text-[#98989A]">{item.summary}</p>
                      <div className="mt-5 flex flex-wrap gap-1.5">
                        {item.tags.map((tag) => (
                          <span
                            key={tag}
                            className="rounded border border-[#333333] bg-[#262626] px-2 py-1 font-mono-data text-[11px] font-medium text-[#E6E6E6]"
                          >
                            {tag}
                          </span>
                        ))}
                      </div>
                    </article>
                  </RevealOnScroll>
                ))}
              </div>

              {/* End-to-End 5-Step Pipeline */}
              <RevealOnScroll variant="scale" delayMs={80} className="mt-10">
                <div className="rounded-2xl border border-[#262626] bg-[#1F1F1F] p-6 lg:p-8">
                  <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#262626] pb-4">
                    <div>
                      <p className="font-mono-data text-xs font-semibold text-[#9EFF00]">
                        ALUR KERJA END-TO-END
                      </p>
                      <h3 className="mt-1 text-xl font-bold text-white">
                        Dari sinyal input hingga perubahan etalase real-time
                      </h3>
                    </div>
                    <Link
                      href="/dashboard"
                      className="btn-tactile inline-flex min-h-[40px] items-center rounded-lg bg-[#9EFF00] px-4 py-2 text-xs font-semibold text-[#191919] hover:bg-[#B1FF33]"
                    >
                      Jalankan Alur di Command Center
                    </Link>
                  </div>

                  <ol className="mt-6 grid grid-cols-1 gap-4 md:grid-cols-5">
                    {E2E_STEPS.map((item, idx) => (
                      <li key={item.step}>
                        <RevealOnScroll delayMs={idx * 65} className="h-full">
                          <div className="h-full rounded-xl border border-[#262626] bg-[#191919] p-4">
                            <span className="font-mono-data text-xs font-semibold text-[#9EFF00]">
                              TAHAP {item.step}
                            </span>
                            <p className="mt-1.5 text-sm font-semibold text-white">{item.title}</p>
                            <p className="mt-1 text-xs leading-relaxed text-[#98989A]">
                              {item.detail}
                            </p>
                          </div>
                        </RevealOnScroll>
                      </li>
                    ))}
                  </ol>
                </div>
              </RevealOnScroll>
            </div>
          </section>

          {/* SECTION 03 / IMPACT */}
          <section id="impact" className="bg-[#141414] py-16 lg:py-22">
            <div className="mx-auto max-w-[1280px] px-5 lg:px-8">
              <RevealOnScroll>
                <div className="flex flex-col justify-between gap-4 border-b border-[#262626] pb-6 md:flex-row md:items-end">
                  <div>
                    <p className="font-mono-data text-xs font-semibold text-[#9EFF00]">
                      03 / IMPACT
                    </p>
                    <h2 className="mt-2 text-3xl font-bold tracking-[-0.025em] text-white">
                      Dampak nyata di lantai operasional toko segar
                    </h2>
                  </div>
                  <p className="max-w-md text-sm text-[#98989A]">
                    Perbandingan operasional antara pencatatan manual dan alur Command Center RAKSA pada dataset pilot.
                  </p>
                </div>
              </RevealOnScroll>

              <div className="mt-8 grid grid-cols-1 divide-y divide-[#262626] border-b border-[#262626] md:grid-cols-3 md:divide-x md:divide-y-0">
                <RevealOnScroll delayMs={0} className="py-6 md:pr-8">
                  <p className="font-mono-data text-xs font-semibold text-[#C5FF66]">
                    DETEKSI PENYUSUTAN
                  </p>
                  <h3 className="mt-2 text-lg font-semibold text-white">
                    Tindakan sebelum buah tak layak jual
                  </h3>
                  <p className="mt-2 text-sm leading-relaxed text-[#98989A]">
                    Pemindaian Vision dan sinyal panas ruang pendingin memicu Mode REM lebih dini ketika produk masih
                    segar diolah menjadi paket masak.
                  </p>
                </RevealOnScroll>
                <RevealOnScroll delayMs={100} className="py-6 md:px-8">
                  <p className="font-mono-data text-xs font-semibold text-[#C5FF66]">
                    DISIPLIN MARGIN
                  </p>
                  <h3 className="mt-2 text-lg font-semibold text-white">
                    Diskon selalu terkunci di atas HPP
                  </h3>
                  <p className="mt-2 text-sm leading-relaxed text-[#98989A]">
                    Python Quant Engine memverifikasi floor margin dan laba bundling sebelum pemilik menyetujui
                    perubahan harga ke etalase live.
                  </p>
                </RevealOnScroll>
                <RevealOnScroll delayMs={200} className="py-6 md:pl-8">
                  <p className="font-mono-data text-xs font-semibold text-[#C5FF66]">
                    PASOKAN LOKAL
                  </p>
                  <h3 className="mt-2 text-lg font-semibold text-white">
                    Pemasok Bogor &amp; Cianjur terukur
                  </h3>
                  <p className="mt-2 text-sm leading-relaxed text-[#98989A]">
                    Saat stok segar menipis, Mode GAS memeringkat petani lokal berdasarkan jarak, harga, dan ketepatan
                    kirim lalu menerbitkan PO PDF siap kirim.
                  </p>
                </RevealOnScroll>
              </div>

              {/* Direct Launch CTA Band */}
              <RevealOnScroll variant="scale" delayMs={80} className="mt-14">
                <div className="flex flex-col items-start justify-between gap-6 rounded-2xl border border-[#262626] bg-[#1F1F1F] p-8 md:flex-row md:items-center lg:p-10">
                  <div>
                    <h2 className="text-2xl font-bold tracking-[-0.02em] text-white sm:text-3xl">
                      Buka RAKSA Command Center sekarang
                    </h2>
                    <p className="mt-2 max-w-xl text-sm leading-relaxed text-[#98989A]">
                      Tanpa login. Langsung terisi dataset pilot Toko Tani Mandiri lengkap dengan Vision Bounding Box,
                      Simulator IoT, Agen LangGraph SSE, HITL Gate, PO PDF, dan Etalase Live.
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-3">
                    <Link
                      href="/dashboard"
                      className="btn-tactile inline-flex min-h-[46px] shrink-0 items-center justify-center rounded-lg bg-[#9EFF00] px-6 py-3 text-sm font-semibold text-[#191919] hover:bg-[#B1FF33]"
                    >
                      Open Command Center
                    </Link>
                    <Link
                      href="/beranda"
                      className="btn-tactile inline-flex min-h-[46px] shrink-0 items-center justify-center rounded-lg border border-[#333333] bg-[#262626] px-5 py-3 text-sm font-medium text-[#E6E6E6] hover:border-[#4C4C4D] hover:text-white"
                    >
                      Buka Beranda
                    </Link>
                  </div>
                </div>
              </RevealOnScroll>
            </div>
          </section>
        </main>

        {/* Minimal Footer */}
        <footer className="border-t border-[#262626] bg-[#191919] py-6">
          <div className="mx-auto flex max-w-[1280px] flex-col items-center justify-between gap-4 px-5 text-xs text-[#98989A] sm:flex-row lg:px-8">
            <div className="flex items-center gap-3">
              <RaksaLogo dark />
              <span>Smart Fresh-Produce Vision, IoT Telemetry &amp; Agentic Pricing Co-Pilot</span>
            </div>
            <div className="flex flex-wrap items-center justify-center gap-6">
              <Link href="/beranda" className="hover:text-white">
                Beranda
              </Link>
              <Link href="/dashboard" className="font-semibold text-white hover:text-[#9EFF00]">
                Command Center
              </Link>
              <a href="#platform" className="hover:text-white">
                Platform
              </a>
              <a href="#technology" className="hover:text-white">
                Architecture
              </a>
              <a href="#impact" className="hover:text-white">
                Impact
              </a>
              <button
                type="button"
                onClick={replayIntro}
                className="font-medium text-[#C5FF66] transition-colors hover:text-[#9EFF00]"
              >
                Putar Ulang Intro
              </button>
            </div>
          </div>
        </footer>
      </div>
    </div>
  );
}
