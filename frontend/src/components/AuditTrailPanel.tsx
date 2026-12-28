'use client';

import React from 'react';
import { Download, FileSpreadsheet, FileText } from 'lucide-react';
import type { AuditLogEntry } from '@/lib/types';

interface Props {
  logs: AuditLogEntry[];
}

export function AuditTrailPanel({ logs }: Props) {
  function exportCsv() {
    const headers = ['Timestamp', 'Event', 'Actor', 'Mode', 'Summary', 'Details', 'PDF'];
    const rows = logs.map((l) => [
      l.timestamp,
      l.event_type,
      l.actor,
      l.mode || '-',
      `"${l.summary.replace(/"/g, '""')}"`,
      `"${l.details.replace(/"/g, '""')}"`,
      l.pdf_doc_id || '-',
    ]);
    const csv = [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `raksa-audit-trail-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-sm font-semibold text-white">
            Audit Trail, Dokumen PDF &amp; Log Telegram
          </h3>
          <p className="mt-0.5 text-xs text-[#98989A]">
            Rekam jejak kronologis pemindaian, diskusi HITL, mutasi stok, dan pengiriman webhook.
          </p>
        </div>
        <button
          type="button"
          onClick={exportCsv}
          className="btn-tactile inline-flex h-9 items-center gap-1.5 rounded-lg border border-[#333333] bg-[#262626] px-3 text-xs font-medium text-[#E6E6E6] hover:border-[#4C4C4D] hover:text-white"
        >
          <FileSpreadsheet className="h-3.5 w-3.5 text-[#9EFF00]" aria-hidden="true" />
          Ekspor CSV
        </button>
      </div>

      {logs.length === 0 ? (
        <p className="rounded-xl border border-dashed border-[#2E2E2E] bg-[#191919] px-4 py-6 text-center text-xs text-[#98989A]">
          Belum ada catatan audit. Jalankan pemindaian atau skenario agen untuk mulai mencatat riwayat.
        </p>
      ) : (
        <div className="divide-y divide-[#262626] overflow-hidden rounded-xl border border-[#262626] bg-[#191919]">
          {logs.map((entry) => (
            <div key={entry.id} className="space-y-1.5 px-4 py-3 text-xs transition-colors hover:bg-[#222222]">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="rounded border border-[#333333] bg-[#262626] px-1.5 py-0.5 font-mono-data text-[10px] font-semibold text-[#C5FF66]">
                    {entry.event_type}
                  </span>
                  <span className="font-semibold text-white">{entry.summary}</span>
                </div>
                <span className="font-mono-data text-[10.5px] text-[#656567]">
                  {new Date(entry.timestamp).toLocaleTimeString('id-ID', {
                    hour: '2-digit',
                    minute: '2-digit',
                    second: '2-digit',
                  })}
                </span>
              </div>

              <p className="text-[#98989A]">{entry.details}</p>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                <span className="text-[11px] text-[#656567]">Aktor: {entry.actor}</span>
                {entry.pdf_doc_id && (
                  <a
                    href={`/api/documents/${entry.pdf_doc_id}`}
                    className="btn-tactile inline-flex items-center gap-1 rounded-md bg-[#9EFF00] px-2.5 py-1 font-mono-data text-[11px] font-semibold text-[#191919] hover:bg-[#B1FF33]"
                  >
                    <FileText className="h-3 w-3" aria-hidden="true" />
                    <Download className="h-3 w-3" aria-hidden="true" />
                    Unduh {entry.pdf_doc_id}.pdf
                  </a>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
