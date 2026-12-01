import React, { useState } from 'react';
import {
  Check,
  Image as ImageIcon,
  KeyRound,
  Palette,
  PenTool,
  RotateCcw,
  Trash2,
  Upload,
  UserCog,
} from 'lucide-react';
import { resizeImageFileToDataUrl } from '../lib/imageUtils';
import {
  CompanySettings,
  ROLE_DEFINITIONS,
  RoleSignatureProfile,
  UserRole,
} from '../types';
import { SignaturePad } from './SignaturePad';

interface AppSettingsSectionProps {
  settings: CompanySettings;
  roleSignatures: Record<UserRole, RoleSignatureProfile>;
  onSaveSettings: (payload: Partial<CompanySettings>) => Promise<void>;
  onResetRolePassword: (username: string, newPassword: string) => Promise<void>;
  onSaveRoleSignature: (
    role: UserRole,
    payload: { nama: string; jabatan: string; ttdDataUrl: string }
  ) => Promise<void>;
  onResetAllData?: () => Promise<void>;
}

const COLOR_PRESETS = [
  { label: 'Tambang Material (Basalt & Amber)', primary: '#1C1917', accent: '#D97706' },
  { label: 'Amber Industri', primary: '#451A03', accent: '#D97706' },
  { label: 'Navy Korporat', primary: '#0F2942', accent: '#1D4ED8' },
  { label: 'Emerald Bisnis', primary: '#064E3B', accent: '#059669' },
  { label: 'Slate Grafit', primary: '#1E293B', accent: '#0284C7' },
  { label: 'Marun Eksekutif', primary: '#4C0519', accent: '#BE123C' },
];

const LOGIN_BG_PRESETS = [
  { label: 'Batu Kapur / Quarry Default', color: '#f4f2ee' },
  { label: 'Basalt Gelap', color: '#17191c' },
  { label: 'Biru Navy', color: '#0f172a' },
  { label: 'Emerald Gelap', color: '#064e3b' },
];

