import { useCallback, useEffect, useRef, useState } from 'react';
import { AthleteRecord, SyncConfig, SyncDiff } from '../types';
import {
  DEFAULT_GOOGLE_SHEET_URL,
  DEFAULT_LOCAL_CSV_LABEL,
  DEFAULT_LOCAL_CSV_URL,
  parseAthleteCsv,
} from '../utils/csvParser';
import { computeRecordDiff } from '../utils/dataStats';

const AUTO_SYNC_SECONDS = 30;
const MIN_SYNC_SPIN_MS = 900;

const LIVE_DEFAULT_CONFIG: SyncConfig = {
  sourceType: 'gsheet',
  sheetUrl: DEFAULT_GOOGLE_SHEET_URL,
  intervalSeconds: AUTO_SYNC_SECONDS,
  uploadedFileName: DEFAULT_LOCAL_CSV_LABEL,
};

export function useSheetSync() {
  const [config] = useState<SyncConfig>(LIVE_DEFAULT_CONFIG);
  const [records, setRecords] = useState<AthleteRecord[]>([]);
  const [isInitialLoading, setIsInitialLoading] = useState<boolean>(true);
  const [isSyncing, setIsSyncing] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [lastSyncAt, setLastSyncAt] = useState<string | null>(null);
  const [lastDiff, setLastDiff] = useState<SyncDiff | null>(null);
  const [sourceLabel, setSourceLabel] = useState<string>(DEFAULT_LOCAL_CSV_LABEL);

  const recordsRef = useRef<AthleteRecord[]>([]);
  const lastSignatureRef = useRef<string>('');
  const activeRequestRef = useRef<number>(0);
  const spinTimerRef = useRef<number | null>(null);
  const apiProxyAvailableRef = useRef<boolean>(true);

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

  const fetchLiveSheetCsv = useCallback(async (): Promise<string> => {
    const cacheBust = Date.now();

    // 1. Try local Express proxy when available (AI Studio server runtime)
    if (apiProxyAvailableRef.current) {
      try {
        const proxyUrl = `/api/sheet?url=${encodeURIComponent(DEFAULT_GOOGLE_SHEET_URL)}&t=${cacheBust}`;
        const res = await fetch(proxyUrl, { cache: 'no-store' });
        if (res.ok) {
          return await res.text();
        }
        if (res.status === 404 || res.status === 405) {
          apiProxyAvailableRef.current = false;
        }
      } catch {
        apiProxyAvailableRef.current = false;
      }
    }

    // 2. Direct client-side CSV fetch (works seamlessly on GitHub Pages & static hosts)
    const directUrl = `${DEFAULT_GOOGLE_SHEET_URL}&t=${cacheBust}`;
    const directRes = await fetch(directUrl, { cache: 'no-store' });
    if (!directRes.ok) {
      throw new Error(`Gagal mengambil data dari Google Sheets (kode ${directRes.status}).`);
    }
    const text = await directRes.text();
    if (/^\s*<!doctype\s+html/i.test(text) || /^\s*<html[\s>]/i.test(text)) {
      throw new Error(
        'Spreadsheet tidak mengembalikan data CSV. Pastikan akses berbagi Google Sheets tetap terbuka untuk publik.'
      );
    }
    return text;
  }, []);

  const syncNow = useCallback(
    async (options?: { force?: boolean }) => {
      const requestId = ++activeRequestRef.current;
      const force = options?.force ?? false;
      const startedAt = Date.now();

      if (spinTimerRef.current !== null) {
        window.clearTimeout(spinTimerRef.current);
        spinTimerRef.current = null;
      }
      setIsSyncing(true);

      try {
        const csvText = await fetchLiveSheetCsv();
        if (requestId !== activeRequestRef.current) return;
        applyCsvText(csvText, force);
        setSourceLabel(DEFAULT_LOCAL_CSV_LABEL);
      } catch (err) {
        if (requestId !== activeRequestRef.current) return;

        // If the very first load fails (e.g., offline), fall back to the bundled snapshot so UI stays usable
        if (recordsRef.current.length === 0) {
          try {
            const fallbackRes = await fetch(`${DEFAULT_LOCAL_CSV_URL}?t=${Date.now()}`, {
              cache: 'no-store',
            });
            if (fallbackRes.ok) {
              const fallbackText = await fallbackRes.text();
              if (requestId === activeRequestRef.current) {
                applyCsvText(fallbackText, true);
                setSourceLabel('Cadangan Lokal (Offline)');
              }
            }
          } catch {
            // Keep original error message below
          }
        }

        setError(
          err instanceof Error
            ? err.message
            : 'Terjadi kendala saat menyinkronkan Google Sheets.'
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
    [applyCsvText, fetchLiveSheetCsv]
  );

  // Immediately sync with the live Google Sheet on mount
  useEffect(() => {
    void syncNow({ force: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Automatically re-sync every 30 seconds while tab is visible
  useEffect(() => {
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        void syncNow({ force: false });
      }
    }, AUTO_SYNC_SECONDS * 1000);

    return () => window.clearInterval(timer);
  }, [syncNow]);

  // Also refresh immediately whenever the admin returns to this browser tab
  useEffect(() => {
    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        void syncNow({ force: false });
      }
    };
    document.addEventListener('visibilitychange', handleVisibility);
    return () => document.removeEventListener('visibilitychange', handleVisibility);
  }, [syncNow]);

  const refreshNow = useCallback(async () => {
    await syncNow({ force: true });
  }, [syncNow]);

  const dismissDiff = useCallback(() => setLastDiff(null), []);

  return {
    config,
    records,
    isInitialLoading,
    isSyncing,
    error,
    lastSyncAt,
    lastDiff,
    sourceLabel,
    refreshNow,
    dismissDiff,
  };
}
