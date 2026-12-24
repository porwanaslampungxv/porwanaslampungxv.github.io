import { useEffect } from 'react';
import {
  CheckCircle2,
  ExternalLink,
  FileText,
  FolderOpen,
  ShieldCheck,
  X,
  XCircle,
} from 'lucide-react';
import { AthleteRecord } from '../types';
import { formatCompactTimestamp } from '../utils/csvParser';
import { StatusIndicator } from './StatusIndicator';

interface AthleteDetailDrawerProps {
  record: AthleteRecord | null;
  relatedEntries: AthleteRecord[];
  onClose: () => void;
  onSelectRelated: (record: AthleteRecord) => void;
}

export function AthleteDetailDrawer({
  record,
  relatedEntries,
  onClose,
  onSelectRelated,
}: AthleteDetailDrawerProps) {
  useEffect(() => {
    if (!record) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [record, onClose]);

  if (!record) return null;

  const docsList = [
    { label: 'Kartu Pers', url: record.docs.kartuPers },
    { label: 'Kartu PWI (KTA)', url: record.docs.kartuPwi },
    { label: 'Sertifikat UKW', url: record.docs.ukw },
    { label: 'KTP', url: record.docs.ktp },
    { label: 'Pas Foto', url: record.docs.foto },
  ];

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-[#0B1E3D]/35 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="athlete-drawer-title"
      onClick={onClose}
    >
      <div
        className="flex h-full w-full max-w-[500px] flex-col border-l border-[#D5E3F7] bg-white shadow-2xl shadow-[#0B1E3D]/20"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="relative flex items-start justify-between gap-4 border-b border-[#D5E3F7] bg-gradient-to-br from-[#FFFFFF] via-[#F7FAFF] to-[#EBF3FF] px-6 py-5">
          <div className="min-w-0">
            <div className="mb-1.5 flex flex-wrap items-center gap-x-2.5 gap-y-1">
              <StatusIndicator status={record.status} />
              {record.idAtlet && (
                <>
                  <span aria-hidden="true" className="text-[#9AB7E4]">
                    ·
                  </span>
                  <span className="font-mono text-[12.5px] font-semibold text-[#0052CC]">
                    {record.idAtlet}
                  </span>
                </>
              )}
            </div>
            <h2
              id="athlete-drawer-title"
              className="font-display text-[21px] leading-[1.25] font-bold tracking-[-0.015em] text-[#0B1E3D]"
            >
              {record.name}
            </h2>
            <p className="mt-1 text-[13px] text-[#475D7A]">
              {record.province} · Baris #{record.rowNumber}
            </p>
          </div>
          <button
            type="button"
            aria-label="Tutup detail"
            onClick={onClose}
            className="rounded-md p-1.5 text-[#475D7A] transition-colors hover:bg-white/80 hover:text-[#0B1E3D]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Scrollable body */}
        <div className="data-scroll flex-1 space-y-6 overflow-y-auto px-6 py-5">
          {/* Core metadata */}
          <dl className="grid grid-cols-1 gap-x-4 gap-y-3.5 text-[13.5px] sm:grid-cols-2">
            <div className="sm:col-span-2">
              <dt className="text-[11.5px] font-medium text-[#5B7291]">Cabang &amp; Nomor</dt>
              <dd className="mt-0.5 font-semibold text-[#0B1E3D]">{record.caborRaw}</dd>
            </div>
            <div>
              <dt className="text-[11.5px] font-medium text-[#5B7291]">Tanggal Lahir</dt>
              <dd className="mt-0.5 font-mono text-[13px] text-[#0B1E3D] tabular-nums">
                {record.birthDateDisplay}
                {record.ageIn2027 !== null && (
                  <span className="ml-1.5 font-sans text-[12px] text-[#475D7A]">
                    ({record.ageIn2027} thn di 2027)
                  </span>
                )}
              </dd>
            </div>
            <div>
              <dt className="text-[11.5px] font-medium text-[#5B7291]">Cap Waktu Masuk</dt>
              <dd className="mt-0.5 font-mono text-[13px] text-[#0B1E3D] tabular-nums">
                {formatCompactTimestamp(record.timestampRaw)}
              </dd>
            </div>
            <div className="sm:col-span-2">
              <dt className="text-[11.5px] font-medium text-[#5B7291]">Email Pendaftar</dt>
              <dd className="mt-0.5 break-all text-[#0B1E3D]">{record.email || '—'}</dd>
            </div>
          </dl>

          {/* Verification notes (Keterangan) */}
          {record.notes && (
            <div className="border-t border-[#E6EEF9] pt-5">
              <h3 className="text-[12px] font-semibold text-[#475D7A]">Keterangan Verifikator</h3>
              <div className="mt-2 rounded-md border border-[#F1CACA] bg-[#FFF5F5] p-3.5 text-[13px] leading-relaxed whitespace-pre-line text-[#7F1D1D]">
                {record.notes}
              </div>
            </div>
          )}

          {/* Uploaded documents */}
          <div className="border-t border-[#E6EEF9] pt-5">
            <div className="mb-3 flex items-center justify-between">
              <h3 className="text-[12px] font-semibold text-[#475D7A]">Berkas Persyaratan</h3>
              <span className="font-mono text-[12px] font-semibold text-[#0052CC] tabular-nums">
                {record.docsCount}/5 terunggah
              </span>
            </div>

            <div className="divide-y divide-[#E6EEF9] overflow-hidden rounded-lg border border-[#D5E3F7]">
              {docsList.map((doc) => (
                <div
                  key={doc.label}
                  className="flex items-center justify-between gap-3 px-3.5 py-2.5 text-[13px]"
                >
                  <span className="inline-flex items-center gap-2 font-medium text-[#0B1E3D]">
                    <FileText className="h-4 w-4 text-[#6B85A8]" />
                    {doc.label}
                  </span>

                  {doc.url ? (
                    <a
                      href={doc.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 font-semibold text-[#0052CC] hover:underline"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5 text-[#059669]" />
                      Buka
                      <ExternalLink className="h-3 w-3" />
                    </a>
                  ) : (
                    <span className="inline-flex items-center gap-1 text-[12.5px] text-[#6B85A8]">
                      <XCircle className="h-3.5 w-3.5" />
                      Belum ada
                    </span>
                  )}
                </div>
              ))}
            </div>
          </div>

          {/* Multi-entry athlete history */}
          {relatedEntries.length > 0 && (
            <div className="border-t border-[#E6EEF9] pt-5">
              <h3 className="mb-2.5 text-[12px] font-semibold text-[#475D7A]">
                Nomor Lain yang Diikuti ({relatedEntries.length})
              </h3>
              <div className="divide-y divide-[#E6EEF9] rounded-lg border border-[#D5E3F7]">
                {relatedEntries.map((item) => (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() => onSelectRelated(item)}
                    className="flex w-full items-center justify-between gap-3 px-3.5 py-2.5 text-left text-[13px] transition-colors hover:bg-[#F1F6FE]"
                  >
                    <span className="min-w-0 truncate font-medium text-[#0B1E3D]">
                      {item.caborRaw}
                    </span>
                    <StatusIndicator status={item.status} compact />
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Footer quick external actions */}
        {(record.folderUrl || record.reviewUrl) && (
          <div className="flex flex-wrap items-center gap-2.5 border-t border-[#D5E3F7] bg-[#F5F9FF] px-6 py-4">
            {record.folderUrl && (
              <a
                href={record.folderUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex flex-1 items-center justify-center gap-2 rounded-md border border-[#CFE0FA] bg-white px-3.5 py-2 text-[13px] font-semibold whitespace-nowrap text-[#0B1E3D] transition-colors hover:border-[#0A66FF] hover:text-[#0052CC]"
              >
                <FolderOpen className="h-4 w-4" />
                Folder Drive
              </a>
            )}
            {record.reviewUrl && (
              <a
                href={record.reviewUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex flex-1 items-center justify-center gap-2 rounded-md bg-gradient-to-r from-[#0046B8] to-[#0A66FF] px-3.5 py-2 text-[13px] font-semibold whitespace-nowrap text-white shadow-sm shadow-[#0A66FF]/20 transition-opacity hover:opacity-95"
              >
                <ShieldCheck className="h-4 w-4" />
                Tinjau Admin
              </a>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
