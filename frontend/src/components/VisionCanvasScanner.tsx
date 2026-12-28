'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Camera,
  Maximize2,
  Minimize2,
  Move,
  RotateCcw,
  ScanLine,
  Upload,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import type { Product, VisionScanResult } from '@/lib/types';

interface Props {
  products: Product[];
  selectedProductId: string;
  onSelectProduct: (id: string) => void;
  latestScan: VisionScanResult | null;
  onScanComplete: (scan: VisionScanResult, updatedProducts: Product[]) => void;
  busy: boolean;
  setBusy: (b: boolean) => void;
}

type FitMode = 'contain' | 'cover';

const CANVAS_W = 640;
const CANVAS_H = 360;
const MIN_ZOOM = 0.4;
const MAX_ZOOM = 2.5;

const SAMPLES = [
  { key: 'tomat_segar', label: 'Tomat Segar', productId: 'prod-tomat', hint: 'Grade A' },
  { key: 'tomat_layu', label: 'Tomat Mulai Layu', productId: 'prod-tomat', hint: 'Mode REM' },
  { key: 'bayam_layu', label: 'Bayam Mulai Layu', productId: 'prod-bayam', hint: 'Mode REM' },
  { key: 'rak_kritis', label: 'Rak Campuran Kritis', productId: 'prod-selada', hint: 'Kritis' },
] as const;

function drawStudioBackdrop(ctx: CanvasRenderingContext2D, w: number, h: number) {
  const bg = ctx.createLinearGradient(0, 0, w, h);
  bg.addColorStop(0, '#1C1C1C');
  bg.addColorStop(1, '#111111');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  ctx.strokeStyle = 'rgba(255, 255, 255, 0.04)';
  ctx.lineWidth = 1;
  for (let x = 48; x < w; x += 48) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, h);
    ctx.stroke();
  }
  for (let y = 48; y < h; y += 48) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(w, y);
    ctx.stroke();
  }

  ctx.strokeStyle = 'rgba(158, 255, 0, 0.25)';
  ctx.lineWidth = 1;
  for (let x = 24; x < w; x += 24) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, x % 72 === 0 ? 9 : 4);
    ctx.stroke();
  }
  for (let y = 24; y < h; y += 24) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(y % 72 === 0 ? 9 : 4, y);
    ctx.stroke();
  }
}

