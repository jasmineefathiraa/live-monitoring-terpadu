import type { Petugas, ServiceOrder } from '../types';
import {
  getDisplayPetugasName,
  normalizeJenis,
  normalizeStatus,
} from '../utils/format';

interface CollectionRecapProps {
  items: ServiceOrder[];
  petugasList: Petugas[];
  onFilterKecamatan: (kecamatan: string) => void;
  onFilterPetugas: (petugasId: string) => void;
}

interface KecamatanRow {
  kecamatan: string;
  td: number;
  pd: number;
  kpkt: number;
  selesai: number;
  gagal: number;
  total: number;
}

interface PetugasRow {
  id: string;
  nama: string;
  menunggu: number;
  ditugaskan: number;
  selesai: number;
  gagal: number;
  total: number;
}

export function CollectionRecap({
  items,
  petugasList,
  onFilterKecamatan,
  onFilterPetugas,
}: CollectionRecapProps) {
  // Rekap per Kecamatan & Jenis (nilai Kecamatan unik diambil dari data)
  const kecMap = new Map<string, KecamatanRow>();
  for (const so of items) {
    const kec = (so.Kecamatan || 'Tidak Diketahui').trim();
    const row = kecMap.get(kec) ?? {
      kecamatan: kec,
      td: 0,
      pd: 0,
      kpkt: 0,
      selesai: 0,
      gagal: 0,
      total: 0,
    };

    const jenis = normalizeJenis(so.Jenis);
    const status = normalizeStatus(so.Status);

    if (jenis === 'TD') row.td += 1;
    else if (jenis === 'PD') row.pd += 1;
    else if (jenis === 'KPKT') row.kpkt += 1;

    if (status === 'Selesai') row.selesai += 1;
    if (status === 'Gagal') row.gagal += 1;

    row.total += 1;
    kecMap.set(kec, row);
  }

  const kecamatanRows = Array.from(kecMap.values()).sort(
    (a, b) => b.total - a.total || a.kecamatan.localeCompare(b.kecamatan, 'id')
  );

  // Rekap progres per Petugas
  const petugasMap = new Map<string, PetugasRow>();
  for (const p of petugasList) {
    petugasMap.set(String(p.id), {
      id: String(p.id),
      nama: p.nama,
      menunggu: 0,
      ditugaskan: 0,
      selesai: 0,
      gagal: 0,
      total: 0,
    });
  }

  for (const so of items) {
    const rawId = String(so.Petugas ?? '').trim();
    const matched = petugasList.find(
      (p) =>
        String(p.id).trim() === rawId ||
        (so.Petugas_Nama &&
          p.nama.trim().toLowerCase() === so.Petugas_Nama.trim().toLowerCase())
    );
    const key = matched ? String(matched.id) : rawId || '__UNASSIGNED__';
    const label = matched
      ? matched.nama
      : getDisplayPetugasName(so, petugasList);

    const row = petugasMap.get(key) ?? {
      id: key,
      nama: label,
      menunggu: 0,
      ditugaskan: 0,
      selesai: 0,
      gagal: 0,
      total: 0,
    };

    const status = normalizeStatus(so.Status);
    if (status === 'Menunggu') row.menunggu += 1;
    else if (status === 'Ditugaskan') row.ditugaskan += 1;
    else if (status === 'Selesai') row.selesai += 1;
    else if (status === 'Gagal') row.gagal += 1;

    row.total += 1;
    petugasMap.set(key, row);
  }

  const petugasRows = Array.from(petugasMap.values())
    .filter((r) => r.total > 0 || r.id !== '__UNASSIGNED__')
    .sort((a, b) => b.total - a.total || a.nama.localeCompare(b.nama, 'id'));

  return (
    <section
      aria-label="Rekapitulasi Collection"
      className="grid grid-cols-1 gap-4 xl:grid-cols-2"
    >
      {/* Tabel Rekap per Kecamatan dan Jenis */}
      <div className="overflow-hidden rounded-lg border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
        <div className="border-b border-slate-200 px-4 py-3 dark:border-slate-800">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            Rekap per Kecamatan &amp; Jenis
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Klik nama kecamatan untuk menyaring daftar
          </p>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-slate-600 dark:border-slate-800 dark:bg-slate-950/60 dark:text-slate-400">
                <th className="px-4 py-2.5 font-semibold">Kecamatan</th>
                <th className="px-2.5 py-2.5 text-right font-semibold">TD</th>
                <th className="px-2.5 py-2.5 text-right font-semibold">PD</th>
                <th className="px-2.5 py-2.5 text-right font-semibold">KPKT</th>
                <th className="px-2.5 py-2.5 text-right font-semibold">Selesai</th>
                <th className="px-2.5 py-2.5 text-right font-semibold">Gagal</th>
                <th className="px-4 py-2.5 text-right font-semibold">Total</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
              {kecamatanRows.length === 0 ? (
                <tr>
                  <td
                    colSpan={7}
                    className="px-4 py-8 text-center text-slate-500 dark:text-slate-400"
                  >
                    Belum ada data SO untuk direkap.
                  </td>
                </tr>
              ) : (
                kecamatanRows.map((row) => (
                  <tr
                    key={row.kecamatan}
                    className="transition-colors hover:bg-slate-50 dark:hover:bg-slate-800/50"
                  >
                    <td className="px-4 py-2.5">
                      <button
                        type="button"
                        onClick={() => onFilterKecamatan(row.kecamatan)}
                        className="font-medium text-blue-700 hover:underline focus-visible:outline-2 focus-visible:outline-blue-600 dark:text-blue-400"
                      >
                        {row.kecamatan}
                      </button>
                    </td>
                    <td className="px-2.5 py-2.5 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300">
                      {row.td}
                    </td>
                    <td className="px-2.5 py-2.5 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300">
                      {row.pd}
                    </td>
                    <td className="px-2.5 py-2.5 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300">
                      {row.kpkt}
                    </td>
                    <td className="px-2.5 py-2.5 text-right font-mono font-medium tabular-nums text-emerald-700 dark:text-emerald-400">
                      {row.selesai}
                    </td>
                    <td className="px-2.5 py-2.5 text-right font-mono tabular-nums text-red-700 dark:text-red-400">
                      {row.gagal}
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono font-semibold tabular-nums text-slate-900 dark:text-slate-100">
                      {row.total}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Tabel Rekap Progres per Petugas */}
      <div className="overflow-hidden rounded-lg border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
        <div className="border-b border-slate-200 px-4 py-3 dark:border-slate-800">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            Rekap Progres per Petugas
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Klik nama petugas untuk memantau penugasannya
          </p>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-slate-600 dark:border-slate-800 dark:bg-slate-950/60 dark:text-slate-400">
                <th className="px-4 py-2.5 font-semibold">Petugas</th>
                <th className="px-2 py-2.5 text-right font-semibold">Menunggu</th>
                <th className="px-2 py-2.5 text-right font-semibold">Ditugaskan</th>
                <th className="px-2 py-2.5 text-right font-semibold">Selesai</th>
                <th className="px-2 py-2.5 text-right font-semibold">Gagal</th>
                <th className="px-2 py-2.5 text-right font-semibold">Total</th>
                <th className="px-4 py-2.5 text-right font-semibold">Progres</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
              {petugasRows.length === 0 ? (
                <tr>
                  <td
                    colSpan={7}
                    className="px-4 py-8 text-center text-slate-500 dark:text-slate-400"
                  >
                    Belum ada data petugas.
                  </td>
                </tr>
              ) : (
                petugasRows.map((row) => {
                  const pct =
                    row.total > 0 ? Math.round((row.selesai / row.total) * 100) : 0;

                  return (
                    <tr
                      key={row.id}
                      className="transition-colors hover:bg-slate-50 dark:hover:bg-slate-800/50"
                    >
                      <td className="px-4 py-2.5">
                        <button
                          type="button"
                          onClick={() => onFilterPetugas(row.id)}
                          className="font-medium text-blue-700 hover:underline focus-visible:outline-2 focus-visible:outline-blue-600 dark:text-blue-400"
                        >
                          {row.nama}
                        </button>
                      </td>
                      <td className="px-2 py-2.5 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300">
                        {row.menunggu}
                      </td>
                      <td className="px-2 py-2.5 text-right font-mono tabular-nums text-blue-700 dark:text-blue-400">
                        {row.ditugaskan}
                      </td>
                      <td className="px-2 py-2.5 text-right font-mono font-medium tabular-nums text-emerald-700 dark:text-emerald-400">
                        {row.selesai}
                      </td>
                      <td className="px-2 py-2.5 text-right font-mono tabular-nums text-red-700 dark:text-red-400">
                        {row.gagal}
                      </td>
                      <td className="px-2 py-2.5 text-right font-mono font-semibold tabular-nums text-slate-900 dark:text-slate-100">
                        {row.total}
                      </td>
                      <td className="px-4 py-2.5">
                        <div className="flex items-center justify-end gap-2">
                          <div className="h-1.5 w-14 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
                            <div
                              className="h-full rounded-full bg-emerald-600 dark:bg-emerald-500"
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                          <span className="w-8 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300">
                            {pct}%
                          </span>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </section>
  );
}
