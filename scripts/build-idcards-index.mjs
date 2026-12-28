import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, '..');
const OUTPUT_PATH = path.join(ROOT_DIR, 'public', 'data', 'idcards.json');
const FALLBACK_CSV_PATH = path.join(
  ROOT_DIR,
  'public',
  'assets',
  'aistudio',
  'Formulir_Pendaftaran_Atlet_PORWANAS_XV_Lampung_2027__Jawaban__e0625e14'
);

const SHEET_ID = '1Pe4NSMt9nOb3Y97NI_dfX2lIZOqTGhKdaqG_Qb9NCvg';
const SHEET_CSV_URL = `https://docs.google.com/spreadsheets/d/${SHEET_ID}/export?format=csv`;
const OFFICIAL_SHEET_ID = '1JSztfLeWHTjlM1wSEXNaEcd64E5qi8CraPA83PR_NqU';
const OFFICIAL_SHEET_GID = '1003141563';
const OFFICIAL_SHEET_CSV_URL = `https://docs.google.com/spreadsheets/d/${OFFICIAL_SHEET_ID}/export?format=csv&gid=${OFFICIAL_SHEET_GID}`;
const DRIVE_ID_RE = /^[a-zA-Z0-9_-]{10,120}$/;
const CONCURRENCY = 6;
const FETCH_TIMEOUT_MS = 10_000;

function parseCsvRows(input) {
  const text = input.charCodeAt(0) === 0xfeff ? input.slice(1) : input;
  const rows = [];
  let row = [];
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

function findColumnIndex(headers, candidates, fallbackIndex) {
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

function isVerifiedStatus(raw) {
  const v = String(raw || '').trim().toLowerCase();
  if (!v) return false;
  return v.includes('verif') || v === 'diterima' || v === 'disetujui' || v === 'ok';
}

function extractDriveFolderId(folderUrl) {
  const trimmed = String(folderUrl || '').trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.hostname.toLowerCase() !== 'drive.google.com') return null;
    const match = parsed.pathname.match(/\/drive\/(?:u\/\d+\/)?folders\/([a-zA-Z0-9_-]{10,120})/);
    if (match) return match[1];
    const idParam = parsed.searchParams.get('id');
    if (idParam && DRIVE_ID_RE.test(idParam)) return idParam;
    return null;
  } catch {
    return null;
  }
}

function decodeHtmlEntities(input) {
  return input
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&#x([0-9a-fA-F]+);/g, (_, hex) => String.fromCharCode(parseInt(hex, 16)))
    .replace(/&#(\d+);/g, (_, num) => String.fromCharCode(parseInt(num, 10)));
}

function parseIdCardFromFolderHtml(html) {
  const entryRegex =
    /id="entry-([a-zA-Z0-9_-]{10,120})"[\s\S]*?<div class="flip-entry-title">([^<]+)<\/div>/g;
  let match;
  while ((match = entryRegex.exec(html)) !== null) {
    const fileId = match[1];
    const fileName = decodeHtmlEntities(match[2].trim());
    const upper = fileName.toUpperCase();
    if (DRIVE_ID_RE.test(fileId) && upper.startsWith('ID_CARD_') && upper.endsWith('.PDF')) {
      return { fileId, fileName };
    }
  }
  return null;
}

async function fetchSheetCsv() {
  try {
    const res = await fetch(SHEET_CSV_URL, {
      redirect: 'follow',
      signal: AbortSignal.timeout(15_000),
      headers: { Accept: 'text/csv,text/plain,*/*' },
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const text = await res.text();
    if (!text.trim()) throw new Error('Empty CSV');
    return text;
  } catch (err) {
    console.warn(`[idcards] Live sheet fetch failed (${err.message}), trying local snapshot...`);
    return fs.readFile(FALLBACK_CSV_PATH, 'utf8');
  }
}

async function loadExistingIndex() {
  try {
    const raw = await fs.readFile(OUTPUT_PATH, 'utf8');
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed.items === 'object' && parsed.items !== null) {
      return parsed.items;
    }
  } catch {
    // No existing index yet
  }
  return {};
}

async function lookupFolderIdCard(folderId) {
  const url = `https://drive.google.com/embeddedfolderview?id=${encodeURIComponent(folderId)}#list`;
  const res = await fetch(url, {
    redirect: 'follow',
    signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
    headers: { 'User-Agent': 'Mozilla/5.0' },
  });
  if (!res.ok) return null;
  const html = await res.text();
  if (html.length > 2_000_000) return null;
  return parseIdCardFromFolderHtml(html);
}

async function runWithConcurrency(items, limit, worker) {
  let cursor = 0;
  const runners = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (cursor < items.length) {
      const idx = cursor++;
      await worker(items[idx], idx);
    }
  });
  await Promise.all(runners);
}

