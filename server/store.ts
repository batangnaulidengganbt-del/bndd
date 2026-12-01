import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import {
  AttendanceRecord,
  CompanySettings,
  EmailNotificationLog,
  Employee,
  FinancialRecord,
  LeaveRequest,
  ManualJournalEntry,
  OperationalActivity,
  PettyCashRequest,
  ROLE_DEFINITIONS,
  RoleSignatureProfile,
  SheetsSyncConfig,
  UserRole,
  WeighbridgeRecord,
} from '../src/types.ts';

export interface StoredCredential {
  username: string;
  role: UserRole;
  displayName: string;
  passwordHash: string;
  salt: string;
}

export interface StoreData {
  credentials: Record<string, StoredCredential>;
  companySettings: CompanySettings;
  roleSignatures: Record<UserRole, RoleSignatureProfile>;
  operationalActivities: OperationalActivity[];
  weighbridgeRecords: WeighbridgeRecord[];
  financialRecords: FinancialRecord[];
  journalEntries: ManualJournalEntry[];
  pettyCashRequests: PettyCashRequest[];
  employees: Employee[];
  attendanceRecords: AttendanceRecord[];
  leaveRequests: LeaveRequest[];
  emailLogs: EmailNotificationLog[];
  sheetsConfig: SheetsSyncConfig;
}

const DATA_DIR = path.resolve(process.cwd(), 'server', 'data');
const STORE_PATH = path.resolve(DATA_DIR, 'store.json');

export function hashPassword(
  password: string,
  existingSalt?: string
): { hash: string; salt: string } {
  const salt = existingSalt || crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return { hash: derived, salt };
}

export function verifyPassword(
  password: string,
  storedHash: string,
  salt: string
): boolean {
  const derivedBuffer = crypto.scryptSync(password, salt, 64);
  const storedBuffer = Buffer.from(storedHash, 'hex');
  if (derivedBuffer.length !== storedBuffer.length) {
    return false;
  }
  return crypto.timingSafeEqual(derivedBuffer, storedBuffer);
}

export function isValidImageDataUrl(value: string): boolean {
  if (value === '') return true;
  if (value.length > 750_000) return false;
  return /^data:image\/(png|jpeg|jpg|webp);base64,[A-Za-z0-9+/=]+$/.test(value);
}

export function isValidHexColor(value: string): boolean {
  return /^#[0-9a-fA-F]{6}$/.test(value);
}

function defaultCompanySettings(): CompanySettings {
  return {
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
    updatedAt: new Date().toISOString().slice(0, 10),
    updatedBy: 'Sistem',
  };
}

function defaultRoleSignatures(
  ownerName: string,
  today: string
): Record<UserRole, RoleSignatureProfile> {
  return {
    [UserRole.OPERATOR]: {
      role: UserRole.OPERATOR,
      nama: 'Operator Portal',
      jabatan: 'Operator Portal',
      ttdDataUrl: '',
      updatedAt: today,
    },
    [UserRole.ADMIN_OPERASIONAL]: {
      role: UserRole.ADMIN_OPERASIONAL,
      nama: 'Admin Operasional',
      jabatan: 'Admin Operasional',
      ttdDataUrl: '',
      updatedAt: today,
    },
    [UserRole.ADMIN_TIMBANGAN]: {
      role: UserRole.ADMIN_TIMBANGAN,
      nama: 'Admin Timbangan',
      jabatan: 'Admin Timbangan',
      ttdDataUrl: '',
      updatedAt: today,
    },
    [UserRole.FINANCE]: {
      role: UserRole.FINANCE,
      nama: 'Finance & Akuntansi',
      jabatan: 'Finance & Akuntansi',
      ttdDataUrl: '',
      updatedAt: today,
    },
    [UserRole.OWNER]: {
      role: UserRole.OWNER,
      nama: ownerName,
      jabatan: 'Owner / Pemilik Perusahaan',
      ttdDataUrl: '',
      updatedAt: today,
    },
    [UserRole.SPV]: {
      role: UserRole.SPV,
      nama: 'Supervisor (SPV)',
      jabatan: 'Supervisor (SPV)',
      ttdDataUrl: '',
      updatedAt: today,
    },
    [UserRole.DIREKTUR_UTAMA]: {
      role: UserRole.DIREKTUR_UTAMA,
      nama: 'Direktur Utama',
      jabatan: 'Direktur Utama',
      ttdDataUrl: '',
      updatedAt: today,
    },
    [UserRole.HRD]: {
      role: UserRole.HRD,
      nama: 'HRD Manager',
      jabatan: 'HRD Manager',
      ttdDataUrl: '',
      updatedAt: today,
    },
  };
}

