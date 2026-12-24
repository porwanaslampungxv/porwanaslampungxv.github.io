import { CheckCircle2, Clock3, MinusCircle, XCircle } from 'lucide-react';
import { NormalizedStatus } from '../types';

interface StatusIndicatorProps {
  status: NormalizedStatus;
  compact?: boolean;
}

export function StatusIndicator({ status, compact = false }: StatusIndicatorProps) {
  const base = compact
    ? 'inline-flex items-center gap-1 text-[12px] font-semibold whitespace-nowrap'
    : 'inline-flex items-center gap-1.5 text-[13px] font-semibold whitespace-nowrap';

  if (status === 'Terverifikasi') {
    return (
      <span className={`${base} text-[#059669]`}>
        <CheckCircle2 className="h-3.5 w-3.5 shrink-0" strokeWidth={2.1} />
        Terverifikasi
      </span>
    );
  }
  if (status === 'Ditolak') {
    return (
      <span className={`${base} text-[#DC2626]`}>
        <XCircle className="h-3.5 w-3.5 shrink-0" strokeWidth={2.1} />
        Ditolak
      </span>
    );
  }
  if (status === 'Pending') {
    return (
      <span className={`${base} text-[#D97706]`}>
        <Clock3 className="h-3.5 w-3.5 shrink-0" strokeWidth={2.1} />
        Pending
      </span>
    );
  }
  return (
    <span className={`${base} text-[#526580]`}>
      <MinusCircle className="h-3.5 w-3.5 shrink-0" strokeWidth={2.1} />
      Belum Ditinjau
    </span>
  );
}
