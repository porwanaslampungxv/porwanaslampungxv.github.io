import { AthleteRecord, NormalizedStatus } from '../types';

export const DEFAULT_GOOGLE_SHEET_ID = '1Pe4NSMt9nOb3Y97NI_dfX2lIZOqTGhKdaqG_Qb9NCvg';

export const DEFAULT_GOOGLE_SHEET_URL = `https://docs.google.com/spreadsheets/d/${DEFAULT_GOOGLE_SHEET_ID}/export?format=csv`;

export const DEFAULT_LOCAL_CSV_URL =
  './assets/aistudio/Formulir_Pendaftaran_Atlet_PORWANAS_XV_Lampung_2027__Jawaban__e0625e14';

export const DEFAULT_LOCAL_CSV_LABEL =
  'Google Sheets · Formulir Pendaftaran Atlet PORWANAS XV Lampung 2027';

/**
 * RFC 4180 CSV parser handling BOM, CRLF/LF, escaped double quotes,
 * and multi-line quoted fields (such as Keterangan).
 */
export function parseCsvRows(input: string): string[][] {
  const text = input.charCodeAt(0) === 0xfeff ? input.slice(1) : input;
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let inQuotes = false;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];

    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
      continue;
    }

    if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      row.push(field);
      field = '';
    } else if (ch === '\r') {
      if (text[i + 1] === '\n') i++;
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
    } else if (ch === '\n') {
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
    } else {
      field += ch;
    }
  }

  if (field.length > 0 || row.length > 0) {
    row.push(field);
    rows.push(row);
  }

  return rows;
}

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

function parseTimestampMs(raw: string): number {
  const trimmed = raw.trim();
  if (!trimmed) return 0;

  // Format: DD/MM/YYYY HH:mm:ss or DD-MM-YYYY HH:mm:ss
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

function parseBirthDate(raw: string): { display: string; ageIn2027: number | null } {
  const trimmed = raw.trim();
  if (!trimmed) return { display: '—', ageIn2027: null };

  const match = trimmed.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/);
  if (match) {
    const day = match[1].padStart(2, '0');
    const month = match[2].padStart(2, '0');
    const year = Number(match[3]);
    const age = year >= 1920 && year <= 2027 ? 2027 - year : null;
    return { display: `${day}/${month}/${year}`, ageIn2027: age };
  }

  return { display: trimmed, ageIn2027: null };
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
  if (v.includes('pend') || v.includes('tunggu') || v.includes('tinjau') || v.includes('proses')) {
    return 'Pending';
  }
  return 'Pending';
}

function splitCabor(raw: string): { main: string; detail: string } {
  const cleaned = raw.trim();
  if (!cleaned) return { main: 'Tidak Diketahui', detail: '—' };

  const sepIdx = cleaned.indexOf(' - ');
  if (sepIdx === -1) {
    return { main: cleaned, detail: cleaned };
  }
  const main = cleaned.slice(0, sepIdx).trim();
  const detail = cleaned.slice(sepIdx + 3).trim();
  return {
    main: main || 'Tidak Diketahui',
    detail: detail || cleaned,
  };
}

export function sanitizeExternalUrl(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return '';
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
    return '';
  } catch {
    return '';
  }
}

export function extractDriveFolderId(folderUrl: string): string | null {
  const trimmed = folderUrl.trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.hostname.toLowerCase() !== 'drive.google.com') return null;
    const match = parsed.pathname.match(/\/drive\/(?:u\/\d+\/)?folders\/([a-zA-Z0-9_-]{10,120})/);
    if (match) return match[1];
    const idParam = parsed.searchParams.get('id');
    if (idParam && /^[a-zA-Z0-9_-]{10,120}$/.test(idParam)) return idParam;
    return null;
  } catch {
    return null;
  }
}

function cleanTextSpaces(value: string): string {
  return value.replace(/[\u00A0\u200B-\u200D\uFEFF]/g, ' ').replace(/\s+/g, ' ').trim();
}

export function normalizeIdentityKey(value: string): string {
  return cleanTextSpaces(value).toUpperCase();
}

