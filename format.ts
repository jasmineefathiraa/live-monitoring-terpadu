import { APP_CONFIG } from '../config';
import type { Petugas, ServiceOrder, SOStatus, UserRole } from '../types';

export const CANONICAL_STATUSES = [
  'Menunggu',
  'Ditugaskan',
  'Selesai',
  'Gagal',
] as const;

export const CANONICAL_JENIS = ['TD', 'PD', 'KPKT'] as const;

export const CANONICAL_SUMBER = ['Dokumen', 'Dadakan'] as const;

export const INDONESIAN_MONTHS = [
  'Januari',
  'Februari',
  'Maret',
  'April',
  'Mei',
  'Juni',
  'Juli',
  'Agustus',
  'September',
  'Oktober',
  'November',
  'Desember',
] as const;

export interface StatusStyleMeta {
  label: string;
  colorHex: string;
  textClass: string;
  dotBgClass: string;
  cardAccentClass: string;
  ringClass: string;
}

const STATUS_META_MAP: Record<string, StatusStyleMeta> = {
  Menunggu: {
    label: 'Menunggu',
    colorHex: '#64748B',
    textClass: 'text-slate-600 dark:text-slate-300',
    dotBgClass: 'bg-slate-500',
    cardAccentClass: 'text-slate-700 dark:text-slate-200',
    ringClass: 'ring-slate-400/50',
  },
  Ditugaskan: {
    label: 'Ditugaskan',
    colorHex: '#04509F',
    textClass: 'text-blue-700 dark:text-blue-400',
    dotBgClass: 'bg-blue-600',
    cardAccentClass: 'text-blue-700 dark:text-blue-400',
    ringClass: 'ring-blue-500/40',
  },
  Selesai: {
    label: 'Selesai',
    colorHex: '#16A34A',
    textClass: 'text-emerald-700 dark:text-emerald-400',
    dotBgClass: 'bg-emerald-600',
    cardAccentClass: 'text-emerald-700 dark:text-emerald-400',
    ringClass: 'ring-emerald-500/40',
  },
  Gagal: {
    label: 'Gagal',
    colorHex: '#DC2626',
    textClass: 'text-red-700 dark:text-red-400',
    dotBgClass: 'bg-red-600',
    cardAccentClass: 'text-red-700 dark:text-red-400',
    ringClass: 'ring-red-500/40',
  },
};

export function normalizeStatus(status: string | undefined | null): string {
  const s = String(status ?? '').trim();
  const lower = s.toLowerCase();
  if (lower === 'menunggu') return 'Menunggu';
  if (lower === 'ditugaskan' || lower === 'menuju lokasi') return 'Ditugaskan';
  if (lower === 'selesai') return 'Selesai';
  if (lower === 'gagal') return 'Gagal';
  return s || 'Menunggu';
}

export function getStatusMeta(status: SOStatus | string): StatusStyleMeta {
  const normalized = normalizeStatus(status);
  return (
    STATUS_META_MAP[normalized] ?? {
      label: normalized || 'Tidak Diketahui',
      colorHex: '#64748B',
      textClass: 'text-slate-600 dark:text-slate-300',
      dotBgClass: 'bg-slate-500',
      cardAccentClass: 'text-slate-700 dark:text-slate-200',
      ringClass: 'ring-slate-400/50',
    }
  );
}

export function normalizeJenis(jenis: string | undefined | null): string {
  const j = String(jenis ?? '').trim().toUpperCase();
  if (j.includes('KPKT') || j.includes('SEGEL') || j.includes('BUKA')) return 'KPKT';
  if (j.includes('PD') || j.includes('PERMANENT')) return 'PD';
  if (j.includes('TD') || j.includes('TEMPORARY')) return 'TD';
  return j || '-';
}

export function getJenisFullName(jenis: string | undefined | null): string {
  const code = normalizeJenis(jenis);
  switch (code) {
    case 'TD':
      return 'Temporary Disconnection (TD)';
    case 'PD':
      return 'Permanent Disconnection (PD)';
    case 'KPKT':
      return 'KPKT — Pembukaan Segel';
    default:
      return String(jenis || '-');
  }
}

export function getJenisShortLabel(jenis: string | undefined | null): string {
  const code = normalizeJenis(jenis);
  switch (code) {
    case 'TD':
      return 'TD';
    case 'PD':
      return 'PD';
    case 'KPKT':
      return 'KPKT';
    default:
      return String(jenis || '-');
  }
}

export function normalizeSumber(
  sumber: string | undefined | null
): 'Dokumen' | 'Dadakan' {
  const lower = String(sumber ?? '').trim().toLowerCase();
  if (lower === 'dadakan') return 'Dadakan';
  return 'Dokumen';
}

export function isDadakanSO(so: Pick<ServiceOrder, 'Sumber'>): boolean {
  return normalizeSumber(so.Sumber) === 'Dadakan';
}

