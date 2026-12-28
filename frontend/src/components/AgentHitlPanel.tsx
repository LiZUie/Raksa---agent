'use client';

import React, { useState } from 'react';
import {
  CheckCircle2,
  Download,
  FileCheck2,
  Play,
  Send,
  ShieldAlert,
  ShieldCheck,
  Truck,
  XCircle,
} from 'lucide-react';
import { formatIdr } from '@/lib/quant-engine';
import { RakaAvatar } from './RaksaBrand';
import type { AgentRun, Product, TraceStep } from '@/lib/types';

interface Props {
  products: Product[];
  selectedProductId: string;
  activeRun: AgentRun | null;
  liveTrace: TraceStep[];
  runningAgent: boolean;
  onStartAgent: (productId?: string) => Promise<void>;
  onRunUpdated: (run: AgentRun) => void;
  onDecisionExecuted: (data: {
    run: AgentRun;
    products: Product[];
    pdf_doc_id?: string | null;
    telegram_log?: string | null;
  }) => void;
}

export function AgentHitlPanel({
  products,
  selectedProductId,
  activeRun,
  liveTrace,
  runningAgent,
  onStartAgent,
  onRunUpdated,
  onDecisionExecuted,
}: Props) {
  const [chatInput, setChatInput] = useState('');
  const [discussing, setDiscussing] = useState(false);
  const [deciding, setDeciding] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [idempotencySeed, setIdempotencySeed] = useState<string>('');

  const selectedProduct = products.find((p) => p.id === selectedProductId) || products[0];
  const traceToShow = runningAgent ? liveTrace : activeRun?.trace || liveTrace;

  async function sendDiscuss(payload: Record<string, unknown>) {
    if (!activeRun) return;
    setError(null);
    setDiscussing(true);
    try {
      const res = await fetch('/api/agent/discuss', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ run_id: activeRun.id, ...payload }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        setError(data.error || 'Gagal memperbarui simulasi.');
      } else {
        onRunUpdated(data.run);
      }
    } catch {
      setError('Gagal terhubung ke Quant Engine.');
    } finally {
      setDiscussing(false);
    }
  }

  async function handleChatSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!chatInput.trim() || !activeRun) return;
    const text = chatInput.trim();
    setChatInput('');
    await sendDiscuss({ message: text });
  }

  async function handleDecision(decision: 'approve' | 'reject') {
    if (!activeRun) return;
    setError(null);
    setDeciding(true);
    const key = idempotencySeed || `idem-${activeRun.id}-${decision}-${Date.now()}`;
    setIdempotencySeed(key);
    try {
      const res = await fetch('/api/agent/decide', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Idempotency-Key': key,
        },
        body: JSON.stringify({
          run_id: activeRun.id,
          decision,
          reason:
            decision === 'reject'
              ? 'Pengelola memilih menahan perubahan pada checkpoint HITL.'
              : undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        setError(data.error || 'Gagal mengeksekusi keputusan.');
      } else {
        setIdempotencySeed('');
        onDecisionExecuted({
          run: data.run,
          products: data.products,
          pdf_doc_id: data.pdf_doc_id,
          telegram_log: data.telegram_log,
        });
      }
    } catch {
      setError('Gagal mengirim keputusan ke backend.');
    } finally {
      setDeciding(false);
    }
  }

  return (
    <section aria-labelledby="agent-hitl-heading" className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 id="agent-hitl-heading" className="text-sm font-semibold text-white">
            Asisten Harga &amp; Persetujuan
          </h2>
          <p className="mt-0.5 text-xs text-[#98989A]">
            Rekomendasi harga dan pengadaan menunggu persetujuan Anda sebelum mengubah etalase atau PO.
          </p>
        </div>

        <button
          type="button"
          disabled={runningAgent}
          onClick={() => onStartAgent(selectedProductId)}
          className="btn-tactile inline-flex h-9 items-center gap-2 rounded-lg bg-[#9EFF00] px-4 text-xs font-semibold text-[#191919] hover:bg-[#B1FF33] disabled:opacity-50"
        >
          <Play className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
          {runningAgent
            ? 'Menjalankan Agen...'
            : `Analisis ${selectedProduct?.name.split(' ')[0] || 'Batch'}`}
        </button>
      </div>

      {/* Live Execution Trace (SSE) */}
      <div className="rounded-xl border border-[#262626] bg-[#191919] p-4">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b border-[#262626] pb-2.5">
          <span className="text-xs font-semibold text-white">Riwayat Analisis</span>
          {activeRun && (
            <span className="inline-flex items-center gap-1.5 font-mono-data text-[11px]">
              <span
                aria-hidden="true"
                className={`h-1.5 w-1.5 rounded-full ${
                  activeRun.mode === 'MODE_REM'
                    ? 'bg-[#FF5C5C]'
                    : activeRun.mode === 'MODE_GAS'
                    ? 'bg-[#9EFF00]'
                    : 'bg-[#98989A]'
                }`}
              />
              <span
                className={`font-semibold ${
                  activeRun.mode === 'MODE_REM'
                    ? 'text-[#FF5C5C]'
                    : activeRun.mode === 'MODE_GAS'
                    ? 'text-[#9EFF00]'
                    : 'text-[#E6E6E6]'
                }`}
              >
                {activeRun.mode === 'MODE_REM'
                  ? 'MODE REM'
                  : activeRun.mode === 'MODE_GAS'
                  ? 'MODE GAS'
                  : 'NORMAL'}
              </span>
              <span className="text-[#4C4C4D]">/</span>
              <span className="text-[#98989A]">
                {activeRun.state === 'PENDING_APPROVAL'
                  ? 'Menunggu Persetujuan'
                  : activeRun.state === 'EXECUTED'
                  ? 'Tereksekusi'
                  : activeRun.state === 'REJECTED'
                  ? 'Ditolak'
                  : 'Selesai'}
              </span>
            </span>
          )}
        </div>

        {traceToShow.length === 0 ? (
          <p className="rounded-lg border border-dashed border-[#2E2E2E] bg-[#141414] px-3.5 py-4 text-xs text-[#98989A]">
            Belum ada analisis berjalan. Tekan tombol <strong className="text-[#E6E6E6]">Analisis</strong> di atas atau pilih simulasi di sidebar untuk memulai.
          </p>
        ) : (
          <ol className="space-y-2">
            {traceToShow.map((step) => (
              <li
                key={step.id}
                className="flex items-start gap-2.5 rounded-lg border border-[#262626] bg-[#1F1F1F] px-3 py-2.5 text-xs"
              >
                <span
                  className={`mt-0.5 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-md font-mono-data text-[10px] font-bold ${
                    step.status === 'paused'
                      ? 'bg-[#2B2212] text-[#F5B942] border border-[#F5B942]/30'
                      : 'bg-[#1D2912] text-[#9EFF00] border border-[#9EFF00]/30'
                  }`}
                >
                  {step.status === 'paused' ? '!' : '✓'}
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-white">{step.title}</span>
                    <span className="shrink-0 font-mono-data text-[10px] text-[#656567]">
                      {step.node}
                    </span>
                  </div>
                  <p className="mt-0.5 text-[#98989A]">{step.detail}</p>
                </div>
              </li>
            ))}
          </ol>
        )}
      </div>

      {/* MODE REM: HITL Evidence Card + Slider + Multi-Turn Discussion */}
      {activeRun && activeRun.proposed_payload.mode === 'MODE_REM' && (
        <div className="rounded-xl border border-[#333333] bg-[#191919] p-4">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#262626] pb-3">
            <div className="flex items-center gap-2.5">
              <RakaAvatar size={34} />
              <div>
                <h3 className="text-sm font-semibold text-white">
                  Mode REM · {activeRun.proposed_payload.product_name}
                </h3>
                <p className="text-xs text-[#98989A]">
                  Restok otomatis diblokir; harga toko terkunci hingga Anda menekan Approve.
                </p>
              </div>
            </div>
            <span className="inline-flex items-center gap-1.5 rounded-md border border-[#FF5C5C]/25 bg-[#2E1616] px-2 py-1 font-mono-data text-[10.5px] font-semibold text-[#FF5C5C]">
              <ShieldAlert className="h-3.5 w-3.5" aria-hidden="true" />
              RESTOK DITAHAN
            </span>
          </div>

          {/* Balanced 2-Column Evidence Comparison */}
          <div className="mt-3.5 grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="rounded-lg border border-[#FF5C5C]/20 bg-[#2E1616]/60 p-3">
              <span className="block text-[11px] font-medium text-[#FF8A8A]">
                Risiko susut jika dibiarkan
              </span>
              <span className="mt-1 block font-mono-data text-lg font-bold text-[#FF5C5C]">
                -{formatIdr(activeRun.proposed_payload.loss_if_ignored)}
              </span>
            </div>
            <div className="rounded-lg border border-[#9EFF00]/20 bg-[#1D2912]/70 p-3">
              <span className="block text-[11px] font-medium text-[#D8FF99]">
                Estimasi nilai terselamatkan
              </span>
              <span className="mt-1 block font-mono-data text-lg font-bold text-[#9EFF00]">
                +{formatIdr(activeRun.proposed_payload.value_rescued)}
              </span>
            </div>
          </div>

          {/* Interactive Decision Slider */}
          {activeRun.state === 'PENDING_APPROVAL' && (
            <div className="mt-4 space-y-3 rounded-lg border border-[#262626] bg-[#1F1F1F] p-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label
                  htmlFor="rem-discount-slider"
                  className="text-xs font-semibold text-white"
                >
                  Slider Diskon Aman ({activeRun.proposed_payload.discount_pct}% · maks{' '}
                  {activeRun.proposed_payload.max_safe_discount_pct}%)
                </label>
                <span className="font-mono-data text-xs font-semibold text-[#C5FF66]">
                  {formatIdr(activeRun.proposed_payload.proposed_price)}/kg (laba +
                  {formatIdr(activeRun.proposed_payload.projected_margin_per_kg)}/kg)
                </span>
              </div>

              <input
                id="rem-discount-slider"
                type="range"
                min={0}
                max={activeRun.proposed_payload.max_safe_discount_pct}
                step={1}
                disabled={discussing}
                value={activeRun.proposed_payload.discount_pct}
                onChange={(e) =>
                  sendDiscuss({
                    discount_pct: Number(e.target.value),
                    enable_bundle: false,
                  })
                }
                className="w-full"
              />

              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                <label className="inline-flex items-center gap-2 text-xs font-medium text-[#E6E6E6]">
                  <input
                    type="checkbox"
                    checked={activeRun.proposed_payload.is_bundle}
                    disabled={discussing}
                    onChange={(e) => {
                      const currentBundlePrice =
                        activeRun.proposed_payload.mode === 'MODE_REM'
                          ? activeRun.proposed_payload.bundle_price || 15000
                          : 15000;
                      sendDiscuss({
                        enable_bundle: e.target.checked,
                        bundle_price: currentBundlePrice,
                      });
                    }}
                    className="h-4 w-4 accent-[#9EFF00]"
                  />
                  Aktifkan Paket Masak Hemat bersama Wortel segar
                </label>

                {activeRun.proposed_payload.is_bundle && activeRun.proposed_payload.bundle_price && (
                  <span className="font-mono-data text-xs font-semibold text-[#9EFF00]">
                    Paket {formatIdr(activeRun.proposed_payload.bundle_price)} (untung{' '}
                    {formatIdr(activeRun.proposed_payload.bundle_profit_per_pack || 0)}/pkt)
                  </span>
                )}
              </div>
            </div>
          )}

          {/* Multi-Turn Pricing Chat */}
          <div className="mt-4 space-y-2.5 border-t border-[#262626] pt-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-semibold text-white">
                Simulasi &amp; Diskusi Harga
              </span>
              {activeRun.state === 'PENDING_APPROVAL' && (
                <button
                  type="button"
                  disabled={discussing}
                  onClick={() =>
                    sendDiscuss({
                      message:
                        'Jika tomat digabung wortel jadi paket sop Rp15.000, masih untung berapa?',
                    })
                  }
                  className="text-[11px] font-medium text-[#C5FF66] underline underline-offset-4 hover:text-[#9EFF00]"
                >
                  Coba tanya: Paket sop Rp15.000
                </button>
              )}
            </div>

            <div className="max-h-44 space-y-2 overflow-y-auto pr-1">
              {activeRun.discussions.map((m) => (
                <div
                  key={m.id}
                  className={`rounded-lg px-3 py-2 text-xs leading-relaxed ${
                    m.role === 'operator'
                      ? 'ml-8 bg-[#9EFF00] font-medium text-[#191919]'
                      : 'mr-6 border border-[#262626] bg-[#1F1F1F] text-[#E6E6E6]'
                  }`}
                >
                  <p>{m.text}</p>
                  {m.quant_note && (
                    <p
                      className={`mt-1 font-mono-data text-[10.5px] font-semibold ${
                        m.role === 'operator' ? 'text-[#191919]/80' : 'text-[#C5FF66]'
                      }`}
                    >
                      {m.quant_note}
                    </p>
                  )}
                </div>
              ))}
            </div>

            {activeRun.state === 'PENDING_APPROVAL' && (
              <form onSubmit={handleChatSubmit} className="flex gap-2">
                <label htmlFor="hitl-chat-input" className="sr-only">
                  Diskusi harga dengan agen
                </label>
                <input
                  id="hitl-chat-input"
                  type="text"
                  value={chatInput}
                  onChange={(e) => setChatInput(e.target.value)}
                  placeholder="Tanya skenario diskon atau paket hemat (mis. paket sop Rp15.000)..."
                  className="h-10 flex-1 rounded-lg border border-[#333333] bg-[#141414] px-3 text-xs text-white placeholder:text-[#656567] focus:border-[#9EFF00]"
                />
                <button
                  type="submit"
                  disabled={discussing || !chatInput.trim()}
                  className="btn-tactile inline-flex h-10 items-center gap-1.5 rounded-lg border border-[#333333] bg-[#262626] px-3.5 text-xs font-medium text-white hover:border-[#4C4C4D] disabled:opacity-40"
                >
                  <Send className="h-3.5 w-3.5 text-[#9EFF00]" aria-hidden="true" />
                  Hitung
                </button>
              </form>
            )}
          </div>

          {/* Final HITL Action Bar */}
          <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-[#262626] pt-3.5">
            {activeRun.state === 'PENDING_APPROVAL' ? (
              <>
                <span className="font-mono-data text-[11px] text-[#98989A]">
                  Floor modal: {formatIdr(activeRun.proposed_payload.floor_price_per_kg)}/kg
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={deciding}
                    onClick={() => handleDecision('reject')}
                    className="btn-tactile inline-flex h-9 items-center gap-1.5 rounded-lg border border-[#333333] bg-[#262626] px-3.5 text-xs font-medium text-[#E6E6E6] hover:border-[#4C4C4D] hover:text-white"
                  >
                    <XCircle className="h-3.5 w-3.5 text-[#98989A]" aria-hidden="true" />
                    Reject
                  </button>
                  <button
                    type="button"
                    disabled={deciding}
                    onClick={() => handleDecision('approve')}
                    className="btn-tactile inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#9EFF00] px-4 text-xs font-semibold text-[#191919] hover:bg-[#B1FF33] disabled:opacity-50"
                  >
                    <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                    {deciding ? 'Mengeksekusi...' : 'Approve & Execute'}
                  </button>
                </div>
              </>
            ) : (
              <div className="flex w-full flex-wrap items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#9EFF00]">
                  <FileCheck2 className="h-4 w-4" aria-hidden="true" />
                  Status: {activeRun.state}
                </span>
                {activeRun.pdf_doc_id && (
                  <a
                    href={`/api/documents/${activeRun.pdf_doc_id}`}
                    className="btn-tactile inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#9EFF00] px-3.5 text-xs font-semibold text-[#191919] hover:bg-[#B1FF33]"
                  >
                    <Download className="h-3.5 w-3.5" aria-hidden="true" />
                    Unduh Laporan PDF
                  </a>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {/* MODE GAS: Smart Procurement & Supplier Comparison */}
      {activeRun && activeRun.proposed_payload.mode === 'MODE_GAS' && (
        <div className="rounded-xl border border-[#333333] bg-[#191919] p-4">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#262626] pb-3">
            <div className="flex items-center gap-2.5">
              <RakaAvatar size={34} />
              <div>
                <h3 className="text-sm font-semibold text-white">
                  Mode GAS · {activeRun.proposed_payload.product_name}
                </h3>
                <p className="text-xs text-[#98989A]">
                  {activeRun.proposed_payload.weather_reason}
                </p>
              </div>
            </div>
            <span className="inline-flex items-center gap-1.5 rounded-md border border-[#9EFF00]/25 bg-[#1D2912] px-2 py-1 font-mono-data text-[10.5px] font-semibold text-[#9EFF00]">
              <Truck className="h-3.5 w-3.5" aria-hidden="true" />
              DRAF PO
            </span>
          </div>

          {/* Binance-grade Tabular Supplier Ranking */}
          <div className="mt-3 overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-[#262626] text-[11px] text-[#98989A]">
                  <th className="py-2 font-medium">Pemasok Lokal</th>
                  <th className="py-2 text-right font-medium">Harga/kg</th>
                  <th className="py-2 text-right font-medium">Jarak</th>
                  <th className="py-2 text-right font-medium">Skor</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#262626]">
                {activeRun.proposed_payload.ranked_suppliers.map((sup) => {
                  const chosen =
                    activeRun.proposed_payload.mode === 'MODE_GAS' &&
                    sup.supplier_id === activeRun.proposed_payload.selected_supplier_id;
                  return (
                    <tr
                      key={sup.supplier_id}
                      onClick={() =>
                        activeRun.state === 'PENDING_APPROVAL' &&
                        sendDiscuss({ supplier_id: sup.supplier_id })
                      }
                      className={`transition-colors ${
                        chosen ? 'bg-[#9EFF00]/10 font-semibold' : 'hover:bg-[#242424]'
                      } ${activeRun.state === 'PENDING_APPROVAL' ? 'cursor-pointer' : ''}`}
                    >
                      <td className="py-2.5 pr-2 text-white">
                        {sup.supplier_name}
                        <span className="block text-[10.5px] font-normal text-[#98989A]">
                          {sup.location} · Kapasitas {sup.daily_capacity_kg} kg/hr
                        </span>
                      </td>
                      <td className="py-2.5 text-right font-mono-data text-[#E6E6E6]">
                        {formatIdr(sup.unit_price)}
                      </td>
                      <td className="py-2.5 text-right font-mono-data text-[#98989A]">
                        {sup.distance_km} km
                      </td>
                      <td className="py-2.5 text-right font-mono-data font-semibold text-[#9EFF00]">
                        {sup.composite_score}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {activeRun.state === 'PENDING_APPROVAL' && (
            <div className="mt-3.5 rounded-lg border border-[#262626] bg-[#1F1F1F] p-3.5">
              <div className="flex items-center justify-between text-xs">
                <label htmlFor="gas-qty-slider" className="font-semibold text-white">
                  Jumlah PO: {activeRun.proposed_payload.recommended_qty_kg} kg
                </label>
                <span className="font-mono-data font-semibold text-[#C5FF66]">
                  Total PO {formatIdr(activeRun.proposed_payload.total_po_cost)}
                </span>
              </div>
              <input
                id="gas-qty-slider"
                type="range"
                min={5}
                max={60}
                step={5}
                disabled={discussing}
                value={activeRun.proposed_payload.recommended_qty_kg}
                onChange={(e) => sendDiscuss({ po_qty_kg: Number(e.target.value) })}
                className="mt-2.5 w-full"
              />
              <p className="mt-1.5 font-mono-data text-[11px] text-[#9EFF00]">
                Proyeksi laba kotor penjualan: +
                {formatIdr(activeRun.proposed_payload.expected_gross_profit)}
              </p>
            </div>
          )}

          {/* Final HITL Buttons for GAS */}
          <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-[#262626] pt-3.5">
            {activeRun.state === 'PENDING_APPROVAL' ? (
              <>
                <span className="text-xs text-[#98989A]">
                  Pemasok:{' '}
                  <strong className="text-[#E6E6E6]">
                    {activeRun.proposed_payload.selected_supplier_name}
                  </strong>
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={deciding}
                    onClick={() => handleDecision('reject')}
                    className="btn-tactile inline-flex h-9 items-center gap-1.5 rounded-lg border border-[#333333] bg-[#262626] px-3.5 text-xs font-medium text-[#E6E6E6] hover:border-[#4C4C4D] hover:text-white"
                  >
                    <XCircle className="h-3.5 w-3.5 text-[#98989A]" aria-hidden="true" />
                    Reject
                  </button>
                  <button
                    type="button"
                    disabled={deciding}
                    onClick={() => handleDecision('approve')}
                    className="btn-tactile inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#9EFF00] px-4 text-xs font-semibold text-[#191919] hover:bg-[#B1FF33] disabled:opacity-50"
                  >
                    <ShieldCheck className="h-4 w-4" aria-hidden="true" />
                    {deciding ? 'Menerbitkan PO...' : 'Approve & Terbitkan PO'}
                  </button>
                </div>
              </>
            ) : (
              <div className="flex w-full flex-wrap items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#9EFF00]">
                  <FileCheck2 className="h-4 w-4" aria-hidden="true" />
                  PO Diterbitkan ({activeRun.state})
                </span>
                {activeRun.pdf_doc_id && (
                  <a
                    href={`/api/documents/${activeRun.pdf_doc_id}`}
                    className="btn-tactile inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#9EFF00] px-3.5 text-xs font-semibold text-[#191919] hover:bg-[#B1FF33]"
                  >
                    <Download className="h-3.5 w-3.5" aria-hidden="true" />
                    Unduh PO PDF
                  </a>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {activeRun && activeRun.proposed_payload.mode === 'NORMAL' && (
        <div className="rounded-xl border border-[#9EFF00]/25 bg-[#1D2912]/70 p-4 text-xs text-[#D8FF99]">
          <p className="font-semibold text-[#9EFF00]">
            Cabang NORMAL: {activeRun.proposed_payload.product_name}
          </p>
          <p className="mt-1 text-[#E6E6E6]">{activeRun.proposed_payload.message}</p>
        </div>
      )}

      {error && (
        <p
          role="alert"
          className="rounded-lg border border-[#FF5C5C]/30 bg-[#2E1616] px-3 py-2 text-xs font-medium text-[#FF5C5C]"
        >
          {error}
        </p>
      )}
    </section>
  );
}
