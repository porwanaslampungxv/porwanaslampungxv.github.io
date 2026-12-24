import { useMemo, useState } from 'react';
import { ArrowRight, ArrowUpRight } from 'lucide-react';
import {
  AthleteRecord,
  CaborStat,
  NormalizedStatus,
  ProvinceStat,
  SummaryStats,
} from '../types';
import {
  formatCompactTimestamp,
  formatIndonesianNumber,
  formatSyncClock,
} from '../utils/csvParser';
import { StatusIndicator } from './StatusIndicator';

interface OverviewViewProps {
  isAdmin: boolean;
  stats: SummaryStats;
  provinceStats: ProvinceStat[];
  caborStats: CaborStat[];
  records: AthleteRecord[];
  sourceLabel: string;
  lastSyncAt: string | null;
  onFilterByStatus: (status: 'Semua' | NormalizedStatus) => void;
  onFilterByProvince: (province: string) => void;
  onFilterByCabor: (cabor: string) => void;
  onNavigateView: (view: 'atlet' | 'provinsi' | 'cabor') => void;
  onSelectAthlete: (record: AthleteRecord) => void;
}

export function OverviewView({
  isAdmin,
  stats,
  provinceStats,
  caborStats,
  records,
  sourceLabel,
  lastSyncAt,
  onFilterByStatus,
  onFilterByProvince,
  onFilterByCabor,
  onNavigateView,
  onSelectAthlete,
}: OverviewViewProps) {
  const [recentTab, setRecentTab] = useState<'terbaru' | 'ditolak' | 'terverifikasi'>('terbaru');

  const topProvinces = useMemo(() => provinceStats.slice(0, 10), [provinceStats]);
  const maxProvinceTotal = topProvinces[0]?.total || 1;
  const maxCaborTotal = caborStats[0]?.total || 1;

  const displayedRecent = useMemo(() => {
    const sorted = [...records].sort((a, b) => b.timestampMs - a.timestampMs || b.rowNumber - a.rowNumber);
    if (recentTab === 'ditolak') {
      return sorted.filter((r) => r.status === 'Ditolak').slice(0, 8);
    }
    if (recentTab === 'terverifikasi') {
      return sorted.filter((r) => r.status === 'Terverifikasi').slice(0, 8);
    }
    return sorted.slice(0, 8);
  }, [records, recentTab]);

  const docsCompletePct =
    stats.totalEntries > 0 ? Math.round((stats.completeDocsCount / stats.totalEntries) * 100) : 0;

  return (
    <div className="space-y-7">
      {/* Abstract futuristic athletic blue-and-white hero band */}
      <section className="sport-panel relative overflow-hidden rounded-xl px-6 py-7 sm:px-8">
        <svg
          aria-hidden="true"
          viewBox="0 0 600 180"
          fill="none"
          className="pointer-events-none absolute right-0 bottom-0 h-full w-auto opacity-95"
        >
          <defs>
            <linearGradient id="heroRibbon1" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#0A66FF" stopOpacity="0.18" />
              <stop offset="100%" stopColor="#00C2FF" stopOpacity="0.03" />
            </linearGradient>
            <linearGradient id="heroRibbon2" x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stopColor="#0046B8" stopOpacity="0.22" />
              <stop offset="100%" stopColor="#38BDF8" stopOpacity="0.02" />
            </linearGradient>
          </defs>
          <path d="M260 180 L410 0 L535 0 L385 180 Z" fill="url(#heroRibbon1)" />
          <path d="M405 180 L540 16 L600 16 L600 180 Z" fill="url(#heroRibbon2)" />
          <path d="M180 180 L330 0" stroke="#0A66FF" strokeOpacity="0.18" strokeWidth="1.5" />
          <path d="M210 180 L360 0" stroke="#00B2FF" strokeOpacity="0.25" strokeWidth="1" />
        </svg>

        <div className="relative z-10">
          <div className="mb-2 inline-block h-[3px] w-10 rounded-full bg-gradient-to-r from-[#0052CC] to-[#00C2FF]" />
          <h1 className="font-display text-[30px] leading-[1.12] font-bold tracking-[-0.025em] text-[#0B1E3D]">
            Rekap Pendaftaran Atlet
          </h1>
          <p className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-[13.5px] text-[#475D7A]">
            <span className="font-semibold text-[#0046B8]">{sourceLabel}</span>
            <span aria-hidden="true" className="text-[#9AB7E4]">
              ·
            </span>
            <span className="font-mono text-[12.5px] tabular-nums">
              {stats.latestEntryRaw
                ? `Entri terakhir ${formatCompactTimestamp(stats.latestEntryRaw)}`
                : 'Menunggu data'}
            </span>
            <span aria-hidden="true" className="text-[#9AB7E4]">
              ·
            </span>
            <span className="font-mono text-[12.5px] tabular-nums">
              Disinkronkan {formatSyncClock(lastSyncAt)}
            </span>
          </p>
        </div>
      </section>

      {/* Unboxed KPI strip with single cool-blue hairline dividers */}
      <section className="sport-panel grid grid-cols-2 divide-y divide-[#DCE8FA] overflow-hidden rounded-xl sm:grid-cols-3 lg:grid-cols-6 lg:divide-x lg:divide-y-0">
        <button
          type="button"
          onClick={() => onFilterByStatus('Semua')}
          className="group relative p-5 text-left transition-colors hover:bg-[#F3F8FF]"
        >
          <span className="absolute inset-x-0 top-0 h-[2px] scale-x-0 bg-gradient-to-r from-[#0052CC] to-[#00B2FF] transition-transform group-hover:scale-x-100" />
          <div className="text-[12px] font-semibold text-[#475D7A]">Total Pendaftaran</div>
          <div className="mt-2 font-mono text-[26px] leading-none font-semibold tracking-[-0.02em] text-[#0B1E3D] tabular-nums">
            {formatIndonesianNumber(stats.totalEntries)}
          </div>
          <div className="mt-2 text-[12px] font-medium text-[#0052CC] group-hover:underline">
            {isAdmin
              ? `${formatIndonesianNumber(stats.completeDocsCount)} berkas lengkap (${docsCompletePct}%)`
              : 'Seluruh entri terdaftar'}
          </div>
        </button>

        <button
          type="button"
          onClick={() => onFilterByStatus('Semua')}
          className="group relative border-l border-[#DCE8FA] p-5 text-left transition-colors hover:bg-[#F3F8FF] lg:border-l-0"
        >
          <span className="absolute inset-x-0 top-0 h-[2px] scale-x-0 bg-gradient-to-r from-[#0052CC] to-[#00B2FF] transition-transform group-hover:scale-x-100" />
          <div className="text-[12px] font-semibold text-[#475D7A]">Atlet Unik</div>
          <div className="mt-2 font-mono text-[26px] leading-none font-semibold tracking-[-0.02em] text-[#0052CC] tabular-nums">
            {formatIndonesianNumber(stats.uniqueAthletes)}
          </div>
          <div className="mt-2 text-[12px] text-[#475D7A]">
            {isAdmin
              ? `Dari ${formatIndonesianNumber(stats.uniqueEmails)} email pendaftar`
              : 'Terhitung unik per provinsi'}
          </div>
        </button>

        <button
          type="button"
          onClick={() => onFilterByStatus('Terverifikasi')}
          className="group relative p-5 text-left transition-colors hover:bg-[#F2FBF7] sm:border-l sm:border-[#DCE8FA] lg:border-l-0"
        >
          <span className="absolute inset-x-0 top-0 h-[2px] scale-x-0 bg-[#059669] transition-transform group-hover:scale-x-100" />
          <div className="text-[12px] font-semibold text-[#059669]">Terverifikasi</div>
          <div className="mt-2 font-mono text-[26px] leading-none font-semibold tracking-[-0.02em] text-[#059669] tabular-nums">
            {formatIndonesianNumber(stats.verified)}
          </div>
          <div className="mt-2 text-[12px] text-[#475D7A] group-hover:text-[#059669]">
            {stats.totalEntries > 0
              ? `${((stats.verified / stats.totalEntries) * 100).toFixed(1).replace('.', ',')}% dari total`
              : '0%'}
          </div>
        </button>

        <button
          type="button"
          onClick={() => onFilterByStatus('Pending')}
          className="group relative border-l border-[#DCE8FA] p-5 text-left transition-colors hover:bg-[#FFF9F0] sm:border-l-0 lg:border-l-0"
        >
          <span className="absolute inset-x-0 top-0 h-[2px] scale-x-0 bg-[#D97706] transition-transform group-hover:scale-x-100" />
          <div className="text-[12px] font-semibold text-[#D97706]">Pending</div>
          <div className="mt-2 font-mono text-[26px] leading-none font-semibold tracking-[-0.02em] text-[#D97706] tabular-nums">
            {formatIndonesianNumber(stats.pending)}
          </div>
          <div className="mt-2 text-[12px] text-[#475D7A] group-hover:text-[#D97706]">
            {stats.unreviewed > 0
              ? `+${formatIndonesianNumber(stats.unreviewed)} belum ditinjau`
              : 'Menunggu verifikasi'}
          </div>
        </button>

        <button
          type="button"
          onClick={() => onFilterByStatus('Ditolak')}
          className="group relative p-5 text-left transition-colors hover:bg-[#FFF5F5] sm:border-l sm:border-[#DCE8FA] lg:border-l-0"
        >
          <span className="absolute inset-x-0 top-0 h-[2px] scale-x-0 bg-[#DC2626] transition-transform group-hover:scale-x-100" />
          <div className="text-[12px] font-semibold text-[#DC2626]">Ditolak</div>
          <div className="mt-2 font-mono text-[26px] leading-none font-semibold tracking-[-0.02em] text-[#DC2626] tabular-nums">
            {formatIndonesianNumber(stats.rejected)}
          </div>
          <div className="mt-2 text-[12px] text-[#475D7A] group-hover:text-[#DC2626]">
            Perlu perbaikan berkas
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigateView('provinsi')}
          className="group relative border-l border-[#DCE8FA] p-5 text-left transition-colors hover:bg-[#F3F8FF] lg:border-l-0"
        >
          <span className="absolute inset-x-0 top-0 h-[2px] scale-x-0 bg-gradient-to-r from-[#0052CC] to-[#00B2FF] transition-transform group-hover:scale-x-100" />
          <div className="text-[12px] font-semibold text-[#475D7A]">Provinsi / Cabor</div>
          <div className="mt-2 font-mono text-[26px] leading-none font-semibold tracking-[-0.02em] text-[#0B1E3D] tabular-nums">
            {formatIndonesianNumber(stats.provincesCount)}
            <span className="mx-1 text-[18px] font-normal text-[#8EA6C9]">/</span>
            {formatIndonesianNumber(stats.sportsCount)}
          </div>
          <div className="mt-2 text-[12px] font-medium text-[#0052CC] group-hover:underline">
            Lihat sebaran kontingen
          </div>
        </button>
      </section>

      {/* Analytical breakdown: Cabor & Top 10 Provinces */}
      <section className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* Cabor distribution */}
        <div className="sport-panel rounded-xl p-6">
          <div className="mb-5 flex items-baseline justify-between gap-4 border-b border-[#E6EEF9] pb-3.5">
            <div>
              <h2 className="font-display text-[17px] font-bold tracking-[-0.01em] text-[#0B1E3D]">
                Sebaran per Cabang Olahraga
              </h2>
              <p className="mt-0.5 text-[12.5px] text-[#475D7A]">
                Klik cabor untuk menyaring tabel data atlet
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigateView('cabor')}
              className="inline-flex shrink-0 items-center gap-1 text-[12.5px] font-semibold whitespace-nowrap text-[#0052CC] hover:text-[#003DA1] hover:underline"
            >
              Semua cabor
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>

          <div className="space-y-2.5">
            {caborStats.map((item) => {
              const widthPct = Math.max(2, (item.total / maxCaborTotal) * 100);
              return (
                <button
                  key={item.cabor}
                  type="button"
                  onClick={() => onFilterByCabor(item.cabor)}
                  className="group grid w-full grid-cols-[120px_1fr_68px] items-center gap-3 rounded-md px-1.5 py-1 text-left transition-colors hover:bg-[#F1F6FE]"
                >
                  <span className="truncate text-[13px] font-medium text-[#0B1E3D] group-hover:text-[#0052CC]">
                    {item.cabor}
                  </span>
                  <div className="h-2.5 w-full overflow-hidden rounded-full bg-[#E8F0FC]">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-[#0046B8] via-[#0A66FF] to-[#00B8FF] transition-all duration-300"
                      style={{ width: `${widthPct}%` }}
                    />
                  </div>
                  <span className="text-right font-mono text-[12.5px] font-semibold text-[#0B1E3D] tabular-nums">
                    {formatIndonesianNumber(item.total)}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Top 10 Provinces */}
        <div className="sport-panel rounded-xl p-6">
          <div className="mb-5 flex items-baseline justify-between gap-4 border-b border-[#E6EEF9] pb-3.5">
            <div>
              <h2 className="font-display text-[17px] font-bold tracking-[-0.01em] text-[#0B1E3D]">
                10 Provinsi dengan Pendaftar Terbanyak
              </h2>
              <p className="mt-0.5 text-[12.5px] text-[#475D7A]">
                Menampilkan total entri beserta status verifikasi
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigateView('provinsi')}
              className="inline-flex shrink-0 items-center gap-1 text-[12.5px] font-semibold whitespace-nowrap text-[#0052CC] hover:text-[#003DA1] hover:underline"
            >
              Semua ({stats.provincesCount})
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>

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
                  onClick={() => onFilterByProvince(item.province)}
                  className="group grid w-full grid-cols-[150px_1fr_68px] items-center gap-3 rounded-md px-1.5 py-1 text-left transition-colors hover:bg-[#F1F6FE]"
                >
                  <span className="truncate text-[13px] font-medium text-[#0B1E3D] group-hover:text-[#0052CC]">
                    {item.province}
                  </span>
                  <div className="flex h-2.5 w-full overflow-hidden rounded-full bg-[#E8F0FC]">
                    <div
                      className="flex h-full overflow-hidden rounded-full transition-all duration-300"
                      style={{ width: `${totalWidth}%` }}
                    >
                      {verifiedShare > 0 && (
                        <div className="h-full bg-[#059669]" style={{ width: `${verifiedShare}%` }} />
                      )}
                      {rejectedShare > 0 && (
                        <div className="h-full bg-[#DC2626]" style={{ width: `${rejectedShare}%` }} />
                      )}
                      {pendingShare > 0 && (
                        <div
                          className="h-full bg-gradient-to-r from-[#0A66FF] to-[#38BDF8]"
                          style={{ width: `${pendingShare}%` }}
                        />
                      )}
                    </div>
                  </div>
                  <span className="text-right font-mono text-[12.5px] font-semibold text-[#0B1E3D] tabular-nums">
                    {formatIndonesianNumber(item.total)}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="mt-5 flex flex-wrap items-center gap-x-5 gap-y-2 border-t border-[#E6EEF9] pt-3 text-[12px] text-[#475D7A]">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-[#059669]" />
              Terverifikasi
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-[#0A66FF]" />
              Pending / Belum Ditinjau
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-[#DC2626]" />
              Ditolak
            </span>
          </div>
        </div>
      </section>

      {/* Recent / Attention table */}
      <section className="sport-panel overflow-hidden rounded-xl">
        <div className="flex flex-col gap-3 border-b border-[#E6EEF9] px-6 py-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-wrap items-center gap-5">
            <h2 className="font-display text-[17px] font-bold tracking-[-0.01em] text-[#0B1E3D]">
              Aktivitas Pendaftaran
            </h2>
            <div className="flex items-center gap-1 rounded-md border border-[#D5E3F7] bg-[#F3F7FE] p-0.5 text-[12.5px]">
              <button
                type="button"
                onClick={() => setRecentTab('terbaru')}
                className={`rounded px-2.5 py-1 font-medium whitespace-nowrap transition-colors ${
                  recentTab === 'terbaru'
                    ? 'bg-white text-[#0052CC] shadow-xs'
                    : 'text-[#475D7A] hover:text-[#0B1E3D]'
                }`}
              >
                Terbaru
              </button>
              <button
                type="button"
                onClick={() => setRecentTab('terverifikasi')}
                className={`rounded px-2.5 py-1 font-medium whitespace-nowrap transition-colors ${
                  recentTab === 'terverifikasi'
                    ? 'bg-white text-[#059669] shadow-xs'
                    : 'text-[#475D7A] hover:text-[#0B1E3D]'
                }`}
              >
                Terverifikasi ({formatIndonesianNumber(stats.verified)})
              </button>
              <button
                type="button"
                onClick={() => setRecentTab('ditolak')}
                className={`rounded px-2.5 py-1 font-medium whitespace-nowrap transition-colors ${
                  recentTab === 'ditolak'
                    ? 'bg-white text-[#DC2626] shadow-xs'
                    : 'text-[#475D7A] hover:text-[#0B1E3D]'
                }`}
              >
                Ditolak ({formatIndonesianNumber(stats.rejected)})
              </button>
            </div>
          </div>

          <button
            type="button"
            onClick={() => onNavigateView('atlet')}
            className="inline-flex shrink-0 items-center gap-1 self-start text-[12.5px] font-semibold whitespace-nowrap text-[#0052CC] hover:text-[#003DA1] hover:underline sm:self-auto"
          >
            Buka seluruh data ({formatIndonesianNumber(stats.totalEntries)})
            <ArrowUpRight className="h-3.5 w-3.5" />
          </button>
        </div>

        <div className="data-scroll overflow-x-auto">
          <table className="w-full border-collapse text-left text-[13.5px]">
            <thead>
              <tr className="border-b border-[#E3ECFA] bg-[#F6FAFF] text-[12px] font-semibold text-[#475D7A]">
                <th className="px-6 py-2.5 whitespace-nowrap">Cap Waktu</th>
                <th className="px-4 py-2.5 whitespace-nowrap">Nama Atlet</th>
                <th className="px-4 py-2.5 whitespace-nowrap">Provinsi</th>
                <th className="px-4 py-2.5 whitespace-nowrap">Cabor &amp; Nomor</th>
                {isAdmin && <th className="px-4 py-2.5 text-right whitespace-nowrap">Berkas</th>}
                <th className="px-6 py-2.5 whitespace-nowrap">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EDF3FC]">
              {displayedRecent.length === 0 ? (
                <tr>
                  <td
                    colSpan={isAdmin ? 6 : 5}
                    className="px-6 py-10 text-center text-[13.5px] text-[#475D7A]"
                  >
                    Belum ada data pada kategori ini.
                  </td>
                </tr>
              ) : (
                displayedRecent.map((row) => (
                  <tr
                    key={row.key}
                    onClick={isAdmin ? () => onSelectAthlete(row) : undefined}
                    className={
                      isAdmin
                        ? 'cursor-pointer transition-colors hover:bg-[#F1F6FE]'
                        : 'transition-colors hover:bg-[#F7FAFF]'
                    }
                  >
                    <td className="px-6 py-2.5 font-mono text-[12px] whitespace-nowrap text-[#475D7A] tabular-nums">
                      {formatCompactTimestamp(row.timestampRaw)}
                    </td>
                    <td className="px-4 py-2.5 font-semibold whitespace-nowrap text-[#0B1E3D]">
                      {row.name}
                      {row.idAtlet && (
                        <span className="ml-2 font-mono text-[11.5px] font-normal text-[#0052CC]">
                          {row.idAtlet}
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-2.5 whitespace-nowrap text-[#29405E]">{row.province}</td>
                    <td className="max-w-[280px] truncate px-4 py-2.5 text-[#29405E]">
                      <span className="font-medium text-[#0B1E3D]">{row.caborMain}</span>
                      {row.caborDetail && row.caborDetail !== row.caborMain && (
                        <span className="text-[#475D7A]"> · {row.caborDetail}</span>
                      )}
                    </td>
                    {isAdmin && (
                      <td className="px-4 py-2.5 text-right font-mono text-[12.5px] whitespace-nowrap text-[#29405E] tabular-nums">
                        {row.docsCount}/5
                      </td>
                    )}
                    <td className="px-6 py-2.5 whitespace-nowrap">
                      <StatusIndicator status={row.status} compact />
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
