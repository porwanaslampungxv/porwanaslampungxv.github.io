/**
 * Daftar akun admin yang diizinkan membuka tampilan penuh (detail atlet, berkas,
 * email, tanggal lahir, keterangan verifikator, link folder Drive, link tinjau admin,
 * dan ekspor CSV).
 *
 * Cara menambahkan admin baru secara manual di tab "<> Code":
 * 1. Buat hash SHA-256 dari: "porwanas-xv-lampung-2027:" + SANDI_ANDA
 *    (bisa lewat terminal: node -e "const c=require('crypto');console.log(c.createHash('sha256').update('porwanas-xv-lampung-2027:SANDI_BARU').digest('hex'))"
 *     atau lewat situs generator SHA-256 online).
 * 2. Tambahkan satu objek baru ke dalam array ADMIN_ACCOUNTS di bawah ini.
 */

export interface AdminAccount {
  email: string;
  label: string;
  passwordHash: string;
}

const HASH_SALT = 'porwanas-xv-lampung-2027:';

export const ADMIN_ACCOUNTS: AdminAccount[] = [
  {
    email: 'porwanaslampungxv@gmail.com',
    label: 'Admin Utama PORWANAS XV',
    passwordHash: '9792c075bbbc32543d215dcde87689be03631413461231ddbaeec8e7a02b444d',
  },
  // Contoh menambah admin baru:
  // {
  //   email: 'admin2@contoh.com',
  //   label: 'Verifikator 2',
  //   passwordHash: 'ISI_HASH_SHA256_DI_SINI',
  // },
];

function timingSafeEqualHex(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

async function sha256Hex(value: string): Promise<string> {
  if (!window.crypto || !window.crypto.subtle) {
    throw new Error('Browser tidak mendukung verifikasi keamanan (gunakan HTTPS atau localhost).');
  }
  const encoded = new TextEncoder().encode(value);
  const digest = await window.crypto.subtle.digest('SHA-256', encoded);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export function findAdminByEmail(email: string): AdminAccount | null {
  const normalized = email.trim().toLowerCase();
  if (!normalized) return null;
  return ADMIN_ACCOUNTS.find((acc) => acc.email.trim().toLowerCase() === normalized) || null;
}

export async function verifyAdminCredentials(
  email: string,
  password: string
): Promise<{ ok: true; admin: AdminAccount } | { ok: false; error: string }> {
  const account = findAdminByEmail(email);
  const enteredHash = await sha256Hex(HASH_SALT + password);

  if (!account) {
    return { ok: false, error: 'Email atau kata sandi admin tidak sesuai.' };
  }

  const matched = timingSafeEqualHex(enteredHash, account.passwordHash.trim().toLowerCase());
  if (!matched) {
    return { ok: false, error: 'Email atau kata sandi admin tidak sesuai.' };
  }

  return { ok: true, admin: account };
}
