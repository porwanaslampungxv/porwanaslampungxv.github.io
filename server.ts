import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const isProduction = process.env.NODE_ENV === 'production';
const MAX_CSV_BYTES = 15 * 1024 * 1024;
const FETCH_TIMEOUT_MS = 12000;
const MAX_REDIRECTS = 5;

const ALLOWED_HOST_SUFFIXES = [
  'docs.google.com',
  'sheets.googleusercontent.com',
  'doc-00-00-sheets.googleusercontent.com',
  'googleusercontent.com',
  'drive.google.com',
];

function isAllowedGoogleHost(hostname: string): boolean {
  const host = hostname.toLowerCase();
  if (host === 'docs.google.com' || host === 'drive.google.com') return true;
  if (host === 'sheets.googleusercontent.com') return true;
  if (host.endsWith('.googleusercontent.com')) return true;
  return ALLOWED_HOST_SUFFIXES.includes(host);
}

function validateExternalUrl(rawUrl: string): URL {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    throw new Error('Format URL spreadsheet tidak valid.');
  }
  if (parsed.protocol !== 'https:') {
    throw new Error('Hanya URL HTTPS yang didukung.');
  }
  if (parsed.username || parsed.password) {
    throw new Error('URL tidak boleh memuat kredensial.');
  }
  if (parsed.port && parsed.port !== '443') {
    throw new Error('Port URL tidak didukung.');
  }
  if (!isAllowedGoogleHost(parsed.hostname)) {
    throw new Error(
      'Hanya tautan Google Sheets atau Google Drive (docs.google.com / googleusercontent.com) yang diizinkan untuk sinkronisasi otomatis.'
    );
  }
  return parsed;
}

function normalizeGoogleSheetUrl(rawUrl: string): string {
  const trimmed = rawUrl.trim();
  const parsed = validateExternalUrl(trimmed);

  // Published Google Sheet URL: /spreadsheets/d/e/{PUB_ID}/pubhtml or /pub
  const pubMatch = parsed.pathname.match(/\/spreadsheets\/d\/e\/([a-zA-Z0-9_-]+)/);
  if (parsed.hostname === 'docs.google.com' && pubMatch) {
    const pubId = pubMatch[1];
    const gid = parsed.searchParams.get('gid');
    const out = new URL(`https://docs.google.com/spreadsheets/d/e/${pubId}/pub`);
    out.searchParams.set('output', 'csv');
    if (gid && /^\d+$/.test(gid)) {
      out.searchParams.set('single', 'true');
      out.searchParams.set('gid', gid);
    }
    return out.toString();
  }

  // Standard Google Sheet URL: /spreadsheets/d/{SHEET_ID}/edit#gid=...
  const idMatch = parsed.pathname.match(/\/spreadsheets\/d\/([a-zA-Z0-9_-]+)/);
  if (parsed.hostname === 'docs.google.com' && idMatch) {
    const sheetId = idMatch[1];
    let gid = parsed.searchParams.get('gid') || '';
    if (!gid && parsed.hash) {
      const hashMatch = parsed.hash.match(/gid=(\d+)/);
      if (hashMatch) gid = hashMatch[1];
    }
    const out = new URL(`https://docs.google.com/spreadsheets/d/${sheetId}/export`);
    out.searchParams.set('format', 'csv');
    if (gid && /^\d+$/.test(gid)) {
      out.searchParams.set('gid', gid);
    }
    return out.toString();
  }

  return parsed.toString();
}

async function fetchCsvWithValidatedRedirects(startUrl: string): Promise<{ text: string; finalUrl: string }> {
  let currentUrl = startUrl;

  for (let attempt = 0; attempt <= MAX_REDIRECTS; attempt++) {
    const validated = validateExternalUrl(currentUrl);
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);

    let res: Response;
    try {
      res = await fetch(validated.toString(), {
        method: 'GET',
        redirect: 'manual',
        signal: controller.signal,
        headers: {
          Accept: 'text/csv,text/plain;q=0.9,*/*;q=0.1',
          'Cache-Control': 'no-cache',
          'User-Agent': 'PORWANAS-DataSync/1.0',
        },
      });
    } finally {
      clearTimeout(timer);
    }

    if (res.status >= 300 && res.status < 400) {
      const location = res.headers.get('location');
      if (!location) {
        throw new Error('Respons pengalihan Google Sheets tidak lengkap.');
      }
      currentUrl = new URL(location, validated.toString()).toString();
      continue;
    }

    if (!res.ok) {
      if (res.status === 401 || res.status === 403) {
        throw new Error(
          'Akses spreadsheet ditolak. Pastikan izin berbagi disetel ke "Siapa saja yang memiliki link" atau gunakan "Publikasikan ke web (CSV)".'
        );
      }
      if (res.status === 404) {
        throw new Error('Spreadsheet tidak ditemukan. Periksa kembali tautan Google Sheets Anda.');
      }
      throw new Error(`Gagal mengambil data dari Google Sheets (kode ${res.status}).`);
    }

    const contentLengthHeader = res.headers.get('content-length');
    if (contentLengthHeader && Number(contentLengthHeader) > MAX_CSV_BYTES) {
      throw new Error('Ukuran file CSV melebihi batas maksimum 15 MB.');
    }

    const buffer = await res.arrayBuffer();
    if (buffer.byteLength > MAX_CSV_BYTES) {
      throw new Error('Ukuran file CSV melebihi batas maksimum 15 MB.');
    }

    const text = new TextDecoder('utf-8').decode(buffer);
    const contentType = (res.headers.get('content-type') || '').toLowerCase();
    const looksLikeHtml =
      contentType.includes('text/html') ||
      /^\s*<!doctype\s+html/i.test(text) ||
      /^\s*<html[\s>]/i.test(text);

    if (looksLikeHtml) {
      throw new Error(
        'Tautan mengembalikan halaman web/login, bukan CSV. Pastikan spreadsheet sudah dibuka untuk publik ("Siapa saja yang memiliki link" sebagai Pelihat) atau gunakan tautan Publikasikan ke Web berformat CSV.'
      );
    }

    return { text, finalUrl: validated.toString() };
  }

  throw new Error('Terlalu banyak pengalihan saat mengambil spreadsheet.');
}

