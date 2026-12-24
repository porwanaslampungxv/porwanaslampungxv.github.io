import React, { useEffect, useRef, useState } from 'react';
import {
  CheckCircle2,
  Link2,
  RefreshCw,
  RotateCcw,
  Upload,
  X,
} from 'lucide-react';
import { SyncConfig } from '../types';
import { formatIndonesianNumber, formatSyncClock } from '../utils/csvParser';

interface SyncModalProps {
  isOpen: boolean;
  config: SyncConfig;
  sourceLabel: string;
  totalRecords: number;
  lastSyncAt: string | null;
  isSyncing: boolean;
  error: string | null;
  onClose: () => void;
  onRefreshNow: () => Promise<void>;
  onConnectGoogleSheet: (url: string) => Promise<{ ok: boolean; error?: string }>;
  onImportCsvFile: (file: File) => Promise<{ ok: boolean; error?: string }>;
  onRevertLocal: () => Promise<void>;
  onChangeInterval: (seconds: number) => void;
}

const INTERVAL_OPTIONS = [
  { value: 10, label: 'Setiap 10 detik' },
  { value: 30, label: 'Setiap 30 detik' },
  { value: 60, label: 'Setiap 1 menit' },
  { value: 300, label: 'Setiap 5 menit' },
  { value: 0, label: 'Manual saja' },
];

