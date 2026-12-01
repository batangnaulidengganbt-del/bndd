import React, { useState } from 'react';
import {
  Check,
  CloudUpload,
  Copy,
  Database,
  ExternalLink,
  FileSpreadsheet,
  FolderOpen,
  Globe,
  RefreshCw,
} from 'lucide-react';
import { generateAppsScriptCode } from '../lib/appsScriptTemplate';
import { CompanySettings, SheetsSyncConfig } from '../types';

interface GoogleSheetsSyncSectionProps {
  sheetsConfig: SheetsSyncConfig;
  companySettings: CompanySettings;
  workspaceConnected: boolean;
  workspaceEmail: string | null;
  cloudDbConnected: boolean;
  cloudDbEmail: string | null;
  canConfigure: boolean;
  onConnectCloudDb: () => Promise<void>;
  onGoogleSignIn: () => Promise<void>;
  onGoogleLogout: () => Promise<void>;
  onRequestCreateSpreadsheet: () => void;
  onRequestSyncSpreadsheet: (spreadsheetId: string) => void;
  onRequestBackupToDrive: () => void;
  onSaveConfig: (payload: {
    spreadsheetId?: string;
    spreadsheetUrl?: string;
    hrdNotificationEmail?: string;
  }) => Promise<void>;
}