function createInitialData(): StoreData {
  const today = new Date().toISOString().slice(0, 10);
  const initialSettings = defaultCompanySettings();

  return {
    credentials: {},
    companySettings: initialSettings,
    roleSignatures: defaultRoleSignatures(initialSettings.ownerName, today),
    operationalActivities: [],
    weighbridgeRecords: [],
    financialRecords: [],
    journalEntries: [],
    pettyCashRequests: [],
    employees: [],
    attendanceRecords: [],
    leaveRequests: [],
    emailLogs: [],
    sheetsConfig: {
      spreadsheetId: '',
      spreadsheetUrl: '',
      driveFolderId: '',
      driveFolderUrl: '',
      lastSyncedAt: '',
      lastDriveBackupAt: '',
      lastDriveFileUrl: '',
      hrdNotificationEmail: 'batangnaulidengganbt@gmail.com',
      lastSyncedBy: '',
    },
  };
}

let cachedStore: StoreData | null = null;

export function getStore(): StoreData {
  if (cachedStore) {
    return cachedStore;
  }
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  if (fs.existsSync(STORE_PATH)) {
    try {
      const raw = fs.readFileSync(STORE_PATH, 'utf-8');
      const parsed = JSON.parse(raw) as Partial<StoreData>;
      const defaults = createInitialData();
      const mergedSignatures: Record<UserRole, RoleSignatureProfile> = {
        ...defaults.roleSignatures,
      };
      if (parsed.roleSignatures && typeof parsed.roleSignatures === 'object') {
        for (const r of Object.values(UserRole)) {
          const incoming = (
            parsed.roleSignatures as Partial<
              Record<UserRole, RoleSignatureProfile>
            >
          )[r];
          if (incoming) {
            mergedSignatures[r] = {
              ...defaults.roleSignatures[r],
              ...incoming,
              role: r,
            };
          }
        }
      }
      const loaded: StoreData = {
        ...defaults,
        ...parsed,
        roleSignatures: mergedSignatures,
        weighbridgeRecords: Array.isArray(parsed.weighbridgeRecords)
          ? parsed.weighbridgeRecords.map((r) => ({
              ...r,
              nomorAntrian: r.nomorAntrian || '',
              noPembayaran: r.noPembayaran || '',
              tanggalPembayaran: r.tanggalPembayaran || r.tanggal || '',
              jamMasuk: r.jamMasuk || r.jam || '',
              jamKeluar: r.jamKeluar || '',
              fotoMasuk: r.fotoMasuk || '',
              keteranganFotoMasuk: r.keteranganFotoMasuk || '',
              fotoKeluar: r.fotoKeluar || '',
              keteranganFotoKeluar: r.keteranganFotoKeluar || '',
            }))
          : defaults.weighbridgeRecords,
        journalEntries: Array.isArray(parsed.journalEntries)
          ? parsed.journalEntries
          : defaults.journalEntries,
        pettyCashRequests: Array.isArray(parsed.pettyCashRequests)
          ? parsed.pettyCashRequests
          : defaults.pettyCashRequests,
        companySettings: {
          ...defaults.companySettings,
          ...(parsed.companySettings || {}),
          loginBgColor:
            parsed.companySettings?.loginBgColor ||
            defaults.companySettings.loginBgColor,
          loginBgDataUrl: parsed.companySettings?.loginBgDataUrl || '',
          ringkasanSubjudul:
            parsed.companySettings?.ringkasanSubjudul ??
            defaults.companySettings.ringkasanSubjudul,
          ringkasanJudul:
            parsed.companySettings?.ringkasanJudul ??
            defaults.companySettings.ringkasanJudul,
          ringkasanDeskripsi:
            parsed.companySettings?.ringkasanDeskripsi ??
            defaults.companySettings.ringkasanDeskripsi,
        },
        sheetsConfig: {
          ...defaults.sheetsConfig,
          ...(parsed.sheetsConfig || {}),
        },
      };
      cachedStore = loaded;
      return loaded;
    } catch {
      const initial = createInitialData();
      cachedStore = initial;
      saveStore(initial);
      return initial;
    }
  }
  const initial = createInitialData();
  cachedStore = initial;
  saveStore(initial);
  return initial;
}

