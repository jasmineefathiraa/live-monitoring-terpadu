import { APP_CONFIG } from './config';
import type {
  AddSOResponse,
  AssignBulkResponse,
  FotoGetResponse,
  FotoUploadResponse,
  ImportResponse,
  ImportRow,
  LapanganActionStatus,
  ListResponse,
  LoginResponse,
  LogResponse,
  MutationResponse,
  ProfilingTokenResponse,
  Petugas,
  RevisiResponse,
  ServiceOrder,
  SOLogEntry,
  User,
} from './types';

export class ApiError extends Error {
  public readonly isNetworkError: boolean;

  constructor(message: string, isNetworkError = false) {
    super(message);
    this.name = 'ApiError';
    this.isNetworkError = isNetworkError;
  }
}

async function parseJsonResponse<T extends { ok: boolean; error?: string }>(
  response: Response
): Promise<T> {
  if (!response.ok) {
    throw new ApiError(
      `Permintaan gagal dengan status HTTP ${response.status}.`,
      false
    );
  }

  let parsed: T;
  try {
    parsed = (await response.json()) as T;
  } catch {
    throw new ApiError('Respons server tidak valid (bukan format JSON).', false);
  }

  if (!parsed || parsed.ok !== true) {
    throw new ApiError(
      parsed?.error || 'Terjadi kesalahan pada server. Silakan coba lagi.',
      false
    );
  }

  return parsed;
}

async function safeFetch(
  input: string,
  init?: RequestInit
): Promise<Response> {
  try {
    return await fetch(input, init);
  } catch (err) {
    if ((err as Error)?.name === 'AbortError') {
      throw err;
    }
    throw new ApiError(
      'Gagal terhubung ke server. Periksa koneksi internet Anda.',
      true
    );
  }
}

function postJson<T extends { ok: boolean; error?: string }>(
  payload: Record<string, unknown>
): Promise<T> {
  return safeFetch(APP_CONFIG.API_BASE_URL, {
    method: 'POST',
    headers: {
      'Content-Type': 'text/plain;charset=utf-8',
    },
    body: JSON.stringify(payload),
  }).then((res) => parseJsonResponse<T>(res));
}

function normalizeServiceOrder(raw: Partial<ServiceOrder>): ServiceOrder {
  return {
    ID_SO: String(raw.ID_SO ?? ''),
    Tanggal: String(raw.Tanggal ?? ''),
    Jenis: String(raw.Jenis ?? ''),
    ID_PLG: String(raw.ID_PLG ?? ''),
    Cycle: String(raw.Cycle ?? ''),
    Nama: String(raw.Nama ?? ''),
    Alamat: String(raw.Alamat ?? ''),
    Kecamatan: String(raw.Kecamatan ?? ''),
    PIC: String(raw.PIC ?? ''),
    Jml_Bill:
      raw.Jml_Bill === null || raw.Jml_Bill === undefined || raw.Jml_Bill === ('' as unknown)
        ? null
        : Number.isFinite(Number(raw.Jml_Bill))
          ? Number(raw.Jml_Bill)
          : null,
    Periode: String(raw.Periode ?? ''),
    Seri_Meter: String(raw.Seri_Meter ?? ''),
    Tanggal_Payment: String(raw.Tanggal_Payment ?? ''),
    Stand_Meter:
      raw.Stand_Meter === null || raw.Stand_Meter === undefined
        ? ''
        : String(raw.Stand_Meter),
    Segel: String(raw.Segel ?? ''),
    Tanggal_PD: String(raw.Tanggal_PD ?? ''),
    Tanggal_Pelaksanaan: String(raw.Tanggal_Pelaksanaan ?? ''),
    Keterangan: String(raw.Keterangan ?? ''),
    Pelaksana_File: String(raw.Pelaksana_File ?? ''),
    Petugas: String(raw.Petugas ?? ''),
    Petugas_Nama: String(raw.Petugas_Nama ?? ''),
    Status: String(raw.Status ?? ''),
    Latitude:
      raw.Latitude === null || raw.Latitude === undefined || raw.Latitude === ('' as unknown)
        ? null
        : Number.isFinite(Number(raw.Latitude))
          ? Number(raw.Latitude)
          : null,
    Longitude:
      raw.Longitude === null || raw.Longitude === undefined || raw.Longitude === ('' as unknown)
        ? null
        : Number.isFinite(Number(raw.Longitude))
          ? Number(raw.Longitude)
          : null,
    Foto: Array.isArray(raw.Foto)
      ? raw.Foto.map((id) => String(id)).filter(Boolean)
      : [],
    Sumber:
      String(raw.Sumber ?? '').trim().toLowerCase() === 'dadakan'
        ? 'Dadakan'
        : 'Dokumen',
    Waktu_Update: String(raw.Waktu_Update ?? ''),
    Sisa_Tagihan:
      raw.Sisa_Tagihan === null || raw.Sisa_Tagihan === undefined || raw.Sisa_Tagihan === ('' as unknown)
        ? null
        : Number.isFinite(Number(raw.Sisa_Tagihan))
          ? Number(raw.Sisa_Tagihan)
          : null,
    Prioritas:
      raw.Prioritas === null || raw.Prioritas === undefined || raw.Prioritas === ('' as unknown)
        ? null
        : Number.isFinite(Number(raw.Prioritas))
          ? Number(raw.Prioritas)
          : null,
    Zona: String(raw.Zona ?? ''),
    Catatan_SO: String(raw.Catatan_SO ?? ''),
  };
}

