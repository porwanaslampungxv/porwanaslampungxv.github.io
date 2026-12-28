import { useMemo, useState } from 'react';
import { ArrowRight, Search } from 'lucide-react';
import { ProvinceStat } from '../types';
import { formatIndonesianNumber } from '../utils/csvParser';

interface ProvincesViewProps {
  provinceStats: ProvinceStat[];
  onSelectProvince: (province: string) => void;
}

export function ProvincesView({ provinceStats, onSelectProvince }: ProvincesViewProps) {
  const [query, setQuery] = useState('');

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return provinceStats;
    return provinceStats.filter((p) => p.province.toLowerCase().includes(q));
  }, [provinceStats, query]);

  const maxTotal = provinceStats[0]?.total || 1;

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 border-b border-[#D5E3F7] pb-5 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="font-display text-[26px] leading-[1.2] font-bold tracking-[-0.02em] text-[#0B1E3D]">
            Rekap per Provinsi
          </h1>
          <p className="mt-1 text-[13.5px] text-[#475D7A]">
            Daftar lengkap {formatIndonesianNumber(provinceStats.length)} kontingen provinsi. Klik
            baris provinsi untuk menelusuri atletnya.
          </p>
        </div>

        <div className="relative w-full sm:w-64">
          <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#6B85A8]" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Cari provinsi..."
            className="w-full rounded-md border border-[#CFE0FA] bg-white py-2 pr-3 pl-9 text-[13.5px] text-[#0B1E3D] placeholder:text-[#7892B5] focus:border-[#0A66FF] focus:outline-none"
          />
        </div>
      </div>

      <div className="sport-panel overflow-hidden rounded-xl">
        <div className="data-scroll overflow-x-auto">
          <table className="w-full min-w-[760px] border-collapse text-left text-[13.5px]">
            <thead>
              <tr className="border-b border-[#D5E3F7] bg-[#F5F9FF] text-[12px] font-semibold text-[#475D7A]">
                <th className="py-2.5 pr-3 pl-5 text-right whitespace-nowrap">#</th>
                <th className="px-3 py-2.5 whitespace-nowrap">Provinsi</th>
                <th className="w-[220px] px-3 py-2.5 whitespace-nowrap">Proporsi</th>
                <th className="px-3 py-2.5 text-right whitespace-nowrap">Total Entri</th>
                <th className="px-3 py-2.5 text-right whitespace-nowrap">Total Atlet</th>
                <th className="px-3 py-2.5 text-right whitespace-nowrap">Cabor</th>
                <th className="px-3 py-2.5 text-right whitespace-nowrap text-[#059669]">
                  Terverifikasi
                </th>
                <th className="px-3 py-2.5 text-right whitespace-nowrap text-[#D97706]">Pending</th>
                <th className="px-3 py-2.5 text-right whitespace-nowrap text-[#DC2626]">Ditolak</th>
                <th className="py-2.5 pr-5 pl-3 text-right whitespace-nowrap" />
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EDF3FC]">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={10} className="px-6 py-10 text-center text-[#475D7A]">
                    Provinsi &ldquo;{query}&rdquo; tidak ditemukan.
                  </td>
                </tr>
              ) : (
                filtered.map((p, idx) => (
                  <tr
                    key={p.province}
                    onClick={() => onSelectProvince(p.province)}
                    className="group cursor-pointer transition-colors hover:bg-[#F1F6FE]"
                  >
                    <td className="py-3 pr-3 pl-5 text-right font-mono text-[12px] text-[#6B85A8] tabular-nums">
                      {idx + 1}
                    </td>
                    <td className="px-3 py-3 font-semibold whitespace-nowrap text-[#0B1E3D] group-hover:text-[#0052CC]">
                      {p.province}
                    </td>
                    <td className="px-3 py-3">
                      <div className="flex items-center gap-2.5">
                        <div className="h-2 flex-1 overflow-hidden rounded-full bg-[#E8F0FC]">
                          <div
                            className="h-full rounded-full bg-gradient-to-r from-[#0046B8] via-[#0A66FF] to-[#00B8FF]"
                            style={{ width: `${Math.max(2, (p.total / maxTotal) * 100)}%` }}
                          />
                        </div>
                        <span className="w-11 text-right font-mono text-[12px] text-[#475D7A] tabular-nums">
                          {p.sharePercent.toFixed(1).replace('.', ',')}%
                        </span>
                      </div>
                    </td>
                    <td className="px-3 py-3 text-right font-mono font-semibold text-[#0B1E3D] tabular-nums">
                      {formatIndonesianNumber(p.total)}
                    </td>
                    <td className="px-3 py-3 text-right font-mono font-medium text-[#0052CC] tabular-nums">
                      {formatIndonesianNumber(p.uniqueAthletes)}
                    </td>
                    <td className="px-3 py-3 text-right font-mono text-[#29405E] tabular-nums">
                      {formatIndonesianNumber(p.sportsCount)}
                    </td>
                    <td className="px-3 py-3 text-right font-mono text-[#059669] tabular-nums">
                      {p.verified > 0 ? formatIndonesianNumber(p.verified) : '—'}
                    </td>
                    <td className="px-3 py-3 text-right font-mono text-[#D97706] tabular-nums">
                      {formatIndonesianNumber(p.pending + p.unreviewed)}
                    </td>
                    <td className="px-3 py-3 text-right font-mono text-[#DC2626] tabular-nums">
                      {p.rejected > 0 ? formatIndonesianNumber(p.rejected) : '—'}
                    </td>
                    <td className="py-3 pr-5 pl-3 text-right text-[#8FA8CC] group-hover:text-[#0052CC]">
                      <ArrowRight className="inline h-4 w-4" />
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
