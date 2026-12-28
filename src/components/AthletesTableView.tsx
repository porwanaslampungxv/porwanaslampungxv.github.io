import { useEffect, useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  ChevronLeft,
  ChevronRight,
  Download,
  RotateCcw,
  Search,
  X,
} from 'lucide-react';
import {
  AthleteRecord,
  DashboardFilter,
  NormalizedStatus,
  SortDirection,
  SortField,
} from '../types';
import {
  buildExportCsv,
  formatCompactTimestamp,
  formatIndonesianNumber,
} from '../utils/csvParser';
import { StatusIndicator } from './StatusIndicator';

interface AthletesTableViewProps {
  isAdmin: boolean;
  records: AthleteRecord[];
  provinces: string[];
  cabors: string[];
  filter: DashboardFilter;
  onChangeFilter: (next: DashboardFilter) => void;
  onResetFilter: () => void;
  onSelectAthlete: (record: AthleteRecord) => void;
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

export function AthletesTableView({
  isAdmin,
  records,
  provinces,
  cabors,
  filter,
  onChangeFilter,
  onResetFilter,
  onSelectAthlete,
}: AthletesTableViewProps) {
  const [sortField, setSortField] = useState<SortField>('timestamp');
  const [sortDir, setSortDir] = useState<SortDirection>('desc');
  const [page, setPage] = useState<number>(1);
  const [pageSize, setPageSize] = useState<number>(25);

  const hasActiveFilter =
    filter.search.trim() !== '' ||
    filter.status !== 'Semua' ||
    filter.province !== '' ||
    filter.cabor !== '' ||
    filter.caborDetail !== '' ||
    filter.onlyIncompleteDocs;

  const filteredRecords = useMemo(() => {
    const q = filter.search.trim().toLowerCase();
    return records.filter((r) => {
      if (filter.status !== 'Semua' && r.status !== filter.status) return false;
      if (filter.province && r.province !== filter.province) return false;
      if (filter.cabor && r.caborMain !== filter.cabor) return false;
      if (filter.caborDetail && r.caborRaw !== filter.caborDetail) return false;
      if (isAdmin && filter.onlyIncompleteDocs && r.docsCount === 5) return false;
      if (q) {
        const hay = isAdmin
          ? `${r.name} ${r.email} ${r.idAtlet} ${r.province} ${r.caborRaw} ${r.notes}`.toLowerCase()
          : `${r.name} ${r.idAtlet} ${r.province} ${r.caborRaw}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [records, filter, isAdmin]);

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
        case 'cabor':
          cmp = a.caborRaw.localeCompare(b.caborRaw, 'id') || a.name.localeCompare(b.name, 'id');
          break;
        case 'status':
          cmp = STATUS_ORDER[a.status] - STATUS_ORDER[b.status] || a.name.localeCompare(b.name, 'id');
          break;
        case 'idAtlet':
          cmp = (a.idAtlet || 'ZZZ').localeCompare(b.idAtlet || 'ZZZ', 'id');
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

  const toggleSort = (field: SortField) => {
    if (sortField === field) {
      setSortDir((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortField(field);
      setSortDir(field === 'timestamp' ? 'desc' : 'asc');
    }
  };

  const renderSortIcon = (field: SortField) => {
    if (sortField !== field) return <ArrowUpDown className="h-3.5 w-3.5 text-[#8FA8CC]" />;
    return sortDir === 'asc' ? (
      <ArrowUp className="h-3.5 w-3.5 text-[#0052CC]" />
    ) : (
      <ArrowDown className="h-3.5 w-3.5 text-[#0052CC]" />
    );
  };

  const handleExport = () => {
    const csv = buildExportCsv(sortedRecords);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    const dateStamp = new Date().toISOString().slice(0, 10);
    link.download = `PORWANAS_XV_Lampung_2027_${dateStamp}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const startIndex = sortedRecords.length === 0 ? 0 : (page - 1) * pageSize + 1;
  const endIndex = Math.min(sortedRecords.length, page * pageSize);

  return (
    <div className="space-y-5">
      {/* Header row */}
      <div className="flex flex-col gap-3 border-b border-[#D5E3F7] pb-5 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="font-display text-[26px] leading-[1.2] font-bold tracking-[-0.02em] text-[#0B1E3D]">
            Data Atlet
          </h1>
          <p className="mt-1 text-[13.5px] text-[#475D7A]">
            Menampilkan{' '}
            <span className="font-mono font-semibold text-[#0052CC] tabular-nums">
              {formatIndonesianNumber(sortedRecords.length)}
            </span>{' '}
            dari{' '}
            <span className="font-mono tabular-nums">{formatIndonesianNumber(records.length)}</span>{' '}
            {isAdmin
              ? 'entri pendaftaran. Klik baris untuk melihat berkas lengkap.'
              : 'entri pendaftaran.'}
          </p>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          {hasActiveFilter && (
            <button
              type="button"
              onClick={onResetFilter}
              className="inline-flex items-center gap-1.5 rounded-md border border-[#CFE0FA] bg-white px-3 py-2 text-[12.5px] font-medium whitespace-nowrap text-[#475D7A] transition-colors hover:border-[#0052CC] hover:text-[#0052CC]"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Reset Filter
            </button>
          )}
          {isAdmin && (
            <button
              type="button"
              onClick={handleExport}
              disabled={sortedRecords.length === 0}
              className="inline-flex items-center gap-1.5 rounded-md bg-gradient-to-r from-[#0046B8] to-[#0A66FF] px-3.5 py-2 text-[12.5px] font-semibold whitespace-nowrap text-white shadow-sm shadow-[#0A66FF]/20 transition-opacity hover:opacity-95 disabled:opacity-50"
            >
              <Download className="h-3.5 w-3.5" />
              Ekspor CSV
            </button>
          )}
        </div>
      </div>

      {/* Filter toolbar */}
      <div className="sport-panel space-y-3 rounded-xl p-4">
        <div className="grid grid-cols-1 gap-3 md:grid-cols-[1fr_200px_190px]">
          <div className="relative">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#6B85A8]" />
            <input
              type="text"
              value={filter.search}
              onChange={(e) => onChangeFilter({ ...filter, search: e.target.value })}
              placeholder={
                isAdmin
                  ? 'Cari nama atlet, email, ID atlet, provinsi, cabor, atau keterangan...'
                  : 'Cari nama atlet, ID atlet, provinsi, atau cabor...'
              }
              className="w-full rounded-md border border-[#CFE0FA] bg-[#F6FAFF] py-2 pr-9 pl-9 text-[13.5px] text-[#0B1E3D] placeholder:text-[#7892B5] focus:border-[#0A66FF] focus:bg-white focus:outline-none"
            />
            {filter.search && (
              <button
                type="button"
                aria-label="Hapus pencarian"
                onClick={() => onChangeFilter({ ...filter, search: '' })}
                className="absolute top-1/2 right-2.5 -translate-y-1/2 rounded p-0.5 text-[#6B85A8] hover:text-[#0B1E3D]"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>

          <select
            aria-label="Filter provinsi"
            value={filter.province}
            onChange={(e) => onChangeFilter({ ...filter, province: e.target.value })}
            className="rounded-md border border-[#CFE0FA] bg-[#F6FAFF] px-3 py-2 text-[13.5px] text-[#0B1E3D] focus:border-[#0A66FF] focus:bg-white focus:outline-none"
          >
            <option value="">Semua Provinsi ({provinces.length})</option>
            {provinces.map((prov) => (
              <option key={prov} value={prov}>
                {prov}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter cabang olahraga"
            value={filter.cabor}
            onChange={(e) =>
              onChangeFilter({ ...filter, cabor: e.target.value, caborDetail: '' })
            }
            className="rounded-md border border-[#CFE0FA] bg-[#F6FAFF] px-3 py-2 text-[13.5px] text-[#0B1E3D] focus:border-[#0A66FF] focus:bg-white focus:outline-none"
          >
            <option value="">Semua Cabor ({cabors.length})</option>
            {cabors.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#E6EEF9] pt-3">
          <div className="flex flex-wrap items-center gap-1 rounded-md border border-[#D5E3F7] bg-[#F3F7FE] p-0.5 text-[12.5px]">
            {STATUS_OPTIONS.map((st) => {
              const active = filter.status === st;
              return (
                <button
                  key={st}
                  type="button"
                  onClick={() => onChangeFilter({ ...filter, status: st })}
                  className={`rounded px-2.5 py-1 font-medium whitespace-nowrap transition-colors ${
                    active
                      ? 'bg-white text-[#0052CC] shadow-xs'
                      : 'text-[#475D7A] hover:text-[#0B1E3D]'
                  }`}
                >
                  {st}
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-4 text-[12.5px] text-[#475D7A]">
            {filter.caborDetail && (
              <button
                type="button"
                onClick={() => onChangeFilter({ ...filter, caborDetail: '' })}
                className="inline-flex items-center gap-1.5 font-medium text-[#0052CC] hover:underline"
              >
                Nomor: {filter.caborDetail}
                <X className="h-3.5 w-3.5" />
              </button>
            )}
            {isAdmin && (
              <label className="inline-flex cursor-pointer items-center gap-2 select-none">
                <input
                  type="checkbox"
                  checked={filter.onlyIncompleteDocs}
                  onChange={(e) =>
                    onChangeFilter({ ...filter, onlyIncompleteDocs: e.target.checked })
                  }
                  className="h-3.5 w-3.5 rounded border-[#BFD5F5] accent-[#0A66FF]"
                />
                Hanya berkas belum lengkap (&lt;5)
              </label>
            )}
          </div>
        </div>
      </div>

      {/* Data table */}
      <div className="sport-panel overflow-hidden rounded-xl">
        <div className="data-scroll overflow-x-auto">
          <table className="w-full min-w-[960px] border-collapse text-left text-[13px]">
            <thead>
              <tr className="border-b border-[#D5E3F7] bg-[#F5F9FF] text-[12px] font-semibold text-[#475D7A]">
                <th className="py-2.5 pr-3 pl-4 whitespace-nowrap">
                  <button
                    type="button"
                    onClick={() => toggleSort('name')}
                    className="inline-flex items-center gap-1 hover:text-[#0B1E3D]"
                  >
                    Nama Atlet {renderSortIcon('name')}
                  </button>
                </th>
                <th className="px-3 py-2.5 whitespace-nowrap">
                  <button
                    type="button"
                    onClick={() => toggleSort('idAtlet')}
                    className="inline-flex items-center gap-1 hover:text-[#0B1E3D]"
                  >
                    ID Atlet {renderSortIcon('idAtlet')}
                  </button>
                </th>
                <th className="px-3 py-2.5 whitespace-nowrap">
                  <button
                    type="button"
                    onClick={() => toggleSort('province')}
                    className="inline-flex items-center gap-1 hover:text-[#0B1E3D]"
                  >
                    Provinsi {renderSortIcon('province')}
                  </button>
                </th>
                <th className="px-3 py-2.5 whitespace-nowrap">
                  <button
                    type="button"
                    onClick={() => toggleSort('cabor')}
                    className="inline-flex items-center gap-1 hover:text-[#0B1E3D]"
                  >
                    Cabang &amp; Nomor {renderSortIcon('cabor')}
                  </button>
                </th>
                {isAdmin && <th className="px-3 py-2.5 whitespace-nowrap">Tgl Lahir</th>}
                {isAdmin && <th className="px-3 py-2.5 text-right whitespace-nowrap">Berkas</th>}
                <th className="px-3 py-2.5 whitespace-nowrap">
                  <button
                    type="button"
                    onClick={() => toggleSort('status')}
                    className="inline-flex items-center gap-1 hover:text-[#0B1E3D]"
                  >
                    Status {renderSortIcon('status')}
                  </button>
                </th>
                <th className="py-2.5 pr-4 pl-3 whitespace-nowrap">
                  <button
                    type="button"
                    onClick={() => toggleSort('timestamp')}
                    className="inline-flex items-center gap-1 hover:text-[#0B1E3D]"
                  >
                    Waktu Entri {renderSortIcon('timestamp')}
                  </button>
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EDF3FC]">
              {pageRows.length === 0 ? (
                <tr>
                  <td colSpan={isAdmin ? 8 : 6} className="px-6 py-14 text-center">
                    <p className="text-[14px] font-semibold text-[#0B1E3D]">
                      Tidak ada data atlet yang cocok dengan filter
                    </p>
                    <p className="mt-1 text-[13px] text-[#475D7A]">
                      Ubah kata kunci pencarian atau reset filter untuk melihat seluruh pendaftaran.
                    </p>
                    {hasActiveFilter && (
                      <button
                        type="button"
                        onClick={onResetFilter}
                        className="mt-4 inline-flex items-center gap-1.5 rounded-md border border-[#CFE0FA] bg-white px-3.5 py-2 text-[13px] font-semibold text-[#0052CC] hover:border-[#0A66FF]"
                      >
                        <RotateCcw className="h-3.5 w-3.5" />
                        Tampilkan Semua Data
                      </button>
                    )}
                  </td>
                </tr>
              ) : (
                pageRows.map((row) => (
                  <tr
                    key={row.key}
                    onClick={isAdmin ? () => onSelectAthlete(row) : undefined}
                    className={
                      isAdmin
                        ? 'cursor-pointer transition-colors hover:bg-[#F1F6FE]'
                        : 'transition-colors hover:bg-[#F7FAFF]'
                    }
                  >
                    <td className="py-2.5 pr-3 pl-4">
                      <div className="font-semibold text-[#0B1E3D]">{row.name}</div>
                      {isAdmin && (
                        <div className="max-w-[200px] truncate text-[11.5px] text-[#5B7291]">
                          {row.email || '—'}
                        </div>
                      )}
                    </td>
                    <td className="px-3 py-2.5 font-mono text-[12px] whitespace-nowrap text-[#0052CC] tabular-nums">
                      {row.idAtlet || '—'}
                    </td>
                    <td className="px-3 py-2.5 whitespace-nowrap text-[#1F3554]">{row.province}</td>
                    <td className="max-w-[270px] px-3 py-2.5">
                      <div className="font-medium text-[#0B1E3D]">{row.caborMain}</div>
                      <div className="truncate text-[12px] text-[#475D7A]">{row.caborDetail}</div>
                    </td>
                    {isAdmin && (
                      <td className="px-3 py-2.5 font-mono text-[12px] whitespace-nowrap text-[#29405E] tabular-nums">
                        {row.birthDateDisplay}
                      </td>
                    )}
                    {isAdmin && (
                      <td
                        className={`px-3 py-2.5 text-right font-mono text-[12px] whitespace-nowrap tabular-nums ${
                          row.docsCount < 5 ? 'font-semibold text-[#D97706]' : 'text-[#29405E]'
                        }`}
                      >
                        {row.docsCount}/5
                      </td>
                    )}
                    <td className="px-3 py-2.5 whitespace-nowrap">
                      <StatusIndicator status={row.status} compact />
                    </td>
                    <td className="py-2.5 pr-4 pl-3 font-mono text-[12px] whitespace-nowrap text-[#475D7A] tabular-nums">
                      {formatCompactTimestamp(row.timestampRaw)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination bar */}
        <div className="flex flex-col gap-3 border-t border-[#D5E3F7] bg-[#F5F9FF] px-4 py-3 text-[12.5px] text-[#475D7A] sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-wrap items-center gap-3">
            <span className="tabular-nums">
              Baris <strong className="font-mono text-[#0B1E3D]">{formatIndonesianNumber(startIndex)}</strong>
              –<strong className="font-mono text-[#0B1E3D]">{formatIndonesianNumber(endIndex)}</strong> dari{' '}
              <strong className="font-mono text-[#0B1E3D]">
                {formatIndonesianNumber(sortedRecords.length)}
              </strong>
            </span>
            <label className="inline-flex items-center gap-1.5">
              <span>Per halaman:</span>
              <select
                value={pageSize}
                onChange={(e) => setPageSize(Number(e.target.value))}
                className="rounded border border-[#CFE0FA] bg-white px-2 py-0.5 font-mono text-[12px] text-[#0B1E3D] focus:border-[#0A66FF] focus:outline-none"
              >
                <option value={25}>25</option>
                <option value={50}>50</option>
                <option value={100}>100</option>
              </select>
            </label>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="inline-flex items-center gap-1 rounded border border-[#CFE0FA] bg-white px-2.5 py-1 font-medium text-[#0B1E3D] transition-colors hover:border-[#0A66FF] hover:text-[#0052CC] disabled:opacity-40"
            >
              <ChevronLeft className="h-3.5 w-3.5" />
              Sebelumnya
            </button>
            <span className="px-2 font-mono text-[12px] tabular-nums">
              {page} / {totalPages}
            </span>
            <button
              type="button"
              disabled={page >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              className="inline-flex items-center gap-1 rounded border border-[#CFE0FA] bg-white px-2.5 py-1 font-medium text-[#0B1E3D] transition-colors hover:border-[#0A66FF] hover:text-[#0052CC] disabled:opacity-40"
            >
              Berikutnya
              <ChevronRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
