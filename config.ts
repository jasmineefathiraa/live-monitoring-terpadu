/**
 * Konfigurasi terpusat aplikasi Live Monitoring TD / PD / KPKT.
 * Ubah API_BASE_URL jika deployment Google Apps Script berubah.
 */
export const APP_CONFIG = {
  API_BASE_URL:
    'https://script.google.com/macros/s/AKfycbxgVEDy5dE5mslMRU--7oysHMc0bQtTErDUPMlKrqn3f6OA6BKmxW6TGmn_7akmc5Qk/exec',
  /**
   * Alamat aplikasi Profiling Pelanggan (Streamlit) yang ditampilkan di menu
   * "Profiling" (khusus Collection). Ganti dengan alamat deployment Anda.
   */
  PROFILING_APP_URL: 'https://GANTI-DENGAN-ALAMAT-APLIKASI-PROFILING.streamlit.app',
  POLL_INTERVAL_MS: 30_000,
  HIGHLIGHT_DURATION_MS: 4_500,
  GPS_TIMEOUT_MS: 8_000,
  IMPORT_CHUNK_SIZE: 500,
  MAX_PHOTOS_PER_SO: 5,
  PHOTO_MAX_DIMENSION: 1280,
  PHOTO_JPEG_QUALITY: 0.7,
  SESSION_STORAGE_KEY: 'live_monitoring_access_code',
  THEME_STORAGE_KEY: 'live_monitoring_theme',
} as const;
