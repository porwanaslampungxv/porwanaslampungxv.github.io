import { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  ChevronLeft,
  ChevronRight,
  Download,
  RotateCcw,
  Search,
  Users,
  X,
} from 'lucide-react';
import {
  NormalizedStatus,
  OfficialFilter,
  OfficialRecord,
  OfficialSortField,
  OfficialSummaryStats,
  SortDirection,
} from '../types';
import {
  formatCompactTimestamp,
  formatIndonesianNumber,
  formatSyncClock,
} from '../utils/csvParser';
import { buildOfficialExportCsv, OFFICIAL_LABEL } from '../utils/officialParser';
import { StatusIndicator } from './StatusIndicator';

interface OfficialsTableViewProps {
  records: OfficialRecord[];
  stats: OfficialSummaryStats;
  isInitialLoading: boolean;
  isSyncing: boolean;
  error: string | null;
  lastSyncAt: string | null;
  filter: OfficialFilter;
  onChangeFilter: (next: OfficialFilter) => void;
  onResetFilter: () => void;
  onRefresh: () => void;
  onSelectOfficial: (record: OfficialRecord) => void;
}

const STATUS_OPTIONS: Array<'Semua' | NormalizedStatus> = [
  'Semua',
  'Terverifikasi',
  'Pending',
  'Ditolak',
  'Belum Ditinjau',
];

const STATUS_ORDER: Record<NormalizedStatus, number> = {
  Terverifikasi: 1,
  Pending: 2,
  'Belum Ditinjau': 3,
  Ditolak: 4,
};

