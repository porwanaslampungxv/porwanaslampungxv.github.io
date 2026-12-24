import { useCallback, useEffect, useRef, useState } from 'react';
import { AthleteRecord, SyncConfig, SyncDiff } from '../types';
import {
  DEFAULT_LOCAL_CSV_LABEL,
  DEFAULT_LOCAL_CSV_URL,
  isValidGoogleSheetInput,
  parseAthleteCsv,
  toDirectGoogleSheetCsvUrl,
} from '../utils/csvParser';
import { computeRecordDiff } from '../utils/dataStats';

const STORAGE_KEY = 'porwanas_xv_sync_config_v1';

const DEFAULT_CONFIG: SyncConfig = {
  sourceType: 'local',
  sheetUrl: '',
  intervalSeconds: 30,
  uploadedFileName: DEFAULT_LOCAL_CSV_LABEL,
};

const MIN_SYNC_SPIN_MS = 900;
const AUTO_SYNC_SECONDS = 30;

function loadSavedConfig(): SyncConfig {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_CONFIG;
    const parsed = JSON.parse(raw) as Partial<SyncConfig>;
    // Never restore an 'upload' source across page reloads since File objects aren't persisted.
    if (parsed.sourceType === 'gsheet' && typeof parsed.sheetUrl === 'string' && parsed.sheetUrl) {
      return {
        sourceType: 'gsheet',
        sheetUrl: parsed.sheetUrl,
        intervalSeconds: AUTO_SYNC_SECONDS,
        uploadedFileName: DEFAULT_LOCAL_CSV_LABEL,
      };
    }
    return {
      sourceType: 'local',
      sheetUrl: typeof parsed.sheetUrl === 'string' ? parsed.sheetUrl : '',
      intervalSeconds: AUTO_SYNC_SECONDS,
      uploadedFileName: DEFAULT_LOCAL_CSV_LABEL,
    };
  } catch {
    return DEFAULT_CONFIG;
  }
}

function saveConfig(config: SyncConfig) {
  try {
    const toStore: SyncConfig = {
      ...config,
      sourceType: config.sourceType === 'upload' ? 'local' : config.sourceType,
    };
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(toStore));
  } catch {
    // Ignore storage quota errors
  }
}

