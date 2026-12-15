import { useState, type FormEvent } from 'react';
import { AlertCircle, ArrowRight, KeyRound, Loader2, Moon, Sun } from 'lucide-react';

interface LoginViewProps {
  onLogin: (kode: string) => Promise<void>;
  isLoading: boolean;
  errorMessage: string | null;
  darkMode: boolean;
  onToggleDarkMode: () => void;
}

export function LoginView({
  onLogin,
  isLoading,
  errorMessage,
  darkMode,
  onToggleDarkMode,
}: LoginViewProps) {
  const [kode, setKode] = useState('');

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const trimmed = kode.trim();
    if (!trimmed || isLoading) return;
    await onLogin(trimmed);
  };

  return (
    <div className="flex min-h-screen flex-col bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-slate-100">
     <header className="flex items-center justify-between border-b border-t-4 border-slate-200 border-t-orange-500 bg-white px-5 py-3.5 dark:border-slate-800 dark:border-t-orange-500 dark:bg-slate-900">
        <span className="text-base font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0 dark:text-slate-100">
          Live Monitoring TD / PD / KPKT
        </span>
        <button
          type="button"
          onClick={onToggleDarkMode}
          aria-label={darkMode ? 'Aktifkan mode terang' : 'Aktifkan mode gelap'}
          className="inline-flex min-h-[40px] items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
        >
          {darkMode ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
          <span className="whitespace-nowrap">{darkMode ? 'Mode Terang' : 'Mode Gelap'}</span>
        </button>
      </header>

      <main className="flex flex-1 items-center justify-center px-4 py-10 sm:px-6">
        <div className="grid w-full max-w-4xl items-stretch gap-8 lg:grid-cols-12">
          {/* Kolom informasi operasional */}
          <section className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-6 sm:p-8 lg:col-span-6 dark:border-slate-800 dark:bg-slate-900">
            <div className="space-y-4">
              <p className="text-xs font-semibold text-blue-700 dark:text-blue-400">
                Pemantauan Pekerjaan Lapangan
              </p>
              <h1 className="text-2xl font-bold tracking-tight text-slate-900 text-balance sm:text-3xl dark:text-slate-50">
                Live Monitoring TD / PD / KPKT
              </h1>
              <p className="text-sm leading-relaxed text-slate-600 dark:text-slate-300">
                Pantau progres pekerjaan Temporary Disconnection (TD), Permanent
                Disconnection (PD), dan Penyambungan Kembali (KPKT) secara langsung di
                wilayah operasional PT Aetra Air Tangerang.
              </p>
            </div>

            <div className="mt-8 border-t border-slate-200 pt-6 dark:border-slate-800">
              <p className="mb-3 text-xs font-semibold text-slate-500 dark:text-slate-400">
                Akses sesuai peran akun Anda
              </p>
              <dl className="space-y-2.5 text-sm">
                <div className="flex items-baseline justify-between gap-4">
                  <dt className="font-medium text-slate-900 dark:text-slate-100">Collection</dt>
                  <dd className="text-right text-xs text-slate-500 dark:text-slate-400">
                    Unggah SO harian, rekap, dan laporan Excel
                  </dd>
                </div>
                <div className="flex items-baseline justify-between gap-4">
                  <dt className="font-medium text-slate-900 dark:text-slate-100">Technical</dt>
                  <dd className="text-right text-xs text-slate-500 dark:text-slate-400">
                    Penugasan petugas, rekap, dan laporan Excel
                  </dd>
                </div>
                <div className="flex items-baseline justify-between gap-4">
                  <dt className="font-medium text-slate-900 dark:text-slate-100">Call Center</dt>
                  <dd className="text-right text-xs text-slate-500 dark:text-slate-400">
                    Pemantauan status dan panduan informasi pelanggan
                  </dd>
                </div>
                <div className="flex items-baseline justify-between gap-4">
                  <dt className="font-medium text-slate-900 dark:text-slate-100">Lapangan</dt>
                  <dd className="text-right text-xs text-slate-500 dark:text-slate-400">
                    Daftar tugas pribadi, hasil pekerjaan, dan foto lapangan
                  </dd>
                </div>
              </dl>
            </div>
          </section>

          {/* Kolom form login kode akses */}
          <section className="flex flex-col justify-center rounded-xl border border-slate-200 bg-white p-6 sm:p-8 lg:col-span-6 dark:border-slate-800 dark:bg-slate-900">
            <div className="mb-6">
              <h2 className="text-xl font-semibold text-slate-900 dark:text-slate-50">
                Masuk dengan Kode Akses
              </h2>
              <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-400">
                Masukkan kode akses Anda. Hak akses akan otomatis disesuaikan oleh server.
              </p>
            </div>

            <form onSubmit={handleSubmit} className="space-y-5" noValidate>
              <div>
                <label
                  htmlFor="access-code-input"
                  className="mb-2 block text-sm font-medium text-slate-800 dark:text-slate-200"
                >
                  Kode Akses
                </label>
                <div className="relative">
                  <KeyRound
                    className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400 dark:text-slate-500"
                    aria-hidden="true"
                  />
                  <input
                    id="access-code-input"
                    type="password"
                    inputMode="text"
                    autoComplete="current-password"
                    autoFocus
                    required
                    value={kode}
                    onChange={(e) => setKode(e.target.value)}
                    disabled={isLoading}
                    placeholder="Masukkan kode akses"
                    className="min-h-[48px] w-full rounded-lg border border-slate-300 bg-white py-3 pr-4 pl-10 font-mono text-sm text-slate-900 placeholder:font-sans placeholder:text-slate-400 focus:border-blue-600 focus:ring-2 focus:ring-blue-600/20 focus:outline-none disabled:cursor-not-allowed disabled:opacity-60 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:border-blue-500"
                  />
                </div>
              </div>

              {errorMessage && (
                <div
                  role="alert"
                  className="flex items-start gap-2.5 rounded-lg border border-red-200 bg-red-50 px-3.5 py-3 text-sm text-red-800 dark:border-red-900/70 dark:bg-red-950/60 dark:text-red-200"
                >
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600 dark:text-red-400" />
                  <span>{errorMessage}</span>
                </div>
              )}

              <button
                type="submit"
                disabled={isLoading || kode.trim().length === 0}
                className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-lg bg-blue-600 px-5 py-3 text-sm font-semibold text-white transition-colors hover:bg-blue-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 disabled:cursor-not-allowed disabled:bg-slate-300 disabled:text-slate-500 dark:bg-blue-600 dark:hover:bg-blue-500 dark:disabled:bg-slate-800 dark:disabled:text-slate-500"
              >
                {isLoading ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    <span>Memverifikasi kode...</span>
                  </>
                ) : (
                  <>
                    <span>Masuk ke Dashboard</span>
                    <ArrowRight className="h-4 w-4" />
                  </>
                )}
              </button>
            </form>
          </section>
        </div>
      </main>
    </div>
  );
}
