import { useMemo, useState, type ChangeEvent } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Check,
  CheckCircle2,
  Copy,
  FileSpreadsheet,
  Info,
  Loader2,
  Upload,
  X,
} from 'lucide-react';
import { ApiError, importServiceOrders } from '../api';
import { APP_CONFIG } from '../config';
import type { ImportResponse, NewPetugasCredential } from '../types';
import {
  parseExcelWorkbook,
  type DuplicateWarning,
  type ParsedWorkbookResult,
} from '../utils/excelParser';
import { formatIsoToDmy, formatRupiah, getTodayWibIso } from '../utils/format';

interface ImportSOViewProps {
  accessCode: string;
  onBack: () => void;
  onImportSuccess: (importedTanggal: string) => void;
  onToast: (type: 'error' | 'success' | 'info', message: string) => void;
}

interface AggregatedImportResult {
  tanggal: string;
  baru: number;
  diperbarui: number;
  dilewati: number;
  perJenis: Record<string, number>;
  perStatus: Record<string, number>;
  petugasBaru: NewPetugasCredential[];
}

function mergeCountMap(
  target: Record<string, number>,
  incoming?: Record<string, number>
): Record<string, number> {
  if (!incoming) return target;
  const next = { ...target };
  for (const [k, v] of Object.entries(incoming)) {
    const n = Number(v);
    if (Number.isFinite(n)) {
      next[k] = (next[k] ?? 0) + n;
    }
  }
  return next;
}