export const AppSettingsSection: React.FC<AppSettingsSectionProps> = ({
  settings,
  roleSignatures,
  onSaveSettings,
  onResetRolePassword,
  onSaveRoleSignature,
  onResetAllData,
}) => {
  const [companyName, setCompanyName] = useState(settings.companyName);
  const [ownerName, setOwnerName] = useState(settings.ownerName);
  const [logoDataUrl, setLogoDataUrl] = useState(settings.logoDataUrl);
  const [primaryColor, setPrimaryColor] = useState(settings.primaryColor);
  const [accentColor, setAccentColor] = useState(settings.accentColor);
  const [loginBgColor, setLoginBgColor] = useState(
    settings.loginBgColor || '#f8fafc'
  );
  const [loginBgDataUrl, setLoginBgDataUrl] = useState(
    settings.loginBgDataUrl || ''
  );
  const [ringkasanSubjudul, setRingkasanSubjudul] = useState(
    settings.ringkasanSubjudul || 'Operasional Tambang Material & Jembatan Timbang'
  );
  const [ringkasanJudul, setRingkasanJudul] = useState(
    settings.ringkasanJudul ||
      'Ringkasan Produksi Material, Tonase Muatan & Kas Lapangan'
  );
  const [ringkasanDeskripsi, setRingkasanDeskripsi] = useState(
    settings.ringkasanDeskripsi ||
      'Pantau arus keluar-masuk armada truk material, realisasi pekerjaan quarry, arus kas, serta kehadiran tenaga kerja lapangan secara langsung.'
  );
  const [saving, setSaving] = useState(false);
  const [uploadError, setUploadError] = useState('');
  const [bgUploadError, setBgUploadError] = useState('');

  // Password management state
  const [targetUsername, setTargetUsername] = useState('owner');
  const [newPassword, setNewPassword] = useState('');
  const [savingPass, setSavingPass] = useState(false);
  const [passMessage, setPassMessage] = useState('');

  // Role Signature Management state
  const [selectedSigRole, setSelectedSigRole] = useState<UserRole>(
    UserRole.OWNER
  );
  const currentSig = roleSignatures[selectedSigRole];
  const [sigNama, setSigNama] = useState(
    currentSig?.nama || settings.ownerName || ''
  );
  const [sigJabatan, setSigJabatan] = useState(currentSig?.jabatan || 'Owner');
  const [sigDataUrl, setSigDataUrl] = useState(currentSig?.ttdDataUrl || '');
  const [savingSig, setSavingSig] = useState(false);
  const [sigMessage, setSigMessage] = useState('');

  // Full Reset confirmation state
  const [confirmResetStep, setConfirmResetStep] = useState(false);
  const [resettingAll, setResettingAll] = useState(false);
  const [resetError, setResetError] = useState('');

  const handleSelectSigRole = (nextRole: UserRole) => {
    setSelectedSigRole(nextRole);
    setSigMessage('');
    const nextSig = roleSignatures[nextRole];
    setSigNama(
      nextRole === UserRole.OWNER
        ? settings.ownerName || nextSig?.nama || ''
        : nextSig?.nama || ''
    );
    setSigJabatan(nextSig?.jabatan || '');
    setSigDataUrl(nextSig?.ttdDataUrl || '');
  };

  const handleLogoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadError('');
    try {
      const dataUrl = await resizeImageFileToDataUrl(
        file,
        320,
        320,
        'image/png',
        0.9
      );
      setLogoDataUrl(dataUrl);
    } catch (err) {
      setUploadError(
        err instanceof Error ? err.message : 'Gagal memproses gambar logo.'
      );
    }
  };

  const handleLoginBgUpload = async (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setBgUploadError('');
    try {
      let dataUrl = await resizeImageFileToDataUrl(
        file,
        1440,
        900,
        'image/jpeg',
        0.72
      );
      if (dataUrl.length > 340000) {
        dataUrl = await resizeImageFileToDataUrl(
          file,
          1024,
          640,
          'image/jpeg',
          0.52
        );
      }
      if (dataUrl.length > 345000) {
        setBgUploadError(
          'Ukuran gambar background setelah kompresi masih melebihi batas. Pilih gambar dengan resolusi atau detail lebih sederhana.'
        );
        return;
      }
      setLoginBgDataUrl(dataUrl);
    } catch (err) {
      setBgUploadError(
        err instanceof Error
          ? err.message
          : 'Gagal memproses gambar background login.'
      );
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await onSaveSettings({
        companyName: companyName.trim(),
        ownerName: ownerName.trim(),
        logoDataUrl,
        primaryColor,
        accentColor,
        loginBgColor: /^#[0-9a-fA-F]{6}$/.test(loginBgColor)
          ? loginBgColor
          : '#f8fafc',
        loginBgDataUrl,
        ringkasanSubjudul: ringkasanSubjudul.trim(),
        ringkasanJudul: ringkasanJudul.trim(),
        ringkasanDeskripsi: ringkasanDeskripsi.trim(),
      });
    } finally {
      setSaving(false);
    }
  };

  const handlePasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setPassMessage('');
    if (newPassword.trim().length < 6) {
      setPassMessage('Password minimal 6 karakter.');
      return;
    }
    setSavingPass(true);
    try {
      await onResetRolePassword(targetUsername, newPassword.trim());
      setNewPassword('');
      setPassMessage(
        `Password akun "${targetUsername}" berhasil diperbarui.`
      );
    } catch (err) {
      setPassMessage(
        err instanceof Error ? err.message : 'Gagal memperbarui password.'
      );
    } finally {
      setSavingPass(false);
    }
  };

  const handleSignatureSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSigMessage('');
    if (!sigNama.trim()) {
      setSigMessage('Nama pejabat wajib diisi.');
      return;
    }
    setSavingSig(true);
    try {
      await onSaveRoleSignature(selectedSigRole, {
        nama: sigNama.trim(),
        jabatan: sigJabatan.trim() || selectedSigRole,
        ttdDataUrl: sigDataUrl,
      });
      setSigMessage(
        `Nama & TTD untuk ${sigJabatan || selectedSigRole} (${sigNama.trim()}) berhasil disimpan.`
      );
    } catch (err) {
      setSigMessage(
        err instanceof Error ? err.message : 'Gagal menyimpan tanda tangan.'
      );
    } finally {
      setSavingSig(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Branding, Owner Name, Logo & Theme Colors */}
        <form
          onSubmit={handleSave}
          className="space-y-6 rounded-lg border border-slate-200 bg-white p-6 lg:col-span-7"
        >
          <div className="border-b border-slate-100 pb-4">
            <h3 className="text-base font-semibold text-slate-900">
              Pengaturan Identitas, Logo Perusahaan &amp; Warna Tampilan
            </h3>
            <p className="mt-1 text-xs text-slate-600">
              Atur nama perusahaan, nama Owner, unggah logo resmi perusahaan, dan sesuaikan warna tema aplikasi.
            </p>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                Nama Perusahaan
              </label>
              <input
                type="text"
                required
                value={companyName}
                onChange={(e) => setCompanyName(e.target.value)}
                className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-blue-700 focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold text-slate-700">
                <UserCog className="h-3.5 w-3.5 text-slate-500" />
                Nama Owner (Pemilik)
              </label>
              <input
                type="text"
                required
                value={ownerName}
                onChange={(e) => setOwnerName(e.target.value)}
                placeholder="Contoh: Nama Pemilik Perusahaan"
                className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-blue-700 focus:outline-none"
              />
            </div>
          </div>

          {/* Ringkasan Perusahaan (Beranda) */}
          <div className="space-y-3 rounded-md border border-slate-200 bg-slate-50 p-4">
            <div className="flex items-center justify-between gap-2">
              <div>
                <div className="text-xs font-semibold text-slate-800">
                  Ringkasan Perusahaan (Tampilan Beranda)
                </div>
                <p className="mt-0.5 text-[11px] text-slate-500">
                  Teks utama yang ditampilkan pada halaman Ringkasan Perusahaan untuk Pimpinan &amp; Operator.
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setRingkasanSubjudul(
                    'Operasional Tambang Material & Jembatan Timbang'
                  );
                  setRingkasanJudul(
                    'Ringkasan Produksi Material, Tonase Muatan & Kas Lapangan'
                  );
                  setRingkasanDeskripsi(
                    'Pantau arus keluar-masuk armada truk material, realisasi pekerjaan quarry, arus kas, serta kehadiran tenaga kerja lapangan secara langsung.'
                  );
                }}
                className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-600 hover:text-slate-900 shrink-0"
              >
                <RotateCcw className="h-3 w-3" />
                Reset Default
              </button>
            </div>
            <div className="space-y-2.5 text-xs">
              <div>
                <label className="mb-1 block font-medium text-slate-700">
                  Subjudul Operasional
                </label>
                <input
                  type="text"
                  maxLength={160}
                  value={ringkasanSubjudul}
                  onChange={(e) => setRingkasanSubjudul(e.target.value)}
                  className="w-full rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs text-slate-900"
                />
              </div>
              <div>
                <label className="mb-1 block font-medium text-slate-700">
                  Judul Ringkasan Perusahaan
                </label>
                <input
                  type="text"
                  maxLength={200}
                  value={ringkasanJudul}
                  onChange={(e) => setRingkasanJudul(e.target.value)}
                  className="w-full rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs text-slate-900"
                />
              </div>
              <div>
                <label className="mb-1 block font-medium text-slate-700">
                  Deskripsi Ringkasan
                </label>
                <textarea
                  rows={2}
                  maxLength={1000}
                  value={ringkasanDeskripsi}
                  onChange={(e) => setRingkasanDeskripsi(e.target.value)}
                  className="w-full rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs text-slate-900"
                />
              </div>
            </div>
          </div>

          {/* Logo Perusahaan */}
          <div className="rounded-md border border-slate-200 bg-slate-50 p-4">
            <div className="text-xs font-semibold text-slate-800">
              Gambar Logo Perusahaan
            </div>
            <p className="mt-0.5 text-[11px] text-slate-500">
              Logo akan tampil pada halaman login, header sidebar, dan kop laporan PDF (PNG/JPG/WEBP).
            </p>

            <div className="mt-3 flex flex-wrap items-center gap-4">
              <div className="flex h-16 w-16 items-center justify-center overflow-hidden rounded-md border border-slate-200 bg-white">
                {logoDataUrl ? (
                  <img
                    src={logoDataUrl}
                    alt="Preview Logo Perusahaan"
                    referrerPolicy="no-referrer"
                    className="h-full w-full object-contain p-1"
                  />
                ) : (
                  <span className="text-[11px] text-slate-400">Tanpa Logo</span>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50">
                  <Upload className="h-3.5 w-3.5" />
                  Unggah Logo Perusahaan
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    onChange={handleLogoUpload}
                    className="hidden"
                  />
                </label>
                {logoDataUrl && (
                  <button
                    type="button"
                    onClick={() => setLogoDataUrl('')}
                    className="rounded-md border border-red-200 bg-white px-3 py-2 text-xs font-medium text-red-700 hover:bg-red-50"
                  >
                    Hapus Logo
                  </button>
                )}
              </div>
            </div>
            {uploadError && (
              <p className="mt-2 text-xs font-medium text-red-600">
                {uploadError}
              </p>
            )}
          </div>

          {/* Warna Tampilan */}
          <div className="space-y-4 rounded-md border border-slate-200 bg-slate-50 p-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-800">
                <Palette className="h-3.5 w-3.5 text-slate-600" />
                Warna Tampilan Aplikasi
              </div>
              <button
                type="button"
                onClick={() => {
                  setPrimaryColor('#0F2942');
                  setAccentColor('#1D4ED8');
                }}
                className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-600 hover:text-slate-900"
              >
                <RotateCcw className="h-3 w-3" />
                Reset Default
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              {COLOR_PRESETS.map((preset) => {
                const selected =
                  primaryColor.toLowerCase() === preset.primary.toLowerCase();
                return (
                  <button
                    key={preset.label}
                    type="button"
                    onClick={() => {
                      setPrimaryColor(preset.primary);
                      setAccentColor(preset.accent);
                    }}
                    className={`flex items-center gap-2 rounded-md border px-2.5 py-2 text-left text-xs transition-colors ${
                      selected
                        ? 'border-slate-900 bg-white font-semibold text-slate-900'
                        : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300'
                    }`}
                  >
                    <span
                      className="h-4 w-4 shrink-0 rounded-sm border border-black/10"
                      style={{ backgroundColor: preset.primary }}
                    />
                    <span className="truncate">{preset.label}</span>
                  </button>
                );
              })}
            </div>

            <div className="grid grid-cols-1 gap-4 pt-1 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  Warna Utama (Sidebar &amp; Tombol Utama)
                </label>
                <div className="flex items-center gap-2">
                  <input
                    type="color"
                    value={primaryColor}
                    onChange={(e) => setPrimaryColor(e.target.value)}
                    className="h-9 w-12 cursor-pointer rounded border border-slate-300 bg-white p-0.5"
                  />
                  <input
                    type="text"
                    value={primaryColor}
                    onChange={(e) => setPrimaryColor(e.target.value)}
                    className="font-mono-tabular w-full rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs text-slate-900"
                  />
                </div>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  Warna Aksen (Tautan &amp; Sorotan)
                </label>
                <div className="flex items-center gap-2">
                  <input
                    type="color"
                    value={accentColor}
                    onChange={(e) => setAccentColor(e.target.value)}
                    className="h-9 w-12 cursor-pointer rounded border border-slate-300 bg-white p-0.5"
                  />
                  <input
                    type="text"
                    value={accentColor}
                    onChange={(e) => setAccentColor(e.target.value)}
                    className="font-mono-tabular w-full rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs text-slate-900"
                  />
                </div>
              </div>
            </div>
          </div>

          {/* Background Halaman Login (khusus Operator) */}
          <div className="space-y-4 rounded-md border border-slate-200 bg-slate-50 p-4">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-800">
                <ImageIcon className="h-3.5 w-3.5 text-slate-600" />
                Background Halaman Login
              </div>
              <button
                type="button"
                onClick={() => {
                  setLoginBgColor('#f8fafc');
                  setLoginBgDataUrl('');
                  setBgUploadError('');
                }}
                className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-600 hover:text-slate-900"
              >
                <RotateCcw className="h-3 w-3" />
                Reset Default
              </button>
            </div>
            <p className="text-[11px] text-slate-500">
              Pilih warna latar atau unggah gambar background khusus untuk tampilan halaman login portal.
            </p>

            {/* Preview Background Login */}
            <div
              className="relative flex h-32 items-center justify-center overflow-hidden rounded-md border border-slate-300"
              style={
                loginBgDataUrl
                  ? {
                      backgroundColor: loginBgColor,
                      backgroundImage: `url(${loginBgDataUrl})`,
                      backgroundSize: 'cover',
                      backgroundPosition: 'center',
                    }
                  : { backgroundColor: loginBgColor }
              }
            >
              {loginBgDataUrl && (
                <div className="absolute inset-0 bg-slate-950/25" />
              )}
              <div className="relative z-10 rounded-md border border-slate-200 bg-white/95 px-4 py-2.5 text-center shadow-sm">
                <div className="text-xs font-bold text-slate-900">
                  {companyName || 'Portal Perusahaan'}
                </div>
                <div className="text-[10px] text-slate-500">
                  Pratinjau Kartu Login
                </div>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {LOGIN_BG_PRESETS.map((preset) => {
                const selected =
                  loginBgColor.toLowerCase() === preset.color.toLowerCase() &&
                  !loginBgDataUrl;
                return (
                  <button
                    key={preset.label}
                    type="button"
                    onClick={() => setLoginBgColor(preset.color)}
                    className={`flex items-center gap-2 rounded-md border px-2.5 py-1.5 text-left text-[11px] transition-colors ${
                      selected
                        ? 'border-slate-900 bg-white font-semibold text-slate-900'
                        : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300'
                    }`}
                  >
                    <span
                      className="h-3.5 w-3.5 shrink-0 rounded-sm border border-slate-300"
                      style={{ backgroundColor: preset.color }}
                    />
                    <span className="truncate">{preset.label}</span>
                  </button>
                );
              })}
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 sm:items-end">
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  Warna Background Login
                </label>
                <div className="flex items-center gap-2">
                  <input
                    type="color"
                    value={
                      /^#[0-9a-fA-F]{6}$/.test(loginBgColor)
                        ? loginBgColor
                        : '#f8fafc'
                    }
                    onChange={(e) => setLoginBgColor(e.target.value)}
                    className="h-9 w-12 cursor-pointer rounded border border-slate-300 bg-white p-0.5"
                  />
                  <input
                    type="text"
                    value={loginBgColor}
                    onChange={(e) => setLoginBgColor(e.target.value)}
                    placeholder="#f8fafc"
                    className="font-mono-tabular w-full rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs text-slate-900"
                  />
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100">
                  <Upload className="h-3.5 w-3.5" />
                  {loginBgDataUrl
                    ? 'Ganti Gambar Background'
                    : 'Unggah Gambar Background'}
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    onChange={handleLoginBgUpload}
                    className="hidden"
                  />
                </label>
                {loginBgDataUrl && (
                  <button
                    type="button"
                    onClick={() => {
                      setLoginBgDataUrl('');
                      setBgUploadError('');
                    }}
                    className="inline-flex items-center gap-1 rounded-md border border-red-200 bg-white px-3 py-2 text-xs font-medium text-red-700 hover:bg-red-50"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Hapus Gambar
                  </button>
                )}
              </div>
            </div>

            {bgUploadError && (
              <p className="text-xs font-medium text-red-600">{bgUploadError}</p>
            )}
          </div>

          <div className="flex items-center justify-between border-t border-slate-100 pt-4">
            <div className="text-[11px] text-slate-500">
              Terakhir diubah:{' '}
              <span className="font-mono-tabular">{settings.updatedAt}</span>{' '}
              oleh {settings.updatedBy}
            </div>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-1.5 rounded-md px-4 py-2 text-xs font-semibold text-white transition-opacity hover:opacity-90 disabled:opacity-60"
              style={{ backgroundColor: primaryColor }}
            >
              <Check className="h-3.5 w-3.5" />
              {saving ? 'Menyimpan...' : 'Simpan Pengaturan Aplikasi'}
            </button>
          </div>
        </form>

        {/* Operator: Password Per Peran */}
        <div className="space-y-5 rounded-lg border border-slate-200 bg-white p-6 lg:col-span-5">
          <div className="border-b border-slate-100 pb-4">
            <h3 className="flex items-center gap-2 text-base font-semibold text-slate-900">
              <KeyRound className="h-4 w-4 text-slate-600" />
              Kelola Password Akun Peran
            </h3>
            <p className="mt-1 text-xs text-slate-600">
              Sebagai Operator, Anda dapat mengatur ulang password masing-masing akun pengguna secara aman.
            </p>
          </div>

          <form onSubmit={handlePasswordSubmit} className="space-y-3.5 text-xs">
            <div>
              <label className="mb-1 block font-semibold text-slate-700">
                Pilih Pengguna / Peran
              </label>
              <select
                value={targetUsername}
                onChange={(e) => setTargetUsername(e.target.value)}
                className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
              >
                {ROLE_DEFINITIONS.map((r) => (
                  <option key={r.username} value={r.username}>
                    {r.label} (@{r.username})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block font-semibold text-slate-700">
                Password Baru (minimal 6 karakter)
              </label>
              <input
                type="password"
                required
                minLength={6}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="Masukkan password baru"
                className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-900"
              />
            </div>

            {passMessage && (
              <div className="rounded border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-700">
                {passMessage}
              </div>
            )}

            <button
              type="submit"
              disabled={savingPass}
              className="w-full rounded-md border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50"
            >
              {savingPass ? 'Memperbarui...' : 'Perbarui Password Pengguna'}
            </button>
          </form>
        </div>
      </div>

      {/* Manajemen Nama & Tanda Tangan (TTD) Masing-Masing Pengguna */}
      <div className="rounded-lg border border-slate-200 bg-white p-6">
        <div className="border-b border-slate-100 pb-4">
          <h3 className="flex items-center gap-2 text-base font-semibold text-slate-900">
            <PenTool className="h-4 w-4 text-slate-600" />
            Manajemen Nama &amp; Tanda Tangan (TTD) Setiap Pengguna Peran
          </h3>
          <p className="mt-1 text-xs text-slate-600">
            Atur nama lengkap pejabat, jabatan, dan tanda tangan (TTD) untuk Owner, Admin Operasional, Finance, SPV, Direktur Utama, HRD, dan Admin Timbangan.
          </p>
        </div>

        <div className="mt-5 grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:col-span-6">
            {ROLE_DEFINITIONS.map((def) => {
              const sig = roleSignatures[def.role];
              const isSelected = selectedSigRole === def.role;
              const resolvedNama =
                def.role === UserRole.OWNER
                  ? settings.ownerName || sig?.nama || '-'
                  : sig?.nama || '-';
              return (
                <button
                  key={def.role}
                  type="button"
                  onClick={() => handleSelectSigRole(def.role)}
                  className={`flex items-center justify-between gap-3 rounded-md border p-3 text-left transition-colors ${
                    isSelected
                      ? 'border-blue-700 bg-blue-50/60'
                      : 'border-slate-200 bg-white hover:bg-slate-50'
                  }`}
                >
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-slate-900">
                      {def.label}
                    </div>
                    <div className="truncate text-[11px] text-slate-600">
                      {resolvedNama}
                    </div>
                  </div>
                  <div className="flex h-10 w-16 shrink-0 items-center justify-center rounded border border-slate-200 bg-slate-50">
                    {sig?.ttdDataUrl ? (
                      <img
                        src={sig.ttdDataUrl}
                        alt={`TTD ${def.label}`}
                        className="max-h-9 max-w-[58px] object-contain"
                      />
                    ) : (
                      <span className="text-[10px] text-slate-400">
                        Manual
                      </span>
                    )}
                  </div>
                </button>
              );
            })}
          </div>

          <form
            onSubmit={handleSignatureSubmit}
            className="space-y-3.5 rounded-md border border-slate-200 bg-slate-50 p-4 text-xs lg:col-span-6"
          >
            <div className="text-xs font-semibold text-slate-800">
              Ubah Nama &amp; TTD:{' '}
              {ROLE_DEFINITIONS.find((d) => d.role === selectedSigRole)?.label}
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block font-semibold text-slate-700">
                  Nama Lengkap (Sesuai TTD)
                </label>
                <input
                  type="text"
                  required
                  value={sigNama}
                  onChange={(e) => setSigNama(e.target.value)}
                  className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
                />
              </div>
              <div>
                <label className="mb-1 block font-semibold text-slate-700">
                  Jabatan Resmi
                </label>
                <input
                  type="text"
                  required
                  value={sigJabatan}
                  onChange={(e) => setSigJabatan(e.target.value)}
                  className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
                />
              </div>
            </div>

            <SignaturePad
              key={selectedSigRole}
              label={`Goresan TTD (${sigJabatan || selectedSigRole})`}
              value={sigDataUrl}
              onChange={setSigDataUrl}
            />

            {sigMessage && (
              <div className="rounded border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-800">
                {sigMessage}
              </div>
            )}

            <button
              type="submit"
              disabled={savingSig}
              className="inline-flex items-center gap-1.5 rounded-md px-4 py-2 text-xs font-semibold text-white hover:opacity-90 disabled:opacity-60"
              style={{ backgroundColor: primaryColor }}
            >
              <Check className="h-3.5 w-3.5" />
              {savingSig ? 'Menyimpan...' : 'Simpan Nama & TTD Peran'}
            </button>
          </form>
        </div>
      </div>

      {/* Reset Awal Web App (Kosongkan Seluruh Data) */}
      {onResetAllData && (
        <div className="rounded-lg border border-red-200 bg-white p-6">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h3 className="flex items-center gap-2 text-base font-semibold text-red-700">
                <Trash2 className="h-4 w-4" />
                Kosongkan Semua Data (Reset Awal Web App)
              </h3>
              <p className="mt-1 text-xs text-slate-600">
                Menghapus seluruh data operasional, timbangan, keuangan, jurnal, petty cash, karyawan, absensi, cuti, dan tanda tangan agar aplikasi bersih seperti baru dibuat.
              </p>
            </div>
            {!confirmResetStep && (
              <button
                type="button"
                onClick={() => {
                  setResetError('');
                  setConfirmResetStep(true);
                }}
                className="inline-flex shrink-0 items-center gap-1.5 rounded-md border border-red-300 bg-red-50 px-4 py-2 text-xs font-semibold text-red-700 hover:bg-red-100"
              >
                <Trash2 className="h-3.5 w-3.5" />
                Kosongkan Semua Data
              </button>
            )}
          </div>

          {confirmResetStep && (
            <div className="mt-4 rounded-md border border-red-200 bg-red-50 p-4 text-xs text-red-900">
              <div className="font-semibold">
                Konfirmasi: Kosongkan seluruh data lokal &amp; Database Cloud?
              </div>
              <p className="mt-1 text-red-700">
                Semua catatan transaksi dan kredensial portal akan dihapus dan Anda akan dikembalikan ke halaman aktivasi awal. Tindakan ini tidak dapat dibatalkan.
              </p>
              {resetError && (
                <p className="mt-2 font-semibold text-red-800">{resetError}</p>
              )}
              <div className="mt-3 flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={resettingAll}
                  onClick={async () => {
                    setResetError('');
                    setResettingAll(true);
                    try {
                      await onResetAllData();
                      setConfirmResetStep(false);
                    } catch (err) {
                      setResetError(
                        err instanceof Error
                          ? err.message
                          : 'Gagal mengosongkan data.'
                      );
                    } finally {
                      setResettingAll(false);
                    }
                  }}
                  className="inline-flex items-center gap-1.5 rounded-md bg-red-700 px-4 py-2 text-xs font-semibold text-white hover:bg-red-800 disabled:opacity-60"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  {resettingAll
                    ? 'Mengosongkan Data...'
                    : 'Ya, Kosongkan & Mulai dari Awal'}
                </button>
                <button
                  type="button"
                  disabled={resettingAll}
                  onClick={() => setConfirmResetStep(false)}
                  className="rounded-md border border-slate-300 bg-white px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
                >
                  Batal
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
