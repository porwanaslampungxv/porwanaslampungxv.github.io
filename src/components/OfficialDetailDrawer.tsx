import { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Download,
  ExternalLink,
  FileText,
  FolderOpen,
  IdCard,
  Loader2,
  MessageCircle,
  ShieldCheck,
  X,
  XCircle,
} from 'lucide-react';
import { OfficialRecord } from '../types';
import { extractDriveFolderId, formatCompactTimestamp } from '../utils/csvParser';
import { buildWhatsappUrl } from '../utils/officialParser';
import { StatusIndicator } from './StatusIndicator';

interface OfficialDetailDrawerProps {
  record: OfficialRecord | null;
  onClose: () => void;
}

interface IdCardState {
  status: 'idle' | 'loading' | 'found' | 'not_found' | 'fallback';
  fileName?: string;
  viewUrl?: string;
  previewUrl?: string;
  downloadUrl?: string;
}

interface IdCardIndexFile {
  items?: Record<string, { fileId?: string; fileName?: string }>;
}

const DRIVE_FILE_ID_RE = /^[a-zA-Z0-9_-]{10,120}$/;
const idCardCache = new Map<string, IdCardState>();
let apiUnavailable =
  typeof window !== 'undefined' && window.location.hostname.toLowerCase().endsWith('.github.io');

function buildFoundState(fileId: string, fileName: string): IdCardState {
  return {
    status: 'found',
    fileName,
    viewUrl: `https://drive.google.com/file/d/${encodeURIComponent(fileId)}/view`,
    previewUrl: `https://drive.google.com/file/d/${encodeURIComponent(fileId)}/preview`,
    downloadUrl: `https://drive.google.com/uc?export=download&id=${encodeURIComponent(fileId)}`,
  };
}