export async function loginWithCode(kode: string): Promise<User> {
  const params = new URLSearchParams({
    action: 'login',
    kode: kode.trim(),
  });
  const response = await safeFetch(
    `${APP_CONFIG.API_BASE_URL}?${params.toString()}`,
    { method: 'GET' }
  );
  const json = await parseJsonResponse<LoginResponse>(response);
  if (!json.user) {
    throw new ApiError('Data pengguna tidak ditemukan pada respons login.');
  }
  return json.user;
}

export async function fetchServiceOrders(
  kode: string,
  tanggal?: string,
  signal?: AbortSignal
): Promise<{
  serverTime: string;
  tanggal: string;
  tanggalList: string[];
  petugas: Petugas[];
  data: ServiceOrder[];
}> {
  const params = new URLSearchParams({
    action: 'list',
    kode: kode.trim(),
  });
  if (tanggal && tanggal.trim()) {
    params.set('tanggal', tanggal.trim());
  }

  const response = await safeFetch(
    `${APP_CONFIG.API_BASE_URL}?${params.toString()}`,
    { method: 'GET', signal }
  );
  const json = await parseJsonResponse<ListResponse>(response);

  return {
    serverTime: json.serverTime ?? '',
    tanggal: String(json.tanggal ?? ''),
    tanggalList: Array.isArray(json.tanggalList)
      ? json.tanggalList.map((d) => String(d)).filter(Boolean)
      : [],
    petugas: Array.isArray(json.petugas) ? json.petugas : [],
    data: Array.isArray(json.data)
      ? json.data.map((row) => normalizeServiceOrder(row))
      : [],
  };
}

export async function fetchSOLog(
  kode: string,
  id: string,
  signal?: AbortSignal
): Promise<SOLogEntry[]> {
  const params = new URLSearchParams({
    action: 'log',
    kode: kode.trim(),
    id: String(id),
  });
  const response = await safeFetch(
    `${APP_CONFIG.API_BASE_URL}?${params.toString()}`,
    { method: 'GET', signal }
  );
  const json = await parseJsonResponse<LogResponse>(response);
  return Array.isArray(json.data) ? json.data : [];
}

