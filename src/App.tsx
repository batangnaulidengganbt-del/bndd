import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { User } from 'firebase/auth';
import {
  Activity,
  Banknote,
  Building2,
  CalendarClock,
  Database,
  Eye,
  FileSpreadsheet,
  LayoutDashboard,
  LogOut,
  Menu,
  Mountain,
  PenTool,
  Scale,
  Settings,
  ShieldPlus,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import { AppSettingsSection } from './components/AppSettingsSection';
import { ConfirmationModal } from './components/ConfirmationModal';
import { ExecutiveOverview } from './components/ExecutiveOverview';
import { FinanceSection } from './components/FinanceSection';
import { GoogleSheetsSyncSection } from './components/GoogleSheetsSyncSection';
import { HrdSection } from './components/HrdSection';
import { LoginView } from './components/LoginView';
import { OperationalSection } from './components/OperationalSection';
import { PettyCashSection } from './components/PettyCashSection';
import { MySignatureModal, SignatureFooter } from './components/SignatureFooter';
import { TimbanganSection } from './components/TimbanganSection';
import {
  BOOTSTRAPPED_ADMIN_EMAIL,
  DEFAULT_WORKSPACE_ID,
  ensureWorkspaceInitialized,
  fsAddAttendance,
  fsCreateLeaveOnly,
  fsCreatePettyCash,
  fsDeleteAttendance,
  fsDeleteFinancialRecord,
  fsDeleteJournalEntry,
  fsDeleteOperational,
  fsDeleteWeighbridge,
  fsFinanceReviewPettyCash,
  fsMarkLeaveEmailSent,
  fsOwnerDecisionPettyCash,
  fsResetWorkspaceToFresh,
  fsResubmitPettyCash,
  fsRevertPettyCash,
  fsSaveCompanySettings,
  fsSaveRoleSignature,
  fsSaveSheetsConfig,
  fsUpdateLeaveStatus,
  fsUpdateOperationalFinanceStatus,
  fsUpsertEmployee,
  fsUpsertFinancialRecord,
  fsUpsertJournalEntry,
  fsUpsertOperational,
  fsUpsertWeighbridge,
  fsWriteEmailLog,
  STATIC_FALLBACK_SETTINGS,
  STATIC_FALLBACK_SHEETS,
  subscribeWorkspaceData,
} from './lib/firestoreStore';
import {
  createCompanySpreadsheet,
  ensureCompanyDriveFolder,
  firebaseDatabaseGoogleSignIn,
  getWorkspaceAccessToken,
  googleWorkspaceLogout,
  googleWorkspaceSignIn,
  initWorkspaceAuth,
  onFirebaseUserChanged,
  sendLeaveNotificationEmail,
  syncAllDataToSpreadsheet,
  uploadBlobToGoogleDrive,
} from './lib/googleWorkspace';
import {
  AttendanceRecord,
  AuthUser,
  CompanySettings,
  DashboardPayload,
  Employee,
  FinancialRecord,
  LeaveRequest,
  ManualJournalEntry,
  OperationalActivity,
  PettyCashRequest,
  ROLE_DEFINITIONS,
  RoleDefinition,
  RoleSignatureProfile,
  SheetsSyncConfig,
  UserRole,
  WeighbridgeRecord,
} from './types';

interface NavItem {
  id: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}

type WorkspaceConfirmAction =
  | { type: 'create_sheet' }
  | { type: 'sync_sheet'; spreadsheetId: string }
  | { type: 'backup_drive' }
  | { type: 'upload_pdf_drive'; fileName: string; blob: Blob }
  | { type: 'send_leave_email'; leave: LeaveRequest }
  | null;

const DEFAULT_COMPANY_SETTINGS: CompanySettings = {
  companyName: 'Perusahaan Anda',
  ownerName: 'Nama Pemilik',
  logoDataUrl: '',
  primaryColor: '#0F2942',
  accentColor: '#1D4ED8',
  loginBgColor: '#f8fafc',
  loginBgDataUrl: '',
  ringkasanSubjudul: 'Operasional Tambang Material & Jembatan Timbang',
  ringkasanJudul: 'Ringkasan Produksi Material, Tonase Muatan & Kas Lapangan',
  ringkasanDeskripsi:
    'Pantau arus keluar-masuk armada truk material, realisasi pekerjaan quarry, arus kas, serta kehadiran tenaga kerja lapangan secara langsung.',
  updatedAt: '',
  updatedBy: '',
};

function getNavForRole(role: UserRole): NavItem[] {
  switch (role) {
    case UserRole.OPERATOR:
      return [
        { id: 'executive', label: 'Ringkasan Perusahaan', icon: LayoutDashboard },
        { id: 'operational', label: 'Kegiatan Operasional', icon: Activity },
        { id: 'timbangan', label: 'Admin Timbangan', icon: Scale },
        { id: 'petty_cash', label: 'Pengajuan Petty Cash', icon: Banknote },
        { id: 'finance', label: 'Keuangan & Akuntansi', icon: Wallet },
        { id: 'hrd_attendance', label: 'Absensi & Tidak Hadir', icon: Users },
        { id: 'hrd_employees', label: 'Karyawan & Pas Foto', icon: Users },
        { id: 'hrd_bpjs', label: 'Registrasi BPJS', icon: ShieldPlus },
        { id: 'hrd_leaves', label: 'Cuti & Email Otomatis', icon: CalendarClock },
        { id: 'sheets', label: 'Google Drive & Sheet', icon: FileSpreadsheet },
        { id: 'settings', label: 'Pengaturan Aplikasi', icon: Settings },
      ];
    case UserRole.ADMIN_OPERASIONAL:
      return [
        { id: 'operational', label: 'Dasbor Operasional', icon: Activity },
        { id: 'timbangan', label: 'Pantau Timbangan', icon: Scale },
        { id: 'petty_cash', label: 'Pengajuan Petty Cash', icon: Banknote },
        { id: 'hrd_leaves', label: 'Pengajuan Cuti', icon: CalendarClock },
        { id: 'sheets', label: 'Google Drive & Sheet', icon: FileSpreadsheet },
      ];
    case UserRole.ADMIN_TIMBANGAN:
      return [
        { id: 'timbangan', label: 'Dasbor Timbangan & SPB', icon: Scale },
        { id: 'sheets', label: 'Google Drive & Sheet', icon: FileSpreadsheet },
      ];
    case UserRole.FINANCE:
      return [
        { id: 'finance', label: 'Keuangan & Akuntansi', icon: Wallet },
        { id: 'petty_cash', label: 'Verifikasi Petty Cash', icon: Banknote },
        { id: 'operational', label: 'Pantau Operasional', icon: Activity },
        { id: 'sheets', label: 'Google Drive & Sheet', icon: FileSpreadsheet },
      ];
    case UserRole.SPV:
      return [
        { id: 'operational', label: 'Laporan Operasional', icon: Activity },
        { id: 'timbangan', label: 'Laporan Timbangan', icon: Scale },
      ];
    case UserRole.HRD:
      return [
        { id: 'hrd_attendance', label: 'Absensi & Tidak Hadir', icon: Users },
        { id: 'hrd_employees', label: 'Data & Pas Foto Karyawan', icon: Users },
        { id: 'hrd_bpjs', label: 'Registrasi BPJS', icon: ShieldPlus },
        { id: 'hrd_leaves', label: 'Cuti & Email Otomatis', icon: CalendarClock },
        { id: 'sheets', label: 'Google Drive & Sheet', icon: FileSpreadsheet },
      ];
    case UserRole.OWNER:
      return [
        { id: 'executive', label: 'Ringkasan Perusahaan', icon: LayoutDashboard },
        { id: 'petty_cash', label: 'Persetujuan Petty Cash', icon: Banknote },
        { id: 'operational', label: 'Kegiatan Operasional', icon: Activity },
        { id: 'timbangan', label: 'Laporan Timbangan', icon: Scale },
        { id: 'finance', label: 'Laporan Keuangan & Akuntansi', icon: Wallet },
        { id: 'hrd_attendance', label: 'Absensi & Izin', icon: Users },
        { id: 'hrd_employees', label: 'Karyawan & BPJS', icon: ShieldPlus },
      ];
    case UserRole.DIREKTUR_UTAMA:
      return [
        { id: 'executive', label: 'Ringkasan Perusahaan', icon: LayoutDashboard },
        { id: 'petty_cash', label: 'Pantau Petty Cash', icon: Banknote },
        { id: 'operational', label: 'Kegiatan Operasional', icon: Activity },
        { id: 'timbangan', label: 'Laporan Timbangan', icon: Scale },
        { id: 'finance', label: 'Laporan Keuangan & Akuntansi', icon: Wallet },
        { id: 'hrd_attendance', label: 'Absensi & Izin', icon: Users },
        { id: 'hrd_employees', label: 'Karyawan & BPJS', icon: ShieldPlus },
      ];
  }
}

function buildEmptyDashboard(user: AuthUser): DashboardPayload {
  const nowLabel = new Date().toLocaleString('id-ID');
  const sigs = {} as Record<UserRole, RoleSignatureProfile>;
  for (const def of ROLE_DEFINITIONS) {
    sigs[def.role] = {
      role: def.role,
      nama: def.label,
      jabatan: def.label,
      ttdDataUrl: '',
      updatedAt: nowLabel,
    };
  }
  return {
    user,
    companySettings: STATIC_FALLBACK_SETTINGS,
    roleSignatures: sigs,
    operationalActivities: [],
    weighbridgeRecords: [],
    financialRecords: [],
    journalEntries: [],
    pettyCashRequests: [],
    employees: [],
    attendanceRecords: [],
    leaveRequests: [],
    emailLogs: [],
    sheetsConfig: STATIC_FALLBACK_SHEETS,
  };
}

class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
  }
}

function isNotFoundError(err: unknown): boolean {
  return err instanceof ApiError && err.status === 404;
}