export function OfficialDetailDrawer({ record, onClose }: OfficialDetailDrawerProps) {
  const [idCard, setIdCard] = useState<IdCardState>({ status: 'idle' });
  const [showPreview, setShowPreview] = useState(true);

  const folderId = record ? extractDriveFolderId(record.folderUrl) : null;
  const isVerified = record?.status === 'Terverifikasi';

  useEffect(() => {
    if (!record) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [record, onClose]);

  useEffect(() => {
    if (!record || !isVerified || !folderId) {
      setIdCard({ status: 'idle' });
      return;
    }

    const cached = idCardCache.get(folderId);
    if (cached) {
      setIdCard(cached);
      return;
    }

    let cancelled = false;
    setIdCard({ status: 'loading' });

    const runLookup = async () => {
      if (!apiUnavailable) {
        try {
          const res = await fetch(`/api/drive-idcard?folderId=${encodeURIComponent(folderId)}`, {
            cache: 'no-store',
          });
          if (!res.ok) throw new Error('api-unavailable');
          const contentType = res.headers.get('content-type') || '';
          if (!contentType.includes('application/json')) throw new Error('api-not-json');
          const data = (await res.json()) as {
            found?: boolean;
            fileName?: string;
            viewUrl?: string;
            previewUrl?: string;
            downloadUrl?: string;
          };
          if (cancelled) return;
          if (data.found && data.viewUrl && data.previewUrl) {
            const resolved: IdCardState = {
              status: 'found',
              fileName: data.fileName || `ID_CARD_${record.name}.pdf`,
              viewUrl: data.viewUrl,
              previewUrl: data.previewUrl,
              downloadUrl: data.downloadUrl,
            };
            idCardCache.set(folderId, resolved);
            setIdCard(resolved);
            return;
          }
          setIdCard({ status: 'not_found' });
          return;
        } catch {
          apiUnavailable = true;
        }
      }

      try {
        const res = await fetch(`./data/idcards.json?t=${Date.now()}`, { cache: 'no-store' });
        if (res.ok) {
          const data = (await res.json()) as IdCardIndexFile;
          const entry = data?.items?.[folderId];
          if (!cancelled && entry && typeof entry.fileId === 'string' && DRIVE_FILE_ID_RE.test(entry.fileId)) {
            const resolved = buildFoundState(
              entry.fileId,
              entry.fileName?.trim() || `ID_CARD_${record.name}.pdf`
            );
            idCardCache.set(folderId, resolved);
            setIdCard(resolved);
            return;
          }
        }
      } catch {
        // Fall through to embedded folder preview
      }

      if (!cancelled) {
        setIdCard({ status: 'fallback', fileName: `ID_CARD_${record.name}.pdf` });
      }
    };

    void runLookup();
    return () => {
      cancelled = true;
    };
  }, [record, isVerified, folderId]);

  if (!record) return null;

  const docsList = [
    { label: 'KTP', url: record.docs.ktp },
    { label: 'Surat Keterangan', url: record.docs.suratKeterangan },
    { label: 'Pas Foto', url: record.docs.foto },
  ];

  const waUrl = buildWhatsappUrl(record.whatsapp);
  const expectedIdCardName = `ID_CARD_${record.name}.pdf`;

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-[#0B1E3D]/35 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="official-drawer-title"
      onClick={onClose}
    >
      <div
        className="flex h-full w-full max-w-[540px] flex-col border-l border-[#F3D2D2] bg-white shadow-2xl shadow-[#3B0A0A]/20"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="relative flex items-start justify-between gap-4 border-b border-[#F3D2D2] bg-gradient-to-br from-[#FFFFFF] via-[#FFF9F9] to-[#FFF1F1] px-6 py-5">
          <div className="min-w-0">
            <div className="mb-1.5 flex flex-wrap items-center gap-x-2.5 gap-y-1">
              <StatusIndicator status={record.status} />
              {record.idOfficial && (
                <>
                  <span aria-hidden="true" className="text-[#E3A6A6]">
                    ·
                  </span>
                  <span className="font-mono text-[12.5px] font-semibold text-[#B91C1C]">
                    {record.idOfficial}
                  </span>
                </>
              )}
            </div>
            <h2
              id="official-drawer-title"
              className="font-display text-[21px] leading-[1.25] font-bold tracking-[-0.015em] text-[#3B0A0A]"
            >
              {record.name}
            </h2>
            <p className="mt-1 text-[13px] font-medium text-[#6B4A4A]">
              Ofisial · {record.province}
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
          <dl className="grid grid-cols-1 gap-x-4 gap-y-3.5 text-[13.5px] sm:grid-cols-2">
            <div className="sm:col-span-2">
              <dt className="text-[11.5px] font-medium text-[#5B7291]">Provinsi &amp; Baris</dt>
              <dd className="mt-0.5 font-medium text-[#0B1E3D]">
                {record.province} · Baris #{record.rowNumber}
              </dd>
            </div>
            <div>
              <dt className="text-[11.5px] font-medium text-[#5B7291]">Nomor WhatsApp</dt>
              <dd className="mt-0.5 font-mono text-[13px] text-[#0B1E3D] tabular-nums">
                {record.whatsapp ? (
                  waUrl ? (
                    <a
                      href={waUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 font-semibold text-[#059669] hover:underline"
                    >
                      <MessageCircle className="h-3.5 w-3.5" />
                      {record.whatsapp}
                    </a>
                  ) : (
                    record.whatsapp
                  )
                ) : (
                  '—'
                )}
              </dd>
            </div>
            <div>
              <dt className="text-[11.5px] font-medium text-[#5B7291]">Waktu Entri</dt>
              <dd className="mt-0.5 font-mono text-[13px] text-[#0B1E3D] tabular-nums">
                {formatCompactTimestamp(record.timestampRaw)}
              </dd>
            </div>
            <div className="sm:col-span-2">
              <dt className="text-[11.5px] font-medium text-[#5B7291]">Email Pendaftar</dt>
              <dd className="mt-0.5 break-all text-[#0B1E3D]">{record.email || '—'}</dd>
            </div>
          </dl>

          {/* ID Card section for verified officials */}
          {isVerified && folderId && (
            <div className="border-t border-[#E6EEF9] pt-5">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <h3 className="inline-flex items-center gap-1.5 text-[12.5px] font-semibold text-[#991B1B]">
                  <IdCard className="h-4 w-4 text-[#DC2626]" />
                  ID Card Ofisial (Terverifikasi)
                </h3>
                {(idCard.status === 'found' || idCard.status === 'fallback') && (
                  <button
                    type="button"
                    onClick={() => setShowPreview((p) => !p)}
                    className="text-[12px] font-semibold text-[#B91C1C] hover:underline"
                  >
                    {showPreview ? 'Sembunyikan pratinjau' : 'Tampilkan pratinjau'}
                  </button>
                )}
              </div>

              <div className="overflow-hidden rounded-lg border border-[#F3D2D2] bg-[#FFF8F8]">
                {idCard.status === 'loading' && (
                  <div className="flex items-center gap-2.5 px-4 py-3.5 text-[13px] text-[#475D7A]">
                    <Loader2 className="h-4 w-4 animate-spin text-[#0A66FF]" />
                    <span>Mencari file {expectedIdCardName} di folder Drive...</span>
                  </div>
                )}

                {idCard.status === 'found' && (
                  <>
                    <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
                      <div className="flex min-w-0 items-center gap-1.5 text-[13px] font-semibold text-[#0B1E3D]">
                        <CheckCircle2 className="h-4 w-4 shrink-0 text-[#059669]" />
                        <span className="truncate">{idCard.fileName}</span>
                      </div>
                      <div className="flex shrink-0 items-center gap-2">
                        {idCard.downloadUrl && (
                          <a
                            href={idCard.downloadUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 rounded border border-[#CFE0FA] bg-white px-2.5 py-1 text-[12px] font-semibold text-[#0B1E3D] hover:border-[#0A66FF] hover:text-[#0052CC]"
                          >
                            <Download className="h-3.5 w-3.5" />
                            Unduh
                          </a>
                        )}
                        <a
                          href={idCard.viewUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 rounded bg-[#0A66FF] px-2.5 py-1 text-[12px] font-semibold text-white hover:bg-[#0052CC]"
                        >
                          Buka PDF
                          <ExternalLink className="h-3 w-3" />
                        </a>
                      </div>
                    </div>
                    {showPreview && idCard.previewUrl && (
                      <div className="border-t border-[#D5E3F7] bg-white">
                        <iframe
                          src={idCard.previewUrl}
                          title={`Pratinjau ${idCard.fileName}`}
                          className="h-[340px] w-full border-0"
                          loading="lazy"
                        />
                      </div>
                    )}
                  </>
                )}

                {idCard.status === 'fallback' && (
                  <>
                    <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
                      <div className="min-w-0">
                        <div className="truncate text-[13px] font-semibold text-[#0B1E3D]">
                          {expectedIdCardName}
                        </div>
                        <p className="text-[11.5px] text-[#475D7A]">
                          Pilih file PDF ID Card dari daftar folder Drive di bawah
                        </p>
                      </div>
                      <a
                        href={record.folderUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex shrink-0 items-center gap-1 rounded bg-[#0A66FF] px-2.5 py-1 text-[12px] font-semibold text-white hover:bg-[#0052CC]"
                      >
                        Buka Folder
                        <ExternalLink className="h-3 w-3" />
                      </a>
                    </div>
                    {showPreview && (
                      <div className="border-t border-[#D5E3F7] bg-white">
                        <iframe
                          src={`https://drive.google.com/embeddedfolderview?id=${encodeURIComponent(folderId)}#list`}
                          title={`Isi folder Drive ${record.name}`}
                          className="h-[240px] w-full border-0"
                          loading="lazy"
                        />
                      </div>
                    )}
                  </>
                )}

                {idCard.status === 'not_found' && (
                  <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-[13px] text-[#475D7A]">
                    <span>
                      File <strong className="text-[#0B1E3D]">{expectedIdCardName}</strong> belum
                      ditemukan di folder Drive ini.
                    </span>
                    <a
                      href={record.folderUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex shrink-0 items-center gap-1 font-semibold text-[#0052CC] hover:underline"
                    >
                      Cek Folder
                      <ExternalLink className="h-3 w-3" />
                    </a>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Notes */}
          {record.notes && (
            <div className="border-t border-[#E6EEF9] pt-5">
              <h3 className="text-[12px] font-semibold text-[#475D7A]">Keterangan Verifikator</h3>
              <div className="mt-2 rounded-md border border-[#F1CACA] bg-[#FFF5F5] p-3.5 text-[13px] leading-relaxed whitespace-pre-line text-[#7F1D1D]">
                {record.notes}
              </div>
            </div>
          )}

          {/* Documents */}
          <div className="border-t border-[#E6EEF9] pt-5">
            <div className="mb-3 flex items-center justify-between">
              <h3 className="text-[12px] font-semibold text-[#475D7A]">Berkas Persyaratan</h3>
              <span className="font-mono text-[12px] font-semibold text-[#0052CC] tabular-nums">
                {record.docsCount}/3 terunggah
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
        </div>

        {/* Footer actions */}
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
                className="inline-flex flex-1 items-center justify-center gap-2 rounded-md bg-gradient-to-r from-[#991B1B] to-[#DC2626] px-3.5 py-2 text-[13px] font-semibold whitespace-nowrap text-white shadow-sm shadow-[#DC2626]/20 transition-opacity hover:opacity-95"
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