export function parseAthleteCsv(csvText: string): AthleteRecord[] {
  const rows = parseCsvRows(csvText);
  if (rows.length < 2) {
    throw new Error('File CSV kosong atau tidak memiliki baris data.');
  }

  const normalizedHeaders = rows[0].map(normalizeHeader);
  const looksLikeHeader = normalizedHeaders.some(
    (h) => h.includes('nama') || h.includes('cabor') || h.includes('provinsi') || h.includes('cap waktu')
  );
  if (!looksLikeHeader) {
    throw new Error(
      'Header kolom spreadsheet tidak sesuai. Pastikan kolom seperti Cap waktu, Nama Atlet, Provinsi, dan Cabor tersedia.'
    );
  }

  const col = {
    timestamp: findColumnIndex(normalizedHeaders, ['cap waktu', 'timestamp', 'waktu'], 0),
    email: findColumnIndex(normalizedHeaders, ['alamat email', 'email'], 1),
    name: findColumnIndex(normalizedHeaders, ['nama atlet', 'nama'], 2),
    birthDate: findColumnIndex(normalizedHeaders, ['tanggal lahir', 'tgl lahir'], 3),
    province: findColumnIndex(normalizedHeaders, ['provinsi', 'asal provinsi'], 4),
    cabor: findColumnIndex(normalizedHeaders, ['cabor', 'cabang olahraga'], 5),
    kartuPers: findColumnIndex(normalizedHeaders, ['kartu pers'], 6),
    kartuPwi: findColumnIndex(normalizedHeaders, ['kartu pwi', 'kta pwi'], 7),
    ukw: findColumnIndex(normalizedHeaders, ['ukw'], 8),
    ktp: findColumnIndex(normalizedHeaders, ['ktp'], 9),
    foto: findColumnIndex(normalizedHeaders, ['foto'], 10),
    folderUrl: findColumnIndex(normalizedHeaders, ['link folder', 'folder'], 11),
    status: findColumnIndex(normalizedHeaders, ['status'], 12),
    notes: findColumnIndex(normalizedHeaders, ['keterangan', 'catatan'], 13),
    idAtlet: findColumnIndex(normalizedHeaders, ['id atlet', 'id'], 14),
    reviewUrl: findColumnIndex(normalizedHeaders, ['link tinjau admin', 'tinjau admin', 'review'], 15),
  };

  const records: AthleteRecord[] = [];

  for (let i = 1; i < rows.length; i++) {
    const r = rows[i];
    const get = (idx: number) => (idx >= 0 && idx < r.length ? (r[idx] || '').trim() : '');

    const timestampRaw = get(col.timestamp);
    const name = cleanTextSpaces(get(col.name));
    const email = cleanTextSpaces(get(col.email));

    // Skip completely empty spacer rows
    if (!timestampRaw && !name && !email) continue;

    const province = cleanTextSpaces(get(col.province)) || 'Tidak Diketahui';
    const caborRaw = cleanTextSpaces(get(col.cabor));
    const { main: caborMain, detail: caborDetail } = splitCabor(caborRaw);
    const birthDateRaw = get(col.birthDate);
    const birth = parseBirthDate(birthDateRaw);
    const statusRaw = get(col.status);
    const status = normalizeStatus(statusRaw);
    const notes = get(col.notes);
    const idAtlet = cleanTextSpaces(get(col.idAtlet));

    const docs = {
      kartuPers: sanitizeExternalUrl(get(col.kartuPers)),
      kartuPwi: sanitizeExternalUrl(get(col.kartuPwi)),
      ukw: sanitizeExternalUrl(get(col.ukw)),
      ktp: sanitizeExternalUrl(get(col.ktp)),
      foto: sanitizeExternalUrl(get(col.foto)),
    };
    const docsCount = [docs.kartuPers, docs.kartuPwi, docs.ukw, docs.ktp, docs.foto].filter(Boolean).length;
    const folderUrl = sanitizeExternalUrl(get(col.folderUrl));
    const reviewUrl = sanitizeExternalUrl(get(col.reviewUrl));
    const rowNumber = i + 1;
    const nameKey = normalizeIdentityKey(name);
    const key = idAtlet ? `${idAtlet}-${rowNumber}` : `${timestampRaw}-${nameKey}-${rowNumber}`;
    const fingerprint = [
      timestampRaw,
      email,
      nameKey,
      birthDateRaw,
      province,
      caborRaw,
      statusRaw,
      notes,
      idAtlet,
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
      birthDateRaw,
      birthDateDisplay: birth.display,
      ageIn2027: birth.ageIn2027,
      province,
      caborRaw: caborRaw || 'Tidak Diketahui',
      caborMain,
      caborDetail,
      docs,
      docsCount,
      folderUrl,
      statusRaw,
      status,
      notes,
      idAtlet,
      reviewUrl,
      fingerprint,
    });
  }

  return records;
}

