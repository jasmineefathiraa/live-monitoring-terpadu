import { useEffect, useState, type ChangeEvent } from 'react';
import {
  AlertTriangle,
  Camera,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  ExternalLink,
  Loader2,
  Pencil,
  PhoneCall,
  RefreshCw,
  Save,
  Search,
  UserCheck,
  X,
  XCircle,
} from 'lucide-react';
import { ApiError, uploadSOFoto } from '../api';
import { APP_CONFIG } from '../config';
import type {
  Petugas,
  ServiceOrder,
  SOLogEntry,
  User,
  UserRole,
} from '../types';
import {
  buildCallCenterScript,
  buildGoogleMapsSearchUrl,
  formatDateTimeDisplay,
  formatIsoToDmy,
  formatRupiah,
  getDisplayPetugasName,
  getJenisFullName,
  getStatusMeta,
  hasPakaiAirWarning,
  isDadakanSO,
  isFilledValue,
  isTerminalStatus,
  normalizeJenis,
  normalizeStatus,
  normalizeSumber,
  resolvePetugasId,
} from '../utils/format';
import { compressImageToJpeg } from '../utils/imageCompress';
import { ShapeIndicator } from './ShapeIndicator';
import { SOPhotoGallery } from './SOPhotoGallery';

interface SODetailPanelProps {
  accessCode: string;
  so: ServiceOrder | null;
  petugasList: Petugas[];
  userRole: UserRole;
  currentUser: User;
  logs: SOLogEntry[];
  isLoadingLogs: boolean;
  logError: string | null;
  onRefreshLogs: () => void;
  onClose: () => void;
  onAssignPetugas: (soId: string, petugasId: string) => Promise<void>;
  assigningSOId: string | null;
  onSubmitFieldResult: (payload: {
    id: string;
    status: 'Selesai' | 'Gagal';
    stand_meter: string;
    segel: string;
    keterangan: string;
  }) => Promise<void>;
  onRevisiSO: (payload: {
    id: string;
    stand_meter: string;
    segel: string;
    alasan: string;
  }) => Promise<{ ok: boolean; error?: string }>;
  isRevisingSO: boolean;
  onPhotoUploaded: (soId: string, fileId: string) => void;
  isUpdatingFieldStatus: boolean;
  onToast: (type: 'error' | 'success' | 'info', message: string) => void;
}

interface LocalUploadPhoto {
  localId: string;
  previewUrl: string;
  base64: string;
  status: 'uploading' | 'uploaded' | 'error';
  fileId?: string;
  error?: string;
}

