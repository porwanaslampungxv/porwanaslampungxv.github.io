import { NormalizedStatus, OfficialRecord, OfficialSummaryStats, SyncDiff } from '../types';
import {
  normalizeIdentityKey,
  parseCsvRows,
  sanitizeExternalUrl,
} from './csvParser';

export const OFFICIAL_GOOGLE_SHEET_ID = '1JSztfLeWHTjlM1wSEXNaEcd64E5qi8CraPA83PR_NqU';
export const OFFICIAL_GOOGLE_SHEET_GID = '1003141563';
export const OFFICIAL_GOOGLE_SHEET_URL = `https://docs.google.com/spreadsheets/d/${OFFICIAL_GOOGLE_SHEET_ID}/export?format=csv&gid=${OFFICIAL_GOOGLE_SHEET_GID}`;
export const OFFICIAL_LABEL = 'Formulir Pendaftaran Ofisial PORWANAS XV Lampung 2027';

function normalizeHeader(value: string): string {
  return value.trim().toLowerCase().replace(/\s+/g, ' ');
}

function findColumnIndex(headers: string[], candidates: string[], fallbackIndex: number): number {
  for (const candidate of candidates) {
    const idx = headers.findIndex((h) => h === candidate);
    if (idx !== -1) return idx;
  }
  for (const candidate of candidates) {
    const idx = headers.findIndex((h) => h.includes(candidate));
    if (idx !== -1) return idx;
  }
  return fallbackIndex;
}

function cleanTextSpaces(value: string): string {
  return value.replace(/[\u00A0\u200B-\u200D\uFEFF]/g, ' ').replace(/\s+/g, ' ').trim();
}

function parseTimestampMs(raw: string): number {
  const trimmed = raw.trim();
  if (!trimmed) return 0;

  const match = trimmed.match(
    /^(\d{1,2})[/-](\d{1,2})[/-](\d{4})(?:\s+(\d{1,2}):(\d{1,2})(?::(\d{1,2}))?)?/
  );
  if (match) {
    const day = Number(match[1]);
    const month = Number(match[2]) - 1;
    const year = Number(match[3]);
    const hour = Number(match[4] || 0);
    const minute = Number(match[5] || 0);
    const second = Number(match[6] || 0);
    const date = new Date(year, month, day, hour, minute, second);
    return Number.isNaN(date.getTime()) ? 0 : date.getTime();
  }

  const parsed = Date.parse(trimmed);
  return Number.isNaN(parsed) ? 0 : parsed;
}

function normalizeStatus(raw: string): NormalizedStatus {
  const v = raw.trim().toLowerCase();
  if (!v) return 'Belum Ditinjau';
  if (v.includes('verif') || v === 'diterima' || v === 'disetujui' || v === 'ok') {
    return 'Terverifikasi';
  }
  if (v.includes('tolak') || v.includes('reject') || v.includes('gugur')) {
    return 'Ditolak';
  }
  return 'Pending';
}

export function buildWhatsappUrl(rawPhone: string): string {
  const digits = rawPhone.replace(/\D/g, '');
  if (digits.length < 8) return '';
  let normalized = digits;
  if (normalized.startsWith('0')) {
    normalized = `62${normalized.slice(1)}`;
  } else if (normalized.startsWith('8')) {
    normalized = `62${normalized}`;
  }
  return `https://wa.me/${normalized}`;
}

export function parseOfficialCsv(csvText: string): OfficialRecord[] {
  const rows = parseCsvRows(csvText);
  if (rows.length === 0) {
    throw new Error('File CSV Data Ofisial kosong.');
  }

  const normalizedHeaders = rows[0].map(normalizeHeader);
  const looksLikeHeader = normalizedHeaders.some(
    (h) =>
      h.includes('nama') ||
      h.includes('official') ||
      h.includes('ofisial') ||
      h.includes('provinsi') ||
      h.includes('whatsapp') ||
      h.includes('cap waktu')
  );
  if (!looksLikeHeader) {
    throw new Error(
      'Header kolom spreadsheet Data Ofisial tidak sesuai. Pastikan kolom seperti Nama Lengkap, Provinsi, Nomor Whatsapp, dan Status tersedia.'
    );
  }

  // Sheet may legitimately contain only headers before the first official registers
  if (rows.length < 2) {
    return [];
  }

  const col = {
    timestamp: findColumnIndex(normalizedHeaders, ['cap waktu', 'timestamp', 'waktu'], 0),
    email: findColumnIndex(normalizedHeaders, ['alamat email', 'email'], 1),
    name: findColumnIndex(normalizedHeaders, ['nama lengkap', 'nama ofisial', 'nama official', 'nama'], 2),
    whatsapp: findColumnIndex(normalizedHeaders, ['nomor whatsapp', 'whatsapp', 'no wa', 'hp', 'telepon'], 3),
    province: findColumnIndex(normalizedHeaders, ['provinsi', 'asal provinsi'], 4),
    ktp: findColumnIndex(normalizedHeaders, ['ktp'], 5),
    suratKeterangan: findColumnIndex(normalizedHeaders, ['surat keterangan', 'sk', 'surat tugas'], 6),
    foto: findColumnIndex(normalizedHeaders, ['foto', 'pas foto'], 7),
    folderUrl: findColumnIndex(normalizedHeaders, ['link folder', 'folder'], 8),
    status: findColumnIndex(normalizedHeaders, ['status'], 9),
    notes: findColumnIndex(normalizedHeaders, ['keterangan', 'catatan'], 10),
    idOfficial: findColumnIndex(normalizedHeaders, ['id ofisial', 'id official', 'id'], 11),
    reviewUrl: findColumnIndex(normalizedHeaders, ['link tinjau admin', 'tinjau admin', 'review'], 12),
  };

  const records: OfficialRecord[] = [];

  for (let i = 1; i < rows.length; i++) {
    const r = rows[i];
    const get = (idx: number) => (idx >= 0 && idx < r.length ? (r[idx] || '').trim() : '');

    const timestampRaw = get(col.timestamp);
    const name = cleanTextSpaces(get(col.name));
    const email = cleanTextSpaces(get(col.email));
    const whatsapp = cleanTextSpaces(get(col.whatsapp));

    // Skip completely empty spacer rows
    if (!timestampRaw && !name && !email && !whatsapp) continue;

    const province = cleanTextSpaces(get(col.province)) || 'Tidak Diketahui';
    const statusRaw = get(col.status);
    const status = normalizeStatus(statusRaw);
    const notes = get(col.notes);
    const idOfficial = cleanTextSpaces(get(col.idOfficial));

    const docs = {
      ktp: sanitizeExternalUrl(get(col.ktp)),
      suratKeterangan: sanitizeExternalUrl(get(col.suratKeterangan)),
      foto: sanitizeExternalUrl(get(col.foto)),
    };
    const docsCount = [docs.ktp, docs.suratKeterangan, docs.foto].filter(Boolean).length;
    const folderUrl = sanitizeExternalUrl(get(col.folderUrl));
    const reviewUrl = sanitizeExternalUrl(get(col.reviewUrl));
    const rowNumber = i + 1;
    const nameKey = normalizeIdentityKey(name);
    const key = idOfficial ? `${idOfficial}-${rowNumber}` : `OFF-${timestampRaw}-${nameKey}-${rowNumber}`;
    const fingerprint = [
      timestampRaw,
      email,
      nameKey,
      whatsapp,
      province,
      statusRaw,
      notes,
      idOfficial,
      docsCount,
    ].join('|');

    records.push({
      key,
      rowNumber,
      timestampRaw,
      timestampMs: parseTimestampMs(timestampRaw),
      email,
      name: name || '(Tanpa Nama)',
      nameKey,
      whatsapp,
      province,
      docs,
      docsCount,
      folderUrl,
      statusRaw,
      status,
      notes,
      idOfficial,
      reviewUrl,
      fingerprint,
    });
  }

  return records;
}