export default function App() {
  const [authStatusLoaded, setAuthStatusLoaded] = useState(false);
  const [backendAvailable, setBackendAvailable] = useState(true);
  const [portalInitialized, setPortalInitialized] = useState(true);
  const [publicSettings, setPublicSettings] = useState<CompanySettings>(
    DEFAULT_COMPANY_SETTINGS
  );
  const [authToken, setAuthToken] = useState<string | null>(null);
  const [currentUser, setCurrentUser] = useState<AuthUser | null>(null);
  const [dashboard, setDashboard] = useState<DashboardPayload | null>(null);
  const [activeTab, setActiveTab] = useState<string>('');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [loadingData, setLoadingData] = useState(false);
  const [feedbackBanner, setFeedbackBanner] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);

  // Firebase Auth & Cloud Firestore state
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [cloudDbConnected, setCloudDbConnected] = useState(false);

  // Google Workspace in-memory auth state
  const [workspaceConnected, setWorkspaceConnected] = useState(false);
  const [workspaceEmail, setWorkspaceEmail] = useState<string | null>(null);
  const [confirmAction, setConfirmAction] =
    useState<WorkspaceConfirmAction>(null);
  const [confirmBusy, setConfirmBusy] = useState(false);
  const [signatureModalOpen, setSignatureModalOpen] = useState(false);

  const showFeedback = useCallback(
    (type: 'success' | 'error', message: string) => {
      setFeedbackBanner({ type, message });
      setTimeout(() => {
        setFeedbackBanner((prev) => (prev?.message === message ? null : prev));
      }, 6000);
    },
    []
  );

  useEffect(() => {
    fetch('/api/auth/status')
      .then(async (res) => {
        const contentType = res.headers.get('content-type') || '';
        if (!res.ok || !contentType.includes('application/json')) {
          throw new Error('NO_BACKEND');
        }
        return (await res.json()) as {
          initialized: boolean;
          companySettings?: CompanySettings;
        };
      })
      .then((data) => {
        setBackendAvailable(true);
        setPortalInitialized(Boolean(data.initialized));
        if (data.companySettings) {
          setPublicSettings(data.companySettings);
        }
      })
      .catch(() => {
        setBackendAvailable(false);
        setPortalInitialized(true);
      })
      .finally(() => {
        setAuthStatusLoaded(true);
      });
  }, []);

  useEffect(() => {
    const unsubFb = onFirebaseUserChanged((user) => {
      setFirebaseUser(user);
      setCloudDbConnected(Boolean(user && user.emailVerified));
    });
    const unsubWs = initWorkspaceAuth(
      (user) => {
        setWorkspaceConnected(true);
        setWorkspaceEmail(user.email);
      },
      () => {
        setWorkspaceConnected(false);
        setWorkspaceEmail(null);
      }
    );
    return () => {
      unsubFb();
      unsubWs();
    };
  }, []);

  const hasInitialDashboard = Boolean(dashboard);

  useEffect(() => {
    if (!currentUser || !firebaseUser || !firebaseUser.emailVerified) return;
    if (backendAvailable && authToken !== 'cloud-static' && !hasInitialDashboard) {
      return;
    }

    let cancelled = false;
    let unsubFirestore: (() => void) | null = null;

    void (async () => {
      try {
        await ensureWorkspaceInitialized(
          firebaseUser,
          dashboard || undefined,
          DEFAULT_WORKSPACE_ID
        );
        if (cancelled) return;
        unsubFirestore = subscribeWorkspaceData(
          firebaseUser,
          (partial) => {
            setDashboard((prev) => {
              const base = prev || buildEmptyDashboard(currentUser);
              return {
                ...base,
                ...partial,
                user: currentUser,
              };
            });
            if (partial.companySettings) {
              setPublicSettings(partial.companySettings);
            }
            setLoadingData(false);
          },
          DEFAULT_WORKSPACE_ID
        );
      } catch (err) {
        if (!cancelled) {
          showFeedback(
            'error',
            err instanceof Error
              ? err.message
              : 'Gagal menyambungkan Database Cloud Firestore.'
          );
          setLoadingData(false);
        }
      }
    })();

    return () => {
      cancelled = true;
      unsubFirestore?.();
    };
    // Only re-attach when user, firebaseUser, or initial dashboard readiness changes
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentUser, firebaseUser, backendAvailable, authToken, hasInitialDashboard]);

  const fetchDashboard = useCallback(
    async (token: string) => {
      if (token === 'cloud-static') {
        setLoadingData(false);
        return;
      }
      setLoadingData(true);
      try {
        const res = await fetch('/api/dashboard', {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (res.status === 401) {
          setAuthToken(null);
          setCurrentUser(null);
          setDashboard(null);
          return;
        }
        const data = (await res.json()) as DashboardPayload;
        setDashboard(data);
        if (data.companySettings) {
          setPublicSettings(data.companySettings);
        }
      } catch {
        showFeedback('error', 'Gagal memuat data dasbor dari server.');
      } finally {
        setLoadingData(false);
      }
    },
    [showFeedback]
  );

  const handleLoginSuccess = (token: string, user: AuthUser) => {
    setPortalInitialized(true);
    setAuthToken(token);
    setCurrentUser(user);
    const nav = getNavForRole(user.role);
    setActiveTab(nav[0]?.id || 'operational');
    void fetchDashboard(token);
  };

  const handleStaticCloudLogin = (fbUser: User, roleDef: RoleDefinition) => {
    const authUser: AuthUser = {
      username: roleDef.username,
      role: roleDef.role,
      displayName: fbUser.displayName || roleDef.label,
      isReadOnly: roleDef.isReadOnly,
    };
    setFirebaseUser(fbUser);
    setCloudDbConnected(Boolean(fbUser.emailVerified));
    setAuthToken('cloud-static');
    setCurrentUser(authUser);
    setDashboard(buildEmptyDashboard(authUser));
    setLoadingData(true);
    const nav = getNavForRole(authUser.role);
    setActiveTab(nav[0]?.id || 'operational');
  };

  const handlePortalLogout = () => {
    setAuthToken(null);
    setCurrentUser(null);
    setDashboard(null);
    setActiveTab('');
    setMobileMenuOpen(false);
  };

  const isServerSession = Boolean(
    backendAvailable && authToken && authToken !== 'cloud-static'
  );
  const activeCloudUid =
    firebaseUser && firebaseUser.emailVerified ? firebaseUser.uid : null;

  const apiFetch = async <T,>(
    url: string,
    options: RequestInit = {}
  ): Promise<T> => {
    if (!authToken) {
      throw new Error('Sesi berakhir.');
    }
    const res = await fetch(url, {
      ...options,
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${authToken}`,
        ...(options.headers || {}),
      },
    });
    const data = (await res.json()) as T & { error?: string };
    if (!res.ok) {
      throw new ApiError(
        data.error || 'Permintaan gagal diproses.',
        res.status
      );
    }
    return data;
  };

  const navItems = useMemo(
    () => (currentUser ? getNavForRole(currentUser.role) : []),
    [currentUser]
  );

  const activeSettings = dashboard?.companySettings || publicSettings;

  const handleConnectCloudDb = async () => {
    try {
      const user = await firebaseDatabaseGoogleSignIn();
      setFirebaseUser(user);
      setCloudDbConnected(Boolean(user.emailVerified));
      showFeedback(
        'success',
        `Database Cloud Firestore terhubung (${user.email || 'Akun Google'}). Seluruh perubahan kini tersinkron ke cloud.`
      );
    } catch {
      showFeedback(
        'error',
        'Koneksi Database Cloud Firestore dibatalkan atau gagal.'
      );
    }
  };

  const handleGoogleSignIn = async () => {
    try {
      const result = await googleWorkspaceSignIn();
      if (result) {
        setWorkspaceConnected(true);
        setWorkspaceEmail(result.user.email);
        setFirebaseUser(result.user);
        setCloudDbConnected(Boolean(result.user.emailVerified));
        showFeedback(
          'success',
          `Terhubung ke Database Cloud, Google Drive, Sheets & Gmail (${result.user.email || 'Google Account'}).`
        );
      }
    } catch {
      showFeedback(
        'error',
        'Autentikasi Google Workspace dibatalkan atau gagal.'
      );
    }
  };

  const handleGoogleLogout = async () => {
    await googleWorkspaceLogout();
    setWorkspaceConnected(false);
    setWorkspaceEmail(null);
    setFirebaseUser(null);
    setCloudDbConnected(false);
    showFeedback('success', 'Koneksi Akun Google & Database Cloud diputuskan.');
  };

  const executeConfirmedWorkspaceAction = async () => {
    if (!confirmAction || !dashboard) return;
    const accessToken = getWorkspaceAccessToken();
    if (!accessToken) {
      setConfirmAction(null);
      showFeedback(
        'error',
        'Token Google Workspace tidak aktif. Silakan klik Sign in with Google terlebih dahulu.'
      );
      return;
    }

    setConfirmBusy(true);
    try {
      if (confirmAction.type === 'create_sheet') {
        const created = await createCompanySpreadsheet(
          accessToken,
          `SIM ${activeSettings.companyName}`
        );
        await syncAllDataToSpreadsheet(accessToken, created.spreadsheetId, {
          companySettings: activeSettings,
          roleSignatures: dashboard.roleSignatures,
          operationalActivities: dashboard.operationalActivities,
          weighbridgeRecords: dashboard.weighbridgeRecords,
          financialRecords: dashboard.financialRecords,
          journalEntries: dashboard.journalEntries,
          pettyCashRequests: dashboard.pettyCashRequests,
          employees: dashboard.employees,
          attendanceRecords: dashboard.attendanceRecords,
          leaveRequests: dashboard.leaveRequests,
        });
        if (isServerSession) {
          const savedCfg = await apiFetch<SheetsSyncConfig>('/api/sheets-config', {
            method: 'POST',
            body: JSON.stringify({
              spreadsheetId: created.spreadsheetId,
              spreadsheetUrl: created.spreadsheetUrl,
            }),
          });
          if (activeCloudUid) {
            await fsSaveSheetsConfig(DEFAULT_WORKSPACE_ID, activeCloudUid, savedCfg);
          }
          await fetchDashboard(authToken!);
        } else if (activeCloudUid) {
          await fsSaveSheetsConfig(DEFAULT_WORKSPACE_ID, activeCloudUid, {
            ...dashboard.sheetsConfig,
            spreadsheetId: created.spreadsheetId,
            spreadsheetUrl: created.spreadsheetUrl,
            lastSyncedAt: new Date().toLocaleString('id-ID'),
            lastSyncedBy: currentUser?.displayName || 'Admin',
          });
        }
        showFeedback(
          'success',
          'Google Spreadsheet baru berhasil dibuat dan seluruh data perusahaan telah disinkronkan.'
        );
      } else if (confirmAction.type === 'sync_sheet') {
        await syncAllDataToSpreadsheet(
          accessToken,
          confirmAction.spreadsheetId,
          {
            companySettings: activeSettings,
            roleSignatures: dashboard.roleSignatures,
            operationalActivities: dashboard.operationalActivities,
            weighbridgeRecords: dashboard.weighbridgeRecords,
            financialRecords: dashboard.financialRecords,
            journalEntries: dashboard.journalEntries,
            pettyCashRequests: dashboard.pettyCashRequests,
            employees: dashboard.employees,
            attendanceRecords: dashboard.attendanceRecords,
            leaveRequests: dashboard.leaveRequests,
          }
        );
        const sheetUrl = `https://docs.google.com/spreadsheets/d/${confirmAction.spreadsheetId}/edit`;
        if (isServerSession) {
          const savedCfg = await apiFetch<SheetsSyncConfig>('/api/sheets-config', {
            method: 'POST',
            body: JSON.stringify({
              spreadsheetId: confirmAction.spreadsheetId,
              spreadsheetUrl: sheetUrl,
            }),
          });
          if (activeCloudUid) {
            await fsSaveSheetsConfig(DEFAULT_WORKSPACE_ID, activeCloudUid, savedCfg);
          }
          await fetchDashboard(authToken!);
        } else if (activeCloudUid) {
          await fsSaveSheetsConfig(DEFAULT_WORKSPACE_ID, activeCloudUid, {
            ...dashboard.sheetsConfig,
            spreadsheetId: confirmAction.spreadsheetId,
            spreadsheetUrl: sheetUrl,
            lastSyncedAt: new Date().toLocaleString('id-ID'),
            lastSyncedBy: currentUser?.displayName || 'Admin',
          });
        }
        showFeedback(
          'success',
          'Sinkronisasi data ke Google Sheets berhasil diperbarui.'
        );
      } else if (confirmAction.type === 'backup_drive') {
        const folder = await ensureCompanyDriveFolder(
          accessToken,
          dashboard.sheetsConfig.driveFolderId
        );
        const backupPayload = {
          exportedAt: new Date().toISOString(),
          companySettings: activeSettings,
          roleSignatures: dashboard.roleSignatures,
          operationalActivities: dashboard.operationalActivities,
          weighbridgeRecords: dashboard.weighbridgeRecords,
          financialRecords: dashboard.financialRecords,
          journalEntries: dashboard.journalEntries,
          pettyCashRequests: dashboard.pettyCashRequests,
          employees: dashboard.employees,
          attendanceRecords: dashboard.attendanceRecords,
          leaveRequests: dashboard.leaveRequests,
        };
        const fileName = `cadangan-data-${new Date().toISOString().slice(0, 10)}.json`;
        const uploaded = await uploadBlobToGoogleDrive(
          accessToken,
          folder.folderId,
          fileName,
          'application/json',
          new Blob([JSON.stringify(backupPayload, null, 2)], {
            type: 'application/json',
          })
        );
        const backupTime = new Date().toLocaleString('id-ID');
        if (isServerSession) {
          const savedCfg = await apiFetch<SheetsSyncConfig>('/api/sheets-config', {
            method: 'POST',
            body: JSON.stringify({
              driveFolderId: folder.folderId,
              driveFolderUrl: folder.folderUrl,
              lastDriveBackupAt: backupTime,
              lastDriveFileUrl: uploaded.fileUrl,
            }),
          });
          if (activeCloudUid) {
            await fsSaveSheetsConfig(DEFAULT_WORKSPACE_ID, activeCloudUid, savedCfg);
          }
          await fetchDashboard(authToken!);
        } else if (activeCloudUid) {
          await fsSaveSheetsConfig(DEFAULT_WORKSPACE_ID, activeCloudUid, {
            ...dashboard.sheetsConfig,
            driveFolderId: folder.folderId,
            driveFolderUrl: folder.folderUrl,
            lastDriveBackupAt: backupTime,
            lastDriveFileUrl: uploaded.fileUrl,
          });
        }
        showFeedback(
          'success',
          `Cadangan lengkap data perusahaan (${fileName}) berhasil disimpan ke Google Drive.`
        );
      } else if (confirmAction.type === 'upload_pdf_drive') {
        const folder = await ensureCompanyDriveFolder(
          accessToken,
          dashboard.sheetsConfig.driveFolderId
        );
        const uploaded = await uploadBlobToGoogleDrive(
          accessToken,
          folder.folderId,
          confirmAction.fileName,
          'application/pdf',
          confirmAction.blob
        );
        const backupTime = new Date().toLocaleString('id-ID');
        if (isServerSession) {
          const savedCfg = await apiFetch<SheetsSyncConfig>('/api/sheets-config', {
            method: 'POST',
            body: JSON.stringify({
              driveFolderId: folder.folderId,
              driveFolderUrl: folder.folderUrl,
              lastDriveBackupAt: backupTime,
              lastDriveFileUrl: uploaded.fileUrl,
            }),
          });
          if (activeCloudUid) {
            await fsSaveSheetsConfig(DEFAULT_WORKSPACE_ID, activeCloudUid, savedCfg);
          }
          await fetchDashboard(authToken!);
        } else if (activeCloudUid) {
          await fsSaveSheetsConfig(DEFAULT_WORKSPACE_ID, activeCloudUid, {
            ...dashboard.sheetsConfig,
            driveFolderId: folder.folderId,
            driveFolderUrl: folder.folderUrl,
            lastDriveBackupAt: backupTime,
            lastDriveFileUrl: uploaded.fileUrl,
          });
        }
        showFeedback(
          'success',
          `Laporan PDF "${confirmAction.fileName}" berhasil disimpan ke Google Drive.`
        );
      } else if (confirmAction.type === 'send_leave_email') {
        const leave = confirmAction.leave;
        await sendLeaveNotificationEmail(
          accessToken,
          leave.emailRecipient,
          leave
        );
        if (isServerSession) {
          const res = await apiFetch<{ leave: LeaveRequest; emailLog: { id: string; leaveRequestId: string; recipient: string; subject: string; sentAt: string; channel: 'Gmail API'; status: 'Terkirim' } }>(
            `/api/leaves/${leave.id}/email-sent`,
            {
              method: 'POST',
              body: JSON.stringify({
                recipient: leave.emailRecipient,
                channel: 'Gmail API',
              }),
            }
          );
          if (activeCloudUid) {
            await fsMarkLeaveEmailSent(
              DEFAULT_WORKSPACE_ID,
              activeCloudUid,
              leave.id,
              res.emailLog
            );
          }
          await fetchDashboard(authToken!);
        } else if (activeCloudUid) {
          await fsMarkLeaveEmailSent(
            DEFAULT_WORKSPACE_ID,
            activeCloudUid,
            leave.id,
            {
              id: `MAIL-${Date.now().toString().slice(-4)}`,
              leaveRequestId: leave.id,
              recipient: leave.emailRecipient,
              subject: `[Pengajuan Cuti Baru] ${leave.namaKaryawan} — ${leave.jenisCuti} (${leave.jumlahHari} Hari)`,
              sentAt: new Date().toLocaleString('id-ID'),
              channel: 'Gmail API',
              status: 'Terkirim',
            }
          );
        }
        showFeedback(
          'success',
          `Notifikasi email pengajuan cuti ${leave.namaKaryawan} berhasil dikirim ke ${leave.emailRecipient}.`
        );
      }
      setConfirmAction(null);
    } catch (err) {
      showFeedback(
        'error',
        err instanceof Error ? err.message : 'Operasi Google Workspace gagal.'
      );
    } finally {
      setConfirmBusy(false);
    }
  };

  if (!authStatusLoaded) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#F4F2EE] text-sm font-medium text-stone-600">
        Memuat portal operasional tambang...
      </div>
    );
  }

  if (!authToken || !currentUser) {
    return (
      <LoginView
        initialized={portalInitialized}
        backendAvailable={backendAvailable}
        companySettings={publicSettings}
        onLoginSuccess={handleLoginSuccess}
        onStaticCloudLogin={handleStaticCloudLogin}
      />
    );
  }

  const activeNavLabel =
    navItems.find((n) => n.id === activeTab)?.label || 'Dasbor';

  const role = currentUser.role;
  const isOperator = role === UserRole.OPERATOR;
  const canEditOps = isOperator || role === UserRole.ADMIN_OPERASIONAL;
  const canEditTimbangan = isOperator || role === UserRole.ADMIN_TIMBANGAN;
  const canEditFinance = isOperator || role === UserRole.FINANCE;
  const canOwnerDecidePettyCash = isOperator || role === UserRole.OWNER;
  const canEditHrd = isOperator || role === UserRole.HRD;
  const canSubmitLeave =
    isOperator || role === UserRole.HRD || role === UserRole.ADMIN_OPERASIONAL;
  const canConfigureSheets =
    isOperator ||
    role === UserRole.ADMIN_OPERASIONAL ||
    role === UserRole.ADMIN_TIMBANGAN ||
    role === UserRole.FINANCE ||
    role === UserRole.HRD;
  const mySignatureProfile = dashboard?.roleSignatures?.[role];
  const displayPersonName =
    role === UserRole.OWNER
      ? `${activeSettings.ownerName} (Owner)`
      : mySignatureProfile?.nama
      ? `${mySignatureProfile.nama} (${currentUser.displayName})`
      : currentUser.displayName;
  const customPrimaryOverride =
    activeSettings.primaryColor &&
    activeSettings.primaryColor.toUpperCase() !== '#0F2942'
      ? activeSettings.primaryColor
      : null;

  const handleRevertPettyCash = async (
    id: string,
    targetStatus: 'Menunggu Persetujuan Owner' | 'Diajukan ke Finance',
    catatan: string
  ) => {
    if (!dashboard) return;
    const existing = dashboard.pettyCashRequests.find((p) => p.id === id);
    if (isServerSession) {
      try {
        await apiFetch(`/api/petty-cash/${encodeURIComponent(id)}/revert`, {
          method: 'PATCH',
          body: JSON.stringify({ targetStatus, catatan }),
        });
        if (!activeCloudUid) {
          await fetchDashboard(authToken!);
        }
      } catch (err) {
        if (!(activeCloudUid && isNotFoundError(err) && existing)) {
          throw err;
        }
      }
    }
    if (activeCloudUid && existing) {
      await fsRevertPettyCash(
        DEFAULT_WORKSPACE_ID,
        id,
        targetStatus,
        catatan,
        existing
      );
      if (existing.status === 'Ditutup / Disetujui') {
        const linkedRecords = dashboard.financialRecords.filter(
          (f) =>
            f.kategori === 'Petty Cash Operasional' &&
            (f.referensiOpsId === id ||
              f.deskripsi.includes(`Pencairan Petty Cash ${id}:`))
        );
        for (const rec of linkedRecords) {
          await fsDeleteFinancialRecord(DEFAULT_WORKSPACE_ID, rec.id);
        }
      }
    }
    showFeedback(
      'success',
      `Status pengajuan petty cash ${id} dikembalikan ke "${targetStatus}".`
    );
  };

  return (
    <div className="min-h-screen bg-[#F4F2EE] text-stone-900">
      <div className="flex min-h-screen">
        {/* Sidebar Desktop — Obsidian Basalt Rail */}
        <aside className="no-print hidden w-64 shrink-0 flex-col border-r border-stone-800 bg-[#17191C] text-stone-200 lg:flex">
          <div className="flex h-16 items-center gap-2.5 border-b border-stone-800/90 px-4">
            {activeSettings.logoDataUrl ? (
              <img
                src={activeSettings.logoDataUrl}
                alt={`Logo ${activeSettings.companyName}`}
                referrerPolicy="no-referrer"
                className="h-9 w-9 shrink-0 rounded-md border border-stone-700 bg-white object-contain p-0.5"
              />
            ) : (
              <div
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md border border-amber-500/35 bg-amber-500/15 text-amber-400"
                style={
                  customPrimaryOverride
                    ? { backgroundColor: customPrimaryOverride, color: '#ffffff', borderColor: 'transparent' }
                    : undefined
                }
              >
                <Mountain className="h-4.5 w-4.5" />
              </div>
            )}
            <span className="font-display truncate text-sm font-bold tracking-tight text-white">
              {activeSettings.companyName}
            </span>
          </div>

          <nav className="flex-1 space-y-1 p-3">
            {navItems.map((item) => {
              const Icon = item.icon;
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveTab(item.id)}
                  className={`flex w-full items-center gap-2.5 rounded-md px-3 py-2.5 text-left text-xs font-medium transition-colors whitespace-nowrap ${
                    isActive
                      ? 'bg-amber-600 text-white font-semibold'
                      : 'text-stone-300 hover:bg-stone-800/80 hover:text-white'
                  }`}
                  style={
                    isActive && customPrimaryOverride
                      ? { backgroundColor: customPrimaryOverride }
                      : undefined
                  }
                >
                  <Icon className="h-4 w-4 shrink-0" />
                  <span className="truncate">{item.label}</span>
                </button>
              );
            })}
          </nav>

          <div className="border-t border-stone-800/90 p-4">
            <div className="truncate text-xs font-semibold text-white">
              {displayPersonName}
            </div>
            <div className="font-mono-tabular mt-0.5 text-[11px] text-stone-400">
              @{currentUser.username} ·{' '}
              {currentUser.isReadOnly ? 'Hanya Lihat' : 'Akses Kelola'}
            </div>
            {mySignatureProfile && (
              <button
                type="button"
                onClick={() => setSignatureModalOpen(true)}
                className="mt-3 flex w-full items-center justify-center gap-1.5 rounded-md border border-stone-700 bg-stone-800/80 px-3 py-1.5 text-xs font-medium text-stone-200 transition-colors hover:bg-stone-700"
              >
                <PenTool className="h-3.5 w-3.5" />
                TTD &amp; Nama Saya
              </button>
            )}
            <button
              type="button"
              onClick={handlePortalLogout}
              className="mt-2 flex w-full items-center justify-center gap-1.5 rounded-md border border-stone-700 bg-transparent px-3 py-1.5 text-xs font-medium text-stone-300 transition-colors hover:bg-stone-800 hover:text-white"
            >
              <LogOut className="h-3.5 w-3.5" />
              Keluar Portal
            </button>
          </div>
        </aside>

        {/* Mobile Drawer */}
        {mobileMenuOpen && (
          <div className="no-print fixed inset-0 z-40 flex lg:hidden">
            <div
              className="fixed inset-0 bg-stone-950/60"
              onClick={() => setMobileMenuOpen(false)}
            />
            <aside className="relative z-50 flex w-64 flex-col bg-[#17191C] text-stone-200 shadow-2xl">
              <div className="flex h-16 items-center justify-between border-b border-stone-800 px-4">
                <span className="font-display truncate text-sm font-bold text-white">
                  {activeSettings.companyName}
                </span>
                <button
                  type="button"
                  onClick={() => setMobileMenuOpen(false)}
                  className="rounded p-1 text-stone-400 hover:bg-stone-800 hover:text-white"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <nav className="flex-1 space-y-1 p-3">
                {navItems.map((item) => {
                  const Icon = item.icon;
                  const isActive = activeTab === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        setActiveTab(item.id);
                        setMobileMenuOpen(false);
                      }}
                      className={`flex w-full items-center gap-2.5 rounded-md px-3 py-2.5 text-left text-xs font-medium whitespace-nowrap ${
                        isActive
                          ? 'bg-amber-600 text-white font-semibold'
                          : 'text-stone-300 hover:bg-stone-800'
                      }`}
                      style={
                        isActive && customPrimaryOverride
                          ? { backgroundColor: customPrimaryOverride }
                          : undefined
                      }
                    >
                      <Icon className="h-4 w-4 shrink-0" />
                      <span>{item.label}</span>
                    </button>
                  );
                })}
              </nav>
              <div className="space-y-2 border-t border-stone-800 p-4">
                {mySignatureProfile && (
                  <button
                    type="button"
                    onClick={() => {
                      setMobileMenuOpen(false);
                      setSignatureModalOpen(true);
                    }}
                    className="flex w-full items-center justify-center gap-1.5 rounded-md border border-stone-700 bg-stone-800 px-3 py-2 text-xs font-medium text-stone-200"
                  >
                    <PenTool className="h-3.5 w-3.5" />
                    TTD &amp; Nama Saya
                  </button>
                )}
                <button
                  type="button"
                  onClick={handlePortalLogout}
                  className="flex w-full items-center justify-center gap-1.5 rounded-md border border-stone-700 px-3 py-2 text-xs font-medium text-stone-300"
                >
                  <LogOut className="h-3.5 w-3.5" />
                  Keluar Portal
                </button>
              </div>
            </aside>
          </div>
        )}

        {/* Main Workspace */}
        <div className="flex min-w-0 flex-1 flex-col">
          {/* Top Header Bar */}
          <header className="no-print flex h-16 items-center justify-between gap-4 border-b border-[#E4E0D8] bg-white/95 px-4 backdrop-blur-sm sm:px-6">
            <div className="flex min-w-0 items-center gap-3">
              <button
                type="button"
                onClick={() => setMobileMenuOpen(true)}
                className="rounded p-1.5 text-stone-600 hover:bg-stone-100 lg:hidden"
                aria-label="Buka menu navigasi"
              >
                <Menu className="h-5 w-5" />
              </button>
              <div className="min-w-0 flex items-center gap-2">
                <span className="hidden text-xs font-medium text-stone-400 sm:inline whitespace-nowrap">
                  Portal Tambang
                </span>
                <span className="hidden text-stone-300 sm:inline" aria-hidden="true">
                  /
                </span>
                <h2 className="font-display truncate text-base font-bold text-stone-900">
                  {activeNavLabel}
                </h2>
              </div>
            </div>

            <div className="flex items-center gap-2.5 shrink-0">
              {cloudDbConnected ? (
                <span
                  title={`Database Cloud terhubung (${firebaseUser?.email || ''})`}
                  className="hidden items-center gap-1.5 text-[11px] font-semibold text-emerald-700 md:inline-flex whitespace-nowrap"
                >
                  <Database className="h-3.5 w-3.5" />
                  <span>DB Cloud Aktif</span>
                </span>
              ) : (
                <button
                  type="button"
                  onClick={() => void handleConnectCloudDb()}
                  className="inline-flex items-center gap-1.5 rounded-md border border-stone-300 bg-white px-2.5 py-1.5 text-xs font-medium text-stone-700 hover:bg-stone-50 whitespace-nowrap"
                >
                  <Database className="h-3.5 w-3.5 text-amber-600" />
                  <span className="hidden sm:inline">Hubungkan DB Cloud</span>
                </button>
              )}
              {mySignatureProfile && (
                <button
                  type="button"
                  onClick={() => setSignatureModalOpen(true)}
                  className="inline-flex items-center gap-1.5 rounded-md border border-stone-300 bg-white px-2.5 py-1.5 text-xs font-medium text-stone-700 hover:bg-stone-50 whitespace-nowrap"
                >
                  <PenTool className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">TTD Saya</span>
                </button>
              )}
              <div className="hidden border-l border-[#E4E0D8] pl-3 text-right sm:block">
                <div className="text-xs font-semibold text-stone-900">
                  {displayPersonName}
                </div>
                <div className="text-[11px] text-stone-500">
                  {currentUser.isReadOnly
                    ? role === UserRole.OWNER
                      ? 'Pantau Perusahaan & Putuskan Petty Cash'
                      : 'Akses Hanya Lihat'
                    : workspaceConnected
                    ? 'Google Drive & Sheets Terhubung'
                    : `Owner: ${activeSettings.ownerName}`}
                </div>
              </div>
              <button
                type="button"
                onClick={handlePortalLogout}
                className="rounded-md border border-stone-300 bg-white px-3 py-1.5 text-xs font-medium text-stone-700 hover:bg-stone-50 lg:hidden whitespace-nowrap"
              >
                Keluar
              </button>
            </div>
          </header>

          {/* Content Area */}
          <main className="print-container flex-1 p-4 sm:p-6">
            {/* Formal Print Kop Surat Header (only shown when printing to OS printer) */}
            <div className="print-only print-kop-surat mb-4 border-b-2 border-slate-800 pb-3">
              <div className="flex items-center justify-between gap-4">
                <div className="flex items-center gap-3">
                  {activeSettings.logoDataUrl && (
                    <img
                      src={activeSettings.logoDataUrl}
                      alt={activeSettings.companyName}
                      className="h-12 w-12 object-contain"
                    />
                  )}
                  <div>
                    <div className="text-base font-bold text-slate-900">
                      {activeSettings.companyName}
                    </div>
                    <div className="text-xs text-slate-600">
                      Owner: {activeSettings.ownerName} · Dokumen: {activeNavLabel}
                    </div>
                  </div>
                </div>
                <div className="text-right text-[11px] text-slate-600">
                  <div>Dicetak: {new Date().toLocaleString('id-ID')}</div>
                  <div
                    id="print-format-indicator"
                    className="text-[10px] text-slate-500"
                  >
                    Kertas A4 · Printer Laser / Inkjet
                  </div>
                </div>
              </div>
            </div>

            {currentUser.isReadOnly && (
              <div className="no-print mb-5 flex items-center gap-2.5 rounded-md border border-slate-200 bg-white px-4 py-2.5 text-xs text-slate-700">
                <Eye className="h-4 w-4 shrink-0 text-slate-500" />
                <span>
                  Anda masuk sebagai{' '}
                  <strong>
                    {role === UserRole.OWNER
                      ? `${activeSettings.ownerName} (Owner)`
                      : currentUser.displayName}
                  </strong>{' '}
                  {role === UserRole.OWNER
                    ? '(Pantau Hanya Lihat; khusus Pengajuan Petty Cash memiliki opsi Ditutup / Ditolak).'
                    : '(Hanya Lihat). Seluruh data dan laporan ditampilkan secara real-time tanpa hak ubah atau edit.'}
                </span>
              </div>
            )}

            {feedbackBanner && (
              <div
                role="status"
                className={`no-print mb-5 flex items-center justify-between gap-3 rounded-md border px-4 py-3 text-xs font-medium ${
                  feedbackBanner.type === 'success'
                    ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                    : 'border-red-200 bg-red-50 text-red-800'
                }`}
              >
                <span>{feedbackBanner.message}</span>
                <button
                  type="button"
                  onClick={() => setFeedbackBanner(null)}
                  className="rounded p-0.5 hover:bg-black/5"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            )}

            {loadingData || !dashboard ? (
              <div className="space-y-4">
                <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
                  {[1, 2, 3, 4].map((k) => (
                    <div
                      key={k}
                      className="h-24 animate-pulse rounded-lg border border-slate-200 bg-white"
                    />
                  ))}
                </div>
                <div className="h-72 animate-pulse rounded-lg border border-slate-200 bg-white" />
              </div>
            ) : (
              <>
                {activeTab === 'executive' && (
                  <ExecutiveOverview
                    data={dashboard}
                    canEditOverview={isOperator}
                    onSaveCompanySummary={async (summaryPayload) => {
                      let savedSettings: CompanySettings | null = null;
                      if (isServerSession) {
                        savedSettings = await apiFetch<CompanySettings>('/api/settings', {
                          method: 'PUT',
                          body: JSON.stringify(summaryPayload),
                        });
                        if (!activeCloudUid) {
                          await fetchDashboard(authToken);
                        }
                      }
                      if (activeCloudUid) {
                        await fsSaveCompanySettings(
                          DEFAULT_WORKSPACE_ID,
                          activeCloudUid,
                          {
                            ...activeSettings,
                            ...summaryPayload,
                          },
                          currentUser.displayName
                        );
                      }
                      setPublicSettings((prev) => ({
                        ...prev,
                        ...(savedSettings || summaryPayload),
                      }));
                      showFeedback(
                        'success',
                        'Ringkasan perusahaan berhasil diperbarui.'
                      );
                    }}
                    onNavigate={(tabId) => setActiveTab(tabId)}
                  />
                )}

                {activeTab === 'operational' && (
                  <div className="space-y-6">
                    <OperationalSection
                      activities={dashboard.operationalActivities}
                      companySettings={activeSettings}
                      canEdit={canEditOps}
                      onAdd={async (payload) => {
                        let saved: OperationalActivity;
                        if (isServerSession) {
                          saved = await apiFetch<OperationalActivity>('/api/operational', {
                            method: 'POST',
                            body: JSON.stringify(payload),
                          });
                          if (!activeCloudUid) {
                            await fetchDashboard(authToken);
                          }
                        } else {
                          saved = {
                            id: `OPS-${Date.now().toString().slice(-6)}`,
                            tanggal: payload.tanggal || new Date().toISOString().slice(0, 10),
                            judul: payload.judul || 'Kegiatan',
                            divisi: payload.divisi || 'Operasional',
                            pic: payload.pic || currentUser.displayName,
                            status: payload.status || 'Terjadwal',
                            estimasiBiaya: Math.max(0, Number(payload.estimasiBiaya) || 0),
                            realisasiBiaya: Math.max(0, Number(payload.realisasiBiaya) || 0),
                            statusKeuangan: 'Menunggu Verifikasi',
                            catatan: payload.catatan || '',
                            updatedBy: currentUser.displayName,
                            updatedAt: new Date().toLocaleString('id-ID'),
                          };
                        }
                        if (activeCloudUid) {
                          await fsUpsertOperational(DEFAULT_WORKSPACE_ID, activeCloudUid, saved, true);
                        }
                        showFeedback(
                          'success',
                          'Kegiatan operasional berhasil ditambahkan.'
                        );
                      }}
                      onUpdate={async (id, payload) => {
                        const existing = dashboard.operationalActivities.find((o) => o.id === id);
                        const buildLocalUpdated = (): OperationalActivity => ({
                          ...(existing as OperationalActivity),
                          ...payload,
                          updatedBy: currentUser.displayName,
                          updatedAt: new Date().toLocaleString('id-ID'),
                        });
                        let saved: OperationalActivity;
                        if (isServerSession) {
                          try {
                            saved = await apiFetch<OperationalActivity>(`/api/operational/${encodeURIComponent(id)}`, {
                              method: 'PATCH',
                              body: JSON.stringify(payload),
                            });
                            if (!activeCloudUid) {
                              await fetchDashboard(authToken);
                            }
                          } catch (err) {
                            if (activeCloudUid && isNotFoundError(err) && existing) {
                              saved = buildLocalUpdated();
                            } else {
                              if (isNotFoundError(err) && !activeCloudUid) {
                                await fetchDashboard(authToken);
                              }
                              showFeedback('error', err instanceof Error ? err.message : 'Gagal memperbarui kegiatan operasional.');
                              throw err;
                            }
                          }
                        } else {
                          saved = buildLocalUpdated();
                        }
                        if (activeCloudUid) {
                          await fsUpsertOperational(DEFAULT_WORKSPACE_ID, activeCloudUid, saved);
                        }
                        showFeedback(
                          'success',
                          'Kegiatan operasional berhasil diperbarui.'
                        );
                      }}
                      onDelete={async (id) => {
                        try {
                          if (isServerSession) {
                            try {
                              await apiFetch(`/api/operational/${encodeURIComponent(id)}`, {
                                method: 'DELETE',
                              });
                              if (!activeCloudUid) {
                                await fetchDashboard(authToken);
                              }
                            } catch (err) {
                              if (!(activeCloudUid && isNotFoundError(err))) {
                                if (isNotFoundError(err) && !activeCloudUid) {
                                  await fetchDashboard(authToken);
                                }
                                throw err;
                              }
                            }
                          }
                          if (activeCloudUid) {
                            await fsDeleteOperational(DEFAULT_WORKSPACE_ID, id);
                          }
                          showFeedback(
                            'success',
                            'Kegiatan operasional berhasil dihapus.'
                          );
                        } catch (err) {
                          showFeedback(
                            'error',
                            err instanceof Error ? err.message : 'Gagal menghapus kegiatan operasional.'
                          );
                        }
                      }}
                    />
                    <SignatureFooter
                      title="Tanda Tangan Penanggung Jawab Operasional & Pimpinan"
                      roles={[
                        UserRole.ADMIN_OPERASIONAL,
                        UserRole.SPV,
                        UserRole.DIREKTUR_UTAMA,
                        UserRole.OWNER,
                      ]}
                      roleSignatures={dashboard.roleSignatures}
                      companySettings={activeSettings}
                    />
                  </div>
                )}

                {activeTab === 'timbangan' && (
                  <TimbanganSection
                    records={dashboard.weighbridgeRecords || []}
                    companySettings={activeSettings}
                    adminSignatureProfile={
                      dashboard.roleSignatures?.[UserRole.ADMIN_TIMBANGAN]
                    }
                    canEdit={canEditTimbangan}
                    workspaceConnected={workspaceConnected}
                    onAdd={async (payload) => {
                      let saved: WeighbridgeRecord;
                      if (isServerSession) {
                        saved = await apiFetch<WeighbridgeRecord>('/api/timbangan', {
                          method: 'POST',
                          body: JSON.stringify(payload),
                        });
                        if (!activeCloudUid) {
                          await fetchDashboard(authToken);
                        }
                      } else {
                        const bruto = Math.max(0, Number(payload.beratBruto) || 0);
                        const tarra = Math.max(0, Number(payload.beratTarra) || 0);
                        const adminProf = dashboard.roleSignatures?.[UserRole.ADMIN_TIMBANGAN];
                        const tanggalVal = payload.tanggal || new Date().toISOString().slice(0, 10);
                        const sameDayCount = (dashboard.weighbridgeRecords || []).filter(
                          (r) => r.tanggal === tanggalVal
                        ).length;
                        saved = {
                          id: `TMB-${Date.now().toString().slice(-6)}`,
                          nomorAntrian:
                            (payload.nomorAntrian || '').trim() ||
                            `ANT-${String(sameDayCount + 1).padStart(3, '0')}`,
                          nomorSpb: payload.nomorSpb || `SPB-${Date.now().toString().slice(-4)}`,
                          noPembayaran:
                            (payload.noPembayaran || '').trim() ||
                            `PAY/${tanggalVal.slice(0, 4)}/${tanggalVal.slice(5, 7)}/${String((dashboard.weighbridgeRecords || []).length + 1).padStart(3, '0')}`,
                          tanggalPembayaran:
                            (payload.tanggalPembayaran || '').trim() || tanggalVal,
                          tanggal: tanggalVal,
                          jamMasuk: payload.jamMasuk || '08:00',
                          jamKeluar: payload.jamKeluar || '',
                          platMobil: (payload.platMobil || '-').toUpperCase(),
                          namaSupir: payload.namaSupir || '-',
                          komoditas: payload.komoditas || '-',
                          beratBruto: bruto,
                          beratTarra: tarra,
                          beratNetto: Math.max(0, Number((bruto - tarra).toFixed(2))),
                          fotoMasuk: payload.fotoMasuk || '',
                          keteranganFotoMasuk: payload.keteranganFotoMasuk || '',
                          fotoKeluar: payload.fotoKeluar || '',
                          keteranganFotoKeluar: payload.keteranganFotoKeluar || '',
                          ttdSupir: payload.ttdSupir || '',
                          ttdAdmin: payload.ttdAdmin || adminProf?.ttdDataUrl || '',
                          namaAdmin: payload.namaAdmin || adminProf?.nama || currentUser.displayName,
                          catatan: payload.catatan || '',
                          updatedBy: currentUser.displayName,
                          updatedAt: new Date().toLocaleString('id-ID'),
                        };
                      }
                      if (activeCloudUid) {
                        await fsUpsertWeighbridge(DEFAULT_WORKSPACE_ID, activeCloudUid, saved, true);
                      }
                      showFeedback(
                        'success',
                        'Data timbangan & nomor SPB berhasil disimpan.'
                      );
                    }}
                    onUpdate={async (id, payload) => {
                      const existing = (dashboard.weighbridgeRecords || []).find((w) => w.id === id);
                      const buildLocalUpdated = (): WeighbridgeRecord => {
                        const base = existing!;
                        const bruto =
                          payload.beratBruto !== undefined
                            ? Math.max(0, Number(payload.beratBruto) || 0)
                            : base.beratBruto;
                        const tarra =
                          payload.beratTarra !== undefined
                            ? Math.max(0, Number(payload.beratTarra) || 0)
                            : base.beratTarra;
                        return {
                          ...base,
                          ...payload,
                          beratBruto: bruto,
                          beratTarra: tarra,
                          beratNetto: Math.max(0, Number((bruto - tarra).toFixed(2))),
                          updatedBy: currentUser.displayName,
                          updatedAt: new Date().toLocaleString('id-ID'),
                        };
                      };
                      let saved: WeighbridgeRecord;
                      if (isServerSession) {
                        try {
                          saved = await apiFetch<WeighbridgeRecord>(`/api/timbangan/${encodeURIComponent(id)}`, {
                            method: 'PATCH',
                            body: JSON.stringify(payload),
                          });
                          if (!activeCloudUid) {
                            await fetchDashboard(authToken);
                          }
                        } catch (err) {
                          if (activeCloudUid && isNotFoundError(err) && existing) {
                            saved = buildLocalUpdated();
                          } else {
                            if (isNotFoundError(err) && !activeCloudUid) {
                              await fetchDashboard(authToken);
                            }
                            showFeedback(
                              'error',
                              err instanceof Error ? err.message : 'Gagal memperbarui data timbangan.'
                            );
                            throw err;
                          }
                        }
                      } else {
                        saved = buildLocalUpdated();
                      }
                      if (activeCloudUid) {
                        await fsUpsertWeighbridge(DEFAULT_WORKSPACE_ID, activeCloudUid, saved);
                      }
                      showFeedback(
                        'success',
                        'Data timbangan & tanda tangan berhasil diperbarui.'
                      );
                    }}
                    onDelete={async (id) => {
                      try {
                        if (isServerSession) {
                          try {
                            await apiFetch(`/api/timbangan/${encodeURIComponent(id)}`, {
                              method: 'DELETE',
                            });
                            if (!activeCloudUid) {
                              await fetchDashboard(authToken);
                            }
                          } catch (err) {
                            if (!(activeCloudUid && isNotFoundError(err))) {
                              if (isNotFoundError(err) && !activeCloudUid) {
                                await fetchDashboard(authToken);
                              }
                              throw err;
                            }
                          }
                        }
                        if (activeCloudUid) {
                          await fsDeleteWeighbridge(DEFAULT_WORKSPACE_ID, id);
                        }
                        showFeedback(
                          'success',
                          'Data timbangan berhasil dihapus.'
                        );
                      } catch (err) {
                        showFeedback(
                          'error',
                          err instanceof Error ? err.message : 'Gagal menghapus data timbangan.'
                        );
                      }
                    }}
                    onRequestSavePdfToDrive={(fileName, blob) => {
                      setConfirmAction({
                        type: 'upload_pdf_drive',
                        fileName,
                        blob,
                      });
                    }}
                  />
                )}

                {activeTab === 'petty_cash' && (
                  <div className="space-y-6">
                    <PettyCashSection
                      requests={dashboard.pettyCashRequests}
                      companySettings={activeSettings}
                      canSubmit={canEditOps}
                      canFinanceReview={canEditFinance}
                      canOwnerDecide={canOwnerDecidePettyCash}
                      onSubmitNew={async (payload) => {
                        let saved: PettyCashRequest;
                        if (isServerSession) {
                          saved = await apiFetch<PettyCashRequest>('/api/petty-cash', {
                            method: 'POST',
                            body: JSON.stringify(payload),
                          });
                          if (!activeCloudUid) {
                            await fetchDashboard(authToken);
                          }
                        } else {
                          saved = {
                            id: `PC-${Date.now().toString().slice(-6)}`,
                            tanggal: payload.tanggal || new Date().toISOString().slice(0, 10),
                            judul: payload.judul,
                            divisi: payload.divisi,
                            pemohon: payload.pemohon,
                            nominal: Math.max(0, Number(payload.nominal) || 0),
                            rincianKebutuhan: payload.rincianKebutuhan,
                            buktiFoto: payload.buktiFoto,
                            status: 'Diajukan ke Finance',
                            catatanFinance: '',
                            catatanOwner: '',
                            createdBy: currentUser.displayName,
                            updatedAt: new Date().toLocaleString('id-ID'),
                            verifiedByFinanceAt: '',
                            decidedByOwnerAt: '',
                          };
                        }
                        if (activeCloudUid) {
                          await fsCreatePettyCash(DEFAULT_WORKSPACE_ID, activeCloudUid, saved);
                        }
                        showFeedback(
                          'success',
                          'Pengajuan petty cash berhasil dikirim ke tim Finance.'
                        );
                      }}
                      onResubmit={async (id, payload) => {
                        const existing = dashboard.pettyCashRequests.find((p) => p.id === id);
                        if (isServerSession) {
                          try {
                            await apiFetch(`/api/petty-cash/${encodeURIComponent(id)}/resubmit`, {
                              method: 'PATCH',
                              body: JSON.stringify(payload),
                            });
                            if (!activeCloudUid) {
                              await fetchDashboard(authToken);
                            }
                          } catch (err) {
                            if (!(activeCloudUid && isNotFoundError(err) && existing)) {
                              throw err;
                            }
                          }
                        }
                        if (activeCloudUid && existing) {
                          await fsResubmitPettyCash(DEFAULT_WORKSPACE_ID, id, payload, existing);
                        }
                        showFeedback(
                          'success',
                          `Data dan foto bukti pengajuan ${id} berhasil diperbarui & dikirim ke Finance.`
                        );
                      }}
                      onFinanceReview={async (id, action, catatanFinance) => {
                        if (isServerSession) {
                          try {
                            await apiFetch(`/api/petty-cash/${encodeURIComponent(id)}/finance-review`, {
                              method: 'PATCH',
                              body: JSON.stringify({ action, catatanFinance }),
                            });
                            if (!activeCloudUid) {
                              await fetchDashboard(authToken);
                            }
                          } catch (err) {
                            if (!(activeCloudUid && isNotFoundError(err))) {
                              throw err;
                            }
                          }
                        }
                        if (activeCloudUid) {
                          await fsFinanceReviewPettyCash(
                            DEFAULT_WORKSPACE_ID,
                            id,
                            action,
                            catatanFinance
                          );
                        }
                        showFeedback(
                          'success',
                          action === 'revisi'
                            ? `Permintaan verifikasi bukti foto ${id} dikirim ke Admin Operasional.`
                            : `Pengajuan petty cash ${id} terverifikasi akurat dan diteruskan ke Pemilik/Komisaris.`
                        );
                      }}
                      onOwnerDecision={async (id, decision, catatanOwner) => {
                        const existing = dashboard.pettyCashRequests.find((p) => p.id === id);
                        if (isServerSession) {
                          try {
                            await apiFetch(`/api/petty-cash/${encodeURIComponent(id)}/owner-decision`, {
                              method: 'PATCH',
                              body: JSON.stringify({ decision, catatanOwner }),
                            });
                            if (!activeCloudUid) {
                              await fetchDashboard(authToken);
                            }
                          } catch (err) {
                            if (!(activeCloudUid && isNotFoundError(err))) {
                              throw err;
                            }
                          }
                        }
                        if (activeCloudUid) {
                          await fsOwnerDecisionPettyCash(
                            DEFAULT_WORKSPACE_ID,
                            id,
                            decision,
                            catatanOwner
                          );
                          if (decision === 'tutup' && existing && existing.status !== 'Ditutup / Disetujui') {
                            await fsUpsertFinancialRecord(
                              DEFAULT_WORKSPACE_ID,
                              activeCloudUid,
                              {
                                id: `FIN-PC-${Date.now().toString().slice(-6)}`,
                                tanggal: new Date().toISOString().slice(0, 10),
                                jenis: 'Pengeluaran',
                                kategori: 'Petty Cash Operasional',
                                deskripsi: `Pencairan Petty Cash ${existing.id}: ${existing.judul} (${existing.divisi})`,
                                nominal: existing.nominal,
                                referensiOpsId: existing.id,
                                statusVerifikasi: 'Terverifikasi',
                                createdBy: currentUser.displayName,
                                updatedAt: new Date().toLocaleString('id-ID'),
                              },
                              true
                            );
                          }
                        }
                        showFeedback(
                          'success',
                          decision === 'tutup'
                            ? `Pengajuan petty cash ${id} ditutup/disetujui dan dicatat di kas Finance.`
                            : `Pengajuan petty cash ${id} telah ditolak.`
                        );
                      }}
                      onRevert={handleRevertPettyCash}
                    />
                    <SignatureFooter
                      title="Tanda Tangan Persetujuan Petty Cash"
                      roles={[
                        UserRole.ADMIN_OPERASIONAL,
                        UserRole.FINANCE,
                        UserRole.OWNER,
                      ]}
                      roleSignatures={dashboard.roleSignatures}
                      companySettings={activeSettings}
                    />
                  </div>
                )}

                {activeTab === 'finance' && (
                  <div className="space-y-6">
                    <FinanceSection
                      records={dashboard.financialRecords}
                      journalEntries={dashboard.journalEntries}
                      pettyCashRequests={dashboard.pettyCashRequests}
                      operationalUpdates={dashboard.operationalActivities}
                      companySettings={activeSettings}
                      canEdit={canEditFinance}
                      canSubmitPettyCash={canEditOps}
                      canOwnerDecidePettyCash={canOwnerDecidePettyCash}
                      workspaceConnected={workspaceConnected}
                      onAdd={async (payload) => {
                        let saved: FinancialRecord;
                        if (isServerSession) {
                          saved = await apiFetch<FinancialRecord>('/api/finance', {
                            method: 'POST',
                            body: JSON.stringify(payload),
                          });
                          if (!activeCloudUid) {
                            await fetchDashboard(authToken);
                          }
                        } else {
                          saved = {
                            id: `FIN-${Date.now().toString().slice(-6)}`,
                            tanggal: payload.tanggal,
                            jenis: payload.jenis,
                            kategori: payload.kategori,
                            deskripsi: payload.deskripsi,
                            nominal: Math.max(0, Number(payload.nominal) || 0),
                            referensiOpsId: payload.referensiOpsId,
                            statusVerifikasi: 'Terverifikasi',
                            createdBy: currentUser.displayName,
                            updatedAt: new Date().toLocaleString('id-ID'),
                          };
                        }
                        if (activeCloudUid) {
                          await fsUpsertFinancialRecord(DEFAULT_WORKSPACE_ID, activeCloudUid, saved, true);
                        }
                        showFeedback(
                          'success',
                          'Transaksi keuangan berhasil dicatat.'
                        );
                      }}
                      onDelete={async (id) => {
                        try {
                          if (isServerSession) {
                            try {
                              await apiFetch(`/api/finance/${encodeURIComponent(id)}`, {
                                method: 'DELETE',
                              });
                              if (!activeCloudUid) {
                                await fetchDashboard(authToken);
                              }
                            } catch (err) {
                              if (!(activeCloudUid && isNotFoundError(err))) {
                                if (isNotFoundError(err) && !activeCloudUid) {
                                  await fetchDashboard(authToken);
                                }
                                throw err;
                              }
                            }
                          }
                          if (activeCloudUid) {
                            await fsDeleteFinancialRecord(DEFAULT_WORKSPACE_ID, id);
                          }
                          showFeedback(
                            'success',
                            'Transaksi keuangan berhasil dihapus.'
                          );
                        } catch (err) {
                          showFeedback(
                            'error',
                            err instanceof Error ? err.message : 'Gagal menghapus transaksi keuangan.'
                          );
                        }
                      }}
                      onAddJournal={async (payload) => {
                        let saved: ManualJournalEntry;
                        if (isServerSession) {
                          saved = await apiFetch<ManualJournalEntry>('/api/journal', {
                            method: 'POST',
                            body: JSON.stringify(payload),
                          });
                          if (!activeCloudUid) {
                            await fetchDashboard(authToken);
                          }
                        } else {
                          saved = {
                            id: `JRN-${Date.now().toString().slice(-6)}`,
                            tanggal: payload.tanggal,
                            nomorBukti: payload.nomorBukti || `BM-${Date.now().toString().slice(-5)}`,
                            akunDebitKode: payload.akunDebitKode,
                            akunDebitNama: payload.akunDebitNama,
                            akunKreditKode: payload.akunKreditKode,
                            akunKreditNama: payload.akunKreditNama,
                            keterangan: payload.keterangan,
                            nominal: Math.max(0, Number(payload.nominal) || 0),
                            createdBy: currentUser.displayName,
                            updatedAt: new Date().toLocaleString('id-ID'),
                          };
                        }
                        if (activeCloudUid) {
                          await fsUpsertJournalEntry(DEFAULT_WORKSPACE_ID, activeCloudUid, saved, true);
                        }
                        showFeedback(
                          'success',
                          'Entri Jurnal Umum berhasil ditambahkan.'
                        );
                      }}
                      onDeleteJournal={async (id) => {
                        try {
                          if (isServerSession) {
                            try {
                              await apiFetch(`/api/journal/${encodeURIComponent(id)}`, {
                                method: 'DELETE',
                              });
                              if (!activeCloudUid) {
                                await fetchDashboard(authToken);
                              }
                            } catch (err) {
                              if (!(activeCloudUid && isNotFoundError(err))) {
                                if (isNotFoundError(err) && !activeCloudUid) {
                                  await fetchDashboard(authToken);
                                }
                                throw err;
                              }
                            }
                          }
                          if (activeCloudUid) {
                            await fsDeleteJournalEntry(DEFAULT_WORKSPACE_ID, id);
                          }
                          showFeedback(
                            'success',
                            'Entri Jurnal Umum manual berhasil dihapus.'
                          );
                        } catch (err) {
                          showFeedback(
                            'error',
                            err instanceof Error ? err.message : 'Gagal menghapus jurnal umum.'
                          );
                        }
                      }}
                      onToggleVerify={async (rec) => {
                        const nextStatus: FinancialRecord['statusVerifikasi'] =
                          rec.statusVerifikasi === 'Terverifikasi'
                            ? 'Menunggu Verifikasi'
                            : 'Terverifikasi';
                        let updatedRec: FinancialRecord = {
                          ...rec,
                          statusVerifikasi: nextStatus,
                          updatedAt: new Date().toLocaleString('id-ID'),
                        };
                        if (isServerSession) {
                          try {
                            updatedRec = await apiFetch<FinancialRecord>(
                              `/api/finance/${encodeURIComponent(rec.id)}`,
                              {
                                method: 'PATCH',
                                body: JSON.stringify({ statusVerifikasi: nextStatus }),
                              }
                            );
                            if (!activeCloudUid) {
                              await fetchDashboard(authToken);
                            }
                          } catch (err) {
                            if (!(activeCloudUid && isNotFoundError(err))) {
                              throw err;
                            }
                          }
                        }
                        if (activeCloudUid) {
                          await fsUpsertFinancialRecord(
                            DEFAULT_WORKSPACE_ID,
                            activeCloudUid,
                            updatedRec
                          );
                        }
                        showFeedback(
                          'success',
                          nextStatus === 'Menunggu Verifikasi'
                            ? `Transaksi ${rec.id} dikembalikan ke status Menunggu Verifikasi.`
                            : `Transaksi ${rec.id} berhasil diverifikasi.`
                        );
                      }}
                      onVerifyOperational={async (opsId, statusKeuangan) => {
                        if (isServerSession) {
                          try {
                            await apiFetch(
                              `/api/operational/${encodeURIComponent(opsId)}/finance-status`,
                              {
                                method: 'PATCH',
                                body: JSON.stringify({ statusKeuangan }),
                              }
                            );
                            if (!activeCloudUid) {
                              await fetchDashboard(authToken);
                            }
                          } catch (err) {
                            if (!(activeCloudUid && isNotFoundError(err))) {
                              throw err;
                            }
                          }
                        }
                        if (activeCloudUid) {
                          await fsUpdateOperationalFinanceStatus(
                            DEFAULT_WORKSPACE_ID,
                            opsId,
                            statusKeuangan,
                            currentUser.displayName
                          );
                        }
                        showFeedback(
                          'success',
                          statusKeuangan === 'Menunggu Verifikasi'
                            ? `Verifikasi anggaran kegiatan ${opsId} dikembalikan ke Menunggu Verifikasi.`
                            : `Anggaran kegiatan ${opsId} berhasil diverifikasi Finance.`
                        );
                      }}
                      onSubmitPettyCash={async (payload) => {
                        let saved: PettyCashRequest;
                        if (isServerSession) {
                          saved = await apiFetch<PettyCashRequest>('/api/petty-cash', {
                            method: 'POST',
                            body: JSON.stringify(payload),
                          });
                          if (!activeCloudUid) {
                            await fetchDashboard(authToken);
                          }
                        } else {
                          saved = {
                            id: `PC-${Date.now().toString().slice(-6)}`,
                            tanggal: payload.tanggal || new Date().toISOString().slice(0, 10),
                            judul: payload.judul,
                            divisi: payload.divisi,
                            pemohon: payload.pemohon,
                            nominal: Math.max(0, Number(payload.nominal) || 0),
                            rincianKebutuhan: payload.rincianKebutuhan,
                            buktiFoto: payload.buktiFoto,
                            status: 'Diajukan ke Finance',
                            catatanFinance: '',
                            catatanOwner: '',
                            createdBy: currentUser.displayName,
                            updatedAt: new Date().toLocaleString('id-ID'),
                            verifiedByFinanceAt: '',
                            decidedByOwnerAt: '',
                          };
                        }
                        if (activeCloudUid) {
                          await fsCreatePettyCash(DEFAULT_WORKSPACE_ID, activeCloudUid, saved);
                        }
                        showFeedback(
                          'success',
                          'Pengajuan petty cash berhasil dikirim ke tim Finance.'
                        );
                      }}
                      onResubmitPettyCash={async (id, payload) => {
                        const existing = dashboard.pettyCashRequests.find((p) => p.id === id);
                        if (isServerSession) {
                          try {
                            await apiFetch(`/api/petty-cash/${encodeURIComponent(id)}/resubmit`, {
                              method: 'PATCH',
                              body: JSON.stringify(payload),
                            });
                            if (!activeCloudUid) {
                              await fetchDashboard(authToken);
                            }
                          } catch (err) {
                            if (!(activeCloudUid && isNotFoundError(err) && existing)) {
                              throw err;
                            }
                          }
                        }
                        if (activeCloudUid && existing) {
                          await fsResubmitPettyCash(DEFAULT_WORKSPACE_ID, id, payload, existing);
                        }
                        showFeedback(
                          'success',
                          `Pengajuan petty cash ${id} berhasil diperbarui.`
                        );
                      }}
                      onFinanceReviewPettyCash={async (
                        id,
                        action,
                        catatanFinance
                      ) => {
                        if (isServerSession) {
                          try {
                            await apiFetch(`/api/petty-cash/${encodeURIComponent(id)}/finance-review`, {
                              method: 'PATCH',
                              body: JSON.stringify({ action, catatanFinance }),
                            });
                            if (!activeCloudUid) {
                              await fetchDashboard(authToken);
                            }
                          } catch (err) {
                            if (!(activeCloudUid && isNotFoundError(err))) {
                              throw err;
                            }
                          }
                        }
                        if (activeCloudUid) {
                          await fsFinanceReviewPettyCash(
                            DEFAULT_WORKSPACE_ID,
                            id,
                            action,
                            catatanFinance
                          );
                        }
                        showFeedback(
                          'success',
                          action === 'revisi'
                            ? `Permintaan verifikasi bukti foto ${id} dikirim ke Admin Operasional.`
                            : `Pengajuan petty cash ${id} diteruskan ke Pemilik/Komisaris.`
                        );
                      }}
                      onOwnerDecisionPettyCash={async (
                        id,
                        decision,
                        catatanOwner
                      ) => {
                        const existing = dashboard.pettyCashRequests.find((p) => p.id === id);
                        if (isServerSession) {
                          try {
                            await apiFetch(`/api/petty-cash/${encodeURIComponent(id)}/owner-decision`, {
                              method: 'PATCH',
                              body: JSON.stringify({ decision, catatanOwner }),
                            });
                            if (!activeCloudUid) {
                              await fetchDashboard(authToken);
                            }
                          } catch (err) {
                            if (!(activeCloudUid && isNotFoundError(err))) {
                              throw err;
                            }
                          }
                        }
                        if (activeCloudUid) {
                          await fsOwnerDecisionPettyCash(
                            DEFAULT_WORKSPACE_ID,
                            id,
                            decision,
                            catatanOwner
                          );
                          if (decision === 'tutup' && existing && existing.status !== 'Ditutup / Disetujui') {
                            await fsUpsertFinancialRecord(
                              DEFAULT_WORKSPACE_ID,
                              activeCloudUid,
                              {
                                id: `FIN-PC-${Date.now().toString().slice(-6)}`,
                                tanggal: new Date().toISOString().slice(0, 10),
                                jenis: 'Pengeluaran',
                                kategori: 'Petty Cash Operasional',
                                deskripsi: `Pencairan Petty Cash ${existing.id}: ${existing.judul} (${existing.divisi})`,
                                nominal: existing.nominal,
                                referensiOpsId: existing.id,
                                statusVerifikasi: 'Terverifikasi',
                                createdBy: currentUser.displayName,
                                updatedAt: new Date().toLocaleString('id-ID'),
                              },
                              true
                            );
                          }
                        }
                        showFeedback(
                          'success',
                          decision === 'tutup'
                            ? `Pengajuan petty cash ${id} ditutup/disetujui.`
                            : `Pengajuan petty cash ${id} telah ditolak.`
                        );
                      }}
                      onRevertPettyCash={handleRevertPettyCash}
                      onRequestSavePdfToDrive={(fileName, blob) => {
                        setConfirmAction({
                          type: 'upload_pdf_drive',
                          fileName,
                          blob,
                        });
                      }}
                    />
                    <SignatureFooter
                      title="Tanda Tangan Laporan Keuangan & Akuntansi"
                      roles={[
                        UserRole.FINANCE,
                        UserRole.DIREKTUR_UTAMA,
                        UserRole.OWNER,
                      ]}
                      roleSignatures={dashboard.roleSignatures}
                      companySettings={activeSettings}
                    />
                  </div>
                )}

                {(activeTab === 'hrd_attendance' ||
                  activeTab === 'hrd_employees' ||
                  activeTab === 'hrd_bpjs' ||
                  activeTab === 'hrd_leaves') && (
                  <div className="space-y-6">
                  <HrdSection
                    key={activeTab}
                    initialSubTab={
                      activeTab === 'hrd_employees'
                        ? 'employees'
                        : activeTab === 'hrd_bpjs'
                        ? 'bpjs'
                        : activeTab === 'hrd_leaves'
                        ? 'leaves'
                        : 'attendance'
                    }
                    employees={dashboard.employees}
                    attendanceRecords={dashboard.attendanceRecords}
                    leaveRequests={dashboard.leaveRequests}
                    emailLogs={dashboard.emailLogs}
                    companySettings={activeSettings}
                    hrdNotificationEmail={
                      dashboard.sheetsConfig.hrdNotificationEmail ||
                      BOOTSTRAPPED_ADMIN_EMAIL
                    }
                    canEditHrd={canEditHrd}
                    canSubmitLeave={canSubmitLeave}
                    canSeeSalary={
                      isOperator ||
                      role === UserRole.HRD ||
                      role === UserRole.OWNER ||
                      role === UserRole.DIREKTUR_UTAMA
                    }
                    workspaceConnected={workspaceConnected}
                    onConnectWorkspace={() => setActiveTab('sheets')}
                    onAddEmployee={async (payload) => {
                      let saved: Employee;
                      if (isServerSession) {
                        saved = await apiFetch<Employee>('/api/employees', {
                          method: 'POST',
                          body: JSON.stringify(payload),
                        });
                        if (!activeCloudUid) {
                          await fetchDashboard(authToken);
                        }
                      } else {
                        saved = {
                          id: `EMP-${Date.now().toString().slice(-6)}`,
                          nik: payload.nik,
                          nama: payload.nama,
                          jabatan: payload.jabatan,
                          divisi: payload.divisi,
                          email: payload.email || '',
                          noHp: payload.noHp || '',
                          statusKerja: payload.statusKerja,
                          gajiPokok: Math.max(0, Number(payload.gajiPokok) || 5000000),
                          pasFoto: payload.pasFoto || '',
                          bpjsKesehatan: {
                            terdaftar: false,
                            noKartu: '',
                            faskes: '',
                            kelas: '-',
                            tanggalDaftar: '',
                          },
                          bpjsKetenagakerjaan: {
                            terdaftar: false,
                            noKpj: '',
                            program: '',
                            tanggalDaftar: '',
                          },
                        };
                      }
                      if (activeCloudUid) {
                        await fsUpsertEmployee(DEFAULT_WORKSPACE_ID, activeCloudUid, saved, true);
                      }
                      showFeedback(
                        'success',
                        'Data & pas foto karyawan baru berhasil disimpan.'
                      );
                    }}
                    onUpdateEmployee={async (id, payload) => {
                      const existing = dashboard.employees.find((e) => e.id === id);
                      let saved: Employee;
                      if (isServerSession) {
                        try {
                          saved = await apiFetch<Employee>(`/api/employees/${encodeURIComponent(id)}`, {
                            method: 'PATCH',
                            body: JSON.stringify(payload),
                          });
                          if (!activeCloudUid) {
                            await fetchDashboard(authToken);
                          }
                        } catch (err) {
                          if (activeCloudUid && isNotFoundError(err) && existing) {
                            saved = { ...existing, ...payload };
                          } else {
                            throw err;
                          }
                        }
                      } else {
                        saved = { ...(existing as Employee), ...payload };
                      }
                      if (activeCloudUid) {
                        await fsUpsertEmployee(DEFAULT_WORKSPACE_ID, activeCloudUid, saved);
                      }
                      showFeedback(
                        'success',
                        'Data & pas foto karyawan berhasil diperbarui.'
                      );
                    }}
                    onRegisterBpjs={async (employeeId, payload) => {
                      const existing = dashboard.employees.find((e) => e.id === employeeId);
                      const buildLocalBpjs = (): Employee => {
                        const regDate = payload.tanggalDaftar || new Date().toISOString().slice(0, 10);
                        const next: Employee = { ...(existing as Employee) };
                        if (payload.tipe === 'kesehatan' || payload.tipe === 'keduanya') {
                          next.bpjsKesehatan = {
                            terdaftar: true,
                            noKartu: payload.noKartu || '',
                            faskes: payload.faskes || '',
                            kelas: payload.kelas || 'Kelas 1',
                            tanggalDaftar: regDate,
                          };
                        }
                        if (payload.tipe === 'ketenagakerjaan' || payload.tipe === 'keduanya') {
                          next.bpjsKetenagakerjaan = {
                            terdaftar: true,
                            noKpj: payload.noKpj || '',
                            program: payload.program || 'JKK, JKM, JHT, JP',
                            tanggalDaftar: regDate,
                          };
                        }
                        return next;
                      };
                      let saved: Employee;
                      if (isServerSession) {
                        try {
                          saved = await apiFetch<Employee>(`/api/employees/${encodeURIComponent(employeeId)}/bpjs`, {
                            method: 'POST',
                            body: JSON.stringify(payload),
                          });
                          if (!activeCloudUid) {
                            await fetchDashboard(authToken);
                          }
                        } catch (err) {
                          if (activeCloudUid && isNotFoundError(err) && existing) {
                            saved = buildLocalBpjs();
                          } else {
                            throw err;
                          }
                        }
                      } else {
                        saved = buildLocalBpjs();
                      }
                      if (activeCloudUid) {
                        await fsUpsertEmployee(DEFAULT_WORKSPACE_ID, activeCloudUid, saved);
                      }
                      showFeedback(
                        'success',
                        'Registrasi kepesertaan BPJS karyawan berhasil disimpan.'
                      );
                    }}
                    onAddAttendance={async (payload) => {
                      let saved: AttendanceRecord;
                      if (isServerSession) {
                        saved = await apiFetch<AttendanceRecord>('/api/attendance', {
                          method: 'POST',
                          body: JSON.stringify(payload),
                        });
                        if (!activeCloudUid) {
                          await fetchDashboard(authToken);
                        }
                      } else {
                        const emp = dashboard.employees.find((e) => e.id === payload.employeeId);
                        saved = {
                          id: `ABS-${Date.now().toString().slice(-6)}`,
                          tanggal: payload.tanggal,
                          employeeId: payload.employeeId,
                          namaKaryawan: emp?.nama || 'Karyawan',
                          divisi: emp?.divisi || 'Operasional',
                          status: payload.status,
                          jamMasuk: payload.status === 'Hadir' ? payload.jamMasuk || '08:00' : '-',
                          keterangan: payload.keterangan || `Status ${payload.status}`,
                        };
                      }
                      if (activeCloudUid) {
                        await fsAddAttendance(DEFAULT_WORKSPACE_ID, activeCloudUid, saved);
                      }
                      showFeedback(
                        'success',
                        'Catatan absensi / izin karyawan berhasil ditambahkan.'
                      );
                    }}
                    onSubmitLeave={async (payload) => {
                      let created: LeaveRequest;
                      if (isServerSession) {
                        created = await apiFetch<LeaveRequest>('/api/leaves', {
                          method: 'POST',
                          body: JSON.stringify(payload),
                        });
                        if (!activeCloudUid) {
                          await fetchDashboard(authToken);
                        }
                      } else {
                        const emp = dashboard.employees.find((e) => e.id === payload.employeeId);
                        const start = new Date(payload.tanggalMulai);
                        const end = new Date(payload.tanggalSelesai);
                        const diffDays = Math.max(1, Math.round((end.getTime() - start.getTime()) / 86400000) + 1);
                        created = {
                          id: `CUTI-${Date.now().toString().slice(-6)}`,
                          employeeId: emp?.id || payload.employeeId || 'EXT',
                          namaKaryawan: emp?.nama || currentUser.displayName,
                          divisi: emp?.divisi || 'Operasional',
                          emailKaryawan: emp?.email || '-',
                          jenisCuti: payload.jenisCuti,
                          tanggalMulai: payload.tanggalMulai,
                          tanggalSelesai: payload.tanggalSelesai,
                          jumlahHari: diffDays,
                          alasan: payload.alasan,
                          status: 'Menunggu',
                          createdAt: new Date().toLocaleString('id-ID'),
                          submittedBy: currentUser.displayName,
                          emailNotificationStatus: 'Menunggu Pengiriman Gmail',
                          emailRecipient: payload.emailRecipient || dashboard.sheetsConfig.hrdNotificationEmail || BOOTSTRAPPED_ADMIN_EMAIL,
                        };
                      }
                      if (activeCloudUid) {
                        await fsCreateLeaveOnly(DEFAULT_WORKSPACE_ID, activeCloudUid, created);
                        await fsWriteEmailLog(DEFAULT_WORKSPACE_ID, activeCloudUid, {
                          id: `MAIL-${Date.now().toString().slice(-6)}`,
                          leaveRequestId: created.id,
                          recipient: created.emailRecipient,
                          subject: `[Pengajuan Cuti Baru] ${created.namaKaryawan} — ${created.jenisCuti} (${created.jumlahHari} Hari)`,
                          sentAt: created.createdAt,
                          channel: 'Antrean Sistem',
                          status: 'Menunggu',
                        });
                      }
                      showFeedback(
                        'success',
                        'Pengajuan cuti tersimpan. Siapkan pengiriman notifikasi email.'
                      );
                      return created;
                    }}
                    onDecideLeave={async (id, status) => {
                      const existing = dashboard.leaveRequests.find((l) => l.id === id);
                      if (isServerSession) {
                        try {
                          await apiFetch(`/api/leaves/${encodeURIComponent(id)}`, {
                            method: 'PATCH',
                            body: JSON.stringify({ status }),
                          });
                          if (!activeCloudUid) {
                            await fetchDashboard(authToken);
                          }
                        } catch (err) {
                          if (!(activeCloudUid && isNotFoundError(err))) {
                            throw err;
                          }
                        }
                      }
                      if (activeCloudUid) {
                        await fsUpdateLeaveStatus(DEFAULT_WORKSPACE_ID, id, status);
                        if (
                          status === 'Disetujui' &&
                          existing &&
                          existing.status !== 'Disetujui'
                        ) {
                          await fsAddAttendance(DEFAULT_WORKSPACE_ID, activeCloudUid, {
                            id: `ABS-${Date.now().toString().slice(-6)}`,
                            tanggal: existing.tanggalMulai,
                            employeeId: existing.employeeId,
                            namaKaryawan: existing.namaKaryawan,
                            divisi: existing.divisi,
                            status:
                              existing.jenisCuti === 'Izin Khusus'
                                ? 'Izin'
                                : existing.jenisCuti === 'Cuti Sakit'
                                ? 'Sakit'
                                : 'Cuti',
                            jamMasuk: '-',
                            keterangan: `${existing.jenisCuti}: ${existing.alasan}`,
                          });
                        } else if (
                          status === 'Menunggu' &&
                          existing?.status === 'Disetujui'
                        ) {
                          const linkedAttendances = dashboard.attendanceRecords.filter(
                            (a) =>
                              a.employeeId === existing.employeeId &&
                              a.tanggal === existing.tanggalMulai &&
                              a.keterangan === `${existing.jenisCuti}: ${existing.alasan}`
                          );
                          for (const att of linkedAttendances) {
                            await fsDeleteAttendance(DEFAULT_WORKSPACE_ID, att.id);
                          }
                        }
                      }
                      showFeedback(
                        'success',
                        status === 'Menunggu'
                          ? `Keputusan cuti ${id} dikembalikan ke status Menunggu.`
                          : `Pengajuan cuti ${id} telah ${status.toLowerCase()}.`
                      );
                    }}
                    onRequestSendLeaveEmail={(leave) => {
                      if (!workspaceConnected) {
                        showFeedback(
                          'error',
                          `Pengajuan cuti ${leave.id} tercatat dalam antrean. Hubungkan Google Workspace (Sign in with Google) di menu Google Drive & Sheet untuk mengirim email langsung via Gmail API.`
                        );
                        return;
                      }
                      setConfirmAction({ type: 'send_leave_email', leave });
                    }}
                    onRequestSavePdfToDrive={(fileName, blob) => {
                      setConfirmAction({
                        type: 'upload_pdf_drive',
                        fileName,
                        blob,
                      });
                    }}
                  />
                  <SignatureFooter
                    title="Tanda Tangan HRD & Pimpinan Perusahaan"
                    roles={[
                      UserRole.HRD,
                      UserRole.DIREKTUR_UTAMA,
                      UserRole.OWNER,
                    ]}
                    roleSignatures={dashboard.roleSignatures}
                    companySettings={activeSettings}
                  />
                  </div>
                )}

                {activeTab === 'sheets' && (
                  <GoogleSheetsSyncSection
                    sheetsConfig={dashboard.sheetsConfig}
                    companySettings={activeSettings}
                    workspaceConnected={workspaceConnected}
                    workspaceEmail={workspaceEmail}
                    cloudDbConnected={cloudDbConnected}
                    cloudDbEmail={firebaseUser?.email || null}
                    canConfigure={canConfigureSheets}
                    onConnectCloudDb={handleConnectCloudDb}
                    onGoogleSignIn={handleGoogleSignIn}
                    onGoogleLogout={handleGoogleLogout}
                    onRequestCreateSpreadsheet={() =>
                      setConfirmAction({ type: 'create_sheet' })
                    }
                    onRequestSyncSpreadsheet={(spreadsheetId) =>
                      setConfirmAction({ type: 'sync_sheet', spreadsheetId })
                    }
                    onRequestBackupToDrive={() =>
                      setConfirmAction({ type: 'backup_drive' })
                    }
                    onSaveConfig={async (payload) => {
                      let savedCfg: SheetsSyncConfig;
                      if (isServerSession) {
                        savedCfg = await apiFetch<SheetsSyncConfig>('/api/sheets-config', {
                          method: 'POST',
                          body: JSON.stringify(payload),
                        });
                        await fetchDashboard(authToken);
                      } else {
                        savedCfg = {
                          ...dashboard.sheetsConfig,
                          spreadsheetId:
                            payload.spreadsheetId !== undefined
                              ? payload.spreadsheetId
                              : dashboard.sheetsConfig.spreadsheetId,
                          spreadsheetUrl:
                            payload.spreadsheetUrl !== undefined
                              ? payload.spreadsheetUrl
                              : dashboard.sheetsConfig.spreadsheetUrl,
                          hrdNotificationEmail:
                            payload.hrdNotificationEmail !== undefined
                              ? payload.hrdNotificationEmail
                              : dashboard.sheetsConfig.hrdNotificationEmail,
                          lastSyncedAt: new Date().toLocaleString('id-ID'),
                          lastSyncedBy: currentUser.displayName,
                        };
                      }
                      if (activeCloudUid) {
                        await fsSaveSheetsConfig(DEFAULT_WORKSPACE_ID, activeCloudUid, savedCfg);
                      }
                      showFeedback(
                        'success',
                        'Pengaturan Google Spreadsheet & Email HRD disimpan.'
                      );
                    }}
                  />
                )}

                {activeTab === 'settings' && isOperator && (
                  <AppSettingsSection
                    settings={activeSettings}
                    roleSignatures={dashboard.roleSignatures}
                    onSaveSettings={async (payload) => {
                      let savedSettings: CompanySettings | null = null;
                      if (isServerSession) {
                        savedSettings = await apiFetch<CompanySettings>('/api/settings', {
                          method: 'PUT',
                          body: JSON.stringify(payload),
                        });
                        await fetchDashboard(authToken);
                      }
                      if (activeCloudUid) {
                        await fsSaveCompanySettings(
                          DEFAULT_WORKSPACE_ID,
                          activeCloudUid,
                          payload,
                          currentUser.displayName
                        );
                      }
                      setPublicSettings((prev) => ({
                        ...prev,
                        ...(savedSettings || payload),
                      }));
                      showFeedback(
                        'success',
                        'Pengaturan perusahaan, logo, warna tampilan, dan background login berhasil diperbarui.'
                      );
                    }}
                    onResetRolePassword={async (username, newPassword) => {
                      if (!isServerSession) {
                        throw new Error('Reset password akun lokal hanya tersedia saat server Node aktif.');
                      }
                      await apiFetch('/api/settings/password', {
                        method: 'POST',
                        body: JSON.stringify({ username, newPassword }),
                      });
                    }}
                    onSaveRoleSignature={async (targetRole, payload) => {
                      let savedProf: RoleSignatureProfile;
                      if (isServerSession) {
                        savedProf = await apiFetch<RoleSignatureProfile>(
                          `/api/settings/signatures/${targetRole}`,
                          {
                            method: 'PUT',
                            body: JSON.stringify(payload),
                          }
                        );
                        await fetchDashboard(authToken);
                      } else {
                        const existing = dashboard.roleSignatures?.[targetRole];
                        savedProf = {
                          role: targetRole,
                          nama: payload.nama,
                          jabatan: payload.jabatan || existing?.jabatan || targetRole,
                          ttdDataUrl: payload.ttdDataUrl !== undefined ? payload.ttdDataUrl : (existing?.ttdDataUrl || ''),
                          updatedAt: new Date().toLocaleString('id-ID'),
                        };
                      }
                      if (activeCloudUid) {
                        await fsSaveRoleSignature(DEFAULT_WORKSPACE_ID, activeCloudUid, savedProf);
                      }
                      showFeedback(
                        'success',
                        `Nama & TTD untuk peran ${targetRole} berhasil diperbarui.`
                      );
                    }}
                    onResetAllData={async () => {
                      if (isServerSession) {
                        await apiFetch('/api/admin/reset-all', {
                          method: 'POST',
                        });
                      }
                      if (activeCloudUid && firebaseUser) {
                        await fsResetWorkspaceToFresh(
                          firebaseUser,
                          DEFAULT_WORKSPACE_ID
                        );
                      }
                      if (backendAvailable) {
                        setPortalInitialized(false);
                      }
                      setPublicSettings(DEFAULT_COMPANY_SETTINGS);
                      handlePortalLogout();
                      showFeedback(
                        'success',
                        'Seluruh data berhasil dikosongkan dan aplikasi dikembalikan ke kondisi awal.'
                      );
                    }}
                  />
                )}
              </>
            )}
          </main>
        </div>
      </div>

      {/* Self-service Role Name & TTD Modal for Every Logged-in User */}
      {mySignatureProfile && (
        <MySignatureModal
          key={`${role}-${signatureModalOpen ? 'open' : 'closed'}`}
          open={signatureModalOpen}
          profile={mySignatureProfile}
          companySettings={activeSettings}
          onClose={() => setSignatureModalOpen(false)}
          onSave={async (payload) => {
            let savedProf: RoleSignatureProfile;
            if (isServerSession) {
              savedProf = await apiFetch<RoleSignatureProfile>('/api/my-signature', {
                method: 'PUT',
                body: JSON.stringify(payload),
              });
              await fetchDashboard(authToken);
            } else {
              savedProf = {
                ...mySignatureProfile,
                nama: payload.nama,
                jabatan: payload.jabatan || mySignatureProfile.jabatan,
                ttdDataUrl: payload.ttdDataUrl !== undefined ? payload.ttdDataUrl : mySignatureProfile.ttdDataUrl,
                updatedAt: new Date().toLocaleString('id-ID'),
              };
            }
            if (activeCloudUid) {
              await fsSaveRoleSignature(DEFAULT_WORKSPACE_ID, activeCloudUid, savedProf);
            }
            showFeedback(
              'success',
              'Nama lengkap dan tanda tangan (TTD) Anda berhasil disimpan.'
            );
          }}
        />
      )}

      {/* Explicit Confirmation Modal for Workspace Mutations (Drive, Sheets & Gmail) */}
      <ConfirmationModal
        open={Boolean(confirmAction)}
        loading={confirmBusy}
        title={
          confirmAction?.type === 'create_sheet'
            ? 'Buat Google Spreadsheet Perusahaan Baru?'
            : confirmAction?.type === 'sync_sheet'
            ? 'Sinkronkan Data ke Google Spreadsheet?'
            : confirmAction?.type === 'backup_drive'
            ? 'Simpan Cadangan Data ke Google Drive?'
            : confirmAction?.type === 'upload_pdf_drive'
            ? 'Unggah Laporan PDF ke Google Drive?'
            : confirmAction?.type === 'send_leave_email'
            ? 'Kirim Notifikasi Email Pengajuan Cuti?'
            : ''
        }
        description={
          confirmAction?.type === 'create_sheet'
            ? 'Aplikasi akan membuat Google Spreadsheet baru di Google Drive Anda dan menuliskan seluruh tab data perusahaan termasuk Timbangan & Tanda_Tangan_Pengguna.'
            : confirmAction?.type === 'sync_sheet'
            ? `Operasi ini akan memperbarui dan menimpa isi tab Operasional, Timbangan, Keuangan, Jurnal_Umum, Petty_Cash, Data_Karyawan, Absensi_Izin, Pengajuan_Cuti, Tanda_Tangan_Pengguna, dan Pengaturan_Perusahaan pada Spreadsheet ID "${confirmAction.spreadsheetId}".`
            : confirmAction?.type === 'backup_drive'
            ? 'Aplikasi akan menyimpan file cadangan JSON seluruh data perusahaan ke folder "SIM Perusahaan - Arsip & Data" di Google Drive Anda.'
            : confirmAction?.type === 'upload_pdf_drive'
            ? `File laporan PDF "${confirmAction.fileName}" akan diunggah dan disimpan ke folder "SIM Perusahaan - Arsip & Data" di Google Drive Anda.`
            : confirmAction?.type === 'send_leave_email'
            ? `Email pemberitahuan pengajuan cuti atas nama ${confirmAction.leave.namaKaryawan} akan dikirim melalui akun Gmail Anda ke ${confirmAction.leave.emailRecipient}.`
            : ''
        }
        details={
          confirmAction?.type === 'send_leave_email'
            ? [
                `Penerima: ${confirmAction.leave.emailRecipient}`,
                `Jenis: ${confirmAction.leave.jenisCuti} (${confirmAction.leave.jumlahHari} hari)`,
                `Periode: ${confirmAction.leave.tanggalMulai} s/d ${confirmAction.leave.tanggalSelesai}`,
              ]
            : undefined
        }
        confirmLabel={
          confirmAction?.type === 'send_leave_email'
            ? 'Kirim Email Sekarang'
            : 'Ya, Lanjutkan'
        }
        onCancel={() => {
          if (!confirmBusy) setConfirmAction(null);
        }}
        onConfirm={() => void executeConfirmedWorkspaceAction()}
      />
    </div>
  );
}
