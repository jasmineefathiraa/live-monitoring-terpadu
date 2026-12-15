import {
  lazy,
  Suspense,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  AlertTriangle,
  BarChart3,
  FileSpreadsheet,
  List,
  Loader2,
  LogOut,
  Droplets,
  Moon,
  Pause,
  Play,
  Plus,
  RefreshCw,
  Sun,
  Upload,
  WifiOff,
} from 'lucide-react';
import {
  ApiError,
  assignBulkSOPetugas,
  assignSOPetugas,
  fetchServiceOrders,
  fetchSOLog,
  loginWithCode,
  revisiSO,
  updateSOStatus,
} from './api';
import { AddSODadakanModal } from './components/AddSODadakanModal';
import { CollectionRecap } from './components/CollectionRecap';
import { FilterBar } from './components/FilterBar';
import { LoginView } from './components/LoginView';
import { SODetailPanel } from './components/SODetailPanel';
import { SOList } from './components/SOList';
import { SummaryCards } from './components/SummaryCards';
import { ToastContainer } from './components/ToastContainer';
import { APP_CONFIG } from './config';
import type {
  FilterState,
  Petugas,
  ServiceOrder,
  SOLogEntry,
  ToastItem,
  User,
} from './types';
import {
  formatClockTime,
  formatIsoToDmy,
  getLapanganSortPriority,
  getRoleLabel,
  getTodayWibIso,
  normalizeJenis,
  normalizeStatus,
  normalizeSumber,
  resolvePetugasId,
  resolvePetugasName,
} from './utils/format';

type MobileTab = 'list' | 'recap';
type DesktopView = 'monitor' | 'recap';
type ActivePage = 'dashboard' | 'import' | 'profiling' | 'report';

// Halaman berat (library Excel dan Profiling) dimuat hanya saat dibuka,
// sehingga halaman awal, terutama di HP petugas lapangan, jauh lebih ringan.
const ImportSOView = lazy(() =>
  import('./components/ImportSOView').then((m) => ({ default: m.ImportSOView }))
);
const ProfilingView = lazy(() =>
  import('./components/ProfilingView').then((m) => ({
    default: m.ProfilingView,
  }))
);
const ReportExcelView = lazy(() =>
  import('./components/ReportExcelView').then((m) => ({
    default: m.ReportExcelView,
  }))
);

const pageFallback = (
  <div className="flex flex-1 items-center justify-center py-16 text-xs text-slate-500 dark:text-slate-400">
    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
    Memuat halaman...
  </div>
);

function getInitialDarkMode(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    const saved = window.localStorage.getItem(APP_CONFIG.THEME_STORAGE_KEY);
    if (saved === 'dark') return true;
    if (saved === 'light') return false;
  } catch {
    // Abaikan jika localStorage tidak tersedia
  }
  return window.matchMedia?.('(prefers-color-scheme: dark)').matches ?? false;
}

const EMPTY_FILTERS: FilterState = {
  search: '',
  jenis: '',
  status: '',
  sumber: '',
  kecamatan: '',
  pic: '',
  petugas: '',
};

