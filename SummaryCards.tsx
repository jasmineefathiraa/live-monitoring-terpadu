import type { ServiceOrder } from '../types';
import { CANONICAL_STATUSES, getStatusMeta, normalizeStatus } from '../utils/format';

interface SummaryCardsProps {
  items: ServiceOrder[];
  activeStatusFilter: string;
  onSelectStatus: (status: string) => void;
  isLoading: boolean;
}

export function SummaryCards({
  items,
  activeStatusFilter,
  onSelectStatus,
  isLoading,
}: SummaryCardsProps) {
  const counts: Record<string, number> = {
    Menunggu: 0,
    Ditugaskan: 0,
    Selesai: 0,
    Gagal: 0,
  };

  for (const so of items) {
    const normalized = normalizeStatus(so.Status);
    if (normalized in counts) {
      counts[normalized] += 1;
    }
  }

  const total = items.length;
  const selesaiCount = counts.Selesai;
  const completionPct = total > 0 ? Math.round((selesaiCount / total) * 1000) / 10 : 0;

  return (
    <section aria-label="Ringkasan status pekerjaan" className="space-y-3">
      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-5">
        {CANONICAL_STATUSES.map((statusName) => {
          const meta = getStatusMeta(statusName);
          const count = counts[statusName] ?? 0;
          const isActive = activeStatusFilter === statusName;

          return (
            <button
              key={statusName}
              type="button"
              onClick={() => onSelectStatus(isActive ? '' : statusName)}
              aria-pressed={isActive}
              className={`group flex min-h-[76px] flex-col justify-between rounded-lg border px-3.5 py-3 text-left transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 ${
                isActive
                  ? 'border-blue-600 bg-blue-50/70 dark:border-blue-500 dark:bg-blue-950/40'
                  : 'border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50/70 dark:border-slate-800 dark:bg-slate-900 dark:hover:border-slate-700 dark:hover:bg-slate-800/60'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="truncate text-xs font-medium text-slate-600 dark:text-slate-400">
                  {meta.label}
                </span>
                <span
                  className={`h-2.5 w-2.5 shrink-0 rounded-full ${meta.dotBgClass}`}
                  aria-hidden="true"
                />
              </div>
              <div className="mt-2 flex items-baseline justify-between gap-2">
                {isLoading && total === 0 ? (
                  <span className="h-7 w-10 animate-pulse rounded bg-slate-200 dark:bg-slate-800" />
                ) : (
                  <span className={`font-mono text-2xl font-semibold tabular-nums ${meta.cardAccentClass}`}>
                    {count}
                  </span>
                )}
                <span className="font-mono text-xs tabular-nums text-slate-400 dark:text-slate-500">
                  {total > 0 ? `${Math.round((count / total) * 100)}%` : '0%'}
                </span>
              </div>
            </button>
          );
        })}

        {/* Kartu Persentase Selesai */}
        <button
          type="button"
          onClick={() => onSelectStatus('')}
          title="Tampilkan semua status"
          className={`flex min-h-[76px] flex-col justify-between rounded-lg border px-3.5 py-3 text-left transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 ${
            activeStatusFilter === ''
              ? 'border-slate-300 bg-white dark:border-slate-700 dark:bg-slate-900'
              : 'border-slate-200 bg-white hover:border-slate-300 dark:border-slate-800 dark:bg-slate-900 dark:hover:border-slate-700'
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="truncate text-xs font-medium text-slate-600 dark:text-slate-400">
              Progres Selesai
            </span>
            <span className="font-mono text-xs tabular-nums text-slate-500 dark:text-slate-400">
              {selesaiCount}/{total}
            </span>
          </div>
          <div className="mt-2 space-y-1.5">
            {isLoading && total === 0 ? (
              <span className="block h-7 w-16 animate-pulse rounded bg-slate-200 dark:bg-slate-800" />
            ) : (
              <div className="font-mono text-2xl font-semibold tabular-nums text-emerald-700 dark:text-emerald-400">
                {completionPct.toFixed(1)}%
              </div>
            )}
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
              <div
                className="h-full rounded-full bg-emerald-600 transition-all duration-300 dark:bg-emerald-500"
                style={{ width: `${Math.min(100, Math.max(0, completionPct))}%` }}
              />
            </div>
          </div>
        </button>
      </div>
    </section>
  );
}
