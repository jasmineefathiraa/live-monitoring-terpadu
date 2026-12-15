import { useEffect, useState } from 'react';
import { Camera, Loader2, RefreshCw, X, ZoomIn } from 'lucide-react';
import { ApiError, fetchSOFoto } from '../api';

interface SOPhotoGalleryProps {
  accessCode: string;
  soId: string;
  fileIds: string[];
  title?: string;
}

interface PhotoCacheEntry {
  status: 'loading' | 'loaded' | 'error';
  dataUrl?: string;
  error?: string;
}

// Cache ringan di memori halaman agar foto tidak dimuat ulang saat polling 15 detik
const photoMemoryCache = new Map<string, string>();

export function SOPhotoGallery({
  accessCode,
  soId,
  fileIds,
  title = 'Foto Kegiatan',
}: SOPhotoGalleryProps) {
  const [entries, setEntries] = useState<Record<string, PhotoCacheEntry>>({});
  const [zoomedUrl, setZoomedUrl] = useState<string | null>(null);
  const [retryCounter, setRetryCounter] = useState(0);

  const fileIdsKey = fileIds.join(',');

  useEffect(() => {
    if (!accessCode || !soId || fileIds.length === 0) {
      setEntries({});
      return;
    }

    const controller = new AbortController();
    let active = true;

    const loadAll = async () => {
      const initial: Record<string, PhotoCacheEntry> = {};
      const toFetch: string[] = [];

      for (const fileId of fileIds) {
        const cacheKey = `${soId}::${fileId}`;
        const cached = photoMemoryCache.get(cacheKey);
        if (cached) {
          initial[fileId] = { status: 'loaded', dataUrl: cached };
        } else {
          initial[fileId] = { status: 'loading' };
          toFetch.push(fileId);
        }
      }

      if (active) setEntries(initial);

      await Promise.all(
        toFetch.map(async (fileId) => {
          try {
            const res = await fetchSOFoto(
              accessCode,
              soId,
              fileId,
              controller.signal
            );
            if (!active) return;
            const dataUrl = res.data.startsWith('data:')
              ? res.data
              : `data:${res.mime || 'image/jpeg'};base64,${res.data}`;
            photoMemoryCache.set(`${soId}::${fileId}`, dataUrl);
            setEntries((prev) => ({
              ...prev,
              [fileId]: { status: 'loaded', dataUrl },
            }));
          } catch (err) {
            if (!active || (err as Error)?.name === 'AbortError') return;
            const message =
              err instanceof ApiError ? err.message : 'Gagal memuat foto.';
            setEntries((prev) => ({
              ...prev,
              [fileId]: { status: 'error', error: message },
            }));
          }
        })
      );
    };

    void loadAll();
    return () => {
      active = false;
      controller.abort();
    };
  }, [accessCode, soId, fileIdsKey, retryCounter]);

  if (fileIds.length === 0) {
    return null;
  }

  return (
    <section aria-label={title} className="space-y-2.5">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <Camera className="h-4 w-4 text-slate-500 dark:text-slate-400" />
          <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            {title} ({fileIds.length})
          </h3>
        </div>
      </div>

      <div className="grid grid-cols-3 gap-2">
        {fileIds.map((fileId, idx) => {
          const item = entries[fileId] ?? { status: 'loading' };

          if (item.status === 'loading') {
            return (
              <div
                key={fileId}
                className="flex aspect-square flex-col items-center justify-center rounded-lg border border-slate-200 bg-slate-100 text-slate-400 dark:border-slate-800 dark:bg-slate-950"
              >
                <Loader2 className="h-5 w-5 animate-spin" />
                <span className="mt-1 text-[10px]">Memuat...</span>
              </div>
            );
          }

          if (item.status === 'error' || !item.dataUrl) {
            return (
              <button
                key={fileId}
                type="button"
                onClick={() => setRetryCounter((n) => n + 1)}
                className="flex aspect-square flex-col items-center justify-center rounded-lg border border-red-200 bg-red-50 px-2 text-center text-[11px] font-medium text-red-700 hover:bg-red-100 dark:border-red-900/70 dark:bg-red-950/50 dark:text-red-300"
              >
                <RefreshCw className="h-4 w-4" />
                <span className="mt-1">Muat ulang</span>
              </button>
            );
          }

          return (
            <button
              key={fileId}
              type="button"
              onClick={() => setZoomedUrl(item.dataUrl ?? null)}
              className="group relative aspect-square overflow-hidden rounded-lg border border-slate-200 bg-slate-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 dark:border-slate-800 dark:bg-slate-950"
            >
              <img
                src={item.dataUrl}
                alt={`${title} ${idx + 1}`}
                referrerPolicy="no-referrer"
                className="h-full w-full object-cover transition-transform duration-200 group-hover:scale-105"
              />
              <span className="absolute right-1.5 bottom-1.5 flex h-6 w-6 items-center justify-center rounded-full bg-slate-950/70 text-white opacity-85">
                <ZoomIn className="h-3.5 w-3.5" />
              </span>
            </button>
          );
        })}
      </div>

      {/* Lightbox perbesar foto */}
      {zoomedUrl && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Pratinjau foto ukuran penuh"
          onClick={() => setZoomedUrl(null)}
          className="fixed inset-0 z-[1300] flex items-center justify-center bg-slate-950/90 p-4"
        >
          <button
            type="button"
            onClick={() => setZoomedUrl(null)}
            aria-label="Tutup pratinjau foto"
            className="fixed top-4 right-4 flex h-11 w-11 items-center justify-center rounded-full bg-white/15 text-white hover:bg-white/25"
          >
            <X className="h-6 w-6" />
          </button>
          <img
            src={zoomedUrl}
            alt="Foto kegiatan ukuran penuh"
            referrerPolicy="no-referrer"
            onClick={(e) => e.stopPropagation()}
            className="max-h-[88vh] max-w-full rounded-lg object-contain shadow-2xl"
          />
        </div>
      )}
    </section>
  );
}