export function OfficialsTableView({
  records,
  stats,
  isInitialLoading,
  isSyncing,
  error,
  lastSyncAt,
  filter,
  onChangeFilter,
  onResetFilter,
  onRefresh,
  onSelectOfficial,
}: OfficialsTableViewProps) {
  const [sortField, setSortField] = useState<OfficialSortField>('timestamp');
  const [sortDir, setSortDir] = useState<SortDirection>('desc');
  const [page, setPage] = useState<number>(1);
  const [pageSize, setPageSize] = useState<number>(25);

  const provinces = useMemo(() => {
    const set = new Set<string>();
    for (const r of records) {
      if (r.province) set.add(r.province);
    }
    return [...set].sort((a, b) => a.localeCompare(b, 'id'));
  }, [records]);

  const provinceStats = useMemo(() => {
    const map = new Map<
      string,
      { province: string; total: number; verified: number; pending: number; rejected: number }
    >();
    for (const r of records) {
      const key = r.province || 'Tidak Diketahui';
      let item = map.get(key);
      if (!item) {
        item = { province: key, total: 0, verified: 0, pending: 0, rejected: 0 };
        map.set(key, item);
      }
      item.total++;
      if (r.status === 'Terverifikasi') item.verified++;
      else if (r.status === 'Ditolak') item.rejected++;
      else item.pending++;
    }
    return [...map.values()].sort((a, b) => b.total - a.total || a.province.localeCompare(b.province, 'id'));
  }, [records]);

  const topProvinces = useMemo(() => provinceStats.slice(0, 10), [provinceStats]);
  const maxProvinceTotal = topProvinces[0]?.total || 1;

  const hasActiveFilter =
    filter.search.trim() !== '' ||
    filter.status !== 'Semua' ||
    filter.province !== '' ||
    filter.onlyIncompleteDocs;

  const filteredRecords = useMemo(() => {
    const q = filter.search.trim().toLowerCase();
    return records.filter((r) => {
      if (filter.status !== 'Semua' && r.status !== filter.status) return false;
      if (filter.province && r.province !== filter.province) return false;
      if (filter.onlyIncompleteDocs && r.docsCount === 3) return false;
      if (q) {
        const hay = `${r.name} ${r.email} ${r.whatsapp} ${r.idOfficial} ${r.province} ${r.notes}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [records, filter]);

  const sortedRecords = useMemo(() => {
    const copy = [...filteredRecords];
    copy.sort((a, b) => {
      let cmp = 0;
      switch (sortField) {
        case 'timestamp':
          cmp = a.timestampMs - b.timestampMs || a.rowNumber - b.rowNumber;
          break;
        case 'name':
          cmp = a.name.localeCompare(b.name, 'id');
          break;
        case 'province':
          cmp = a.province.localeCompare(b.province, 'id') || a.name.localeCompare(b.name, 'id');
          break;
        case 'status':
          cmp = STATUS_ORDER[a.status] - STATUS_ORDER[b.status] || a.name.localeCompare(b.name, 'id');
          break;
        case 'idOfficial':
          cmp = (a.idOfficial || 'ZZZ').localeCompare(b.idOfficial || 'ZZZ', 'id');
          break;
        case 'docs':
          cmp = a.docsCount - b.docsCount || a.name.localeCompare(b.name, 'id');
          break;
      }
      return sortDir === 'asc' ? cmp : -cmp;
    });
    return copy;
  }, [filteredRecords, sortField, sortDir]);

  const totalPages = Math.max(1, Math.ceil(sortedRecords.length / pageSize));

  useEffect(() => {
    setPage(1);
  }, [filter, pageSize, sortField, sortDir]);

  useEffect(() => {
    if (page > totalPages) setPage(totalPages);
  }, [page, totalPages]);

  const pageRows = useMemo(() => {
    const start = (page - 1) * pageSize;
    return sortedRecords.slice(start, start + pageSize);
  }, [sortedRecords, page, pageSize]);

  const toggleSort = (field: OfficialSortField) => {
    if (sortField === field) {
      setSortDir((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortField(field);
      setSortDir(field === 'timestamp' ? 'desc' : 'asc');
    }
  };

  const renderSortIcon = (field: OfficialSortField) => {
    if (sortField !== field) return <ArrowUpDown className="h-3.5 w-3.5 text-[#C89494]" />;
    return sortDir === 'asc' ? (
      <ArrowUp className="h-3.5 w-3.5 text-[#B91C1C]" />
    ) : (
      <ArrowDown className="h-3.5 w-3.5 text-[#B91C1C]" />
    );
  };

  const handleExport = () => {
    const csv = buildOfficialExportCsv(sortedRecords);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    const dateStamp = new Date().toISOString().slice(0, 10);
    link.download = `PORWANAS_XV_Data_Ofisial_${dateStamp}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const startIndex = sortedRecords.length === 0 ? 0 : (page - 1) * pageSize + 1;
  const endIndex = Math.min(sortedRecords.length, page * pageSize);

  return (
    <div className="space-y-7">
      {/* Abstract sporty Red & White hero band matching OverviewView */}
      <section className="relative overflow-hidden rounded-xl border border-[#F3D2D2] bg-gradient-to-br from-[#FFFFFF] via-[#FFF9F9] to-[#FFF1F1] px-6 py-7 shadow-[0_1px_2px_rgba(127,29,29,0.05),0_12px_28px_-18px_rgba(220,38,38,0.22)] sm:px-8">
        <svg
          aria-hidden="true"
          viewBox="0 0 600 180"
          fill="none"
          className="pointer-events-none absolute right-0 bottom-0 h-full w-auto opacity-95"
        >
          <defs>
            <linearGradient id="officialRibbon1" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#DC2626" stopOpacity="0.18" />
              <stop offset="100%" stopColor="#FB7185" stopOpacity="0.03" />
            </linearGradient>
            <linearGradient id="officialRibbon2" x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stopColor="#991B1B" stopOpacity="0.22" />
              <stop offset="100%" stopColor="#F87171" stopOpacity="0.02" />
            </linearGradient>
            <linearGradient id="officialArcLine" x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stopColor="#DC2626" stopOpacity="0" />
              <stop offset="50%" stopColor="#DC2626" stopOpacity="0.32" />
              <stop offset="100%" stopColor="#FB7185" stopOpacity="0" />
            </linearGradient>
          </defs>
          <path d="M250 180 L405 0 L535 0 L380 180 Z" fill="url(#officialRibbon1)" />
          <path d="M400 180 L535 16 L600 16 L600 180 Z" fill="url(#officialRibbon2)" />
          <path d="M175 180 L325 0" stroke="#DC2626" strokeOpacity="0.2" strokeWidth="1.5" />
          <path d="M205 180 L355 0" stroke="#EF4444" strokeOpacity="0.26" strokeWidth="1" />
          <path d="M280 160 C380 95 470 115 600 50" stroke="url(#officialArcLine)" strokeWidth="1.25" />
          <circle cx="520" cy="40" r="88" stroke="#DC2626" strokeOpacity="0.09" strokeWidth="1" />
        </svg>

        <div className="relative z-10 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <div className="mb-2 inline-block h-[3px] w-10 rounded-full bg-gradient-to-r from-[#991B1B] via-[#DC2626] to-[#FB7185]" />
            <h1 className="font-display text-[30px] leading-[1.12] font-bold tracking-[-0.025em] text-[#3B0A0A]">
              Rekap Pendaftaran Ofisial
            </h1>
            <p className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-[13.5px] text-[#6B4A4A]">
              <span className="font-semibold text-[#B91C1C]">{OFFICIAL_LABEL}</span>
              <span aria-hidden="true" className="text-[#E3A6A6]">
                ·
              </span>
              <span className="font-mono text-[12.5px] tabular-nums">
                {stats.latestEntryRaw && stats.latestEntryRaw !== '—'
                  ? `Entri terakhir ${formatCompactTimestamp(stats.latestEntryRaw)}`
                  : 'Menunggu data'}
              </span>
              <span aria-hidden="true" className="text-[#E3A6A6]">
                ·
              </span>
              <span className="font-mono text-[12.5px] tabular-nums">
                Disinkronkan {formatSyncClock(lastSyncAt)}
              </span>
            </p>
          </div>

          <button
            type="button"
            disabled={sortedRecords.length === 0}
            onClick={handleExport}
            className="inline-flex h-9 shrink-0 items-center justify-center gap-1.5 rounded-md bg-gradient-to-r from-[#991B1B] to-[#DC2626] px-4 text-[13px] font-semibold whitespace-nowrap text-white shadow-sm shadow-[#DC2626]/20 transition-opacity hover:opacity-95 disabled:opacity-45"
          >
            <Download className="h-3.5 w-3.5" />
            Ekspor CSV
          </button>
        </div>
      </section>

      {/* Sync error banner */}
      {error && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[#F1CACA] bg-[#FFF5F5] px-4 py-3 text-[13px] text-[#9B1C1C]">
          <div className="flex items-center gap-2">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
          <button
            type="button"
            disabled={isSyncing}
            onClick={onRefresh}
            className="font-semibold underline hover:text-[#7F1D1D] disabled:opacity-60"
          >
            Coba lagi
          </button>
        </div>
      )}

      {/* Unboxed KPI strip with crisp rose-white hairline dividers */}
      <section className="grid grid-cols-2 divide-y divide-[#F4DFDF] overflow-hidden rounded-xl border border-[#F3D2D2] bg-white shadow-[0_1px_2px_rgba(127,29,29,0.04),0_10px_24px_-18px_rgba(220,38,38,0.16)] sm:grid-cols-3 lg:grid-cols-5 lg:divide-x lg:divide-y-0">
        <button
          type="button"
          onClick={() => onChangeFilter({ ...filter, status: 'Semua' })}
          className="group relative p-5 text-left transition-colors hover:bg-[#FFF6F6]"
        >
          <span className="absolute inset-x-0 top-0 h-[2px] scale-x-0 bg-gradient-to-r from-[#991B1B] to-[#EF4444] transition-transform group-hover:scale-x-100" />
          <div className="text-[12px] font-semibold text-[#6B4A4A]">Total Entri</div>
          <div className="mt-2 font-mono text-[26px] leading-none font-semibold tracking-[-0.02em] text-[#B91C1C] tabular-nums">
            {formatIndonesianNumber(stats.totalOfficials)}
          </div>
          <div className="mt-2 text-[12px] font-medium text-[#B91C1C]/85 group-hover:underline">
            {stats.totalOfficials > 0
              ? `Dari ${formatIndonesianNumber(stats.uniqueEmails)} email pendaftar`
              : 'Belum ada entri masuk'}
          </div>
        </button>

        <button
          type="button"
          onClick={() => onChangeFilter({ ...filter, status: 'Terverifikasi' })}
          className="group relative border-l border-[#F4DFDF] p-5 text-left transition-colors hover:bg-[#F2FBF7] lg:border-l-0"
        >
          <span className="absolute inset-x-0 top-0 h-[2px] scale-x-0 bg-[#059669] transition-transform group-hover:scale-x-100" />
          <div className="text-[12px] font-semibold text-[#059669]">Terverifikasi</div>
          <div className="mt-2 font-mono text-[26px] leading-none font-semibold tracking-[-0.02em] text-[#059669] tabular-nums">
            {formatIndonesianNumber(stats.verified)}
          </div>
          <div className="mt-2 text-[12px] text-[#6B4A4A] group-hover:text-[#059669]">
            {stats.totalOfficials > 0
              ? `${((stats.verified / stats.totalOfficials) * 100).toFixed(1).replace('.', ',')}% dari total`
              : '0%'}
          </div>
        </button>

        <button
          type="button"
          onClick={() => onChangeFilter({ ...filter, status: 'Pending' })}
          className="group relative p-5 text-left transition-colors hover:bg-[#FFF9F0] sm:border-l sm:border-[#F4DFDF] lg:border-l-0"
        >
          <span className="absolute inset-x-0 top-0 h-[2px] scale-x-0 bg-[#D97706] transition-transform group-hover:scale-x-100" />
          <div className="text-[12px] font-semibold text-[#D97706]">Pending</div>
          <div className="mt-2 font-mono text-[26px] leading-none font-semibold tracking-[-0.02em] text-[#D97706] tabular-nums">
            {formatIndonesianNumber(stats.pending)}
          </div>
          <div className="mt-2 text-[12px] text-[#6B4A4A] group-hover:text-[#D97706]">
            {stats.unreviewed > 0
              ? `+${formatIndonesianNumber(stats.unreviewed)} belum ditinjau`
              : 'Menunggu verifikasi'}
          </div>
        </button>

        <button
          type="button"
          onClick={() => onChangeFilter({ ...filter, status: 'Ditolak' })}
          className="group relative border-l border-[#F4DFDF] p-5 text-left transition-colors hover:bg-[#FFF5F5] sm:border-l-0 lg:border-l-0"
        >
          <span className="absolute inset-x-0 top-0 h-[2px] scale-x-0 bg-[#DC2626] transition-transform group-hover:scale-x-100" />
          <div className="text-[12px] font-semibold text-[#DC2626]">Ditolak</div>
          <div className="mt-2 font-mono text-[26px] leading-none font-semibold tracking-[-0.02em] text-[#DC2626] tabular-nums">
            {formatIndonesianNumber(stats.rejected)}
          </div>
          <div className="mt-2 text-[12px] text-[#6B4A4A] group-hover:text-[#DC2626]">
            Perlu perbaikan berkas
          </div>
        </button>

        <div className="col-span-2 p-5 text-left sm:col-span-2 sm:border-l sm:border-[#F4DFDF] lg:col-span-1 lg:border-l-0">
          <div className="text-[12px] font-semibold text-[#6B4A4A]">Provinsi</div>
          <div className="mt-2 font-mono text-[26px] leading-none font-semibold tracking-[-0.02em] text-[#3B0A0A] tabular-nums">
            {formatIndonesianNumber(stats.provincesCount)}
          </div>
          <div className="mt-2 text-[12px] text-[#6B4A4A]">
            {stats.provincesCount > 0 ? 'Provinsi terdaftar' : 'Belum ada provinsi'}
          </div>
        </div>
      </section>

      {/* Provinces distribution panel (sporty Red & White) */}
      <section className="rounded-xl border border-[#F3D2D2] bg-white p-6 shadow-[0_1px_2px_rgba(127,29,29,0.04),0_10px_24px_-18px_rgba(220,38,38,0.14)]">
        <div className="mb-5 flex items-baseline justify-between gap-4 border-b border-[#F6E4E4] pb-3.5">
          <div>
            <h2 className="font-display text-[17px] font-bold tracking-[-0.01em] text-[#3B0A0A]">
              Sebaran Ofisial per Provinsi
            </h2>
            <p className="mt-0.5 text-[12.5px] text-[#6B4A4A]">
              Klik provinsi untuk menyaring tabel data ofisial
            </p>
          </div>
          <span className="font-mono text-[12.5px] font-semibold whitespace-nowrap text-[#B91C1C] tabular-nums">
            {formatIndonesianNumber(stats.provincesCount)} provinsi
          </span>
        </div>

        {topProvinces.length === 0 ? (
          <div className="flex h-[112px] items-center justify-center rounded-lg border border-dashed border-[#F0CECE] bg-[#FFF9F9] px-4 text-center text-[13px] text-[#805B5B]">
            Grafik sebaran provinsi akan terisi otomatis saat data ofisial masuk.
          </div>
        ) : (
            <>
              <div className="space-y-2.5">
                {topProvinces.map((item) => {
                  const totalWidth = Math.max(3, (item.total / maxProvinceTotal) * 100);
                  const verifiedShare = (item.verified / item.total) * 100;
                  const rejectedShare = (item.rejected / item.total) * 100;
                  const pendingShare = Math.max(0, 100 - verifiedShare - rejectedShare);
                  return (
                    <button
                      key={item.province}
                      type="button"
                      onClick={() => onChangeFilter({ ...filter, province: item.province })}
                      className="group grid w-full grid-cols-[150px_1fr_64px] items-center gap-3 rounded-md px-1.5 py-1 text-left transition-colors hover:bg-[#FFF5F5]"
                    >
                      <span className="truncate text-[13px] font-medium text-[#3B0A0A] group-hover:text-[#B91C1C]">
                        {item.province}
                      </span>
                      <div className="flex h-2.5 w-full overflow-hidden rounded-full bg-[#FCEAEA]">
                        <div
                          className="flex h-full overflow-hidden rounded-full transition-all duration-300"
                          style={{ width: `${totalWidth}%` }}
                        >
                          {verifiedShare > 0 && (
                            <div
                              className="h-full bg-[#059669]"
                              style={{ width: `${verifiedShare}%` }}
                            />
                          )}
                          {rejectedShare > 0 && (
                            <div
                              className="h-full bg-[#7F1D1D]"
                              style={{ width: `${rejectedShare}%` }}
                            />
                          )}
                          {pendingShare > 0 && (
                            <div
                              className="h-full bg-gradient-to-r from-[#DC2626] to-[#FB7185]"
                              style={{ width: `${pendingShare}%` }}
                            />
                          )}
                        </div>
                      </div>
                      <span className="text-right font-mono text-[12.5px] font-semibold text-[#3B0A0A] tabular-nums">
                        {formatIndonesianNumber(item.total)}
                      </span>
                    </button>
                  );
                })}
              </div>

              <div className="mt-5 flex flex-wrap items-center gap-x-5 gap-y-2 border-t border-[#F6E4E4] pt-3 text-[12px] text-[#6B4A4A]">
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2 w-2 rounded-full bg-[#059669]" />
                  Terverifikasi
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2 w-2 rounded-full bg-[#DC2626]" />
                  Pending / Belum Ditinjau
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2 w-2 rounded-full bg-[#7F1D1D]" />
                  Ditolak
                </span>
              </div>
            </>
        )}
      </section>

      {/* Filter & Data Official table panel */}
      <section className="overflow-hidden rounded-xl border border-[#F3D2D2] bg-white shadow-[0_1px_2px_rgba(127,29,29,0.04),0_10px_24px_-18px_rgba(220,38,38,0.14)]">
        <div className="border-b border-[#F6E4E4] bg-[#FFFBFB] p-4 sm:px-6">
          <div className="grid grid-cols-1 gap-3 md:grid-cols-12">
            <div className="relative md:col-span-5">
              <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#A87575]" />
              <input
                type="text"
                value={filter.search}
                onChange={(e) => onChangeFilter({ ...filter, search: e.target.value })}
                placeholder="Cari nama, email, WhatsApp, ID Ofisial, provinsi..."
                className="h-9.5 w-full rounded-md border border-[#ECCACA] bg-white pr-8 pl-9 text-[13.5px] text-[#3B0A0A] placeholder:text-[#A88282] focus:border-[#DC2626] focus:outline-none"
              />
              {filter.search && (
                <button
                  type="button"
                  aria-label="Hapus pencarian"
                  onClick={() => onChangeFilter({ ...filter, search: '' })}
                  className="absolute top-1/2 right-2.5 -translate-y-1/2 text-[#A87575] hover:text-[#3B0A0A]"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>

            <div className="md:col-span-3">
              <select
                aria-label="Filter status ofisial"
                value={filter.status}
                onChange={(e) =>
                  onChangeFilter({
                    ...filter,
                    status: e.target.value as 'Semua' | NormalizedStatus,
                  })
                }
                className="h-9.5 w-full rounded-md border border-[#ECCACA] bg-white px-3 text-[13.5px] text-[#3B0A0A] focus:border-[#DC2626] focus:outline-none"
              >
                {STATUS_OPTIONS.map((opt) => (
                  <option key={opt} value={opt}>
                    Status: {opt}
                  </option>
                ))}
              </select>
            </div>

            <div className="md:col-span-4">
              <select
                aria-label="Filter provinsi ofisial"
                value={filter.province}
                onChange={(e) => onChangeFilter({ ...filter, province: e.target.value })}
                className="h-9.5 w-full rounded-md border border-[#ECCACA] bg-white px-3 text-[13.5px] text-[#3B0A0A] focus:border-[#DC2626] focus:outline-none"
              >
                <option value="">Semua Provinsi ({provinces.length})</option>
                {provinces.map((p) => (
                  <option key={p} value={p}>
                    {p}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="mt-3 flex flex-wrap items-center justify-between gap-3 border-t border-[#F6E4E4] pt-3 text-[12.5px]">
            <label className="inline-flex cursor-pointer items-center gap-2 text-[#4A2F2F]">
              <input
                type="checkbox"
                checked={filter.onlyIncompleteDocs}
                onChange={(e) =>
                  onChangeFilter({ ...filter, onlyIncompleteDocs: e.target.checked })
                }
                className="h-3.5 w-3.5 rounded border-[#D8A5A5] text-[#DC2626] accent-[#DC2626] focus:ring-[#DC2626]"
              />
              Hanya berkas belum lengkap (&lt; 3/3)
            </label>

            <div className="flex items-center gap-3">
              <span className="text-[#6B4A4A] tabular-nums">
                Menampilkan{' '}
                <strong className="text-[#3B0A0A]">
                  {formatIndonesianNumber(sortedRecords.length)}
                </strong>{' '}
                dari {formatIndonesianNumber(records.length)} ofisial
              </span>
              {hasActiveFilter && (
                <button
                  type="button"
                  onClick={onResetFilter}
                  className="inline-flex items-center gap-1 font-semibold text-[#B91C1C] hover:underline"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  Reset
                </button>
              )}
            </div>
          </div>
        </div>

        {isInitialLoading ? (
          <div className="space-y-3 p-6">
            {Array.from({ length: 4 }).map((_, i) => (
              <div key={i} className="h-10 w-full animate-pulse rounded bg-[#FCEFEF]" />
            ))}
          </div>
        ) : records.length === 0 ? (
          <div className="flex flex-col items-center justify-center px-6 py-16 text-center">
            <span className="flex h-12 w-12 items-center justify-center rounded-xl bg-gradient-to-br from-[#FEE2E2] to-[#FFF1F1] text-[#DC2626]">
              <Users className="h-6 w-6" />
            </span>
            <h2 className="font-display mt-4 text-[18px] font-bold text-[#3B0A0A]">
              Belum Ada Data Ofisial
            </h2>
            <p className="mt-1.5 max-w-md text-[13.5px] leading-relaxed text-[#6B4A4A]">
              Spreadsheet Data Ofisial saat ini baru berisi baris header dan belum memiliki
              pendaftaran masuk. Data baru akan otomatis tampil di sini setiap 30 detik.
            </p>
          </div>
        ) : (
          <>
            <div className="data-scroll overflow-x-auto">
              <table className="w-full min-w-[860px] border-collapse text-left text-[13.5px]">
                <thead>
                  <tr className="border-b border-[#F3D2D2] bg-[#FFF5F5] text-[12px] font-semibold text-[#6B4A4A]">
                    <th className="py-2.5 pr-3 pl-6 whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => toggleSort('idOfficial')}
                        className="inline-flex items-center gap-1 hover:text-[#3B0A0A]"
                      >
                        ID Ofisial {renderSortIcon('idOfficial')}
                      </button>
                    </th>
                    <th className="px-3 py-2.5 whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => toggleSort('name')}
                        className="inline-flex items-center gap-1 hover:text-[#3B0A0A]"
                      >
                        Nama Lengkap {renderSortIcon('name')}
                      </button>
                    </th>
                    <th className="px-3 py-2.5 whitespace-nowrap">WhatsApp</th>
                    <th className="px-3 py-2.5 whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => toggleSort('province')}
                        className="inline-flex items-center gap-1 hover:text-[#3B0A0A]"
                      >
                        Provinsi {renderSortIcon('province')}
                      </button>
                    </th>
                    <th className="px-3 py-2.5 text-center whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => toggleSort('docs')}
                        className="inline-flex items-center gap-1 hover:text-[#3B0A0A]"
                      >
                        Berkas {renderSortIcon('docs')}
                      </button>
                    </th>
                    <th className="px-3 py-2.5 whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => toggleSort('status')}
                        className="inline-flex items-center gap-1 hover:text-[#3B0A0A]"
                      >
                        Status {renderSortIcon('status')}
                      </button>
                    </th>
                    <th className="py-2.5 pr-6 pl-3 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => toggleSort('timestamp')}
                        className="inline-flex items-center gap-1 hover:text-[#3B0A0A]"
                      >
                        Waktu Entri {renderSortIcon('timestamp')}
                      </button>
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F7E8E8]">
                  {pageRows.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="px-6 py-12 text-center text-[#6B4A4A]">
                        Tidak ada data ofisial yang cocok dengan filter pencarian.
                      </td>
                    </tr>
                  ) : (
                    pageRows.map((row) => (
                      <tr
                        key={row.key}
                        onClick={() => onSelectOfficial(row)}
                        className="cursor-pointer transition-colors hover:bg-[#FFF5F5]"
                      >
                        <td className="py-3 pr-3 pl-6 font-mono text-[12.5px] font-semibold whitespace-nowrap text-[#B91C1C]">
                          {row.idOfficial || '—'}
                        </td>
                        <td className="px-3 py-3">
                          <div className="font-semibold text-[#3B0A0A]">{row.name}</div>
                          {row.email && (
                            <div className="max-w-[260px] truncate text-[12px] text-[#805B5B]">
                              {row.email}
                            </div>
                          )}
                        </td>
                        <td className="px-3 py-3 font-mono text-[12.5px] whitespace-nowrap text-[#4A2F2F] tabular-nums">
                          {row.whatsapp || '—'}
                        </td>
                        <td className="px-3 py-3 text-[#4A2F2F]">{row.province}</td>
                        <td className="px-3 py-3 text-center">
                          <span
                            className={`font-mono text-[12.5px] font-semibold tabular-nums ${
                              row.docsCount === 3 ? 'text-[#059669]' : 'text-[#D97706]'
                            }`}
                          >
                            {row.docsCount}/3
                          </span>
                        </td>
                        <td className="px-3 py-3 whitespace-nowrap">
                          <StatusIndicator status={row.status} compact />
                        </td>
                        <td className="py-3 pr-6 pl-3 text-right font-mono text-[12.5px] whitespace-nowrap text-[#6B4A4A] tabular-nums">
                          {formatCompactTimestamp(row.timestampRaw)}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>

            {/* Pagination */}
            <div className="flex flex-col gap-3 border-t border-[#F3D2D2] bg-[#FFFBFB] px-6 py-3 text-[12.5px] text-[#6B4A4A] sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-center gap-2">
                <span className="tabular-nums">
                  {startIndex}–{endIndex} dari {formatIndonesianNumber(sortedRecords.length)}
                </span>
                <select
                  aria-label="Jumlah baris per halaman"
                  value={pageSize}
                  onChange={(e) => setPageSize(Number(e.target.value))}
                  className="rounded border border-[#ECCACA] bg-white px-2 py-1 text-[12px] text-[#3B0A0A]"
                >
                  {[25, 50, 100].map((size) => (
                    <option key={size} value={size}>
                      {size} / hal
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="inline-flex h-8 w-8 items-center justify-center rounded border border-[#ECCACA] bg-white text-[#3B0A0A] hover:border-[#DC2626] disabled:opacity-40"
                >
                  <ChevronLeft className="h-4 w-4" />
                </button>
                <span className="min-w-[82px] text-center font-mono text-[12px] tabular-nums">
                  Hal {page} / {totalPages}
                </span>
                <button
                  type="button"
                  disabled={page >= totalPages}
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  className="inline-flex h-8 w-8 items-center justify-center rounded border border-[#ECCACA] bg-white text-[#3B0A0A] hover:border-[#DC2626] disabled:opacity-40"
                >
                  <ChevronRight className="h-4 w-4" />
                </button>
              </div>
            </div>
          </>
        )}
      </section>
    </div>
  );
}