export function computeOfficialSummaryStats(records: OfficialRecord[]): OfficialSummaryStats {
  const uniqueEmails = new Set<string>();
  const provinces = new Set<string>();
  let verified = 0;
  let pending = 0;
  let rejected = 0;
  let unreviewed = 0;
  let completeDocsCount = 0;
  let latestMs = -1;
  let latestEntryRaw = '—';

  for (const r of records) {
    if (r.email) uniqueEmails.add(r.email.toLowerCase());
    if (r.province && r.province !== 'Tidak Diketahui') provinces.add(r.province.toUpperCase());
    if (r.docsCount === 3) completeDocsCount++;

    if (r.status === 'Terverifikasi') verified++;
    else if (r.status === 'Pending') pending++;
    else if (r.status === 'Ditolak') rejected++;
    else unreviewed++;

    if (r.timestampMs > latestMs && r.timestampRaw) {
      latestMs = r.timestampMs;
      latestEntryRaw = r.timestampRaw;
    }
  }

  return {
    totalOfficials: records.length,
    uniqueEmails: uniqueEmails.size,
    verified,
    pending,
    rejected,
    unreviewed,
    provincesCount: provinces.size,
    completeDocsCount,
    latestEntryRaw,
  };
}

export function computeOfficialDiff(
  previous: OfficialRecord[],
  next: OfficialRecord[]
): SyncDiff | null {
  if (previous.length === 0 && next.length === 0) return null;
  if (previous.length === 0) return null;

  const prevMap = new Map<string, string>();
  for (const r of previous) {
    prevMap.set(String(r.rowNumber), r.fingerprint);
  }

  let added = 0;
  let updated = 0;
  const nextKeys = new Set<string>();

  for (const r of next) {
    const k = String(r.rowNumber);
    nextKeys.add(k);
    const oldFp = prevMap.get(k);
    if (!oldFp) added++;
    else if (oldFp !== r.fingerprint) updated++;
  }

  let removed = 0;
  for (const k of prevMap.keys()) {
    if (!nextKeys.has(k)) removed++;
  }

  if (added === 0 && updated === 0 && removed === 0) return null;

  return {
    added,
    updated,
    removed,
    detectedAt: new Date().toISOString(),
  };
}

function escapeCsvCell(value: string): string {
  const str = String(value ?? '');
  const safe = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
  if (/[",\r\n]/.test(safe)) {
    return `"${safe.replace(/"/g, '""')}"`;
  }
  return safe;
}

export function buildOfficialExportCsv(records: OfficialRecord[]): string {
  const header = [
    'Waktu Entri',
    'Alamat Email',
    'Nama Lengkap',
    'Nomor Whatsapp',
    'Provinsi',
    'Status',
    'ID Ofisial',
    'Keterangan',
    'Jumlah Berkas',
    'KTP',
    'Surat Keterangan',
    'Foto',
    'Link Folder',
    'Link Tinjau Admin',
  ];

  const lines = [header.map(escapeCsvCell).join(',')];
  for (const r of records) {
    lines.push(
      [
        r.timestampRaw,
        r.email,
        r.name,
        r.whatsapp,
        r.province,
        r.status,
        r.idOfficial,
        r.notes,
        `${r.docsCount}/3`,
        r.docs.ktp,
        r.docs.suratKeterangan,
        r.docs.foto,
        r.folderUrl,
        r.reviewUrl,
      ]
        .map(escapeCsvCell)
        .join(',')
    );
  }

  return '\ufeff' + lines.join('\r\n');
}
