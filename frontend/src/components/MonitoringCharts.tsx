'use client';

import React from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { formatIdr } from '@/lib/quant-engine';
import type { IotReading, Product } from '@/lib/types';

interface Props {
  products: Product[];
  telemetry: IotReading[];
  layout?: 'stack' | 'grid';
}

export function MonitoringCharts({ products, telemetry, layout = 'stack' }: Props) {
  const baseProducts = products.filter((p) => p.category !== 'Paket Hemat');

  const barData = baseProducts.map((p) => {
    const riskFactor = p.status === 'KRITIS' ? 1 : p.status === 'MULAI_LAYU' ? 0.65 : 0.12;
    const atRiskValue = Math.round(p.stock_kg * p.hpp_per_kg * riskFactor);
    return {
      name: p.name.split(' ')[0],
      fullName: p.name,
      score: p.freshness_score,
      atRiskK: Math.round(atRiskValue / 1000),
      atRiskRaw: atRiskValue,
      status: p.status,
    };
  });

  const lineData = telemetry.map((t, i) => ({
    label:
      new Date(t.recorded_at).toLocaleTimeString('id-ID', {
        hour: '2-digit',
        minute: '2-digit',
      }) || `T-${i + 1}`,
    temp: t.temperature_c,
    rh: t.humidity_pct,
    bay: t.bay,
  }));

  const totalAtRisk = barData.reduce((acc, item) => acc + item.atRiskRaw, 0);

  return (
    <div
      className={
        layout === 'grid'
          ? 'grid grid-cols-1 gap-4 xl:grid-cols-2'
          : 'space-y-4'
      }
    >
      {/* Chart 1: Freshness Score & Shrinkage Risk */}
      <div className="rounded-xl border border-[#262626] bg-[#191919] p-4">
        <div className="mb-3.5 flex flex-wrap items-start justify-between gap-2">
          <div>
            <h3 className="text-sm font-semibold text-white">
              Skor Kesegaran &amp; Risiko Susut Komoditas
            </h3>
            <p className="mt-0.5 text-xs text-[#98989A]">
              Skor 0–100 per komoditas; otomatis bergerak saat scan foto atau suhu berubah.
            </p>
          </div>
          <div className="text-right">
            <span className="block text-[11px] text-[#98989A]">Nilai stok berisiko</span>
            <span className="font-mono-data text-sm font-bold text-[#FF5C5C]">
              {formatIdr(totalAtRisk)}
            </span>
          </div>
        </div>

        <div className="h-[185px] w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={barData} margin={{ top: 10, right: 8, left: -20, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#262626" vertical={false} />
              <XAxis
                dataKey="name"
                tick={{ fontSize: 11, fill: '#98989A' }}
                axisLine={{ stroke: '#262626' }}
                tickLine={false}
              />
              <YAxis
                domain={[0, 100]}
                tick={{ fontSize: 11, fill: '#656567' }}
                axisLine={false}
                tickLine={false}
              />
              <Tooltip
                cursor={{ fill: 'rgba(255, 255, 255, 0.03)' }}
                formatter={(value: number, name: string) =>
                  name === 'score'
                    ? [`${value}/100`, 'Skor Kesegaran']
                    : [`Rp${value}.000`, 'Nilai Berisiko']
                }
                contentStyle={{
                  backgroundColor: '#1F1F1F',
                  border: '1px solid #333333',
                  borderRadius: '10px',
                  fontSize: '12px',
                  color: '#FFFFFF',
                }}
                labelStyle={{ color: '#E6E6E6', fontWeight: 600, marginBottom: '2px' }}
                itemStyle={{ color: '#C5FF66' }}
              />
              <ReferenceLine
                y={75}
                stroke="#9EFF00"
                strokeOpacity={0.45}
                strokeDasharray="4 4"
              />
              <Bar dataKey="score" radius={[6, 6, 0, 0]} maxBarSize={38} isAnimationActive={false}>
                {barData.map((entry) => (
                  <Cell
                    key={entry.fullName}
                    fill={
                      entry.status === 'KRITIS'
                        ? '#FF5C5C'
                        : entry.status === 'MULAI_LAYU'
                        ? '#F5B942'
                        : '#9EFF00'
                    }
                  />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Chart 2: IoT Cold-Room Temperature & Humidity Trend (Dual-Axis) */}
      <div className="rounded-xl border border-[#262626] bg-[#191919] p-4">
        <div className="mb-3.5 flex flex-wrap items-start justify-between gap-2">
          <div>
            <h3 className="text-sm font-semibold text-white">
              Tren Suhu &amp; Kelembapan Ruang Pendingin
            </h3>
            <div className="mt-1 flex flex-wrap items-center gap-3 text-[11px] text-[#98989A]">
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-full bg-[#9EFF00]" aria-hidden="true" />
                Suhu (°C)
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-full bg-[#38BDF8]" aria-hidden="true" />
                Kelembapan (% RH)
              </span>
            </div>
          </div>
          {telemetry.length > 0 && (
            <span className="rounded-md border border-[#333333] bg-[#262626] px-2.5 py-1 font-mono-data text-[11px] font-semibold text-[#C5FF66]">
              {telemetry[telemetry.length - 1].temperature_c}°C ·{' '}
              <span className="text-[#7DD3FC]">
                {telemetry[telemetry.length - 1].humidity_pct}% RH
              </span>
            </span>
          )}
        </div>

        <div className="h-[185px] w-full">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={lineData} margin={{ top: 10, right: 6, left: -20, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#262626" vertical={false} />
              <XAxis
                dataKey="label"
                tick={{ fontSize: 11, fill: '#98989A' }}
                axisLine={{ stroke: '#262626' }}
                tickLine={false}
              />
              <YAxis
                yAxisId="temp"
                domain={[0, 40]}
                tick={{ fontSize: 11, fill: '#9EFF00' }}
                axisLine={false}
                tickLine={false}
              />
              <YAxis
                yAxisId="rh"
                orientation="right"
                domain={[40, 100]}
                tick={{ fontSize: 11, fill: '#38BDF8' }}
                axisLine={false}
                tickLine={false}
                width={32}
              />
              <Tooltip
                formatter={(value: number, name: string) =>
                  name === 'temp' ? [`${value}°C`, 'Suhu Ruang'] : [`${value}% RH`, 'Kelembapan']
                }
                contentStyle={{
                  backgroundColor: '#1F1F1F',
                  border: '1px solid #333333',
                  borderRadius: '10px',
                  fontSize: '12px',
                  color: '#FFFFFF',
                }}
                labelStyle={{ color: '#E6E6E6', fontWeight: 600, marginBottom: '2px' }}
              />
              <ReferenceLine
                yAxisId="temp"
                y={30}
                stroke="#FF5C5C"
                strokeDasharray="4 4"
                label={{
                  value: '30°C Kritis',
                  position: 'insideTopRight',
                  fontSize: 10,
                  fill: '#FF5C5C',
                }}
              />
              <Line
                yAxisId="temp"
                type="monotone"
                dataKey="temp"
                stroke="#9EFF00"
                strokeWidth={2.2}
                dot={{ r: 3.5, fill: '#191919', stroke: '#9EFF00', strokeWidth: 2 }}
                activeDot={{ r: 5, fill: '#9EFF00', stroke: '#191919', strokeWidth: 2 }}
                isAnimationActive={false}
              />
              <Line
                yAxisId="rh"
                type="monotone"
                dataKey="rh"
                stroke="#38BDF8"
                strokeWidth={2}
                strokeDasharray="5 3"
                dot={{ r: 3, fill: '#191919', stroke: '#38BDF8', strokeWidth: 1.8 }}
                activeDot={{ r: 5, fill: '#38BDF8', stroke: '#191919', strokeWidth: 2 }}
                isAnimationActive={false}
              />
            </LineChart>
          </ResponsiveContainer>
        </div>
      </div>
    </div>
  );
}