export function SyncModal({
  isOpen,
  config,
  sourceLabel,
  totalRecords,
  lastSyncAt,
  isSyncing,
  error,
  onClose,
  onRefreshNow,
  onConnectGoogleSheet,
  onImportCsvFile,
  onRevertLocal,
  onChangeInterval,
}: SyncModalProps) {
  const [urlInput, setUrlInput] = useState(config.sheetUrl);
  const [formError, setFormError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (isOpen) {
      setUrlInput(config.sheetUrl);
      setFormError(null);
      setSuccessMsg(null);
    }
  }, [isOpen, config.sheetUrl]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const handleSubmitUrl = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setSuccessMsg(null);
    const res = await onConnectGoogleSheet(urlInput);
    if (res.ok) {
      setSuccessMsg('Berhasil terhubung ke Google Sheets. Data akan tersinkronisasi otomatis setiap 30 detik.');
    } else if (res.error) {
      setFormError(res.error);
    }
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setFormError(null);
    setSuccessMsg(null);
    const res = await onImportCsvFile(file);
    if (res.ok) {
      setSuccessMsg(`File "${file.name}" berhasil dimuat.`);
    } else if (res.error) {
      setFormError(res.error);
    }
    e.target.value = '';
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#0B1E3D]/40 p-4 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="sync-modal-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-[560px] overflow-hidden rounded-xl border border-[#D5E3F7] bg-white shadow-2xl shadow-[#0B1E3D]/20"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-4 border-b border-[#D5E3F7] bg-gradient-to-r from-[#FFFFFF] to-[#F1F6FE] px-6 py-4">
          <div>
            <h2 id="sync-modal-title" className="font-display text-[19px] font-bold text-[#0B1E3D]">
              Sumber Data &amp; Sinkronisasi
            </h2>
            <p className="mt-0.5 text-[13px] text-[#475D7A]">
              Sinkronisasi berjalan otomatis setiap 30 detik saat aplikasi dibuka.
            </p>
          </div>
          <button
            type="button"
            aria-label="Tutup"
            onClick={onClose}
            className="rounded-md p-1.5 text-[#475D7A] hover:bg-white hover:text-[#0B1E3D]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="data-scroll max-h-[75vh] space-y-6 overflow-y-auto px-6 py-5">
          {/* Active source summary */}
          <div className="flex flex-col gap-3 rounded-lg border border-[#D5E3F7] bg-[#F5F9FF] p-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="min-w-0">
              <div className="text-[11.5px] font-medium text-[#5B7291]">Sumber Aktif</div>
              <div className="mt-0.5 truncate text-[13.5px] font-semibold text-[#0B1E3D]">
                {sourceLabel}
              </div>
              <div className="mt-1 font-mono text-[12px] text-[#475D7A] tabular-nums">
                {formatIndonesianNumber(totalRecords)} baris · Terakhir dicek{' '}
                {formatSyncClock(lastSyncAt)}
              </div>
            </div>

            <div className="flex shrink-0 items-center gap-2">
              {config.sourceType !== 'local' && (
                <button
                  type="button"
                  onClick={() => void onRevertLocal()}
                  className="inline-flex items-center gap-1.5 rounded-md border border-[#CFE0FA] bg-white px-3 py-1.5 text-[12.5px] font-medium whitespace-nowrap text-[#475D7A] hover:border-[#0A66FF] hover:text-[#0052CC]"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  Bawaan
                </button>
              )}
              {config.sourceType !== 'upload' && (
                <button
                  type="button"
                  disabled={isSyncing}
                  onClick={() => void onRefreshNow()}
                  className="inline-flex items-center gap-1.5 rounded-md border border-[#0A66FF] bg-white px-3 py-1.5 text-[12.5px] font-semibold whitespace-nowrap text-[#0052CC] transition-colors hover:bg-[#0A66FF] hover:text-white disabled:opacity-50"
                >
                  <RefreshCw className={`h-3.5 w-3.5 ${isSyncing ? 'animate-spin' : ''}`} />
                  Sinkronkan
                </button>
              )}
            </div>
          </div>

          {/* Feedback messages */}
          {(formError || error) && (
            <div className="rounded-md border border-[#F1CACA] bg-[#FFF5F5] px-4 py-3 text-[13px] text-[#9B1C1C]">
              {formError || error}
            </div>
          )}
          {successMsg && (
            <div className="flex items-start gap-2 rounded-md border border-[#BBD7FF] bg-[#EEF5FF] px-4 py-3 text-[13px] text-[#0B3C91]">
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#0A66FF]" />
              <span>{successMsg}</span>
            </div>
          )}

          {/* Google Sheets live connection form */}
          <form onSubmit={handleSubmitUrl} className="space-y-3">
            <div>
              <label
                htmlFor="gsheet-url"
                className="flex items-center gap-1.5 text-[13px] font-semibold text-[#0B1E3D]"
              >
                <Link2 className="h-4 w-4 text-[#0052CC]" />
                Tautan Google Sheets (Real-Time)
              </label>
              <p className="mt-1 text-[12.5px] text-[#475D7A]">
                Opsional: tempel tautan Google Sheets daring untuk menyinkronkan langsung dari cloud.
              </p>
            </div>

            <div className="flex flex-col gap-2 sm:flex-row">
              <input
                id="gsheet-url"
                type="url"
                value={urlInput}
                onChange={(e) => setUrlInput(e.target.value)}
                placeholder="https://docs.google.com/spreadsheets/d/..."
                className="flex-1 rounded-md border border-[#CFE0FA] bg-white px-3 py-2 text-[13px] text-[#0B1E3D] placeholder:text-[#7892B5] focus:border-[#0A66FF] focus:outline-none"
              />
              <button
                type="submit"
                disabled={isSyncing || !urlInput.trim()}
                className="inline-flex shrink-0 items-center justify-center rounded-md bg-gradient-to-r from-[#0046B8] to-[#0A66FF] px-4 py-2 text-[13px] font-semibold whitespace-nowrap text-white shadow-sm shadow-[#0A66FF]/20 transition-opacity hover:opacity-95 disabled:opacity-50"
              >
                {isSyncing ? 'Memeriksa...' : 'Simpan'}
              </button>
            </div>
          </form>

          {/* Auto-sync interval */}
          <div className="border-t border-[#E6EEF9] pt-5">
            <div className="mb-2.5 text-[13px] font-semibold text-[#0B1E3D]">
              Interval Sinkronisasi Otomatis
            </div>
            <div className="flex flex-wrap gap-2">
              {INTERVAL_OPTIONS.map((opt) => {
                const active = config.intervalSeconds === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => onChangeInterval(opt.value)}
                    className={`rounded-md border px-3 py-1.5 text-[12.5px] font-medium whitespace-nowrap transition-colors ${
                      active
                        ? 'border-[#0A66FF] bg-[#0A66FF] text-white'
                        : 'border-[#CFE0FA] bg-white text-[#29405E] hover:border-[#0A66FF]'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Direct CSV upload fallback */}
          <div className="border-t border-[#E6EEF9] pt-5">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <div className="text-[13px] font-semibold text-[#0B1E3D]">
                  Perbarui dari File CSV Manual
                </div>
                <p className="mt-0.5 text-[12px] text-[#475D7A]">
                  Unggah file CSV terbaru jika ingin mengganti sumber data secara lokal.
                </p>
              </div>
              <input
                ref={fileInputRef}
                type="file"
                accept=".csv,text/csv"
                onChange={handleFileChange}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-md border border-[#CFE0FA] bg-white px-3.5 py-2 text-[12.5px] font-semibold whitespace-nowrap text-[#0052CC] transition-colors hover:border-[#0A66FF] hover:bg-[#F1F6FE]"
              >
                <Upload className="h-3.5 w-3.5" />
                Pilih File CSV
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