export function getRoleLabel(peran: UserRole | string): string {
  switch (peran) {
    case 'Collection':
      return 'Collection';
    case 'Technical':
      return 'Technical';
    case 'CallCenter':
      return 'Call Center';
    case 'Lapangan':
      return 'Petugas Lapangan';
    default:
      return peran;
  }
}

export function parseCoordinate(
  value: number | string | null | undefined
): number | null {
  if (value === null || value === undefined || value === '') return null;
  const cleaned =
    typeof value === 'string' ? value.trim().replace(',', '.') : value;
  const num = Number(cleaned);
  if (!Number.isFinite(num) || num === 0) return null;
  return num;
}

export function getValidCoordinates(
  so: Pick<ServiceOrder, 'Latitude' | 'Longitude'>
): { lat: number; lng: number } | null {
  const lat = parseCoordinate(so.Latitude);
  const lng = parseCoordinate(so.Longitude);
  if (lat === null || lng === null) return null;
  if (lat < -90 || lat > 90 || lng < -180 || lng > 180) return null;
  return { lat, lng };
}

export function parseLatLngPair(
  raw: string
): { lat: number; lng: number } | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const parts = trimmed.split(/[,\s;]+/).filter(Boolean);
  if (parts.length !== 2) return null;
  const lat = Number(parts[0]);
  const lng = Number(parts[1]);
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
  if (lat === 0 || lng === 0) return null;
  if (lat < -90 || lat > 90 || lng < -180 || lng > 180) return null;
  return { lat, lng };
}

export function getTodayWibIso(now = new Date()): string {
  const formatter = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Jakarta',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  });
  return formatter.format(now);
}

export function formatIsoToDmy(iso: string | undefined | null): string {
  if (!iso) return '-';
  const match = String(iso).trim().match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!match) return String(iso);
  return `${match[3]}/${match[2]}/${match[1]}`;
}

export function formatIsoForTdPdFilename(iso: string): string {
  const match = String(iso).trim().match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) return `Laporan_Hasil_Pekerjaan_SO_TD___PD_${iso}.xlsx`;
  const year = match[1];
  const monthIdx = Number(match[2]) - 1;
  const day = Number(match[3]);
  const monthName = INDONESIAN_MONTHS[monthIdx] ?? match[2];
  return `Laporan_Hasil_Pekerjaan_SO_TD___PD_${day}${monthName}_${year}.xlsx`;
}

export function formatIsoForKpktFilename(iso: string): string {
  const match = String(iso).trim().match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) return `Laporan_Hasil_Pekerjaan_SO_KPKT_${iso}.xlsx`;
  return `Laporan_Hasil_Pekerjaan_SO_KPKT_${match[3]}-${match[2]}-${match[1]}.xlsx`;
}

export function formatClockTime(date: Date): string {
  const hh = String(date.getHours()).padStart(2, '0');
  const mm = String(date.getMinutes()).padStart(2, '0');
  const ss = String(date.getSeconds()).padStart(2, '0');
  return `${hh}:${mm}:${ss}`;
}

export function formatDateTimeDisplay(raw: string | undefined | null): string {
  if (!raw) return '-';
  const trimmed = String(raw).trim();
  if (!trimmed) return '-';
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
    return formatIsoToDmy(trimmed);
  }
  const parsed = new Date(trimmed);
  if (!Number.isNaN(parsed.getTime()) && trimmed.includes('T')) {
    return new Intl.DateTimeFormat('id-ID', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: false,
    }).format(parsed);
  }
  return trimmed;
}

export function isFilledValue(value: string | number | null | undefined): boolean {
  if (value === null || value === undefined) return false;
  return String(value).trim() !== '';
}

export function formatRupiah(value: number | string | null | undefined): string {
  if (value === null || value === undefined || String(value).trim() === '') return '';
  const n = Number(value);
  if (!Number.isFinite(n)) return '';
  return `Rp ${Math.round(n).toLocaleString('id-ID')}`;
}

export function hasPakaiAirWarning(periode: string | undefined | null): boolean {
  return String(periode ?? '').toUpperCase().includes('PAKAI AIR');
}

export function getDisplayPetugasName(
  so: Pick<ServiceOrder, 'Petugas' | 'Petugas_Nama'>,
  petugasList: Petugas[]
): string {
  const direct = String(so.Petugas_Nama ?? '').trim();
  if (direct) return direct;
  const raw = String(so.Petugas ?? '').trim();
  if (!raw) return 'Belum ada petugas';
  const matchById = petugasList.find((p) => String(p.id).trim() === raw);
  if (matchById) return matchById.nama;
  const matchByName = petugasList.find(
    (p) => p.nama.trim().toLowerCase() === raw.toLowerCase()
  );
  if (matchByName) return matchByName.nama;
  return raw;
}

export function resolvePetugasName(
  petugasField: string | undefined | null,
  petugasList: Petugas[]
): string {
  const raw = String(petugasField ?? '').trim();
  if (!raw) return 'Belum ada petugas';
  const matchById = petugasList.find((p) => String(p.id).trim() === raw);
  if (matchById) return matchById.nama;
  const matchByName = petugasList.find(
    (p) => p.nama.trim().toLowerCase() === raw.toLowerCase()
  );
  if (matchByName) return matchByName.nama;
  return raw;
}