export function toDirectGoogleSheetCsvUrl(rawUrl: string): string {
  const parsed = new URL(rawUrl.trim());
  const pubMatch = parsed.pathname.match(/\/spreadsheets\/d\/e\/([a-zA-Z0-9_-]+)/);
  if (parsed.hostname === 'docs.google.com' && pubMatch) {
    const out = new URL(`https://docs.google.com/spreadsheets/d/e/${pubMatch[1]}/pub`);
    out.searchParams.set('output', 'csv');
    const gid = parsed.searchParams.get('gid');
    if (gid && /^\d+$/.test(gid)) {
      out.searchParams.set('single', 'true');
      out.searchParams.set('gid', gid);
    }
    return out.toString();
  }

  const idMatch = parsed.pathname.match(/\/spreadsheets\/d\/([a-zA-Z0-9_-]+)/);
  if (parsed.hostname === 'docs.google.com' && idMatch) {
    let gid = parsed.searchParams.get('gid') || '';
    if (!gid && parsed.hash) {
      const hashMatch = parsed.hash.match(/gid=(\d+)/);
      if (hashMatch) gid = hashMatch[1];
    }
    const out = new URL(`https://docs.google.com/spreadsheets/d/${idMatch[1]}/gviz/tq`);
    out.searchParams.set('tqx', 'out:csv');
    if (gid && /^\d+$/.test(gid)) {
      out.searchParams.set('gid', gid);
    }
    return out.toString();
  }

  return parsed.toString();
}

export function isValidGoogleSheetInput(url: string): boolean {
  const trimmed = url.trim();
  if (!trimmed) return false;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:') return false;
    const host = parsed.hostname.toLowerCase();
    return (
      host === 'docs.google.com' ||
      host === 'drive.google.com' ||
      host === 'sheets.googleusercontent.com' ||
      host.endsWith('.googleusercontent.com')
    );
  } catch {
    return false;
  }
}

function escapeCsvCell(value: string): string {
  const str = String(value ?? '');
  // Guard against spreadsheet formula injection on exported CSV files
  const safe = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
  if (/[",\r\n]/.test(safe)) {
    return `"${safe.replace(/"/g, '""')}"`;
  }
  return safe;
}

export function buildExportCsv(records: AthleteRecord[]): string {
  const header = [
    'Cap waktu',
    'Alamat Email',
    'Nama Atlet',
    'Tanggal Lahir',
    'Provinsi',
    'Cabor',
    'Status',
    'ID Atlet',
    'Keterangan',
    'Jumlah Berkas',
    'Kartu Pers',
    'Kartu PWI',
    'UKW',
    'KTP',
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
        r.birthDateDisplay === '—' ? '' : r.birthDateDisplay,
        r.province,
        r.caborRaw,
        r.status,
        r.idAtlet,
        r.notes,
        `${r.docsCount}/5`,
        r.docs.kartuPers,
        r.docs.kartuPwi,
        r.docs.ukw,
        r.docs.ktp,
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

export function formatIndonesianNumber(n: number): string {
  return new Intl.NumberFormat('id-ID').format(n);
}

export function formatSyncClock(iso: string | null): string {
  if (!iso) return '—';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '—';
  const formatted = new Intl.DateTimeFormat('id-ID', {
    timeZone: 'Asia/Jakarta',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  })
    .format(date)
    .replace(/\./g, ':');
  return `${formatted} WIB`;
}

/**
 * Display the exact Cap waktu string from the spreadsheet without timezone shifts
 * or truncated seconds so every timestamp matches the source sheet identically.
 */
export function formatCompactTimestamp(raw: string): string {
  const trimmed = raw.trim();
  return trimmed || '—';
}
