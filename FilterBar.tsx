import { Calendar, RotateCcw, Search, X } from 'lucide-react';
import type { FilterState, Petugas, UserRole } from '../types';
import {
  CANONICAL_JENIS,
  CANONICAL_STATUSES,
  CANONICAL_SUMBER,
  formatIsoToDmy,
} from '../utils/format';

interface FilterBarProps {
  filters: FilterState;
  onChange: (next: FilterState) => void;
  tanggalList: string[];
  selectedTanggal: string;
  onSelectTanggal: (tanggal: string) => void;
  kecamatanOptions: string[];
  picOptions: string[];
  petugasOptions: Petugas[];
  userRole: UserRole;
  totalCount: number;
  filteredCount: number;
}

export function FilterBar({
  filters,
  onChange,
  tanggalList,
  selectedTanggal,
  onSelectTanggal,
  kecamatanOptions,
  picOptions,
  petugasOptions,
  userRole,
  totalCount,
  filteredCount,
}: FilterBarProps) {
  const hasActiveFilter =
    filters.search.trim() !== '' ||
    filters.jenis !== '' ||
    filters.status !== '' ||
    filters.sumber !== '' ||
    filters.kecamatan !== '' ||
    filters.pic !== '' ||
    filters.petugas !== '';

  const showPetugasFilter = userRole !== 'Lapangan';

  const handleReset = () => {
    onChange({
      search: '',
      jenis: '',
      status: '',
      sumber: '',
      kecamatan: '',
      pic: '',
      petugas: '',
    });
  };

  const selectBaseClass =
    'min-h-[42px] w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:ring-2 focus:ring-blue-600/20 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:focus:border-blue-500';

  return (
    <section
      aria-label="Filter dan pencarian SO"
      className="rounded-lg border border-slate-200 bg-white p-3.5 dark:border-slate-800 dark:bg-slate-900"
    >
      <div className="space-y-2.5">
        {/* Baris 1: Tanggal, Pencarian, Jenis, Status, Sumber */}
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-12">
          {/* Pilihan Tanggal */}
          <div className="sm:col-span-4 lg:col-span-2">
            <label htmlFor="filter-tanggal" className="sr-only">
              Tanggal SO
            </label>
            <div className="relative">
              <Calendar
                className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400"
                aria-hidden="true"
              />
              <select
                id="filter-tanggal"
                value={selectedTanggal}
                onChange={(e) => onSelectTanggal(e.target.value)}
                disabled={tanggalList.length === 0}
                className="min-h-[42px] w-full rounded-lg border border-slate-300 bg-white py-2 pr-3 pl-9 font-mono text-sm text-slate-900 focus:border-blue-600 focus:ring-2 focus:ring-blue-600/20 focus:outline-none disabled:opacity-60 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:focus:border-blue-500"
              >
                {tanggalList.length === 0 ? (
                  <option value="">Tanggal (-)</option>
                ) : (
                  tanggalList.map((tgl) => (
                    <option key={tgl} value={tgl}>
                      {formatIsoToDmy(tgl)}
                    </option>
                  ))
                )}
              </select>
            </div>
          </div>

          {/* Kolom Pencarian */}
          <div className="sm:col-span-8 lg:col-span-4">
            <label htmlFor="so-search-input" className="sr-only">
              Cari nama, ID PLG, ID SO, atau alamat
            </label>
            <div className="relative">
              <Search
                className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400"
                aria-hidden="true"
              />
              <input
                id="so-search-input"
                type="search"
                value={filters.search}
                onChange={(e) => onChange({ ...filters, search: e.target.value })}
                placeholder="Cari nama, ID PLG, no. SO, alamat..."
                className="min-h-[42px] w-full rounded-lg border border-slate-300 bg-white py-2 pr-9 pl-9 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:ring-2 focus:ring-blue-600/20 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:border-blue-500"
              />
              {filters.search && (
                <button
                  type="button"
                  onClick={() => onChange({ ...filters, search: '' })}
                  aria-label="Hapus pencarian"
                  className="absolute top-1/2 right-2 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                >
                  <X className="h-4 w-4" />
                </button>
              )}
            </div>
          </div>

          {/* Filter Jenis, Status, Sumber */}
          <div className="grid grid-cols-3 gap-2.5 sm:col-span-12 lg:col-span-6">
            <div>
              <label htmlFor="filter-jenis" className="sr-only">
                Filter Jenis
              </label>
              <select
                id="filter-jenis"
                value={filters.jenis}
                onChange={(e) => onChange({ ...filters, jenis: e.target.value })}
                className={selectBaseClass}
              >
                <option value="">Semua Jenis</option>
                {CANONICAL_JENIS.map((j) => (
                  <option key={j} value={j}>
                    {j === 'TD'
                      ? 'TD (Putus Sementara)'
                      : j === 'PD'
                        ? 'PD (Putus Permanen)'
                        : 'KPKT (Buka Segel)'}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="filter-status" className="sr-only">
                Filter Status
              </label>
              <select
                id="filter-status"
                value={filters.status}
                onChange={(e) => onChange({ ...filters, status: e.target.value })}
                className={selectBaseClass}
              >
                <option value="">Semua Status</option>
                {CANONICAL_STATUSES.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="filter-sumber" className="sr-only">
                Filter Sumber
              </label>
              <select
                id="filter-sumber"
                value={filters.sumber}
                onChange={(e) => onChange({ ...filters, sumber: e.target.value })}
                className={selectBaseClass}
              >
                <option value="">Semua Sumber</option>
                {CANONICAL_SUMBER.map((src) => (
                  <option key={src} value={src}>
                    {src}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </div>

        {/* Baris 2: Kecamatan, PIC, Petugas */}
        <div
          className={`grid grid-cols-2 gap-2.5 ${
            showPetugasFilter ? 'sm:grid-cols-3' : 'sm:grid-cols-2'
          }`}
        >
          <div>
            <label htmlFor="filter-kecamatan" className="sr-only">
              Filter Kecamatan
            </label>
            <select
              id="filter-kecamatan"
              value={filters.kecamatan}
              onChange={(e) =>
                onChange({ ...filters, kecamatan: e.target.value })
              }
              className={selectBaseClass}
            >
              <option value="">Semua Kecamatan</option>
              {kecamatanOptions.map((kec) => (
                <option key={kec} value={kec}>
                  {kec}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="filter-pic" className="sr-only">
              Filter PIC
            </label>
            <select
              id="filter-pic"
              value={filters.pic}
              onChange={(e) => onChange({ ...filters, pic: e.target.value })}
              className={selectBaseClass}
            >
              <option value="">Semua PIC</option>
              {picOptions.map((pic) => (
                <option key={pic} value={pic}>
                  {pic}
                </option>
              ))}
            </select>
          </div>

          {showPetugasFilter && (
            <div className="col-span-2 sm:col-span-1">
              <label htmlFor="filter-petugas" className="sr-only">
                Filter Petugas
              </label>
              <select
                id="filter-petugas"
                value={filters.petugas}
                onChange={(e) =>
                  onChange({ ...filters, petugas: e.target.value })
                }
                className={selectBaseClass}
              >
                <option value="">Semua Petugas</option>
                <option value="__UNASSIGNED__">Belum ada petugas</option>
                {petugasOptions.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.nama}
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>
      </div>

      {/* Baris info jumlah hasil & reset */}
      <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-2.5 text-xs text-slate-500 dark:border-slate-800/80 dark:text-slate-400">
        <div className="flex flex-wrap items-center gap-2.5">
          <p className="tabular-nums">
            Menampilkan{' '}
            <strong className="font-mono font-semibold text-slate-900 dark:text-slate-100">
              {filteredCount}
            </strong>{' '}
            dari{' '}
            <strong className="font-mono font-semibold text-slate-900 dark:text-slate-100">
              {totalCount}
            </strong>{' '}
            SO
          </p>
        </div>

        {hasActiveFilter && (
          <button
            type="button"
            onClick={handleReset}
            className="inline-flex min-h-[32px] items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium text-blue-700 transition-colors hover:bg-blue-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 dark:text-blue-400 dark:hover:bg-blue-950/60"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span>Reset filter</span>
          </button>
        )}
      </div>
    </section>
  );
}