export function SODetailPanel({
  accessCode,
  so,
  petugasList,
  userRole,
  currentUser,
  logs,
  isLoadingLogs,
  logError,
  onRefreshLogs,
  onClose,
  onAssignPetugas,
  assigningSOId,
  onSubmitFieldResult,
  onRevisiSO,
  isRevisingSO,
  onPhotoUploaded,
  isUpdatingFieldStatus,
  onToast,
}: SODetailPanelProps) {
  const [selectedPetugasId, setSelectedPetugasId] = useState('');
  const [copiedScript, setCopiedScript] = useState(false);

  // Form Hasil Pekerjaan (Lapangan)
  const [standMeter, setStandMeter] = useState('');
  const [segel, setSegel] = useState('');
  const [keterangan, setKeterangan] = useState('');
  const [localPhotos, setLocalPhotos] = useState<LocalUploadPhoto[]>([]);
  const [formError, setFormError] = useState<string | null>(null);
  const [confirmAction, setConfirmAction] = useState<'Selesai' | 'Gagal' | null>(
    null
  );
  const [submitPhase, setSubmitPhase] = useState<'idle' | 'sending'>(
    'idle'
  );

  // Form Revisi Stand Meter / Segel (Technical & Petugas pemilik SO berstatus Selesai)
  const [isRevisiOpen, setIsRevisiOpen] = useState(false);
  const [revStandMeter, setRevStandMeter] = useState('');
  const [revSegel, setRevSegel] = useState('');
  const [revAlasan, setRevAlasan] = useState('');
  const [revError, setRevError] = useState<string | null>(null);
  const [confirmRevisi, setConfirmRevisi] = useState(false);

  // Reset state lokal ketika berganti SO
  useEffect(() => {
    if (!so) return;
    setSelectedPetugasId(resolvePetugasId(so.Petugas, petugasList));
    setCopiedScript(false);
    setStandMeter(isFilledValue(so.Stand_Meter) ? String(so.Stand_Meter) : '');
    setSegel(so.Segel ? String(so.Segel).toUpperCase() : '');
    setKeterangan(so.Keterangan ?? '');
    setLocalPhotos([]);
    setFormError(null);
    setConfirmAction(null);
    setSubmitPhase('idle');
    setIsRevisiOpen(false);
    setRevStandMeter(
      isFilledValue(so.Stand_Meter) ? String(so.Stand_Meter) : ''
    );
    setRevSegel(so.Segel ? String(so.Segel).toUpperCase() : '');
    setRevAlasan('');
    setRevError(null);
    setConfirmRevisi(false);
  }, [so?.ID_SO]);

  // Sinkronkan dropdown petugas jika daftar petugas berubah
  useEffect(() => {
    if (so) {
      setSelectedPetugasId(resolvePetugasId(so.Petugas, petugasList));
    }
  }, [so?.Petugas, petugasList]);

  if (!so) return null;

  const statusMeta = getStatusMeta(so.Status);
  const normalizedStatus = normalizeStatus(so.Status);
  const normalizedJenis = normalizeJenis(so.Jenis);
  const petugasName = getDisplayPetugasName(so, petugasList);
  const currentPetugasId = resolvePetugasId(so.Petugas, petugasList);
  const isAssigning = assigningSOId === so.ID_SO;
  const terminal = isTerminalStatus(so.Status);
  const pakaiAir = hasPakaiAirWarning(so.Periode);
  const dadakan = isDadakanSO(so);
  const isManagerRole = userRole === 'Collection' || userRole === 'Technical';
  const canAssign = userRole === 'Technical';

  const isOwnerPetugas =
    userRole === 'Lapangan' &&
    (currentPetugasId === String(currentUser.id).trim() ||
      String(so.Petugas ?? '').trim() === String(currentUser.id).trim() ||
      String(so.Petugas_Nama ?? '').trim().toLowerCase() ===
        String(currentUser.nama ?? '').trim().toLowerCase());

  const canRevisi =
    normalizedStatus === 'Selesai' &&
    (userRole === 'Technical' || isOwnerPetugas);

  const hasBeenRevised = logs.some((entry) => {
    const fields = [
      entry.Keterangan,
      entry.Catatan,
      entry.Status_Baru,
      entry.Status_Lama,
    ];
    return fields.some((f) =>
      String(f ?? '').trim().toLowerCase().startsWith('revisi')
    );
  });

  const currentStandNormalized = isFilledValue(so.Stand_Meter)
    ? String(so.Stand_Meter).trim().replace(',', '.')
    : '';
  const currentSegelNormalized =
    normalizedJenis === 'PD' ? '' : String(so.Segel ?? '').trim().toUpperCase();
  const revStandNormalized = revStandMeter.trim().replace(',', '.');
  const revSegelNormalized =
    normalizedJenis === 'PD' ? '' : revSegel.trim().toUpperCase();
  const hasRevisionChanges =
    revStandNormalized !== currentStandNormalized ||
    (normalizedJenis !== 'PD' && revSegelNormalized !== currentSegelNormalized);

  const googleSearchAddressUrl = buildGoogleMapsSearchUrl(
    so.Alamat || so.Nama,
    so.Kecamatan
  );

  const callCenterScript =
    userRole === 'CallCenter' ? buildCallCenterScript(so, petugasName) : '';

  // Gabungkan ID foto dari server + yang baru berhasil diunggah di sesi ini (hindari ganda)
  const uploadedPhotoIds = Array.from(
    new Set([
      ...so.Foto,
      ...localPhotos
        .filter((p) => p.status === 'uploaded' && p.fileId)
        .map((p) => p.fileId as string),
    ])
  );
  const uploadingCount = localPhotos.filter(
    (p) => p.status === 'uploading'
  ).length;
  const totalPhotoSlotsUsed =
    so.Foto.length +
    localPhotos.filter(
      (p) => !(p.status === 'uploaded' && p.fileId && so.Foto.includes(p.fileId))
    ).length;
  const remainingPhotoSlots = Math.max(
    0,
    APP_CONFIG.MAX_PHOTOS_PER_SO - totalPhotoSlotsUsed
  );

  const segelLabel =
    normalizedJenis === 'KPKT' ? 'Segel TD/KPKT' : 'Segel Dinas/TD';
  const photoFieldLabel =
    normalizedJenis === 'KPKT'
      ? 'Foto pembukaan segel'
      : normalizedJenis === 'PD'
        ? 'Foto pencabutan (opsional)'
        : 'Foto penyegelan';
  const requiresSegelAndPhoto =
    normalizedJenis === 'TD' || normalizedJenis === 'KPKT';

  const handleCopyScript = async () => {
    try {
      await navigator.clipboard.writeText(callCenterScript);
      setCopiedScript(true);
      window.setTimeout(() => setCopiedScript(false), 2000);
    } catch {
      // Abaikan
    }
  };

  const uploadSingleLocalPhoto = async (photo: LocalUploadPhoto) => {
    setLocalPhotos((prev) =>
      prev.map((item) =>
        item.localId === photo.localId
          ? { ...item, status: 'uploading', error: undefined }
          : item
      )
    );

    try {
      const res = await uploadSOFoto({
        kode: accessCode,
        id: so.ID_SO,
        data: photo.base64,
      });
      const fileId = res.fileId || `uploaded-${photo.localId}`;
      setLocalPhotos((prev) =>
        prev.map((item) =>
          item.localId === photo.localId
            ? { ...item, status: 'uploaded', fileId }
            : item
        )
      );
      if (res.fileId) {
        onPhotoUploaded(so.ID_SO, res.fileId);
      }
      onToast(
        'success',
        `Foto berhasil diunggah (${res.jumlah ?? uploadedPhotoIds.length + 1}/${APP_CONFIG.MAX_PHOTOS_PER_SO}).`
      );
    } catch (err) {
      const msg =
        err instanceof ApiError ? err.message : 'Gagal mengunggah foto.';
      setLocalPhotos((prev) =>
        prev.map((item) =>
          item.localId === photo.localId
            ? { ...item, status: 'error', error: msg }
            : item
        )
      );
      onToast('error', msg);
    }
  };

  const handlePhotoFilesSelected = async (e: ChangeEvent<HTMLInputElement>) => {
    const selectedFiles = Array.from(e.target.files ?? []);
    e.target.value = '';
    if (selectedFiles.length === 0) return;

    if (remainingPhotoSlots <= 0) {
      onToast(
        'error',
        `Maksimal ${APP_CONFIG.MAX_PHOTOS_PER_SO} foto per SO sudah tercapai.`
      );
      return;
    }

    const filesToProcess = selectedFiles.slice(0, remainingPhotoSlots);
    if (selectedFiles.length > remainingPhotoSlots) {
      onToast(
        'info',
        `Hanya ${remainingPhotoSlots} foto diproses karena batas maksimal ${APP_CONFIG.MAX_PHOTOS_PER_SO} foto per SO.`
      );
    }

    setFormError(null);

    // Kompres dan kirim satu per satu
    for (const file of filesToProcess) {
      try {
        const compressed = await compressImageToJpeg(file);
        const localPhoto: LocalUploadPhoto = {
          localId: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          previewUrl: compressed.dataUrl,
          base64: compressed.base64,
          status: 'uploading',
        };
        setLocalPhotos((prev) => [...prev, localPhoto]);
        await uploadSingleLocalPhoto(localPhoto);
      } catch {
        onToast('error', `Gagal memproses gambar "${file.name}".`);
      }
    }
  };

  const validateAndRequestConfirm = (target: 'Selesai' | 'Gagal') => {
    setFormError(null);

    if (uploadingCount > 0) {
      setFormError('Tunggu hingga semua proses unggah foto selesai terlebih dahulu.');
      return;
    }

    if (target === 'Selesai') {
      const standTrim = standMeter.trim();
      if (standTrim === '' || !/^\d+([.,]\d+)?$/.test(standTrim)) {
        setFormError('Stand meter wajib diisi berupa angka (nilai 0 diperbolehkan).');
        return;
      }
      if (requiresSegelAndPhoto && segel.trim() === '') {
        setFormError(`${segelLabel} wajib diisi untuk menandai pekerjaan Selesai.`);
        return;
      }
      if (requiresSegelAndPhoto && uploadedPhotoIds.length < 1) {
        setFormError(
          `Minimal 1 ${photoFieldLabel.toLowerCase()} wajib diunggah untuk status Selesai.`
        );
        return;
      }
    } else {
      if (keterangan.trim().length < 3) {
        setFormError(
          'Keterangan wajib diisi minimal 3 huruf untuk menandai pekerjaan Gagal.'
        );
        return;
      }
    }

    setConfirmAction(target);
  };

  const handleConfirmedFieldSubmit = async () => {
    if (!confirmAction) return;
    const actionTarget = confirmAction;
    setSubmitPhase('sending');
    await onSubmitFieldResult({
      id: so.ID_SO,
      status: actionTarget,
      stand_meter: standMeter.trim().replace(',', '.'),
      segel: normalizedJenis === 'PD' ? '' : segel.trim().toUpperCase(),
      keterangan: keterangan.trim(),
    });
    setSubmitPhase('idle');
    setConfirmAction(null);
  };

  const handleOpenRevisiForm = () => {
    setRevStandMeter(
      isFilledValue(so.Stand_Meter) ? String(so.Stand_Meter) : ''
    );
    setRevSegel(
      normalizedJenis === 'PD' ? '' : String(so.Segel ?? '').trim().toUpperCase()
    );
    setRevAlasan('');
    setRevError(null);
    setConfirmRevisi(false);
    setIsRevisiOpen(true);
  };

  const handleRequestRevisiConfirm = () => {
    setRevError(null);
    if (!hasRevisionChanges) return;

    const standTrim = revStandMeter.trim();
    if (standTrim === '' || !/^\d+([.,]\d+)?$/.test(standTrim)) {
      setRevError(
        'Stand meter wajib diisi berupa angka (nilai 0 diperbolehkan).'
      );
      return;
    }

    if (normalizedJenis !== 'PD' && revSegel.trim() === '') {
      setRevError(`${segelLabel} wajib diisi.`);
      return;
    }

    setConfirmRevisi(true);
  };

  const handleConfirmedRevisiSubmit = async () => {
    setRevError(null);
    const result = await onRevisiSO({
      id: so.ID_SO,
      stand_meter: revStandMeter.trim().replace(',', '.'),
      segel: normalizedJenis === 'PD' ? '' : revSegel.trim().toUpperCase(),
      alasan: revAlasan.trim(),
    });
    if (result.ok) {
      setConfirmRevisi(false);
      setIsRevisiOpen(false);
      setRevAlasan('');
    } else {
      setConfirmRevisi(false);
      setRevError(result.error || 'Gagal menyimpan revisi.');
    }
  };

  const detailRows: Array<{
    label: string;
    value: string;
    mono?: boolean;
    className?: string;
  }> = [
    { label: 'No. SO', value: so.ID_SO, mono: true },
    { label: 'ID PLG', value: so.ID_PLG, mono: true },
    { label: 'Tanggal SO', value: so.Tanggal ? formatIsoToDmy(so.Tanggal) : '', mono: true },
    { label: 'Jenis', value: getJenisFullName(so.Jenis) },
    { label: 'Sumber', value: normalizeSumber(so.Sumber) },
    { label: 'Status', value: statusMeta.label, className: `font-semibold ${statusMeta.textClass}` },
    { label: 'Petugas', value: petugasName },
    { label: 'Cycle', value: so.Cycle, mono: true },
    { label: 'PIC', value: so.PIC },
    {
      label: 'Jml Bill',
      value: isFilledValue(so.Jml_Bill) ? String(so.Jml_Bill) : '',
      mono: true,
    },
    { label: 'Periode', value: so.Periode },
    {
      label: 'Sisa Tagihan',
      value: isFilledValue(so.Sisa_Tagihan) ? formatRupiah(so.Sisa_Tagihan) : '',
      mono: true,
    },
    {
      label: 'Prioritas',
      value: isFilledValue(so.Prioritas) ? `#${so.Prioritas}` : '',
      mono: true,
    },
    { label: 'Zona', value: so.Zona ?? '' },
    { label: 'Catatan SO', value: so.Catatan_SO ?? '' },
    { label: 'Seri Meter', value: so.Seri_Meter, mono: true },
    {
      label: 'Tanggal Payment',
      value: so.Tanggal_Payment ? formatIsoToDmy(so.Tanggal_Payment) : '',
      mono: true,
    },
    {
      label: 'Stand Meter',
      value: isFilledValue(so.Stand_Meter) ? String(so.Stand_Meter) : '',
      mono: true,
    },
    {
      label: segelLabel,
      value: so.Segel,
      mono: true,
    },
    {
      label: 'Tanggal PD',
      value: so.Tanggal_PD ? formatIsoToDmy(so.Tanggal_PD) : '',
      mono: true,
    },
    {
      label: 'Tanggal Pelaksanaan',
      value: so.Tanggal_Pelaksanaan
        ? formatIsoToDmy(so.Tanggal_Pelaksanaan)
        : '',
      mono: true,
    },
    {
      label: 'Alamat',
      value: [so.Alamat, so.Kecamatan && `Kec. ${so.Kecamatan}`]
        .filter(Boolean)
        .join(' — '),
    },
    { label: 'Keterangan', value: so.Keterangan },
    {
      label: 'Update Terakhir',
      value: so.Waktu_Update ? formatDateTimeDisplay(so.Waktu_Update) : '',
      mono: true,
    },
  ].filter((row) => isFilledValue(row.value));

  const canViewPhotos =
    userRole === 'Collection' ||
    userRole === 'Technical' ||
    userRole === 'Lapangan';

  return (
    <div
      className="fixed inset-0 z-[1000] flex justify-end bg-slate-950/45"
      onClick={onClose}
    >
      <aside
        aria-label="Detail Service Order"
        onClick={(e) => e.stopPropagation()}
        className="flex h-full w-full max-w-lg flex-col border-l border-slate-200 bg-white shadow-2xl dark:border-slate-800 dark:bg-slate-900"
      >
        {/* Header Detail */}
        <div className="flex items-start justify-between gap-4 border-b border-slate-200 px-5 py-4 dark:border-slate-800">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <ShapeIndicator jenis={so.Jenis} status={so.Status} size={15} />
              <span className={`text-xs font-semibold ${statusMeta.textClass}`}>
                {statusMeta.label}
              </span>
              <span
                aria-hidden="true"
                className="text-slate-300 dark:text-slate-600"
              >
                ·
              </span>
              <span className="font-mono text-xs tabular-nums text-slate-500 dark:text-slate-400">
                {so.ID_PLG || so.ID_SO}
              </span>
              {dadakan && (
                <span className="inline-block rounded border border-orange-300 bg-orange-100 px-1.5 py-0.5 text-[11px] font-semibold text-orange-800 dark:border-orange-800 dark:bg-orange-950/70 dark:text-orange-300">
                  Dadakan
                </span>
              )}
              {hasBeenRevised && (
                <span className="inline-block rounded border border-indigo-300 bg-indigo-50 px-1.5 py-0.5 text-[11px] font-semibold text-indigo-800 dark:border-indigo-800 dark:bg-indigo-950/70 dark:text-indigo-300">
                  Pernah direvisi
                </span>
              )}
            </div>
            <h2 className="mt-1 truncate text-lg font-bold text-slate-900 dark:text-slate-50">
              {so.Nama || 'Tanpa Nama'}
            </h2>
            {pakaiAir && (
              <div className="mt-1.5">
                <span className="inline-block rounded bg-red-600 px-2.5 py-0.5 text-xs font-semibold text-white">
                  Disegel tapi masih pakai air
                </span>
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup panel detail"
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-slate-200 text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-slate-100"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Konten Scrollable */}
        <div className="flex-1 space-y-6 overflow-y-auto px-5 py-5">
          {/* PETUGAS LAPANGAN: Form Hasil Pekerjaan (bila belum Selesai/Gagal) */}
          {userRole === 'Lapangan' && !terminal && (
            <section
              aria-label="Form hasil pekerjaan lapangan"
              className="space-y-4 rounded-lg border border-slate-200 bg-slate-50 p-4 dark:border-slate-800 dark:bg-slate-950/60"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Hasil Pekerjaan Lapangan
                </h3>
              </div>

              {/* 1. Stand Meter */}
              <div>
                <label
                  htmlFor="field-stand-meter"
                  className="mb-1 block text-xs font-semibold text-slate-800 dark:text-slate-200"
                >
                  Stand Meter{' '}
                  <span className="font-normal text-slate-500 dark:text-slate-400">
                    (wajib untuk Selesai)
                  </span>
                </label>
                <input
                  id="field-stand-meter"
                  type="text"
                  inputMode="numeric"
                  value={standMeter}
                  onChange={(e) => {
                    setStandMeter(e.target.value);
                    setFormError(null);
                  }}
                  disabled={isUpdatingFieldStatus || submitPhase !== 'idle'}
                  placeholder="Contoh: 1245 atau 0"
                  className="min-h-[44px] w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-sm text-slate-900 placeholder:font-sans placeholder:text-slate-400 focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                />
              </div>

              {/* 2. Segel Dinas (hanya TD & KPKT; sembunyikan untuk PD) */}
              {normalizedJenis !== 'PD' && (
                <div>
                  <label
                    htmlFor="field-segel"
                    className="mb-1 block text-xs font-semibold text-slate-800 dark:text-slate-200"
                  >
                    {segelLabel}{' '}
                    <span className="font-normal text-slate-500 dark:text-slate-400">
                      (huruf besar, wajib untuk Selesai)
                    </span>
                  </label>
                  <input
                    id="field-segel"
                    type="text"
                    value={segel}
                    onChange={(e) => {
                      setSegel(e.target.value.toUpperCase());
                      setFormError(null);
                    }}
                    disabled={isUpdatingFieldStatus || submitPhase !== 'idle'}
                    placeholder={`Masukkan nomor ${segelLabel}`}
                    className="min-h-[44px] w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-sm uppercase text-slate-900 placeholder:font-sans placeholder:normal-case placeholder:text-slate-400 focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                  />
                </div>
              )}

              {/* 3. Foto Kegiatan */}
              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <label
                    htmlFor="field-photo-input"
                    className="text-xs font-semibold text-slate-800 dark:text-slate-200"
                  >
                    {photoFieldLabel}{' '}
                    {requiresSegelAndPhoto && (
                      <span className="font-normal text-slate-500 dark:text-slate-400">
                        (min. 1 untuk Selesai)
                      </span>
                    )}
                  </label>
                  <span className="font-mono text-[11px] tabular-nums text-slate-500 dark:text-slate-400">
                    {uploadedPhotoIds.length}/{APP_CONFIG.MAX_PHOTOS_PER_SO} foto
                  </span>
                </div>

                <label
                  className={`flex min-h-[48px] items-center justify-center gap-2 rounded-lg border border-dashed px-4 py-3 text-xs font-semibold transition-colors ${
                    remainingPhotoSlots > 0
                      ? 'cursor-pointer border-blue-400 bg-white text-blue-700 hover:bg-blue-50 dark:border-blue-700 dark:bg-slate-900 dark:text-blue-300 dark:hover:bg-blue-950/40'
                      : 'cursor-not-allowed border-slate-300 bg-slate-100 text-slate-400 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-500'
                  }`}
                >
                  <Camera className="h-4 w-4 shrink-0" />
                  <span>
                    {remainingPhotoSlots > 0
                      ? `Ambil / Pilih Foto (${remainingPhotoSlots} slot tersisa)`
                      : `Batas maksimal ${APP_CONFIG.MAX_PHOTOS_PER_SO} foto tercapai`}
                  </span>
                  <input
                    id="field-photo-input"
                    type="file"
                    accept="image/*"
                    capture="environment"
                    onChange={(e) => void handlePhotoFilesSelected(e)}
                    disabled={remainingPhotoSlots <= 0 || submitPhase !== 'idle'}
                    className="sr-only"
                  />
                </label>

                {/* Thumbnail foto yang diunggah di sesi ini */}
                {localPhotos.length > 0 && (
                  <div className="grid grid-cols-3 gap-2">
                    {localPhotos.map((p) => (
                      <div
                        key={p.localId}
                        className="relative aspect-square overflow-hidden rounded-lg border border-slate-200 bg-slate-100 dark:border-slate-800 dark:bg-slate-900"
                      >
                        <img
                          src={p.previewUrl}
                          alt="Foto unggahan"
                          referrerPolicy="no-referrer"
                          className={`h-full w-full object-cover ${
                            p.status !== 'uploaded' ? 'opacity-60' : ''
                          }`}
                        />
                        {p.status === 'uploading' && (
                          <div className="absolute inset-0 flex flex-col items-center justify-center bg-slate-950/55 text-white">
                            <Loader2 className="h-5 w-5 animate-spin" />
                            <span className="mt-1 text-[10px] font-medium">
                              Mengunggah...
                            </span>
                          </div>
                        )}
                        {p.status === 'uploaded' && (
                          <span className="absolute top-1.5 right-1.5 flex h-5 w-5 items-center justify-center rounded-full bg-emerald-600 text-white shadow">
                            <Check className="h-3 w-3" />
                          </span>
                        )}
                        {p.status === 'error' && (
                          <div className="absolute inset-0 flex flex-col items-center justify-center gap-1 bg-red-950/75 p-1.5 text-center text-white">
                            <span className="text-[10px] font-medium">Gagal</span>
                            <button
                              type="button"
                              onClick={() => void uploadSingleLocalPhoto(p)}
                              className="inline-flex items-center gap-1 rounded bg-white px-2 py-1 text-[10px] font-semibold text-red-700 hover:bg-red-50"
                            >
                              <RefreshCw className="h-3 w-3" />
                              <span>Coba lagi</span>
                            </button>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}

                {/* Foto sebelumnya yang sudah tersimpan di server (sebelum reload) */}
                {so.Foto.length > 0 && (
                  <SOPhotoGallery
                    accessCode={accessCode}
                    soId={so.ID_SO}
                    fileIds={so.Foto}
                    title="Foto Tersimpan di Server"
                  />
                )}
              </div>

              {/* 4. Keterangan */}
              <div>
                <label
                  htmlFor="field-keterangan"
                  className="mb-1 block text-xs font-semibold text-slate-800 dark:text-slate-200"
                >
                  Keterangan{' '}
                  <span className="font-normal text-slate-500 dark:text-slate-400">
                    (wajib min. 3 huruf untuk Gagal, opsional untuk Selesai)
                  </span>
                </label>
                <textarea
                  id="field-keterangan"
                  rows={3}
                  value={keterangan}
                  onChange={(e) => {
                    setKeterangan(e.target.value);
                    setFormError(null);
                  }}
                  disabled={isUpdatingFieldStatus || submitPhase !== 'idle'}
                  placeholder="Tulis keterangan hasil pekerjaan atau alasan kendala..."
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                />
              </div>

              {formError && (
                <div
                  role="alert"
                  className="flex items-start gap-2 rounded-lg border border-red-300 bg-red-50 px-3 py-2.5 text-xs font-medium text-red-800 dark:border-red-900 dark:bg-red-950/60 dark:text-red-200"
                >
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-red-600 dark:text-red-400" />
                  <span>{formError}</span>
                </div>
              )}

              {/* Konfirmasi sebelum mengirim */}
              {confirmAction ? (
                <div className="space-y-3 rounded-lg border border-amber-300 bg-amber-50 p-3.5 text-xs dark:border-amber-800 dark:bg-amber-950/60">
                  <p className="font-semibold text-amber-950 dark:text-amber-100">
                    Kirim status &ldquo;{confirmAction}&rdquo;? Setelah dikirim
                    tidak dapat diubah.
                  </p>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      disabled={submitPhase !== 'idle'}
                      onClick={() => setConfirmAction(null)}
                      className="min-h-[44px] rounded-lg border border-slate-300 bg-white px-3 py-2 font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                    >
                      Batal
                    </button>
                    <button
                      type="button"
                      disabled={submitPhase !== 'idle'}
                      onClick={() => void handleConfirmedFieldSubmit()}
                      className={`inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-lg px-3 py-2 font-semibold text-white disabled:opacity-60 ${
                        confirmAction === 'Selesai'
                          ? 'bg-emerald-600 hover:bg-emerald-700'
                          : 'bg-red-600 hover:bg-red-700'
                      }`}
                    >
                      {submitPhase === 'sending' ? (
                        <>
                          <Loader2 className="h-4 w-4 animate-spin" />
                          <span>Mengirim...</span>
                        </>
                      ) : (
                        <span>Ya, Kirim {confirmAction}</span>
                      )}
                    </button>
                  </div>
                </div>
              ) : (
                <div className="grid grid-cols-2 gap-2.5 pt-1">
                  <button
                    type="button"
                    disabled={isUpdatingFieldStatus || uploadingCount > 0}
                    onClick={() => validateAndRequestConfirm('Selesai')}
                    className="inline-flex min-h-[50px] items-center justify-center gap-2 rounded-lg bg-emerald-600 px-4 py-3 text-sm font-semibold text-white transition-colors hover:bg-emerald-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600 disabled:cursor-not-allowed disabled:bg-slate-200 disabled:text-slate-500 dark:bg-emerald-600 dark:hover:bg-emerald-500 dark:disabled:bg-slate-800 dark:disabled:text-slate-500"
                  >
                    <CheckCircle2 className="h-4 w-4 shrink-0" />
                    <span>Selesai</span>
                  </button>

                  <button
                    type="button"
                    disabled={isUpdatingFieldStatus || uploadingCount > 0}
                    onClick={() => validateAndRequestConfirm('Gagal')}
                    className="inline-flex min-h-[50px] items-center justify-center gap-2 rounded-lg bg-red-600 px-4 py-3 text-sm font-semibold text-white transition-colors hover:bg-red-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-600 disabled:cursor-not-allowed disabled:bg-slate-200 disabled:text-slate-500 dark:bg-red-600 dark:hover:bg-red-500 dark:disabled:bg-slate-800 dark:disabled:text-slate-500"
                  >
                    <XCircle className="h-4 w-4 shrink-0" />
                    <span>Gagal</span>
                  </button>
                </div>
              )}
            </section>
          )}

          {/* Ringkasan Hasil Read-Only + Galeri Foto setelah Selesai/Gagal (Lapangan, Collection, Technical; CallCenter TIDAK melihat foto) */}
          {canViewPhotos && (terminal || (isManagerRole && so.Foto.length > 0)) && (
            <section
              aria-label="Ringkasan hasil pekerjaan"
              className="space-y-3 rounded-lg border border-slate-200 bg-slate-50 p-4 dark:border-slate-800 dark:bg-slate-950/60"
            >
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Hasil Pekerjaan
                </h3>
                <span className={`text-xs font-semibold ${statusMeta.textClass}`}>
                  {statusMeta.label}
                </span>
              </div>

              <dl className="grid grid-cols-2 gap-x-4 gap-y-2 text-xs">
                {isFilledValue(so.Stand_Meter) && (
                  <div>
                    <dt className="text-slate-500 dark:text-slate-400">Stand Meter</dt>
                    <dd className="font-mono font-semibold text-slate-900 dark:text-slate-100">
                      {String(so.Stand_Meter)}
                    </dd>
                  </div>
                )}
                {isFilledValue(so.Segel) && (
                  <div>
                    <dt className="text-slate-500 dark:text-slate-400">{segelLabel}</dt>
                    <dd className="font-mono font-semibold text-slate-900 dark:text-slate-100">
                      {so.Segel}
                    </dd>
                  </div>
                )}
                {isFilledValue(so.Tanggal_Pelaksanaan) && (
                  <div>
                    <dt className="text-slate-500 dark:text-slate-400">
                      Tanggal Pelaksanaan
                    </dt>
                    <dd className="font-mono font-semibold text-slate-900 dark:text-slate-100">
                      {formatIsoToDmy(so.Tanggal_Pelaksanaan)}
                    </dd>
                  </div>
                )}
                {isFilledValue(so.Tanggal_PD) && (
                  <div>
                    <dt className="text-slate-500 dark:text-slate-400">Tanggal PD</dt>
                    <dd className="font-mono font-semibold text-slate-900 dark:text-slate-100">
                      {formatIsoToDmy(so.Tanggal_PD)}
                    </dd>
                  </div>
                )}
                {isFilledValue(so.Keterangan) && (
                  <div className="col-span-2">
                    <dt className="text-slate-500 dark:text-slate-400">Keterangan</dt>
                    <dd className="mt-0.5 whitespace-pre-wrap text-slate-900 dark:text-slate-100">
                      {so.Keterangan}
                    </dd>
                  </div>
                )}
              </dl>

              {/* Revisi Stand Meter / Segel (khusus Technical & Petugas pemilik SO berstatus Selesai) */}
              {canRevisi && (
                <div className="border-t border-slate-200 pt-3 dark:border-slate-800">
                  {!isRevisiOpen ? (
                    <button
                      type="button"
                      onClick={handleOpenRevisiForm}
                      className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-800 transition-colors hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                      <span>Revisi stand meter / segel</span>
                    </button>
                  ) : (
                    <div className="space-y-3 rounded-lg border border-blue-200 bg-white p-3.5 dark:border-blue-900/70 dark:bg-slate-900">
                      <div className="flex items-center justify-between gap-2">
                        <h4 className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                          Revisi Stand Meter / Segel
                        </h4>
                        <button
                          type="button"
                          disabled={isRevisingSO}
                          onClick={() => {
                            setIsRevisiOpen(false);
                            setConfirmRevisi(false);
                            setRevError(null);
                          }}
                          className="text-xs font-medium text-slate-500 hover:text-slate-800 disabled:opacity-50 dark:text-slate-400 dark:hover:text-slate-200"
                        >
                          Tutup
                        </button>
                      </div>

                      <div>
                        <label
                          htmlFor="revisi-stand-meter"
                          className="mb-1 block text-xs font-semibold text-slate-800 dark:text-slate-200"
                        >
                          Stand Meter
                        </label>
                        <input
                          id="revisi-stand-meter"
                          type="text"
                          inputMode="numeric"
                          value={revStandMeter}
                          onChange={(e) => {
                            setRevStandMeter(e.target.value);
                            setRevError(null);
                            setConfirmRevisi(false);
                          }}
                          disabled={isRevisingSO}
                          placeholder="Angka stand meter"
                          className="min-h-[40px] w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 font-mono text-sm text-slate-900 focus:border-blue-600 focus:outline-none disabled:opacity-60 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                        />
                      </div>

                      {normalizedJenis !== 'PD' && (
                        <div>
                          <label
                            htmlFor="revisi-segel"
                            className="mb-1 block text-xs font-semibold text-slate-800 dark:text-slate-200"
                          >
                            {segelLabel}
                          </label>
                          <input
                            id="revisi-segel"
                            type="text"
                            value={revSegel}
                            onChange={(e) => {
                              setRevSegel(e.target.value.toUpperCase());
                              setRevError(null);
                              setConfirmRevisi(false);
                            }}
                            disabled={isRevisingSO}
                            placeholder={`Nomor ${segelLabel}`}
                            className="min-h-[40px] w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 font-mono text-sm uppercase text-slate-900 focus:border-blue-600 focus:outline-none disabled:opacity-60 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                          />
                        </div>
                      )}

                      <div>
                        <label
                          htmlFor="revisi-alasan"
                          className="mb-1 block text-xs font-semibold text-slate-800 dark:text-slate-200"
                        >
                          Alasan Revisi{' '}
                          <span className="font-normal text-slate-500 dark:text-slate-400">
                            (opsional)
                          </span>
                        </label>
                        <textarea
                          id="revisi-alasan"
                          rows={2}
                          value={revAlasan}
                          onChange={(e) => setRevAlasan(e.target.value)}
                          disabled={isRevisingSO}
                          placeholder="Contoh: salah ketik angka stand meter"
                          className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none disabled:opacity-60 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                        />
                      </div>

                      {revError && (
                        <div
                          role="alert"
                          className="flex items-start gap-2 rounded-lg border border-red-300 bg-red-50 px-3 py-2 text-xs font-medium text-red-800 dark:border-red-900 dark:bg-red-950/60 dark:text-red-200"
                        >
                          <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-red-600 dark:text-red-400" />
                          <span>{revError}</span>
                        </div>
                      )}

                      {confirmRevisi ? (
                        <div className="space-y-2.5 rounded-lg border border-amber-300 bg-amber-50 p-3 text-xs dark:border-amber-800 dark:bg-amber-950/60">
                          <p className="font-semibold text-amber-950 dark:text-amber-100">
                            Perubahan akan dicatat di riwayat dan dipakai di
                            laporan.
                          </p>
                          <div className="grid grid-cols-2 gap-2">
                            <button
                              type="button"
                              disabled={isRevisingSO}
                              onClick={() => setConfirmRevisi(false)}
                              className="min-h-[38px] rounded-lg border border-slate-300 bg-white px-3 py-1.5 font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                            >
                              Batal
                            </button>
                            <button
                              type="button"
                              disabled={isRevisingSO}
                              onClick={() => void handleConfirmedRevisiSubmit()}
                              className="inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-lg bg-blue-600 px-3 py-1.5 font-semibold text-white hover:bg-blue-700 disabled:opacity-60"
                            >
                              {isRevisingSO ? (
                                <>
                                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                  <span>Menyimpan...</span>
                                </>
                              ) : (
                                <span>Ya, Simpan revisi</span>
                              )}
                            </button>
                          </div>
                        </div>
                      ) : (
                        <div className="flex items-center justify-end gap-2 pt-0.5">
                          <button
                            type="button"
                            disabled={isRevisingSO}
                            onClick={() => {
                              setIsRevisiOpen(false);
                              setRevError(null);
                            }}
                            className="min-h-[38px] rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                          >
                            Batal
                          </button>
                          <button
                            type="button"
                            disabled={isRevisingSO || !hasRevisionChanges}
                            onClick={handleRequestRevisiConfirm}
                            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-blue-600 px-3.5 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-blue-700 disabled:cursor-not-allowed disabled:bg-slate-200 disabled:text-slate-500 dark:bg-blue-600 dark:hover:bg-blue-500 dark:disabled:bg-slate-800 dark:disabled:text-slate-500"
                          >
                            <Save className="h-3.5 w-3.5" />
                            <span>Simpan revisi</span>
                          </button>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}

              {so.Foto.length > 0 && (
                <div className="border-t border-slate-200 pt-3 dark:border-slate-800">
                  <SOPhotoGallery
                    accessCode={accessCode}
                    soId={so.ID_SO}
                    fileIds={so.Foto}
                  />
                </div>
              )}
            </section>
          )}

          {/* Kotak Info untuk Pelanggan (khusus CallCenter — tetap, tanpa foto) */}
          {userRole === 'CallCenter' && (
            <section
              aria-label="Info untuk pelanggan"
              className="space-y-2.5 rounded-lg border border-blue-200 bg-blue-50/70 p-4 dark:border-blue-900/70 dark:bg-blue-950/35"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-sm font-semibold text-blue-900 dark:text-blue-200">
                  <PhoneCall className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <h3>Info untuk pelanggan</h3>
                </div>
                <button
                  type="button"
                  onClick={() => void handleCopyScript()}
                  className="inline-flex min-h-[32px] items-center gap-1.5 rounded-md border border-blue-300 bg-white px-2.5 py-1 text-xs font-medium text-blue-800 transition-colors hover:bg-blue-50 dark:border-blue-800 dark:bg-slate-900 dark:text-blue-300 dark:hover:bg-slate-800"
                >
                  {copiedScript ? (
                    <>
                      <Check className="h-3.5 w-3.5" />
                      <span>Tersalin</span>
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" />
                      <span>Salin teks</span>
                    </>
                  )}
                </button>
              </div>
              <p className="text-sm leading-relaxed text-slate-800 dark:text-slate-200">
                {callCenterScript}
              </p>
            </section>
          )}

          {/* Penugasan / Alihkan Petugas (khusus Technical) */}
          {canAssign && (
            <section
              aria-label="Penugasan petugas"
              className="space-y-2.5 rounded-lg border border-slate-200 bg-slate-50 p-4 dark:border-slate-800 dark:bg-slate-950/60"
            >
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Tugaskan / Alihkan Petugas
              </h3>
              <div className="flex flex-col gap-2 sm:flex-row">
                <select
                  aria-label="Pilih petugas lapangan"
                  value={selectedPetugasId}
                  onChange={(e) => setSelectedPetugasId(e.target.value)}
                  disabled={isAssigning}
                  className="min-h-[44px] flex-1 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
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
                    !selectedPetugasId ||
                    selectedPetugasId === currentPetugasId
                  }
                  onClick={() => void onAssignPetugas(so.ID_SO, selectedPetugasId)}
                  className="inline-flex min-h-[44px] shrink-0 items-center justify-center gap-2 rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-blue-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 disabled:cursor-not-allowed disabled:bg-slate-200 disabled:text-slate-500 dark:bg-blue-600 dark:hover:bg-blue-500 dark:disabled:bg-slate-800 dark:disabled:text-slate-500"
                >
                  {isAssigning ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <UserCheck className="h-4 w-4" />
                  )}
                  <span className="whitespace-nowrap">
                    {currentPetugasId ? 'Alihkan Petugas' : 'Tugaskan'}
                  </span>
                </button>
              </div>
            </section>
          )}

          {/* Pintasan pencarian alamat (tanpa peta tertanam dan tanpa koordinat) */}
          <section aria-label="Cari alamat">
            <a
              href={googleSearchAddressUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-900 transition-colors hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:hover:bg-slate-700"
            >
              <Search className="h-4 w-4 shrink-0" />
              <span className="whitespace-nowrap">Cari alamat di Google Maps</span>
              <ExternalLink className="h-3.5 w-3.5 shrink-0 opacity-60" />
            </a>
          </section>

          {/* Detail Informasi SO (hanya tampilkan kolom yang terisi) */}
          <section aria-label="Informasi pelanggan dan pekerjaan">
            <h3 className="mb-3 text-sm font-semibold text-slate-900 dark:text-slate-100">
              Detail Pekerjaan
            </h3>
            <dl className="divide-y divide-slate-100 border-t border-b border-slate-200 text-sm dark:divide-slate-800/80 dark:border-slate-800">
              {detailRows.map((row) => (
                <div key={row.label} className="grid grid-cols-12 gap-2 py-2.5">
                  <dt className="col-span-5 text-slate-500 dark:text-slate-400">
                    {row.label}
                  </dt>
                  <dd
                    className={`col-span-7 whitespace-pre-wrap break-words ${
                      row.mono ? 'font-mono text-xs tabular-nums' : ''
                    } ${row.className ?? 'text-slate-900 dark:text-slate-100'}`}
                  >
                    {row.value}
                  </dd>
                </div>
              ))}
            </dl>
          </section>

          {/* Timeline Riwayat (action=log) */}
          <section aria-label="Riwayat perubahan status">
            <div className="mb-3 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Clock className="h-4 w-4 text-slate-500 dark:text-slate-400" />
                <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Riwayat Status
                </h3>
              </div>
              <button
                type="button"
                onClick={onRefreshLogs}
                disabled={isLoadingLogs}
                className="inline-flex min-h-[32px] items-center gap-1.5 rounded-md px-2 py-1 text-xs font-medium text-blue-700 transition-colors hover:bg-blue-50 disabled:opacity-50 dark:text-blue-400 dark:hover:bg-blue-950/60"
              >
                <RefreshCw
                  className={`h-3.5 w-3.5 ${isLoadingLogs ? 'animate-spin' : ''}`}
                />
                <span>Muat ulang</span>
              </button>
            </div>

            {isLoadingLogs && logs.length === 0 ? (
              <div className="space-y-3 py-2">
                {Array.from({ length: 3 }).map((_, idx) => (
                  <div key={idx} className="space-y-1.5 pl-5">
                    <div className="h-3.5 w-40 animate-pulse rounded bg-slate-200 dark:bg-slate-800" />
                    <div className="h-3 w-56 animate-pulse rounded bg-slate-100 dark:bg-slate-800/70" />
                  </div>
                ))}
              </div>
            ) : logError ? (
              <div className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-3 text-xs text-red-800 dark:border-red-900/70 dark:bg-red-950/50 dark:text-red-200">
                {logError}
              </div>
            ) : logs.length === 0 ? (
              <p className="rounded-lg border border-slate-200 bg-slate-50 px-4 py-4 text-center text-xs text-slate-500 dark:border-slate-800 dark:bg-slate-950/50 dark:text-slate-400">
                Belum ada riwayat perubahan status untuk SO ini.
              </p>
            ) : (
              <ol className="relative space-y-4 border-l border-slate-200 pl-5 dark:border-slate-800">
                {logs.map((entry, idx) => {
                  const oldLabel = entry.Status_Lama
                    ? normalizeStatus(entry.Status_Lama)
                    : '';
                  const newLabel = normalizeStatus(entry.Status_Baru);
                  const newMeta = getStatusMeta(newLabel);
                  const noteText = entry.Keterangan || entry.Catatan || '';
                  return (
                    <li key={`${entry.Waktu}-${idx}`} className="relative">
                      <span
                        className={`absolute top-1 -left-[25px] h-2.5 w-2.5 rounded-full ring-4 ring-white dark:ring-slate-900 ${newMeta.dotBgClass}`}
                        aria-hidden="true"
                      />
                      <div className="flex flex-wrap items-baseline justify-between gap-2">
                        <p className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                          {oldLabel ? (
                            <>
                              <span className="font-normal text-slate-500 dark:text-slate-400">
                                {oldLabel}
                              </span>
                              <span className="mx-1.5 text-slate-400">
                                &rarr;
                              </span>
                              <span className={newMeta.textClass}>
                                {newLabel}
                              </span>
                            </>
                          ) : (
                            <span className={newMeta.textClass}>
                              {newLabel}
                            </span>
                          )}
                        </p>
                        <time className="font-mono text-[11px] tabular-nums text-slate-500 dark:text-slate-400">
                          {formatDateTimeDisplay(entry.Waktu)}
                        </time>
                      </div>
                      {entry.Oleh && (
                        <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                          Oleh: {entry.Oleh}
                        </p>
                      )}
                      {noteText && (
                        <p className="mt-1 text-xs leading-relaxed text-slate-700 dark:text-slate-300">
                          {noteText}
                        </p>
                      )}
                    </li>
                  );
                })}
              </ol>
            )}
          </section>
        </div>
      </aside>
    </div>
  );
}
