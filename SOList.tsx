import { useEffect, useState } from 'react';
import { Loader2, UserCheck, Users } from 'lucide-react';
import type { Petugas, ServiceOrder, UserRole } from '../types';
import {
  formatDateTimeDisplay,
  getDisplayPetugasName,
  getJenisShortLabel,
  getStatusMeta,
  hasPakaiAirWarning,
  isDadakanSO,
  resolvePetugasId,
} from '../utils/format';
import { ShapeIndicator } from './ShapeIndicator';

interface SOListProps {
  items: ServiceOrder[];
  petugasList: Petugas[];
  userRole: UserRole;
  selectedSOId: string | null;
  changedIds: Set<string>;
  onSelectSO: (soId: string) => void;
  onAssignPetugas: (soId: string, petugasId: string) => Promise<void>;
  assigningSOId: string | null;
  selectedBulkIds: Set<string>;
  onToggleBulkId: (soId: string) => void;
  onToggleSelectAllFiltered: () => void;
  onBulkAssign: (petugasId: string) => Promise<void>;
  isBulkAssigning: boolean;
  isLoading: boolean;
  /** Berubah saat filter/tanggal berubah: daftar kembali ke halaman pertama */
  resetKey?: string;
}

/** Jumlah baris yang digambar per tahap (daftar panjang dimuat bertahap agar ringan) */
const PAGE_SIZE = 50;