/** Token sesi untuk membuka aplikasi Profiling (hanya akun Collection). */
export async function fetchProfilingToken(
  kode: string,
  signal?: AbortSignal
): Promise<{ token: string; exp: number }> {
  const params = new URLSearchParams({
    action: 'profilingToken',
    kode: kode.trim(),
  });
  const response = await safeFetch(
    `${APP_CONFIG.API_BASE_URL}?${params.toString()}`,
    { method: 'GET', signal }
  );
  const json = await parseJsonResponse<ProfilingTokenResponse>(response);
  if (!json.token) {
    throw new ApiError('Server tidak mengembalikan token Profiling.', false);
  }
  return { token: json.token, exp: Number(json.exp ?? 0) };
}

export async function fetchSOFoto(
  kode: string,
  id: string,
  fileId: string,
  signal?: AbortSignal
): Promise<{ mime: string; data: string }> {
  const params = new URLSearchParams({
    action: 'foto',
    kode: kode.trim(),
    id: String(id),
    file: String(fileId),
  });
  const response = await safeFetch(
    `${APP_CONFIG.API_BASE_URL}?${params.toString()}`,
    { method: 'GET', signal }
  );
  const json = await parseJsonResponse<FotoGetResponse>(response);
  return {
    mime: json.mime || 'image/jpeg',
    data: json.data || '',
  };
}

export async function importServiceOrders(payload: {
  kode: string;
  tanggal: string;
  rows: ImportRow[];
}): Promise<ImportResponse> {
  return postJson<ImportResponse>({
    action: 'import',
    kode: payload.kode.trim(),
    tanggal: payload.tanggal,
    rows: payload.rows,
  });
}

export async function uploadSOFoto(payload: {
  kode: string;
  id: string;
  data: string;
}): Promise<FotoUploadResponse> {
  return postJson<FotoUploadResponse>({
    action: 'foto',
    kode: payload.kode.trim(),
    id: payload.id,
    data: payload.data,
  });
}

export async function updateSOStatus(payload: {
  kode: string;
  id: string;
  status: LapanganActionStatus;
  stand_meter: string;
  segel: string;
  keterangan: string;
}): Promise<MutationResponse> {
  return postJson<MutationResponse>({
    action: 'update',
    kode: payload.kode.trim(),
    id: payload.id,
    status: payload.status,
    stand_meter: payload.stand_meter,
    segel: payload.segel,
    keterangan: payload.keterangan,
  });
}

export async function assignSOPetugas(payload: {
  kode: string;
  id: string;
  petugas: string;
}): Promise<MutationResponse> {
  return postJson<MutationResponse>({
    action: 'assign',
    kode: payload.kode.trim(),
    id: payload.id,
    petugas: payload.petugas,
  });
}

export async function assignBulkSOPetugas(payload: {
  kode: string;
  petugas: string;
  ids: string[];
}): Promise<AssignBulkResponse> {
  return postJson<AssignBulkResponse>({
    action: 'assignbulk',
    kode: payload.kode.trim(),
    petugas: payload.petugas,
    ids: payload.ids,
  });
}

export async function addSO(payload: {
  kode: string;
  tanggal: string;
  id_plg: string;
  nama: string;
  alamat: string;
  cycle: string;
  pic: string;
  seri_meter: string;
  tanggal_payment: string;
  petugas: string;
  alasan: string;
}): Promise<AddSOResponse> {
  // Jenis selalu KPKT di server — jangan mengirim field jenis
  return postJson<AddSOResponse>({
    action: 'addso',
    kode: payload.kode.trim(),
    tanggal: payload.tanggal,
    id_plg: payload.id_plg,
    nama: payload.nama,
    alamat: payload.alamat,
    cycle: payload.cycle,
    pic: payload.pic,
    seri_meter: payload.seri_meter,
    tanggal_payment: payload.tanggal_payment,
    petugas: payload.petugas,
    alasan: payload.alasan,
  });
}

export async function revisiSO(payload: {
  kode: string;
  id: string;
  stand_meter: string;
  segel: string;
  alasan: string;
}): Promise<RevisiResponse> {
  return postJson<RevisiResponse>({
    action: 'revisi',
    kode: payload.kode.trim(),
    id: payload.id,
    stand_meter: payload.stand_meter,
    segel: payload.segel,
    alasan: payload.alasan,
  });
}