async function createServer() {
  const app = express();
  app.disable('x-powered-by');

  app.get('/api/health', (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.json({ ok: true, timestamp: new Date().toISOString() });
  });

  app.get('/api/sheet', async (req, res) => {
    const rawUrl = typeof req.query.url === 'string' ? req.query.url : '';
    if (!rawUrl.trim()) {
      res.status(400).json({ error: 'Parameter URL spreadsheet wajib diisi.' });
      return;
    }

    try {
      const normalizedUrl = normalizeGoogleSheetUrl(rawUrl);
      const { text } = await fetchCsvWithValidatedRedirects(normalizedUrl);
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
      res.setHeader('X-Sync-Time', new Date().toISOString());
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.send(text);
    } catch (err) {
      const message =
        err instanceof Error
          ? err.name === 'AbortError'
            ? 'Waktu pengambilan spreadsheet habis. Silakan coba lagi.'
            : err.message
          : 'Gagal menyinkronkan data spreadsheet.';
      res.status(400).json({ error: message });
    }
  });

  // Expose metadata about the default bundled CSV file so polling can detect updates via mtime/size.
  const localCsvRelative =
    'assets/aistudio/Formulir_Pendaftaran_Atlet_PORWANAS_XV_Lampung_2027__Jawaban__e0625e14';

  app.get('/api/local-sheet-info', (_req, res) => {
    const candidate = isProduction
      ? path.resolve(__dirname, 'dist', localCsvRelative)
      : path.resolve(__dirname, 'public', localCsvRelative);
    try {
      const stat = fs.statSync(candidate);
      res.setHeader('Cache-Control', 'no-store');
      res.json({
        exists: true,
        size: stat.size,
        modifiedAt: stat.mtime.toISOString(),
      });
    } catch {
      res.status(404).json({ exists: false });
    }
  });

  function decodeHtmlEntities(input: string): string {
    return input
      .replace(/&amp;/g, '&')
      .replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>')
      .replace(/&quot;/g, '"')
      .replace(/&#39;/g, "'")
      .replace(/&#x27;/gi, "'");
  }

  app.get('/api/drive-idcard', async (req, res) => {
    const folderId = typeof req.query.folderId === 'string' ? req.query.folderId.trim() : '';
    if (!/^[a-zA-Z0-9_-]{10,120}$/.test(folderId)) {
      res.status(400).json({ error: 'ID folder Google Drive tidak valid.' });
      return;
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 10000);

    try {
      const embedUrl = `https://drive.google.com/embeddedfolderview?id=${encodeURIComponent(folderId)}#list`;
      const driveRes = await fetch(embedUrl, {
        method: 'GET',
        signal: controller.signal,
        headers: {
          Accept: 'text/html;q=0.9,*/*;q=0.1',
          'User-Agent': 'PORWANAS-IDCardLookup/1.0',
        },
      });

      if (!driveRes.ok) {
        res.status(404).json({ found: false, error: 'Folder Drive tidak dapat diakses.' });
        return;
      }

      const buffer = await driveRes.arrayBuffer();
      if (buffer.byteLength > 2 * 1024 * 1024) {
        res.status(413).json({ found: false, error: 'Ukuran daftar folder melebihi batas.' });
        return;
      }

      const html = new TextDecoder('utf-8').decode(buffer);
      const entryRegex =
        /id="entry-([a-zA-Z0-9_-]+)"[\s\S]*?<div class="flip-entry-title">([^<]+)<\/div>/g;

      let match: RegExpExecArray | null;
      let found: { fileId: string; fileName: string } | null = null;
      while ((match = entryRegex.exec(html)) !== null) {
        const fileId = match[1];
        const fileName = decodeHtmlEntities(match[2].trim());
        const upper = fileName.toUpperCase();
        if (upper.startsWith('ID_CARD_') && upper.endsWith('.PDF')) {
          found = { fileId, fileName };
          break;
        }
      }

      res.setHeader('Cache-Control', 'no-store');
      if (!found) {
        res.json({ found: false });
        return;
      }

      res.json({
        found: true,
        fileId: found.fileId,
        fileName: found.fileName,
        viewUrl: `https://drive.google.com/file/d/${found.fileId}/view`,
        previewUrl: `https://drive.google.com/file/d/${found.fileId}/preview`,
        downloadUrl: `https://drive.google.com/uc?export=download&id=${found.fileId}`,
      });
    } catch (err) {
      const msg =
        err instanceof Error && err.name === 'AbortError'
          ? 'Waktu pemeriksaan folder Google Drive habis.'
          : 'Gagal membaca isi folder Google Drive.';
      res.status(502).json({ found: false, error: msg });
    } finally {
      clearTimeout(timer);
    }
  });

  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath, { index: false }));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server berjalan di http://localhost:${PORT}`);
  });
}

createServer().catch((err) => {
  console.error('Gagal menjalankan server:', err);
  process.exit(1);
});
