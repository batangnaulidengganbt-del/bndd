import React, { useState } from 'react';
import { User } from 'firebase/auth';
import {
  Database,
  Eye,
  EyeOff,
  HardHat,
  KeyRound,
  Lock,
  Mountain,
  Scale,
  ShieldCheck,
  Truck,
  UserCheck,
} from 'lucide-react';
import quarryLoginBackdrop from '../assets/images/quarry_login_backdrop_1796104423454.jpg';
import { firebaseDatabaseGoogleSignIn } from '../lib/googleWorkspace';
import {
  AuthUser,
  CompanySettings,
  ROLE_DEFINITIONS,
  RoleDefinition,
} from '../types';

interface LoginViewProps {
  initialized: boolean;
  backendAvailable?: boolean;
  companySettings: CompanySettings;
  onLoginSuccess: (token: string, user: AuthUser) => void;
  onStaticCloudLogin?: (firebaseUser: User, roleDef: RoleDefinition) => void;
}

export const LoginView: React.FC<LoginViewProps> = ({
  initialized,
  backendAvailable = true,
  companySettings,
  onLoginSuccess,
  onStaticCloudLogin,
}) => {
  const [username, setUsername] = useState('');
  const [staticRoleUsername, setStaticRoleUsername] = useState(
    ROLE_DEFINITIONS[0].username
  );
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const primaryColor = companySettings.primaryColor || '#1C1917';
  const rawBgColor = (companySettings.loginBgColor || '').trim();
  const hasCustomSolidColor =
    Boolean(rawBgColor) &&
    rawBgColor.toLowerCase() !== '#f8fafc' &&
    rawBgColor.toLowerCase() !== '#f4f2ee';
  const customBgImage = companySettings.loginBgDataUrl || '';
  const activeBackdropImage =
    customBgImage || (!hasCustomSolidColor ? quarryLoginBackdrop : '');

  const selectedStaticRoleDef =
    ROLE_DEFINITIONS.find((r) => r.username === staticRoleUsername) ||
    ROLE_DEFINITIONS[0];

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (!backendAvailable) {
      await handleCloudGoogleSignIn();
      return;
    }

    if (!username.trim() || !password) {
      setError('Username dan password wajib diisi.');
      return;
    }

    if (!initialized && password.trim().length < 6) {
      setError('Password aktivasi minimal 6 karakter.');
      return;
    }

    if (!initialized && password !== confirmPassword) {
      setError('Konfirmasi password tidak cocok.');
      return;
    }

    setSubmitting(true);
    try {
      const endpoint = initialized ? '/api/auth/login' : '/api/auth/setup';
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          username: username.trim(),
          password,
        }),
      });
      const data = (await res.json()) as {
        token?: string;
        user?: AuthUser;
        error?: string;
      };
      if (!res.ok || !data.token || !data.user) {
        setError(
          data.error || 'Autentikasi gagal. Periksa kembali data Anda.'
        );
        return;
      }
      onLoginSuccess(data.token, data.user);
    } catch {
      setError('Gagal terhubung ke server portal.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleCloudGoogleSignIn = async () => {
    setError('');
    setSubmitting(true);
    try {
      const user = await firebaseDatabaseGoogleSignIn();
      onStaticCloudLogin?.(user, selectedStaticRoleDef);
    } catch {
      setError('Login Google untuk Cloud Database dibatalkan atau gagal.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="relative flex min-h-screen items-stretch overflow-hidden"
      style={
        activeBackdropImage
          ? {
              backgroundColor: rawBgColor || '#17191C',
              backgroundImage: `url(${activeBackdropImage})`,
              backgroundSize: 'cover',
              backgroundPosition: 'center',
            }
          : { backgroundColor: rawBgColor || '#17191C' }
      }
    >
      {/* Measured contrast scrim over quarry photography or custom backdrop */}
      {activeBackdropImage && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-gradient-to-r from-stone-950/88 via-stone-950/68 to-stone-950/55"
        />
      )}

      <div className="relative z-10 mx-auto flex w-full max-w-6xl flex-col justify-center gap-8 px-4 py-10 sm:px-8 lg:flex-row lg:items-center lg:justify-between lg:gap-12">
        {/* Left Editorial Quarry Showcase */}
        <div className="max-w-xl space-y-6 text-white">
          <div className="flex items-center gap-3.5">
            {companySettings.logoDataUrl ? (
              <img
                src={companySettings.logoDataUrl}
                alt={`Logo ${companySettings.companyName}`}
                referrerPolicy="no-referrer"
                className="h-12 w-12 shrink-0 rounded-lg border border-white/20 bg-white/95 object-contain p-1.5"
              />
            ) : (
              <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-lg border border-amber-400/40 bg-amber-500/20 text-amber-300">
                <Mountain className="h-6 w-6" />
              </div>
            )}
            <div className="min-w-0">
              <div className="font-display truncate text-lg font-bold tracking-tight text-white">
                {companySettings.companyName || 'Portal Tambang Material'}
              </div>
              <div className="text-xs text-stone-300">
                Pemilik: {companySettings.ownerName} · Sistem Manajemen Tambang &amp; Quarry
              </div>
            </div>
          </div>

          <div className="space-y-3">
            <h1 className="font-display text-3xl font-bold leading-tight tracking-tight text-white sm:text-4xl">
              Kendali Operasional Tambang Material, Jembatan Timbang &amp; Keuangan Terpadu
            </h1>
            <p className="max-w-lg text-sm leading-relaxed text-stone-200/90">
              Satu portal kerja untuk memantau produksi batu pecah dan pasir, penimbangan truk masuk-keluar, slip pembayaran 4-ply, kas operasional, hingga administrasi tenaga kerja lapangan.
            </p>
          </div>

          <div className="grid grid-cols-1 gap-3 border-t border-white/15 pt-5 sm:grid-cols-3">
            <div className="space-y-1">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-amber-300">
                <Scale className="h-3.5 w-3.5" />
                <span>Jembatan Timbang</span>
              </div>
              <p className="text-xs leading-relaxed text-stone-300">
                Bruto, tarra, netto, durasi area, dan slip 4-ply.
              </p>
            </div>
            <div className="space-y-1">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-amber-300">
                <Truck className="h-3.5 w-3.5" />
                <span>Operasional Quarry</span>
              </div>
              <p className="text-xs leading-relaxed text-stone-300">
                Jadwal penggalian, crusher, alat berat, dan hauling.
              </p>
            </div>
            <div className="space-y-1">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-amber-300">
                <HardHat className="h-3.5 w-3.5" />
                <span>HRD &amp; Keuangan</span>
              </div>
              <p className="text-xs leading-relaxed text-stone-300">
                Absensi kru tambang, BPJS, petty cash, dan jurnal.
              </p>
            </div>
          </div>
        </div>

        {/* Right Login Form Panel */}
        <div className="w-full max-w-md shrink-0 rounded-xl border border-stone-200/90 bg-[#FCFBF9] p-6 shadow-2xl sm:p-8">
          <div className="mb-6 border-b border-[#E7E3DA] pb-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-display text-xl font-bold text-stone-900">
                {!backendAvailable
                  ? 'Masuk Portal Cloud'
                  : initialized
                  ? 'Masuk ke Sistem Tambang'
                  : 'Aktivasi Keamanan Portal'}
              </h2>
              <Database className="h-4 w-4 shrink-0 text-amber-600" />
            </div>
            <p className="mt-1 text-xs leading-relaxed text-stone-600">
              {!backendAvailable
                ? 'Masuk menggunakan akun Google terverifikasi untuk mengelola Database Cloud.'
                : initialized
                ? 'Gunakan username dan password akun divisi Anda untuk membuka portal.'
                : 'Portal siap diaktifkan. Tetapkan password akses awal untuk mulai mengelola sistem.'}
            </p>
          </div>

          {error && (
            <div
              role="alert"
              className="mb-5 rounded-md border border-red-200 bg-red-50 px-4 py-3 text-xs font-medium text-red-700"
            >
              {error}
            </div>
          )}

          {!backendAvailable ? (
            <div className="space-y-4">
              <div>
                <label
                  htmlFor="static-role-select"
                  className="mb-1.5 block text-xs font-semibold text-stone-700"
                >
                  Masuk Sebagai
                </label>
                <select
                  id="static-role-select"
                  value={staticRoleUsername}
                  onChange={(e) => setStaticRoleUsername(e.target.value)}
                  className="w-full rounded-md border border-stone-300 bg-white px-3 py-2.5 text-sm text-stone-900 focus:border-amber-600 focus:outline-none focus:ring-1 focus:ring-amber-600"
                >
                  {ROLE_DEFINITIONS.map((role) => (
                    <option key={role.role} value={role.username}>
                      {role.username === 'owner'
                        ? `Owner (${companySettings.ownerName})`
                        : role.label}
                    </option>
                  ))}
                </select>
              </div>
              <button
                type="button"
                disabled={submitting}
                onClick={() => void handleCloudGoogleSignIn()}
                className="flex w-full items-center justify-center gap-2 rounded-md px-4 py-2.5 text-sm font-semibold text-white transition-opacity hover:opacity-90 disabled:opacity-60"
                style={{ backgroundColor: primaryColor }}
              >
                <Database className="h-4 w-4" />
                {submitting
                  ? 'Menghubungkan ke Cloud...'
                  : 'Masuk dengan Google & Buka Database Cloud'}
              </button>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label
                  htmlFor="login-username"
                  className="mb-1.5 block text-xs font-semibold text-stone-700"
                >
                  Username
                </label>
                <div className="relative">
                  <UserCheck className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-stone-400" />
                  <input
                    id="login-username"
                    type="text"
                    autoComplete="username"
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    placeholder="Masukkan username"
                    className="w-full rounded-md border border-stone-300 bg-white py-2.5 pl-9 pr-3 text-sm text-stone-900 placeholder:text-stone-400 focus:border-amber-600 focus:outline-none focus:ring-1 focus:ring-amber-600"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="login-password"
                  className="mb-1.5 block text-xs font-semibold text-stone-700"
                >
                  {initialized
                    ? 'Password'
                    : 'Buat Password Portal (min. 6 karakter)'}
                </label>
                <div className="relative">
                  <Lock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-stone-400" />
                  <input
                    id="login-password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete={
                      initialized ? 'current-password' : 'new-password'
                    }
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Masukkan password"
                    className="w-full rounded-md border border-stone-300 bg-white py-2.5 pl-9 pr-10 text-sm text-stone-900 placeholder:text-stone-400 focus:border-amber-600 focus:outline-none focus:ring-1 focus:ring-amber-600"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-1 text-stone-400 hover:text-stone-700"
                    aria-label={
                      showPassword ? 'Sembunyikan password' : 'Lihat password'
                    }
                  >
                    {showPassword ? (
                      <EyeOff className="h-4 w-4" />
                    ) : (
                      <Eye className="h-4 w-4" />
                    )}
                  </button>
                </div>
              </div>

              {!initialized && (
                <div>
                  <label
                    htmlFor="confirm-password"
                    className="mb-1.5 block text-xs font-semibold text-stone-700"
                  >
                    Konfirmasi Password Portal
                  </label>
                  <div className="relative">
                    <KeyRound className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-stone-400" />
                    <input
                      id="confirm-password"
                      type={showPassword ? 'text' : 'password'}
                      autoComplete="new-password"
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      placeholder="Ulangi password"
                      className="w-full rounded-md border border-stone-300 bg-white py-2.5 pl-9 pr-3 text-sm text-stone-900 placeholder:text-stone-400 focus:border-amber-600 focus:outline-none focus:ring-1 focus:ring-amber-600"
                    />
                  </div>
                </div>
              )}

              <button
                type="submit"
                disabled={submitting}
                className="mt-2 flex w-full items-center justify-center gap-2 rounded-md px-4 py-2.5 text-sm font-semibold text-white transition-opacity hover:opacity-90 disabled:opacity-60"
                style={{ backgroundColor: primaryColor }}
              >
                <ShieldCheck className="h-4 w-4" />
                {submitting
                  ? 'Memverifikasi...'
                  : initialized
                  ? 'Masuk ke Portal Tambang'
                  : 'Aktifkan Portal & Masuk'}
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};
