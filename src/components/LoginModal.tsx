import React, { useEffect, useState } from 'react';
import { Eye, EyeOff, Lock, X } from 'lucide-react';
import { AdminAccount, verifyAdminCredentials } from '../config/admins';

interface LoginModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: (admin: AdminAccount) => void;
}

export function LoginModal({ isOpen, onClose, onSuccess }: LoginModalProps) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    setError(null);
    setPassword('');
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!email.trim() || !password) {
      setError('Masukkan email dan kata sandi admin.');
      return;
    }

    setSubmitting(true);
    try {
      const result = await verifyAdminCredentials(email, password);
      if (result.ok) {
        setEmail('');
        setPassword('');
        onSuccess(result.admin);
      } else {
        setError(result.error);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memverifikasi akun admin.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#0B1E3D]/45 p-4 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="admin-login-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-[410px] overflow-hidden rounded-xl border border-[#D5E3F7] bg-white shadow-2xl shadow-[#0B1E3D]/20"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4 border-b border-[#D5E3F7] bg-gradient-to-r from-[#FFFFFF] to-[#F1F6FE] px-6 py-4">
          <div className="flex items-center gap-3">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md bg-gradient-to-br from-[#0046B8] to-[#0A66FF] text-white shadow-sm shadow-[#0A66FF]/20">
              <Lock className="h-4 w-4" strokeWidth={2.2} />
            </span>
            <div>
              <h2 id="admin-login-title" className="font-display text-[18px] font-bold text-[#0B1E3D]">
                Login Admin
              </h2>
              <p className="text-[12px] text-[#475D7A]">PORWANAS XV Lampung 2027</p>
            </div>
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

        <form onSubmit={handleSubmit} className="space-y-4 px-6 py-5">
          <p className="text-[13px] leading-relaxed text-[#475D7A]">
            Masuk sebagai admin untuk membuka rincian data atlet, berkas persyaratan, link tinjau,
            dan ekspor CSV.
          </p>

          {error && (
            <div className="rounded-md border border-[#F1CACA] bg-[#FFF5F5] px-3.5 py-2.5 text-[13px] text-[#9B1C1C]">
              {error}
            </div>
          )}

          <div>
            <label
              htmlFor="admin-email"
              className="mb-1.5 block text-[12.5px] font-semibold text-[#0B1E3D]"
            >
              Email Admin
            </label>
            <input
              id="admin-email"
              type="email"
              autoComplete="username"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="admin@email.com"
              className="w-full rounded-md border border-[#CFE0FA] bg-[#F6FAFF] px-3 py-2 text-[13.5px] text-[#0B1E3D] placeholder:text-[#7892B5] focus:border-[#0A66FF] focus:bg-white focus:outline-none"
            />
          </div>

          <div>
            <label
              htmlFor="admin-password"
              className="mb-1.5 block text-[12.5px] font-semibold text-[#0B1E3D]"
            >
              Kata Sandi
            </label>
            <div className="relative">
              <input
                id="admin-password"
                type={showPassword ? 'text' : 'password'}
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Masukkan kata sandi"
                className="w-full rounded-md border border-[#CFE0FA] bg-[#F6FAFF] py-2 pr-10 pl-3 text-[13.5px] text-[#0B1E3D] placeholder:text-[#7892B5] focus:border-[#0A66FF] focus:bg-white focus:outline-none"
              />
              <button
                type="button"
                aria-label={showPassword ? 'Sembunyikan sandi' : 'Lihat sandi'}
                onClick={() => setShowPassword((prev) => !prev)}
                className="absolute top-1/2 right-2.5 -translate-y-1/2 rounded p-1 text-[#6B85A8] hover:text-[#0B1E3D]"
              >
                {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full rounded-md bg-gradient-to-r from-[#0046B8] to-[#0A66FF] px-4 py-2.5 text-[13.5px] font-semibold text-white shadow-sm shadow-[#0A66FF]/20 transition-opacity hover:opacity-95 disabled:opacity-60"
          >
            {submitting ? 'Memverifikasi...' : 'Masuk'}
          </button>
        </form>
      </div>
    </div>
  );
}
