# RAKSA — AI Agent Pengendali Kesegaran, Harga & Pasokan Pangan

> **Radar Kesegaran & Aksi Harga** | Tech League 2026 — Cabang *Software Development* (GDGoC IPB University)  
> Tema: *"Agentic Era: Human-AI Collaboration in the Digital Economy"*

RAKSA adalah aplikasi web *Split-Screen* dengan agen AI untuk pemilik toko sayur, buah segar, dan koperasi pangan UMKM. Sistem memantau kondisi kesegaran stok melalui *Vision Bounding Box*, sensor suhu IoT, data cuaca, dan umur simpan *batch*, menghitung batas aman harga serta kebutuhan pasokan secara deterministik, lalu berhenti di *Human-in-the-Loop (HITL) Approval Gate* agar pemilik dapat berdiskusi harga sebelum mengeksekusi perubahan ke toko online, dokumen PO PDF, dan notifikasi Telegram.

---

## Key Features

1. **Multi-Source Data & Freshness Sensing:** Import CSV/Google Sheets, *Vision Freshness Scanner* (Gemini 2.5 Flash *Bounding Box* + 3 foto sampel), endpoint IoT (`POST /api/iot/telemetry`), kalibrasi cuaca Open-Meteo, serta grafik pemantauan *real-time*.
2. **Dual-Mode Autonomous Agent & Python Quant Engine:** Percabangan adaptif antara **Mode REM** (*Fresh-Rescue Shield*: blokir restock, diskon aman di atas HPP, atau paket masak *bundling*) dan **Mode GAS** (*Smart Procurement*: pilih pemasok terbaik & susun PO) dengan kalkulasi deterministik Python.
3. **Pricing Co-Pilot & HITL Approval Gate:** Penjeda eksekusi (`PENDING_APPROVAL`) dilengkapi *interactive slider*, diskusi harga multi-turn bersama agen, serta aksi **Approve / Modify / Reject** ber-*Idempotency Key*.
4. **Live Split-Screen Execution & Audit Trail:** Mutasi *real-time* katalog toko sayur online (lengkap dengan uji keranjang belanja), penerbitan PDF resmi ke Supabase Storage, notifikasi Telegram, dan *audit log* ekspor CSV.

---

## Tech Stack

* **Frontend:** Next.js 15 (App Router), TypeScript, Tailwind CSS, HTML5 Canvas, Recharts, Server-Sent Events (SSE)
* **Backend & AI:** Python 3.12+, FastAPI, LangGraph, Pydantic, Gemini 2.5 Flash API, ReportLab
* **Database & Storage:** Supabase (PostgreSQL 16 + Supabase Storage)
* **Integrasi Eksternal & Infra:** Open-Meteo API, Telegram Bot API, Docker Compose, Vercel, Railway/Render

---

## System Prerequisites

* **Node.js** `>= 20.x` dan `npm`
* **Python** `>= 3.11`
* **Docker & Docker Compose** (opsional untuk menjalankan stack lengkap secara lokal)
* Akun **Supabase** (PostgreSQL + Storage) dan **Google AI Studio** (`GEMINI_API_KEY`)

---

## Environment Variables

Salin file contoh menjadi `.env` pada folder `backend/` dan `frontend/`:

### `backend/.env`
```env
DATABASE_URL=postgresql://raksa:raksa_dev@localhost:5432/raksa
GEMINI_API_KEY=your_gemini_api_key
SUPABASE_URL=https://your-project.supabase.co
SUPABASE_KEY=your_supabase_service_role_key
SUPABASE_BUCKET=raksa-assets
TELEGRAM_BOT_TOKEN=optional_telegram_bot_token
TELEGRAM_CHAT_ID=optional_telegram_chat_id
FRONTEND_ORIGIN=http://localhost:3000
```

### `frontend/.env.local`
```env
NEXT_PUBLIC_API_BASE_URL=http://localhost:8000
```

---

## Getting Started

### Opsi 1: Jalankan dengan Docker Compose
```bash
git clone https://github.com/LiZUie/Raksa---agent.git
cd Raksa---agent
cp backend/.env.example backend/.env
docker compose up --build
```

### Opsi 2: Jalankan Manual (Lokal)

**Backend:**
```bash
cd backend
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
pytest
uvicorn app.main:app --reload --port 8000
```

**Frontend:**
```bash
cd frontend
npm install
npm run dev
```

Buka `http://localhost:3000` di browser dan `http://localhost:8000/docs` untuk dokumentasi API Swagger.

---

## Usage Example

1. Klik **Muat Dataset Demo** pada panel atas (atau unggah file CSV stok).
2. Pilih salah satu foto sampel (mis. *Tomat Mulai Layu*) di **Vision Scanner** dan geser suhu sensor IoT ke `32°C`.
3. Klik **Jalankan Agen** pada *batch* Tomat Merah dan amati proses *Live Trace* saat agen memanggil sensor, Open-Meteo, SQL, dan *Python Quant Engine*.
4. Pada **HITL Approval Gate**, ketik pertanyaan diskusi harga (contoh: *"Jika digabung wortel jadi paket sop Rp15.000, apakah masih untung?"*) atau geser *slider* diskon, lalu klik **Approve & Terapkan**.
5. Lihat katalog Toko Sayur Online di panel kanan langsung memunculkan promo *Fresh-Rescue* yang dapat dites dimasukkan ke keranjang belanja, beserta tautan unduh PDF dan jejak auditnya.

---

## Demo Credentials

Aplikasi web dapat diakses langsung **tanpa login** untuk memudahkan peninjauan dan *smoke test* (*role* default: **Pengelola Toko Tani Mandiri — Data Sintetis**).

* **Live App URL:** `[Akan diisi setelah deploy ke Vercel]`
* **API Docs URL:** `[Akan diisi setelah deploy ke Railway/Render]`

---

## License & Acknowledgments

* **Lisensi:** MIT License.
* **Ucapan Terima Kasih & Sumber Data Publik:**
  * Data cuaca publik terbuka dari **Open-Meteo API** (`open-meteo.com`).
  * Referensi konteks *Food Loss and Waste* nasional dari Kajian **Kementerian PPN/Bappenas**.
  * Seluruh data produk, *batch* stok, pemasok, dan transaksi adalah **data sintetis/fiktif** untuk keperluan demonstrasi kompetisi Tech League 2026 GDGoC IPB University.