export const GoogleSheetsSyncSection: React.FC<GoogleSheetsSyncSectionProps> = ({
  sheetsConfig,
  companySettings,
  workspaceConnected,
  workspaceEmail,
  cloudDbConnected,
  cloudDbEmail,
  canConfigure,
  onConnectCloudDb,
  onGoogleSignIn,
  onGoogleLogout,
  onRequestCreateSpreadsheet,
  onRequestSyncSpreadsheet,
  onRequestBackupToDrive,
  onSaveConfig,
}) => {
  const [spreadsheetIdInput, setSpreadsheetIdInput] = useState(
    sheetsConfig.spreadsheetId
  );
  const [hrdEmailInput, setHrdEmailInput] = useState(
    sheetsConfig.hrdNotificationEmail
  );
  const [copied, setCopied] = useState(false);
  const [saving, setSaving] = useState(false);

  const appsScriptCode = generateAppsScriptCode(
    hrdEmailInput || sheetsConfig.hrdNotificationEmail
  );

  const handleCopyScript = async () => {
    await navigator.clipboard.writeText(appsScriptCode);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const cleanId = spreadsheetIdInput.trim();
      await onSaveConfig({
        spreadsheetId: cleanId,
        spreadsheetUrl: cleanId
          ? `https://docs.google.com/spreadsheets/d/${cleanId}/edit`
          : '',
        hrdNotificationEmail: hrdEmailInput.trim(),
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Cloud Database (Firestore) & Hosting Card */}
      <div className="rounded-lg border border-slate-200 bg-white p-5">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="space-y-1">
            <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
              <Database className="h-4 w-4 text-emerald-600" />
              <span>Database Cloud (Firebase Firestore) &amp; Hosting Produksi</span>
            </div>
            <p className="text-xs text-slate-600">
              {cloudDbConnected
                ? `Sinkronisasi database real-time aktif menggunakan akun ${cloudDbEmail || 'Google'}. Seluruh perubahan data Operasional, Timbangan, Keuangan, Petty Cash, dan HRD tersimpan permanen di Cloud Firestore.`
                : 'Hubungkan akun Google Anda untuk mengaktifkan penyimpanan permanen Cloud Firestore agar seluruh perubahan data tetap tersimpan lintas perangkat, sesi, dan hosting.'}
            </p>
            <div className="flex flex-wrap items-center gap-3 pt-1 text-[11px] text-slate-500">
              <span className="inline-flex items-center gap-1">
                <Globe className="h-3.5 w-3.5 text-blue-600" />
                Hosting: <strong className="text-slate-700">{window.location.origin}</strong>
              </span>
              <span className="font-mono-tabular">
                Status:{' '}
                <strong
                  className={
                    cloudDbConnected ? 'text-emerald-700' : 'text-amber-700'
                  }
                >
                  {cloudDbConnected ? 'Terhubung & Tersinkron' : 'Belum Terhubung'}
                </strong>
              </span>
            </div>
          </div>

          <div className="shrink-0">
            {cloudDbConnected ? (
              <button
                type="button"
                onClick={() => void onGoogleLogout()}
                className="rounded-md border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                Putuskan Akun Google
              </button>
            ) : (
              <button
                type="button"
                onClick={() => void onConnectCloudDb()}
                className="inline-flex items-center gap-2 rounded-md px-4 py-2 text-xs font-semibold text-white hover:opacity-90"
                style={{ backgroundColor: companySettings.primaryColor }}
              >
                <Database className="h-3.5 w-3.5" />
                Hubungkan Database Cloud
              </button>
            )}
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left: Google Workspace OAuth, Sheets & Google Drive */}
        <div className="space-y-5 rounded-lg border border-slate-200 bg-white p-6 lg:col-span-5">
          <div className="border-b border-slate-100 pb-4">
            <h3 className="text-base font-semibold text-slate-900">
              Penyimpanan Google Drive, Google Sheets & Gmail
            </h3>
            <p className="mt-1 text-xs leading-relaxed text-slate-600">
              Hubungkan akun Google Anda untuk menyimpan data perusahaan di Google Sheets, mencadangkan arsip & laporan PDF ke Google Drive, serta mengirim notifikasi email cuti via Gmail.
            </p>
          </div>

          {!workspaceConnected ? (
            <div className="space-y-3 rounded-md border border-slate-200 bg-slate-50 p-4">
              <div className="text-xs font-medium text-slate-700">
                Status: Belum terhubung ke Google Workspace
              </div>
              <button
                type="button"
                onClick={onGoogleSignIn}
                className="gsi-material-button"
              >
                <div className="gsi-material-button-state"></div>
                <div className="gsi-material-button-content-wrapper">
                  <div className="gsi-material-button-icon">
                    <svg
                      version="1.1"
                      xmlns="http://www.w3.org/2000/svg"
                      viewBox="0 0 48 48"
                      style={{ display: 'block' }}
                    >
                      <path
                        fill="#EA4335"
                        d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
                      ></path>
                      <path
                        fill="#4285F4"
                        d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
                      ></path>
                      <path
                        fill="#FBBC05"
                        d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
                      ></path>
                      <path
                        fill="#34A853"
                        d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
                      ></path>
                      <path fill="none" d="M0 0h48v48H0z"></path>
                    </svg>
                  </div>
                  <span className="gsi-material-button-contents">
                    Sign in with Google
                  </span>
                </div>
              </button>
            </div>
          ) : (
            <div className="space-y-3 rounded-md border border-emerald-200 bg-emerald-50/70 p-4">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <div className="text-xs font-semibold text-emerald-800">
                    Google Drive, Sheets & Gmail Terhubung
                  </div>
                  <div className="text-[11px] text-emerald-700">
                    Akun: {workspaceEmail || 'Pengguna Google'}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={onGoogleLogout}
                  className="rounded border border-emerald-300 bg-white px-2.5 py-1 text-[11px] font-medium text-emerald-800 hover:bg-emerald-50"
                >
                  Putuskan
                </button>
              </div>

              {canConfigure && (
                <div className="flex flex-wrap gap-2 pt-1">
                  <button
                    type="button"
                    onClick={onRequestCreateSpreadsheet}
                    className="inline-flex items-center gap-1.5 rounded-md px-3 py-2 text-xs font-medium text-white hover:opacity-90"
                    style={{ backgroundColor: companySettings.primaryColor }}
                  >
                    <FileSpreadsheet className="h-3.5 w-3.5" />
                    Buat Google Sheet Baru
                  </button>
                  {(spreadsheetIdInput || sheetsConfig.spreadsheetId) && (
                    <button
                      type="button"
                      onClick={() =>
                        onRequestSyncSpreadsheet(
                          spreadsheetIdInput.trim() || sheetsConfig.spreadsheetId
                        )
                      }
                      className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-800 hover:bg-slate-50"
                    >
                      <RefreshCw className="h-3.5 w-3.5" />
                      Sinkronkan Sheet
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={onRequestBackupToDrive}
                    className="inline-flex items-center gap-1.5 rounded-md border border-blue-300 bg-white px-3 py-2 text-xs font-medium text-blue-800 hover:bg-blue-50"
                  >
                    <CloudUpload className="h-3.5 w-3.5" />
                    Simpan Cadangan Data ke Google Drive
                  </button>
                </div>
              )}
            </div>
          )}

          {/* Google Drive Status */}
          <div className="rounded-md border border-slate-200 bg-slate-50 p-3.5 text-xs">
            <div className="flex items-center gap-1.5 font-semibold text-slate-800">
              <FolderOpen className="h-3.5 w-3.5 text-slate-600" />
              Folder Arsip Google Drive
            </div>
            {sheetsConfig.driveFolderUrl ? (
              <div className="mt-1.5 space-y-1">
                <a
                  href={sheetsConfig.driveFolderUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 font-medium text-blue-700 hover:underline"
                >
                  Buka Folder Google Drive
                  <ExternalLink className="h-3 w-3" />
                </a>
                {sheetsConfig.lastDriveBackupAt && (
                  <div className="text-[11px] text-slate-500">
                    Cadangan terakhir:{' '}
                    <span className="font-mono-tabular">
                      {sheetsConfig.lastDriveBackupAt}
                    </span>
                  </div>
                )}
                {sheetsConfig.lastDriveFileUrl && (
                  <div>
                    <a
                      href={sheetsConfig.lastDriveFileUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-700 hover:underline"
                    >
                      Lihat File Cadangan Terbaru
                      <ExternalLink className="h-3 w-3" />
                    </a>
                  </div>
                )}
              </div>
            ) : (
              <p className="mt-1 text-[11px] text-slate-500">
                Folder Google Drive akan dibuat otomatis saat Anda menyimpan cadangan data atau laporan PDF ke Drive.
              </p>
            )}
          </div>

          <form onSubmit={handleSaveSettings} className="space-y-3 text-xs">
            <div>
              <label className="mb-1 block font-semibold text-slate-700">
                ID Google Spreadsheet
              </label>
              <input
                type="text"
                disabled={!canConfigure}
                value={spreadsheetIdInput}
                onChange={(e) => setSpreadsheetIdInput(e.target.value)}
                placeholder="Tempel Spreadsheet ID atau buat baru di atas"
                className="font-mono-tabular w-full rounded-md border border-slate-300 px-3 py-2 text-xs text-slate-900 disabled:bg-slate-50"
              />
              {sheetsConfig.spreadsheetUrl && (
                <a
                  href={sheetsConfig.spreadsheetUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="mt-1.5 inline-flex items-center gap-1 text-[11px] font-medium text-blue-700 hover:underline"
                >
                  Buka Google Spreadsheet
                  <ExternalLink className="h-3 w-3" />
                </a>
              )}
            </div>

            <div>
              <label className="mb-1 block font-semibold text-slate-700">
                Email Penerima Notifikasi Cuti Otomatis
              </label>
              <input
                type="email"
                disabled={!canConfigure}
                value={hrdEmailInput}
                onChange={(e) => setHrdEmailInput(e.target.value)}
                className="w-full rounded-md border border-slate-300 px-3 py-2 text-xs text-slate-900 disabled:bg-slate-50"
              />
            </div>

            {sheetsConfig.lastSyncedAt && (
              <div className="text-[11px] text-slate-500">
                Terakhir disinkronkan ke Sheet:{' '}
                <span className="font-mono-tabular">
                  {sheetsConfig.lastSyncedAt}
                </span>{' '}
                oleh {sheetsConfig.lastSyncedBy}
              </div>
            )}

            {canConfigure && (
              <button
                type="submit"
                disabled={saving}
                className="rounded-md border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-800 hover:bg-slate-50"
              >
                {saving ? 'Menyimpan...' : 'Simpan Pengaturan Sheet'}
              </button>
            )}
          </form>
        </div>

        {/* Right: Ready-to-Deploy Google Apps Script (Code.gs) */}
        <div className="rounded-lg border border-slate-200 bg-white p-6 lg:col-span-7">
          <div className="flex flex-col gap-3 border-b border-slate-100 pb-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h3 className="text-base font-semibold text-slate-900">
                Google Apps Script (Code.gs) & Trigger Email Cuti
              </h3>
              <p className="mt-1 text-xs text-slate-600">
                Salin skrip berikut ke menu <strong>Extensions &gt; Apps Script</strong> di Google Spreadsheet Anda untuk mengaktifkan Web App dan trigger email otomatis.
              </p>
            </div>
            <button
              type="button"
              onClick={handleCopyScript}
              className="inline-flex items-center gap-1.5 rounded-md px-3.5 py-2 text-xs font-medium text-white hover:opacity-90 whitespace-nowrap shrink-0"
              style={{ backgroundColor: companySettings.primaryColor }}
            >
              {copied ? (
                <>
                  <Check className="h-3.5 w-3.5" />
                  Tersalin
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5" />
                  Salin Code.gs
                </>
              )}
            </button>
          </div>

          <pre className="font-mono-tabular mt-4 max-h-96 overflow-auto rounded-md border border-slate-200 bg-slate-900 p-4 text-[11px] leading-relaxed text-slate-100">
            <code>{appsScriptCode}</code>
          </pre>

          <div className="mt-4 grid grid-cols-1 gap-3 border-t border-slate-100 pt-4 text-xs text-slate-600 sm:grid-cols-3">
            <div>
              <div className="font-semibold text-slate-900">1. Siapkan Sheet</div>
              <p className="mt-0.5 text-[11px]">
                Jalankan fungsi{' '}
                <code className="font-mono-tabular">setupSheets()</code> atau klik Buat Google Sheet Baru di panel kiri.
              </p>
            </div>
            <div>
              <div className="font-semibold text-slate-900">
                2. Trigger Email
              </div>
              <p className="mt-0.5 text-[11px]">
                Jalankan{' '}
                <code className="font-mono-tabular">setupTriggers()</code> agar setiap baris cuti baru otomatis mengirim email.
              </p>
            </div>
            <div>
              <div className="font-semibold text-slate-900">
                3. Simpan di Drive
              </div>
              <p className="mt-0.5 text-[11px]">
                Gunakan tombol Simpan Cadangan Data atau Ekspor PDF ke Google Drive untuk arsip otomatis.
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
