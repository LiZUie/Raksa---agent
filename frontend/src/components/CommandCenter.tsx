'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import {
  ArrowRight,
  BookOpen,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  Cpu,
  Database,
  ExternalLink,
  FileText,
  Home,
  Layers,
  LayoutDashboard,
  MapPin,
  Menu,
  RefreshCw,
  ScanLine,
  Store,
  Thermometer,
  UploadCloud,
  X,
  Zap,
} from 'lucide-react';
import {
  calculateDecayMultiplier,
  computeRemProposal,
  formatIdr,
  recalibrateProductWithTelemetry,
  routeAgentMode,
} from '@/lib/quant-engine';
import { ProduceBanner, ProduceThumb, RaksaLogo } from './RaksaBrand';
import { DomicileWeatherPicker } from './DomicileWeatherPicker';
import { ThemeToggle } from './ThemeToggle';
import { VisionCanvasScanner } from './VisionCanvasScanner';
import { AgentHitlPanel } from './AgentHitlPanel';
import { StorefrontLive } from './StorefrontLive';
import { MonitoringCharts } from './MonitoringCharts';
import { AuditTrailPanel } from './AuditTrailPanel';
import type {
  AgentRun,
  AuditLogEntry,
  IotReading,
  Product,
  TraceStep,
  VisionScanResult,
  WeatherSnapshot,
} from '@/lib/types';

type SidebarSection = 'overview' | 'vision' | 'iot' | 'agent' | 'storefront' | 'audit' | 'import';
type TopInputTab = 'vision' | 'iot' | 'import';
type RightTab = 'storefront' | 'audit';
type WatchlistTab = 'batches' | 'chillers' | 'activity';

function priorityScore(p: Product): number {
  if (p.status === 'KRITIS') return 100;
  if (p.status === 'MULAI_LAYU') return 80;
  if (p.stock_kg <= p.min_stock_kg) return 60;
  if (p.remaining_days <= 2.5) return 45;
  return 10;
}

const SECTION_META: Record<SidebarSection, { title: string; subtitle: string }> = {
  overview: {
    title: 'Command Center',
    subtitle: 'Ringkasan kesegaran stok, kondisi ruang dingin, persetujuan harga, dan etalase toko.',
  },
  vision: {
    title: 'Pemindai Kesegaran',
    subtitle: 'Inspeksi visual dan skor kesegaran komoditas dari foto atau kamera penerimaan.',
  },
  iot: {
    title: 'Ruang Dingin',
    subtitle: 'Pemantauan suhu chiller real-time dan estimasi daya simpan komoditas.',
  },
  agent: {
    title: 'Asisten Harga',
    subtitle: 'Rekomendasi diskon aman margin, paket hemat, dan pengadaan pemasok.',
  },
  storefront: {
    title: 'Toko Live',
    subtitle: 'Etalase Toko Tani Mandiri yang tersinkron otomatis setelah persetujuan.',
  },
  audit: {
    title: 'Riwayat & PO PDF',
    subtitle: 'Rekam jejak operasional, unduhan surat pesanan resmi, dan ekspor CSV.',
  },
  import: {
    title: 'Import Data Stok',
    subtitle: 'Sinkronisasi daftar stok harian melalui Google Sheets atau salinan CSV.',
  },
};

