# RAKSA Frontend — Smart Fresh-Produce Vision, IoT Telemetry & Agentic Pricing Co-Pilot

Aplikasi web frontend **RAKSA** berbasis **Next.js 15 (App Router)**, **TypeScript**, dan **Tailwind CSS** dengan tampilan Split-Screen untuk memantau kesegaran sayur (Vision Bounding Box), telemetri IoT & cuaca real-time, alur HITL Approval Gate, Storefront Live, dokumen PO PDF, dan jejak audit.

## Fitur Utama Frontend
- **Landing & Arsitektur (`/`, `/beranda`, `/platform`)**: Halaman utama, pengenalan platform, dan arsitektur sistem RAKSA.
- **Command Center (`/dashboard`)**:
  - Import Spreadsheet (CSV / Google Sheets), Scan Foto/Kamera Sayur (HTML5 Canvas Bounding Box + sampel), Simulator Suhu IoT, dan Grafik Real-Time (Recharts).
  - Daftar prioritas batch, Live Execution Trace (SSE), slider & diskusi harga HITL, tombol Approve / Reject.
  - Toko Sayur Online Live, tab PO PDF (`pdf-lib`), dan Audit Trail.
- **Next.js API Routes (`src/app/api/*`)**: Menjalankan simulasi & integrasi lokal secara mandiri (Vision via Gemini 2.5 Flash API jika `GEMINI_API_KEY` diisi, Open-Meteo cuaca, PDF generator, dan Telegram Bot webhook).

## Konfigurasi Environment
Salin `.env.example` menjadi `.env.local` (opsional, aplikasi tetap berjalan dalam mode simulasi lokal jika variabel API kosong):
```powershell
Copy-Item .env.example .env.local
```

## Menjalankan Lokal (Node.js)
```powershell
npm install
npm run dev
```
- Aplikasi berjalan di: `http://localhost:3000`
- Dashboard Command Center: `http://localhost:3000/dashboard`
- Platform & Arsitektur: `http://localhost:3000/platform`

## Menjalankan via Docker Compose
```powershell
docker compose up
```
Frontend akan berjalan di `http://localhost:3000`.