function drawSampleScene(ctx: CanvasRenderingContext2D, w: number, h: number, sampleKey: string) {
  drawStudioBackdrop(ctx, w, h);

  if (sampleKey === 'tomat_segar' || sampleKey === 'tomat_layu') {
    const wilted = sampleKey === 'tomat_layu';
    const centers = [
      { cx: w * 0.31, cy: h * 0.46, r: 58 },
      { cx: w * 0.69, cy: h * 0.52, r: 52 },
    ];
    for (const t of centers) {
      const g = ctx.createRadialGradient(t.cx - 16, t.cy - 18, 6, t.cx, t.cy, t.r);
      if (wilted) {
        g.addColorStop(0, '#D4623B');
        g.addColorStop(0.55, '#99281A');
        g.addColorStop(1, '#4C100C');
      } else {
        g.addColorStop(0, '#FF7552');
        g.addColorStop(0.45, '#DC1F18');
        g.addColorStop(1, '#68080A');
      }
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.ellipse(t.cx, t.cy, t.r, t.r * 0.9, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = wilted ? 'rgba(255,220,190,0.22)' : 'rgba(255,255,255,0.52)';
      ctx.beginPath();
      ctx.ellipse(t.cx - t.r * 0.3, t.cy - t.r * 0.32, t.r * 0.2, t.r * 0.1, -0.4, 0, Math.PI * 2);
      ctx.fill();

      if (wilted) {
        ctx.fillStyle = 'rgba(56, 20, 12, 0.45)';
        ctx.beginPath();
        ctx.ellipse(t.cx + 14, t.cy + 10, 14, 9, 0.3, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.fillStyle = wilted ? '#595826' : '#2E7D32';
      ctx.beginPath();
      ctx.moveTo(t.cx, t.cy - t.r * 0.78);
      ctx.lineTo(t.cx - 18, t.cy - t.r * 0.56);
      ctx.lineTo(t.cx, t.cy - t.r * 0.64);
      ctx.lineTo(t.cx + 18, t.cy - t.r * 0.56);
      ctx.closePath();
      ctx.fill();
    }
  } else if (sampleKey === 'bayam_layu') {
    const leaves = [
      { cx: w * 0.33, cy: h * 0.48, rx: 68, ry: 36, rot: -0.35, color: '#4B6B2E' },
      { cx: w * 0.7, cy: h * 0.52, rx: 56, ry: 32, rot: 0.4, color: '#61742A' },
      { cx: w * 0.5, cy: h * 0.34, rx: 50, ry: 26, rot: 0.12, color: '#787D2E' },
    ];
    for (const l of leaves) {
      ctx.save();
      ctx.translate(l.cx, l.cy);
      ctx.rotate(l.rot);
      ctx.fillStyle = l.color;
      ctx.beginPath();
      ctx.ellipse(0, 0, l.rx, l.ry, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(214, 186, 66, 0.65)';
      ctx.lineWidth = 3;
      ctx.stroke();
      ctx.restore();
    }
  } else {
    ctx.fillStyle = '#525A26';
    ctx.beginPath();
    ctx.ellipse(w * 0.29, h * 0.46, 66, 52, -0.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(110, 68, 24, 0.6)';
    ctx.beginPath();
    ctx.ellipse(w * 0.24, h * 0.36, 28, 20, 0.2, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#8A2218';
    ctx.beginPath();
    ctx.ellipse(w * 0.7, h * 0.52, 52, 46, 0.1, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(42, 12, 8, 0.58)';
    ctx.beginPath();
    ctx.ellipse(w * 0.73, h * 0.57, 20, 14, -0.3, 0, Math.PI * 2);
    ctx.fill();
  }
}

function getUploadedImageRect(
  img: HTMLImageElement,
  canvasW: number,
  canvasH: number,
  fitMode: FitMode,
  zoom: number,
  offsetX: number,
  offsetY: number
) {
  const baseScale =
    fitMode === 'contain'
      ? Math.min(canvasW / img.width, canvasH / img.height)
      : Math.max(canvasW / img.width, canvasH / img.height);
  const scale = baseScale * zoom;
  const dw = img.width * scale;
  const dh = img.height * scale;
  const dx = (canvasW - dw) / 2 + offsetX;
  const dy = (canvasH - dh) / 2 + offsetY;
  return { dx, dy, dw, dh };
}

export function VisionCanvasScanner({
  products,
  selectedProductId,
  onSelectProduct,
  latestScan,
  onScanComplete,
  busy,
  setBusy,
}: Props) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [activeSample, setActiveSample] = useState<string>('tomat_segar');
  const [uploadedImage, setUploadedImage] = useState<HTMLImageElement | null>(null);
  const [fitMode, setFitMode] = useState<FitMode>('contain');
  const [zoom, setZoom] = useState<number>(1);
  const [offset, setOffset] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [needsRescan, setNeedsRescan] = useState<boolean>(false);
  const [dragging, setDragging] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  const dragStartRef = useRef<{
    clientX: number;
    clientY: number;
    startX: number;
    startY: number;
  } | null>(null);

  // Redraw canvas whenever image, framing controls, sample, or bounding boxes update
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const w = canvas.width;
    const h = canvas.height;

    ctx.clearRect(0, 0, w, h);

    if (uploadedImage) {
      drawStudioBackdrop(ctx, w, h);
      const { dx, dy, dw, dh } = getUploadedImageRect(
        uploadedImage,
        w,
        h,
        fitMode,
        zoom,
        offset.x,
        offset.y
      );
      ctx.drawImage(uploadedImage, dx, dy, dw, dh);

      // Show subtle scanner alignment corners while the user is resizing/repositioning
      if (needsRescan) {
        const pad = 26;
        const corner = 20;
        ctx.strokeStyle = 'rgba(158, 255, 0, 0.75)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(pad, pad + corner);
        ctx.lineTo(pad, pad);
        ctx.lineTo(pad + corner, pad);
        ctx.moveTo(w - pad - corner, pad);
        ctx.lineTo(w - pad, pad);
        ctx.lineTo(w - pad, pad + corner);
        ctx.moveTo(pad, h - pad - corner);
        ctx.lineTo(pad, h - pad);
        ctx.lineTo(pad + corner, h - pad);
        ctx.moveTo(w - pad - corner, h - pad);
        ctx.lineTo(w - pad, h - pad);
        ctx.lineTo(w - pad, h - pad - corner);
        ctx.stroke();
      }
    } else {
      drawSampleScene(ctx, w, h, latestScan?.sample_key || activeSample);
    }

    // Draw bounding boxes only when synced with current image framing
    if (latestScan && latestScan.boxes.length > 0 && !(uploadedImage && needsRescan)) {
      for (const box of latestScan.boxes) {
        const bx = box.x * w;
        const by = box.y * h;
        const bw = box.w * w;
        const bh = box.h * h;
        const strokeColor =
          box.status === 'SEGAR'
            ? '#9EFF00'
            : box.status === 'MULAI_LAYU'
            ? '#F5B942'
            : '#FF5C5C';

        ctx.strokeStyle = strokeColor;
        ctx.lineWidth = 2;
        ctx.strokeRect(bx, by, bw, bh);

        const tick = 12;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(bx, by + tick);
        ctx.lineTo(bx, by);
        ctx.lineTo(bx + tick, by);
        ctx.moveTo(bx + bw - tick, by);
        ctx.lineTo(bx + bw, by);
        ctx.lineTo(bx + bw, by + tick);
        ctx.moveTo(bx, by + bh - tick);
        ctx.lineTo(bx, by + bh);
        ctx.lineTo(bx + tick, by + bh);
        ctx.moveTo(bx + bw - tick, by + bh);
        ctx.lineTo(bx + bw, by + bh);
        ctx.lineTo(bx + bw, by + bh - tick);
        ctx.stroke();

        const tag = `${box.label} ${box.freshness_score}%`;
        ctx.font = '600 11px "IBM Plex Mono", monospace';
        const tw = ctx.measureText(tag).width + 14;
        const ty = Math.max(6, by - 22);
        ctx.fillStyle = strokeColor;
        ctx.fillRect(bx, ty, tw, 20);
        ctx.fillStyle = '#191919';
        ctx.fillText(tag, bx + 7, ty + 14);
      }
    }
  }, [activeSample, uploadedImage, fitMode, zoom, offset, latestScan, needsRescan]);

  // Smooth wheel zoom directly over the canvas when an uploaded photo is active
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !uploadedImage) return;

    const handleWheel = (e: WheelEvent) => {
      e.preventDefault();
      const step = e.deltaY < 0 ? 0.1 : -0.1;
      setZoom((prev) => Number(Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, prev + step)).toFixed(2)));
      setNeedsRescan(true);
    };

    canvas.addEventListener('wheel', handleWheel, { passive: false });
    return () => canvas.removeEventListener('wheel', handleWheel);
  }, [uploadedImage]);

  const scanFramedUpload = useCallback(
    async (
      img: HTMLImageElement,
      mode: FitMode,
      zoomVal: number,
      offVal: { x: number; y: number }
    ) => {
      setError(null);
      setBusy(true);

      try {
        // Render exact user-framed & resized composition to a clean offscreen canvas
        const framed = document.createElement('canvas');
        framed.width = CANVAS_W;
        framed.height = CANVAS_H;
        const fctx = framed.getContext('2d');
        let framedDataUrl = '';
        let vitality = 72;

        if (fctx) {
          fctx.fillStyle = '#141414';
          fctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
          const { dx, dy, dw, dh } = getUploadedImageRect(
            img,
            CANVAS_W,
            CANVAS_H,
            mode,
            zoomVal,
            offVal.x,
            offVal.y
          );
          fctx.drawImage(img, dx, dy, dw, dh);
          framedDataUrl = framed.toDataURL('image/jpeg', 0.92);

          // Sample ONLY visible pixels of the actual photo (exclude dark letterbox padding)
          const sx = Math.max(0, Math.floor(dx));
          const sy = Math.max(0, Math.floor(dy));
          const ex = Math.min(CANVAS_W, Math.ceil(dx + dw));
          const ey = Math.min(CANVAS_H, Math.ceil(dy + dh));
          const sw = Math.max(1, ex - sx);
          const sh = Math.max(1, ey - sy);

          const sample = document.createElement('canvas');
          sample.width = 64;
          sample.height = 64;
          const sctx = sample.getContext('2d');
          if (sctx) {
            sctx.drawImage(framed, sx, sy, sw, sh, 0, 0, 64, 64);
            const pixels = sctx.getImageData(0, 0, 64, 64).data;
            let satSum = 0;
            let brownCount = 0;
            for (let i = 0; i < pixels.length; i += 4) {
              const r = pixels[i];
              const g = pixels[i + 1];
              const b = pixels[i + 2];
              const max = Math.max(r, g, b);
              const min = Math.min(r, g, b);
              const sat = max === 0 ? 0 : (max - min) / max;
              satSum += sat;
              if (r > 70 && r < 145 && g > 45 && g < 110 && b < 65) brownCount++;
            }
            const avgSat = satSum / (64 * 64);
            const brownRatio = brownCount / (64 * 64);
            vitality = Math.round(Math.max(30, Math.min(95, 45 + avgSat * 68 - brownRatio * 75)));
          }
        }

        const res = await fetch('/api/vision/scan', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            product_id: selectedProductId,
            image_data_url: framedDataUrl,
            pixel_vitality_hint: vitality,
          }),
        });
        const data = await res.json();
        if (data.ok) {
          setNeedsRescan(false);
          onScanComplete(data.scan, data.products);
        } else {
          setError(data.error || 'Gagal memindai foto unggahan.');
        }
      } catch {
        setError('Koneksi ke server Vision terputus.');
      } finally {
        setBusy(false);
      }
    },
    [onScanComplete, selectedProductId, setBusy]
  );

  async function runSampleScan(sampleKey: string, productId: string) {
    setError(null);
    setBusy(true);
    setUploadedImage(null);
    setFitMode('contain');
    setZoom(1);
    setOffset({ x: 0, y: 0 });
    setNeedsRescan(false);
    setActiveSample(sampleKey);
    onSelectProduct(productId);

    try {
      const res = await fetch('/api/vision/scan', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ sample_key: sampleKey, product_id: productId }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        setError(data.error || 'Pemindaian gagal.');
      } else {
        onScanComplete(data.scan, data.products);
      }
    } catch {
      setError('Gagal terhubung ke endpoint Vision Scanner.');
    } finally {
      setBusy(false);
    }
  }

  function handleFileUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    e.target.value = '';
    setError(null);

    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = String(reader.result || '');
      const img = new Image();
      img.onload = async () => {
        setUploadedImage(img);
        setFitMode('contain');
        setZoom(1);
        setOffset({ x: 0, y: 0 });
        setNeedsRescan(false);
        await scanFramedUpload(img, 'contain', 1, { x: 0, y: 0 });
      };
      img.src = dataUrl;
    };
    reader.readAsDataURL(file);
  }

  function handlePointerDown(e: React.PointerEvent<HTMLCanvasElement>) {
    if (!uploadedImage) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    setDragging(true);
    dragStartRef.current = {
      clientX: e.clientX,
      clientY: e.clientY,
      startX: offset.x,
      startY: offset.y,
    };
  }

  function handlePointerMove(e: React.PointerEvent<HTMLCanvasElement>) {
    if (!dragging || !dragStartRef.current || !canvasRef.current) return;
    const rect = canvasRef.current.getBoundingClientRect();
    const scaleX = CANVAS_W / Math.max(1, rect.width);
    const scaleY = CANVAS_H / Math.max(1, rect.height);
    const dx = (e.clientX - dragStartRef.current.clientX) * scaleX;
    const dy = (e.clientY - dragStartRef.current.clientY) * scaleY;
    setOffset({
      x: Math.max(-CANVAS_W * 0.75, Math.min(CANVAS_W * 0.75, dragStartRef.current.startX + dx)),
      y: Math.max(-CANVAS_H * 0.75, Math.min(CANVAS_H * 0.75, dragStartRef.current.startY + dy)),
    });
    setNeedsRescan(true);
  }

  function handlePointerUp(e: React.PointerEvent<HTMLCanvasElement>) {
    if (!dragging) return;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    setDragging(false);
    dragStartRef.current = null;
  }

  function adjustZoom(delta: number) {
    setZoom((prev) => Number(Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, prev + delta)).toFixed(2)));
    setNeedsRescan(true);
  }

  function switchFitMode(nextMode: FitMode) {
    setFitMode(nextMode);
    setZoom(1);
    setOffset({ x: 0, y: 0 });
    setNeedsRescan(true);
  }

  function resetFraming() {
    setFitMode('contain');
    setZoom(1);
    setOffset({ x: 0, y: 0 });
    setNeedsRescan(true);
  }

  const activeProduct = products.find((p) => p.id === selectedProductId) || products[0];

  return (
    <section aria-labelledby="vision-scanner-title" className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 id="vision-scanner-title" className="text-sm font-semibold text-white">
            Vision Freshness Scanner
          </h2>
          <p className="mt-0.5 text-xs text-[#98989A]">
            Pilih sampel bawaan atau unggah foto, lalu atur ukuran dan posisi foto di kotak pemindai.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <label htmlFor="vision-target-sku" className="sr-only">
            Target Komoditas
          </label>
          <select
            id="vision-target-sku"
            value={selectedProductId}
            onChange={(e) => onSelectProduct(e.target.value)}
            className="h-9 rounded-lg border border-[#333333] bg-[#191919] px-3 text-xs font-medium text-[#E6E6E6] focus:border-[#9EFF00]"
          >
            {products
              .filter((p) => p.category !== 'Paket Hemat')
              .map((p) => (
                <option key={p.id} value={p.id} className="bg-[#191919] text-white">
                  {p.name} · {p.batch_code}
                </option>
              ))}
          </select>

          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            onChange={handleFileUpload}
            className="hidden"
          />
          <button
            type="button"
            disabled={busy}
            onClick={() => fileInputRef.current?.click()}
            className="btn-tactile inline-flex h-9 items-center gap-1.5 rounded-lg border border-[#333333] bg-[#262626] px-3 text-xs font-medium text-[#E6E6E6] hover:border-[#4C4C4D] hover:text-white disabled:opacity-50"
          >
            <Upload className="h-3.5 w-3.5 text-[#9EFF00]" aria-hidden="true" />
            Unggah Foto
          </button>
        </div>
      </div>

      {/* Balanced 4-Column Sample Selector */}
      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
        {SAMPLES.map((s) => {
          const isSelected = !uploadedImage && (latestScan?.sample_key || activeSample) === s.key;
          return (
            <button
              key={s.key}
              type="button"
              disabled={busy}
              onClick={() => runSampleScan(s.key, s.productId)}
              className={`btn-tactile flex flex-col items-start rounded-xl border px-3 py-2.5 text-left ${
                isSelected
                  ? 'border-[#9EFF00] bg-[#262626] text-white'
                  : 'border-[#262626] bg-[#191919] text-[#E6E6E6] hover:border-[#333333] hover:bg-[#222222]'
              }`}
            >
              <span className="text-xs font-semibold leading-tight">{s.label}</span>
              <span
                className={`mt-1 font-mono-data text-[11px] ${
                  isSelected ? 'text-[#9EFF00]' : 'text-[#98989A]'
                }`}
              >
                {s.hint}
              </span>
            </button>
          );
        })}
      </div>

      {/* Optical Inspection Canvas Frame */}
      <div className="preserve-dark overflow-hidden rounded-xl border border-[#262626] bg-[#141414]">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#262626] px-3.5 py-2 text-xs">
          <span className="inline-flex items-center gap-1.5 font-mono-data text-[11px] font-semibold text-[#9EFF00]">
            <Camera className="h-3.5 w-3.5" aria-hidden="true" />
            DOCK CAM 01
          </span>
          <span className="font-mono-data text-[11px] text-[#98989A]">
            {activeProduct ? `${activeProduct.name} · ${activeProduct.batch_code}` : 'Siap pindai'}
          </span>
        </div>

        <div className="relative bg-[#111111]">
          <canvas
            ref={canvasRef}
            width={CANVAS_W}
            height={CANVAS_H}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerCancel={handlePointerUp}
            className={`block aspect-[16/9] w-full select-none ${
              uploadedImage
                ? dragging
                  ? 'cursor-grabbing touch-none'
                  : 'cursor-grab touch-none'
                : ''
            }`}
            aria-label="Kanvas hasil pemindaian kesegaran produk"
          />

          {uploadedImage && (
            <span className="pointer-events-none absolute right-2.5 bottom-2.5 inline-flex items-center gap-1 rounded-md border border-[#333333] bg-[#141414]/85 px-2 py-1 font-mono-data text-[10px] text-[#E6E6E6] backdrop-blur-sm">
              <Move className="h-3 w-3 text-[#9EFF00]" aria-hidden="true" />
              Seret untuk geser · Scroll untuk zoom
            </span>
          )}
        </div>

        {/* Interactive Photo Resize & Framing Controls (shown when a custom photo is uploaded) */}
        {uploadedImage && (
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#262626] bg-[#161616] px-3.5 py-2.5">
            {/* Fit Mode Toggle */}
            <div className="inline-flex rounded-lg border border-[#2E2E2E] bg-[#1F1F1F] p-0.5">
              <button
                type="button"
                onClick={() => switchFitMode('contain')}
                className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-[11px] font-medium transition-colors ${
                  fitMode === 'contain'
                    ? 'bg-[#2E2E2E] text-[#9EFF00]'
                    : 'text-[#98989A] hover:text-white'
                }`}
              >
                <Minimize2 className="h-3 w-3" aria-hidden="true" />
                Pas 100%
              </button>
              <button
                type="button"
                onClick={() => switchFitMode('cover')}
                className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-[11px] font-medium transition-colors ${
                  fitMode === 'cover'
                    ? 'bg-[#2E2E2E] text-[#9EFF00]'
                    : 'text-[#98989A] hover:text-white'
                }`}
              >
                <Maximize2 className="h-3 w-3" aria-hidden="true" />
                Isi Penuh
              </button>
            </div>

            {/* Zoom Controls */}
            <div className="flex flex-1 items-center gap-2 min-w-[175px] max-w-[270px]">
              <button
                type="button"
                aria-label="Perkecil foto"
                onClick={() => adjustZoom(-0.1)}
                className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md border border-[#333333] bg-[#242424] text-[#E6E6E6] hover:border-[#4C4C4D] hover:text-white"
              >
                <ZoomOut className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
              <input
                type="range"
                aria-label="Ukuran foto di kotak pemindai"
                min={MIN_ZOOM}
                max={MAX_ZOOM}
                step={0.05}
                value={zoom}
                onChange={(e) => {
                  setZoom(Number(e.target.value));
                  setNeedsRescan(true);
                }}
                className="w-full"
              />
              <button
                type="button"
                aria-label="Perbesar foto"
                onClick={() => adjustZoom(0.1)}
                className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md border border-[#333333] bg-[#242424] text-[#E6E6E6] hover:border-[#4C4C4D] hover:text-white"
              >
                <ZoomIn className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
              <span className="w-10 shrink-0 text-right font-mono-data text-[11px] text-[#E6E6E6]">
                {Math.round(zoom * 100)}%
              </span>
            </div>

            {/* Reset & Rescan Actions */}
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={resetFraming}
                title="Reset ukuran & posisi foto"
                className="btn-tactile inline-flex h-8 items-center gap-1 rounded-lg border border-[#333333] bg-[#242424] px-2.5 text-[11px] font-medium text-[#E6E6E6] hover:border-[#4C4C4D] hover:text-white"
              >
                <RotateCcw className="h-3 w-3" aria-hidden="true" />
                Reset
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => scanFramedUpload(uploadedImage, fitMode, zoom, offset)}
                className={`btn-tactile inline-flex h-8 items-center gap-1.5 rounded-lg px-3 text-xs font-semibold transition-colors disabled:opacity-50 ${
                  needsRescan
                    ? 'bg-[#9EFF00] text-[#191919] hover:bg-[#B1FF33]'
                    : 'border border-[#333333] bg-[#262626] text-[#9EFF00] hover:border-[#9EFF00]/60'
                }`}
              >
                <ScanLine className="h-3.5 w-3.5" aria-hidden="true" />
                {busy ? 'Memindai...' : 'Pindai Area'}
              </button>
            </div>
          </div>
        )}

        {/* Result Footer Strip */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#262626] bg-[#191919] px-3.5 py-2.5 text-xs">
          {uploadedImage && needsRescan ? (
            <div className="flex w-full flex-wrap items-center justify-between gap-2">
              <span className="text-[#C5FF66]">
                Ukuran atau posisi foto disesuaikan. Klik <strong>Pindai Area</strong> untuk memperbarui hasil deteksi.
              </span>
              <span className="font-mono-data text-[11px] text-[#98989A]">
                {Math.round(zoom * 100)}% · {fitMode === 'contain' ? 'Pas 100%' : 'Isi Penuh'}
              </span>
            </div>
          ) : latestScan ? (
            <>
              <div className="min-w-0 flex-1">
                <span className="font-mono-data font-semibold text-[#9EFF00]">
                  Skor {latestScan.overall_score}/100 · {latestScan.status}
                </span>
                <span className="ml-2 text-[#E6E6E6]">{latestScan.summary}</span>
              </div>
              <span className="shrink-0 font-mono-data text-[11px] text-[#98989A]">
                {latestScan.boxes.length} objek
              </span>
            </>
          ) : (
            <div className="flex w-full flex-wrap items-center justify-between gap-2 text-[#98989A]">
              <span>Klik sampel foto di atas atau unggah foto untuk menjalankan pemindaian.</span>
              <button
                type="button"
                disabled={busy}
                onClick={() => runSampleScan('tomat_layu', 'prod-tomat')}
                className="btn-tactile inline-flex items-center gap-1.5 rounded-lg bg-[#9EFF00] px-3 py-1.5 text-xs font-semibold text-[#191919] hover:bg-[#B1FF33]"
              >
                <ScanLine className="h-3.5 w-3.5" aria-hidden="true" />
                Pindai Sekarang
              </button>
            </div>
          )}
        </div>
      </div>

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
