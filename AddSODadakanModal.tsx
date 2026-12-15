import { useEffect, useState, type FormEvent } from 'react';
import { AlertTriangle, Loader2, Plus, X } from 'lucide-react';
import { addSO, ApiError } from '../api';
import type { Petugas, ServiceOrder } from '../types';
import { formatIsoToDmy } from '../utils/format';

interface AddSODadakanModalProps {
  isOpen: boolean;
  accessCode: string;
  tanggal: string;
  petugasList: Petugas[];
  existingOrdersOnDate: ServiceOrder[];
  onClose: () => void;
  onSuccess: (createdId: string, tanggal: string) => Promise<void>;
  onToast: (type: 'error' | 'success' | 'info', message: string) => void;
}

export function AddSODadakanModal({
  isOpen,
  accessCode,
  tanggal,
  petugasList,
  existingOrdersOnDate,
  onClose,
  onSuccess,
  onToast,
}: AddSODadakanModalProps) {
  const [idPlg, setIdPlg] = useState('');
  const [nama, setNama] = useState('');
  const [alamat, setAlamat] = useState('');
  const [cycle, setCycle] = useState('');
  const [pic, setPic] = useState('');
  const [seriMeter, setSeriMeter] = useState('');
  const [tanggalPayment, setTanggalPayment] = useState('');
  const [petugasId, setPetugasId] = useState('');
  const [alasan, setAlasan] = useState('');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Reset form saat modal dibuka
  useEffect(() => {
    if (!isOpen) return;
    setIdPlg('');
    setNama('');
    setAlamat('');
    setCycle('');
    setPic('');
    setSeriMeter('');
    setTanggalPayment('');
    setPetugasId('');
    setAlasan('');
    setErrorMessage(null);
    setIsSubmitting(false);
  }, [isOpen]);

  // Tutup dengan tombol Escape
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isSubmitting) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, isSubmitting, onClose]);

  if (!isOpen) return null;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);

    const trimmedIdPlg = idPlg.trim();
    const trimmedNama = nama.trim();
    const trimmedAlamat = alamat.trim();

    if (!tanggal) {
      setErrorMessage('Tanggal SO belum tersedia.');
      return;
    }

    if (!/^\d{6,15}$/.test(trimmedIdPlg)) {
      setErrorMessage(
        'ID PLG wajib diisi berupa 6 sampai 15 digit angka (angka nol di depan tetap dipertahankan).'
      );
      return;
    }

    const duplicateOnSameDate = existingOrdersOnDate.some(
      (so) =>
        String(so.ID_PLG ?? '').trim() === trimmedIdPlg &&
        (!so.Tanggal || so.Tanggal === tanggal)
    );
    if (duplicateOnSameDate) {
      setErrorMessage(
        `ID PLG ${trimmedIdPlg} sudah memiliki SO pada tanggal ${formatIsoToDmy(tanggal)}.`
      );
      return;
    }

    if (!trimmedNama) {
      setErrorMessage('Nama pelanggan wajib diisi.');
      return;
    }

    if (!trimmedAlamat) {
      setErrorMessage('Alamat pelanggan wajib diisi.');
      return;
    }

    setIsSubmitting(true);
    try {
      const res = await addSO({
        kode: accessCode,
        tanggal,
        id_plg: trimmedIdPlg,
        nama: trimmedNama,
        alamat: trimmedAlamat,
        cycle: cycle.trim(),
        pic: pic.trim(),
        seri_meter: seriMeter.trim(),
        tanggal_payment: tanggalPayment.trim(),
        petugas: petugasId,
        alasan: alasan.trim(),
      });

      await onSuccess(res.id ? String(res.id) : '', tanggal);
    } catch (err) {
      const msg =
        err instanceof ApiError
          ? err.message
          : 'Gagal menambahkan SO dadakan. Silakan coba lagi.';
      setErrorMessage(msg);
      onToast('error', msg);
    } finally {
      setIsSubmitting(false);
    }
  };

  const inputBaseClass =
    'min-h-[42px] w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:ring-2 focus:ring-blue-600/20 focus:outline-none disabled:opacity-60 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:border-blue-500';

  return (
    <div
      className="fixed inset-0 z-[1100] flex items-center justify-center bg-slate-950/55 p-4"
      onClick={() => {
        if (!isSubmitting) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="add-so-dadakan-title"
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[90vh] w-full max-w-xl flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-2xl dark:border-slate-800 dark:bg-slate-900"
      >
        {/* Header Modal */}
        <div className="flex items-start justify-between gap-4 border-b border-slate-200 px-5 py-4 dark:border-slate-800">
          <div>
            <div className="flex items-center gap-2">
              <h2
                id="add-so-dadakan-title"
                className="text-base font-bold text-slate-900 dark:text-slate-50"
              >
                Tambah SO Dadakan
              </h2>
              <span className="inline-block rounded border border-orange-300 bg-orange-100 px-2 py-0.5 text-[11px] font-semibold text-orange-800 dark:border-orange-800 dark:bg-orange-950/70 dark:text-orange-300">
                Dadakan
              </span>
            </div>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              SO dadakan dicatat sebagai KPKT (Pembukaan Segel) untuk tanggal
              dashboard aktif.
            </p>
          </div>
          <button
            type="button"
            disabled={isSubmitting}
            onClick={onClose}
            aria-label="Tutup form SO dadakan"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-slate-200 text-slate-600 transition-colors hover:bg-slate-100 disabled:opacity-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Form Body */}
        <form
          onSubmit={(e) => void handleSubmit(e)}
          className="flex flex-1 flex-col overflow-hidden"
        >
          <div className="flex-1 space-y-4 overflow-y-auto px-5 py-4">
            {/* Informasi Read-Only: Jenis & Tanggal */}
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2.5 dark:border-slate-800 dark:bg-slate-950/60">
                <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                  Jenis Pekerjaan
                </p>
                <p className="mt-0.5 text-sm font-semibold text-slate-900 dark:text-slate-100">
                  KPKT (Pembukaan Segel)
                </p>
              </div>
              <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2.5 dark:border-slate-800 dark:bg-slate-950/60">
                <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                  Tanggal SO
                </p>
                <p className="mt-0.5 font-mono text-sm font-semibold tabular-nums text-slate-900 dark:text-slate-100">
                  {formatIsoToDmy(tanggal)}
                </p>
                <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                  Untuk tanggal lain, ganti dulu tanggal di dashboard.
                </p>
              </div>
            </div>

            {/* ID PLG & Nama */}
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="dadakan-id-plg"
                  className="mb-1 block text-xs font-semibold text-slate-800 dark:text-slate-200"
                >
                  ID PLG <span className="text-red-600">*</span>
                </label>
                <input
                  id="dadakan-id-plg"
                  type="text"
                  inputMode="numeric"
                  autoComplete="off"
                  value={idPlg}
                  onChange={(e) => {
                    setIdPlg(e.target.value);
                    setErrorMessage(null);
                  }}
                  disabled={isSubmitting}
                  placeholder="6–15 digit angka"
                  className={`${inputBaseClass} font-mono`}
                />
              </div>

              <div>
                <label
                  htmlFor="dadakan-nama"
                  className="mb-1 block text-xs font-semibold text-slate-800 dark:text-slate-200"
                >
                  Nama Pelanggan <span className="text-red-600">*</span>
                </label>
                <input
                  id="dadakan-nama"
                  type="text"
                  value={nama}
                  onChange={(e) => {
                    setNama(e.target.value);
                    setErrorMessage(null);
                  }}
                  disabled={isSubmitting}
                  placeholder="Nama lengkap pelanggan"
                  className={inputBaseClass}
                />
              </div>
            </div>

            {/* Alamat */}
            <div>
              <label
                htmlFor="dadakan-alamat"
                className="mb-1 block text-xs font-semibold text-slate-800 dark:text-slate-200"
              >
                Alamat <span className="text-red-600">*</span>
              </label>
              <textarea
                id="dadakan-alamat"
                rows={2}
                value={alamat}
                onChange={(e) => {
                  setAlamat(e.target.value);
                  setErrorMessage(null);
                }}
                disabled={isSubmitting}
                placeholder="Jl. ... BUNDER CIKUPA"
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:ring-2 focus:ring-blue-600/20 focus:outline-none disabled:opacity-60 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:placeholder:text-slate-500"
              />
              <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                Akhiri dengan kelurahan dan kecamatan, contoh: ... BUNDER CIKUPA
              </p>
            </div>

            {/* Cycle, PIC, Seri Meter, Tanggal Payment */}
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="dadakan-cycle"
                  className="mb-1 block text-xs font-semibold text-slate-800 dark:text-slate-200"
                >
                  Cycle
                </label>
                <input
                  id="dadakan-cycle"
                  type="text"
                  value={cycle}
                  onChange={(e) => setCycle(e.target.value)}
                  disabled={isSubmitting}
                  placeholder="Opsional"
                  className={`${inputBaseClass} font-mono`}
                />
              </div>

              <div>
                <label
                  htmlFor="dadakan-pic"
                  className="mb-1 block text-xs font-semibold text-slate-800 dark:text-slate-200"
                >
                  PIC
                </label>
                <input
                  id="dadakan-pic"
                  type="text"
                  value={pic}
                  onChange={(e) => setPic(e.target.value)}
                  disabled={isSubmitting}
                  placeholder="Opsional"
                  className={inputBaseClass}
                />
              </div>

              <div>
                <label
                  htmlFor="dadakan-seri-meter"
                  className="mb-1 block text-xs font-semibold text-slate-800 dark:text-slate-200"
                >
                  Seri Meter
                </label>
                <input
                  id="dadakan-seri-meter"
                  type="text"
                  value={seriMeter}
                  onChange={(e) => setSeriMeter(e.target.value)}
                  disabled={isSubmitting}
                  placeholder="Opsional"
                  className={`${inputBaseClass} font-mono`}
                />
              </div>

              <div>
                <label
                  htmlFor="dadakan-tanggal-payment"
                  className="mb-1 block text-xs font-semibold text-slate-800 dark:text-slate-200"
                >
                  Tanggal Payment
                </label>
                <input
                  id="dadakan-tanggal-payment"
                  type="date"
                  value={tanggalPayment}
                  onChange={(e) => setTanggalPayment(e.target.value)}
                  disabled={isSubmitting}
                  className={`${inputBaseClass} font-mono`}
                />
              </div>
            </div>

            {/* Tugaskan Sekarang */}
            <div>
              <label
                htmlFor="dadakan-petugas"
                className="mb-1 block text-xs font-semibold text-slate-800 dark:text-slate-200"
              >
                Tugaskan sekarang
              </label>
              <select
                id="dadakan-petugas"
                value={petugasId}
                onChange={(e) => setPetugasId(e.target.value)}
                disabled={isSubmitting}
                className={inputBaseClass}
              >
                <option value="">-- Belum ditugaskan (Menunggu) --</option>
                {petugasList.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.nama}
                  </option>
                ))}
              </select>
            </div>

            {/* Alasan / Catatan */}
            <div>
              <label
                htmlFor="dadakan-alasan"
                className="mb-1 block text-xs font-semibold text-slate-800 dark:text-slate-200"
              >
                Alasan / Catatan SO Dadakan
              </label>
              <textarea
                id="dadakan-alasan"
                rows={2}
                value={alasan}
                onChange={(e) => setAlasan(e.target.value)}
                disabled={isSubmitting}
                placeholder="Opsional, mis. pelanggan baru bayar siang hari"
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:ring-2 focus:ring-blue-600/20 focus:outline-none disabled:opacity-60 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:placeholder:text-slate-500"
              />
            </div>

            {/* Error Validasi / Server */}
            {errorMessage && (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-lg border border-red-300 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-900 dark:border-red-900 dark:bg-red-950/60 dark:text-red-200"
              >
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-red-600 dark:text-red-400" />
                <span>{errorMessage}</span>
              </div>
            )}
          </div>

          {/* Footer Modal */}
          <div className="flex items-center justify-end gap-2.5 border-t border-slate-200 bg-slate-50 px-5 py-3.5 dark:border-slate-800 dark:bg-slate-950/60">
            <button
              type="button"
              disabled={isSubmitting}
              onClick={onClose}
              className="min-h-[42px] rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-100 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="inline-flex min-h-[42px] items-center gap-1.5 rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-blue-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 disabled:opacity-60 dark:bg-blue-600 dark:hover:bg-blue-500"
            >
              {isSubmitting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>Menyimpan...</span>
                </>
              ) : (
                <>
                  <Plus className="h-4 w-4" />
                  <span>Simpan SO Dadakan</span>
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