export function CommandCenter() {
  const [products, setProducts] = useState<Product[]>([]);
  const [telemetry, setTelemetry] = useState<IotReading[]>([]);
  const [weather, setWeather] = useState<WeatherSnapshot | null>(null);
  const [auditLogs, setAuditLogs] = useState<AuditLogEntry[]>([]);
  const [latestScan, setLatestScan] = useState<VisionScanResult | null>(null);
  const [activeRun, setActiveRun] = useState<AgentRun | null>(null);
  const [liveTrace, setLiveTrace] = useState<TraceStep[]>([]);

  const [activeView, setActiveView] = useState<SidebarSection>('overview');
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  const [selectedProductId, setSelectedProductId] = useState<string>('prod-tomat');
  const [topInputTab, setTopInputTab] = useState<TopInputTab>('vision');
  const [rightTab, setRightTab] = useState<RightTab>('storefront');
  const [watchlistTab, setWatchlistTab] = useState<WatchlistTab>('batches');

  const [iotBay, setIotBay] = useState('Chiller B2');
  const [iotTemp, setIotTemp] = useState(5.2);
  const [iotHumidity, setIotHumidity] = useState(88);
  const [simulateRain, setSimulateRain] = useState(false);

  const [csvText, setCsvText] = useState(
    'nama,stok_kg,hpp,harga_jual,tanggal_masuk,umur_simpan_hari,ruang\nTomat Cherry Organik,22,12000,19500,2026-12-26,4,Chiller B2\nBayam Merah Segar,9,10500,17000,2026-12-26,2,Chiller A1\nWortel Lokal Manis,30,9500,15500,2026-12-25,7,Chiller B1'
  );
  const [sheetsUrl, setSheetsUrl] = useState('');

  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [runningAgent, setRunningAgent] = useState(false);
  const [bannerMsg, setBannerMsg] = useState<string | null>(null);
  const [showGuide, setShowGuide] = useState(false);
  const [iotPreviewActive, setIotPreviewActive] = useState(false);

  const agentSectionRef = useRef<HTMLDivElement | null>(null);
  const initialQueryHandledRef = useRef(false);
  const iotDebounceRef = useRef<number | null>(null);
  const iotSeqRef = useRef(0);

  const loadAll = useCallback(async () => {
    try {
      const [storeRes, auditRes] = await Promise.all([
        fetch('/api/storefront/products', { cache: 'no-store' }),
        fetch('/api/audit-logs', { cache: 'no-store' }),
      ]);
      const storeData = await storeRes.json();
      const auditData = await auditRes.json();
      if (storeData.ok) {
        setProducts(storeData.products);
        setTelemetry(storeData.telemetry);
        setWeather(storeData.weather);
        if (storeData.latest_run) setActiveRun(storeData.latest_run);
        if (storeData.latest_scan) setLatestScan(storeData.latest_scan);
      }
      if (auditData.ok) {
        setAuditLogs(auditData.audit_logs);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAll();
    return () => {
      if (iotDebounceRef.current !== null) {
        window.clearTimeout(iotDebounceRef.current);
      }
    };
  }, [loadAll]);

  // Support deep-links from Binance-style landing page: /dashboard?view=vision&product=...&scenario=rem
  useEffect(() => {
    if (loading || initialQueryHandledRef.current || typeof window === 'undefined') return;
    initialQueryHandledRef.current = true;
    const params = new URLSearchParams(window.location.search);
    const viewParam = params.get('view') as SidebarSection | null;
    const productParam = params.get('product');
    const scenarioParam = params.get('scenario');

    const validViews: SidebarSection[] = [
      'overview',
      'vision',
      'iot',
      'agent',
      'storefront',
      'audit',
      'import',
    ];
    if (viewParam && validViews.includes(viewParam)) {
      setActiveView(viewParam);
    }
    if (productParam) {
      setSelectedProductId(productParam);
    }
    if (scenarioParam === 'rem') {
      void runScenarioRem();
    } else if (scenarioParam === 'gas') {
      void runScenarioGas();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loading]);

  // Real-time optimistic projection while dragging IoT sliders, synced cleanly with /api/iot/telemetry
  const displayProducts = useMemo(() => {
    if (!iotPreviewActive) return products;
    return products.map((p) => {
      if (p.category === 'Paket Hemat') return p;
      const shouldUpdate =
        p.bay === iotBay || iotTemp >= 28 || iotHumidity <= 60 || iotHumidity >= 96;
      if (!shouldUpdate) return p;
      return recalibrateProductWithTelemetry(p, iotTemp, iotHumidity);
    });
  }, [products, iotPreviewActive, iotBay, iotTemp, iotHumidity]);

  const displayTelemetry = useMemo(() => {
    if (!iotPreviewActive) return telemetry;
    const livePoint: IotReading = {
      id: 'iot-live-preview',
      bay: iotBay,
      temperature_c: Number(iotTemp.toFixed(1)),
      humidity_pct: Math.round(iotHumidity),
      weather_condition: simulateRain ? 'Hujan' : weather?.condition || 'Cerah Berawan',
      weather_rain_mm: simulateRain ? 12.4 : weather?.precipitation_mm || 0,
      decay_multiplier: calculateDecayMultiplier(iotTemp, iotHumidity),
      recorded_at: new Date().toISOString(),
    };
    return [...telemetry, livePoint].slice(-18);
  }, [telemetry, iotPreviewActive, iotBay, iotTemp, iotHumidity, simulateRain, weather]);

  const prioritizedBatches = useMemo(() => {
    return [...displayProducts]
      .filter((p) => p.category !== 'Paket Hemat')
      .sort((a, b) => priorityScore(b) - priorityScore(a) || a.remaining_days - b.remaining_days);
  }, [displayProducts]);

  const totalAtRiskValue = useMemo(() => {
    return prioritizedBatches.reduce((sum, p) => {
      const riskFactor = p.status === 'KRITIS' ? 1 : p.status === 'MULAI_LAYU' ? 0.65 : 0.12;
      return sum + Math.round(p.stock_kg * p.hpp_per_kg * riskFactor);
    }, 0);
  }, [prioritizedBatches]);

  const totalInventoryValue = useMemo(() => {
    return prioritizedBatches.reduce((sum, p) => sum + Math.round(p.stock_kg * p.hpp_per_kg), 0);
  }, [prioritizedBatches]);

  const avgFreshnessScore = useMemo(() => {
    if (prioritizedBatches.length === 0) return 0;
    const total = prioritizedBatches.reduce((sum, p) => sum + p.freshness_score, 0);
    return Math.round(total / prioritizedBatches.length);
  }, [prioritizedBatches]);

  async function refreshAudit() {
    const res = await fetch('/api/audit-logs', { cache: 'no-store' });
    const data = await res.json();
    if (data.ok) setAuditLogs(data.audit_logs);
  }

  async function pushIotTelemetry(override?: {
    temp?: number;
    rh?: number;
    bay?: string;
    forceRain?: boolean;
    targetProductId?: string;
    silent?: boolean;
  }) {
    const seq = ++iotSeqRef.current;
    if (!override?.silent) setBusy(true);
    try {
      const tempVal = override?.temp ?? iotTemp;
      const rhVal = override?.rh ?? iotHumidity;
      const bayVal = override?.bay ?? iotBay;
      const rainVal = override?.forceRain ?? simulateRain;

      const res = await fetch('/api/iot/telemetry', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          bay: bayVal,
          temperature_c: tempVal,
          humidity_pct: rhVal,
          force_rain: rainVal,
          target_product_id: override?.targetProductId,
        }),
      });
      const data = await res.json();
      if (data.ok && seq === iotSeqRef.current) {
        setProducts(data.products);
        setTelemetry(data.telemetry);
        setWeather(data.weather);
        setIotPreviewActive(false);
        if (!override?.silent) {
          setBannerMsg(
            `Telemetri ${bayVal} diperbarui: ${tempVal.toFixed(1)}°C · ${rhVal}% RH (laju susut ${data.reading.decay_multiplier}x).`
          );
        }
        await refreshAudit();
      }
    } finally {
      if (!override?.silent) setBusy(false);
    }
  }

  function previewIotValues(next: {
    temp: number;
    rh: number;
    bay: string;
    forceRain: boolean;
  }) {
    setIotTemp(next.temp);
    setIotHumidity(next.rh);
    setIotBay(next.bay);
    setSimulateRain(next.forceRain);
    setIotPreviewActive(true);
  }

  async function runAnalysisFromIot() {
    if (iotPreviewActive) {
      await pushIotTelemetry({
        temp: iotTemp,
        rh: iotHumidity,
        bay: iotBay,
        forceRain: simulateRain,
        silent: true,
      });
    }
    const bayProduct =
      products.find((p) => p.bay === iotBay && p.category !== 'Paket Hemat') ||
      products.find((p) => p.id === selectedProductId) ||
      products[0];
    const targetId = bayProduct?.id || selectedProductId;
    if (activeView === 'iot') {
      setActiveView('agent');
    }
    await startAgentSse(targetId);
  }

  async function startAgentSse(productIdOverride?: string) {
    const targetId = productIdOverride || selectedProductId;
    setSelectedProductId(targetId);
    setRunningAgent(true);
    setLiveTrace([]);

    try {
      const res = await fetch('/api/agent/run', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ product_id: targetId }),
      });
      if (!res.body) return;
      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const events = buffer.split('\n\n');
        buffer = events.pop() || '';

        for (const raw of events) {
          const lines = raw.split('\n');
          const eventName = lines.find((l) => l.startsWith('event:'))?.slice(6).trim();
          const dataLine = lines.find((l) => l.startsWith('data:'))?.slice(5).trim();
          if (!dataLine) continue;

          if (eventName === 'step') {
            const stepObj = JSON.parse(dataLine) as TraceStep;
            setLiveTrace((prev) => [...prev, stepObj]);
          } else if (eventName === 'complete') {
            const completedRun = JSON.parse(dataLine) as AgentRun;
            setActiveRun(completedRun);
            await refreshAudit();
          }
        }
      }
    } finally {
      setRunningAgent(false);
    }
  }

  async function runScenarioRem() {
    setBusy(true);
    setMobileNavOpen(false);
    setSelectedProductId('prod-tomat');
    setTopInputTab('vision');
    setIotTemp(32);
    setIotHumidity(78);
    setIotBay('Chiller B2');
    setSimulateRain(false);
    if (activeView !== 'overview' && activeView !== 'agent') {
      setActiveView('overview');
    }
    try {
      const scanRes = await fetch('/api/vision/scan', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ sample_key: 'tomat_layu', product_id: 'prod-tomat' }),
      });
      const scanData = await scanRes.json();
      if (scanData.ok) {
        setLatestScan(scanData.scan);
        setProducts(scanData.products);
      }
      await pushIotTelemetry({
        temp: 32,
        rh: 78,
        bay: 'Chiller B2',
        forceRain: false,
        targetProductId: 'prod-tomat',
      });
      await startAgentSse('prod-tomat');
      setBannerMsg(
        'Simulasi Mode REM aktif: Tomat terdeteksi mulai layu di suhu 32°C. Tinjau rekomendasi lalu tekan Approve jika sesuai.'
      );
      window.setTimeout(() => {
        agentSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      }, 120);
    } finally {
      setBusy(false);
    }
  }

  async function runScenarioGas() {
    setBusy(true);
    setMobileNavOpen(false);
    setSelectedProductId('prod-bayam');
    setTopInputTab('iot');
    setIotTemp(5.0);
    setIotHumidity(90);
    setIotBay('Chiller A1');
    setSimulateRain(true);
    if (activeView !== 'overview' && activeView !== 'agent') {
      setActiveView('overview');
    }
    try {
      await pushIotTelemetry({
        temp: 5.0,
        rh: 90,
        bay: 'Chiller A1',
        forceRain: true,
        targetProductId: 'prod-bayam',
      });
      await startAgentSse('prod-bayam');
      setBannerMsg(
        'Simulasi Mode GAS aktif: Stok bayam menipis saat cuaca hujan. Bandingkan 3 pemasok lokal dan tinjau draf PO.'
      );
      window.setTimeout(() => {
        agentSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      }, 120);
    } finally {
      setBusy(false);
    }
  }

  async function handleDemoReset() {
    setBusy(true);
    try {
      const res = await fetch('/api/inventory/import', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ mode: 'demo' }),
      });
      const data = await res.json();
      if (data.ok) {
        setProducts(data.products);
        setActiveRun(null);
        setLiveTrace([]);
        setLatestScan(null);
        setIotTemp(5.2);
        setIotHumidity(88);
        setSimulateRain(false);
        await loadAll();
        setBannerMsg(data.message);
      }
    } finally {
      setBusy(false);
    }
  }

  async function handleImport(mode: 'csv' | 'sheets') {
    setBusy(true);
    try {
      const res = await fetch('/api/inventory/import', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ mode, csvText, sheetsUrl }),
      });
      const data = await res.json();
      if (data.ok) {
        setProducts(data.products);
        setSelectedProductId(data.products[0]?.id || '');
        setBannerMsg(data.message);
        await refreshAudit();
      } else {
        setBannerMsg(data.error || 'Import gagal.');
      }
    } finally {
      setBusy(false);
    }
  }

  const criticalCount = products.filter((p) => p.status !== 'SEGAR').length;
  const activePromoCount = products.filter((p) => p.promo_active).length;
  const pdfDocCount = auditLogs.filter((l) => Boolean(l.pdf_doc_id)).length;

  const navItems: Array<{
    id: SidebarSection;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    badge?: string | number;
    badgeTone?: 'lime' | 'danger' | 'neutral';
  }> = [
    { id: 'overview', label: 'Overview', icon: LayoutDashboard },
    { id: 'vision', label: 'Vision Scanner', icon: ScanLine },
    { id: 'iot', label: 'IoT & Suhu', icon: Thermometer },
    {
      id: 'agent',
      label: 'AI Agent & HITL',
      icon: Cpu,
      badge: criticalCount > 0 ? criticalCount : undefined,
      badgeTone: criticalCount > 0 ? 'danger' : 'neutral',
    },
    {
      id: 'storefront',
      label: 'Toko Live',
      icon: Store,
      badge: activePromoCount > 0 ? `${activePromoCount} promo` : undefined,
      badgeTone: 'lime',
    },
    {
      id: 'audit',
      label: 'Audit & PO PDF',
      icon: FileText,
      badge: auditLogs.length > 0 ? auditLogs.length : undefined,
      badgeTone: 'neutral',
    },
    { id: 'import', label: 'Import Data', icon: Database },
  ];

  // Reusable IoT Simulator Control Panel (shared between Overview tab & dedicated IoT view)
  const renderIotSimulator = () => (
    <div className="space-y-4">
      <div className="space-y-4 rounded-xl border border-[#262626] bg-[#191919] p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Thermometer className="h-4 w-4 text-[#9EFF00]" aria-hidden="true" />
            <h3 className="text-sm font-semibold text-white">
              Simulator Suhu IoT &amp; Kalibrasi Open-Meteo
            </h3>
          </div>
          <span className="rounded-md border border-[#333333] bg-[#262626] px-2 py-0.5 font-mono-data text-[11px] text-[#C5FF66]">
            Susut {calculateDecayMultiplier(iotTemp, iotHumidity)}x
          </span>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div>
            <label htmlFor="iot-bay-select" className="block text-xs font-medium text-[#E6E6E6]">
              Ruang Penyimpanan
            </label>
            <select
              id="iot-bay-select"
              value={iotBay}
              onChange={(e) => {
                const nextBay = e.target.value;
                setIotBay(nextBay);
                const latestBay = [...displayTelemetry].reverse().find((t) => t.bay === nextBay);
                if (latestBay) {
                  setIotTemp(latestBay.temperature_c);
                  setIotHumidity(latestBay.humidity_pct);
                }
              }}
              className="mt-1.5 h-9 w-full rounded-lg border border-[#333333] bg-[#141414] px-2.5 text-xs text-white focus:border-[#9EFF00]"
            >
              <option value="Chiller B2" className="bg-[#191919]">
                Chiller B2 · Tomat &amp; Paprika
              </option>
              <option value="Chiller A1" className="bg-[#191919]">
                Chiller A1 · Bayam &amp; Selada
              </option>
              <option value="Chiller B1" className="bg-[#191919]">
                Chiller B1 · Wortel
              </option>
            </select>
          </div>

          <div>
            <div className="flex justify-between text-xs">
              <label htmlFor="iot-temp-range" className="font-medium text-[#E6E6E6]">
                Suhu Ruang
              </label>
              <span
                className={`font-mono-data font-bold ${
                  iotTemp >= 30 ? 'text-[#FF5C5C]' : 'text-[#9EFF00]'
                }`}
              >
                {iotTemp.toFixed(1)}°C
              </span>
            </div>
            <input
              id="iot-temp-range"
              type="range"
              min={2}
              max={36}
              step={0.5}
              value={iotTemp}
              onChange={(e) => {
                previewIotValues({
                  temp: Number(e.target.value),
                  rh: iotHumidity,
                  bay: iotBay,
                  forceRain: simulateRain,
                });
              }}
              className="mt-2.5 w-full"
            />
          </div>

          <div>
            <div className="flex justify-between text-xs">
              <label htmlFor="iot-rh-range" className="font-medium text-[#E6E6E6]">
                Kelembapan
              </label>
              <span
                className={`font-mono-data font-bold ${
                  iotHumidity < 65 || iotHumidity > 95
                    ? 'text-[#FF5C5C]'
                    : iotHumidity < 80 || iotHumidity > 93
                    ? 'text-[#F5B942]'
                    : 'text-[#38BDF8]'
                }`}
              >
                {iotHumidity}% RH
              </span>
            </div>
            <input
              id="iot-rh-range"
              type="range"
              min={45}
              max={98}
              step={1}
              value={iotHumidity}
              onChange={(e) => {
                previewIotValues({
                  temp: iotTemp,
                  rh: Number(e.target.value),
                  bay: iotBay,
                  forceRain: simulateRain,
                });
              }}
              className="mt-2.5 w-full"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 pt-1">
          <span className="text-[11px] font-medium text-[#98989A]">Preset Uji:</span>
          <div
            role="group"
            aria-label="Preset simulasi sensor IoT"
            className="inline-flex flex-wrap rounded-lg border border-[#262626] bg-[#141414] p-0.5"
          >
            {[
              {
                id: 'ideal',
                label: 'Normal · 4°C',
                active: iotTemp <= 6 && !simulateRain,
                onClick: () => {
                  previewIotValues({
                    temp: 4.0,
                    rh: 86,
                    bay: iotBay,
                    forceRain: false,
                  });
                },
              },
              {
                id: 'hot',
                label: 'Panas · 32°C',
                active: iotTemp >= 30,
                onClick: () => {
                  previewIotValues({
                    temp: 32.0,
                    rh: 78,
                    bay: 'Chiller B2',
                    forceRain: false,
                  });
                },
              },
              {
                id: 'rain',
                label: 'Hujan · 96% RH',
                active: simulateRain && iotHumidity >= 94,
                onClick: () => {
                  previewIotValues({
                    temp: 5.0,
                    rh: 96,
                    bay: 'Chiller A1',
                    forceRain: true,
                  });
                },
              },
            ].map((preset) => (
              <button
                key={preset.id}
                type="button"
                aria-pressed={preset.active}
                onClick={preset.onClick}
                className={`btn-tactile rounded-md px-3 py-1.5 text-[11px] font-semibold ${
                  preset.active
                    ? 'bg-[#262626] text-[#9EFF00]'
                    : 'text-[#98989A] hover:text-[#E6E6E6]'
                }`}
              >
                {preset.label}
              </button>
            ))}
          </div>
          {iotPreviewActive && (
            <span className="font-mono-data text-[11px] text-[#F5B942]">
              Pratinjau live · klik Kirim Telemetri untuk simpan permanen
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#262626] pt-3">
          <label className="inline-flex items-center gap-2 text-xs font-medium text-[#E6E6E6]">
            <input
              type="checkbox"
              checked={simulateRain}
              onChange={(e) => {
                previewIotValues({
                  temp: iotTemp,
                  rh: iotHumidity,
                  bay: iotBay,
                  forceRain: e.target.checked,
                });
              }}
              className="h-4 w-4 accent-[#9EFF00]"
            />
            Simulasikan kondisi cuaca hujan
          </label>

          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={busy}
              onClick={() => pushIotTelemetry()}
              className={`btn-tactile h-9 rounded-lg border px-3 text-xs font-medium transition-colors disabled:opacity-50 ${
                iotPreviewActive
                  ? 'border-[#9EFF00] bg-[#1D2912] text-[#9EFF00] hover:bg-[#243616]'
                  : 'border-[#333333] bg-[#262626] text-[#E6E6E6] hover:border-[#4C4C4D] hover:text-white'
              }`}
            >
              {busy ? 'Menyimpan...' : 'Kirim Telemetri'}
            </button>
            <button
              type="button"
              disabled={runningAgent}
              onClick={runAnalysisFromIot}
              className="btn-tactile h-9 rounded-lg bg-[#9EFF00] px-3.5 text-xs font-semibold text-[#191919] hover:bg-[#B1FF33] disabled:opacity-50"
            >
              {runningAgent ? 'Menganalisis...' : 'Jalankan Analisis'}
            </button>
          </div>
        </div>
      </div>

      {/* 3 Chiller Bays Even Grid */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        {['Chiller B2', 'Chiller A1', 'Chiller B1'].map((bayName) => {
          const bayItems = displayProducts.filter(
            (p) => p.bay === bayName && p.category !== 'Paket Hemat'
          );
          const latestBayLog = [...displayTelemetry].reverse().find((t) => t.bay === bayName);
          const minScore =
            bayItems.length > 0 ? Math.min(...bayItems.map((p) => p.freshness_score)) : 100;
          const isHot = latestBayLog ? latestBayLog.temperature_c >= 30 : false;
          return (
            <button
              key={bayName}
              type="button"
              onClick={() => {
                setIotBay(bayName);
                if (latestBayLog) {
                  setIotTemp(latestBayLog.temperature_c);
                  setIotHumidity(latestBayLog.humidity_pct);
                }
              }}
              className={`btn-tactile rounded-xl border p-3 text-left ${
                iotBay === bayName
                  ? 'border-[#9EFF00] bg-[#262626]'
                  : 'border-[#262626] bg-[#191919] hover:border-[#333333]'
              }`}
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-white">{bayName}</span>
                <span className="font-mono-data text-[11px] font-medium text-[#C5FF66]">
                  {bayItems.length} SKU
                </span>
              </div>
              <p
                className={`mt-1.5 font-mono-data text-sm font-bold ${
                  isHot ? 'text-[#FF5C5C]' : 'text-white'
                }`}
              >
                {latestBayLog
                  ? `${latestBayLog.temperature_c}°C · ${latestBayLog.humidity_pct}%`
                  : '4.2°C · 86%'}
              </p>
              <p className="mt-0.5 text-[11px] text-[#98989A]">Skor terendah: {minScore}/100</p>
            </button>
          );
        })}
      </div>

      {/* Recent Sensor Telemetry Readings */}
      <div className="rounded-xl border border-[#262626] bg-[#191919] p-3.5">
        <div className="mb-2 flex items-center justify-between">
          <h4 className="text-xs font-semibold text-white">Riwayat Pembacaan Sensor Terkini</h4>
          {weather && (
            <span className="font-mono-data text-[11px] text-[#98989A]">
              {weather.city} · {weather.temperature_c}°C
            </span>
          )}
        </div>
        <div className="divide-y divide-[#262626] text-xs">
          {[...displayTelemetry]
            .reverse()
            .slice(0, 4)
            .map((r) => (
              <div key={r.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                <span className="font-medium text-white">{r.bay}</span>
                <span className="font-mono-data text-[#E6E6E6]">
                  {r.temperature_c}°C · {r.humidity_pct}% RH
                </span>
                <span
                  className={`font-mono-data font-semibold ${
                    r.decay_multiplier >= 1.8 ? 'text-[#FF5C5C]' : 'text-[#9EFF00]'
                  }`}
                >
                  Susut {r.decay_multiplier}x
                </span>
              </div>
            ))}
        </div>
      </div>
    </div>
  );

  // Reusable CSV / Google Sheets Importer
  const renderImportPanel = () => (
    <div className="space-y-4">
      <div className="space-y-2">
        <label htmlFor="sheets-url-input" className="block text-xs font-medium text-[#E6E6E6]">
          Tautan Google Sheets (CSV Publik)
        </label>
        <div className="flex flex-col gap-2 sm:flex-row">
          <input
            id="sheets-url-input"
            type="url"
            value={sheetsUrl}
            onChange={(e) => setSheetsUrl(e.target.value)}
            placeholder="https://docs.google.com/spreadsheets/d/..."
            className="h-9 flex-1 rounded-lg border border-[#333333] bg-[#141414] px-3 text-xs text-white placeholder:text-[#656567] focus:border-[#9EFF00]"
          />
          <button
            type="button"
            disabled={busy || !sheetsUrl.trim()}
            onClick={() => handleImport('sheets')}
            className="btn-tactile inline-flex h-9 items-center justify-center gap-1.5 rounded-lg border border-[#333333] bg-[#262626] px-3.5 text-xs font-semibold text-[#9EFF00] hover:border-[#4C4C4D] disabled:opacity-40"
          >
            <UploadCloud className="h-3.5 w-3.5" aria-hidden="true" />
            Tarik Sheets
          </button>
        </div>
      </div>

      <div className="space-y-2">
        <label htmlFor="csv-textarea" className="block text-xs font-medium text-[#E6E6E6]">
          Atau tempel isi CSV langsung
        </label>
        <textarea
          id="csv-textarea"
          rows={5}
          value={csvText}
          onChange={(e) => setCsvText(e.target.value)}
          className="w-full rounded-lg border border-[#333333] bg-[#141414] p-3 font-mono-data text-xs text-[#E6E6E6] focus:border-[#9EFF00]"
        />
        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
          <button
            type="button"
            disabled={busy}
            onClick={() => handleImport('csv')}
            className="btn-tactile inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#9EFF00] px-4 text-xs font-semibold text-[#191919] hover:bg-[#B1FF33] disabled:opacity-50"
          >
            <Database className="h-3.5 w-3.5" aria-hidden="true" />
            Impor CSV ke Command Center
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={handleDemoReset}
            className="text-xs font-medium text-[#C5FF66] underline underline-offset-4 hover:text-[#9EFF00]"
          >
            Reset Data Awal
          </button>
        </div>
      </div>
    </div>
  );

  // Reusable Active Stock Table
  const renderStockTable = () => (
    <div className="overflow-x-auto rounded-xl border border-[#262626] bg-[#191919] p-4">
      <div className="mb-3 flex items-center justify-between">
        <h3 className="text-xs font-semibold text-white">
          Tabel Stok Aktif ({products.length} item)
        </h3>
        <span className="font-mono-data text-[11px] text-[#98989A]">HPP vs Harga Jual</span>
      </div>
      <table className="w-full text-left text-xs">
        <thead>
          <tr className="border-b border-[#262626] font-mono-data text-[11px] text-[#98989A]">
            <th className="pb-2 pr-2 font-medium">Komoditas</th>
            <th className="pb-2 pr-2 text-right font-medium">Stok</th>
            <th className="pb-2 pr-2 text-right font-medium">HPP</th>
            <th className="pb-2 pr-2 text-right font-medium">Harga Aktif</th>
            <th className="pb-2 text-right font-medium">Status</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-[#262626]">
          {products.slice(0, 8).map((p) => (
            <tr key={p.id} className="hover:bg-[#222222]">
              <td className="py-2 pr-2 font-medium text-white">{p.name}</td>
              <td className="py-2 pr-2 text-right font-mono-data text-[#E6E6E6]">
                {p.stock_kg} kg
              </td>
              <td className="py-2 pr-2 text-right font-mono-data text-[#98989A]">
                {formatIdr(p.hpp_per_kg)}
              </td>
              <td className="py-2 pr-2 text-right font-mono-data font-semibold text-white">
                {formatIdr(p.active_price)}
              </td>
              <td className="py-2 text-right font-mono-data text-[11px] font-semibold">
                <span
                  className={
                    p.status === 'KRITIS'
                      ? 'text-[#FF5C5C]'
                      : p.status === 'MULAI_LAYU'
                      ? 'text-[#F5B942]'
                      : 'text-[#9EFF00]'
                  }
                >
                  {p.status}
                </span>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );

  // Selected batch computed profile & safe margin preview (keeps split panels richly informative)
  const selectedBatch = useMemo(
    () =>
      prioritizedBatches.find((p) => p.id === selectedProductId) || prioritizedBatches[0] || null,
    [prioritizedBatches, selectedProductId]
  );

  const selectedBatchAnalysis = useMemo(() => {
    if (!selectedBatch) return null;
    const rem = computeRemProposal(selectedBatch);
    const mode = routeAgentMode(
      selectedBatch,
      simulateRain || Boolean(weather && weather.precipitation_mm > 0)
    );
    return { rem, mode };
  }, [selectedBatch, simulateRain, weather]);

  const visionLogs = useMemo(() => {
    const onlyVision = auditLogs.filter((l) => l.event_type === 'VISION_SCAN');
    return (onlyVision.length > 0 ? onlyVision : auditLogs).slice(0, 4);
  }, [auditLogs]);

  const freshCount = prioritizedBatches.filter((p) => p.status === 'SEGAR').length;
  const wiltingCount = prioritizedBatches.filter((p) => p.status === 'MULAI_LAYU').length;
  const severeCount = prioritizedBatches.filter((p) => p.status === 'KRITIS').length;

  const renderSelectedBatchMarginCard = () => {
    if (!selectedBatch || !selectedBatchAnalysis) return null;
    const { rem, mode } = selectedBatchAnalysis;
    const modeLabel =
      mode === 'MODE_REM'
        ? 'Mode REM · Penyelamatan'
        : mode === 'MODE_GAS'
        ? 'Mode GAS · Pengadaan'
        : 'Normal · Stabil';
    const modeTone =
      mode === 'MODE_REM'
        ? 'text-[#FF5C5C] border-[#FF5C5C]/25 bg-[#2E1616]'
        : mode === 'MODE_GAS'
        ? 'text-[#9EFF00] border-[#9EFF00]/25 bg-[#1D2912]'
        : 'text-[#C5FF66] border-[#333333] bg-[#262626]';

    return (
      <div className="space-y-4 rounded-2xl border border-[#262626] bg-[#1F1F1F] p-5">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#262626] pb-3">
          <div>
            <h3 className="text-sm font-semibold text-white">
              Proyeksi Margin &amp; Strategi · {selectedBatch.name}
            </h3>
            <p className="mt-0.5 text-xs text-[#98989A]">
              Perhitungan batas aman harga otomatis sebelum eksekusi persetujuan.
            </p>
          </div>
          <span
            className={`rounded-md border px-2.5 py-1 font-mono-data text-[10.5px] font-semibold ${modeTone}`}
          >
            {modeLabel}
          </span>
        </div>

        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div className="rounded-xl border border-[#262626] bg-[#191919] p-3">
            <span className="block text-[11px] text-[#98989A]">HPP / Modal</span>
            <span className="mt-1 block font-mono-data text-sm font-bold text-white">
              {formatIdr(selectedBatch.hpp_per_kg)}
            </span>
          </div>
          <div className="rounded-xl border border-[#262626] bg-[#191919] p-3">
            <span className="block text-[11px] text-[#98989A]">Batas Floor Aman</span>
            <span className="mt-1 block font-mono-data text-sm font-bold text-[#C5FF66]">
              {formatIdr(rem.floor_price_per_kg)}
            </span>
          </div>
          <div className="rounded-xl border border-[#262626] bg-[#191919] p-3">
            <span className="block text-[11px] text-[#98989A]">Diskon Aman Maks.</span>
            <span className="mt-1 block font-mono-data text-sm font-bold text-[#9EFF00]">
              {rem.max_safe_discount_pct}%
            </span>
          </div>
          <div className="rounded-xl border border-[#262626] bg-[#191919] p-3">
            <span className="block text-[11px] text-[#98989A]">Nilai Risiko Susut</span>
            <span className="mt-1 block font-mono-data text-sm font-bold text-[#FF5C5C]">
              {formatIdr(rem.loss_if_ignored)}
            </span>
          </div>
        </div>

        <div className="rounded-xl border border-[#262626] bg-[#191919] p-3.5">
          <div className="mb-2 flex items-center justify-between">
            <span className="text-xs font-semibold text-white">Aktivitas Keputusan Terakhir</span>
            <button
              type="button"
              onClick={() => setActiveView('audit')}
              className="text-[11px] font-medium text-[#C5FF66] hover:text-[#9EFF00]"
            >
              Lihat Semua →
            </button>
          </div>
          {auditLogs.length === 0 ? (
            <p className="text-xs text-[#98989A]">
              Belum ada eksekusi tercatat. Pilih batch dan tekan Analisis untuk memulai.
            </p>
          ) : (
            <div className="divide-y divide-[#262626]">
              {auditLogs.slice(0, 3).map((entry) => (
                <div key={entry.id} className="flex items-center justify-between gap-3 py-2 text-xs">
                  <span className="truncate text-[#E6E6E6]">{entry.summary}</span>
                  <span className="shrink-0 font-mono-data text-[10.5px] text-[#656567]">
                    {new Date(entry.timestamp).toLocaleTimeString('id-ID', {
                      hour: '2-digit',
                      minute: '2-digit',
                    })}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    );
  };

  // Reusable Priority Batch Selector: Top Visual Image + Bottom Structured Explanation
  const renderPriorityBatches = (compact = false) => {
    return (
      <div className={compact ? 'divide-y divide-[#262626]' : 'space-y-3'}>
        {prioritizedBatches.map((item) => {
          const isSelected = item.id === selectedProductId;
          const isLowStock = item.stock_kg <= item.min_stock_kg;
          const statusLabel =
            item.status === 'KRITIS'
              ? 'Kritis'
              : item.status === 'MULAI_LAYU'
              ? 'Mulai Layu'
              : isLowStock
              ? 'Stok Tipis'
              : 'Segar';
          const statusColor =
            item.status === 'KRITIS'
              ? 'text-[#FF5C5C]'
              : item.status === 'MULAI_LAYU' || isLowStock
              ? 'text-[#F5B942]'
              : 'text-[#9EFF00]';
          const dotColor =
            item.status === 'KRITIS'
              ? 'bg-[#FF5C5C]'
              : item.status === 'MULAI_LAYU' || isLowStock
              ? 'bg-[#F5B942]'
              : 'bg-[#9EFF00]';
          const conditionNote =
            item.status === 'KRITIS'
              ? `Kesegaran kritis — disarankan segera promo penyelamatan atau paket hemat.`
              : item.status === 'MULAI_LAYU'
              ? `Mulai layu dengan sisa daya simpan ${item.remaining_days} hari; pantau diskon aman margin.`
              : isLowStock
              ? `Stok ${item.stock_kg} kg berada di bawah batas minimal ${item.min_stock_kg} kg; siap pengadaan ulang.`
              : `Kondisi segar stabil di ${item.bay} dengan estimasi daya simpan ${item.remaining_days} hari.`;

          if (compact) {
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setSelectedProductId(item.id)}
                className={`flex w-full items-center justify-between gap-3 px-2.5 py-2.5 text-left transition-colors ${
                  isSelected
                    ? 'rounded-lg bg-[#262626] ring-1 ring-[#333333]'
                    : 'hover:rounded-lg hover:bg-[#242424]/70'
                }`}
              >
                <div className="flex min-w-0 items-center gap-3">
                  <ProduceThumb kind={item.image_key} size={34} />
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="truncate text-sm font-semibold text-white">{item.name}</span>
                      <span className="hidden font-mono-data text-[11px] text-[#656567] sm:inline">
                        {item.batch_code}
                      </span>
                    </div>
                    <span className="font-mono-data text-[11px] text-[#98989A]">
                      {item.stock_kg} kg · {item.bay} · sisa {item.remaining_days} hr
                    </span>
                  </div>
                </div>

                <div className="flex shrink-0 items-center gap-5 tabular-nums">
                  <div className="hidden text-right sm:block">
                    <span className="block font-mono-data text-sm font-semibold text-white">
                      {formatIdr(item.active_price)}
                    </span>
                    <span className="block font-mono-data text-[10.5px] text-[#656567]">
                      HPP {formatIdr(item.hpp_per_kg)}
                    </span>
                  </div>
                  <div className="w-24 text-right">
                    <span className={`block font-mono-data text-sm font-semibold ${statusColor}`}>
                      {item.freshness_score}/100
                    </span>
                    <span className="inline-flex items-center justify-end gap-1.5 text-[11px] text-[#98989A]">
                      <span aria-hidden="true" className={`h-1.5 w-1.5 rounded-full ${dotColor}`} />
                      {statusLabel}
                    </span>
                  </div>
                </div>
              </button>
            );
          }

          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setSelectedProductId(item.id)}
              className={`btn-tactile block w-full overflow-hidden rounded-xl border text-left transition-colors ${
                isSelected
                  ? 'border-[#9EFF00] bg-[#242424]'
                  : 'border-[#262626] bg-[#191919] hover:border-[#3A3A3A] hover:bg-[#202020]'
              }`}
            >
              {/* TOP ZONE: GAMBAR PRODUK */}
              <div className="relative h-[84px] w-full overflow-hidden border-b border-[#262626] bg-[#141414]">
                <ProduceBanner kind={item.image_key} />
                <div className="absolute inset-x-0 bottom-0 h-8 bg-gradient-to-t from-[#191919]/90 to-transparent" />

                <span className="absolute top-2.5 left-2.5 rounded-md border border-[#333333] bg-[#141414]/85 px-2 py-0.5 font-mono-data text-[10px] font-medium text-[#E6E6E6] backdrop-blur-sm">
                  {item.batch_code} · {item.bay}
                </span>

                <span
                  className={`absolute top-2.5 right-2.5 inline-flex items-center gap-1.5 rounded-md border border-[#333333] bg-[#141414]/88 px-2 py-0.5 font-mono-data text-[11px] font-semibold backdrop-blur-sm ${statusColor}`}
                >
                  <span aria-hidden="true" className={`h-1.5 w-1.5 rounded-full ${dotColor}`} />
                  {item.freshness_score}% · {statusLabel}
                </span>
              </div>

              {/* BOTTOM ZONE: PENJELASAN */}
              <div className="space-y-2 p-3.5">
                <div className="flex items-baseline justify-between gap-2">
                  <p className="truncate text-sm font-semibold text-white">{item.name}</p>
                  <span className="shrink-0 font-mono-data text-xs font-semibold text-[#C5FF66]">
                    {formatIdr(item.active_price)}/kg
                  </span>
                </div>

                <p className="text-xs leading-relaxed text-[#98989A]">{conditionNote}</p>

                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-[#262626] pt-2 font-mono-data text-[11px] text-[#98989A]">
                  <span>
                    Stok: <strong className="text-[#E6E6E6]">{item.stock_kg} kg</strong>
                  </span>
                  <span>
                    Sisa: <strong className="text-[#E6E6E6]">{item.remaining_days} hr</strong>
                  </span>
                  <span>
                    HPP: <strong className="text-[#E6E6E6]">{formatIdr(item.hpp_per_kg)}</strong>
                  </span>
                </div>
              </div>
            </button>
          );
        })}
      </div>
    );
  };

  // Sidebar Navigation Rail (Reference 3: Cloudcash layout + Reference 2: Figma Dark Palette)
  const renderSidebarContent = () => (
    <div className="flex h-full flex-col justify-between bg-[#141414]">
      <div>
        {/* Brand Header */}
        <div className="flex h-16 items-center border-b border-[#262626] px-5">
          <Link
            href="/"
            onClick={() => setMobileNavOpen(false)}
            aria-label="Kembali ke Beranda RAKSA"
          >
            <RaksaLogo dark />
          </Link>
        </div>

        {/* Main Workspace Nav */}
        <nav aria-label="Navigasi sidebar utama" className="px-3 py-5">
          <p className="mb-2.5 px-3 font-mono-data text-[10px] font-semibold tracking-wider text-[#656567] uppercase">
            Operasional
          </p>
          <ul className="space-y-1">
            {navItems.map((item) => {
              const Icon = item.icon;
              const isActive = activeView === item.id;
              return (
                <li key={item.id}>
                  <button
                    type="button"
                    onClick={() => {
                      setActiveView(item.id);
                      setMobileNavOpen(false);
                    }}
                    className={`group relative flex w-full items-center justify-between rounded-lg border px-3 py-2.5 text-sm font-medium transition-colors ${
                      isActive
                        ? 'border-[#333333] bg-[#262626] text-white'
                        : 'border-transparent text-[#98989A] hover:bg-[#1F1F1F] hover:text-[#E6E6E6]'
                    }`}
                  >
                    {isActive && (
                      <span
                        aria-hidden="true"
                        className="absolute top-2 bottom-2 left-0 w-[3px] rounded-r-full bg-[#9EFF00]"
                      />
                    )}
                    <span className="flex items-center gap-3">
                      <Icon
                        className={`h-4 w-4 ${
                          isActive
                            ? 'text-[#9EFF00]'
                            : 'text-[#656567] group-hover:text-[#E6E6E6]'
                        }`}
                      />
                      <span>{item.label}</span>
                    </span>
                    {item.badge !== undefined && (
                      <span
                        className={`rounded-md px-1.5 py-0.5 font-mono-data text-[10px] font-semibold ${
                          item.badgeTone === 'danger'
                            ? 'bg-[#2E1616] text-[#FF5C5C]'
                            : item.badgeTone === 'lime'
                            ? 'bg-[#1D2912] text-[#9EFF00]'
                            : 'bg-[#1F1F1F] text-[#98989A]'
                        }`}
                      >
                        {item.badge}
                      </span>
                    )}
                  </button>
                </li>
              );
            })}
          </ul>

          {/* Secondary Section */}
          <div className="mt-6 space-y-1 border-t border-[#262626] pt-5">
            <p className="mb-2.5 px-3 font-mono-data text-[10px] font-semibold tracking-wider text-[#656567] uppercase">
              Navigasi Lain
            </p>
            <Link
              href="/beranda"
              onClick={() => setMobileNavOpen(false)}
              className="group flex w-full items-center justify-between rounded-lg border border-transparent px-3 py-2.5 text-sm font-medium text-[#98989A] transition-colors hover:bg-[#1F1F1F] hover:text-[#E6E6E6]"
            >
              <span className="flex items-center gap-3">
                <Home className="h-4 w-4 text-[#656567] group-hover:text-[#9EFF00]" />
                <span>Beranda Utama</span>
              </span>
              <ChevronRight className="h-3.5 w-3.5 text-[#656567] group-hover:text-[#E6E6E6]" />
            </Link>
            <Link
              href="/"
              onClick={() => setMobileNavOpen(false)}
              className="group flex w-full items-center justify-between rounded-lg border border-transparent px-3 py-2.5 text-sm font-medium text-[#98989A] transition-colors hover:bg-[#1F1F1F] hover:text-[#E6E6E6]"
            >
              <span className="flex items-center gap-3">
                <Layers className="h-4 w-4 text-[#656567] group-hover:text-[#9EFF00]" />
                <span>Arsitektur &amp; Platform</span>
              </span>
              <ExternalLink className="h-3.5 w-3.5 text-[#656567] group-hover:text-[#E6E6E6]" />
            </Link>
          </div>
        </nav>
      </div>

      {/* Bottom Sidebar Pilot Scenario Card (Cloudcash bottom CTA pattern) */}
      <div className="border-t border-[#262626] p-4">
        <div className="rounded-xl border border-[#262626] bg-[#1F1F1F] p-3.5">
          <div className="flex items-center gap-2.5">
            <span className="figma-icon-box inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg">
              <Zap className="h-4 w-4 text-[#9EFF00]" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <p className="text-xs font-semibold text-white">Simulasi Cepat</p>
              <p className="text-[11px] text-[#98989A]">Uji respons operasional</p>
            </div>
          </div>

          <div className="mt-3 space-y-2">
            <button
              type="button"
              disabled={busy || runningAgent}
              onClick={runScenarioRem}
              className="btn-tactile flex h-8 w-full items-center justify-between rounded-lg bg-[#9EFF00] px-3 text-xs font-semibold text-[#191919] hover:bg-[#B1FF33] disabled:opacity-50"
            >
              <span>Mode REM</span>
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
            <button
              type="button"
              disabled={busy || runningAgent}
              onClick={runScenarioGas}
              className="btn-tactile flex h-8 w-full items-center justify-between rounded-lg border border-[#333333] bg-[#262626] px-3 text-xs font-medium text-[#E6E6E6] hover:border-[#4C4C4D] hover:text-white disabled:opacity-50"
            >
              <span>Mode GAS</span>
              <ArrowRight className="h-3.5 w-3.5 text-[#98989A]" aria-hidden="true" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );

  const currentMeta = SECTION_META[activeView];

  return (
    <div className="flex min-h-screen bg-[#191919] text-white">
      {/* Desktop Fixed Sidebar (Reference 3) */}
      <aside className="hidden w-[256px] shrink-0 border-r border-[#262626] lg:sticky lg:top-0 lg:block lg:h-screen">
        {renderSidebarContent()}
      </aside>

      {/* Mobile Drawer Sidebar */}
      {mobileNavOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-black/70 backdrop-blur-[2px]"
            onClick={() => setMobileNavOpen(false)}
            aria-hidden="true"
          />
          <aside className="relative z-10 h-full w-[264px] border-r border-[#262626] bg-[#141414]">
            <button
              type="button"
              aria-label="Tutup navigasi"
              onClick={() => setMobileNavOpen(false)}
              className="absolute top-4 right-4 inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[#333333] bg-[#262626] text-[#E6E6E6]"
            >
              <X className="h-4 w-4" />
            </button>
            {renderSidebarContent()}
          </aside>
        </div>
      )}

      {/* Main Workspace Column */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Clean Workspace Topbar (Cloudcash Header + Binance Utility Discipline) */}
        <header className="sticky top-0 z-30 border-b border-[#262626] bg-[#191919]/95 backdrop-blur-sm">
          <div className="mx-auto flex h-16 max-w-[1440px] items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
            <div className="flex min-w-0 items-center gap-3">
              <button
                type="button"
                aria-label="Buka menu navigasi"
                onClick={() => setMobileNavOpen(true)}
                className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-[#333333] bg-[#262626] text-[#E6E6E6] lg:hidden"
              >
                <Menu className="h-4 w-4" />
              </button>
              <div className="min-w-0">
                <h1 className="truncate text-base font-bold tracking-[-0.015em] text-white sm:text-lg">
                  {currentMeta.title}
                </h1>
                <p className="hidden truncate text-xs text-[#98989A] sm:block">
                  {currentMeta.subtitle}
                </p>
              </div>
            </div>

            <div className="flex shrink-0 items-center gap-2">
              <DomicileWeatherPicker
                weather={weather}
                onWeatherChange={(next) => setWeather(next)}
              />

              <ThemeToggle compact />

              <button
                type="button"
                onClick={() => setShowGuide((v) => !v)}
                className="btn-tactile inline-flex h-9 items-center gap-1.5 rounded-lg border border-[#262626] bg-[#1F1F1F] px-2.5 text-xs font-medium text-[#E6E6E6] hover:border-[#333333] hover:text-white"
              >
                <BookOpen className="h-3.5 w-3.5 text-[#9EFF00]" aria-hidden="true" />
                <span className="hidden xl:inline">Panduan</span>
                {showGuide ? (
                  <ChevronUp className="h-3.5 w-3.5 text-[#98989A]" aria-hidden="true" />
                ) : (
                  <ChevronDown className="h-3.5 w-3.5 text-[#98989A]" aria-hidden="true" />
                )}
              </button>

              <button
                type="button"
                disabled={busy}
                onClick={handleDemoReset}
                title="Muat ulang data awal"
                className="btn-tactile inline-flex h-9 items-center gap-1.5 rounded-lg border border-[#333333] bg-[#262626] px-2.5 text-xs font-medium text-[#E6E6E6] hover:border-[#4C4C4D] hover:text-white disabled:opacity-50"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${busy ? 'animate-spin' : ''}`} aria-hidden="true" />
                <span className="hidden xl:inline">Muat Ulang</span>
              </button>

              {/* Tidy Store Identity + Active Domicile Pill */}
              <div className="hidden items-center gap-2.5 rounded-xl border border-[#262626] bg-[#1F1F1F] px-2.5 py-1 lg:flex">
                <div className="relative flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-[#333333] bg-[#262626] font-mono-data text-[11px] font-bold text-[#9EFF00]">
                  TM
                  <span
                    aria-hidden="true"
                    className="absolute -right-0.5 -bottom-0.5 h-2 w-2 rounded-full border border-[#1F1F1F] bg-[#9EFF00]"
                  />
                </div>
                <div className="max-w-[160px] leading-tight">
                  <p className="truncate text-xs font-semibold text-white">Toko Tani Mandiri</p>
                  <p className="mt-0.5 flex items-center gap-1 truncate text-[10px] text-[#98989A]">
                    <MapPin className="h-2.5 w-2.5 shrink-0 text-[#9EFF00]" aria-hidden="true" />
                    <span className="truncate">{weather?.city || 'Bogor, Jawa Barat'}</span>
                  </p>
                </div>
              </div>
            </div>
          </div>
        </header>

        {/* Main Scrollable Canvas */}
        <main className="mx-auto w-full max-w-[1440px] flex-1 space-y-6 px-4 py-6 sm:px-6 lg:px-8">
          {/* Expandable 4-Step Guide */}
          {showGuide && (
            <section
              aria-label="Panduan 4 langkah cara menggunakan RAKSA"
              className="rounded-2xl border border-[#262626] bg-[#1F1F1F] p-5"
            >
              <div className="mb-3.5 flex flex-wrap items-center justify-between gap-2">
                <p className="text-sm font-semibold text-white">Panduan Singkat Operasional</p>
              </div>
              <ol className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                {[
                  {
                    step: '01',
                    title: 'Pindai Foto / Ubah Suhu',
                    desc: 'Scan foto sayur, geser suhu IoT, atau impor stok CSV.',
                    actionLabel: 'Buka Vision',
                    onAction: () => {
                      setActiveView('overview');
                      setTopInputTab('vision');
                    },
                  },
                  {
                    step: '02',
                    title: 'Analisis Agen & Quant',
                    desc: 'Pilih batch lalu jalankan agen SSE untuk hitung batas aman HPP.',
                    actionLabel: 'Jalankan Agen',
                    onAction: () => startAgentSse(selectedProductId),
                  },
                  {
                    step: '03',
                    title: 'Diskusi & Approve HITL',
                    desc: 'Geser slider diskon/PO atau tanya paket sop Rp15.000 lalu klik Approve.',
                    actionLabel: 'Buka Agen',
                    onAction: () => setActiveView('agent'),
                  },
                  {
                    step: '04',
                    title: 'Toko Live, PO PDF & Audit',
                    desc: 'Cek perubahan harga di etalase live, tes checkout, dan unduh PO PDF.',
                    actionLabel: 'Cek Etalase',
                    onAction: () => {
                      setActiveView('storefront');
                    },
                  },
                ].map((g) => (
                  <li
                    key={g.step}
                    className="rounded-xl border border-[#262626] bg-[#191919] p-3.5"
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-mono-data text-[11px] font-semibold text-[#9EFF00]">
                        LANGKAH {g.step}
                      </span>
                      <button
                        type="button"
                        onClick={g.onAction}
                        className="text-[11px] font-medium text-[#C5FF66] underline underline-offset-4 hover:text-[#9EFF00]"
                      >
                        {g.actionLabel}
                      </button>
                    </div>
                    <p className="mt-1.5 text-xs font-semibold text-white">{g.title}</p>
                    <p className="mt-1 text-[11.5px] leading-relaxed text-[#98989A]">{g.desc}</p>
                  </li>
                ))}
              </ol>
            </section>
          )}

          {/* Status Feedback Banner */}
          {bannerMsg && (
            <div
              role="status"
              className="flex items-center justify-between gap-4 rounded-xl border border-[#9EFF00]/25 bg-[#1D2912]/70 px-4 py-3 text-xs text-[#E6E6E6]"
            >
              <span className="flex items-center gap-2">
                <span className="h-2 w-2 shrink-0 rounded-full bg-[#9EFF00]" aria-hidden="true" />
                {bannerMsg}
              </span>
              <button
                type="button"
                onClick={() => setBannerMsg(null)}
                className="shrink-0 font-mono-data text-[11px] font-semibold text-[#9EFF00] hover:underline"
              >
                Tutup
              </button>
            </div>
          )}

          {loading ? (
            <div className="rounded-2xl border border-[#262626] bg-[#1F1F1F] p-12 text-center text-sm text-[#98989A]">
              Memuat data toko dan kondisi cuaca terkini...
            </div>
          ) : (
            <div key={activeView} className="epic-fade-up">
              {/* =================================================================
                  VIEW 1: OVERVIEW (Binance Balanced Composition + Split-Screen)
                  ================================================================= */}
              {activeView === 'overview' && (
                <div className="space-y-6">
                  {/* BAND 1: Binance-Inspired 5/7 Hero KPI & Live Watchlist Split */}
                  <section
                    aria-label="Ringkasan operasional dan daftar komoditas"
                    className="grid grid-cols-1 gap-6 xl:grid-cols-12"
                  >
                    {/* Left Hero Balance / Risk Card (5 cols) */}
                    <div className="flex flex-col justify-between rounded-2xl border border-[#262626] bg-[#1F1F1F] p-6 xl:col-span-5">
                      <div>
                        <h2 className="text-3xl leading-[1.1] font-bold tracking-[-0.025em] text-white sm:text-[34px]">
                          <span className="text-[#9EFF00]">Pantau Kesegaran</span> &amp; Lindungi Margin Toko
                        </h2>

                        {/* Binance-style Primary Metric Anchor */}
                        <div className="mt-6 border-t border-[#262626] pt-5">
                          <p className="text-xs font-medium text-[#98989A]">
                            Estimasi Nilai Stok Berisiko Hari Ini
                          </p>
                          <div className="mt-1.5 flex flex-wrap items-baseline gap-2.5">
                            <span className="font-mono-data text-3xl font-bold tracking-tight text-white">
                              {formatIdr(totalAtRiskValue)}
                            </span>
                            <span className="font-mono-data text-xs text-[#98989A]">
                              / {formatIdr(totalInventoryValue)} total HPP
                            </span>
                          </div>

                          {/* Crisp KPI Strip */}
                          <div className="mt-4 grid grid-cols-3 gap-2.5">
                            <div className="rounded-lg border border-[#262626] bg-[#191919] px-3 py-2">
                              <span className="block text-[10.5px] text-[#98989A]">Kesegaran</span>
                              <span className="font-mono-data text-sm font-bold text-[#9EFF00]">
                                {avgFreshnessScore}/100
                              </span>
                            </div>
                            <div className="rounded-lg border border-[#262626] bg-[#191919] px-3 py-2">
                              <span className="block text-[10.5px] text-[#98989A]">Perlu Aksi</span>
                              <span
                                className={`font-mono-data text-sm font-bold ${
                                  criticalCount > 0 ? 'text-[#FF5C5C]' : 'text-[#9EFF00]'
                                }`}
                              >
                                {criticalCount} SKU
                              </span>
                            </div>
                            <div className="rounded-lg border border-[#262626] bg-[#191919] px-3 py-2">
                              <span className="block text-[10.5px] text-[#98989A]">Promo Live</span>
                              <span className="font-mono-data text-sm font-bold text-white">
                                {activePromoCount} Aktif
                              </span>
                            </div>
                          </div>
                        </div>
                      </div>

                      {/* Clean Action Pair */}
                      <div className="mt-6 flex flex-wrap items-center gap-2.5">
                        <button
                          type="button"
                          disabled={busy || runningAgent}
                          onClick={runScenarioRem}
                          className="btn-tactile inline-flex h-10 flex-1 items-center justify-center gap-1.5 rounded-lg bg-[#9EFF00] px-4 text-xs font-semibold text-[#191919] hover:bg-[#B1FF33] disabled:opacity-50"
                        >
                          <Zap className="h-3.5 w-3.5" aria-hidden="true" />
                          Simulasi Mode REM
                        </button>
                        <button
                          type="button"
                          disabled={busy || runningAgent}
                          onClick={runScenarioGas}
                          className="btn-tactile inline-flex h-10 flex-1 items-center justify-center gap-1.5 rounded-lg border border-[#333333] bg-[#262626] px-4 text-xs font-medium text-white hover:border-[#4C4C4D] disabled:opacity-50"
                        >
                          Simulasi Mode GAS
                        </button>
                      </div>
                    </div>

                    {/* Right Binance-Style Tabbed Live Watchlist Card (7 cols) */}
                    <div className="flex flex-col rounded-2xl border border-[#262626] bg-[#1F1F1F] p-5 xl:col-span-7">
                      <div className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b border-[#262626] pb-3">
                        <div className="flex items-center gap-5" role="tablist" aria-label="Ringkasan komoditas dan ruang">
                          {(
                            [
                              ['batches', 'Prioritas Batch'],
                              ['chillers', 'Ruang Chiller'],
                              ['activity', 'Aktivitas Terbaru'],
                            ] as const
                          ).map(([key, label]) => (
                            <button
                              key={key}
                              type="button"
                              role="tab"
                              aria-selected={watchlistTab === key}
                              onClick={() => setWatchlistTab(key)}
                              className={`relative pb-2 text-sm font-semibold transition-colors ${
                                watchlistTab === key
                                  ? 'text-white'
                                  : 'text-[#98989A] hover:text-[#E6E6E6]'
                              }`}
                            >
                              {label}
                              {watchlistTab === key && (
                                <span className="absolute right-0 bottom-[-13px] left-0 h-[2px] rounded-full bg-[#9EFF00]" />
                              )}
                            </button>
                          ))}
                        </div>

                        <button
                          type="button"
                          onClick={() =>
                            setActiveView(
                              watchlistTab === 'batches'
                                ? 'agent'
                                : watchlistTab === 'chillers'
                                ? 'iot'
                                : 'audit'
                            )
                          }
                          className="inline-flex items-center gap-1 text-xs font-medium text-[#98989A] hover:text-[#9EFF00]"
                        >
                          Lihat Semua
                          <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                      </div>

                      <div className="flex-1">
                        {watchlistTab === 'batches' && (
                          <div className="space-y-1">
                            <div className="flex items-center justify-between px-2.5 pb-1.5 text-[11px] font-medium text-[#656567]">
                              <span>Komoditas &amp; Batch</span>
                              <div className="flex items-center gap-5">
                                <span className="hidden sm:inline">Harga / HPP</span>
                                <span className="w-24 text-right">Kesegaran</span>
                              </div>
                            </div>
                            {renderPriorityBatches(true)}
                          </div>
                        )}

                        {watchlistTab === 'chillers' && (
                          <div className="space-y-3 pt-1">
                            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                              {['Chiller B2', 'Chiller A1', 'Chiller B1'].map((bayName) => {
                                const bayItems = displayProducts.filter(
                                  (p) => p.bay === bayName && p.category !== 'Paket Hemat'
                                );
                                const latestLog = [...displayTelemetry]
                                  .reverse()
                                  .find((t) => t.bay === bayName);
                                const isHot = latestLog ? latestLog.temperature_c >= 30 : false;
                                return (
                                  <div
                                    key={bayName}
                                    className="rounded-xl border border-[#262626] bg-[#191919] p-3.5"
                                  >
                                    <div className="flex items-center justify-between">
                                      <span className="text-xs font-semibold text-white">
                                        {bayName}
                                      </span>
                                      <span className="font-mono-data text-[11px] text-[#C5FF66]">
                                        {bayItems.length} SKU
                                      </span>
                                    </div>
                                    <p
                                      className={`mt-2 font-mono-data text-lg font-bold ${
                                        isHot ? 'text-[#FF5C5C]' : 'text-white'
                                      }`}
                                    >
                                      {latestLog ? `${latestLog.temperature_c}°C` : '4.2°C'}
                                    </p>
                                    <p className="mt-0.5 font-mono-data text-[11px] text-[#98989A]">
                                      RH {latestLog ? `${latestLog.humidity_pct}%` : '86%'} · Susut{' '}
                                      {latestLog ? `${latestLog.decay_multiplier}x` : '1x'}
                                    </p>
                                  </div>
                                );
                              })}
                            </div>

                            <div className="divide-y divide-[#262626] rounded-xl border border-[#262626] bg-[#191919] px-3.5">
                              {[...displayTelemetry]
                                .reverse()
                                .slice(0, 3)
                                .map((r) => (
                                  <div
                                    key={r.id}
                                    className="flex items-center justify-between py-2.5 text-xs"
                                  >
                                    <span className="font-medium text-white">{r.bay}</span>
                                    <span className="font-mono-data text-[#98989A]">
                                      {r.temperature_c}°C · {r.humidity_pct}% RH
                                    </span>
                                    <span
                                      className={`font-mono-data font-semibold ${
                                        r.decay_multiplier >= 1.8
                                          ? 'text-[#FF5C5C]'
                                          : 'text-[#9EFF00]'
                                      }`}
                                    >
                                      {r.decay_multiplier}x
                                    </span>
                                  </div>
                                ))}
                            </div>
                          </div>
                        )}

                        {watchlistTab === 'activity' && (
                          <div className="divide-y divide-[#262626]">
                            {auditLogs.length === 0 ? (
                              <p className="py-10 text-center text-xs text-[#98989A]">
                                Belum ada aktivitas tercatat. Jalankan skenario atau scan foto untuk memulai.
                              </p>
                            ) : (
                              auditLogs.slice(0, 5).map((entry) => (
                                <div
                                  key={entry.id}
                                  className="flex items-start justify-between gap-3 py-2.5 text-xs"
                                >
                                  <div className="min-w-0">
                                    <p className="truncate font-medium text-white">
                                      {entry.summary}
                                    </p>
                                    <p className="mt-0.5 truncate text-[11px] text-[#98989A]">
                                      {entry.details}
                                    </p>
                                  </div>
                                  <span className="shrink-0 font-mono-data text-[10.5px] text-[#656567]">
                                    {new Date(entry.timestamp).toLocaleTimeString('id-ID', {
                                      hour: '2-digit',
                                      minute: '2-digit',
                                    })}
                                  </span>
                                </div>
                              ))
                            )}
                          </div>
                        )}
                      </div>
                    </div>
                  </section>

                  {/* BAND 2: Even 6/6 Split — Multi-Source Input Deck & Live Recharts */}
                  <section
                    aria-label="Input multi-sumber dan grafik monitoring real-time"
                    className="grid grid-cols-1 items-stretch gap-6 xl:grid-cols-12"
                  >
                    {/* Input Deck (6 cols) */}
                    <div className="flex flex-col rounded-2xl border border-[#262626] bg-[#1F1F1F] p-5 xl:col-span-6">
                      <div
                        role="tablist"
                        aria-label="Sumber input data"
                        className="mb-4 flex flex-wrap items-center justify-between gap-2 border-b border-[#262626] pb-3"
                      >
                        <div className="flex items-center gap-5">
                          {(
                            [
                              ['vision', 'Vision Scanner'],
                              ['iot', 'Simulator IoT'],
                              ['import', 'Import CSV'],
                            ] as const
                          ).map(([key, label]) => (
                            <button
                              key={key}
                              role="tab"
                              type="button"
                              aria-selected={topInputTab === key}
                              onClick={() => setTopInputTab(key)}
                              className={`relative pb-2 text-sm font-semibold transition-colors ${
                                topInputTab === key
                                  ? 'text-white'
                                  : 'text-[#98989A] hover:text-[#E6E6E6]'
                              }`}
                            >
                              {label}
                              {topInputTab === key && (
                                <span className="absolute right-0 bottom-[-13px] left-0 h-[2px] rounded-full bg-[#9EFF00]" />
                              )}
                            </button>
                          ))}
                        </div>
                      </div>

                      {topInputTab === 'vision' && (
                        <div className="space-y-4">
                          <VisionCanvasScanner
                            products={products}
                            selectedProductId={selectedProductId}
                            onSelectProduct={setSelectedProductId}
                            latestScan={latestScan}
                            onScanComplete={(scan, updatedProducts) => {
                              setLatestScan(scan);
                              setProducts(updatedProducts);
                              setBannerMsg(
                                `Vision Scan selesai: ${scan.product_name} skor ${scan.overall_score}/100 (${scan.status}).`
                              );
                              refreshAudit();
                            }}
                            busy={busy}
                            setBusy={setBusy}
                          />

                          {selectedBatch && (
                            <div className="grid grid-cols-3 gap-2.5 border-t border-[#262626] pt-3.5">
                              <div className="rounded-xl border border-[#262626] bg-[#191919] px-3 py-2.5">
                                <span className="block text-[10.5px] text-[#98989A]">Batch Terpilih</span>
                                <span className="mt-0.5 block truncate text-xs font-semibold text-white">
                                  {selectedBatch.name}
                                </span>
                              </div>
                              <div className="rounded-xl border border-[#262626] bg-[#191919] px-3 py-2.5">
                                <span className="block text-[10.5px] text-[#98989A]">Skor &amp; Sisa</span>
                                <span className="mt-0.5 block font-mono-data text-xs font-bold text-[#9EFF00]">
                                  {selectedBatch.freshness_score}% · {selectedBatch.remaining_days} hr
                                </span>
                              </div>
                              <div className="rounded-xl border border-[#262626] bg-[#191919] px-3 py-2.5">
                                <span className="block text-[10.5px] text-[#98989A]">Stok &amp; Ruang</span>
                                <span className="mt-0.5 block font-mono-data text-xs font-semibold text-[#E6E6E6]">
                                  {selectedBatch.stock_kg} kg · {selectedBatch.bay}
                                </span>
                              </div>
                            </div>
                          )}
                        </div>
                      )}

                      {topInputTab === 'iot' && renderIotSimulator()}

                      {topInputTab === 'import' && (
                        <div className="space-y-4">
                          {renderImportPanel()}
                          {renderStockTable()}
                        </div>
                      )}
                    </div>

                    {/* Real-Time Charts (6 cols) */}
                    <div className="flex flex-col justify-between rounded-2xl border border-[#262626] bg-[#1F1F1F] p-5 xl:col-span-6">
                      <div>
                        <div className="mb-4 flex items-center justify-between border-b border-[#262626] pb-3">
                          <h2 className="text-sm font-semibold text-white">
                            Grafik Kesegaran &amp; Suhu Ruang
                          </h2>
                          <button
                            type="button"
                            onClick={() => setActiveView('iot')}
                            className="text-xs font-medium text-[#C5FF66] hover:text-[#9EFF00]"
                          >
                            Buka Simulator IoT →
                          </button>
                        </div>
                        <MonitoringCharts products={displayProducts} telemetry={displayTelemetry} />
                      </div>

                      {/* Balanced 3-Bay Live Summary Strip (eliminates vertical gap cleanly) */}
                      <div className="mt-4 grid grid-cols-3 gap-2.5 border-t border-[#262626] pt-3.5">
                        {['Chiller B2', 'Chiller A1', 'Chiller B1'].map((bayName) => {
                          const latestLog = [...displayTelemetry]
                            .reverse()
                            .find((t) => t.bay === bayName);
                          const temp = latestLog ? latestLog.temperature_c : 4.2;
                          const rh = latestLog ? latestLog.humidity_pct : 86;
                          const mult = latestLog ? latestLog.decay_multiplier : 1.0;
                          const isHot = temp >= 30 || rh < 65 || rh > 95;
                          return (
                            <button
                              key={bayName}
                              type="button"
                              onClick={() => {
                                setIotBay(bayName);
                                setActiveView('iot');
                              }}
                              className="rounded-xl border border-[#262626] bg-[#191919] px-3 py-2.5 text-left transition-colors hover:border-[#3A3A3A]"
                            >
                              <div className="flex items-center justify-between gap-1">
                                <span className="truncate text-[10.5px] font-medium text-[#98989A]">
                                  {bayName}
                                </span>
                                <span
                                  className={`font-mono-data text-[10px] font-semibold ${
                                    mult >= 1.5 ? 'text-[#FF5C5C]' : 'text-[#9EFF00]'
                                  }`}
                                >
                                  {mult}x
                                </span>
                              </div>
                              <span
                                className={`mt-0.5 block font-mono-data text-xs font-bold ${
                                  isHot ? 'text-[#FF5C5C]' : 'text-white'
                                }`}
                              >
                                {temp}°C · <span className="text-[#38BDF8]">{rh}%</span>
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  </section>

                  {/* BAND 3: Even 6/6 Split — Agent HITL Gate & Live Storefront / Audit */}
                  <section
                    ref={agentSectionRef}
                    aria-label="Workspace agen HITL dan etalase toko live"
                    className="grid grid-cols-1 items-start gap-6 xl:grid-cols-12"
                  >
                    {/* Left: Autonomous Agent & HITL Gate (6 cols) */}
                    <div className="space-y-5 xl:col-span-6">
                      <div className="rounded-2xl border border-[#262626] bg-[#1F1F1F] p-5">
                        <AgentHitlPanel
                          products={products}
                          selectedProductId={selectedProductId}
                          activeRun={activeRun}
                          liveTrace={liveTrace}
                          runningAgent={runningAgent}
                          onStartAgent={startAgentSse}
                          onRunUpdated={(run) => {
                            setActiveRun(run);
                            refreshAudit();
                          }}
                          onDecisionExecuted={(res) => {
                            setActiveRun(res.run);
                            setProducts(res.products);
                            setRightTab('storefront');
                            setBannerMsg(
                              res.run.state === 'EXECUTED'
                                ? `Eksekusi ${res.run.mode} berhasil! Etalase Toko Sayur Live langsung diperbarui.${
                                    res.pdf_doc_id ? ` PDF ${res.pdf_doc_id} siap diunduh.` : ''
                                  }`
                                : `Keputusan ditolak. Harga toko tetap tidak berubah.`
                            );
                            refreshAudit();
                          }}
                        />
                      </div>
                      {!activeRun && renderSelectedBatchMarginCard()}
                    </div>

                    {/* Right: Live Storefront & Audit Trail (6 cols) */}
                    <div className="rounded-2xl border border-[#262626] bg-[#1F1F1F] p-5 xl:col-span-6">
                      <div
                        role="tablist"
                        aria-label="Etalase Live dan Audit Trail"
                        className="mb-4 flex flex-wrap items-center justify-between gap-2 border-b border-[#262626] pb-3"
                      >
                        <div className="flex items-center gap-5">
                          {(
                            [
                              ['storefront', 'Toko Sayur Live'],
                              ['audit', 'PO PDF & Riwayat'],
                            ] as const
                          ).map(([key, label]) => (
                            <button
                              key={key}
                              role="tab"
                              type="button"
                              aria-selected={rightTab === key}
                              onClick={() => setRightTab(key)}
                              className={`relative inline-flex items-center gap-2 pb-2 text-sm font-semibold transition-colors ${
                                rightTab === key
                                  ? 'text-white'
                                  : 'text-[#98989A] hover:text-[#E6E6E6]'
                              }`}
                            >
                              <span>{label}</span>
                              {key === 'audit' && auditLogs.length > 0 && (
                                <span className="rounded bg-[#262626] px-1.5 py-0.5 font-mono-data text-[10px] text-[#C5FF66]">
                                  {auditLogs.length}
                                </span>
                              )}
                              {rightTab === key && (
                                <span className="absolute right-0 bottom-[-13px] left-0 h-[2px] rounded-full bg-[#9EFF00]" />
                              )}
                            </button>
                          ))}
                        </div>
                      </div>

                      {rightTab === 'storefront' && (
                        <StorefrontLive
                          products={products}
                          onCheckoutComplete={(updated, msg) => {
                            setProducts(updated);
                            setBannerMsg(msg);
                            refreshAudit();
                          }}
                        />
                      )}

                      {rightTab === 'audit' && <AuditTrailPanel logs={auditLogs} />}
                    </div>
                  </section>
                </div>
              )}

              {/* =================================================================
                  VIEW 2: VISION SCANNER (Balanced 7/5 Split — Zero Empty Left Space)
                  ================================================================= */}
              {activeView === 'vision' && (
                <div className="grid grid-cols-1 items-start gap-6 xl:grid-cols-12">
                  <div className="space-y-5 xl:col-span-7">
                    <div className="rounded-2xl border border-[#262626] bg-[#1F1F1F] p-5">
                      <VisionCanvasScanner
                        products={products}
                        selectedProductId={selectedProductId}
                        onSelectProduct={setSelectedProductId}
                        latestScan={latestScan}
                        onScanComplete={(scan, updatedProducts) => {
                          setLatestScan(scan);
                          setProducts(updatedProducts);
                          setBannerMsg(
                            `Vision Scan selesai: ${scan.product_name} skor ${scan.overall_score}/100 (${scan.status}).`
                          );
                          refreshAudit();
                        }}
                        busy={busy}
                        setBusy={setBusy}
                      />
                    </div>

                    {/* Lower Left Card 1: Detected Objects & Selected Batch Diagnostics */}
                    <div className="space-y-4 rounded-2xl border border-[#262626] bg-[#1F1F1F] p-5">
                      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#262626] pb-3">
                        <div>
                          <h3 className="text-sm font-semibold text-white">
                            Detail Objek Terdeteksi &amp; Ringkasan Kualitas
                          </h3>
                          <p className="mt-0.5 text-xs text-[#98989A]">
                            Rincian skor kesegaran per area deteksi dan distribusi kondisi seluruh batch.
                          </p>
                        </div>
                        <span className="font-mono-data text-[11px] text-[#C5FF66]">
                          {latestScan ? `${latestScan.boxes.length} area terdeteksi` : 'Siap inspeksi'}
                        </span>
                      </div>

                      {latestScan && latestScan.boxes.length > 0 ? (
                        <div className="space-y-2.5">
                          {latestScan.boxes.map((box, idx) => {
                            const barColor =
                              box.status === 'SEGAR'
                                ? 'bg-[#9EFF00]'
                                : box.status === 'MULAI_LAYU'
                                ? 'bg-[#F5B942]'
                                : 'bg-[#FF5C5C]';
                            const textTone =
                              box.status === 'SEGAR'
                                ? 'text-[#9EFF00]'
                                : box.status === 'MULAI_LAYU'
                                ? 'text-[#F5B942]'
                                : 'text-[#FF5C5C]';
                            return (
                              <div
                                key={`${box.label}-${idx}`}
                                className="rounded-xl border border-[#262626] bg-[#191919] p-3.5"
                              >
                                <div className="flex items-center justify-between gap-2">
                                  <span className="text-xs font-semibold text-white">
                                    {box.label}
                                  </span>
                                  <span className={`font-mono-data text-xs font-bold ${textTone}`}>
                                    {box.freshness_score}/100 · {box.status}
                                  </span>
                                </div>
                                <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-[#262626]">
                                  <div
                                    className={`h-full rounded-full ${barColor}`}
                                    style={{ width: `${Math.max(8, Math.min(100, box.freshness_score))}%` }}
                                  />
                                </div>
                                <p className="mt-2 text-[11.5px] text-[#98989A]">{box.reason}</p>
                              </div>
                            );
                          })}
                        </div>
                      ) : (
                        <div className="rounded-xl border border-dashed border-[#2E2E2E] bg-[#191919] px-4 py-5 text-xs text-[#98989A]">
                          Pilih sampel atau unggah foto pada pemindai di atas untuk melihat rincian tiap area deteksi.
                        </div>
                      )}

                      {/* Status Distribution Counters */}
                      <div className="grid grid-cols-3 gap-3 pt-1">
                        <div className="rounded-xl border border-[#262626] bg-[#191919] p-3">
                          <span className="text-[11px] text-[#98989A]">Batch Segar</span>
                          <p className="mt-1 font-mono-data text-lg font-bold text-[#9EFF00]">
                            {freshCount}
                          </p>
                        </div>
                        <div className="rounded-xl border border-[#262626] bg-[#191919] p-3">
                          <span className="text-[11px] text-[#98989A]">Mulai Layu</span>
                          <p className="mt-1 font-mono-data text-lg font-bold text-[#F5B942]">
                            {wiltingCount}
                          </p>
                        </div>
                        <div className="rounded-xl border border-[#262626] bg-[#191919] p-3">
                          <span className="text-[11px] text-[#98989A]">Kritis</span>
                          <p className="mt-1 font-mono-data text-lg font-bold text-[#FF5C5C]">
                            {severeCount}
                          </p>
                        </div>
                      </div>
                    </div>

                    {/* Lower Left Card 2: Recent Vision Inspection History */}
                    <div className="rounded-2xl border border-[#262626] bg-[#1F1F1F] p-5">
                      <div className="mb-3 flex items-center justify-between border-b border-[#262626] pb-2.5">
                        <h3 className="text-sm font-semibold text-white">
                          Riwayat Pemindaian Terkini
                        </h3>
                        <button
                          type="button"
                          onClick={() => {
                            setActiveView('agent');
                            startAgentSse(selectedProductId);
                          }}
                          className="text-xs font-semibold text-[#C5FF66] hover:text-[#9EFF00]"
                        >
                          Lanjut ke Asisten Harga →
                        </button>
                      </div>
                      {visionLogs.length === 0 ? (
                        <p className="text-xs text-[#98989A]">Belum ada riwayat pemindaian tercatat.</p>
                      ) : (
                        <div className="divide-y divide-[#262626]">
                          {visionLogs.map((log) => (
                            <div key={log.id} className="flex items-start justify-between gap-3 py-2.5 text-xs">
                              <div className="min-w-0">
                                <p className="truncate font-medium text-white">{log.summary}</p>
                                <p className="mt-0.5 truncate text-[11px] text-[#98989A]">
                                  {log.details}
                                </p>
                              </div>
                              <span className="shrink-0 font-mono-data text-[10.5px] text-[#656567]">
                                {new Date(log.timestamp).toLocaleTimeString('id-ID', {
                                  hour: '2-digit',
                                  minute: '2-digit',
                                })}
                              </span>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="flex flex-col space-y-4 rounded-2xl border border-[#262626] bg-[#1F1F1F] p-5 xl:col-span-5">
                    <div className="flex items-center justify-between border-b border-[#262626] pb-3">
                      <div>
                        <h2 className="text-sm font-semibold text-white">Target Batch Inspeksi</h2>
                        <p className="text-xs text-[#98989A]">
                          Pilih komoditas lalu lanjutkan ke analisis agen.
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setActiveView('agent');
                          startAgentSse(selectedProductId);
                        }}
                        className="btn-tactile h-8 rounded-lg bg-[#9EFF00] px-3 text-xs font-semibold text-[#191919] hover:bg-[#B1FF33]"
                      >
                        Analisis Agen
                      </button>
                    </div>
                    {renderPriorityBatches(false)}
                  </div>
                </div>
              )}

              {/* =================================================================
                  VIEW 3: IoT & TELEMETRY (Balanced Charts + Controls)
                  ================================================================= */}
              {activeView === 'iot' && (
                <div className="space-y-6">
                  <div className="rounded-2xl border border-[#262626] bg-[#1F1F1F] p-5">
                    <div className="mb-4 flex items-center justify-between border-b border-[#262626] pb-3">
                      <h2 className="text-sm font-semibold text-white">
                        Monitoring Real-Time Kesegaran, Suhu &amp; Kelembapan
                      </h2>
                      <span className="font-mono-data text-[11px] text-[#C5FF66]">
                        {displayTelemetry.length} titik pembacaan
                      </span>
                    </div>
                    <MonitoringCharts
                      products={displayProducts}
                      telemetry={displayTelemetry}
                      layout="grid"
                    />
                  </div>

                  <div className="rounded-2xl border border-[#262626] bg-[#1F1F1F] p-5">
                    {renderIotSimulator()}
                  </div>
                </div>
              )}

              {/* =================================================================
                  VIEW 4: AI AGENT & HITL GATE (Balanced 5/7 Split — Zero Empty Right Space)
                  ================================================================= */}
              {activeView === 'agent' && (
                <div className="grid grid-cols-1 items-start gap-6 xl:grid-cols-12">
                  <div className="flex flex-col space-y-4 rounded-2xl border border-[#262626] bg-[#1F1F1F] p-5 xl:col-span-5">
                    <div className="border-b border-[#262626] pb-3">
                      <h2 className="text-sm font-semibold text-white">Daftar Prioritas Batch</h2>
                      <p className="mt-0.5 text-xs text-[#98989A]">
                        Diurutkan otomatis berdasarkan urgensi kesegaran &amp; batas stok minimal.
                      </p>
                    </div>
                    {renderPriorityBatches(false)}
                  </div>

                  <div className="space-y-5 xl:col-span-7">
                    <div className="rounded-2xl border border-[#262626] bg-[#1F1F1F] p-5">
                      <AgentHitlPanel
                        products={products}
                        selectedProductId={selectedProductId}
                        activeRun={activeRun}
                        liveTrace={liveTrace}
                        runningAgent={runningAgent}
                        onStartAgent={startAgentSse}
                        onRunUpdated={(run) => {
                          setActiveRun(run);
                          refreshAudit();
                        }}
                        onDecisionExecuted={(res) => {
                          setActiveRun(res.run);
                          setProducts(res.products);
                          setBannerMsg(
                            res.run.state === 'EXECUTED'
                              ? `Eksekusi ${res.run.mode} berhasil! Cek perubahan di menu Toko Live.${
                                  res.pdf_doc_id ? ` PDF ${res.pdf_doc_id} siap diunduh.` : ''
                                }`
                              : `Keputusan ditolak. Harga toko tetap tidak berubah.`
                          );
                          refreshAudit();
                        }}
                      />
                    </div>
                    {renderSelectedBatchMarginCard()}
                  </div>
                </div>
              )}

              {/* =================================================================
                  VIEW 5: LIVE STOREFRONT (Balanced 7/5 Split — Zero Empty Space)
                  ================================================================= */}
              {activeView === 'storefront' && (
                <div className="grid grid-cols-1 items-start gap-6 xl:grid-cols-12">
                  <div className="space-y-5 xl:col-span-7">
                    <div className="rounded-2xl border border-[#262626] bg-[#1F1F1F] p-5">
                      <StorefrontLive
                        products={products}
                        onCheckoutComplete={(updated, msg) => {
                          setProducts(updated);
                          setBannerMsg(msg);
                          refreshAudit();
                        }}
                      />
                    </div>

                    <div className="rounded-2xl border border-[#262626] bg-[#1F1F1F] p-5">
                      <h3 className="text-sm font-semibold text-white">
                        Ringkasan Nilai Inventori &amp; Proteksi Etalase
                      </h3>
                      <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-3">
                        <div className="rounded-xl border border-[#262626] bg-[#191919] p-3.5">
                          <span className="text-[11px] text-[#98989A]">Total Modal HPP</span>
                          <p className="mt-1 font-mono-data text-base font-bold text-white">
                            {formatIdr(totalInventoryValue)}
                          </p>
                        </div>
                        <div className="rounded-xl border border-[#262626] bg-[#191919] p-3.5">
                          <span className="text-[11px] text-[#98989A]">Nilai Berisiko</span>
                          <p className="mt-1 font-mono-data text-base font-bold text-[#FF5C5C]">
                            {formatIdr(totalAtRiskValue)}
                          </p>
                        </div>
                        <div className="rounded-xl border border-[#262626] bg-[#191919] p-3.5">
                          <span className="text-[11px] text-[#98989A]">Rata-Rata Kesegaran</span>
                          <p className="mt-1 font-mono-data text-base font-bold text-[#9EFF00]">
                            {avgFreshnessScore}/100
                          </p>
                        </div>
                      </div>
                    </div>
                  </div>

                  <div className="space-y-4 rounded-2xl border border-[#262626] bg-[#1F1F1F] p-5 xl:col-span-5">
                    <div className="border-b border-[#262626] pb-3">
                      <h2 className="text-sm font-semibold text-white">Ringkasan Etalase</h2>
                      <p className="mt-0.5 text-xs text-[#98989A]">
                        Status sinkronisasi harga promo &amp; blokir restok aktif.
                      </p>
                    </div>
                    <div className="grid grid-cols-2 gap-3">
                      <div className="rounded-xl border border-[#262626] bg-[#191919] p-3.5">
                        <span className="text-[11px] text-[#98989A]">Total Produk Live</span>
                        <p className="mt-1 font-mono-data text-2xl font-bold text-white">
                          {products.length}
                        </p>
                      </div>
                      <div className="rounded-xl border border-[#262626] bg-[#191919] p-3.5">
                        <span className="text-[11px] text-[#98989A]">Promo Fresh-Rescue</span>
                        <p className="mt-1 font-mono-data text-2xl font-bold text-[#9EFF00]">
                          {activePromoCount}
                        </p>
                      </div>
                    </div>
                    {renderStockTable()}
                  </div>
                </div>
              )}

              {/* =================================================================
                  VIEW 6: AUDIT TRAIL & PO PDF
                  ================================================================= */}
              {activeView === 'audit' && (
                <div className="space-y-6">
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                    <div className="rounded-2xl border border-[#262626] bg-[#1F1F1F] p-5">
                      <span className="text-xs text-[#98989A]">Total Rekam Jejak</span>
                      <p className="mt-1 font-mono-data text-2xl font-bold text-white">
                        {auditLogs.length}
                      </p>
                    </div>
                    <div className="rounded-2xl border border-[#262626] bg-[#1F1F1F] p-5">
                      <span className="text-xs text-[#98989A]">Dokumen PO / Laporan PDF</span>
                      <p className="mt-1 font-mono-data text-2xl font-bold text-[#9EFF00]">
                        {pdfDocCount}
                      </p>
                    </div>
                    <div className="rounded-2xl border border-[#262626] bg-[#1F1F1F] p-5">
                      <span className="text-xs text-[#98989A]">Batch Perlu Perhatian</span>
                      <p
                        className={`mt-1 font-mono-data text-2xl font-bold ${
                          criticalCount > 0 ? 'text-[#FF5C5C]' : 'text-[#9EFF00]'
                        }`}
                      >
                        {criticalCount}
                      </p>
                    </div>
                  </div>

                  <div className="rounded-2xl border border-[#262626] bg-[#1F1F1F] p-5">
                    <AuditTrailPanel logs={auditLogs} />
                  </div>
                </div>
              )}

              {/* =================================================================
                  VIEW 7: IMPORT DATA (Balanced 6/6 Split — Zero Empty Space)
                  ================================================================= */}
              {activeView === 'import' && (
                <div className="grid grid-cols-1 items-start gap-6 xl:grid-cols-12">
                  <div className="space-y-5 xl:col-span-6">
                    <div className="rounded-2xl border border-[#262626] bg-[#1F1F1F] p-5">
                      <div className="mb-4 border-b border-[#262626] pb-3">
                        <h2 className="text-sm font-semibold text-white">
                          Impor Spreadsheet / CSV
                        </h2>
                        <p className="mt-0.5 text-xs text-[#98989A]">
                          Perbarui seluruh data stok toko secara instan dari CSV atau Google Sheets.
                        </p>
                      </div>
                      {renderImportPanel()}
                    </div>

                    <div className="rounded-2xl border border-[#262626] bg-[#1F1F1F] p-5">
                      <h3 className="text-sm font-semibold text-white">Struktur Kolom CSV</h3>
                      <p className="mt-1 text-xs text-[#98989A]">
                        Gunakan header berikut pada baris pertama file CSV atau Google Sheets publik:
                      </p>
                      <div className="mt-3 flex flex-wrap gap-1.5 font-mono-data text-[11px]">
                        {[
                          'nama',
                          'stok_kg',
                          'hpp',
                          'harga_jual',
                          'tanggal_masuk',
                          'umur_simpan_hari',
                          'ruang',
                        ].map((col) => (
                          <span
                            key={col}
                            className="rounded-md border border-[#333333] bg-[#191919] px-2.5 py-1 text-[#C5FF66]"
                          >
                            {col}
                          </span>
                        ))}
                      </div>
                    </div>
                  </div>

                  <div className="space-y-5 xl:col-span-6">
                    <div className="rounded-2xl border border-[#262626] bg-[#1F1F1F] p-5">
                      {renderStockTable()}
                    </div>
                    <div className="grid grid-cols-3 gap-3 rounded-2xl border border-[#262626] bg-[#1F1F1F] p-5">
                      <div className="rounded-xl border border-[#262626] bg-[#191919] p-3">
                        <span className="text-[11px] text-[#98989A]">Total Item</span>
                        <p className="mt-1 font-mono-data text-lg font-bold text-white">
                          {products.length} SKU
                        </p>
                      </div>
                      <div className="rounded-xl border border-[#262626] bg-[#191919] p-3">
                        <span className="text-[11px] text-[#98989A]">Total Modal</span>
                        <p className="mt-1 font-mono-data text-lg font-bold text-[#C5FF66]">
                          {formatIdr(totalInventoryValue)}
                        </p>
                      </div>
                      <div className="rounded-xl border border-[#262626] bg-[#191919] p-3">
                        <span className="text-[11px] text-[#98989A]">Perlu Aksi</span>
                        <p
                          className={`mt-1 font-mono-data text-lg font-bold ${
                            criticalCount > 0 ? 'text-[#FF5C5C]' : 'text-[#9EFF00]'
                          }`}
                        >
                          {criticalCount} SKU
                        </p>
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}
        </main>
      </div>
    </div>
  );
}