export function saveStore(data: StoreData): void {
  cachedStore = data;
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  fs.writeFileSync(STORE_PATH, JSON.stringify(data, null, 2), 'utf-8');
}

export function resetStoreToInitial(): StoreData {
  const fresh = createInitialData();
  saveStore(fresh);
  return fresh;
}

export function isPortalInitialized(): boolean {
  const envPass = process.env.PORTAL_ACCESS_PASSWORD?.trim();
  if (envPass && envPass.length > 0) {
    return true;
  }
  const store = getStore();
  return Object.keys(store.credentials).length > 0;
}

export function initializeAllRolePasswords(password: string): void {
  const store = getStore();
  for (const def of ROLE_DEFINITIONS) {
    const { hash, salt } = hashPassword(password);
    store.credentials[def.username] = {
      username: def.username,
      role: def.role,
      displayName: def.label,
      passwordHash: hash,
      salt,
    };
  }
  saveStore(store);
}

export function updateSingleRolePassword(
  username: string,
  newPassword: string
): boolean {
  const clean = username.trim().toLowerCase();
  const def = ROLE_DEFINITIONS.find((r) => r.username === clean);
  if (!def) return false;
  const store = getStore();
  const { hash, salt } = hashPassword(newPassword);
  store.credentials[def.username] = {
    username: def.username,
    role: def.role,
    displayName: def.label,
    passwordHash: hash,
    salt,
  };
  saveStore(store);
  return true;
}

export function authenticateUser(
  username: string,
  password: string
): {
  username: string;
  role: UserRole;
  displayName: string;
  isReadOnly: boolean;
} | null {
  const cleanUsername = username.trim().toLowerCase();
  const def = ROLE_DEFINITIONS.find((r) => r.username === cleanUsername);
  if (!def) {
    return null;
  }

  const store = getStore();
  const displayName =
    def.role === UserRole.OWNER
      ? `${store.companySettings.ownerName} (Owner)`
      : def.label;

  const envPass = process.env.PORTAL_ACCESS_PASSWORD?.trim();
  if (envPass && envPass.length > 0) {
    const a = Buffer.from(password);
    const b = Buffer.from(envPass);
    if (a.length === b.length && crypto.timingSafeEqual(a, b)) {
      return {
        username: def.username,
        role: def.role,
        displayName,
        isReadOnly: def.isReadOnly,
      };
    }
  }

  const cred = store.credentials[cleanUsername];
  if (!cred) {
    // If store was initialized earlier before Operator role was added, allow Operator if matching any existing role credential? No — require explicit password set or reset by setup.
    return null;
  }
  const ok = verifyPassword(password, cred.passwordHash, cred.salt);
  if (!ok) {
    return null;
  }
  return {
    username: def.username,
    role: def.role,
    displayName,
    isReadOnly: def.isReadOnly,
  };
}