export function SOList({
  items,
  petugasList,
  userRole,
  selectedSOId,
  changedIds,
  onSelectSO,
  onAssignPetugas,
  assigningSOId,
  selectedBulkIds,
  onToggleBulkId,
  onToggleSelectAllFiltered,
  onBulkAssign,
  isBulkAssigning,
  isLoading,
  resetKey = '',
}: SOListProps) {
  const [draftAssignments, setDraftAssignments] = useState<
    Record<string, string>
  >({});
  const [bulkPetugasId, setBulkPetugasId] = useState('');
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);

  useEffect(() => {
    setVisibleCount(PAGE_SIZE);
  }, [resetKey]);

  // SO yang sedang dipilih selalu ikut tergambar walau berada di luar halaman
  const selectedIndex = selectedSOId
    ? items.findIndex((so) => so.ID_SO === selectedSOId)
    : -1;
  const shownCount = Math.min(
    items.length,
    Math.max(visibleCount, selectedIndex + 1)
  );
  const shownItems = items.slice(0, shownCount);
  const remainingCount = items.length - shownCount;

  const canAssign = userRole === 'Technical';

  const visibleSelectedCount = items.reduce(
    (acc, so) => (selectedBulkIds.has(so.ID_SO) ? acc + 1 : acc),
    0
  );
  const allFilteredSelected =
    items.length > 0 && visibleSelectedCount === items.length;

  if (isLoading && items.length === 0) {
    return (
      <div className="flex h-full flex-col overflow-hidden rounded-lg border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
        <div className="border-b border-slate-200 px-4 py-3 dark:border-slate-800">
          <div className="h-4 w-32 animate-pulse rounded bg-slate-200 dark:bg-slate-800" />
        </div>
        <div className="divide-y divide-slate-100 p-2 dark:divide-slate-800/80">
          {Array.from({ length: 6 }).map((_, idx) => (
            <div key={idx} className="space-y-2 px-3 py-3.5">
              <div className="flex justify-between gap-4">
                <div className="h-4 w-44 animate-pulse rounded bg-slate-200 dark:bg-slate-800" />
                <div className="h-4 w-20 animate-pulse rounded bg-slate-200 dark:bg-slate-800" />
              </div>
              <div className="h-3.5 w-3/4 animate-pulse rounded bg-slate-100 dark:bg-slate-800/70" />
              <div className="h-3 w-1/2 animate-pulse rounded bg-slate-100 dark:bg-slate-800/70" />
            </div>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="flex h-full flex-col overflow-hidden rounded-lg border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
      <div className="flex items-center justify-between gap-2 border-b border-slate-200 px-4 py-2.5 dark:border-slate-800">
        <div>
          <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            Daftar Service Order
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {userRole === 'Lapangan'
              ? 'Diurutkan: pekerjaan belum selesai lebih dulu'
              : 'Klik baris untuk melihat detail'}
          </p>
        </div>
        <span className="font-mono text-xs font-medium tabular-nums text-slate-500 dark:text-slate-400">
          {items.length} SO
        </span>
      </div>

      {/* Bilah Penugasan Massal khusus Technical */}
      {canAssign && items.length > 0 && (
        <div className="space-y-2 border-b border-slate-200 bg-slate-50/90 px-4 py-2.5 dark:border-slate-800 dark:bg-slate-950/60">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-200">
              <input
                type="checkbox"
                checked={allFilteredSelected}
                onChange={onToggleSelectAllFiltered}
                disabled={isBulkAssigning}
                className="h-4 w-4 rounded border-slate-300 text-blue-600 focus:ring-blue-600 dark:border-slate-600 dark:bg-slate-900"
              />
              <span>Pilih semua sesuai filter</span>
            </label>
            {selectedBulkIds.size > 0 && (
              <span className="font-mono text-xs font-semibold tabular-nums text-blue-700 dark:text-blue-400">
                {selectedBulkIds.size} SO dipilih
              </span>
            )}
          </div>

          <div className="flex items-center gap-2">
            <label htmlFor="bulk-assign-petugas" className="sr-only">
              Pilih petugas untuk penugasan massal
            </label>
            <select
              id="bulk-assign-petugas"
              value={bulkPetugasId}
              onChange={(e) => setBulkPetugasId(e.target.value)}
              disabled={isBulkAssigning || petugasList.length === 0}
              className="min-h-[38px] min-w-0 flex-1 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
            >
              <option value="">-- Pilih petugas massal --</option>
              {petugasList.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.nama}
                </option>
              ))}
            </select>
            <button
              type="button"
              disabled={
                isBulkAssigning ||
                selectedBulkIds.size === 0 ||
                !bulkPetugasId
              }
              onClick={() => void onBulkAssign(bulkPetugasId)}
              className="inline-flex min-h-[38px] shrink-0 items-center gap-1.5 rounded-md bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-blue-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 disabled:cursor-not-allowed disabled:bg-slate-200 disabled:text-slate-500 dark:bg-blue-600 dark:hover:bg-blue-500 dark:disabled:bg-slate-800 dark:disabled:text-slate-500"
            >
              {isBulkAssigning ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Users className="h-3.5 w-3.5" />
              )}
              <span className="whitespace-nowrap">Tugaskan terpilih</span>
            </button>
          </div>
        </div>
      )}

      {items.length === 0 ? (
        <div className="flex flex-1 flex-col items-center justify-center px-6 py-14 text-center">
          <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            Tidak ada data SO yang sesuai
          </p>
          <p className="mt-1 max-w-xs text-xs text-slate-500 dark:text-slate-400">
            Ubah kata kunci pencarian atau reset filter untuk menampilkan daftar pekerjaan lainnya.
          </p>
        </div>
      ) : (
        <ul
          role="list"
          className="flex-1 divide-y divide-slate-200 overflow-y-auto dark:divide-slate-800"
        >
          {shownItems.map((so) => {
            const isSelected = so.ID_SO === selectedSOId;
            const isChecked = selectedBulkIds.has(so.ID_SO);
            const isChanged = changedIds.has(so.ID_SO);
            const statusMeta = getStatusMeta(so.Status);
            const petugasName = getDisplayPetugasName(so, petugasList);
            const currentPetugasId = resolvePetugasId(so.Petugas, petugasList);
            const draftValue =
              draftAssignments[so.ID_SO] !== undefined
                ? draftAssignments[so.ID_SO]
                : currentPetugasId;
            const isAssigning = assigningSOId === so.ID_SO;
            const pakaiAir = hasPakaiAirWarning(so.Periode);
            const dadakan = isDadakanSO(so);

            return (
              <li
                key={so.ID_SO}
                className={`transition-colors ${
                  isChanged ? 'so-row-changed' : ''
                } ${
                  isSelected
                    ? 'bg-blue-50/80 dark:bg-blue-950/35'
                    : 'hover:bg-slate-50 dark:hover:bg-slate-800/50'
                }`}
              >
                <div className="flex items-start">
                  {/* Kotak centang penugasan massal (Technical) */}
                  {canAssign && (
                    <div
                      className="flex shrink-0 items-center pt-4 pl-3.5"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <input
                        type="checkbox"
                        checked={isChecked}
                        onChange={() => onToggleBulkId(so.ID_SO)}
                        aria-label={`Pilih SO ${so.ID_SO} ${so.Nama}`}
                        className="h-4 w-4 cursor-pointer rounded border-slate-300 text-blue-600 focus:ring-blue-600 dark:border-slate-600 dark:bg-slate-900"
                      />
                    </div>
                  )}

                  <div
                    role="button"
                    tabIndex={0}
                    onClick={() => onSelectSO(so.ID_SO)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        onSelectSO(so.ID_SO);
                      }
                    }}
                    className={`min-w-0 flex-1 cursor-pointer py-3.5 pr-4 text-left focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-blue-600 ${
                      canAssign ? 'pl-3' : 'pl-4'
                    }`}
                  >
                    {/* Baris atas: Nama + Status */}
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          <ShapeIndicator
                            jenis={so.Jenis}
                            status={so.Status}
                            size={13}
                          />
                          <p className="truncate text-sm font-semibold text-slate-900 dark:text-slate-100">
                            {so.Nama || 'Tanpa Nama'}
                          </p>
                          {dadakan && (
                            <span className="inline-block shrink-0 rounded border border-orange-300 bg-orange-100 px-1.5 py-0.5 text-[10px] font-semibold text-orange-800 dark:border-orange-800 dark:bg-orange-950/70 dark:text-orange-300">
                              Dadakan
                            </span>
                          )}
                        </div>
                        <p className="mt-1 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 font-mono text-xs tabular-nums text-slate-500 dark:text-slate-400">
                          <span>{so.ID_PLG || '-'}</span>
                          <span aria-hidden="true">·</span>
                          <span className="font-sans font-medium text-slate-700 dark:text-slate-300">
                            {getJenisShortLabel(so.Jenis)}
                          </span>
                          {so.Kecamatan && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="font-sans text-slate-600 dark:text-slate-400">
                                {so.Kecamatan}
                              </span>
                            </>
                          )}
                        </p>
                      </div>

                      <div className="shrink-0 text-right">
                        <span
                          className={`block text-xs font-semibold whitespace-nowrap ${statusMeta.textClass}`}
                        >
                          {statusMeta.label}
                        </span>
                        {isChanged && (
                          <span className="mt-0.5 block text-[11px] font-medium text-blue-700 dark:text-blue-400">
                            Status diperbarui
                          </span>
                        )}
                      </div>
                    </div>

                    {/* Lencana merah khusus Periode mengandung PAKAI AIR */}
                    {pakaiAir && (
                      <div className="mt-2">
                        <span className="inline-block rounded bg-red-600 px-2 py-0.5 text-[11px] font-semibold text-white">
                          Disegel tapi masih pakai air
                        </span>
                      </div>
                    )}

                    {/* Alamat */}
                    {so.Alamat && (
                      <p className="mt-1.5 line-clamp-2 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                        {so.Alamat}
                      </p>
                    )}

                    {/* Baris bawah: Petugas_Nama, waktu update */}
                    <div className="mt-2 flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                        <span>{petugasName}</span>
                      </div>
                      {so.Waktu_Update && (
                        <span className="font-mono text-[11px] tabular-nums">
                          {formatDateTimeDisplay(so.Waktu_Update)}
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                {/* Penugasan satuan per SO khusus Technical */}
                {canAssign && petugasList.length > 0 && (
                  <div
                    className="flex items-center gap-2 border-t border-slate-100 bg-slate-50/70 px-4 py-2.5 dark:border-slate-800/70 dark:bg-slate-950/40"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <label htmlFor={`assign-${so.ID_SO}`} className="sr-only">
                      Pilih petugas untuk {so.ID_SO}
                    </label>
                    <select
                      id={`assign-${so.ID_SO}`}
                      value={draftValue}
                      onChange={(e) =>
                        setDraftAssignments((prev) => ({
                          ...prev,
                          [so.ID_SO]: e.target.value,
                        }))
                      }
                      disabled={isAssigning}
                      className="min-h-[38px] min-w-0 flex-1 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                    >
                      <option value="">-- Pilih petugas --</option>
                      {petugasList.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.nama}
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      disabled={
                        isAssigning ||
                        !draftValue ||
                        draftValue === currentPetugasId
                      }
                      onClick={() => void onAssignPetugas(so.ID_SO, draftValue)}
                      className="inline-flex min-h-[38px] shrink-0 items-center gap-1.5 rounded-md bg-slate-900 px-3 py-1.5 text-xs font-medium text-white transition-colors hover:bg-slate-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 disabled:cursor-not-allowed disabled:bg-slate-200 disabled:text-slate-500 dark:bg-blue-600 dark:hover:bg-blue-500 dark:disabled:bg-slate-800 dark:disabled:text-slate-500"
                    >
                      {isAssigning ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <UserCheck className="h-3.5 w-3.5" />
                      )}
                      <span className="whitespace-nowrap">
                        {currentPetugasId ? 'Alihkan' : 'Tugaskan'}
                      </span>
                    </button>
                  </div>
                )}
              </li>
            );
          })}
          {remainingCount > 0 && (
            <li className="p-3 text-center">
              <button
                type="button"
                onClick={() => setVisibleCount(shownCount + PAGE_SIZE)}
                className="inline-flex min-h-[40px] items-center justify-center rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
              >
                Tampilkan {Math.min(PAGE_SIZE, remainingCount)} lagi (sisa{' '}
                {remainingCount})
              </button>
            </li>
          )}
        </ul>
      )}
    </div>
  );
}
