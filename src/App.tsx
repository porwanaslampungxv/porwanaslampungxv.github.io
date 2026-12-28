import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  Lock,
  LogOut,
  RefreshCw,
  ShieldCheck,
  X,
} from 'lucide-react';
import { AthleteDetailDrawer } from './components/AthleteDetailDrawer';
import { AthletesTableView } from './components/AthletesTableView';
import { CaborView } from './components/CaborView';
import { LoginModal } from './components/LoginModal';
import { OfficialDetailDrawer } from './components/OfficialDetailDrawer';
import { OfficialsTableView } from './components/OfficialsTableView';
import { OverviewView } from './components/OverviewView';
import { ProvincesView } from './components/ProvincesView';
import { AdminAccount, findAdminByEmail } from './config/admins';
import { useOfficialSheetSync } from './hooks/useOfficialSheetSync';
import { useSheetSync } from './hooks/useSheetSync';
import {
  AthleteRecord,
  DashboardFilter,
  NavView,
  NormalizedStatus,
  OfficialFilter,
} from './types';
import { formatSyncClock } from './utils/csvParser';
import {
  computeCaborStats,
  computeProvinceStats,
  computeSummaryStats,
} from './utils/dataStats';
import { computeOfficialSummaryStats } from './utils/officialParser';

const ADMIN_SESSION_KEY = 'porwanas_xv_admin_session_v1';
const ADMIN_UPDATE_RELOAD_KEY = 'porwanas_xv_update_reload_v1';
const ADMIN_IDLE_TIMEOUT_MS = 15 * 60 * 1000; // 15 menit tanpa aktivitas
const ADMIN_WARNING_BEFORE_MS = 60 * 1000; // Peringatan 60 detik terakhir
const ACTIVITY_STORAGE_THROTTLE_MS = 5 * 1000;

type SessionNotice = 'idle' | 'reload' | null;

interface StoredAdminSession {
  email: string;
  lastActivityAt: number;
}

function isManualPageReload(): boolean {
  try {
    const entries = window.performance.getEntriesByType('navigation');
    if (entries.length > 0) {
      const nav = entries[0] as PerformanceNavigationTiming;
      return nav.type === 'reload';
    }
    // Fallback for older browsers
    return window.performance.navigation?.type === 1;
  } catch {
    return false;
  }
}

function clearStoredAdminSession(): void {
  try {
    window.sessionStorage.removeItem(ADMIN_SESSION_KEY);
    window.localStorage.removeItem(ADMIN_SESSION_KEY);
  } catch {
    // Ignore storage errors
  }
}

function saveStoredAdminSession(email: string, lastActivityAt: number): void {
  try {
    const payload: StoredAdminSession = { email, lastActivityAt };
    window.sessionStorage.setItem(ADMIN_SESSION_KEY, JSON.stringify(payload));
    window.localStorage.removeItem(ADMIN_SESSION_KEY);
  } catch {
    // Ignore storage errors
  }
}

