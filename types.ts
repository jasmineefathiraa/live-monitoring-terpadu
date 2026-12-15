export type UserRole = 'Collection' | 'Technical' | 'CallCenter' | 'Lapangan';

export type SOJenis = 'TD' | 'PD' | 'KPKT' | string;

export type SOStatus =
  | 'Menunggu'
  | 'Ditugaskan'
  | 'Selesai'
  | 'Gagal'
  | string;

export type LapanganActionStatus = 'Selesai' | 'Gagal';

export type SOSumber = 'Dokumen' | 'Dadakan' | string;

export interface User {
  id: string;
  nama: string;
  peran: UserRole;
}

export interface Petugas {
  id: string;
  nama: string;
}

export interface ServiceOrder {
  ID_SO: string;
  Tanggal: string;
  Jenis: SOJenis;
  ID_PLG: string;
  Cycle: string;
  Nama: string;
  Alamat: string;
  Kecamatan: string;
  PIC: string;
  Jml_Bill: number | null;
  Periode: string;
  Seri_Meter: string;
  Tanggal_Payment: string;
  Stand_Meter: string | number;
  Segel: string;
  Tanggal_PD: string;
  Tanggal_Pelaksanaan: string;
  Keterangan: string;
  Pelaksana_File: string;
  Petugas: string;
  Petugas_Nama: string;
  Status: SOStatus;
  Latitude: number | null;
  Longitude: number | null;
  Foto: string[];
  Sumber: SOSumber;
  Waktu_Update: string;
  /** Dari Profiling Collection. Sisa_Tagihan hanya dikirim server ke Collection dan Technical. */
  Sisa_Tagihan?: number | null;
  Prioritas?: number | null;
  Zona?: string;
  Catatan_SO?: string;
}

export interface SOLogEntry {
  Waktu: string;
  Status_Lama: string;
  Status_Baru: string;
  Oleh: string;
  Keterangan?: string;
  Catatan?: string;
}

export interface ImportRow {
  jenis: 'TD' | 'PD' | 'KPKT';
  id_plg: string;
  cycle: string;
  nama: string;
  alamat: string;
  pic: string;
  jml_bill: string;
  periode: string;
  seri_meter: string;
  tanggal_payment: string;
  stand_meter: string;
  segel: string;
  tanggal_pd: string;
  tanggal_pelaksanaan: string;
  keterangan: string;
  pelaksana: string;
  lat: string;
  lng: string;
  /** Kolom tambahan dari file hasil Profiling Collection (opsional) */
  kecamatan?: string;
  sisa_tagihan?: string;
  prioritas?: string;
  zona?: string;
  catatan_so?: string;
}

export interface NewPetugasCredential {
  id: string;
  nama: string;
  kode: string;
}

export interface ApiBaseResponse {
  ok: boolean;
  error?: string;
}

export interface LoginResponse extends ApiBaseResponse {
  user?: User;
}

export interface ListResponse extends ApiBaseResponse {
  serverTime?: string;
  tanggal?: string;
  tanggalList?: string[];
  petugas?: Petugas[];
  data?: ServiceOrder[];
}

export interface LogResponse extends ApiBaseResponse {
  data?: SOLogEntry[];
}

export interface ProfilingTokenResponse extends ApiBaseResponse {
  token?: string;
  exp?: number;
}

export interface FotoGetResponse extends ApiBaseResponse {
  mime?: string;
  data?: string;
}

export interface FotoUploadResponse extends ApiBaseResponse {
  fileId?: string;
  jumlah?: number;
}

export interface ImportResponse extends ApiBaseResponse {
  tanggal?: string;
  baru?: number;
  diperbarui?: number;
  dilewati?: number;
  perJenis?: Record<string, number>;
  perStatus?: Record<string, number>;
  tanpaKoordinat?: number;
  petugasBaru?: NewPetugasCredential[];
}

export interface AssignBulkResponse extends ApiBaseResponse {
  ditugaskan?: number;
  dilewati?: number;
  petugas?: string;
}

export interface CoordItem {
  id_plg: string;
  lat: number;
  lng: number;
  sumber: string;
}

export interface AddSOResponse extends ApiBaseResponse {
  id?: string;
  status?: string;
  kecamatan?: string;
}

export interface RevisiResponse extends ApiBaseResponse {
  stand_meter?: string | number;
  segel?: string;
}

export interface MutationResponse extends ApiBaseResponse {
  message?: string;
}

export interface FilterState {
  search: string;
  jenis: string;
  status: string;
  sumber: string;
  kecamatan: string;
  pic: string;
  petugas: string;
}

export interface ToastItem {
  id: string;
  type: 'error' | 'success' | 'info';
  message: string;
}
