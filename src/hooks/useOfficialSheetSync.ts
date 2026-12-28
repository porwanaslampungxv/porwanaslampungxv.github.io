import { useCallback, useEffect, useRef, useState } from 'react';
import { OfficialRecord, SyncDiff } from '../types';
import {
  computeOfficialDiff,
  OFFICIAL_GOOGLE_SHEET_URL,
  parseOfficialCsv,
} from '../utils/officialParser';

const AUTO_SYNC_SECONDS = 30;

export function useOfficialSheetSync(enabled: boolean) {
  const [records, setRecords] = useState<OfficialRecord[]>([]);
  const [isInitialLoading, setIsInitialLoading] = useState<boolean>(false);
  const [isSyncing, setIsSyncing] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [lastSyncAt, setLastSyncAt] = useState<string | null>(null);
  const [lastDiff, setLastDiff] = useState<SyncDiff | null>(null);

  const recordsRef = useRef<OfficialRecord[]>([]);
  const lastSignatureRef = useRef<string>('');
  const activeRequestRef = useRef<number>(0);
  const apiProxyAvailableRef = useRef<boolean>(true);
  const hasLoadedOnceRef = useRef<boolean>(false);

  const applyCsvText = useCallback((csvText: string, forceDiffCheck: boolean) => {
    const quickSig = `${csvText.length}:${csvText.slice(0, 128)}:${csvText.slice(-128)}`;
    if (!forceDiffCheck && quickSig === lastSignatureRef.current && hasLoadedOnceRef.current) {
      setLastSyncAt(new Date().toISOString());
      setError(null);
      return false;
    }

    const parsed = parseOfficialCsv(csvText);
    const diff = computeOfficialDiff(recordsRef.current, parsed);
    recordsRef.current = parsed;
    lastSignatureRef.current = quickSig;
    hasLoadedOnceRef.current = true;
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

    if (apiProxyAvailableRef.current) {
      try {
        const proxyUrl = `/api/sheet?url=${encodeURIComponent(OFFICIAL_GOOGLE_SHEET_URL)}&t=${cacheBust}`;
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

    const directUrl = `${OFFICIAL_GOOGLE_SHEET_URL}&t=${cacheBust}`;
    const directRes = await fetch(directUrl, { cache: 'no-store' });
    if (!directRes.ok) {
      throw new Error(`Gagal mengambil data ofisial (kode ${directRes.status}).`);
    }
    const text = await directRes.text();
    if (/^\s*<!doctype\s+html/i.test(text) || /^\s*<html[\s>]/i.test(text)) {
      throw new Error(
        'Spreadsheet Data Ofisial tidak mengembalikan CSV. Pastikan akses berbagi Google Sheets disetel terbuka untuk dibaca.'
      );
    }
    return text;
  }, []);

  const syncNow = useCallback(
    async (options?: { force?: boolean }) => {
      if (!enabled) return;
      const requestId = ++activeRequestRef.current;
      const force = options?.force ?? false;

      if (!hasLoadedOnceRef.current) {
        setIsInitialLoading(true);
      }
      setIsSyncing(true);

      try {
        const csvText = await fetchLiveSheetCsv();
        if (requestId !== activeRequestRef.current) return;
        applyCsvText(csvText, force);
      } catch (err) {
        if (requestId !== activeRequestRef.current) return;
        setError(
          err instanceof Error
            ? err.message
            : 'Terjadi kendala saat menyinkronkan data ofisial.'
        );
      } finally {
        if (requestId === activeRequestRef.current) {
          setIsInitialLoading(false);
          setIsSyncing(false);
        }
      }
    },
    [enabled, applyCsvText, fetchLiveSheetCsv]
  );

  // Start syncing when admin logs in; clear all official data immediately on logout
  useEffect(() => {
    if (!enabled) {
      activeRequestRef.current++;
      recordsRef.current = [];
      lastSignatureRef.current = '';
      hasLoadedOnceRef.current = false;
      setRecords([]);
      setIsInitialLoading(false);
      setIsSyncing(false);
      setError(null);
      setLastSyncAt(null);
      setLastDiff(null);
      return;
    }

    void syncNow({ force: true });
  }, [enabled, syncNow]);

  // Auto-sync every 30 seconds while admin session is active and tab is visible
  useEffect(() => {
    if (!enabled) return;
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        void syncNow({ force: false });
      }
    }, AUTO_SYNC_SECONDS * 1000);
    return () => window.clearInterval(timer);
  }, [enabled, syncNow]);

  useEffect(() => {
    if (!enabled) return;
    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        void syncNow({ force: false });
      }
    };
    document.addEventListener('visibilitychange', handleVisibility);
    return () => document.removeEventListener('visibilitychange', handleVisibility);
  }, [enabled, syncNow]);

  const refreshNow = useCallback(async () => {
    if (!enabled) return;
    await syncNow({ force: true });
  }, [enabled, syncNow]);

  const dismissDiff = useCallback(() => setLastDiff(null), []);

  return {
    records,
    isInitialLoading,
    isSyncing,
    error,
    lastSyncAt,
    lastDiff,
    refreshNow,
    dismissDiff,
  };
}