export function ImportSOView({
  accessCode,
  onBack,
  onImportSuccess,
  onToast,
}: ImportSOViewProps) {
  const [tdPdParsed, setTdPdParsed] = useState<ParsedWorkbookResult | null>(null);
  const [kpktParsed, setKpktParsed] = useState<ParsedWorkbookResult | null>(null);
  // Satu file hasil Profiling Collection (sheet SO_FOTD, SO_FOPD, SO_KPKT)
  const [profParsed, setProfParsed] = useState<ParsedWorkbookResult | null>(null);
  const [parseError, setParseError] = useState<string | null>(null);
  const [tanggalSO, setTanggalSO] = useState<string>(getTodayWibIso());
  const [isDateManuallyEdited, setIsDateManuallyEdited] = useState(false);

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitProgress, setSubmitProgress] = useState<string>('');
  const [importResult, setImportResult] = useState<AggregatedImportResult | null>(
    null
  );
  const [copiedCreds, setCopiedCreds] = useState(false);

  const syncDetectedDate = (
    nextTdPd: ParsedWorkbookResult | null,
    nextKpkt: ParsedWorkbookResult | null,
    manualEdited: boolean,
    nextProf: ParsedWorkbookResult | null = null
  ) => {
    if (manualEdited) return;
    if (nextProf?.detectedDate) {
      setTanggalSO(nextProf.detectedDate);
      return;
    }
    // Prioritaskan sel "TANGGAL dd/mm/yyyy" di file KPKT, lalu tanggal nama file KPKT, lalu TD-PD
    if (nextKpkt?.detectedDateSource === 'cell' && nextKpkt.detectedDate) {
      setTanggalSO(nextKpkt.detectedDate);
      return;
    }
    if (nextKpkt?.detectedDate) {
      setTanggalSO(nextKpkt.detectedDate);
      return;
    }
    if (nextTdPd?.detectedDate) {
      setTanggalSO(nextTdPd.detectedDate);
    }
  };

  const handleFileChange = async (
    slot: 'TDPD' | 'KPKT' | 'PROF',
    e: ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setParseError(null);
    setImportResult(null);

    try {
      const buffer = await file.arrayBuffer();
      const parsed = parseExcelWorkbook(buffer, file.name);

      if (parsed.sheets.length === 0) {
        setParseError(
          `File "${file.name}" tidak memiliki sheet TD, PD, atau KPKT yang dikenali. Dokumen SO manual membutuhkan header "NO" dan "ID PLG"; file Profiling membutuhkan sheet SO_FOTD / SO_FOPD / SO_KPKT dengan header "ID_PLG".`
        );
        return;
      }

      if (slot === 'PROF') {
        // File Profiling memuat ketiga jenis sekaligus: menggantikan dua kolom dokumen manual
        setProfParsed(parsed);
        setTdPdParsed(null);
        setKpktParsed(null);
        syncDetectedDate(null, null, isDateManuallyEdited, parsed);
      } else if (slot === 'TDPD') {
        setProfParsed(null);
        setTdPdParsed(parsed);
        syncDetectedDate(parsed, kpktParsed, isDateManuallyEdited);
      } else {
        setProfParsed(null);
        setKpktParsed(parsed);
        syncDetectedDate(tdPdParsed, parsed, isDateManuallyEdited);
      }
    } catch {
      setParseError(
        `Gagal membaca file "${file.name}". Pastikan file berformat Excel (.xlsx) yang valid.`
      );
    } finally {
      e.target.value = '';
    }
  };

  const clearSlot = (slot: 'TDPD' | 'KPKT' | 'PROF') => {
    setImportResult(null);
    if (slot === 'PROF') {
      setProfParsed(null);
    } else if (slot === 'TDPD') {
      setTdPdParsed(null);
      syncDetectedDate(null, kpktParsed, isDateManuallyEdited);
    } else {
      setKpktParsed(null);
      syncDetectedDate(tdPdParsed, null, isDateManuallyEdited);
    }
  };

  const combined = useMemo(() => {
    const allRows = profParsed
      ? profParsed.rows
      : [...(tdPdParsed?.rows ?? []), ...(kpktParsed?.rows ?? [])];
    const perJenis = { TD: 0, PD: 0, KPKT: 0 };
    for (const row of allRows) {
      if (row.jenis === 'TD') perJenis.TD += 1;
      else if (row.jenis === 'PD') perJenis.PD += 1;
      else if (row.jenis === 'KPKT') perJenis.KPKT += 1;
    }

    const skippedRows =
      (tdPdParsed?.skippedRows ?? 0) +
      (kpktParsed?.skippedRows ?? 0) +
      (profParsed?.skippedRows ?? 0);
    const duplicates: DuplicateWarning[] = [
      ...(tdPdParsed?.duplicates ?? []),
      ...(kpktParsed?.duplicates ?? []),
      ...(profParsed?.duplicates ?? []),
    ];
    let totalSisaTagihan = 0;
    for (const row of allRows) {
      const n = Number(row.sisa_tagihan);
      if (Number.isFinite(n)) totalSisaTagihan += n;
    }
    const sampleRows = allRows.slice(0, 5);

    const hasOnlyOneFile =
      !profParsed && Boolean(tdPdParsed) !== Boolean(kpktParsed);
    const dateMismatch =
      Boolean(tdPdParsed?.detectedDate) &&
      Boolean(kpktParsed?.detectedDate) &&
      tdPdParsed?.detectedDate !== kpktParsed?.detectedDate;

    return {
      allRows,
      perJenis,
      skippedRows,
      duplicates,
      sampleRows,
      hasOnlyOneFile,
      dateMismatch,
      totalSisaTagihan,
    };
  }, [tdPdParsed, kpktParsed, profParsed]);

  const handleSaveToDashboard = async () => {
    if (combined.allRows.length === 0 || !tanggalSO) return;

    setIsSubmitting(true);
    setImportResult(null);

    const chunkSize = APP_CONFIG.IMPORT_CHUNK_SIZE;
    const totalRows = combined.allRows.length;
    const totalChunks = Math.ceil(totalRows / chunkSize);

    const aggregated: AggregatedImportResult = {
      tanggal: tanggalSO,
      baru: 0,
      diperbarui: 0,
      dilewati: 0,
      perJenis: {},
      perStatus: {},
      petugasBaru: [],
    };
    const seenNewPetugas = new Set<string>();

    try {
      for (let i = 0; i < totalChunks; i += 1) {
        const start = i * chunkSize;
        const end = Math.min(start + chunkSize, totalRows);
        const chunk = combined.allRows.slice(start, end);
        setSubmitProgress(
          `Mengirim baris ${start + 1}–${end} dari ${totalRows} (bagian ${i + 1}/${totalChunks})...`
        );

        const res: ImportResponse = await importServiceOrders({
          kode: accessCode,
          tanggal: tanggalSO,
          rows: chunk,
        });

        aggregated.tanggal = res.tanggal || tanggalSO;
        aggregated.baru += Number(res.baru ?? 0);
        aggregated.diperbarui += Number(res.diperbarui ?? 0);
        aggregated.dilewati += Number(res.dilewati ?? 0);
        aggregated.perJenis = mergeCountMap(aggregated.perJenis, res.perJenis);
        aggregated.perStatus = mergeCountMap(aggregated.perStatus, res.perStatus);

        if (Array.isArray(res.petugasBaru)) {
          for (const p of res.petugasBaru) {
            const key = `${p.id}::${p.kode}`;
            if (!seenNewPetugas.has(key)) {
              seenNewPetugas.add(key);
              aggregated.petugasBaru.push(p);
            }
          }
        }
      }

      setImportResult(aggregated);
      onToast(
        'success',
        `Impor SO tanggal ${formatIsoToDmy(aggregated.tanggal)} selesai (${aggregated.baru} baru, ${aggregated.diperbarui} diperbarui).`
      );
      onImportSuccess(aggregated.tanggal);
    } catch (err) {
      const message =
        err instanceof ApiError
          ? err.message
          : 'Gagal menyimpan data SO ke server.';
      onToast('error', message);
    } finally {
      setIsSubmitting(false);
      setSubmitProgress('');
    }
  };

  const handleCopyCredentials = async () => {
    if (!importResult?.petugasBaru.length) return;
    const text = importResult.petugasBaru
      .map((p) => `${p.nama} (${p.id}): ${p.kode}`)
      .join('\n');
    try {
      await navigator.clipboard.writeText(text);
      setCopiedCreds(true);
      window.setTimeout(() => setCopiedCreds(false), 2500);
    } catch {
      // Abaikan jika clipboard dibatasi
    }
  };

  return (
    <div className="space-y-5">
      {/* Header halaman */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>Kembali ke Dashboard</span>
          </button>
          <div>
            <h2 className="text-lg font-bold text-slate-900 dark:text-slate-50">
              Unggah Dokumen SO Harian
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Baca file Excel langsung di browser, periksa pratinjau, lalu simpan ke dashboard
            </p>
          </div>
        </div>
      </div>

      {/* Info unggah ulang */}
      <div className="flex items-start gap-2.5 rounded-lg border border-slate-200 bg-white px-4 py-3 text-xs leading-relaxed text-slate-600 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300">
        <Info className="mt-0.5 h-4 w-4 shrink-0 text-blue-600 dark:text-blue-400" />
        <p>
          Unggah ulang untuk tanggal yang sama diperbolehkan. Server memperbarui
          data tanpa menggandakan, tidak menurunkan status yang sudah diubah
          petugas, dan kolom dokumen yang kosong tidak menghapus isian petugas.
        </p>
      </div>

      {/* Sumber utama: satu file hasil Profiling Collection */}
      <div className="rounded-lg border border-blue-200 bg-blue-50/50 p-4 dark:border-blue-900/70 dark:bg-blue-950/30">
        <div className="flex items-start justify-between gap-2">
          <div>
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Hasil Profiling Collection (1 file, disarankan)
            </h3>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              File .xlsx yang diunduh dari dashboard Profiling Pelanggan. Sheet
              SO_FOTD dibaca sebagai TD, SO_FOPD sebagai PD, dan SO_KPKT sebagai
              KPKT. Sheet lain (Detail) hanya dipakai untuk tanggal. Memilih file
              di kolom 1 atau 2 di bawah akan menggantikan file ini.
            </p>
          </div>
          {profParsed && (
            <button
              type="button"
              onClick={() => clearSlot('PROF')}
              disabled={isSubmitting}
              aria-label="Hapus file Profiling"
              className="flex h-8 w-8 items-center justify-center rounded-md text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>

        <label className="mt-3 flex min-h-[104px] cursor-pointer flex-col items-center justify-center rounded-lg border border-dashed border-blue-300 bg-white/70 px-4 py-5 text-center transition-colors hover:border-blue-500 hover:bg-blue-50/60 dark:border-blue-800 dark:bg-slate-950/60 dark:hover:border-blue-500">
          <FileSpreadsheet className="h-6 w-6 text-blue-500 dark:text-blue-400" />
          <span className="mt-2 text-xs font-semibold text-slate-800 dark:text-slate-200">
            {profParsed ? profParsed.fileName : 'Pilih file hasil Profiling Collection'}
          </span>
          <span className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
            {profParsed
              ? `${profParsed.rows.length} baris terbaca · klik untuk ganti file`
              : 'Laporan_Profiling_Pelanggan_Cycle..._YYYYMMDD.xlsx'}
          </span>
          <input
            type="file"
            accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
            onChange={(e) => void handleFileChange('PROF', e)}
            disabled={isSubmitting}
            className="sr-only"
          />
        </label>

        {profParsed && (
          <div className="mt-3 space-y-1 text-xs text-slate-600 dark:text-slate-400">
            <p>
              Sheet terbaca:{' '}
              <strong className="text-slate-900 dark:text-slate-100">
                {profParsed.sheets
                  .map((s) => `${s.sheetName} (${s.jenis}: ${s.rowCount})`)
                  .join(', ')}
              </strong>
            </p>
            {profParsed.detectedDate && (
              <p className="font-mono text-[11px]">
                Tanggal terdeteksi: {formatIsoToDmy(profParsed.detectedDate)} (
                {profParsed.detectedDateSource === 'detail'
                  ? 'kolom TGL DATA'
                  : profParsed.detectedDateSource === 'cell'
                    ? 'sel tanggal'
                    : 'nama file'}
                )
              </p>
            )}
            {combined.totalSisaTagihan > 0 && (
              <p className="font-mono text-[11px]">
                Total Sisa Tagihan: {formatRupiah(combined.totalSisaTagihan)}
              </p>
            )}
            {!profParsed.isProfiling && (
              <p className="text-amber-700 dark:text-amber-400">
                File ini terbaca sebagai dokumen SO manual, bukan hasil Profiling.
              </p>
            )}
          </div>
        )}
      </div>

      {/* Dua Kolom Unggah File .xlsx (dokumen SO manual) */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        {/* Kolom 1: SO TD-PD */}
        <div className="rounded-lg border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-start justify-between gap-2">
            <div>
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                1. SO TD-PD (.xlsx)
              </h3>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                Dokumen Excel yang memuat sheet TD dan PD (sheet KETERANGAN diabaikan)
              </p>
            </div>
            {tdPdParsed && (
              <button
                type="button"
                onClick={() => clearSlot('TDPD')}
                disabled={isSubmitting}
                aria-label="Hapus file SO TD-PD"
                className="flex h-8 w-8 items-center justify-center rounded-md text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>

          <label className="mt-3 flex min-h-[104px] cursor-pointer flex-col items-center justify-center rounded-lg border border-dashed border-slate-300 bg-slate-50/70 px-4 py-5 text-center transition-colors hover:border-blue-500 hover:bg-blue-50/40 dark:border-slate-700 dark:bg-slate-950/60 dark:hover:border-blue-500">
            <FileSpreadsheet className="h-6 w-6 text-slate-400 dark:text-slate-500" />
            <span className="mt-2 text-xs font-semibold text-slate-800 dark:text-slate-200">
              {tdPdParsed ? tdPdParsed.fileName : 'Pilih file Excel SO TD-PD'}
            </span>
            <span className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
              {tdPdParsed
                ? `${tdPdParsed.rows.length} baris terbaca · klik untuk ganti file`
                : 'Format .xlsx, dibaca langsung di browser'}
            </span>
            <input
              type="file"
              accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
              onChange={(e) => void handleFileChange('TDPD', e)}
              disabled={isSubmitting}
              className="sr-only"
            />
          </label>

          {tdPdParsed && (
            <div className="mt-3 space-y-1 text-xs text-slate-600 dark:text-slate-400">
              <p>
                Sheet terbaca:{' '}
                <strong className="text-slate-900 dark:text-slate-100">
                  {tdPdParsed.sheets
                    .map((s) => `${s.sheetName} (${s.jenis}: ${s.rowCount})`)
                    .join(', ')}
                </strong>
              </p>
              {tdPdParsed.detectedDate && (
                <p className="font-mono text-[11px]">
                  Tanggal terdeteksi: {formatIsoToDmy(tdPdParsed.detectedDate)} (
                  {tdPdParsed.detectedDateSource === 'cell'
                    ? 'sel tanggal'
                    : 'nama file'}
                  )
                </p>
              )}
            </div>
          )}
        </div>

        {/* Kolom 2: SO KPKT */}
        <div className="rounded-lg border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-start justify-between gap-2">
            <div>
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                2. SO KPKT (.xlsx)
              </h3>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                Dokumen Excel yang memuat sheet KPKT (pembukaan segel)
              </p>
            </div>
            {kpktParsed && (
              <button
                type="button"
                onClick={() => clearSlot('KPKT')}
                disabled={isSubmitting}
                aria-label="Hapus file SO KPKT"
                className="flex h-8 w-8 items-center justify-center rounded-md text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>

          <label className="mt-3 flex min-h-[104px] cursor-pointer flex-col items-center justify-center rounded-lg border border-dashed border-slate-300 bg-slate-50/70 px-4 py-5 text-center transition-colors hover:border-blue-500 hover:bg-blue-50/40 dark:border-slate-700 dark:bg-slate-950/60 dark:hover:border-blue-500">
            <FileSpreadsheet className="h-6 w-6 text-slate-400 dark:text-slate-500" />
            <span className="mt-2 text-xs font-semibold text-slate-800 dark:text-slate-200">
              {kpktParsed ? kpktParsed.fileName : 'Pilih file Excel SO KPKT'}
            </span>
            <span className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
              {kpktParsed
                ? `${kpktParsed.rows.length} baris terbaca · klik untuk ganti file`
                : 'Format .xlsx, dibaca langsung di browser'}
            </span>
            <input
              type="file"
              accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
              onChange={(e) => void handleFileChange('KPKT', e)}
              disabled={isSubmitting}
              className="sr-only"
            />
          </label>

          {kpktParsed && (
            <div className="mt-3 space-y-1 text-xs text-slate-600 dark:text-slate-400">
              <p>
                Sheet terbaca:{' '}
                <strong className="text-slate-900 dark:text-slate-100">
                  {kpktParsed.sheets
                    .map((s) => `${s.sheetName} (${s.jenis}: ${s.rowCount})`)
                    .join(', ')}
                </strong>
              </p>
              {kpktParsed.detectedDate && (
                <p className="font-mono text-[11px]">
                  Tanggal terdeteksi: {formatIsoToDmy(kpktParsed.detectedDate)} (
                  {kpktParsed.detectedDateSource === 'cell'
                    ? 'sel TANGGAL'
                    : 'nama file'}
                  )
                </p>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Pesan error baca file */}
      {parseError && (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-lg border border-red-300 bg-red-50 px-4 py-3 text-xs text-red-900 dark:border-red-900 dark:bg-red-950/60 dark:text-red-200"
        >
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-red-600 dark:text-red-400" />
          <span>{parseError}</span>
        </div>
      )}

      {/* Pengaturan Tanggal SO & Peringatan */}
      {(tdPdParsed || kpktParsed) && (
        <div className="space-y-4 rounded-lg border border-slate-200 bg-white p-4 sm:p-5 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <label
                htmlFor="import-tanggal-so"
                className="block text-xs font-semibold text-slate-800 dark:text-slate-200"
              >
                Tanggal SO (satu unggahan memakai satu tanggal)
              </label>
              <div className="mt-1.5 flex items-center gap-2.5">
                <input
                  id="import-tanggal-so"
                  type="date"
                  value={tanggalSO}
                  onChange={(e) => {
                    setTanggalSO(e.target.value);
                    setIsDateManuallyEdited(true);
                  }}
                  disabled={isSubmitting}
                  className="min-h-[42px] rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-sm text-slate-900 focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                />
                <span className="font-mono text-xs text-slate-500 dark:text-slate-400">
                  ({formatIsoToDmy(tanggalSO)})
                </span>
              </div>
            </div>

            <button
              type="button"
              onClick={() => void handleSaveToDashboard()}
              disabled={isSubmitting || combined.allRows.length === 0 || !tanggalSO}
              className="inline-flex min-h-[46px] items-center justify-center gap-2 rounded-lg bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-blue-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 disabled:cursor-not-allowed disabled:bg-slate-300 disabled:text-slate-500 dark:bg-blue-600 dark:hover:bg-blue-500 dark:disabled:bg-slate-800 dark:disabled:text-slate-500"
            >
              {isSubmitting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>Menyimpan...</span>
                </>
              ) : (
                <>
                  <Upload className="h-4 w-4" />
                  <span>Simpan ke dashboard ({combined.allRows.length} baris)</span>
                </>
              )}
            </button>
          </div>

          {submitProgress && (
            <p className="font-mono text-xs text-blue-700 dark:text-blue-400">
              {submitProgress}
            </p>
          )}

          {/* Peringatan hanya satu file terisi */}
          {combined.hasOnlyOneFile && (
            <div className="flex items-start gap-2.5 rounded-lg border border-amber-300 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-900 dark:border-amber-800/80 dark:bg-amber-950/60 dark:text-amber-200">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
              <span>
                Baru satu dokumen yang dipilih ({tdPdParsed ? 'SO TD-PD' : 'SO KPKT'}).
                Anda tetap dapat melanjutkan, atau tambahkan dokumen pasangannya sebelum
                menyimpan.
              </span>
            </div>
          )}

          {/* Peringatan tanggal kedua file berbeda */}
          {combined.dateMismatch && (
            <div className="flex items-start gap-2.5 rounded-lg border border-red-300 bg-red-50 px-3.5 py-2.5 text-xs text-red-900 dark:border-red-900 dark:bg-red-950/60 dark:text-red-200">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-red-600 dark:text-red-400" />
              <span>
                Tanggal dari kedua file berbeda: SO TD-PD terdeteksi{' '}
                <strong>{formatIsoToDmy(tdPdParsed?.detectedDate)}</strong>, sedangkan
                SO KPKT terdeteksi{' '}
                <strong>{formatIsoToDmy(kpktParsed?.detectedDate)}</strong>. Periksa
                kembali file atau sesuaikan Tanggal SO di atas sebelum menyimpan.
              </span>
            </div>
          )}

          {/* Ringkasan Pratinjau */}
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-6">
            <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2.5 dark:border-slate-800 dark:bg-slate-950/60">
              <span className="block text-[11px] text-slate-500 dark:text-slate-400">
                Baris TD
              </span>
              <span className="mt-0.5 block font-mono text-lg font-semibold tabular-nums text-slate-900 dark:text-slate-100">
                {combined.perJenis.TD}
              </span>
            </div>
            <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2.5 dark:border-slate-800 dark:bg-slate-950/60">
              <span className="block text-[11px] text-slate-500 dark:text-slate-400">
                Baris PD
              </span>
              <span className="mt-0.5 block font-mono text-lg font-semibold tabular-nums text-slate-900 dark:text-slate-100">
                {combined.perJenis.PD}
              </span>
            </div>
            <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2.5 dark:border-slate-800 dark:bg-slate-950/60">
              <span className="block text-[11px] text-slate-500 dark:text-slate-400">
                Baris KPKT
              </span>
              <span className="mt-0.5 block font-mono text-lg font-semibold tabular-nums text-slate-900 dark:text-slate-100">
                {combined.perJenis.KPKT}
              </span>
            </div>
            <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2.5 dark:border-slate-800 dark:bg-slate-950/60">
              <span className="block text-[11px] text-slate-500 dark:text-slate-400">
                Dilewati (tanpa ID PLG)
              </span>
              <span className="mt-0.5 block font-mono text-lg font-semibold tabular-nums text-slate-700 dark:text-slate-300">
                {combined.skippedRows}
              </span>
            </div>
            <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2.5 dark:border-slate-800 dark:bg-slate-950/60">
              <span className="block text-[11px] text-slate-500 dark:text-slate-400">
                Duplikat ID PLG
              </span>
              <span
                className={`mt-0.5 block font-mono text-lg font-semibold tabular-nums ${
                  combined.duplicates.length > 0
                    ? 'text-red-700 dark:text-red-400'
                    : 'text-slate-700 dark:text-slate-300'
                }`}
              >
                {combined.duplicates.length}
              </span>
            </div>
          </div>

          {/* Daftar peringatan ID PLG ganda */}
          {combined.duplicates.length > 0 && (
            <div className="rounded-lg border border-amber-300 bg-amber-50 p-3 text-xs text-amber-900 dark:border-amber-800/80 dark:bg-amber-950/50 dark:text-amber-200">
              <p className="font-semibold">
                Peringatan: Ditemukan ID PLG ganda dalam satu sheet:
              </p>
              <ul className="mt-1.5 list-inside list-disc space-y-0.5 font-mono text-[11px]">
                {combined.duplicates.slice(0, 12).map((dup, idx) => (
                  <li key={`${dup.sheetName}-${dup.idPlg}-${idx}`}>
                    Sheet {dup.sheetName} ({dup.jenis}): ID PLG {dup.idPlg} muncul{' '}
                    {dup.count} kali
                  </li>
                ))}
                {combined.duplicates.length > 12 && (
                  <li>
                    ...dan {combined.duplicates.length - 12} duplikat lainnya
                  </li>
                )}
              </ul>
            </div>
          )}

          {/* 5 Baris Contoh */}
          {combined.sampleRows.length > 0 && (
            <div>
              <h4 className="mb-2 text-xs font-semibold text-slate-700 dark:text-slate-300">
                Pratinjau 5 Baris Contoh
              </h4>
              <div className="overflow-x-auto rounded-lg border border-slate-200 dark:border-slate-800">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50 text-slate-600 dark:border-slate-800 dark:bg-slate-950/70 dark:text-slate-400">
                      <th className="px-3 py-2 font-semibold">Jenis</th>
                      <th className="px-3 py-2 font-semibold">ID PLG</th>
                      <th className="px-3 py-2 font-semibold">Cycle</th>
                      <th className="px-3 py-2 font-semibold">Nama</th>
                      <th className="px-3 py-2 font-semibold">Alamat</th>
                      <th className="px-3 py-2 font-semibold">PIC</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                    {combined.sampleRows.map((row, idx) => (
                      <tr key={`${row.jenis}-${row.id_plg}-${idx}`}>
                        <td className="px-3 py-2 font-semibold text-slate-900 dark:text-slate-100">
                          {row.jenis}
                        </td>
                        <td className="px-3 py-2 font-mono tabular-nums text-slate-800 dark:text-slate-200">
                          {row.id_plg}
                        </td>
                        <td className="px-3 py-2 font-mono tabular-nums text-slate-600 dark:text-slate-400">
                          {row.cycle || '-'}
                        </td>
                        <td className="max-w-[180px] truncate px-3 py-2 text-slate-900 dark:text-slate-100">
                          {row.nama || '-'}
                        </td>
                        <td className="max-w-[240px] truncate px-3 py-2 text-slate-600 dark:text-slate-300">
                          {row.alamat || '-'}
                        </td>
                        <td className="px-3 py-2 text-slate-600 dark:text-slate-300">
                          {row.pic || '-'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Ringkasan Hasil Impor & Kredensial Petugas Baru (Satu Kali) */}
      {importResult && (
        <div className="space-y-4 rounded-lg border border-emerald-300 bg-emerald-50/70 p-4 sm:p-5 dark:border-emerald-900 dark:bg-emerald-950/40">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-emerald-900 dark:text-emerald-200">
              <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-600 dark:text-emerald-400" />
              <div>
                <h3 className="text-sm font-bold">
                  Data Berhasil Disimpan untuk Tanggal{' '}
                  {formatIsoToDmy(importResult.tanggal)}
                </h3>
                <p className="text-xs text-emerald-800 dark:text-emerald-300">
                  Dashboard telah diperbarui pada tanggal tersebut. SO baru
                  berstatus Menunggu dan akan ditugaskan oleh tim Technical.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onBack}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-emerald-700 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-800 dark:bg-emerald-600 dark:hover:bg-emerald-500"
            >
              <span>Buka Dashboard</span>
            </button>
          </div>

          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
            <div className="rounded-lg border border-emerald-200 bg-white px-3 py-2 dark:border-emerald-900/70 dark:bg-slate-900">
              <span className="block text-[11px] text-slate-500 dark:text-slate-400">
                Baru
              </span>
              <span className="font-mono text-lg font-bold tabular-nums text-emerald-700 dark:text-emerald-400">
                {importResult.baru}
              </span>
            </div>
            <div className="rounded-lg border border-emerald-200 bg-white px-3 py-2 dark:border-emerald-900/70 dark:bg-slate-900">
              <span className="block text-[11px] text-slate-500 dark:text-slate-400">
                Diperbarui
              </span>
              <span className="font-mono text-lg font-bold tabular-nums text-blue-700 dark:text-blue-400">
                {importResult.diperbarui}
              </span>
            </div>
            <div className="rounded-lg border border-emerald-200 bg-white px-3 py-2 dark:border-emerald-900/70 dark:bg-slate-900">
              <span className="block text-[11px] text-slate-500 dark:text-slate-400">
                Dilewati
              </span>
              <span className="font-mono text-lg font-bold tabular-nums text-slate-700 dark:text-slate-300">
                {importResult.dilewati}
              </span>
            </div>
          </div>

          {Object.keys(importResult.perJenis).length > 0 && (
            <p className="text-xs text-slate-700 dark:text-slate-300">
              Per jenis:{' '}
              {Object.entries(importResult.perJenis)
                .map(([k, v]) => `${k}: ${v}`)
                .join(' · ')}
              {Object.keys(importResult.perStatus).length > 0 && (
                <>
                  {' | '}Per status:{' '}
                  {Object.entries(importResult.perStatus)
                    .map(([k, v]) => `${k}: ${v}`)
                    .join(' · ')}
                </>
              )}
            </p>
          )}

          {/* Petugas baru — tampil SATU KALI dengan peringatan */}
          {importResult.petugasBaru.length > 0 && (
            <div className="rounded-lg border border-red-300 bg-white p-4 dark:border-red-800 dark:bg-slate-900">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-red-700 dark:text-red-400">
                  <AlertTriangle className="h-4 w-4 shrink-0" />
                  <h4 className="text-sm font-bold">
                    Petugas Baru Dibuat — Catat kode ini sekarang
                  </h4>
                </div>
                <button
                  type="button"
                  onClick={() => void handleCopyCredentials()}
                  className="inline-flex min-h-[34px] items-center gap-1.5 rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                >
                  {copiedCreds ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-emerald-600" />
                      <span>Tersalin</span>
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" />
                      <span>Salin semua kode</span>
                    </>
                  )}
                </button>
              </div>
              <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">
                Kode akses berikut hanya ditampilkan satu kali. Catat kode ini sekarang
                sebelum meninggalkan halaman.
              </p>

              <div className="mt-3 overflow-x-auto rounded-lg border border-slate-200 dark:border-slate-800">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50 text-slate-600 dark:border-slate-800 dark:bg-slate-950/70 dark:text-slate-400">
                      <th className="px-3 py-2 font-semibold">ID Petugas</th>
                      <th className="px-3 py-2 font-semibold">Nama Petugas</th>
                      <th className="px-3 py-2 font-semibold">Kode Akses</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                    {importResult.petugasBaru.map((p) => (
                      <tr key={`${p.id}-${p.kode}`}>
                        <td className="px-3 py-2 font-mono text-slate-600 dark:text-slate-400">
                          {p.id}
                        </td>
                        <td className="px-3 py-2 font-semibold text-slate-900 dark:text-slate-100">
                          {p.nama}
                        </td>
                        <td className="px-3 py-2 font-mono text-sm font-bold text-red-700 dark:text-red-400">
                          {p.kode}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
