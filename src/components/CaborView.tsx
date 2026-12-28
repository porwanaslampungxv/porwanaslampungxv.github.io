import { useState } from 'react';
import { ArrowRight, ChevronDown, ChevronUp } from 'lucide-react';
import { CaborStat } from '../types';
import { formatIndonesianNumber } from '../utils/csvParser';

interface CaborViewProps {
  caborStats: CaborStat[];
  onSelectCabor: (cabor: string, fullDetail?: string) => void;
}

export function CaborView({ caborStats, onSelectCabor }: CaborViewProps) {
  const [expanded, setExpanded] = useState<string | null>(caborStats[0]?.cabor || null);
  const maxTotal = caborStats[0]?.total || 1;

  return (
    <div className="space-y-5">
      <div className="border-b border-[#D5E3F7] pb-5">
        <h1 className="font-display text-[26px] leading-[1.2] font-bold tracking-[-0.02em] text-[#0B1E3D]">
          Cabang Olahraga &amp; Nomor
        </h1>
        <p className="mt-1 text-[13.5px] text-[#475D7A]">
          Rincian {formatIndonesianNumber(caborStats.length)} cabang olahraga. Buka baris untuk
          melihat pembagian nomor dan kategori usia.
        </p>
      </div>

      <div className="sport-panel divide-y divide-[#DCE8FA] overflow-hidden rounded-xl">
        {caborStats.map((item) => {
          const isOpen = expanded === item.cabor;
          const barWidth = Math.max(2, (item.total / maxTotal) * 100);

          return (
            <div key={item.cabor} className="bg-white/95">
              <div className="flex flex-col gap-3 px-5 py-4 transition-colors hover:bg-[#F3F8FF] md:flex-row md:items-center md:justify-between">
                <button
                  type="button"
                  onClick={() => setExpanded(isOpen ? null : item.cabor)}
                  className="flex flex-1 items-center gap-3 text-left"
                >
                  <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded border border-[#CFE0FA] bg-[#F5F9FF] text-[#0052CC]">
                    {isOpen ? (
                      <ChevronUp className="h-3.5 w-3.5" />
                    ) : (
                      <ChevronDown className="h-3.5 w-3.5" />
                    )}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-0.5">
                      <span className="font-display text-[16px] font-bold text-[#0B1E3D]">
                        {item.cabor}
                      </span>
                      <span className="text-[12.5px] text-[#475D7A]">
                        {formatIndonesianNumber(item.subCategories.length)} nomor ·{' '}
                        {formatIndonesianNumber(item.provincesCount)} provinsi
                      </span>
                    </div>
                    <div className="mt-2 h-1.5 max-w-[340px] overflow-hidden rounded-full bg-[#E8F0FC]">
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-[#0046B8] via-[#0A66FF] to-[#00B8FF]"
                        style={{ width: `${barWidth}%` }}
                      />
                    </div>
                  </div>
                </button>

                <div className="flex flex-wrap items-center gap-x-6 gap-y-2 pl-9 md:pl-0">
                  <div className="flex items-center gap-5 text-[12.5px] tabular-nums">
                    <div>
                      <span className="block text-[11px] text-[#5B7291]">Entri</span>
                      <span className="font-mono text-[14px] font-semibold text-[#0B1E3D]">
                        {formatIndonesianNumber(item.total)}
                      </span>
                    </div>
                    <div>
                      <span className="block text-[11px] text-[#5B7291]">Total Atlet</span>
                      <span className="font-mono text-[14px] font-medium text-[#0052CC]">
                        {formatIndonesianNumber(item.uniqueAthletes)}
                      </span>
                    </div>
                    <div>
                      <span className="block text-[11px] text-[#059669]">Verif</span>
                      <span className="font-mono text-[14px] text-[#059669]">
                        {item.verified > 0 ? formatIndonesianNumber(item.verified) : '—'}
                      </span>
                    </div>
                    <div>
                      <span className="block text-[11px] text-[#DC2626]">Tolak</span>
                      <span className="font-mono text-[14px] text-[#DC2626]">
                        {item.rejected > 0 ? formatIndonesianNumber(item.rejected) : '—'}
                      </span>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => onSelectCabor(item.cabor)}
                    className="inline-flex shrink-0 items-center gap-1 text-[12.5px] font-semibold whitespace-nowrap text-[#0052CC] hover:text-[#003DA1] hover:underline"
                  >
                    Lihat atlet
                    <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>

              {isOpen && (
                <div className="border-t border-[#E3ECFA] bg-[#F6FAFF] px-5 py-3 md:pl-14">
                  <div className="divide-y divide-[#E3ECFA]">
                    {item.subCategories.map((sub) => (
                      <button
                        key={sub.fullLabel}
                        type="button"
                        onClick={() => onSelectCabor(item.cabor, sub.fullLabel)}
                        className="group flex w-full items-center justify-between gap-4 py-2.5 text-left text-[13px] transition-colors hover:text-[#0052CC]"
                      >
                        <span className="min-w-0 truncate text-[#1F3554] group-hover:text-[#0052CC]">
                          {sub.detailLabel}
                        </span>
                        <span className="flex shrink-0 items-center gap-4 font-mono text-[12px] tabular-nums">
                          {sub.verified > 0 && (
                            <span className="text-[#059669]">{sub.verified} verif</span>
                          )}
                          {sub.rejected > 0 && (
                            <span className="text-[#DC2626]">{sub.rejected} tolak</span>
                          )}
                          <span className="w-12 text-right font-semibold text-[#0B1E3D]">
                            {formatIndonesianNumber(sub.total)}
                          </span>
                          <ArrowRight className="h-3.5 w-3.5 text-[#8FA8CC] group-hover:text-[#0052CC]" />
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
