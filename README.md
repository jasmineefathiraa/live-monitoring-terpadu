<div align="center">
<img width="1200" height="475" alt="GHBanner" src="https://ai.google.dev/static/site-assets/images/share-ais-513315318.png" />
</div>

# Run and deploy your AI Studio app

This contains everything you need to run your app locally.

View your app in AI Studio: https://ai.studio/apps/7d741d0b-fa8b-4a78-8b1c-76e2e76e262e

## Run Locally

**Prerequisites:**  Node.js


1. Install dependencies:
   `npm install`
2. Set the `GEMINI_API_KEY` in [.env.local](.env.local) to your Gemini API key
3. Run the app:
   `npm run dev`

---

## Versi terpadu (Live Monitoring + Profiling Collection)

Proyek ini adalah dashboard Live Monitoring TD / PD / KPKT yang sudah terhubung dengan aplikasi
Profiling Pelanggan (Streamlit). Isi perubahan:

- Menu **Profiling** (khusus akun Collection) menampilkan aplikasi Profiling di dalam website.
- Unggah file hasil Profiling (sheet `SO_FOTD`, `SO_FOPD`, `SO_KPKT`) dibaca langsung; data Sisa Tagihan,
  Prioritas, Zona, dan Catatan SO tampil di detail SO.
- Peta dan koordinat dihapus untuk meringankan aplikasi. Halaman dan library Excel/Profiling dimuat hanya
  saat dibuka, daftar SO dimuat bertahap (50 baris), dan pembaruan otomatis tiap 30 detik serta dilewati
  bila data tidak berubah.

Yang perlu diisi di `src/config.ts`: `API_BASE_URL` (alamat Web App Apps Script) dan `PROFILING_APP_URL`
(alamat aplikasi Profiling di Streamlit). Backend memakai `Code_terpadu.gs` (Google Apps Script).
