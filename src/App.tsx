import { useMemo, useState } from 'react';
import { AlertCircle, CheckCircle2, RefreshCw, X } from 'lucide-react';
import { AthleteDetailDrawer } from './components/AthleteDetailDrawer';
import { AthletesTableView } from './components/AthletesTableView';
import { CaborView } from './components/CaborView';
import { OverviewView } from './components/OverviewView';
import { ProvincesView } from './components/ProvincesView';
import { SyncModal } from './components/SyncModal';
import { useSheetSync } from './hooks/useSheetSync';
import { AthleteRecord, DashboardFilter, NavView, NormalizedStatus } from './types';
import { formatSyncClock } from './utils/csvParser';
import {
  computeCaborStats,
  computeProvinceStats,
  computeSummaryStats,
} from './utils/dataStats';

const INITIAL_FILTER: DashboardFilter = {
  search: '',
  status: 'Semua',
  province: '',
  cabor: '',
  caborDetail: '',
  onlyIncompleteDocs: false,
};

const NAV_ITEMS: Array<{ id: NavView; label: string }> = [
  { id: 'ringkasan', label: 'Ringkasan' },
  { id: 'atlet', label: 'Data Atlet' },
  { id: 'provinsi', label: 'Provinsi' },
  { id: 'cabor', label: 'Cabor' },
];