export function useSheetSync() {
  const [config, setConfig] = useState<SyncConfig>(() => loadSavedConfig());
  const [records, setRecords] = useState<AthleteRecord[]>([]);
  const [isInitialLoading, setIsInitialLoading] = useState<boolean>(true);
  const [isSyncing, setIsSyncing] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [lastSyncAt, setLastSyncAt] = useState<string | null>(null);
  const [lastDiff, setLastDiff] = useState<SyncDiff | null>(null);
  const [uploadedLabel, setUploadedLabel] = useState<string>(DEFAULT_LOCAL_CSV_LABEL);

  const recordsRef = useRef<AthleteRecord[]>([]);
  const lastSignatureRef = useRef<string>('');
  const localMetaRef = useRef<string>('');
  const activeRequestRef = useRef<number>(0);
  const spinTimerRef = useRef<number | null>(null);
  const apiLocalInfoAvailableRef = useRef<boolean>(true);

  useEffect(() => {
    return () => {
      if (spinTimerRef.current !== null) {
        window.clearTimeout(spinTimerRef.current);
      }
    };
  }, []);

  const applyCsvText = useCallback((csvText: string, forceDiffCheck: boolean) => {
    const quickSig = `${csvText.length}:${csvText.slice(0, 128)}:${csvText.slice(-128)}`;
    if (!forceDiffCheck && quickSig === lastSignatureRef.current && recordsRef.current.length > 0) {
      setLastSyncAt(new Date().toISOString());
      setError(null);
      return false;
    }

    const parsed = parseAthleteCsv(csvText);
    const diff = computeRecordDiff(recordsRef.current, parsed);
    recordsRef.current = parsed;
    lastSignatureRef.current = quickSig;
    setRecords(parsed);
    setLastSyncAt(new Date().toISOString());
    setError(null);
    if (diff) {
      setLastDiff(diff);
    }
    return true;
  }, []);

  const fetchSource = useCallback(
    async (targetConfig: SyncConfig, options?: { silent?: boolean; force?: boolean }) => {
      const requestId = ++activeRequestRef.current;
      const silent = options?.silent ?? false;
      const force = options?.force ?? false;
      const startedAt = Date.now();

      if (spinTimerRef.current !== null) {
        window.clearTimeout(spinTimerRef.current);
        spinTimerRef.current = null;
      }
      // Always animate the sync icon when a sync cycle starts (including the 30s auto-sync)
      setIsSyncing(true);

      try {
        if (targetConfig.sourceType === 'gsheet') {
          if (!isValidGoogleSheetInput(targetConfig.sheetUrl)) {
            throw new Error(
              'Masukkan tautan Google Sheets yang valid (https://docs.google.com/spreadsheets/...).'
            );
          }
          const proxyUrl = `/api/sheet?url=${encodeURIComponent(targetConfig.sheetUrl.trim())}&t=${Date.now()}`;
          let text = '';
          let fetched = false;

          try {
            const res = await fetch(proxyUrl, { cache: 'no-store' });
            if (res.ok) {
              text = await res.text();
              fetched = true;
            } else if (res.status !== 404 && res.status !== 405) {
              let errMsg = 'Gagal mengambil data dari Google Sheets.';
              try {
                const payload = (await res.json()) as { error?: string };
                if (payload?.error) errMsg = payload.error;
              } catch {
                // fallback message
              }
              throw new Error(errMsg);
            }
          } catch (err) {
            if (err instanceof Error && err.message.startsWith('Gagal mengambil')) throw err;
            if (err instanceof Error && err.message.includes('Akses spreadsheet')) throw err;
            if (err instanceof Error && err.message.includes('Hanya tautan')) throw err;
            if (err instanceof Error && err.message.includes('Tautan mengembalikan')) throw err;
          }

          if (!fetched) {
            // Static host fallback (e.g., GitHub Pages where /api/sheet does not exist)
            const directUrl = toDirectGoogleSheetCsvUrl(targetConfig.sheetUrl);
            const directRes = await fetch(directUrl, { cache: 'no-store' });
            if (!directRes.ok) {
              throw new Error(
                'Gagal mengambil data langsung dari Google Sheets. Pastikan sheet sudah dipublikasikan ke web berformat CSV.'
              );
            }
            text = await directRes.text();
          }

          if (requestId !== activeRequestRef.current) return;
          applyCsvText(text, force);
        } else if (targetConfig.sourceType === 'local') {
          // Cheap check first when polling automatically to avoid re-downloading 1.2MB unnecessarily
          if (silent && !force && recordsRef.current.length > 0 && apiLocalInfoAvailableRef.current) {
            try {
              const metaRes = await fetch(`/api/local-sheet-info?t=${Date.now()}`, {
                cache: 'no-store',
              });
              if (metaRes.status === 404 || metaRes.status === 405) {
                apiLocalInfoAvailableRef.current = false;
              } else if (metaRes.ok) {
                const meta = (await metaRes.json()) as { size?: number; modifiedAt?: string };
                const metaKey = `${meta.size}:${meta.modifiedAt}`;
                if (localMetaRef.current && metaKey === localMetaRef.current) {
                  setLastSyncAt(new Date().toISOString());
                  setError(null);
                  return;
                }
                localMetaRef.current = metaKey;
              }
            } catch {
              apiLocalInfoAvailableRef.current = false;
            }
          }

          const res = await fetch(`${DEFAULT_LOCAL_CSV_URL}?t=${Date.now()}`, {
            cache: 'no-store',
          });
          if (!res.ok) {
            throw new Error('Gagal membaca file spreadsheet lokal.');
          }
          const text = await res.text();
          if (requestId !== activeRequestRef.current) return;
          applyCsvText(text, force);
        }
      } catch (err) {
        if (requestId !== activeRequestRef.current) return;
        setError(
          err instanceof Error ? err.message : 'Terjadi kendala saat menyinkronkan spreadsheet.'
        );
      } finally {
        if (requestId === activeRequestRef.current) {
          setIsInitialLoading(false);
          const elapsed = Date.now() - startedAt;
          const remaining = Math.max(0, MIN_SYNC_SPIN_MS - elapsed);
          if (remaining > 0) {
            spinTimerRef.current = window.setTimeout(() => {
              if (requestId === activeRequestRef.current) {
                setIsSyncing(false);
              }
              spinTimerRef.current = null;
            }, remaining);
          } else {
            setIsSyncing(false);
          }
        }
      }
    },
    [applyCsvText]
  );

  // Initial load on mount
  useEffect(() => {
    void fetchSource(config, { silent: false, force: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Auto-polling loop every 30 seconds automatically
  useEffect(() => {
    if (config.sourceType === 'upload' || config.intervalSeconds <= 0) return;

    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        void fetchSource(config, { silent: true, force: false });
      }
    }, config.intervalSeconds * 1000);

    return () => window.clearInterval(timer);
  }, [config, fetchSource]);

  // Also re-sync immediately when admin returns to this tab
  useEffect(() => {
    if (config.sourceType === 'upload' || config.intervalSeconds <= 0) return;

    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        void fetchSource(config, { silent: true, force: false });
      }
    };
    document.addEventListener('visibilitychange', handleVisibility);
    return () => document.removeEventListener('visibilitychange', handleVisibility);
  }, [config, fetchSource]);

  const refreshNow = useCallback(async () => {
    if (config.sourceType === 'upload') return;
    await fetchSource(config, { silent: false, force: true });
  }, [config, fetchSource]);

  const connectGoogleSheet = useCallback(
    async (rawUrl: string): Promise<{ ok: boolean; error?: string }> => {
      const trimmed = rawUrl.trim();
      if (!isValidGoogleSheetInput(trimmed)) {
        return {
          ok: false,
          error:
            'Tautan harus berupa URL HTTPS Google Sheets (contoh: https://docs.google.com/spreadsheets/d/...).',
        };
      }

      setIsSyncing(true);
      setError(null);
      try {
        const proxyUrl = `/api/sheet?url=${encodeURIComponent(trimmed)}&t=${Date.now()}`;
        let text = '';
        let fetched = false;

        try {
          const res = await fetch(proxyUrl, { cache: 'no-store' });
          if (res.ok) {
            text = await res.text();
            fetched = true;
          } else if (res.status !== 404 && res.status !== 405) {
            let errMsg = 'Gagal menghubungkan ke Google Sheets.';
            try {
              const payload = (await res.json()) as { error?: string };
              if (payload?.error) errMsg = payload.error;
            } catch {
              // ignore
            }
            setError(errMsg);
            return { ok: false, error: errMsg };
          }
        } catch {
          // Static hosting fallback below
        }

        if (!fetched) {
          const directUrl = toDirectGoogleSheetCsvUrl(trimmed);
          const directRes = await fetch(directUrl, { cache: 'no-store' });
          if (!directRes.ok) {
            const errMsg =
              'Gagal membaca langsung dari Google Sheets. Pastikan izin berbagi dibuka atau gunakan tautan Publikasikan ke Web (CSV).';
            setError(errMsg);
            return { ok: false, error: errMsg };
          }
          text = await directRes.text();
        }
        const parsed = parseAthleteCsv(text);
        const diff = computeRecordDiff(recordsRef.current, parsed);
        recordsRef.current = parsed;
        lastSignatureRef.current = `${text.length}:${text.slice(0, 128)}:${text.slice(-128)}`;
        setRecords(parsed);
        setLastSyncAt(new Date().toISOString());
        if (diff) setLastDiff(diff);

        const nextConfig: SyncConfig = {
          sourceType: 'gsheet',
          sheetUrl: trimmed,
          intervalSeconds: config.intervalSeconds > 0 ? config.intervalSeconds : 30,
          uploadedFileName: DEFAULT_LOCAL_CSV_LABEL,
        };
        setConfig(nextConfig);
        saveConfig(nextConfig);
        setError(null);
        return { ok: true };
      } catch (err) {
        const msg =
          err instanceof Error ? err.message : 'Gagal membaca isi Google Sheets tersebut.';
        setError(msg);
        return { ok: false, error: msg };
      } finally {
        setIsSyncing(false);
      }
    },
    [config.intervalSeconds]
  );

  const importLocalCsvFile = useCallback(async (file: File): Promise<{ ok: boolean; error?: string }> => {
    try {
      const text = await file.text();
      const parsed = parseAthleteCsv(text);
      const diff = computeRecordDiff(recordsRef.current, parsed);
      recordsRef.current = parsed;
      lastSignatureRef.current = `${text.length}:${text.slice(0, 128)}:${text.slice(-128)}`;
      setRecords(parsed);
      setUploadedLabel(file.name);
      setLastSyncAt(new Date().toISOString());
      setError(null);
      if (diff) setLastDiff(diff);

      setConfig((prev) => ({
        ...prev,
        sourceType: 'upload',
        uploadedFileName: file.name,
      }));
      return { ok: true };
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Gagal membaca file CSV yang diunggah.';
      return { ok: false, error: msg };
    }
  }, []);

  const revertToBundledCsv = useCallback(async () => {
    const nextConfig: SyncConfig = {
      sourceType: 'local',
      sheetUrl: config.sheetUrl,
      intervalSeconds: config.intervalSeconds,
      uploadedFileName: DEFAULT_LOCAL_CSV_LABEL,
    };
    setConfig(nextConfig);
    setUploadedLabel(DEFAULT_LOCAL_CSV_LABEL);
    saveConfig(nextConfig);
    localMetaRef.current = '';
    lastSignatureRef.current = '';
    await fetchSource(nextConfig, { silent: false, force: true });
  }, [config.sheetUrl, config.intervalSeconds, fetchSource]);

  const setIntervalSeconds = useCallback((seconds: number) => {
    setConfig((prev) => {
      const next = { ...prev, intervalSeconds: seconds };
      saveConfig(next);
      return next;
    });
  }, []);

  const dismissDiff = useCallback(() => setLastDiff(null), []);

  return {
    config,
    records,
    isInitialLoading,
    isSyncing,
    error,
    lastSyncAt,
    lastDiff,
    sourceLabel:
      config.sourceType === 'gsheet'
        ? 'Google Sheets Live'
        : config.sourceType === 'upload'
          ? uploadedLabel
          : DEFAULT_LOCAL_CSV_LABEL,
    refreshNow,
    connectGoogleSheet,
    importLocalCsvFile,
    revertToBundledCsv,
    setIntervalSeconds,
    dismissDiff,
  };
}
