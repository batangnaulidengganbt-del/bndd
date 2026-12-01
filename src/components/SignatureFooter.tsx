import React, { useState } from 'react';
import { PenTool, X } from 'lucide-react';
import {
  CompanySettings,
  RoleSignatureProfile,
  UserRole,
} from '../types';
import { SignaturePad } from './SignaturePad';

interface SignatureFooterProps {
  title?: string;
  roles: UserRole[];
  roleSignatures: Record<UserRole, RoleSignatureProfile>;
  companySettings: CompanySettings;
}

export const SignatureFooter: React.FC<SignatureFooterProps> = ({
  title = 'Pengesahan & Tanda Tangan Pejabat Perusahaan',
  roles,
  roleSignatures,
  companySettings,
}) => {
  const colsClass =
    roles.length <= 2
      ? 'grid-cols-1 sm:grid-cols-2'
      : roles.length === 3
      ? 'grid-cols-1 sm:grid-cols-3'
      : 'grid-cols-2 sm:grid-cols-3 lg:grid-cols-4';

  return (
    <div className="rounded-lg border border-slate-200 bg-white p-5">
      <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-slate-100 pb-3">
        <h3 className="text-sm font-semibold text-slate-900">{title}</h3>
        <span className="text-[11px] text-slate-500">
          {companySettings.companyName} · {new Date().toLocaleDateString('id-ID')}
        </span>
      </div>

      <div className={`mt-5 grid gap-5 ${colsClass}`}>
        {roles.map((roleKey) => {
          const sig = roleSignatures[roleKey];
          if (!sig) return null;
          const resolvedName =
            roleKey === UserRole.OWNER
              ? companySettings.ownerName || sig.nama
              : sig.nama;
          return (
            <div
              key={roleKey}
              className="flex flex-col items-center justify-between rounded-md border border-slate-100 bg-slate-50/50 px-3 py-4 text-center"
            >
              <div className="text-[11px] font-semibold text-slate-700">
                {sig.jabatan}
              </div>

              <div className="my-3 flex h-20 w-full items-center justify-center">
                {sig.ttdDataUrl ? (
                  <img
                    src={sig.ttdDataUrl}
                    alt={`TTD ${resolvedName}`}
                    referrerPolicy="no-referrer"
                    className="max-h-20 max-w-[160px] object-contain"
                  />
                ) : null}
              </div>

              <div className="w-full border-t border-slate-300 pt-2">
                <div className="text-xs font-bold text-slate-900">
                  ( {resolvedName} )
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};

interface MySignatureModalProps {
  open: boolean;
  profile: RoleSignatureProfile;
  companySettings: CompanySettings;
  onClose: () => void;
  onSave: (payload: {
    nama: string;
    jabatan: string;
    ttdDataUrl: string;
  }) => Promise<void>;
}

export const MySignatureModal: React.FC<MySignatureModalProps> = ({
  open,
  profile,
  companySettings,
  onClose,
  onSave,
}) => {
  const [nama, setNama] = useState(
    profile.role === UserRole.OWNER
      ? companySettings.ownerName || profile.nama
      : profile.nama
  );
  const [jabatan, setJabatan] = useState(profile.jabatan);
  const [ttdDataUrl, setTtdDataUrl] = useState(profile.ttdDataUrl);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!nama.trim()) {
      setError('Nama lengkap pejabat wajib diisi.');
      return;
    }
    setSaving(true);
    try {
      await onSave({
        nama: nama.trim(),
        jabatan: jabatan.trim() || profile.jabatan,
        ttdDataUrl,
      });
      onClose();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Gagal menyimpan tanda tangan.'
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="no-print fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
      role="dialog"
      aria-modal="true"
    >
      <div className="max-h-[90vh] w-full max-w-md overflow-y-auto rounded-lg border border-slate-200 bg-white p-6 shadow-lg">
        <div className="flex items-center justify-between border-b border-slate-100 pb-3">
          <h3 className="flex items-center gap-2 text-base font-semibold text-slate-900">
            <PenTool className="h-4 w-4 text-slate-600" />
            Tanda Tangan (TTD) &amp; Nama Saya
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <p className="mt-2 text-xs text-slate-600">
          Nama dan TTD ini tampil pada lembar pengesahan laporan sesuai jabatan masing-masing.
        </p>

        {error && (
          <div className="mt-3 rounded border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-4 space-y-3.5 text-xs">
          <div>
            <label className="mb-1 block font-semibold text-slate-700">
              Nama Lengkap (Sesuai TTD)
            </label>
            <input
              type="text"
              required
              value={nama}
              onChange={(e) => setNama(e.target.value)}
              className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-900"
            />
          </div>

          <div>
            <label className="mb-1 block font-semibold text-slate-700">
              Jabatan Resmi
            </label>
            <input
              type="text"
              required
              value={jabatan}
              onChange={(e) => setJabatan(e.target.value)}
              className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-900"
            />
          </div>

          <SignaturePad
            label="Goresan Tanda Tangan (TTD)"
            value={ttdDataUrl}
            onChange={setTtdDataUrl}
          />

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-md border border-slate-300 bg-white px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={saving}
              className="rounded-md px-4 py-2 text-xs font-medium text-white hover:opacity-90 disabled:opacity-60"
              style={{ backgroundColor: companySettings.primaryColor }}
            >
              {saving ? 'Menyimpan...' : 'Simpan Nama & TTD'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
