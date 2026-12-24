import { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Download,
  ExternalLink,
  FileText,
  FolderOpen,
  IdCard,
  Loader2,
  ShieldCheck,
  X,
  XCircle,
} from 'lucide-react';
import { AthleteRecord } from '../types';
import { extractDriveFolderId, formatCompactTimestamp } from '../utils/csvParser';
import { StatusIndicator } from './StatusIndicator';

interface AthleteDetailDrawerProps {
  record: AthleteRecord | null;
  relatedEntries: AthleteRecord[];
  onClose: () => void;
  onSelectRelated: (record: AthleteRecord) => void;
}

interface IdCardState {
  status: 'idle' | 'loading' | 'found' | 'not_found' | 'fallback';
  fileName?: string;
  viewUrl?: string;
  previewUrl?: string;
  downloadUrl?: string;
}

interface IdCardIndexFile {
  updatedAt?: string;
  items?: Record<string, { fileId?: string; fileName?: string }>;
}

const DRIVE_FILE_ID_RE = /^[a-zA-Z0-9_-]{10,120}$/;
const idCardCache = new Map<string, IdCardState>();
let apiUnavailable =
  typeof window !== 'undefined' && window.location.hostname.toLowerCase().endsWith('.github.io');
let staticIndexCache: Record<string, { fileId?: string; fileName?: string }> | null = null;
let staticIndexPromise: Promise<Record<string, { fileId?: string; fileName?: string }>> | null = null;

function buildFoundIdCardState(fileId: string, fileName: string): IdCardState {
  return {
    status: 'found',
    fileName,
    viewUrl: `https://drive.google.com/file/d/${encodeURIComponent(fileId)}/view`,
    previewUrl: `https://drive.google.com/file/d/${encodeURIComponent(fileId)}/preview`,
    downloadUrl: `https://drive.google.com/uc?export=download&id=${encodeURIComponent(fileId)}`,
  };
}

async function fetchStaticIdCardIndex(
  forceRefresh = false
): Promise<Record<string, { fileId?: string; fileName?: string }>> {
  if (!forceRefresh && staticIndexCache) return staticIndexCache;
  if (!forceRefresh && staticIndexPromise) return staticIndexPromise;

  const url = forceRefresh ? `./data/idcards.json?t=${Date.now()}` : './data/idcards.json';
  const req = fetch(url, { cache: forceRefresh ? 'no-store' : 'default' })
    .then(async (res) => {
      if (!res.ok) return {};
      const data = (await res.json()) as IdCardIndexFile;
      const items = data && typeof data.items === 'object' && data.items ? data.items : {};
      staticIndexCache = items;
      return items;
    })
    .catch(() => ({}))
    .finally(() => {
      if (!forceRefresh) staticIndexPromise = null;
    });

  if (!forceRefresh) staticIndexPromise = req;
  return req;
}

export function AthleteDetailDrawer({
  record,
  relatedEntries,
  onClose,
  onSelectRelated,
}: AthleteDetailDrawerProps) {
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

    const resolveFromStaticIndex = async (): Promise<boolean> => {
      let items = await fetchStaticIdCardIndex(false);
      let entry = items[folderId];
      if (!entry) {
        // Re-fetch once without cache in case a scheduled GitHub Actions build just updated idcards.json
        items = await fetchStaticIdCardIndex(true);
        entry = items[folderId];
      }
      if (cancelled) return true;
      if (entry && typeof entry.fileId === 'string' && DRIVE_FILE_ID_RE.test(entry.fileId)) {
        const resolved = buildFoundIdCardState(
          entry.fileId,
          entry.fileName?.trim() || `ID_CARD_${record.name}.pdf`
        );
        idCardCache.set(folderId, resolved);
        setIdCard(resolved);
        return true;
      }
      return false;
    };

    const runLookup = async () => {
      if (!apiUnavailable) {
        try {
          const res = await fetch(`/api/drive-idcard?folderId=${encodeURIComponent(folderId)}`, {
            cache: 'no-store',
          });
          if (!res.ok) {
            throw new Error('api-unavailable');
          }
          const contentType = res.headers.get('content-type') || '';
          if (!contentType.includes('application/json')) {
            throw new Error('api-not-json');
          }
          const data = (await res.json()) as {
            found?: boolean;
            fileId?: string;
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

      const foundInStatic = await resolveFromStaticIndex();
      if (!cancelled && !foundInStatic) {
        setIdCard({
          status: 'fallback',
          fileName: `ID_CARD_${record.name}.pdf`,
        });
      }
    };

    void runLookup();

    return () => {
      cancelled = true;
    };
  }, [record, isVerified, folderId]);

  if (!record) return null;

  const docsList = [
    { label: 'Kartu Pers', url: record.docs.kartuPers },
    { label: 'Kartu PWI (KTA)', url: record.docs.kartuPwi },
    { label: 'Sertifikat UKW', url: record.docs.ukw },
    { label: 'KTP', url: record.docs.ktp },
    { label: 'Pas Foto', url: record.docs.foto },
  ];

  const expectedIdCardName = `ID_CARD_${record.name}.pdf`;

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-[#0B1E3D]/35 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="athlete-drawer-title"
      onClick={onClose}
    >
      <div
        className="flex h-full w-full max-w-[540px] flex-col border-l border-[#D5E3F7] bg-white shadow-2xl shadow-[#0B1E3D]/20"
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
            <div className="mt-1.5">
              <p className="text-[11px] font-medium text-[#5B7291]">Cabang &amp; Nomor</p>
              <p className="text-[13px] font-semibold text-[#0B1E3D]">{record.caborRaw}</p>
            </div>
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
              <dt className="text-[11.5px] font-medium text-[#5B7291]">Provinsi &amp; Baris</dt>
              <dd className="mt-0.5 font-medium text-[#0B1E3D]">
                {record.province} · Baris #{record.rowNumber}
              </dd>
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

          {/* ID Card section for verified athletes */}
          {isVerified && folderId && (
            <div className="border-t border-[#E6EEF9] pt-5">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <h3 className="inline-flex items-center gap-1.5 text-[12.5px] font-semibold text-[#0046B8]">
                  <IdCard className="h-4 w-4 text-[#0A66FF]" />
                  ID Card Atlet (Terverifikasi)
                </h3>
                {(idCard.status === 'found' || idCard.status === 'fallback') && (
                  <button
                    type="button"
                    onClick={() => setShowPreview((p) => !p)}
                    className="text-[12px] font-semibold text-[#0052CC] hover:underline"
                  >
                    {showPreview ? 'Sembunyikan pratinjau' : 'Tampilkan pratinjau'}
                  </button>
                )}
              </div>

              <div className="overflow-hidden rounded-lg border border-[#CFE0FA] bg-[#F5F9FF]">
                {idCard.status === 'loading' && (
                  <div className="flex items-center gap-2.5 px-4 py-3.5 text-[13px] text-[#475D7A]">
                    <Loader2 className="h-4 w-4 animate-spin text-[#0A66FF]" />
                    <span>Mencari file {expectedIdCardName} di folder Drive...</span>
                  </div>
                )}

                {idCard.status === 'found' && (
                  <>
                    <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 text-[13px] font-semibold text-[#0B1E3D]">
                          <CheckCircle2 className="h-4 w-4 shrink-0 text-[#059669]" />
                          <span className="truncate">{idCard.fileName}</span>
                        </div>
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
