"use client";

import { useCallback, useEffect, useState } from "react";
import type { EvaluateResponse, ProduceItem } from "@/lib/types";

const API_BASE = process.env.NEXT_PUBLIC_API_BASE_URL ?? "http://localhost:8000";

function formatIdr(value: number): string {
  return new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    maximumFractionDigits: 0,
  }).format(value);
}

export default function HomePage() {
  const [products, setProducts] = useState<ProduceItem[]>([]);
  const [roomTemp, setRoomTemp] = useState<number>(26.5);
  const [loading, setLoading] = useState<boolean>(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [evaluatingSku, setEvaluatingSku] = useState<string | null>(null);
  const [evalResult, setEvalResult] = useState<EvaluateResponse | null>(null);

  const loadDemoData = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await fetch(`${API_BASE}/api/inventory/demo`);
      if (!res.ok) {
        throw new Error(`Server mengembalikan status ${res.status}`);
      }
      const data = await res.json();
      setProducts(data.products ?? []);
      if (data.latest_telemetry?.temperature_c !== undefined) {
        setRoomTemp(Number(data.latest_telemetry.temperature_c));
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : "Gagal terhubung ke backend";
      setErrorMsg(`Tidak dapat memuat data dari backend (${API_BASE}): ${message}`);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadDemoData();
  }, [loadDemoData]);

  async function runQuantEvaluation(item: ProduceItem) {
    setEvaluatingSku(item.sku);
    setErrorMsg(null);
    try {
      const res = await fetch(`${API_BASE}/api/quant/evaluate`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sku: item.sku,
          hpp_idr: item.hpp_idr,
          normal_price_idr: item.normal_price_idr,
          stock_kg: item.stock_kg,
          min_stock_kg: item.min_stock_kg,
          base_shelf_life_days: item.base_shelf_life_days,
          elapsed_hours: item.elapsed_hours,
          room_temp_c: roomTemp,
          outdoor_temp_c: 29.0,
          humidity_pct: 80.0,
          rain_mm: 0.0,
          vision_score: item.vision_score,
          restock_blocked: item.restock_blocked,
        }),
      });
      if (!res.ok) {
        throw new Error(`Evaluasi gagal (${res.status})`);
      }
      const data: EvaluateResponse = await res.json();
      setEvalResult(data);
    } catch (err) {
      const message = err instanceof Error ? err.message : "Gagal menjalankan evaluasi";
      setErrorMsg(message);
    } finally {
      setEvaluatingSku(null);
    }
  }

  return (
    <div className="min-h-screen bg-slate-50 text-[#0F241D]">
      <header className="border-b-4 border-[#146C36] bg-[#0B3B2B] px-6 py-4 text-white">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4">
          <div>
            <p className="text-xs font-bold tracking-widest text-emerald-300">
              RADAR KESEGARAN &amp; AKSI HARGA
            </p>
            <h1 className="text-2xl font-extrabold tracking-tight">RAKSA Command Center</h1>
          </div>
          <div className="flex items-center gap-3">
            <span className="rounded border border-emerald-400/50 bg-emerald-950/60 px-3 py-1 text-xs font-semibold text-emerald-200">
              Suhu Rak Aktif: {roomTemp.toFixed(1)}°C
            </span>
            <button
              type="button"
              onClick={() => void loadDemoData()}
              className="rounded bg-[#146C36] px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-300"
            >
              Muat Ulang Data Demo
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-6 py-8">
        {errorMsg && (
          <div
            role="alert"
            className="mb-6 rounded border border-red-300 bg-red-50 px-4 py-3 text-sm text-red-900"
          >
            <p className="font-semibold">Koneksi Backend Belum Aktif</p>
            <p className="mt-1">{errorMsg}</p>
          </div>
        )}

        <div className="grid gap-6 lg:grid-cols-12">
          <section className="rounded border border-slate-200 bg-white p-5 lg:col-span-7">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-lg font-bold text-[#0F241D]">Daftar Batch Sayur Segar</h2>
              <span className="text-xs font-medium text-slate-600">
                Sumber: FastAPI Demo Seed
              </span>
            </div>

            {loading ? (
              <p className="py-8 text-sm text-slate-600">Memuat data batch dari server...</p>
            ) : products.length === 0 ? (
              <p className="py-8 text-sm text-slate-600">
                Belum ada data batch. Jalankan backend FastAPI lalu klik Muat Ulang Data Demo.
              </p>
            ) : (
              <div className="space-y-3">
                {products.map((item) => (
                  <div
                    key={item.id}
                    className="flex flex-wrap items-center justify-between gap-3 rounded border border-slate-200 bg-slate-50/70 p-4"
                  >
                    <div>
                      <p className="text-sm font-bold text-[#0F241D]">
                        {item.name} ({item.sku})
                      </p>
                      <p className="mt-1 text-xs text-slate-700">
                        Stok: {item.stock_kg} kg | HPP: {formatIdr(item.hpp_idr)} | Skor Vision:{" "}
                        {item.vision_score}%
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={evaluatingSku === item.sku}
                      onClick={() => void runQuantEvaluation(item)}
                      className="rounded bg-[#0B3B2B] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#146C36] disabled:opacity-60 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#146C36]"
                    >
                      {evaluatingSku === item.sku ? "Menganalisis..." : "Evaluasi Quant"}
                    </button>
                  </div>
                ))}
              </div>
            )}
          </section>

          <section className="rounded border border-slate-200 bg-white p-5 lg:col-span-5">
            <h2 className="mb-4 text-lg font-bold text-[#0F241D]">Hasil Evaluasi Quant Engine</h2>
            {!evalResult ? (
              <p className="rounded border border-dashed border-slate-300 bg-slate-50 p-4 text-sm text-slate-600">
                Pilih salah satu batch di sebelah kiri dan klik Evaluasi Quant untuk melihat rute
                Mode GAS, Mode REM, atau NORMAL.
              </p>
            ) : (
              <div className="space-y-3 text-sm">
                <div className="rounded bg-emerald-50 p-3 text-[#0F241D]">
                  <p className="text-xs font-bold text-[#146C36]">RUTE KEPUTUSAN</p>
                  <p className="mt-1 text-base font-extrabold">
                    {evalResult.sku}: {evalResult.mode}
                  </p>
                  <p className="mt-1 text-xs text-slate-700">
                    Status: {evalResult.freshness.status} (Skor{" "}
                    {evalResult.freshness.effective_freshness_score}%, sisa{" "}
                    {evalResult.freshness.remaining_days} hari)
                  </p>
                </div>

                {evalResult.rescue_plan && (
                  <div className="rounded border border-slate-200 p-3">
                    <p className="font-bold text-[#0F241D]">Rekomendasi Fresh-Rescue</p>
                    <p className="mt-1 text-xs text-slate-700">
                      Harga saran: {formatIdr(evalResult.rescue_plan.recommended_price_idr)} (Diskon{" "}
                      {evalResult.rescue_plan.discount_pct}%) | Batas aman HPP:{" "}
                      {formatIdr(evalResult.rescue_plan.break_even_price_idr)}
                    </p>
                    <p className="mt-1 text-xs font-semibold text-[#146C36]">
                      Kas terselamatkan: {formatIdr(evalResult.rescue_plan.recovered_cash_idr)}
                    </p>
                  </div>
                )}

                {evalResult.supplier_recommendations.length > 0 && (
                  <div className="rounded border border-slate-200 p-3">
                    <p className="font-bold text-[#0F241D]">Rekomendasi Pemasok (Mode GAS)</p>
                    <p className="mt-1 text-xs text-slate-700">
                      Prioritas 1: {evalResult.supplier_recommendations[0].supplier_name} (
                      {evalResult.supplier_recommendations[0].city}) | Estimasi PO:{" "}
                      {formatIdr(evalResult.supplier_recommendations[0].total_po_idr)}
                    </p>
                  </div>
                )}
              </div>
            )}
          </section>
        </div>
      </main>
    </div>
  );
}