async function main() {
  const refreshAll = process.argv.includes('--refresh');
  const existing = await loadExistingIndex();
  const nextItems = {};

  const csvText = await fetchSheetCsv();
  const rows = parseCsvRows(csvText);
  if (rows.length < 2) {
    console.warn('[idcards] CSV has no data rows; keeping existing index.');
    return;
  }

  const verifiedFolderIds = [];
  const seen = new Set();

  const collectFromCsv = (csv) => {
    const parsedRows = parseCsvRows(csv);
    if (parsedRows.length < 2) return;
    const hdrs = parsedRows[0].map((h) => h.trim().toLowerCase().replace(/\s+/g, ' '));
    const sIdx = findColumnIndex(hdrs, ['status'], 12);
    const fIdx = findColumnIndex(hdrs, ['link folder', 'folder'], 11);
    for (let i = 1; i < parsedRows.length; i++) {
      const r = parsedRows[i];
      if (!isVerifiedStatus(r[sIdx])) continue;
      const folderId = extractDriveFolderId(r[fIdx]);
      if (!folderId || seen.has(folderId)) continue;
      seen.add(folderId);
      verifiedFolderIds.push(folderId);
    }
  };

  collectFromCsv(csvText);

  try {
    const offRes = await fetch(OFFICIAL_SHEET_CSV_URL, {
      redirect: 'follow',
      signal: AbortSignal.timeout(15_000),
      headers: { Accept: 'text/csv,text/plain,*/*' },
    });
    if (offRes.ok) {
      const offCsv = await offRes.text();
      if (offCsv.trim() && !/^\s*<!doctype\s+html/i.test(offCsv)) {
        collectFromCsv(offCsv);
      }
    }
  } catch {
    // Official sheet lookup is optional; keep athlete index intact
  }

  const toFetch = [];
  for (const folderId of verifiedFolderIds) {
    const cached = existing[folderId];
    if (
      !refreshAll &&
      cached &&
      typeof cached.fileId === 'string' &&
      DRIVE_ID_RE.test(cached.fileId) &&
      typeof cached.fileName === 'string' &&
      cached.fileName.trim()
    ) {
      nextItems[folderId] = { fileId: cached.fileId, fileName: cached.fileName.trim() };
    } else {
      toFetch.push(folderId);
    }
  }

  let fetchedFound = 0;
  let fetchedMissing = 0;
  let fetchedError = 0;

  await runWithConcurrency(toFetch, CONCURRENCY, async (folderId) => {
    try {
      const card = await lookupFolderIdCard(folderId);
      if (card) {
        nextItems[folderId] = card;
        fetchedFound++;
      } else {
        fetchedMissing++;
      }
    } catch {
      fetchedError++;
    }
  });

  // Sort keys for deterministic diffs
  const sortedItems = {};
  for (const key of Object.keys(nextItems).sort()) {
    sortedItems[key] = nextItems[key];
  }

  await fs.mkdir(path.dirname(OUTPUT_PATH), { recursive: true });
  await fs.writeFile(
    OUTPUT_PATH,
    JSON.stringify(
      {
        updatedAt: new Date().toISOString(),
        items: sortedItems,
      },
      null,
      2
    ) + '\n',
    'utf8'
  );

  console.log(
    `[idcards] Done: ${Object.keys(sortedItems).length}/${verifiedFolderIds.length} verified folders indexed (cached: ${verifiedFolderIds.length - toFetch.length}, found: ${fetchedFound}, missing: ${fetchedMissing}, errors: ${fetchedError})`
  );
}

main().catch((err) => {
  console.warn('[idcards] Skipped index generation:', err.message);
  process.exit(0);
});