function loadInitialAdminState(): {
  admin: AdminAccount | null;
  lastActivityAt: number;
  notice: SessionNotice;
} {
  try {
    // Clean up legacy persistent localStorage sessions from older versions
    window.localStorage.removeItem(ADMIN_SESSION_KEY);

    const isUpdateReload = window.sessionStorage.getItem(ADMIN_UPDATE_RELOAD_KEY) === '1';
    window.sessionStorage.removeItem(ADMIN_UPDATE_RELOAD_KEY);

    const raw = window.sessionStorage.getItem(ADMIN_SESSION_KEY);
    if (!raw) {
      return { admin: null, lastActivityAt: Date.now(), notice: null };
    }

    // Manual browser refresh ends the admin session (internal update reloads preserve it)
    if (isManualPageReload() && !isUpdateReload) {
      clearStoredAdminSession();
      return { admin: null, lastActivityAt: Date.now(), notice: 'reload' };
    }

    let email = '';
    let lastActivityAt = Date.now();
    try {
      const parsed = JSON.parse(raw) as Partial<StoredAdminSession>;
      email = typeof parsed.email === 'string' ? parsed.email : '';
      lastActivityAt =
        typeof parsed.lastActivityAt === 'number' && Number.isFinite(parsed.lastActivityAt)
          ? parsed.lastActivityAt
          : Date.now();
    } catch {
      clearStoredAdminSession();
      return { admin: null, lastActivityAt: Date.now(), notice: null };
    }

    // Re-validate against ADMIN_ACCOUNTS so removing an admin in code immediately ends their session
    const account = findAdminByEmail(email);
    if (!account) {
      clearStoredAdminSession();
      return { admin: null, lastActivityAt: Date.now(), notice: null };
    }

    if (Date.now() - lastActivityAt >= ADMIN_IDLE_TIMEOUT_MS) {
      clearStoredAdminSession();
      return { admin: null, lastActivityAt: Date.now(), notice: 'idle' };
    }

    return { admin: account, lastActivityAt, notice: null };
  } catch {
    return { admin: null, lastActivityAt: Date.now(), notice: null };
  }
}

const INITIAL_FILTER: DashboardFilter = {
  search: '',
  status: 'Semua',
  province: '',
  cabor: '',
  caborDetail: '',
  onlyIncompleteDocs: false,
};

const INITIAL_OFFICIAL_FILTER: OfficialFilter = {
  search: '',
  status: 'Semua',
  province: '',
  onlyIncompleteDocs: false,
};

const PUBLIC_NAV_ITEMS: Array<{ id: NavView; label: string }> = [
  { id: 'ringkasan', label: 'Ringkasan' },
  { id: 'atlet', label: 'Data Atlet' },
  { id: 'provinsi', label: 'Provinsi' },
  { id: 'cabor', label: 'Cabor' },
];

const ADMIN_NAV_ITEMS: Array<{ id: NavView; label: string }> = [
  ...PUBLIC_NAV_ITEMS,
  { id: 'official', label: 'Data Ofisial' },
];