export default function App() {
  // Tema terang / gelap
  const [darkMode, setDarkMode] = useState<boolean>(getInitialDarkMode);

  // Autentikasi & sesi
  const [accessCode, setAccessCode] = useState<string>('');
  const [user, setUser] = useState<User | null>(null);
  const [isRestoringSession, setIsRestoringSession] = useState<boolean>(true);
  const [isLoggingIn, setIsLoggingIn] = useState<boolean>(false);
  const [loginError, setLoginError] = useState<string | null>(null);

  // Halaman aktif (Collection punya Unggah SO & Laporan)
  const [activePage, setActivePage] = useState<ActivePage>('dashboard');

  // Data utama dari API Apps Script
  const [tanggalList, setTanggalList] = useState<string[]>([]);
  const [selectedTanggal, setSelectedTanggal] = useState<string>('');
  const [hasLoadedListOnce, setHasLoadedListOnce] = useState<boolean>(false);
  const [serviceOrders, setServiceOrders] = useState<ServiceOrder[]>([]);
  const [petugasList, setPetugasList] = useState<Petugas[]>([]);
  const [isInitialDataLoading, setIsInitialDataLoading] =
    useState<boolean>(false);
  const [isRefreshing, setIsRefreshing] = useState<boolean>(false);
  const [lastUpdatedText, setLastUpdatedText] = useState<string>('--:--:--');
  const [isPollingPaused, setIsPollingPaused] = useState<boolean>(false);
  const [connectionLost, setConnectionLost] = useState<boolean>(false);
  const [isTabVisible, setIsTabVisible] = useState<boolean>(
    typeof document !== 'undefined'
      ? document.visibilityState === 'visible'
      : true
  );

  // Filter & pencarian (dipertahankan saat polling)
  const [filters, setFilters] = useState<FilterState>(EMPTY_FILTERS);

  // Pilihan SO & detail log
  const [selectedSOId, setSelectedSOId] = useState<string | null>(null);
  const [soLogs, setSOLogs] = useState<SOLogEntry[]>([]);
  const [isLoadingLogs, setIsLoadingLogs] = useState<boolean>(false);
  const [logError, setLogError] = useState<string | null>(null);

  // Sorotan SO yang statusnya baru berubah
  const [changedIds, setChangedIds] = useState<Set<string>>(new Set());
  const prevStatusMapRef = useRef<Map<string, string>>(new Map());
  // Tanda tangan data terakhir dari server: pembaruan otomatis dilewati jika tidak ada yang berubah
  const lastListSignatureRef = useRef<string>('');
  const highlightTimersRef = useRef<Map<string, number>>(new Map());

  // Navigasi responsif (HP & Desktop Collection)
  const [mobileTab, setMobileTab] = useState<MobileTab>('list');
  const [desktopView, setDesktopView] = useState<DesktopView>('monitor');

  // State aksi Collection & Lapangan
  const [assigningSOId, setAssigningSOId] = useState<string | null>(null);
  const [selectedBulkIds, setSelectedBulkIds] = useState<Set<string>>(
    new Set()
  );
  const [isBulkAssigning, setIsBulkAssigning] = useState<boolean>(false);
  const [isUpdatingFieldStatus, setIsUpdatingFieldStatus] =
    useState<boolean>(false);
  const [isAddDadakanOpen, setIsAddDadakanOpen] = useState<boolean>(false);
  const [isRevisingSO, setIsRevisingSO] = useState<boolean>(false);

  // Notifikasi toast
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  // Ref kontrol request aktif agar tidak tumpang tindih
  const listFetchInFlightRef = useRef<boolean>(false);
  const listAbortRef = useRef<AbortController | null>(null);
  const logAbortRef = useRef<AbortController | null>(null);

  // Sinkronkan kelas `.dark` pada <html>
  useEffect(() => {
    const root = document.documentElement;
    if (darkMode) {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    try {
      window.localStorage.setItem(
        APP_CONFIG.THEME_STORAGE_KEY,
        darkMode ? 'dark' : 'light'
      );
    } catch {
      // Abaikan
    }
  }, [darkMode]);

  const pushToast = useCallback(
    (type: ToastItem['type'], message: string) => {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
      setToasts((prev) => [...prev.slice(-3), { id, type, message }]);
      window.setTimeout(() => {
        setToasts((prev) => prev.filter((item) => item.id !== id));
      }, 5_500);
    },
    []
  );

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((item) => item.id !== id));
  }, []);

  // Hentikan polling saat tab browser tidak terlihat
  useEffect(() => {
    const handleVisibilityChange = () => {
      setIsTabVisible(document.visibilityState === 'visible');
    };
    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, []);

  // Bersihkan timer sorotan saat unmount
  useEffect(() => {
    const timersMap = highlightTimersRef.current;
    return () => {
      timersMap.forEach((timerId) => window.clearTimeout(timerId));
      timersMap.clear();
      listAbortRef.current?.abort();
      logAbortRef.current?.abort();
    };
  }, []);

  const markChangedSOs = useCallback((ids: string[]) => {
    if (ids.length === 0) return;

    setChangedIds((prev) => {
      const next = new Set(prev);
      for (const id of ids) next.add(id);
      return next;
    });

    for (const id of ids) {
      const existingTimer = highlightTimersRef.current.get(id);
      if (existingTimer) window.clearTimeout(existingTimer);

      const timerId = window.setTimeout(() => {
        setChangedIds((prev) => {
          if (!prev.has(id)) return prev;
          const next = new Set(prev);
          next.delete(id);
          return next;
        });
        highlightTimersRef.current.delete(id);
      }, APP_CONFIG.HIGHLIGHT_DURATION_MS);

      highlightTimersRef.current.set(id, timerId);
    }
  }, []);

  const loadServiceOrders = useCallback(
    async (
      kode: string,
      options: {
        tanggal?: string;
        isBackgroundPoll?: boolean;
        showInitialLoader?: boolean;
        preferTodayWibOnInit?: boolean;
      } = {}
    ) => {
      if (!kode) return;
      if (options.isBackgroundPoll && listFetchInFlightRef.current) return;

      listAbortRef.current?.abort();
      const controller = new AbortController();
      listAbortRef.current = controller;
      listFetchInFlightRef.current = true;

      if (options.showInitialLoader) {
        setIsInitialDataLoading(true);
      } else {
        setIsRefreshing(true);
      }

      try {
        let result = await fetchServiceOrders(
          kode,
          options.tanggal,
          controller.signal
        );

        // Pada muatan awal: jika hari ini (WIB) ada di tanggalList tetapi server mengirim tanggal lain, ambil hari ini
        if (options.preferTodayWibOnInit && result.tanggalList.length > 0) {
          const todayWib = getTodayWibIso();
          if (
            result.tanggalList.includes(todayWib) &&
            result.tanggal !== todayWib
          ) {
            result = await fetchServiceOrders(
              kode,
              todayWib,
              controller.signal
            );
          }
        }

        // Deteksi SO yang statusnya berubah dibanding fetch sebelumnya
        const prevMap = prevStatusMapRef.current;
        if (prevMap.size > 0) {
          const newlyChanged: string[] = [];
          for (const so of result.data) {
            const oldStatus = prevMap.get(so.ID_SO);
            const currentStatus = normalizeStatus(so.Status);
            if (oldStatus !== undefined && oldStatus !== currentStatus) {
              newlyChanged.push(so.ID_SO);
            }
          }
          if (newlyChanged.length > 0) {
            markChangedSOs(newlyChanged);
          }
        }

        const nextMap = new Map<string, string>();
        for (const so of result.data) {
          nextMap.set(so.ID_SO, normalizeStatus(so.Status));
        }
        prevStatusMapRef.current = nextMap;

        setTanggalList(result.tanggalList);
        const resolvedDate =
          result.tanggal || options.tanggal || result.tanggalList[0] || '';
        setSelectedTanggal(resolvedDate);
        // Pembaruan otomatis (polling) tidak menggambar ulang daftar jika data sama persis
        const signature = JSON.stringify([
          resolvedDate,
          result.data,
          result.petugas,
        ]);
        if (!options.isBackgroundPoll || signature !== lastListSignatureRef.current) {
          lastListSignatureRef.current = signature;
          setServiceOrders(result.data);
          setPetugasList(result.petugas);
        }
        setHasLoadedListOnce(true);
        setConnectionLost(false);
        setLastUpdatedText(formatClockTime(new Date()));
      } catch (err) {
        if ((err as Error)?.name === 'AbortError') return;

        // Jangan menghapus data terakhir jika koneksi terputus
        setConnectionLost(true);
        if (!options.isBackgroundPoll) {
          const message =
            err instanceof ApiError
              ? err.message
              : 'Gagal memuat daftar SO dari server.';
          pushToast('error', message);
        }
      } finally {
        listFetchInFlightRef.current = false;
        setIsInitialDataLoading(false);
        setIsRefreshing(false);
      }
    },
    [markChangedSOs, pushToast]
  );

  // Muat riwayat status SO yang dipilih (action=log)
  const loadLogsForSO = useCallback(
    async (kode: string, soId: string) => {
      if (!kode || !soId) return;
      logAbortRef.current?.abort();
      const controller = new AbortController();
      logAbortRef.current = controller;

      setIsLoadingLogs(true);
      setLogError(null);

      try {
        const entries = await fetchSOLog(kode, soId, controller.signal);
        setSOLogs(entries);
      } catch (err) {
        if ((err as Error)?.name === 'AbortError') return;
        const message =
          err instanceof ApiError
            ? err.message
            : 'Gagal memuat riwayat status SO.';
        setLogError(message);
        pushToast('error', message);
      } finally {
        setIsLoadingLogs(false);
      }
    },
    [pushToast]
  );

  // Pulihkan sesi dari sessionStorage saat halaman dimuat
  useEffect(() => {
    let active = true;
    const restore = async () => {
      let savedCode = '';
      try {
        savedCode =
          window.sessionStorage.getItem(APP_CONFIG.SESSION_STORAGE_KEY) ?? '';
      } catch {
        savedCode = '';
      }

      if (!savedCode.trim()) {
        if (active) setIsRestoringSession(false);
        return;
      }

      try {
        const loggedUser = await loginWithCode(savedCode);
        if (!active) return;
        setAccessCode(savedCode);
        setUser(loggedUser);
        setLoginError(null);
      } catch (err) {
        if (!active) return;
        try {
          window.sessionStorage.removeItem(APP_CONFIG.SESSION_STORAGE_KEY);
        } catch {
          // Abaikan
        }
        setLoginError(
          err instanceof ApiError
            ? err.message
            : 'Sesi tidak valid. Silakan masukkan kode akses kembali.'
        );
      } finally {
        if (active) setIsRestoringSession(false);
      }
    };

    void restore();
    return () => {
      active = false;
    };
  }, []);

  // Muat data awal segera setelah login berhasil
  useEffect(() => {
    if (!user || !accessCode) return;
    prevStatusMapRef.current = new Map();
    setHasLoadedListOnce(false);
    void loadServiceOrders(accessCode, {
      showInitialLoader: true,
      preferTodayWibOnInit: true,
    });
  }, [user, accessCode, loadServiceOrders]);

  // Polling otomatis (lihat APP_CONFIG.POLL_INTERVAL_MS) pada tanggal terpilih (berhenti jika dijeda, tab tidak aktif, atau di luar dashboard)
  useEffect(() => {
    if (
      !user ||
      !accessCode ||
      isPollingPaused ||
      !isTabVisible ||
      activePage !== 'dashboard'
    ) {
      return;
    }

    const intervalId = window.setInterval(() => {
      void loadServiceOrders(accessCode, {
        tanggal: selectedTanggal || undefined,
        isBackgroundPoll: true,
      });
    }, APP_CONFIG.POLL_INTERVAL_MS);

    return () => {
      window.clearInterval(intervalId);
    };
  }, [
    user,
    accessCode,
    selectedTanggal,
    isPollingPaused,
    isTabVisible,
    activePage,
    loadServiceOrders,
  ]);

  // Segarkan otomatis saat tab kembali aktif (bila tidak dijeda)
  const wasTabHiddenRef = useRef(false);
  useEffect(() => {
    if (!isTabVisible) {
      wasTabHiddenRef.current = true;
      return;
    }
    if (
      wasTabHiddenRef.current &&
      user &&
      accessCode &&
      !isPollingPaused &&
      activePage === 'dashboard'
    ) {
      wasTabHiddenRef.current = false;
      void loadServiceOrders(accessCode, {
        tanggal: selectedTanggal || undefined,
        isBackgroundPoll: true,
      });
    }
  }, [
    isTabVisible,
    user,
    accessCode,
    selectedTanggal,
    isPollingPaused,
    activePage,
    loadServiceOrders,
  ]);

  // Muat riwayat ketika SO dipilih
  useEffect(() => {
    if (!selectedSOId || !accessCode) {
      setSOLogs([]);
      setLogError(null);
      return;
    }
    void loadLogsForSO(accessCode, selectedSOId);
  }, [selectedSOId, accessCode, loadLogsForSO]);

  const handleLogin = async (kode: string) => {
    setIsLoggingIn(true);
    setLoginError(null);

    try {
      const loggedUser = await loginWithCode(kode);
      try {
        window.sessionStorage.setItem(APP_CONFIG.SESSION_STORAGE_KEY, kode);
      } catch {
        // Abaikan jika sessionStorage dibatasi
      }
      setAccessCode(kode);
      setUser(loggedUser);
      setActivePage('dashboard');
      setFilters(EMPTY_FILTERS);
      setSelectedSOId(null);
      setSelectedBulkIds(new Set());
      setConnectionLost(false);
      setIsPollingPaused(false);
      setMobileTab('list');
      setDesktopView('monitor');
    } catch (err) {
      const message =
        err instanceof ApiError
          ? err.message
          : 'Login gagal. Periksa kode akses dan coba lagi.';
      setLoginError(message);
      pushToast('error', message);
    } finally {
      setIsLoggingIn(false);
    }
  };

  const handleLogout = () => {
    listAbortRef.current?.abort();
    logAbortRef.current?.abort();
    try {
      window.sessionStorage.removeItem(APP_CONFIG.SESSION_STORAGE_KEY);
    } catch {
      // Abaikan
    }
    setUser(null);
    setAccessCode('');
    setActivePage('dashboard');
    setTanggalList([]);
    setSelectedTanggal('');
    setHasLoadedListOnce(false);
    setServiceOrders([]);
    setPetugasList([]);
    setSelectedSOId(null);
    setSelectedBulkIds(new Set());
    setSOLogs([]);
    setConnectionLost(false);
    setLastUpdatedText('--:--:--');
    setLoginError(null);
    prevStatusMapRef.current = new Map();
  };

  const handleSelectTanggal = (nextTanggal: string) => {
    if (!nextTanggal || nextTanggal === selectedTanggal) return;
    setSelectedTanggal(nextTanggal);
    setSelectedSOId(null);
    setSelectedBulkIds(new Set());
    prevStatusMapRef.current = new Map();
    void loadServiceOrders(accessCode, {
      tanggal: nextTanggal,
      showInitialLoader: true,
    });
  };

  const handleSelectSO = useCallback((soId: string) => {
    setSelectedSOId(soId);
  }, []);

  // Aksi Collection: Tugaskan / Alihkan petugas satuan
  const handleAssignPetugas = useCallback(
    async (soId: string, petugasId: string) => {
      if (!accessCode || !petugasId) return;
      setAssigningSOId(soId);
      try {
        await assignSOPetugas({
          kode: accessCode,
          id: soId,
          petugas: petugasId,
        });
        const targetName = resolvePetugasName(petugasId, petugasList);
        pushToast('success', `SO ${soId} berhasil ditugaskan ke ${targetName}.`);
        await loadServiceOrders(accessCode, {
          tanggal: selectedTanggal || undefined,
        });
        if (selectedSOId === soId) {
          await loadLogsForSO(accessCode, soId);
        }
      } catch (err) {
        const message =
          err instanceof ApiError
            ? err.message
            : 'Gagal menugaskan petugas. Silakan coba lagi.';
        pushToast('error', message);
      } finally {
        setAssigningSOId(null);
      }
    },
    [
      accessCode,
      petugasList,
      pushToast,
      loadServiceOrders,
      selectedTanggal,
      selectedSOId,
      loadLogsForSO,
    ]
  );

  // Aksi Collection: Penugasan Massal (assignbulk)
  const handleToggleBulkId = useCallback((soId: string) => {
    setSelectedBulkIds((prev) => {
      const next = new Set(prev);
      if (next.has(soId)) next.delete(soId);
      else next.add(soId);
      return next;
    });
  }, []);

  const handleBulkAssign = useCallback(
    async (petugasId: string) => {
      if (!accessCode || !petugasId || selectedBulkIds.size === 0) return;
      setIsBulkAssigning(true);
      try {
        const ids = Array.from(selectedBulkIds);
        const res = await assignBulkSOPetugas({
          kode: accessCode,
          petugas: petugasId,
          ids,
        });
        const targetName =
          res.petugas || resolvePetugasName(petugasId, petugasList);
        const ditugaskan = Number(res.ditugaskan ?? 0);
        const dilewati = Number(res.dilewati ?? 0);
        pushToast(
          'success',
          `Penugasan massal ke ${targetName}: ${ditugaskan} ditugaskan, ${dilewati} dilewati.`
        );
        setSelectedBulkIds(new Set());
        await loadServiceOrders(accessCode, {
          tanggal: selectedTanggal || undefined,
        });
      } catch (err) {
        const message =
          err instanceof ApiError
            ? err.message
            : 'Gagal melakukan penugasan massal.';
        pushToast('error', message);
      } finally {
        setIsBulkAssigning(false);
      }
    },
    [
      accessCode,
      selectedBulkIds,
      petugasList,
      pushToast,
      loadServiceOrders,
      selectedTanggal,
    ]
  );

  // Aksi Lapangan: Foto baru berhasil diunggah -> sinkronkan ke state lokal
  const handlePhotoUploaded = useCallback((soId: string, fileId: string) => {
    setServiceOrders((prev) =>
      prev.map((item) =>
        item.ID_SO === soId && !item.Foto.includes(fileId)
          ? { ...item, Foto: [...item.Foto, fileId] }
          : item
      )
    );
  }, []);

  // Aksi Lapangan: Form Selesai / Gagal (optimistic + rollback)
  const handleSubmitFieldResult = useCallback(
    async (payload: {
      id: string;
      status: 'Selesai' | 'Gagal';
      stand_meter: string;
      segel: string;
      keterangan: string;
    }) => {
      if (!accessCode) return;

      const snapshot = serviceOrders;
      const nowIso = new Date().toISOString();

      setIsUpdatingFieldStatus(true);

      setServiceOrders((prev) =>
        prev.map((item) =>
          item.ID_SO === payload.id
            ? {
                ...item,
                Status: payload.status,
                Stand_Meter: payload.stand_meter || item.Stand_Meter,
                Segel: payload.segel || item.Segel,
                Keterangan: payload.keterangan || item.Keterangan,
                Waktu_Update: nowIso,
              }
            : item
        )
      );
      markChangedSOs([payload.id]);

      try {
        await updateSOStatus({
          kode: accessCode,
          id: payload.id,
          status: payload.status,
          stand_meter: payload.stand_meter,
          segel: payload.segel,
          keterangan: payload.keterangan,
        });

        pushToast(
          'success',
          `Hasil pekerjaan SO ${payload.id} dikirim (${payload.status}).`
        );

        await loadServiceOrders(accessCode, {
          tanggal: selectedTanggal || undefined,
        });
        if (selectedSOId === payload.id) {
          await loadLogsForSO(accessCode, payload.id);
        }
      } catch (err) {
        setServiceOrders(snapshot);
        const message =
          err instanceof ApiError
            ? err.message
            : 'Gagal mengirim hasil pekerjaan. Perubahan dibatalkan.';
        pushToast('error', message);
      } finally {
        setIsUpdatingFieldStatus(false);
      }
    },
    [
      accessCode,
      serviceOrders,
      markChangedSOs,
      pushToast,
      loadServiceOrders,
      selectedTanggal,
      selectedSOId,
      loadLogsForSO,
    ]
  );

  // Aksi Technical & Petugas Pemilik SO: Revisi Stand Meter / Segel (hanya SO Selesai)
  const handleRevisiSO = useCallback(
    async (payload: {
      id: string;
      stand_meter: string;
      segel: string;
      alasan: string;
    }): Promise<{ ok: boolean; error?: string }> => {
      if (!accessCode) return { ok: false, error: 'Sesi tidak aktif.' };

      setIsRevisingSO(true);
      try {
        const res = await revisiSO({
          kode: accessCode,
          id: payload.id,
          stand_meter: payload.stand_meter,
          segel: payload.segel,
          alasan: payload.alasan,
        });

        setServiceOrders((prev) =>
          prev.map((item) =>
            item.ID_SO === payload.id
              ? {
                  ...item,
                  Stand_Meter:
                    res.stand_meter !== undefined
                      ? String(res.stand_meter)
                      : payload.stand_meter,
                  Segel:
                    res.segel !== undefined
                      ? String(res.segel)
                      : payload.segel || item.Segel,
                  Waktu_Update: new Date().toISOString(),
                }
              : item
          )
        );
        markChangedSOs([payload.id]);
        pushToast('success', 'Revisi stand meter / segel berhasil disimpan.');

        await loadServiceOrders(accessCode, {
          tanggal: selectedTanggal || undefined,
        });
        await loadLogsForSO(accessCode, payload.id);
        return { ok: true };
      } catch (err) {
        const message =
          err instanceof ApiError
            ? err.message
            : 'Gagal menyimpan revisi stand meter / segel.';
        pushToast('error', message);
        return { ok: false, error: message };
      } finally {
        setIsRevisingSO(false);
      }
    },
    [
      accessCode,
      markChangedSOs,
      pushToast,
      loadServiceOrders,
      selectedTanggal,
      loadLogsForSO,
    ]
  );

  // Aksi Technical: Sukses tambah SO Dadakan
  const handleAddDadakanSuccess = useCallback(
    async (createdId: string, tanggal: string) => {
      setIsAddDadakanOpen(false);
      pushToast('success', 'SO dadakan ditambahkan');
      await loadServiceOrders(accessCode, { tanggal });
      if (createdId) {
        handleSelectSO(createdId);
      }
    },
    [accessCode, loadServiceOrders, handleSelectSO, pushToast]
  );

  // Opsi Kecamatan & PIC dinamis dari data API
  const kecamatanOptions = useMemo(() => {
    const unique = new Set<string>();
    for (const so of serviceOrders) {
      const kec = String(so.Kecamatan ?? '').trim();
      if (kec) unique.add(kec);
    }
    return Array.from(unique).sort((a, b) => a.localeCompare(b, 'id'));
  }, [serviceOrders]);

  const picOptions = useMemo(() => {
    const unique = new Set<string>();
    for (const so of serviceOrders) {
      const pic = String(so.PIC ?? '').trim();
      if (pic) unique.add(pic);
    }
    return Array.from(unique).sort((a, b) => a.localeCompare(b, 'id'));
  }, [serviceOrders]);

  // Daftar SO tersaring & terurut (untuk Lapangan: yang belum selesai lebih dulu)
  const filteredOrders = useMemo(() => {
    const query = filters.search.trim().toLowerCase();

    const filtered = serviceOrders.filter((so) => {
      if (filters.jenis && normalizeJenis(so.Jenis) !== filters.jenis) {
        return false;
      }
      if (filters.status && normalizeStatus(so.Status) !== filters.status) {
        return false;
      }
      if (filters.sumber && normalizeSumber(so.Sumber) !== filters.sumber) {
        return false;
      }
      if (
        filters.kecamatan &&
        String(so.Kecamatan ?? '').trim().toLowerCase() !==
          filters.kecamatan.toLowerCase()
      ) {
        return false;
      }
      if (
        filters.pic &&
        String(so.PIC ?? '').trim().toLowerCase() !== filters.pic.toLowerCase()
      ) {
        return false;
      }
      if (filters.petugas) {
        const resolvedId = resolvePetugasId(so.Petugas, petugasList);
        if (filters.petugas === '__UNASSIGNED__') {
          if (resolvedId !== '') return false;
        } else if (resolvedId !== filters.petugas) {
          return false;
        }
      }
      if (query) {
        const haystack = [
          so.Nama,
          so.ID_PLG,
          so.ID_SO,
          so.Alamat,
          so.Kecamatan,
        ]
          .filter(Boolean)
          .join(' ')
          .toLowerCase();
        if (!haystack.includes(query)) return false;
      }
      return true;
    });

    if (user?.peran === 'Lapangan') {
      return [...filtered].sort((a, b) => {
        const prioDiff =
          getLapanganSortPriority(a.Status) - getLapanganSortPriority(b.Status);
        if (prioDiff !== 0) return prioDiff;
        return String(a.ID_SO).localeCompare(String(b.ID_SO), 'id');
      });
    }

    return filtered;
  }, [serviceOrders, filters, petugasList, user?.peran]);

  const handleToggleSelectAllFiltered = useCallback(() => {
    setSelectedBulkIds((prev) => {
      const allSelected =
        filteredOrders.length > 0 &&
        filteredOrders.every((so) => prev.has(so.ID_SO));
      const next = new Set(prev);
      if (allSelected) {
        for (const so of filteredOrders) next.delete(so.ID_SO);
      } else {
        for (const so of filteredOrders) next.add(so.ID_SO);
      }
      return next;
    });
  }, [filteredOrders]);

  const selectedSO = useMemo(
    () => serviceOrders.find((so) => so.ID_SO === selectedSOId) ?? null,
    [serviceOrders, selectedSOId]
  );

  // Layar pemulihan sesi awal
  if (isRestoringSession) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-3 bg-slate-50 px-4 text-slate-700 dark:bg-slate-950 dark:text-slate-300">
        <Loader2 className="h-6 w-6 animate-spin text-blue-600 dark:text-blue-400" />
        <p className="text-sm font-medium">Memeriksa sesi login...</p>
      </div>
    );
  }

  // Halaman Login
  if (!user) {
    return (
      <>
        <LoginView
          onLogin={handleLogin}
          isLoading={isLoggingIn}
          errorMessage={loginError}
          darkMode={darkMode}
          onToggleDarkMode={() => setDarkMode((d) => !d)}
        />
        <ToastContainer toasts={toasts} onDismiss={dismissToast} />
      </>
    );
  }

  const canImport = user.peran === 'Collection';
  const isTechnical = user.peran === 'Technical';
  const isManagerRole =
    user.peran === 'Collection' || user.peran === 'Technical';
  const todayWib = getTodayWibIso();
  const isDatabaseEmpty = hasLoadedListOnce && tanggalList.length === 0;
  const showTodayMissingBanner =
    activePage === 'dashboard' &&
    tanggalList.length > 0 &&
    !tanggalList.includes(todayWib) &&
    Boolean(selectedTanggal);

  return (
    <div className="flex min-h-screen flex-col bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-slate-100">
      {/* Top Bar */}
      <header className="border-b border-t-4 border-slate-200 border-t-orange-500 bg-white dark:border-slate-800 dark:border-t-orange-500 dark:bg-slate-900">
        <div className="mx-auto flex max-w-[1600px] items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <button
            type="button"
            onClick={() => setActivePage('dashboard')}
            className="min-w-0 text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"
          >
            <h1 className="truncate text-base font-bold tracking-tight text-slate-900 sm:text-lg dark:text-slate-50">
              Live Monitoring TD / PD / KPKT
            </h1>
          </button>

          {/* Menu navigasi Collection (Unggah SO & Laporan) & Technical (Laporan) */}
          {isManagerRole && (
            <nav
              aria-label="Menu Pengelolaan"
              className="flex shrink-0 items-center gap-1.5 sm:gap-2"
            >
              {canImport && (
                <button
                  type="button"
                  onClick={() => setActivePage('import')}
                  className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition-colors sm:px-3 ${
                    activePage === 'import'
                      ? 'border-blue-600 bg-blue-600 text-white'
                      : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700'
                  }`}
                >
                  <Upload className="h-3.5 w-3.5 shrink-0" />
                  <span className="whitespace-nowrap">Unggah SO</span>
                </button>
              )}

              {canImport && (
                <button
                  type="button"
                  onClick={() => setActivePage('profiling')}
                  className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition-colors sm:px-3 ${
                    activePage === 'profiling'
                      ? 'border-blue-600 bg-blue-600 text-white'
                      : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700'
                  }`}
                >
                  <Droplets className="h-3.5 w-3.5 shrink-0" />
                  <span className="whitespace-nowrap">Profiling</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => setActivePage('report')}
                className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition-colors sm:px-3 ${
                  activePage === 'report'
                    ? 'border-blue-600 bg-blue-600 text-white'
                    : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700'
                }`}
              >
                <FileSpreadsheet className="h-3.5 w-3.5 shrink-0" />
                <span className="whitespace-nowrap">Laporan</span>
              </button>
            </nav>
          )}

          <div className="flex shrink-0 items-center gap-2 sm:gap-3">
            <div className="hidden text-right md:block">
              <p className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                {user.nama}
              </p>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                {getRoleLabel(user.peran)}
              </p>
            </div>

            <button
              type="button"
              onClick={() => setDarkMode((d) => !d)}
              aria-label={darkMode ? 'Aktifkan mode terang' : 'Aktifkan mode gelap'}
              title={darkMode ? 'Mode Terang' : 'Mode Gelap'}
              className="flex h-10 w-10 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-700 transition-colors hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
            >
              {darkMode ? (
                <Sun className="h-4 w-4" />
              ) : (
                <Moon className="h-4 w-4" />
              )}
            </button>

            <button
              type="button"
              onClick={handleLogout}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
            >
              <LogOut className="h-4 w-4 shrink-0" />
              <span className="hidden whitespace-nowrap sm:inline">Keluar</span>
            </button>
          </div>
        </div>
      </header>

      {/* Banner koneksi terputus tanpa menghapus data terakhir */}
      {connectionLost && (
        <div
          role="alert"
          className="border-b border-amber-300 bg-amber-50 px-4 py-2.5 text-xs font-medium text-amber-900 sm:px-6 dark:border-amber-800/80 dark:bg-amber-950/80 dark:text-amber-200"
        >
          <div className="mx-auto flex max-w-[1600px] items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <WifiOff className="h-4 w-4 shrink-0 text-amber-700 dark:text-amber-400" />
              <span>
                Koneksi terputus, mencoba lagi. Data terakhir tetap ditampilkan.
              </span>
            </div>
            <button
              type="button"
              onClick={() =>
                void loadServiceOrders(accessCode, {
                  tanggal: selectedTanggal || undefined,
                })
              }
              className="shrink-0 font-semibold underline hover:no-underline"
            >
              Coba sekarang
            </button>
          </div>
        </div>
      )}

      {/* Banner kuning: Data hari ini (WIB) belum diunggah */}
      {showTodayMissingBanner && (
        <div
          role="status"
          className="border-b border-amber-300 bg-amber-50 px-4 py-2.5 text-xs font-medium text-amber-950 sm:px-6 dark:border-amber-800/80 dark:bg-amber-950/70 dark:text-amber-200"
        >
          <div className="mx-auto flex max-w-[1600px] flex-wrap items-center justify-between gap-2.5">
            <div className="flex items-center gap-2">
              <AlertTriangle className="h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
              <span>
                {isTechnical
                  ? `Data hari ini (${formatIsoToDmy(todayWib)}) belum diunggah oleh tim Collection.`
                  : `Data untuk hari ini (${formatIsoToDmy(todayWib)}) belum diunggah. Menampilkan data ${formatIsoToDmy(selectedTanggal)}.`}
              </span>
            </div>
            {canImport && (
              <button
                type="button"
                onClick={() => setActivePage('import')}
                className="inline-flex min-h-[32px] shrink-0 items-center gap-1.5 rounded-md bg-amber-600 px-3 py-1 text-xs font-semibold text-white transition-colors hover:bg-amber-700"
              >
                <Upload className="h-3.5 w-3.5" />
                <span>Unggah dokumen</span>
              </button>
            )}
          </div>
        </div>
      )}

      {/* Konten Utama */}
      <main className="mx-auto flex w-full max-w-[1600px] flex-1 flex-col gap-4 px-4 py-4 sm:px-6">
        {activePage === 'import' && canImport ? (
          <Suspense fallback={pageFallback}>
          <ImportSOView
            accessCode={accessCode}
            onBack={() => setActivePage('dashboard')}
            onImportSuccess={(importedTanggal) => {
              setFilters(EMPTY_FILTERS);
              setSelectedSOId(null);
              setSelectedBulkIds(new Set());
              prevStatusMapRef.current = new Map();
              void loadServiceOrders(accessCode, {
                tanggal: importedTanggal,
                showInitialLoader: true,
              });
            }}
            onToast={pushToast}
          />
          </Suspense>
        ) : activePage === 'profiling' && canImport ? (
          <Suspense fallback={pageFallback}>
            <ProfilingView
              accessCode={accessCode}
              onBack={() => setActivePage('dashboard')}
              onToast={pushToast}
            />
          </Suspense>
        ) : activePage === 'report' && isManagerRole ? (
          <Suspense fallback={pageFallback}>
            <ReportExcelView
              accessCode={accessCode}
              tanggalList={tanggalList}
              initialTanggal={selectedTanggal || tanggalList[0] || ''}
              onBack={() => setActivePage('dashboard')}
              onToast={pushToast}
            />
          </Suspense>
        ) : isDatabaseEmpty ? (
          <div className="flex flex-1 flex-col items-center justify-center rounded-xl border border-slate-200 bg-white px-6 py-16 text-center dark:border-slate-800 dark:bg-slate-900">
            <FileSpreadsheet className="h-10 w-10 text-slate-400 dark:text-slate-500" />
            <h2 className="mt-4 text-base font-semibold text-slate-900 dark:text-slate-100">
              Belum ada data. Collection dapat mengunggah dokumen SO harian.
            </h2>
            <p className="mt-1.5 max-w-md text-xs text-slate-500 dark:text-slate-400">
              Setelah dokumen Excel harian (SO TD-PD dan SO KPKT) diunggah, data
              daftar pelanggan akan langsung tampil di dashboard ini.
            </p>
            <div className="mt-6 flex flex-wrap items-center justify-center gap-2.5">
              {canImport && (
                <button
                  type="button"
                  onClick={() => setActivePage('import')}
                  className="inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-700"
                >
                  <Upload className="h-4 w-4" />
                  <span>Unggah dokumen SO</span>
                </button>
              )}
              {isTechnical && (
                <button
                  type="button"
                  onClick={() => setIsAddDadakanOpen(true)}
                  className="inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-orange-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-orange-700"
                >
                  <Plus className="h-4 w-4" />
                  <span>SO dadakan</span>
                </button>
              )}
              <button
                type="button"
                onClick={() =>
                  void loadServiceOrders(accessCode, {
                    showInitialLoader: true,
                    preferTodayWibOnInit: true,
                  })
                }
                className="inline-flex min-h-[44px] items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
              >
                <RefreshCw className="h-4 w-4" />
                <span>Perbarui sekarang</span>
              </button>
            </div>
          </div>
        ) : (
          <>
            {/* Toolbar Pembaruan Real-time & Identitas HP */}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-600 dark:text-slate-400">
                <span className="font-semibold text-slate-900 md:hidden dark:text-slate-100">
                  {user.nama} ({getRoleLabel(user.peran)})
                </span>
                <span className="md:hidden" aria-hidden="true">
                  ·
                </span>
                <span className="font-mono tabular-nums">
                  Terakhir diperbarui {lastUpdatedText}
                </span>
                <span aria-hidden="true">·</span>
                <span>
                  {isPollingPaused
                    ? 'Pembaruan otomatis dijeda'
                    : !isTabVisible
                      ? 'Dijeda (tab tidak aktif)'
                      : `Otomatis tiap ${APP_CONFIG.POLL_INTERVAL_MS / 1000} detik`}
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {/* Switcher tampilan khusus Collection & Technical di desktop */}
                {isManagerRole && (
                  <div className="hidden items-center gap-1 rounded-lg border border-slate-200 bg-slate-100 p-1 lg:flex dark:border-slate-800 dark:bg-slate-900">
                    <button
                      type="button"
                      onClick={() => setDesktopView('monitor')}
                      className={`inline-flex min-h-[34px] items-center gap-1.5 rounded-md px-3 py-1 text-xs font-semibold transition-colors ${
                        desktopView === 'monitor'
                          ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-800 dark:text-slate-100'
                          : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
                      }`}
                    >
                      <List className="h-3.5 w-3.5" />
                      <span className="whitespace-nowrap">Daftar</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setDesktopView('recap')}
                      className={`inline-flex min-h-[34px] items-center gap-1.5 rounded-md px-3 py-1 text-xs font-semibold transition-colors ${
                        desktopView === 'recap'
                          ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-800 dark:text-slate-100'
                          : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
                      }`}
                    >
                      <BarChart3 className="h-3.5 w-3.5" />
                      <span className="whitespace-nowrap">
                        Rekap Wilayah &amp; Petugas
                      </span>
                    </button>
                  </div>
                )}

                {/* Tombol + SO dadakan khusus Technical */}
                {isTechnical && (
                  <button
                    type="button"
                    onClick={() => setIsAddDadakanOpen(true)}
                    className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-orange-600 px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-orange-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-orange-600 dark:bg-orange-600 dark:hover:bg-orange-500"
                  >
                    <Plus className="h-3.5 w-3.5 shrink-0" />
                    <span className="whitespace-nowrap">SO dadakan</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() =>
                    void loadServiceOrders(accessCode, {
                      tanggal: selectedTanggal || undefined,
                    })
                  }
                  disabled={isRefreshing || isInitialDataLoading}
                  className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-800 transition-colors hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 disabled:opacity-60 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:hover:bg-slate-800"
                >
                  <RefreshCw
                    className={`h-3.5 w-3.5 ${
                      isRefreshing || isInitialDataLoading ? 'animate-spin' : ''
                    }`}
                  />
                  <span className="whitespace-nowrap">Perbarui sekarang</span>
                </button>

                <button
                  type="button"
                  onClick={() => setIsPollingPaused((p) => !p)}
                  aria-pressed={isPollingPaused}
                  className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 ${
                    isPollingPaused
                      ? 'border-amber-300 bg-amber-50 text-amber-800 hover:bg-amber-100 dark:border-amber-800 dark:bg-amber-950/60 dark:text-amber-300'
                      : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800'
                  }`}
                >
                  {isPollingPaused ? (
                    <>
                      <Play className="h-3.5 w-3.5" />
                      <span className="whitespace-nowrap">Lanjutkan</span>
                    </>
                  ) : (
                    <>
                      <Pause className="h-3.5 w-3.5" />
                      <span className="whitespace-nowrap">Jeda</span>
                    </>
                  )}
                </button>
              </div>
            </div>

            {/* Kartu Ringkasan Status & Persentase Selesai */}
            <SummaryCards
              items={serviceOrders}
              activeStatusFilter={filters.status}
              onSelectStatus={(nextStatus) =>
                setFilters((prev) => ({ ...prev, status: nextStatus }))
              }
              isLoading={isInitialDataLoading}
            />

            {/* Bar Pencarian, Tanggal & Filter */}
            <FilterBar
              filters={filters}
              onChange={setFilters}
              tanggalList={tanggalList}
              selectedTanggal={selectedTanggal}
              onSelectTanggal={handleSelectTanggal}
              kecamatanOptions={kecamatanOptions}
              picOptions={picOptions}
              petugasOptions={petugasList}
              userRole={user.peran}
              totalCount={serviceOrders.length}
              filteredCount={filteredOrders.length}
            />

            {/* Tab Navigasi Mobile (Daftar / Rekap): hanya untuk Collection & Technical */}
            {isManagerRole && (
              <div
                role="tablist"
                aria-label="Tampilan mobile"
                className="grid grid-cols-2 gap-1 rounded-lg border border-slate-200 bg-slate-100 p-1 lg:hidden dark:border-slate-800 dark:bg-slate-900"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={mobileTab === 'list'}
                  onClick={() => setMobileTab('list')}
                  className={`inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-md px-3 py-2 text-xs font-semibold transition-colors ${
                    mobileTab === 'list'
                      ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-800 dark:text-slate-100'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  <List className="h-4 w-4" />
                  <span className="whitespace-nowrap">
                    Daftar ({filteredOrders.length})
                  </span>
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={mobileTab === 'recap'}
                  onClick={() => setMobileTab('recap')}
                  className={`inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-md px-3 py-2 text-xs font-semibold transition-colors ${
                    mobileTab === 'recap'
                      ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-800 dark:text-slate-100'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  <BarChart3 className="h-4 w-4" />
                  <span className="whitespace-nowrap">Rekap</span>
                </button>
              </div>
            )}

            {/* Tampilan Rekap Collection & Technical (Mobile Tab Rekap atau Desktop View Rekap) */}
            {isManagerRole && (
              <div
                className={`${
                  mobileTab === 'recap' ? 'block' : 'hidden'
                } ${desktopView === 'recap' ? 'lg:block' : 'lg:hidden'}`}
              >
                <CollectionRecap
                  items={serviceOrders}
                  petugasList={petugasList}
                  onFilterKecamatan={(kec) => {
                    setFilters((prev) => ({ ...prev, kecamatan: kec }));
                    setMobileTab('list');
                    setDesktopView('monitor');
                  }}
                  onFilterPetugas={(petId) => {
                    setFilters((prev) => ({ ...prev, petugas: petId }));
                    setMobileTab('list');
                    setDesktopView('monitor');
                  }}
                />
              </div>
            )}

            {/* Workspace: Daftar SO (detail SO tampil sebagai panel samping) */}
            <div
              className={`lg:h-[calc(100vh-310px)] lg:min-h-[520px] ${
                mobileTab === 'list' ? 'block' : 'hidden'
              } ${isManagerRole && desktopView === 'recap' ? 'lg:hidden' : 'lg:block'}`}
            >
              <SOList
                items={filteredOrders}
                petugasList={petugasList}
                userRole={user.peran}
                selectedSOId={selectedSOId}
                changedIds={changedIds}
                onSelectSO={handleSelectSO}
                onAssignPetugas={handleAssignPetugas}
                assigningSOId={assigningSOId}
                selectedBulkIds={selectedBulkIds}
                onToggleBulkId={handleToggleBulkId}
                onToggleSelectAllFiltered={handleToggleSelectAllFiltered}
                onBulkAssign={handleBulkAssign}
                isBulkAssigning={isBulkAssigning}
                isLoading={isInitialDataLoading}
                resetKey={`${selectedTanggal}|${JSON.stringify(filters)}`}
              />
            </div>
          </>
        )}
      </main>

      {/* Panel Detail SO */}
      <SODetailPanel
        accessCode={accessCode}
        so={selectedSO}
        petugasList={petugasList}
        userRole={user.peran}
        currentUser={user}
        logs={soLogs}
        isLoadingLogs={isLoadingLogs}
        logError={logError}
        onRefreshLogs={() => {
          if (selectedSOId && accessCode) {
            void loadLogsForSO(accessCode, selectedSOId);
          }
        }}
        onClose={() => setSelectedSOId(null)}
        onAssignPetugas={handleAssignPetugas}
        assigningSOId={assigningSOId}
        onSubmitFieldResult={handleSubmitFieldResult}
        onRevisiSO={handleRevisiSO}
        isRevisingSO={isRevisingSO}
        onPhotoUploaded={handlePhotoUploaded}
        isUpdatingFieldStatus={isUpdatingFieldStatus}
        onToast={pushToast}
      />

      {/* Modal Tambah SO Dadakan (khusus Technical) */}
      {isTechnical && (
        <AddSODadakanModal
          isOpen={isAddDadakanOpen}
          accessCode={accessCode}
          tanggal={selectedTanggal || todayWib}
          petugasList={petugasList}
          existingOrdersOnDate={serviceOrders}
          onClose={() => setIsAddDadakanOpen(false)}
          onSuccess={handleAddDadakanSuccess}
          onToast={pushToast}
        />
      )}

      {/* Notifikasi Toast */}
      <ToastContainer toasts={toasts} onDismiss={dismissToast} />
    </div>
  );
}
