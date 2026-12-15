import { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ExternalLink,
  Loader2,
  RefreshCw,
} from 'lucide-react';
import { ApiError, fetchProfilingToken } from '../api';
import { APP_CONFIG } from '../config';

interface ProfilingViewProps {
  accessCode: string;
  onBack: () => void;
  onToast: (type: 'error' | 'success' | 'info', message: string) => void;
}

function isConfigured(url: string): boolean {
  return /^https:\/\//i.test(url) && !url.toUpperCase().includes('GANTI');
}

function buildProfilingUrl(base: string, token: string, embed: boolean): string {
  const url = new URL(base);
  if (embed) url.searchParams.set('embed', 'true');
  url.searchParams.set('t', token);
  return url.toString();
}

/**
 * Menampilkan aplikasi Profiling Pelanggan (app.py) di dalam website ini.
 * Hanya akun Collection: token sesi diterbitkan server hanya untuk Collection
 * dan diverifikasi ulang oleh aplikasi Profiling.
 */
export function ProfilingView({ accessCode, onBack, onToast }: ProfilingViewProps) {
  const [token, setToken] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [frameKey, setFrameKey] = useState(0);
  const base = APP_CONFIG.PROFILING_APP_URL;
  const configured = isConfigured(base);

  const loadToken = useCallback(
    async (signal?: AbortSignal) => {
      setLoading(true);
      setError('');
      try {
        const res = await fetchProfilingToken(accessCode, signal);
        setToken(res.token);
        setFrameKey((k) => k + 1);
      } catch (err) {
        if ((err as Error)?.name === 'AbortError') return;
        setToken('');
        setError(
          err instanceof ApiError
            ? err.message
            : 'Gagal menyiapkan sesi Profiling.'
        );
      } finally {
        setLoading(false);
      }
    },
    [accessCode]
  );

  useEffect(() => {
    if (!configured) {
      setLoading(false);
      return undefined;
    }
    const controller = new AbortController();
    void loadToken(controller.signal);
    return () => controller.abort();
  }, [configured, loadToken]);

  const openInNewTab = () => {
    if (!token) return;
    window.open(buildProfilingUrl(base, token, false), '_blank', 'noopener,noreferrer');
    onToast('info', 'Profiling dibuka di tab baru.');
  };

  return (
    <section className="flex flex-1 flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Kembali
          </button>
          <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100">
            Profiling Pelanggan
          </h2>
        </div>
        {configured && (
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => void loadToken()}
              disabled={loading}
              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
              Muat ulang sesi
            </button>
            <button
              type="button"
              onClick={openInNewTab}
              disabled={!token}
              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
            >
              <ExternalLink className="h-3.5 w-3.5" />
              Buka di tab baru
            </button>
          </div>
        )}
      </div>

      {!configured ? (
        <div className="flex items-start gap-2 rounded-lg border border-amber-300 bg-amber-50 p-4 text-xs text-amber-900 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          <p>
            Alamat aplikasi Profiling belum diisi. Ubah{' '}
            <code className="font-mono">PROFILING_APP_URL</code> di{' '}
            <code className="font-mono">src/config.ts</code> dengan alamat
            deployment aplikasi Profiling, lalu deploy ulang.
          </p>
        </div>
      ) : error ? (
        <div className="flex items-start gap-2 rounded-lg border border-red-300 bg-red-50 p-4 text-xs text-red-800 dark:border-red-900 dark:bg-red-950/40 dark:text-red-200">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          <p>{error}</p>
        </div>
      ) : loading && !token ? (
        <div className="flex flex-1 items-center justify-center py-16 text-xs text-slate-500 dark:text-slate-400">
          <Loader2 className="mr-2 h-4 w-4 animate-spin" />
          Menyiapkan sesi Profiling...
        </div>
      ) : (
        <>
          <iframe
            key={frameKey}
            title="Profiling Pelanggan"
            src={buildProfilingUrl(base, token, true)}
            className="h-[calc(100vh-190px)] min-h-[620px] w-full rounded-xl border border-slate-200 bg-white dark:border-slate-700"
            sandbox="allow-scripts allow-same-origin allow-forms allow-downloads allow-popups allow-modals"
            allow="clipboard-write"
          />
          <p className="text-[11px] text-slate-500 dark:text-slate-400">
            Sesi berlaku sekitar 2 jam. Jika unggah file gagal atau layar kosong di
            dalam bingkai ini, gunakan <strong>Buka di tab baru</strong> atau{' '}
            <strong>Muat ulang sesi</strong>.
          </p>
        </>
      )}
    </section>
  );
}