export default function App() {
  const {
    records,
    isInitialLoading,
    isSyncing,
    error,
    lastSyncAt,
    lastDiff,
    sourceLabel,
    refreshNow,
    dismissDiff,
  } = useSheetSync();

  const initialSession = useMemo(() => loadInitialAdminState(), []);
  const [view, setView] = useState<NavView>('ringkasan');
  const [filter, setFilter] = useState<DashboardFilter>(INITIAL_FILTER);
  const [officialFilter, setOfficialFilter] = useState<OfficialFilter>(INITIAL_OFFICIAL_FILTER);
  const [selectedAthleteKey, setSelectedAthleteKey] = useState<string | null>(null);
  const [selectedOfficialKey, setSelectedOfficialKey] = useState<string | null>(null);
  const [admin, setAdmin] = useState<AdminAccount | null>(initialSession.admin);
  const [loginModalOpen, setLoginModalOpen] = useState(false);
  const [sessionNotice, setSessionNotice] = useState<SessionNotice>(initialSession.notice);
  const [idleWarningSeconds, setIdleWarningSeconds] = useState<number | null>(null);

  const lastActivityRef = useRef<number>(initialSession.lastActivityAt);
  const lastStorageWriteRef = useRef<number>(0);

  const isAdmin = admin !== null;
  const navItems = isAdmin ? ADMIN_NAV_ITEMS : PUBLIC_NAV_ITEMS;

  const {
    records: officialRecords,
    isInitialLoading: isOfficialInitialLoading,
    isSyncing: isOfficialSyncing,
    error: officialError,
    lastSyncAt: officialLastSyncAt,
    lastDiff: officialLastDiff,
    refreshNow: refreshOfficialsNow,
    dismissDiff: dismissOfficialDiff,
  } = useOfficialSheetSync(isAdmin);

  const officialStats = useMemo(
    () => computeOfficialSummaryStats(officialRecords),
    [officialRecords]
  );

  const selectedOfficial = useMemo(
    () =>
      selectedOfficialKey
        ? officialRecords.find((r) => r.key === selectedOfficialKey) || null
        : null,
    [officialRecords, selectedOfficialKey]
  );

  const endAdminSession = useCallback((notice: SessionNotice) => {
    setAdmin(null);
    setSelectedAthleteKey(null);
    setSelectedOfficialKey(null);
    setIdleWarningSeconds(null);
    setSessionNotice(notice);
    setFilter((prev) => ({ ...prev, onlyIncompleteDocs: false }));
    setOfficialFilter(INITIAL_OFFICIAL_FILTER);
    setView((prev) => (prev === 'official' ? 'ringkasan' : prev));
    clearStoredAdminSession();
  }, []);

  const handleLoginSuccess = (account: AdminAccount) => {
    const now = Date.now();
    lastActivityRef.current = now;
    lastStorageWriteRef.current = now;
    setAdmin(account);
    setLoginModalOpen(false);
    setSessionNotice(null);
    setIdleWarningSeconds(null);
    saveStoredAdminSession(account.email, now);
  };

  const handleLogout = () => {
    endAdminSession(null);
  };

  const extendAdminSession = useCallback(() => {
    if (!admin) return;
    const now = Date.now();
    lastActivityRef.current = now;
    lastStorageWriteRef.current = now;
    setIdleWarningSeconds(null);
    saveStoredAdminSession(admin.email, now);
  }, [admin]);

  useEffect(() => {
    if (!admin) return;

    const recordActivity = () => {
      const now = Date.now();
      // If the tab already passed the idle deadline before this event arrived, expire immediately
      if (now - lastActivityRef.current >= ADMIN_IDLE_TIMEOUT_MS) {
        endAdminSession('idle');
        return;
      }
      lastActivityRef.current = now;
      setIdleWarningSeconds((prev) => (prev !== null ? null : prev));
      if (now - lastStorageWriteRef.current >= ACTIVITY_STORAGE_THROTTLE_MS) {
        lastStorageWriteRef.current = now;
        saveStoredAdminSession(admin.email, now);
      }
    };

    const checkTimeout = () => {
      const elapsed = Date.now() - lastActivityRef.current;
      if (elapsed >= ADMIN_IDLE_TIMEOUT_MS) {
        endAdminSession('idle');
        return;
      }
      const remaining = ADMIN_IDLE_TIMEOUT_MS - elapsed;
      if (remaining <= ADMIN_WARNING_BEFORE_MS) {
        setIdleWarningSeconds(Math.max(1, Math.ceil(remaining / 1000)));
      } else {
        setIdleWarningSeconds((prev) => (prev !== null ? null : prev));
      }
    };

    const activityEvents: Array<keyof WindowEventMap> = [
      'mousemove',
      'mousedown',
      'pointerdown',
      'keydown',
      'scroll',
      'touchstart',
      'click',
    ];

    for (const evt of activityEvents) {
      window.addEventListener(evt, recordActivity, { passive: true });
    }
    window.addEventListener('focus', checkTimeout);
    document.addEventListener('visibilitychange', checkTimeout);

    const timer = window.setInterval(checkTimeout, 1000);
    checkTimeout();

    return () => {
      window.clearInterval(timer);
      for (const evt of activityEvents) {
        window.removeEventListener(evt, recordActivity);
      }
      window.removeEventListener('focus', checkTimeout);
      document.removeEventListener('visibilitychange', checkTimeout);
    };
  }, [admin, endAdminSession]);

  const stats = useMemo(() => computeSummaryStats(records), [records]);
  const provinceStats = useMemo(() => computeProvinceStats(records), [records]);
  const caborStats = useMemo(() => computeCaborStats(records), [records]);

  const provinceNames = useMemo(
    () => [...provinceStats].map((p) => p.province).sort((a, b) => a.localeCompare(b, 'id')),
    [provinceStats]
  );
  const caborNames = useMemo(
    () => [...caborStats].map((c) => c.cabor).sort((a, b) => a.localeCompare(b, 'id')),
    [caborStats]
  );

  const selectedAthlete = useMemo(
    () => (selectedAthleteKey ? records.find((r) => r.key === selectedAthleteKey) || null : null),
    [records, selectedAthleteKey]
  );

  const relatedEntries = useMemo(() => {
    if (!selectedAthlete) return [];
    return records.filter(
      (r) =>
        r.key !== selectedAthlete.key &&
        r.nameKey === selectedAthlete.nameKey &&
        r.province.toUpperCase() === selectedAthlete.province.toUpperCase()
    );
  }, [records, selectedAthlete]);

  const handleFilterByStatus = (status: 'Semua' | NormalizedStatus) => {
    setFilter({ ...INITIAL_FILTER, status });
    setView('atlet');
  };

  const handleFilterByProvince = (province: string) => {
    setFilter({ ...INITIAL_FILTER, province });
    setView('atlet');
  };

  const handleFilterByCabor = (cabor: string, fullDetail?: string) => {
    setFilter({ ...INITIAL_FILTER, cabor, caborDetail: fullDetail || '' });
    setView('atlet');
  };

  const handleSelectAthlete = (record: AthleteRecord) => {
    if (!isAdmin) return;
    setSelectedAthleteKey(record.key);
  };

  const isOfficialView = view === 'official' && isAdmin;

  return (
    <div
      className={`relative min-h-screen overflow-x-clip transition-colors duration-300 ${
        isOfficialView
          ? 'bg-gradient-to-b from-[#FFF6F6] via-[#FFFDFD] to-[#FFF4F4] text-[#3B0A0A]'
          : 'athletic-canvas text-[#0B1E3D]'
      }`}
    >
      {/* Abstract futuristic athletic geometric backdrop (Red & White for Official, Blue & White for Athlete) */}
      <svg
        aria-hidden="true"
        viewBox="0 0 1440 620"
        fill="none"
        className="pointer-events-none fixed inset-x-0 top-0 z-0 h-[560px] w-full opacity-80"
        preserveAspectRatio="xMidYMin slice"
      >
        <defs>
          <linearGradient id="sportArcA" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor={isOfficialView ? '#DC2626' : '#0A66FF'} stopOpacity="0.16" />
            <stop offset="60%" stopColor={isOfficialView ? '#FB7185' : '#00B2FF'} stopOpacity="0.06" />
            <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0" />
          </linearGradient>
          <linearGradient id="sportArcB" x1="1" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={isOfficialView ? '#991B1B' : '#0052CC'} stopOpacity="0.13" />
            <stop offset="100%" stopColor={isOfficialView ? '#F87171' : '#38BDF8'} stopOpacity="0" />
          </linearGradient>
          <linearGradient id="sportLine" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor={isOfficialView ? '#DC2626' : '#0A66FF'} stopOpacity="0" />
            <stop offset="50%" stopColor={isOfficialView ? '#DC2626' : '#0A66FF'} stopOpacity="0.22" />
            <stop offset="100%" stopColor={isOfficialView ? '#FB7185' : '#00B2FF'} stopOpacity="0" />
          </linearGradient>
        </defs>
        <path d="M980 -40 L1440 -40 L1440 410 L760 410 Z" fill="url(#sportArcA)" />
        <path d="M-80 120 L480 -40 L620 -40 L-80 280 Z" fill="url(#sportArcB)" />
        <path
          d="M840 -10 C1020 140 1200 180 1460 120"
          stroke="url(#sportLine)"
          strokeWidth="1.5"
        />
        <path
          d="M720 40 C980 210 1210 260 1460 220"
          stroke="url(#sportLine)"
          strokeWidth="1"
        />
        <path
          d="M-40 310 C260 220 510 340 810 290"
          stroke="url(#sportLine)"
          strokeWidth="1"
        />
        <circle
          cx="1320"
          cy="80"
          r="210"
          stroke={isOfficialView ? '#DC2626' : '#0A66FF'}
          strokeOpacity="0.07"
          strokeWidth="1"
        />
        <circle
          cx="1320"
          cy="80"
          r="145"
          stroke={isOfficialView ? '#EF4444' : '#00A3FF'}
          strokeOpacity="0.09"
          strokeWidth="1"
        />
      </svg>

      {/* Clean 3-zone sticky top bar */}
      <header
        className={`sticky top-0 z-30 border-b bg-white/90 backdrop-blur-md transition-colors ${
          isOfficialView ? 'border-[#F3D2D2]' : 'border-[#D5E3F7]'
        }`}
      >
        <div className="mx-auto flex h-16 max-w-[1320px] items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
          {/* Zone 1: Brand mark */}
          <button
            type="button"
            onClick={() => setView('ringkasan')}
            className="flex shrink-0 items-center gap-3 text-left whitespace-nowrap"
          >
            <img
              src="./assets/logo.png"
              alt="Logo PORWANAS XV Lampung 2027"
              className="h-9 w-9 shrink-0 rounded-md object-contain"
            />
            <span className="leading-tight">
              <span className="font-display block text-[15.5px] font-bold tracking-[-0.015em] text-[#0B1E3D]">
                PORWANAS XV
              </span>
              <span className="block text-[11px] font-semibold tracking-[0.04em] text-[#0A66FF] uppercase">
                Lampung 2027
              </span>
            </span>
          </button>

          {/* Zone 2: Concise single-line navigation */}
          <nav aria-label="Navigasi utama" className="hidden items-center gap-1 md:flex">
            {navItems.map((item) => {
              const active = view === item.id;
              const isOfficialTab = item.id === 'official';
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setView(item.id)}
                  className={`relative rounded-md px-3.5 py-2 text-[13.5px] font-semibold whitespace-nowrap shrink-0 transition-all ${
                    active
                      ? isOfficialTab
                        ? 'bg-[#FFF1F1] text-[#B91C1C]'
                        : 'bg-[#EBF3FF] text-[#004BD6]'
                      : isOfficialTab
                        ? 'text-[#6B4A4A] hover:bg-[#FFF5F5] hover:text-[#991B1B]'
                        : 'text-[#475D7A] hover:bg-[#F1F6FE] hover:text-[#0B1E3D]'
                  }`}
                >
                  {item.label}
                  {active && (
                    <span
                      className={`absolute right-3 bottom-0 left-3 h-[2px] rounded-full bg-gradient-to-r ${
                        isOfficialTab ? 'from-[#991B1B] to-[#FB7185]' : 'from-[#0052CC] to-[#00B2FF]'
                      }`}
                    />
                  )}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: Sync icon + Admin Login / Logout control */}
          <div className="flex shrink-0 items-center gap-2">
            <button
              type="button"
              disabled={isSyncing || (isAdmin && isOfficialSyncing)}
              onClick={() => {
                void refreshNow();
                if (isAdmin) void refreshOfficialsNow();
              }}
              aria-label={
                isSyncing || (isAdmin && isOfficialSyncing)
                  ? 'Sedang menyinkronkan data'
                  : 'Perbarui data sekarang'
              }
              title={
                isSyncing || (isAdmin && isOfficialSyncing)
                  ? 'Sedang menyinkronkan data...'
                  : 'Tersinkronisasi otomatis setiap 30 detik (klik untuk perbarui sekarang)'
              }
              className={`inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-md border transition-colors ${
                isSyncing || (isAdmin && isOfficialSyncing)
                  ? 'border-[#0A66FF] bg-[#EBF3FF] text-[#0A66FF]'
                  : 'border-[#CFE0FA] bg-white text-[#0052CC] hover:border-[#0A66FF] hover:bg-[#F1F6FE]'
              }`}
            >
              <RefreshCw
                className={`h-4 w-4 ${isSyncing || (isAdmin && isOfficialSyncing) ? 'animate-spin' : ''}`}
                strokeWidth={2.2}
              />
            </button>

            {isAdmin ? (
              <button
                type="button"
                onClick={handleLogout}
                title={`Masuk sebagai ${admin.email} — klik untuk keluar`}
                className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-md border border-[#BBD7FF] bg-[#EEF5FF] px-3 text-[12.5px] font-semibold whitespace-nowrap text-[#0046B8] transition-colors hover:border-[#DC2626]/40 hover:bg-[#FFF5F5] hover:text-[#DC2626]"
              >
                <ShieldCheck className="h-3.5 w-3.5 shrink-0" strokeWidth={2.2} />
                <span className="hidden sm:inline">Admin</span>
                <LogOut className="h-3.5 w-3.5 shrink-0" strokeWidth={2} />
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setLoginModalOpen(true)}
                className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-md bg-gradient-to-r from-[#0046B8] to-[#0A66FF] px-3 text-[12.5px] font-semibold whitespace-nowrap text-white shadow-sm shadow-[#0A66FF]/20 transition-opacity hover:opacity-95"
              >
                <Lock className="h-3.5 w-3.5 shrink-0" strokeWidth={2.2} />
                <span className="hidden sm:inline">Login Admin</span>
              </button>
            )}
          </div>
        </div>

        {/* Mobile navigation row */}
        <nav
          aria-label="Navigasi seluler"
          className="flex items-center gap-1 overflow-x-auto border-t border-[#E3ECFA] px-4 py-1.5 md:hidden"
        >
          {navItems.map((item) => {
            const active = view === item.id;
            const isOfficialTab = item.id === 'official';
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setView(item.id)}
                className={`rounded-md px-3 py-1.5 text-[13px] font-semibold whitespace-nowrap shrink-0 transition-colors ${
                  active
                    ? isOfficialTab
                      ? 'bg-[#FFF1F1] text-[#B91C1C]'
                      : 'bg-[#EBF3FF] text-[#004BD6]'
                    : isOfficialTab
                      ? 'text-[#6B4A4A] hover:text-[#991B1B]'
                      : 'text-[#475D7A] hover:text-[#0B1E3D]'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </nav>
      </header>

      {/* Main content container */}
      <main className="relative z-10 mx-auto max-w-[1320px] px-4 py-7 sm:px-6 lg:px-8">
        {/* Session expiry warning (last 60s before auto-logout) */}
        {isAdmin && idleWarningSeconds !== null && (
          <div className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[#F5C56A] bg-[#FFFBEB] px-4 py-3 text-[13px] text-[#92400E]">
            <div className="flex items-center gap-2">
              <Clock className="h-4 w-4 shrink-0 text-[#D97706]" />
              <span>
                Tidak ada aktivitas terdeteksi. Sesi admin akan berakhir otomatis dalam{' '}
                <strong className="font-mono tabular-nums">{idleWarningSeconds} detik</strong>.
              </span>
            </div>
            <button
              type="button"
              onClick={extendAdminSession}
              className="rounded-md bg-[#D97706] px-3 py-1 text-[12px] font-semibold text-white transition-colors hover:bg-[#B45309]"
            >
              Tetap Login
            </button>
          </div>
        )}

        {/* Auto-logout notice banner */}
        {!isAdmin && sessionNotice && (
          <div className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[#CFE0FA] bg-[#F1F6FE] px-4 py-3 text-[13px] text-[#0B3C91]">
            <div className="flex items-center gap-2">
              <Lock className="h-4 w-4 shrink-0 text-[#0A66FF]" />
              <span>
                {sessionNotice === 'idle'
                  ? 'Sesi admin berakhir otomatis karena tidak ada aktivitas selama 15 menit. Silakan login kembali.'
                  : 'Halaman dimuat ulang sehingga sesi admin diakhiri otomatis. Silakan login kembali.'}
              </span>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setSessionNotice(null);
                  setLoginModalOpen(true);
                }}
                className="rounded-md bg-[#0A66FF] px-3 py-1 text-[12px] font-semibold text-white transition-colors hover:bg-[#0052CC]"
              >
                Login Kembali
              </button>
              <button
                type="button"
                aria-label="Tutup pemberitahuan"
                onClick={() => setSessionNotice(null)}
                className="rounded p-1 hover:bg-[#DCEAFF]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>
        )}

        {/* Live update diff notification */}
        {lastDiff && (
          <div className="mb-5 flex items-center justify-between gap-4 rounded-lg border border-[#BBD7FF] bg-[#EEF5FF] px-4 py-3 text-[13px] text-[#0B3C91]">
            <div className="flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4 shrink-0 text-[#0A66FF]" />
              <span>
                Data spreadsheet diperbarui ({formatSyncClock(lastDiff.detectedAt)}):{' '}
                {lastDiff.added > 0 && <strong>+{lastDiff.added} baris baru</strong>}
                {lastDiff.added > 0 && (lastDiff.updated > 0 || lastDiff.removed > 0) && ', '}
                {lastDiff.updated > 0 && <strong>{lastDiff.updated} diubah</strong>}
                {lastDiff.updated > 0 && lastDiff.removed > 0 && ', '}
                {lastDiff.removed > 0 && <strong>{lastDiff.removed} dihapus</strong>}.
              </span>
            </div>
            <button
              type="button"
              aria-label="Tutup pemberitahuan"
              onClick={dismissDiff}
              className="rounded p-1 hover:bg-[#DCEAFF]"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        )}

        {/* Live update diff notification (Official, admin only) */}
        {isAdmin && officialLastDiff && (
          <div className="mb-5 flex items-center justify-between gap-4 rounded-lg border border-[#BBD7FF] bg-[#EEF5FF] px-4 py-3 text-[13px] text-[#0B3C91]">
            <div className="flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4 shrink-0 text-[#0A66FF]" />
              <span>
                Data Ofisial diperbarui ({formatSyncClock(officialLastDiff.detectedAt)}):{' '}
                {officialLastDiff.added > 0 && <strong>+{officialLastDiff.added} baris baru</strong>}
                {officialLastDiff.added > 0 &&
                  (officialLastDiff.updated > 0 || officialLastDiff.removed > 0) &&
                  ', '}
                {officialLastDiff.updated > 0 && <strong>{officialLastDiff.updated} diubah</strong>}
                {officialLastDiff.updated > 0 && officialLastDiff.removed > 0 && ', '}
                {officialLastDiff.removed > 0 && <strong>{officialLastDiff.removed} dihapus</strong>}.
              </span>
            </div>
            <button
              type="button"
              aria-label="Tutup pemberitahuan"
              onClick={dismissOfficialDiff}
              className="rounded p-1 hover:bg-[#DCEAFF]"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        )}

        {/* Sync error alert */}
        {error && (
          <div className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[#F1CACA] bg-[#FFF5F5] px-4 py-3 text-[13px] text-[#9B1C1C]">
            <div className="flex items-center gap-2">
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
            <button
              type="button"
              disabled={isSyncing}
              onClick={() => void refreshNow()}
              className="font-semibold underline hover:text-[#7F1D1D] disabled:opacity-60"
            >
              Coba lagi
            </button>
          </div>
        )}

        {isInitialLoading ? (
          <div className="space-y-6">
            <div className="h-24 w-full animate-pulse rounded-xl border border-[#D7E4F8] bg-white/80" />
            <div className="grid grid-cols-2 gap-px overflow-hidden rounded-xl border border-[#D7E4F8] bg-[#D7E4F8] sm:grid-cols-3 lg:grid-cols-6">
              {Array.from({ length: 6 }).map((_, i) => (
                <div key={i} className="h-24 animate-pulse bg-white p-5">
                  <div className="h-3 w-20 rounded bg-[#E4EEFC]" />
                  <div className="mt-3 h-7 w-16 rounded bg-[#E4EEFC]" />
                </div>
              ))}
            </div>
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
              <div className="h-80 animate-pulse rounded-xl border border-[#D7E4F8] bg-white/90" />
              <div className="h-80 animate-pulse rounded-xl border border-[#D7E4F8] bg-white/90" />
            </div>
          </div>
        ) : view === 'ringkasan' ? (
          <OverviewView
            isAdmin={isAdmin}
            stats={stats}
            provinceStats={provinceStats}
            caborStats={caborStats}
            records={records}
            sourceLabel={sourceLabel}
            lastSyncAt={lastSyncAt}
            onFilterByStatus={handleFilterByStatus}
            onFilterByProvince={handleFilterByProvince}
            onFilterByCabor={handleFilterByCabor}
            onNavigateView={(next) => setView(next)}
            onSelectAthlete={handleSelectAthlete}
          />
        ) : view === 'atlet' ? (
          <AthletesTableView
            isAdmin={isAdmin}
            records={records}
            provinces={provinceNames}
            cabors={caborNames}
            filter={filter}
            onChangeFilter={setFilter}
            onResetFilter={() => setFilter(INITIAL_FILTER)}
            onSelectAthlete={handleSelectAthlete}
          />
        ) : view === 'provinsi' ? (
          <ProvincesView
            provinceStats={provinceStats}
            onSelectProvince={handleFilterByProvince}
          />
        ) : view === 'official' && isAdmin ? (
          <OfficialsTableView
            records={officialRecords}
            stats={officialStats}
            isInitialLoading={isOfficialInitialLoading}
            isSyncing={isOfficialSyncing}
            error={officialError}
            lastSyncAt={officialLastSyncAt}
            filter={officialFilter}
            onChangeFilter={setOfficialFilter}
            onResetFilter={() => setOfficialFilter(INITIAL_OFFICIAL_FILTER)}
            onRefresh={() => void refreshOfficialsNow()}
            onSelectOfficial={(rec) => setSelectedOfficialKey(rec.key)}
          />
        ) : (
          <CaborView caborStats={caborStats} onSelectCabor={handleFilterByCabor} />
        )}
      </main>

      <footer className="relative z-10 mt-10 border-t border-[#D5E3F7] bg-white/80 backdrop-blur-sm">
        <div className="mx-auto flex max-w-[1320px] flex-col gap-2 px-4 py-4 text-[12px] text-[#475D7A] sm:flex-row sm:items-center sm:justify-between sm:px-6 lg:px-8">
          <span className="font-medium text-[#0B1E3D]">Data Atlet PORWANAS XV Lampung 2027</span>
          <span className="font-mono tabular-nums">
            {sourceLabel} · Cek terakhir {formatSyncClock(lastSyncAt)}
          </span>
        </div>
      </footer>

      {isAdmin && (
        <AthleteDetailDrawer
          record={selectedAthlete}
          relatedEntries={relatedEntries}
          onClose={() => setSelectedAthleteKey(null)}
          onSelectRelated={handleSelectAthlete}
        />
      )}

      {isAdmin && (
        <OfficialDetailDrawer
          record={selectedOfficial}
          onClose={() => setSelectedOfficialKey(null)}
        />
      )}

      <LoginModal
        isOpen={loginModalOpen}
        onClose={() => setLoginModalOpen(false)}
        onSuccess={handleLoginSuccess}
      />
    </div>
  );
}