export default function App() {
  const {
    config,
    records,
    isInitialLoading,
    isSyncing,
    error,
    lastSyncAt,
    lastDiff,
    sourceLabel,
    refreshNow,
    connectGoogleSheet,
    importLocalCsvFile,
    revertToBundledCsv,
    setIntervalSeconds,
    dismissDiff,
  } = useSheetSync();

  const [view, setView] = useState<NavView>('ringkasan');
  const [filter, setFilter] = useState<DashboardFilter>(INITIAL_FILTER);
  const [selectedAthleteKey, setSelectedAthleteKey] = useState<string | null>(null);
  const [syncModalOpen, setSyncModalOpen] = useState(false);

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
    setSelectedAthleteKey(record.key);
  };

  return (
    <div className="athletic-canvas relative min-h-screen overflow-x-clip text-[#0B1E3D]">
      {/* Abstract futuristic athletic blue & white geometric backdrop */}
      <svg
        aria-hidden="true"
        viewBox="0 0 1440 620"
        fill="none"
        className="pointer-events-none fixed inset-x-0 top-0 z-0 h-[560px] w-full opacity-80"
        preserveAspectRatio="xMidYMin slice"
      >
        <defs>
          <linearGradient id="sportArcA" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#0A66FF" stopOpacity="0.16" />
            <stop offset="60%" stopColor="#00B2FF" stopOpacity="0.06" />
            <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0" />
          </linearGradient>
          <linearGradient id="sportArcB" x1="1" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#0052CC" stopOpacity="0.13" />
            <stop offset="100%" stopColor="#38BDF8" stopOpacity="0" />
          </linearGradient>
          <linearGradient id="sportLine" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor="#0A66FF" stopOpacity="0" />
            <stop offset="50%" stopColor="#0A66FF" stopOpacity="0.22" />
            <stop offset="100%" stopColor="#00B2FF" stopOpacity="0" />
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
        <circle cx="1320" cy="80" r="210" stroke="#0A66FF" strokeOpacity="0.06" strokeWidth="1" />
        <circle cx="1320" cy="80" r="145" stroke="#00A3FF" strokeOpacity="0.08" strokeWidth="1" />
      </svg>

      {/* Clean 3-zone sticky top bar */}
      <header className="sticky top-0 z-30 border-b border-[#D5E3F7] bg-white/88 backdrop-blur-md">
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
            {NAV_ITEMS.map((item) => {
              const active = view === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setView(item.id)}
                  className={`relative rounded-md px-3.5 py-2 text-[13.5px] font-semibold whitespace-nowrap shrink-0 transition-all ${
                    active
                      ? 'bg-[#EBF3FF] text-[#004BD6]'
                      : 'text-[#475D7A] hover:bg-[#F1F6FE] hover:text-[#0B1E3D]'
                  }`}
                >
                  {item.label}
                  {active && (
                    <span className="absolute right-3 bottom-0 left-3 h-[2px] rounded-full bg-gradient-to-r from-[#0052CC] to-[#00B2FF]" />
                  )}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: Sync icon ONLY animates while syncing, stops when finished */}
          <button
            type="button"
            onClick={() => setSyncModalOpen(true)}
            aria-label={isSyncing ? 'Sedang menyinkronkan data' : 'Pengaturan sinkronisasi'}
            title={isSyncing ? 'Sedang menyinkronkan data...' : 'Sinkronisasi otomatis setiap 30 detik'}
            className={`inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-md border transition-colors ${
              isSyncing
                ? 'border-[#0A66FF] bg-[#EBF3FF] text-[#0A66FF]'
                : 'border-[#CFE0FA] bg-white text-[#0052CC] hover:border-[#0A66FF] hover:bg-[#F1F6FE]'
            }`}
          >
            <RefreshCw
              className={`h-4 w-4 ${isSyncing ? 'animate-spin' : ''}`}
              strokeWidth={2.2}
            />
          </button>
        </div>

        {/* Mobile navigation row */}
        <nav
          aria-label="Navigasi seluler"
          className="flex items-center gap-1 overflow-x-auto border-t border-[#E3ECFA] px-4 py-1.5 md:hidden"
        >
          {NAV_ITEMS.map((item) => {
            const active = view === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setView(item.id)}
                className={`rounded-md px-3 py-1.5 text-[13px] font-semibold whitespace-nowrap shrink-0 transition-colors ${
                  active
                    ? 'bg-[#EBF3FF] text-[#004BD6]'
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

        {/* Sync error alert */}
        {error && !syncModalOpen && (
          <div className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[#F1CACA] bg-[#FFF5F5] px-4 py-3 text-[13px] text-[#9B1C1C]">
            <div className="flex items-center gap-2">
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
            <button
              type="button"
              onClick={() => setSyncModalOpen(true)}
              className="font-semibold underline hover:text-[#7F1D1D]"
            >
              Atur sumber data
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
        ) : (
          <CaborView caborStats={caborStats} onSelectCabor={handleFilterByCabor} />
        )}
      </main>

      <footer className="relative z-10 mt-10 border-t border-[#D5E3F7] bg-white/80 backdrop-blur-sm">
        <div className="mx-auto flex max-w-[1320px] flex-col gap-2 px-4 py-4 text-[12px] text-[#475D7A] sm:flex-row sm:items-center sm:justify-between sm:px-6 lg:px-8">
          <span className="font-medium text-[#0B1E3D]">Data Atlet PORWANAS XV Lampung 2027</span>
          <span className="font-mono tabular-nums">
            Sumber: {config.sourceType === 'gsheet' ? 'Google Sheets Live' : sourceLabel} · Cek
            terakhir {formatSyncClock(lastSyncAt)}
          </span>
        </div>
      </footer>

      <AthleteDetailDrawer
        record={selectedAthlete}
        relatedEntries={relatedEntries}
        onClose={() => setSelectedAthleteKey(null)}
        onSelectRelated={handleSelectAthlete}
      />

      <SyncModal
        isOpen={syncModalOpen}
        config={config}
        sourceLabel={sourceLabel}
        totalRecords={records.length}
        lastSyncAt={lastSyncAt}
        isSyncing={isSyncing}
        error={error}
        onClose={() => setSyncModalOpen(false)}
        onRefreshNow={refreshNow}
        onConnectGoogleSheet={connectGoogleSheet}
        onImportCsvFile={importLocalCsvFile}
        onRevertLocal={revertToBundledCsv}
        onChangeInterval={setIntervalSeconds}
      />
    </div>
  );
}
