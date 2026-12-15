import { useCallback, useEffect, useState, type ChangeEvent } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  Loader2,
  RefreshCw,
  X,
} from 'lucide-react';
import { ApiError, fetchServiceOrders } from '../api';
import type { ServiceOrder } from '../types';
import {
  parseExcelWorkbook,
  type ParsedWorkbookResult,
} from '../utils/excelParser';
import {
  generateExcelReportFromTemplate,
  triggerBlobDownload,
  validateTemplateAgainstDashboard,
  type GeneratedReportResult,
  type TemplateCategory,
  type TemplateMatchSummary,
} from '../utils/excelReport';
import { formatIsoToDmy, getTodayWibIso } from '../utils/format';

interface ReportExcelViewProps {
  accessCode: string;
  tanggalList: string[];
  initialTanggal: string;
  onBack: () => void;
  onToast: (type: 'error' | 'success' | 'info', message: string) => void;
}

interface UploadedTemplateState {
  fileName: string;
  buffer: ArrayBuffer;
  parsed: ParsedWorkbookResult;
  match: TemplateMatchSummary;
  dateMismatch: boolean;
}

export function ReportExcelView({
  accessCode,
  tanggalList,
  initialTanggal,
  onBack,
  onToast,
}: ReportExcelViewProps) {
  const [tanggalLaporan, setTanggalLaporan] = useState<string>(
    initialTanggal || tanggalList[0] || ''
  );
  const [loadedDayWib, setLoadedDayWib] = useState<string>(getTodayWibIso());

  const [reportOrders, setReportOrders] = useState<ServiceOrder[]>([]);
  const [isLoadingOrders, setIsLoadingOrders] = useState<boolean>(false);

  // Template hanya disimpan di memori halaman untuk tanggal terpilih
  const [tdPdTemplate, setTdPdTemplate] = useState<UploadedTemplateState | null>(
    null
  );
  const [kpktTemplate, setKpktTemplate] = useState<UploadedTemplateState | null>(
    null
  );

  const [tdPdError, setTdPdError] = useState<string | null>(null);
  const [kpktError, setKpktError] = useState<string | null>(null);

  const [generatingCategory, setGeneratingCategory] =
    useState<TemplateCategory | null>(null);
  const [tdPdGenerated, setTdPdGenerated] =
    useState<GeneratedReportResult | null>(null);
  const [kpktGenerated, setKpktGenerated] =
    useState<GeneratedReportResult | null>(null);

  // Hapus template otomatis jika hari kalender (WIB) berganti saat halaman terbuka
  useEffect(() => {
    const timer = window.setInterval(() => {
      const todayNow = getTodayWibIso();
      if (todayNow !== loadedDayWib) {
        setLoadedDayWib(todayNow);
        setTdPdTemplate(null);
        setKpktTemplate(null);
        setTdPdGenerated(null);
        setKpktGenerated(null);
        onToast(
          'info',
          'Hari telah berganti. Silakan unggah ulang template laporan untuk hari ini.'
        );
      }
    }, 60_000);
    return () => window.clearInterval(timer);
  }, [loadedDayWib, onToast]);

  // Muat data dashboard terbaru setiap kali tanggalLaporan berubah
  const loadOrdersForDate = useCallback(
    async (tanggal: string): Promise<ServiceOrder[]> => {
      if (!tanggal) {
        setReportOrders([]);
        return [];
      }
      setIsLoadingOrders(true);
      try {
        const res = await fetchServiceOrders(accessCode, tanggal);
        setReportOrders(res.data);
        return res.data;
      } catch (err) {
        const msg =
          err instanceof ApiError
            ? err.message
            : 'Gagal memuat data dashboard untuk tanggal laporan.';
        onToast('error', msg);
        return [];
      } finally {
        setIsLoadingOrders(false);
      }
    },
    [accessCode, onToast]
  );

  useEffect(() => {
    if (!tanggalLaporan) return;
    void loadOrdersForDate(tanggalLaporan);
  }, [tanggalLaporan, loadOrdersForDate]);

  // Hapus template jika tanggal laporan diganti
  const handleTanggalChange = (nextDate: string) => {
    setTanggalLaporan(nextDate);
    setTdPdTemplate(null);
    setKpktTemplate(null);
    setTdPdGenerated(null);
    setKpktGenerated(null);
    setTdPdError(null);
    setKpktError(null);
  };

  const handleUploadTemplate = async (
    category: TemplateCategory,
    e: ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (category === 'TDPD') {
      setTdPdError(null);
      setTdPdGenerated(null);
    } else {
      setKpktError(null);
      setKpktGenerated(null);
    }

    try {
      const buffer = await file.arrayBuffer();
      const parsed = parseExcelWorkbook(buffer, file.name);
      const match = validateTemplateAgainstDashboard(
        parsed,
        reportOrders,
        category
      );

      if (match.foundJenis.length === 0) {
        const expectedLabel =
          category === 'TDPD' ? 'sheet TD atau PD' : 'sheet KPKT';
        const errMsg = `File "${file.name}" tidak memuat ${expectedLabel} dengan header "NO" dan "ID PLG" pada 10 baris teratas.`;
        if (category === 'TDPD') {
          setTdPdTemplate(null);
          setTdPdError(errMsg);
        } else {
          setKpktTemplate(null);
          setKpktError(errMsg);
        }
        return;
      }

      const dateMismatch =
        Boolean(parsed.detectedDate) &&
        Boolean(tanggalLaporan) &&
        parsed.detectedDate !== tanggalLaporan;

      const state: UploadedTemplateState = {
        fileName: file.name,
        buffer,
        parsed,
        match,
        dateMismatch,
      };

      if (category === 'TDPD') {
        setTdPdTemplate(state);
      } else {
        setKpktTemplate(state);
      }
    } catch {
      const errMsg = `Gagal membaca template "${file.name}". Pastikan file berformat .xlsx yang valid.`;
      if (category === 'TDPD') {
        setTdPdTemplate(null);
        setTdPdError(errMsg);
      } else {
        setKpktTemplate(null);
        setKpktError(errMsg);
      }
    } finally {
      e.target.value = '';
    }
  };

  const handleGenerate = async (category: TemplateCategory) => {
    const tpl = category === 'TDPD' ? tdPdTemplate : kpktTemplate;
    if (!tpl || !tanggalLaporan) return;

    setGeneratingCategory(category);
    try {
      // Ambil data terbaru dari server untuk tanggal laporan
      const latestOrders = await loadOrdersForDate(tanggalLaporan);

      // Perbarui hasil kecocokan dengan data terbaru
      const refreshedMatch = validateTemplateAgainstDashboard(
        tpl.parsed,
        latestOrders,
        category
      );
      if (category === 'TDPD') {
        setTdPdTemplate((prev) =>
          prev ? { ...prev, match: refreshedMatch } : prev
        );
      } else {
        setKpktTemplate((prev) =>
          prev ? { ...prev, match: refreshedMatch } : prev
        );
      }

      // Salin buffer karena ExcelJS bisa memodifikasi buffer internal
      const bufferCopy = tpl.buffer.slice(0);
      const result = await generateExcelReportFromTemplate({
        templateBuffer: bufferCopy,
        category,
        tanggalLaporan,
        orders: latestOrders,
      });

      if (category === 'TDPD') {
        setTdPdGenerated(result);
      } else {
        setKpktGenerated(result);
      }

      onToast(
        'success',
        `Laporan ${category === 'TDPD' ? 'SO TD-PD' : 'SO KPKT'} siap diunduh (${result.totalFilled} baris terisi).`
      );
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Gagal membuat laporan Excel dari template.';
      onToast('error', msg);
    } finally {
      setGeneratingCategory(null);
    }
  };

  const renderTemplateCard = (
    category: TemplateCategory,
    title: string,
    subtitle: string,
    tpl: UploadedTemplateState | null,
    errorMsg: string | null,
    generated: GeneratedReportResult | null
  ) => {
    const isGenerating = generatingCategory === category;

    return (
      <div className="flex flex-col justify-between space-y-4 rounded-lg border border-slate-200 bg-white p-4 sm:p-5 dark:border-slate-800 dark:bg-slate-900">
        <div className="space-y-3">
          <div className="flex items-start justify-between gap-2">
            <div>
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                {title}
              </h3>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                {subtitle}
              </p>
            </div>
            {tpl && (
              <button
                type="button"
                onClick={() => {
                  if (category === 'TDPD') {
                    setTdPdTemplate(null);
                    setTdPdGenerated(null);
                    setTdPdError(null);
                  } else {
                    setKpktTemplate(null);
                    setKpktGenerated(null);
                    setKpktError(null);
                  }
                }}
                aria-label={`Hapus ${title}`}
                className="flex h-8 w-8 items-center justify-center rounded-md text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>

          <label className="flex min-h-[100px] cursor-pointer flex-col items-center justify-center rounded-lg border border-dashed border-slate-300 bg-slate-50/70 px-4 py-4 text-center transition-colors hover:border-blue-500 hover:bg-blue-50/40 dark:border-slate-700 dark:bg-slate-950/60 dark:hover:border-blue-500">
            <FileSpreadsheet className="h-6 w-6 text-slate-400 dark:text-slate-500" />
            <span className="mt-2 text-xs font-semibold text-slate-800 dark:text-slate-200">
              {tpl ? tpl.fileName : `Unggah ${title} (.xlsx)`}
            </span>
            <span className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
              {tpl
                ? 'Template aktif di memori · klik untuk ganti file'
                : 'Wajib unggah file template hari itu yang kolom hasilnya masih kosong'}
            </span>
            <input
              type="file"
              accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
              onChange={(e) => void handleUploadTemplate(category, e)}
              disabled={isGenerating || !tanggalLaporan}
              className="sr-only"
            />
          </label>

          {errorMsg && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-lg border border-red-300 bg-red-50 px-3 py-2.5 text-xs text-red-900 dark:border-red-900 dark:bg-red-950/60 dark:text-red-200"
            >
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-red-600 dark:text-red-400" />
              <span>{errorMsg}</span>
            </div>
          )}

          {tpl && (
            <div className="space-y-2.5">
              {/* Peringatan merah jika tanggal template berbeda dari tanggal laporan */}
              {tpl.dateMismatch && (
                <div
                  role="alert"
                  className="flex items-start gap-2 rounded-lg border border-red-400 bg-red-50 px-3 py-2.5 text-xs font-medium text-red-900 dark:border-red-800 dark:bg-red-950/70 dark:text-red-200"
                >
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-red-600 dark:text-red-400" />
                  <span>
                    Peringatan: Tanggal template terdeteksi{' '}
                    <strong>{formatIsoToDmy(tpl.parsed.detectedDate)}</strong>,
                    berbeda dengan Tanggal laporan{' '}
                    <strong>{formatIsoToDmy(tanggalLaporan)}</strong>!
                  </span>
                </div>
              )}

              {/* Hasil validasi kecocokan baris */}
              <div className="rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs text-slate-700 dark:border-slate-800 dark:bg-slate-950/60 dark:text-slate-300">
                <p className="font-mono tabular-nums font-medium text-slate-900 dark:text-slate-100">
                  {tpl.match.matchedCount} baris cocok,{' '}
                  {tpl.match.inTemplateOnlyCount} baris di template tidak ada di
                  dashboard, {tpl.match.inDashboardOnlyCount} SO di dashboard
                  tidak ada di template
                </p>
                {category === 'KPKT' && tpl.match.dadakanToAddCount > 0 && (
                  <p className="mt-1 font-mono tabular-nums font-semibold text-orange-700 dark:text-orange-400">
                    {tpl.match.dadakanToAddCount} SO dadakan akan ditambahkan
                    sebagai baris baru
                  </p>
                )}
                <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                  Sheet valid:{' '}
                  {tpl.parsed.sheets
                    .filter((s) => tpl.match.expectedJenis.includes(s.jenis))
                    .map((s) => `${s.sheetName} (${s.jenis})`)
                    .join(', ')}
                </p>
              </div>
            </div>
          )}
        </div>

        {/* Tombol Generate & Ringkasan Pra-Unduh */}
        <div className="space-y-3 border-t border-slate-100 pt-3 dark:border-slate-800">
          <button
            type="button"
            disabled={!tpl || isGenerating || !tanggalLaporan}
            onClick={() => void handleGenerate(category)}
            className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-lg bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-slate-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 disabled:cursor-not-allowed disabled:bg-slate-200 disabled:text-slate-500 dark:bg-blue-600 dark:hover:bg-blue-500 dark:disabled:bg-slate-800 dark:disabled:text-slate-500"
          >
            {isGenerating ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                <span>Mengambil data terbaru &amp; menyusun Excel...</span>
              </>
            ) : (
              <>
                <RefreshCw className="h-4 w-4" />
                <span>
                  {generated ? 'Generate Ulang' : 'Generate'} ({category === 'TDPD' ? 'SO TD-PD' : 'SO KPKT'})
                </span>
              </>
            )}
          </button>

          {generated && (
            <div className="space-y-3 rounded-lg border border-emerald-300 bg-emerald-50/70 p-3.5 text-xs dark:border-emerald-900 dark:bg-emerald-950/40">
              <div className="flex items-center gap-2 font-semibold text-emerald-900 dark:text-emerald-200">
                <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
                <span>Ringkasan Laporan Siap Diunduh</span>
              </div>

              <div className="space-y-1 text-slate-700 dark:text-slate-300">
                {generated.perSheet.map((s) => (
                  <p key={s.sheetName} className="font-mono tabular-nums">
                    Sheet {s.sheetName} ({s.jenis}):{' '}
                    <strong>{s.filledCount}</strong> baris terisi (Selesai:{' '}
                    {s.selesaiCount}, Gagal: {s.gagalCount}, Belum dikerjakan:{' '}
                    {s.unfinishedCount}
                    {s.jenis === 'KPKT'
                      ? `, Baris dadakan ditambahkan: ${s.dadakanAddedCount}`
                      : ''}
                    )
                  </p>
                ))}
              </div>

              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-emerald-200 pt-2 font-mono tabular-nums text-[11px] text-slate-700 dark:border-emerald-900/70 dark:text-slate-300">
                <span>Total terisi: {generated.totalFilled}</span>
                <span>·</span>
                <span className="text-emerald-700 dark:text-emerald-400">
                  Selesai: {generated.totalSelesai}
                </span>
                <span>·</span>
                <span className="text-red-700 dark:text-red-400">
                  Gagal: {generated.totalGagal}
                </span>
                <span>·</span>
                <span>Belum dikerjakan (kosong): {generated.totalUnfinished}</span>
                {category === 'KPKT' && (
                  <>
                    <span>·</span>
                    <span className="font-semibold text-orange-700 dark:text-orange-400">
                      Baris dadakan ditambahkan: {generated.totalDadakanAdded}
                    </span>
                  </>
                )}
              </div>

              <button
                type="button"
                onClick={() =>
                  triggerBlobDownload(generated.blob, generated.fileName)
                }
                className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-lg bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-emerald-700 dark:bg-emerald-600 dark:hover:bg-emerald-500"
              >
                <Download className="h-4 w-4 shrink-0" />
                <span className="truncate">Unduh {generated.fileName}</span>
              </button>
            </div>
          )}
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-5">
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
              Laporan Excel Hasil Pekerjaan
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Isi hasil pekerjaan langsung ke file template harian tanpa mengubah format, lebar kolom, filter, atau sheet rekap
            </p>
          </div>
        </div>
      </div>

      {/* Pilihan Tanggal Laporan */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-lg border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-wrap items-center gap-3">
          <div>
            <label
              htmlFor="report-tanggal-select"
              className="block text-xs font-semibold text-slate-800 dark:text-slate-200"
            >
              Tanggal Laporan
            </label>
            <select
              id="report-tanggal-select"
              value={tanggalLaporan}
              onChange={(e) => handleTanggalChange(e.target.value)}
              disabled={tanggalList.length === 0}
              className="mt-1 min-h-[42px] min-w-[180px] rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-sm text-slate-900 focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
            >
              {tanggalList.length === 0 ? (
                <option value="">Belum ada tanggal</option>
              ) : (
                tanggalList.map((tgl) => (
                  <option key={tgl} value={tgl}>
                    {formatIsoToDmy(tgl)}
                  </option>
                ))
              )}
            </select>
          </div>

          <div className="text-xs text-slate-500 dark:text-slate-400">
            {isLoadingOrders ? (
              <span className="inline-flex items-center gap-1.5">
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                Memuat data tanggal...
              </span>
            ) : (
              <span className="font-mono tabular-nums">
                {reportOrders.length} SO tercatat pada{' '}
                {formatIsoToDmy(tanggalLaporan)}
              </span>
            )}
          </div>
        </div>

        <p className="max-w-md text-xs text-slate-500 dark:text-slate-400">
          Template hanya disimpan sementara di memori halaman ini dan terhapus
          otomatis bila tanggal diganti, halaman dimuat ulang, atau hari berganti.
          Laporan boleh dibuat kapan saja (laporan sementara) dan dapat dibuat
          ulang setelah data bertambah.
        </p>
      </div>

      {/* Input Template Laporan (WAJIB tiap hari) */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {renderTemplateCard(
          'TDPD',
          'Template SO TD-PD',
          'Mengisi sheet TD (STAND METER, SEGEL DINAS/TD, PELAKSANA, KETERANGAN) dan PD (TANGGAL PD, STAND METER, KETERANGAN). Sheet KETERANGAN tidak diubah.',
          tdPdTemplate,
          tdPdError,
          tdPdGenerated
        )}

        {renderTemplateCard(
          'KPKT',
          'Template SO KPKT',
          'Mengisi sheet KPKT (TANGGAL PELAKSANAAN, PELAKSANA, STAND METER, SEGEL TD/KPKT, KETERANGAN). Kolom TANGGAL PAYMENT tidak diubah.',
          kpktTemplate,
          kpktError,
          kpktGenerated
        )}
      </div>
    </div>
  );
}