export function resolvePetugasId(
  petugasField: string | undefined | null,
  petugasList: Petugas[]
): string {
  const raw = String(petugasField ?? '').trim();
  if (!raw) return '';
  const matchById = petugasList.find((p) => String(p.id).trim() === raw);
  if (matchById) return String(matchById.id);
  const matchByName = petugasList.find(
    (p) => p.nama.trim().toLowerCase() === raw.toLowerCase()
  );
  if (matchByName) return String(matchByName.id);
  return raw;
}

export function getLapanganSortPriority(status: string): number {
  const normalized = normalizeStatus(status);
  switch (normalized) {
    case 'Ditugaskan':
      return 0;
    case 'Menunggu':
      return 1;
    case 'Gagal':
      return 2;
    case 'Selesai':
      return 3;
    default:
      return 4;
  }
}

export function isTerminalStatus(status: string): boolean {
  const normalized = normalizeStatus(status);
  return normalized === 'Selesai' || normalized === 'Gagal';
}

export function getCurrentPositionSafe(): Promise<{
  lat: number | null;
  lng: number | null;
}> {
  return new Promise((resolve) => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      resolve({ lat: null, lng: null });
      return;
    }

    navigator.geolocation.getCurrentPosition(
      (pos) => {
        resolve({
          lat: Number(pos.coords.latitude.toFixed(6)),
          lng: Number(pos.coords.longitude.toFixed(6)),
        });
      },
      () => {
        resolve({ lat: null, lng: null });
      },
      {
        enableHighAccuracy: true,
        timeout: APP_CONFIG.GPS_TIMEOUT_MS,
        maximumAge: 15_000,
      }
    );
  });
}

export function buildGoogleMapsSearchUrl(alamat: string, kecamatan?: string): string {
  const query = [alamat, kecamatan].filter(Boolean).join(', ');
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}`;
}

/**
 * Menghasilkan kalimat informasi status yang mudah dibacakan oleh agen Call Center
 * kepada pelanggan melalui telepon.
 */
export function buildCallCenterScript(
  so: ServiceOrder,
  petugasName: string
): string {
  const status = normalizeStatus(so.Status);
  const jenis = normalizeJenis(so.Jenis);

  const pekerjaanFrasa =
    jenis === 'KPKT'
      ? 'pembukaan segel (KPKT)'
      : jenis === 'TD'
        ? 'pemutusan sementara (TD)'
        : jenis === 'PD'
          ? 'pemutusan permanen (PD)'
          : `layanan ${so.Jenis}`;

  const nama = so.Nama || 'Bapak/Ibu';
  const idPlg = so.ID_PLG ? ` dengan ID pelanggan ${so.ID_PLG}` : '';
  const hasPetugas =
    petugasName &&
    petugasName !== 'Belum ada petugas' &&
    petugasName !== 'Belum ditugaskan';
  const namaPetugasFrasa = hasPetugas ? ` atas nama ${petugasName}` : '';

  switch (status) {
    case 'Menunggu':
      return `Selamat pagi/siang Bapak/Ibu ${nama}. Permintaan ${pekerjaanFrasa}${idPlg} (No. SO ${so.ID_SO}) sudah tercatat dalam sistem kami dan saat ini sedang menunggu penjadwalan petugas. Mohon kesediaannya untuk menunggu informasi lanjutan dari tim kami.`;
    case 'Ditugaskan':
      return 'SO sudah ditugaskan ke petugas lapangan dan akan dikerjakan sesuai jadwal hari ini.';
    case 'Selesai':
      return `Selamat pagi/siang Bapak/Ibu ${nama}. Berdasarkan data terbaru kami, pekerjaan ${pekerjaanFrasa}${idPlg} (No. SO ${so.ID_SO}) telah selesai dilaksanakan oleh petugas lapangan${namaPetugasFrasa}${so.Waktu_Update ? ` pada ${formatDateTimeDisplay(so.Waktu_Update)}` : ''}.${so.Keterangan ? ` Keterangan petugas: ${so.Keterangan}.` : ''}`;
    case 'Gagal':
      return `Selamat pagi/siang Bapak/Ibu ${nama}. Mohon maaf, kunjungan petugas untuk ${pekerjaanFrasa}${idPlg} (No. SO ${so.ID_SO}) sebelumnya belum dapat diselesaikan.${so.Keterangan ? ` Keterangan dari lapangan: ${so.Keterangan}.` : ''} Kami akan membantu koordinasi penjadwalan ulang apabila diperlukan.`;
    default:
      return `Selamat pagi/siang Bapak/Ibu ${nama}. Status pekerjaan ${pekerjaanFrasa}${idPlg} (No. SO ${so.ID_SO}) saat ini tercatat "${status}".`;
  }
}
