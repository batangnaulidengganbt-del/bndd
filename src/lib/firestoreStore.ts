import { User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from './firebase';
import {
  AttendanceRecord,
  CompanySettings,
  DashboardPayload,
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
} from '../types';

export const DEFAULT_WORKSPACE_ID = 'default-company';
export const BOOTSTRAPPED_ADMIN_EMAIL = 'batangnaulidengganbt@gmail.com';

const IMAGE_MAX_LENGTH = 450000;
const LOGIN_BG_MAX_LENGTH = 350000;
const WEIGH_PHOTO_MAX_LENGTH = 200000;

function sanitizeId(raw: string, fallback = 'DOC-1'): string {
  const cleaned = String(raw || '')
    .trim()
    .replace(/[^a-zA-Z0-9_\-]/g, '-')
    .slice(0, 128);
  return cleaned.length > 0 ? cleaned : fallback;
}

function clampStr(val: unknown, max: number, fallback = ''): string {
  const str = val === undefined || val === null ? fallback : String(val);
  return str.slice(0, max);
}

function clampRequiredStr(val: unknown, max: number, fallback = '-'): string {
  const trimmed = clampStr(val, max, fallback).trim();
  return trimmed.length > 0 ? trimmed : fallback.slice(0, max);
}

function clampImage(val: unknown): string {
  const str = typeof val === 'string' ? val : '';
  if (str.length > IMAGE_MAX_LENGTH) {
    return '';
  }
  return str;
}

function clampLoginBg(val: unknown): string {
  const str = typeof val === 'string' ? val : '';
  if (str.length > LOGIN_BG_MAX_LENGTH) {
    return '';
  }
  return str;
}

function clampWeighPhoto(val: unknown): string {
  const str = typeof val === 'string' ? val : '';
  if (str.length > WEIGH_PHOTO_MAX_LENGTH) {
    return '';
  }
  return str;
}

function clampNum(val: unknown, min = 0): number {
  const n = Number(val);
  if (!Number.isFinite(n) || n < min) return min;
  return n;
}

function formatTsLabel(ts: unknown, fallback = ''): string {
  if (ts instanceof Timestamp) {
    return ts.toDate().toLocaleString('id-ID');
  }
  return fallback;
}

function isBootstrappedAdminUser(user: User): boolean {
  return (
    user.email === BOOTSTRAPPED_ADMIN_EMAIL && user.emailVerified === true
  );
}

function buildRoleSignaturesDefaults(): Record<UserRole, RoleSignatureProfile> {
  const nowLabel = new Date().toLocaleString('id-ID');
  const map = {} as Record<UserRole, RoleSignatureProfile>;
  for (const def of ROLE_DEFINITIONS) {
    map[def.role] = {
      role: def.role,
      nama: def.label,
      jabatan: def.label,
      ttdDataUrl: '',
      updatedAt: nowLabel,
    };
  }
  return map;
}

export const STATIC_FALLBACK_SETTINGS: CompanySettings = {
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
  updatedBy: 'Sistem',
};

export const STATIC_FALLBACK_SHEETS: SheetsSyncConfig = {
  spreadsheetId: '',
  spreadsheetUrl: '',
  driveFolderId: '',
  driveFolderUrl: '',
  lastSyncedAt: '',
  lastDriveBackupAt: '',
  lastDriveFileUrl: '',
  hrdNotificationEmail: BOOTSTRAPPED_ADMIN_EMAIL,
  lastSyncedBy: '',
};

export interface WorkspaceLiveData {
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
  workspaceOwnerUid: string;
}

function mapCompanySettingsDoc(
  data: Record<string, unknown>
): CompanySettings {
  return {
    companyName: clampRequiredStr(
      data.companyName,
      200,
      STATIC_FALLBACK_SETTINGS.companyName
    ),
    ownerName: clampRequiredStr(
      data.ownerName,
      200,
      STATIC_FALLBACK_SETTINGS.ownerName
    ),
    logoDataUrl: clampImage(data.logoDataUrl),
    primaryColor: clampRequiredStr(data.primaryColor, 20, '#0F2942'),
    accentColor: clampRequiredStr(data.accentColor, 20, '#1D4ED8'),
    loginBgColor: clampRequiredStr(data.loginBgColor, 40, '#f8fafc'),
    loginBgDataUrl: clampLoginBg(data.loginBgDataUrl),
    ringkasanSubjudul: clampStr(
      data.ringkasanSubjudul,
      160,
      STATIC_FALLBACK_SETTINGS.ringkasanSubjudul || ''
    ),
    ringkasanJudul: clampStr(
      data.ringkasanJudul,
      200,
      STATIC_FALLBACK_SETTINGS.ringkasanJudul || ''
    ),
    ringkasanDeskripsi: clampStr(
      data.ringkasanDeskripsi,
      1000,
      STATIC_FALLBACK_SETTINGS.ringkasanDeskripsi || ''
    ),
    updatedAt:
      clampStr(data.updatedAtLabel, 64) || formatTsLabel(data.updatedAt, ''),
    updatedBy: clampStr(data.updatedBy, 120),
  };
}

export async function ensureWorkspaceInitialized(
  user: User,
  seedData?: Partial<DashboardPayload>,
  workspaceId = DEFAULT_WORKSPACE_ID
): Promise<{ created: boolean; ownerUid: string }> {
  const wsPath = `workspaces/${workspaceId}`;
  const wsRef = doc(db, 'workspaces', workspaceId);
  let snap;
  try {
    snap = await getDoc(wsRef);
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, wsPath);
  }

  if (snap.exists()) {
    const existingOwner = String(snap.data()?.ownerUid || user.uid);
    return { created: false, ownerUid: existingOwner };
  }

  const settings = seedData?.companySettings || STATIC_FALLBACK_SETTINGS;
  const nowLabel = new Date().toLocaleString('id-ID');

  try {
    await setDoc(wsRef, {
      id: workspaceId,
      ownerUid: user.uid,
      companyName: clampRequiredStr(
        settings.companyName,
        200,
        STATIC_FALLBACK_SETTINGS.companyName
      ),
      ownerName: clampRequiredStr(
        settings.ownerName,
        200,
        STATIC_FALLBACK_SETTINGS.ownerName
      ),
      logoDataUrl: clampImage(settings.logoDataUrl),
      primaryColor: clampRequiredStr(settings.primaryColor, 20, '#0F2942'),
      accentColor: clampRequiredStr(settings.accentColor, 20, '#1D4ED8'),
      loginBgColor: clampRequiredStr(settings.loginBgColor, 40, '#f8fafc'),
      loginBgDataUrl: clampLoginBg(settings.loginBgDataUrl),
      ringkasanSubjudul: clampStr(
        settings.ringkasanSubjudul,
        160,
        STATIC_FALLBACK_SETTINGS.ringkasanSubjudul || ''
      ),
      ringkasanJudul: clampStr(
        settings.ringkasanJudul,
        200,
        STATIC_FALLBACK_SETTINGS.ringkasanJudul || ''
      ),
      ringkasanDeskripsi: clampStr(
        settings.ringkasanDeskripsi,
        1000,
        STATIC_FALLBACK_SETTINGS.ringkasanDeskripsi || ''
      ),
      updatedBy: clampStr(settings.updatedBy || user.displayName || user.email, 120),
      updatedAtLabel: clampStr(settings.updatedAt || nowLabel, 64),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, wsPath);
  }

  // Seed member record + initial subcollections
  const operations: Array<() => Promise<void>> = [];

  operations.push(async () => {
    const memberPath = `${wsPath}/members/${user.uid}`;
    try {
      await setDoc(doc(db, memberPath), {
        uid: user.uid,
        ownerUid: user.uid,
        roleLabel: isBootstrappedAdminUser(user) ? 'Operator Admin' : 'Anggota Perusahaan',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, memberPath);
    }
  });

  const sigs = seedData?.roleSignatures || buildRoleSignaturesDefaults();
  for (const def of ROLE_DEFINITIONS) {
    const profile = sigs[def.role] || {
      role: def.role,
      nama: def.label,
      jabatan: def.label,
      ttdDataUrl: '',
      updatedAt: nowLabel,
    };
    operations.push(async () => {
      const p = `${wsPath}/roleSignatures/${def.role}`;
      try {
        await setDoc(doc(db, p), {
          role: def.role,
          nama: clampStr(profile.nama, 160),
          jabatan: clampStr(profile.jabatan, 120),
          ttdDataUrl: clampImage(profile.ttdDataUrl),
          updatedAtLabel: clampStr(profile.updatedAt || nowLabel, 64),
          ownerUid: user.uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } catch (error) {
        handleFirestoreError(error, OperationType.CREATE, p);
      }
    });
  }

  for (const item of seedData?.operationalActivities || []) {
    operations.push(() =>
      fsUpsertOperational(workspaceId, user.uid, item, true)
    );
  }
  for (const item of seedData?.weighbridgeRecords || []) {
    operations.push(() =>
      fsUpsertWeighbridge(workspaceId, user.uid, item, true)
    );
  }
  for (const item of seedData?.financialRecords || []) {
    operations.push(() =>
      fsUpsertFinancialRecord(workspaceId, user.uid, item, true)
    );
  }
  for (const item of seedData?.journalEntries || []) {
    operations.push(() =>
      fsUpsertJournalEntry(workspaceId, user.uid, item, true)
    );
  }
  for (const item of seedData?.pettyCashRequests || []) {
    operations.push(() =>
      fsCreatePettyCash(workspaceId, user.uid, item)
    );
  }
  for (const emp of seedData?.employees || []) {
    operations.push(() =>
      fsUpsertEmployee(workspaceId, user.uid, emp, true)
    );
  }
  for (const att of seedData?.attendanceRecords || []) {
    operations.push(() =>
      fsAddAttendance(workspaceId, user.uid, att)
    );
  }
  for (const leave of seedData?.leaveRequests || []) {
    operations.push(() =>
      fsCreateLeaveOnly(workspaceId, user.uid, leave)
    );
  }
  for (const log of seedData?.emailLogs || []) {
    operations.push(() =>
      fsWriteEmailLog(workspaceId, user.uid, log)
    );
  }
  operations.push(() =>
    fsSaveSheetsConfig(
      workspaceId,
      user.uid,
      seedData?.sheetsConfig || STATIC_FALLBACK_SHEETS,
      true
    )
  );

  for (const op of operations) {
    await op();
  }

  return { created: true, ownerUid: user.uid };
}

export function subscribeWorkspaceData(
  user: User,
  onUpdate: (partial: Partial<WorkspaceLiveData>) => void,
  workspaceId = DEFAULT_WORKSPACE_ID
): () => void {
  const wsPath = `workspaces/${workspaceId}`;
  const isAdminEmail = isBootstrappedAdminUser(user);

  const listQuery = (subcollection: string) => {
    const colRef = collection(db, `${wsPath}/${subcollection}`);
    return isAdminEmail
      ? colRef
      : query(colRef, where('ownerUid', '==', user.uid));
  };

  const unsubs: Array<() => void> = [];

  // 1. Workspace root (company settings)
  unsubs.push(
    onSnapshot(
      doc(db, wsPath),
      (snap) => {
        if (snap.exists()) {
          const data = snap.data() as Record<string, unknown>;
          onUpdate({
            companySettings: mapCompanySettingsDoc(data),
            workspaceOwnerUid: String(data.ownerUid || user.uid),
          });
        }
      },
      (error) => {
        handleFirestoreError(error, OperationType.GET, wsPath);
      }
    )
  );

  // 2. Role signatures
  unsubs.push(
    onSnapshot(
      listQuery('roleSignatures'),
      (snap) => {
        const sigs = buildRoleSignaturesDefaults();
        snap.forEach((docSnap) => {
          const d = docSnap.data() as Record<string, unknown>;
          const r = String(d.role || docSnap.id) as UserRole;
          if (r in sigs) {
            sigs[r] = {
              role: r,
              nama: clampStr(d.nama, 160),
              jabatan: clampStr(d.jabatan, 120),
              ttdDataUrl: clampImage(d.ttdDataUrl),
              updatedAt:
                clampStr(d.updatedAtLabel, 64) ||
                formatTsLabel(d.updatedAt, ''),
            };
          }
        });
        onUpdate({ roleSignatures: sigs });
      },
      (error) => {
        handleFirestoreError(
          error,
          OperationType.LIST,
          `${wsPath}/roleSignatures`
        );
      }
    )
  );

  // 3. Operational activities
  unsubs.push(
    onSnapshot(
      listQuery('operationalActivities'),
      (snap) => {
        const rows: OperationalActivity[] = snap.docs.map((docSnap) => {
          const d = docSnap.data() as Record<string, unknown>;
          return {
            id: String(d.id || docSnap.id),
            tanggal: clampStr(d.tanggal, 32),
            judul: clampStr(d.judul, 240),
            divisi: clampStr(d.divisi, 120),
            pic: clampStr(d.pic, 120),
            status: (d.status as OperationalActivity['status']) || 'Terjadwal',
            estimasiBiaya: clampNum(d.estimasiBiaya),
            realisasiBiaya: clampNum(d.realisasiBiaya),
            statusKeuangan:
              (d.statusKeuangan as OperationalActivity['statusKeuangan']) ||
              'Belum Diajukan',
            catatan: clampStr(d.catatan, 2000),
            updatedBy: clampStr(d.updatedBy, 120),
            updatedAt:
              clampStr(d.updatedAtLabel, 64) || formatTsLabel(d.updatedAt, ''),
          };
        });
        rows.sort((a, b) => b.tanggal.localeCompare(a.tanggal));
        onUpdate({ operationalActivities: rows });
      },
      (error) => {
        handleFirestoreError(
          error,
          OperationType.LIST,
          `${wsPath}/operationalActivities`
        );
      }
    )
  );

  // 4. Weighbridge records
  unsubs.push(
    onSnapshot(
      listQuery('weighbridgeRecords'),
      (snap) => {
        const rows: WeighbridgeRecord[] = snap.docs.map((docSnap) => {
          const d = docSnap.data() as Record<string, unknown>;
          return {
            id: String(d.id || docSnap.id),
            nomorAntrian: clampStr(d.nomorAntrian, 40),
            nomorSpb: clampStr(d.nomorSpb, 80),
            noPembayaran: clampStr(d.noPembayaran, 80),
            tanggalPembayaran: clampStr(d.tanggalPembayaran, 32) || clampStr(d.tanggal, 32),
            tanggal: clampStr(d.tanggal, 32),
            jamMasuk: clampStr(d.jamMasuk, 20),
            jamKeluar: clampStr(d.jamKeluar, 20),
            platMobil: clampStr(d.platMobil, 40),
            namaSupir: clampStr(d.namaSupir, 120),
            komoditas: clampStr(d.komoditas, 120),
            beratBruto: clampNum(d.beratBruto),
            beratTarra: clampNum(d.beratTarra),
            beratNetto: clampNum(d.beratNetto),
            fotoMasuk: clampWeighPhoto(d.fotoMasuk),
            keteranganFotoMasuk: clampStr(d.keteranganFotoMasuk, 300),
            fotoKeluar: clampWeighPhoto(d.fotoKeluar),
            keteranganFotoKeluar: clampStr(d.keteranganFotoKeluar, 300),
            ttdSupir: clampImage(d.ttdSupir),
            ttdAdmin: clampImage(d.ttdAdmin),
            namaAdmin: clampStr(d.namaAdmin, 120),
            catatan: clampStr(d.catatan, 2000),
            updatedBy: clampStr(d.updatedBy, 120),
            updatedAt:
              clampStr(d.updatedAtLabel, 64) || formatTsLabel(d.updatedAt, ''),
          };
        });
        rows.sort((a, b) => b.tanggal.localeCompare(a.tanggal));
        onUpdate({ weighbridgeRecords: rows });
      },
      (error) => {
        handleFirestoreError(
          error,
          OperationType.LIST,
          `${wsPath}/weighbridgeRecords`
        );
      }
    )
  );

  // 5. Financial records
  unsubs.push(
    onSnapshot(
      listQuery('financialRecords'),
      (snap) => {
        const rows: FinancialRecord[] = snap.docs.map((docSnap) => {
          const d = docSnap.data() as Record<string, unknown>;
          return {
            id: String(d.id || docSnap.id),
            tanggal: clampStr(d.tanggal, 32),
            jenis: (d.jenis as FinancialRecord['jenis']) || 'Pemasukan',
            kategori: clampStr(d.kategori, 120),
            deskripsi: clampStr(d.deskripsi, 500),
            nominal: clampNum(d.nominal),
            referensiOpsId: clampStr(d.referensiOpsId, 128) || undefined,
            statusVerifikasi:
              (d.statusVerifikasi as FinancialRecord['statusVerifikasi']) ||
              'Terverifikasi',
            createdBy: clampStr(d.createdBy, 120),
            updatedAt:
              clampStr(d.updatedAtLabel, 64) || formatTsLabel(d.updatedAt, ''),
          };
        });
        rows.sort((a, b) => b.tanggal.localeCompare(a.tanggal));
        onUpdate({ financialRecords: rows });
      },
      (error) => {
        handleFirestoreError(
          error,
          OperationType.LIST,
          `${wsPath}/financialRecords`
        );
      }
    )
  );

  // 6. Journal entries
  unsubs.push(
    onSnapshot(
      listQuery('journalEntries'),
      (snap) => {
        const rows: ManualJournalEntry[] = snap.docs.map((docSnap) => {
          const d = docSnap.data() as Record<string, unknown>;
          return {
            id: String(d.id || docSnap.id),
            tanggal: clampStr(d.tanggal, 32),
            nomorBukti: clampStr(d.nomorBukti, 80),
            akunDebitKode: clampStr(d.akunDebitKode, 32),
            akunDebitNama: clampStr(d.akunDebitNama, 120),
            akunKreditKode: clampStr(d.akunKreditKode, 32),
            akunKreditNama: clampStr(d.akunKreditNama, 120),
            keterangan: clampStr(d.keterangan, 500),
            nominal: clampNum(d.nominal),
            createdBy: clampStr(d.createdBy, 120),
            updatedAt:
              clampStr(d.updatedAtLabel, 64) || formatTsLabel(d.updatedAt, ''),
          };
        });
        rows.sort((a, b) => b.tanggal.localeCompare(a.tanggal));
        onUpdate({ journalEntries: rows });
      },
      (error) => {
        handleFirestoreError(
          error,
          OperationType.LIST,
          `${wsPath}/journalEntries`
        );
      }
    )
  );

  // 7. Petty cash requests
  unsubs.push(
    onSnapshot(
      listQuery('pettyCashRequests'),
      (snap) => {
        const rows: PettyCashRequest[] = snap.docs.map((docSnap) => {
          const d = docSnap.data() as Record<string, unknown>;
          return {
            id: String(d.id || docSnap.id),
            tanggal: clampStr(d.tanggal, 32),
            judul: clampStr(d.judul, 200),
            divisi: clampStr(d.divisi, 120),
            pemohon: clampStr(d.pemohon, 120),
            nominal: clampNum(d.nominal),
            rincianKebutuhan: clampStr(d.rincianKebutuhan, 2000),
            buktiFoto: clampImage(d.buktiFoto),
            status:
              (d.status as PettyCashRequest['status']) ||
              'Diajukan ke Finance',
            catatanFinance: clampStr(d.catatanFinance, 1000),
            catatanOwner: clampStr(d.catatanOwner, 1000),
            createdBy: clampStr(d.createdBy, 120),
            updatedAt:
              clampStr(d.updatedAtLabel, 64) || formatTsLabel(d.updatedAt, ''),
            verifiedByFinanceAt: clampStr(d.verifiedByFinanceAt, 64),
            decidedByOwnerAt: clampStr(d.decidedByOwnerAt, 64),
          };
        });
        rows.sort((a, b) => b.tanggal.localeCompare(a.tanggal));
        onUpdate({ pettyCashRequests: rows });
      },
      (error) => {
        handleFirestoreError(
          error,
          OperationType.LIST,
          `${wsPath}/pettyCashRequests`
        );
      }
    )
  );

  // 8. Employees (Directory + Private PII merged when authorized)
  unsubs.push(
    onSnapshot(
      listQuery('employees'),
      (snap) => {
        void (async () => {
          const list: Employee[] = await Promise.all(
            snap.docs.map(async (docSnap) => {
              const d = docSnap.data() as Record<string, unknown>;
              const empId = String(d.id || docSnap.id);
              const base: Employee = {
                id: empId,
                nik: clampStr(d.nik, 64),
                nama: clampStr(d.nama, 160),
                jabatan: clampStr(d.jabatan, 120),
                divisi: clampStr(d.divisi, 120),
                email: '',
                noHp: '',
                statusKerja:
                  (d.statusKerja as Employee['statusKerja']) || 'Tetap',
                gajiPokok: 0,
                pasFoto: clampImage(d.pasFoto),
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

              if (isAdminEmail || String(d.ownerUid || '') === user.uid) {
                const piiPath = `${wsPath}/employees/${empId}/private/pii`;
                try {
                  const piiSnap = await getDoc(doc(db, piiPath));
                  if (piiSnap.exists()) {
                    const p = piiSnap.data() as Record<string, unknown>;
                    base.email = clampStr(p.email, 200);
                    base.noHp = clampStr(p.noHp, 40);
                    base.gajiPokok = clampNum(p.gajiPokok);
                    base.bpjsKesehatan = {
                      terdaftar: Boolean(p.bpjsKesehatanTerdaftar),
                      noKartu: clampStr(p.bpjsKesehatanNoKartu, 64),
                      faskes: clampStr(p.bpjsKesehatanFaskes, 160),
                      kelas:
                        (p.bpjsKesehatanKelas as Employee['bpjsKesehatan']['kelas']) ||
                        '-',
                      tanggalDaftar: clampStr(p.bpjsKesehatanTanggalDaftar, 32),
                    };
                    base.bpjsKetenagakerjaan = {
                      terdaftar: Boolean(p.bpjsKetenagakerjaanTerdaftar),
                      noKpj: clampStr(p.bpjsKetenagakerjaanNoKpj, 64),
                      program: clampStr(p.bpjsKetenagakerjaanProgram, 160),
                      tanggalDaftar: clampStr(
                        p.bpjsKetenagakerjaanTanggalDaftar,
                        32
                      ),
                    };
                  }
                } catch {
                  // PII read denied for non-owner member; directory remains readable
                }
              }

              return base;
            })
          );
          onUpdate({ employees: list });
        })();
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, `${wsPath}/employees`);
      }
    )
  );

  // 9. Attendance records
  unsubs.push(
    onSnapshot(
      listQuery('attendanceRecords'),
      (snap) => {
        const rows: AttendanceRecord[] = snap.docs.map((docSnap) => {
          const d = docSnap.data() as Record<string, unknown>;
          return {
            id: String(d.id || docSnap.id),
            tanggal: clampStr(d.tanggal, 32),
            employeeId: clampStr(d.employeeId, 128),
            namaKaryawan: clampStr(d.namaKaryawan, 160),
            divisi: clampStr(d.divisi, 120),
            status: (d.status as AttendanceRecord['status']) || 'Hadir',
            jamMasuk: clampStr(d.jamMasuk, 20),
            keterangan: clampStr(d.keterangan, 500),
          };
        });
        rows.sort((a, b) => b.tanggal.localeCompare(a.tanggal));
        onUpdate({ attendanceRecords: rows });
      },
      (error) => {
        handleFirestoreError(
          error,
          OperationType.LIST,
          `${wsPath}/attendanceRecords`
        );
      }
    )
  );

  // 10. Leave requests
  unsubs.push(
    onSnapshot(
      listQuery('leaveRequests'),
      (snap) => {
        void (async () => {
          const rows: LeaveRequest[] = await Promise.all(
            snap.docs.map(async (docSnap) => {
              const d = docSnap.data() as Record<string, unknown>;
              const leaveId = String(d.id || docSnap.id);
              let emailKaryawan = '-';
              let emailRecipient = BOOTSTRAPPED_ADMIN_EMAIL;
              if (isAdminEmail || String(d.ownerUid || '') === user.uid) {
                try {
                  const piiSnap = await getDoc(
                    doc(db, `${wsPath}/leaveRequests/${leaveId}/private/contact`)
                  );
                  if (piiSnap.exists()) {
                    const p = piiSnap.data() as Record<string, unknown>;
                    emailKaryawan = clampStr(p.emailKaryawan, 200, '-');
                    emailRecipient = clampStr(
                      p.emailRecipient,
                      200,
                      BOOTSTRAPPED_ADMIN_EMAIL
                    );
                  }
                } catch {
                  // Ignore for non-owners
                }
              }
              return {
                id: leaveId,
                employeeId: clampStr(d.employeeId, 128),
                namaKaryawan: clampStr(d.namaKaryawan, 160),
                divisi: clampStr(d.divisi, 120),
                emailKaryawan,
                jenisCuti:
                  (d.jenisCuti as LeaveRequest['jenisCuti']) || 'Cuti Tahunan',
                tanggalMulai: clampStr(d.tanggalMulai, 32),
                tanggalSelesai: clampStr(d.tanggalSelesai, 32),
                jumlahHari: clampNum(d.jumlahHari, 1),
                alasan: clampStr(d.alasan, 1000),
                status: (d.status as LeaveRequest['status']) || 'Menunggu',
                createdAt:
                  clampStr(d.createdAtLabel, 64) ||
                  formatTsLabel(d.createdAt, ''),
                submittedBy: clampStr(d.submittedBy, 120),
                emailNotificationStatus:
                  (d.emailNotificationStatus as LeaveRequest['emailNotificationStatus']) ||
                  'Menunggu Pengiriman Gmail',
                emailRecipient,
              };
            })
          );
          onUpdate({ leaveRequests: rows });
        })();
      },
      (error) => {
        handleFirestoreError(
          error,
          OperationType.LIST,
          `${wsPath}/leaveRequests`
        );
      }
    )
  );

  // 11. Email logs
  unsubs.push(
    onSnapshot(
      listQuery('emailLogs'),
      (snap) => {
        const rows: EmailNotificationLog[] = snap.docs.map((docSnap) => {
          const d = docSnap.data() as Record<string, unknown>;
          return {
            id: String(d.id || docSnap.id),
            leaveRequestId: clampStr(d.leaveRequestId, 128),
            recipient: clampStr(d.recipient, 200),
            subject: clampStr(d.subject, 300),
            sentAt: clampStr(d.sentAt, 64),
            channel:
              (d.channel as EmailNotificationLog['channel']) ||
              'Antrean Sistem',
            status: (d.status as EmailNotificationLog['status']) || 'Menunggu',
          };
        });
        onUpdate({ emailLogs: rows });
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, `${wsPath}/emailLogs`);
      }
    )
  );

  // 12. Sheets config
  unsubs.push(
    onSnapshot(
      doc(db, `${wsPath}/sheetsConfig/default`),
      (snap) => {
        if (snap.exists()) {
          const d = snap.data() as Record<string, unknown>;
          onUpdate({
            sheetsConfig: {
              spreadsheetId: clampStr(d.spreadsheetId, 256),
              spreadsheetUrl: clampStr(d.spreadsheetUrl, 512),
              driveFolderId: clampStr(d.driveFolderId, 256),
              driveFolderUrl: clampStr(d.driveFolderUrl, 512),
              lastSyncedAt: clampStr(d.lastSyncedAt, 64),
              lastDriveBackupAt: clampStr(d.lastDriveBackupAt, 64),
              lastDriveFileUrl: clampStr(d.lastDriveFileUrl, 512),
              hrdNotificationEmail: clampStr(
                d.hrdNotificationEmail,
                200,
                BOOTSTRAPPED_ADMIN_EMAIL
              ),
              lastSyncedBy: clampStr(d.lastSyncedBy, 120),
            },
          });
        }
      },
      (error) => {
        handleFirestoreError(
          error,
          OperationType.GET,
          `${wsPath}/sheetsConfig/default`
        );
      }
    )
  );

  return () => {
    for (const unsub of unsubs) {
      unsub();
    }
  };
}

// ---------------------------------------------------------------------------
// CRUD Persistence Helpers (Validating against firestore.rules & blueprint)
// ---------------------------------------------------------------------------
export async function fsSaveCompanySettings(
  workspaceId: string,
  uid: string,
  settings: Partial<CompanySettings>,
  updatedBy: string
): Promise<void> {
  const wsPath = `workspaces/${workspaceId}`;
  const ref = doc(db, wsPath);
  const nowLabel = new Date().toLocaleString('id-ID');
  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      await setDoc(ref, {
        id: workspaceId,
        ownerUid: uid,
        companyName: clampRequiredStr(
          settings.companyName,
          200,
          STATIC_FALLBACK_SETTINGS.companyName
        ),
        ownerName: clampRequiredStr(
          settings.ownerName,
          200,
          STATIC_FALLBACK_SETTINGS.ownerName
        ),
        logoDataUrl: clampImage(settings.logoDataUrl),
        primaryColor: clampRequiredStr(settings.primaryColor, 20, '#0F2942'),
        accentColor: clampRequiredStr(settings.accentColor, 20, '#1D4ED8'),
        loginBgColor: clampRequiredStr(settings.loginBgColor, 40, '#f8fafc'),
        loginBgDataUrl: clampLoginBg(settings.loginBgDataUrl),
        ringkasanSubjudul: clampStr(
          settings.ringkasanSubjudul,
          160,
          STATIC_FALLBACK_SETTINGS.ringkasanSubjudul || ''
        ),
        ringkasanJudul: clampStr(
          settings.ringkasanJudul,
          200,
          STATIC_FALLBACK_SETTINGS.ringkasanJudul || ''
        ),
        ringkasanDeskripsi: clampStr(
          settings.ringkasanDeskripsi,
          1000,
          STATIC_FALLBACK_SETTINGS.ringkasanDeskripsi || ''
        ),
        updatedBy: clampStr(updatedBy, 120),
        updatedAtLabel: nowLabel,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      const existing = snap.data() as Record<string, unknown>;
      await updateDoc(ref, {
        companyName: clampRequiredStr(
          settings.companyName ?? existing.companyName,
          200,
          STATIC_FALLBACK_SETTINGS.companyName
        ),
        ownerName: clampRequiredStr(
          settings.ownerName ?? existing.ownerName,
          200,
          STATIC_FALLBACK_SETTINGS.ownerName
        ),
        logoDataUrl:
          settings.logoDataUrl !== undefined
            ? clampImage(settings.logoDataUrl)
            : clampImage(existing.logoDataUrl),
        primaryColor: clampRequiredStr(
          settings.primaryColor ?? existing.primaryColor,
          20,
          '#0F2942'
        ),
        accentColor: clampRequiredStr(
          settings.accentColor ?? existing.accentColor,
          20,
          '#1D4ED8'
        ),
        loginBgColor: clampRequiredStr(
          settings.loginBgColor ?? existing.loginBgColor,
          40,
          '#f8fafc'
        ),
        loginBgDataUrl:
          settings.loginBgDataUrl !== undefined
            ? clampLoginBg(settings.loginBgDataUrl)
            : clampLoginBg(existing.loginBgDataUrl),
        ringkasanSubjudul: clampStr(
          settings.ringkasanSubjudul ?? existing.ringkasanSubjudul,
          160,
          STATIC_FALLBACK_SETTINGS.ringkasanSubjudul || ''
        ),
        ringkasanJudul: clampStr(
          settings.ringkasanJudul ?? existing.ringkasanJudul,
          200,
          STATIC_FALLBACK_SETTINGS.ringkasanJudul || ''
        ),
        ringkasanDeskripsi: clampStr(
          settings.ringkasanDeskripsi ?? existing.ringkasanDeskripsi,
          1000,
          STATIC_FALLBACK_SETTINGS.ringkasanDeskripsi || ''
        ),
        updatedBy: clampStr(updatedBy, 120),
        updatedAtLabel: nowLabel,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, wsPath);
  }
}

export async function fsSaveRoleSignature(
  workspaceId: string,
  uid: string,
  profile: RoleSignatureProfile
): Promise<void> {
  const roleId = sanitizeId(profile.role, 'operator');
  const p = `workspaces/${workspaceId}/roleSignatures/${roleId}`;
  const ref = doc(db, p);
  const nowLabel = profile.updatedAt || new Date().toLocaleString('id-ID');
  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      await setDoc(ref, {
        role: profile.role,
        nama: clampStr(profile.nama, 160),
        jabatan: clampStr(profile.jabatan, 120),
        ttdDataUrl: clampImage(profile.ttdDataUrl),
        updatedAtLabel: clampStr(nowLabel, 64),
        ownerUid: uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, {
        nama: clampStr(profile.nama, 160),
        jabatan: clampStr(profile.jabatan, 120),
        ttdDataUrl: clampImage(profile.ttdDataUrl),
        updatedAtLabel: clampStr(nowLabel, 64),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, p);
  }
}

export async function fsUpsertOperational(
  workspaceId: string,
  uid: string,
  item: OperationalActivity,
  forceCreate = false
): Promise<void> {
  const docId = sanitizeId(item.id, `OPS-${Date.now()}`);
  const p = `workspaces/${workspaceId}/operationalActivities/${docId}`;
  const ref = doc(db, p);
  try {
    const snap = forceCreate ? null : await getDoc(ref);
    if (!snap || !snap.exists()) {
      await setDoc(ref, {
        id: docId,
        tanggal: clampStr(item.tanggal, 32),
        judul: clampRequiredStr(item.judul, 240, 'Kegiatan'),
        divisi: clampRequiredStr(item.divisi, 120, 'Operasional'),
        pic: clampRequiredStr(item.pic, 120, 'Admin'),
        status: item.status || 'Terjadwal',
        estimasiBiaya: clampNum(item.estimasiBiaya),
        realisasiBiaya: clampNum(item.realisasiBiaya),
        statusKeuangan: item.statusKeuangan || 'Belum Diajukan',
        catatan: clampStr(item.catatan, 2000),
        updatedBy: clampStr(item.updatedBy, 120),
        updatedAtLabel: clampStr(item.updatedAt, 64),
        ownerUid: uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, {
        tanggal: clampStr(item.tanggal, 32),
        judul: clampRequiredStr(item.judul, 240, 'Kegiatan'),
        divisi: clampRequiredStr(item.divisi, 120, 'Operasional'),
        pic: clampRequiredStr(item.pic, 120, 'Admin'),
        status: item.status || 'Terjadwal',
        estimasiBiaya: clampNum(item.estimasiBiaya),
        realisasiBiaya: clampNum(item.realisasiBiaya),
        catatan: clampStr(item.catatan, 2000),
        updatedBy: clampStr(item.updatedBy, 120),
        updatedAtLabel: clampStr(item.updatedAt, 64),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, p);
  }
}

export async function fsUpdateOperationalFinanceStatus(
  workspaceId: string,
  id: string,
  statusKeuangan: OperationalActivity['statusKeuangan'],
  updatedBy: string
): Promise<void> {
  const docId = sanitizeId(id);
  const p = `workspaces/${workspaceId}/operationalActivities/${docId}`;
  try {
    await updateDoc(doc(db, p), {
      statusKeuangan,
      updatedBy: clampStr(updatedBy, 120),
      updatedAtLabel: new Date().toLocaleString('id-ID'),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, p);
  }
}

export async function fsDeleteOperational(
  workspaceId: string,
  id: string
): Promise<void> {
  const docId = sanitizeId(id);
  const p = `workspaces/${workspaceId}/operationalActivities/${docId}`;
  try {
    await deleteDoc(doc(db, p));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, p);
  }
}

export async function fsUpsertWeighbridge(
  workspaceId: string,
  uid: string,
  item: WeighbridgeRecord,
  forceCreate = false
): Promise<void> {
  const docId = sanitizeId(item.id, `TMB-${Date.now()}`);
  const p = `workspaces/${workspaceId}/weighbridgeRecords/${docId}`;
  const ref = doc(db, p);
  try {
    const snap = forceCreate ? null : await getDoc(ref);
    if (!snap || !snap.exists()) {
      await setDoc(ref, {
        id: docId,
        nomorAntrian: clampStr(item.nomorAntrian, 40),
        nomorSpb: clampRequiredStr(item.nomorSpb, 80, docId),
        noPembayaran: clampStr(item.noPembayaran, 80),
        tanggalPembayaran: clampStr(item.tanggalPembayaran || item.tanggal, 32),
        tanggal: clampStr(item.tanggal, 32),
        jamMasuk: clampStr(item.jamMasuk || item.jam, 20),
        jamKeluar: clampStr(item.jamKeluar, 20),
        platMobil: clampRequiredStr(item.platMobil, 40, '-'),
        namaSupir: clampRequiredStr(item.namaSupir, 120, '-'),
        komoditas: clampStr(item.komoditas, 120),
        beratBruto: clampNum(item.beratBruto),
        beratTarra: clampNum(item.beratTarra),
        beratNetto: clampNum(item.beratNetto),
        fotoMasuk: clampWeighPhoto(item.fotoMasuk),
        keteranganFotoMasuk: clampStr(item.keteranganFotoMasuk, 300),
        fotoKeluar: clampWeighPhoto(item.fotoKeluar),
        keteranganFotoKeluar: clampStr(item.keteranganFotoKeluar, 300),
        ttdSupir: clampImage(item.ttdSupir),
        ttdAdmin: clampImage(item.ttdAdmin),
        namaAdmin: clampStr(item.namaAdmin, 120),
        catatan: clampStr(item.catatan, 2000),
        updatedBy: clampStr(item.updatedBy, 120),
        updatedAtLabel: clampStr(item.updatedAt, 64),
        ownerUid: uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, {
        nomorAntrian: clampStr(item.nomorAntrian, 40),
        nomorSpb: clampRequiredStr(item.nomorSpb, 80, docId),
        noPembayaran: clampStr(item.noPembayaran, 80),
        tanggalPembayaran: clampStr(item.tanggalPembayaran || item.tanggal, 32),
        tanggal: clampStr(item.tanggal, 32),
        jamMasuk: clampStr(item.jamMasuk || item.jam, 20),
        jamKeluar: clampStr(item.jamKeluar, 20),
        platMobil: clampRequiredStr(item.platMobil, 40, '-'),
        namaSupir: clampRequiredStr(item.namaSupir, 120, '-'),
        komoditas: clampStr(item.komoditas, 120),
        beratBruto: clampNum(item.beratBruto),
        beratTarra: clampNum(item.beratTarra),
        beratNetto: clampNum(item.beratNetto),
        fotoMasuk: clampWeighPhoto(item.fotoMasuk),
        keteranganFotoMasuk: clampStr(item.keteranganFotoMasuk, 300),
        fotoKeluar: clampWeighPhoto(item.fotoKeluar),
        keteranganFotoKeluar: clampStr(item.keteranganFotoKeluar, 300),
        ttdSupir: clampImage(item.ttdSupir),
        ttdAdmin: clampImage(item.ttdAdmin),
        namaAdmin: clampStr(item.namaAdmin, 120),
        catatan: clampStr(item.catatan, 2000),
        updatedBy: clampStr(item.updatedBy, 120),
        updatedAtLabel: clampStr(item.updatedAt, 64),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, p);
  }
}

export async function fsDeleteWeighbridge(
  workspaceId: string,
  id: string
): Promise<void> {
  const docId = sanitizeId(id);
  const p = `workspaces/${workspaceId}/weighbridgeRecords/${docId}`;
  try {
    await deleteDoc(doc(db, p));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, p);
  }
}

export async function fsUpsertFinancialRecord(
  workspaceId: string,
  uid: string,
  item: FinancialRecord,
  forceCreate = false
): Promise<void> {
  const docId = sanitizeId(item.id, `FIN-${Date.now()}`);
  const p = `workspaces/${workspaceId}/financialRecords/${docId}`;
  const ref = doc(db, p);
  try {
    const snap = forceCreate ? null : await getDoc(ref);
    if (!snap || !snap.exists()) {
      await setDoc(ref, {
        id: docId,
        tanggal: clampStr(item.tanggal, 32),
        jenis: item.jenis || 'Pemasukan',
        kategori: clampRequiredStr(item.kategori, 120, 'Umum'),
        deskripsi: clampRequiredStr(item.deskripsi, 500, '-'),
        nominal: clampNum(item.nominal),
        referensiOpsId: clampStr(item.referensiOpsId, 128),
        statusVerifikasi: item.statusVerifikasi || 'Terverifikasi',
        createdBy: clampStr(item.createdBy, 120),
        updatedAtLabel: clampStr(item.updatedAt, 64),
        ownerUid: uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, {
        tanggal: clampStr(item.tanggal, 32),
        jenis: item.jenis || 'Pemasukan',
        kategori: clampRequiredStr(item.kategori, 120, 'Umum'),
        deskripsi: clampRequiredStr(item.deskripsi, 500, '-'),
        nominal: clampNum(item.nominal),
        referensiOpsId: clampStr(item.referensiOpsId, 128),
        statusVerifikasi: item.statusVerifikasi || 'Terverifikasi',
        updatedAtLabel: clampStr(item.updatedAt, 64),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, p);
  }
}

export async function fsDeleteFinancialRecord(
  workspaceId: string,
  id: string
): Promise<void> {
  const docId = sanitizeId(id);
  const p = `workspaces/${workspaceId}/financialRecords/${docId}`;
  try {
    await deleteDoc(doc(db, p));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, p);
  }
}

export async function fsUpsertJournalEntry(
  workspaceId: string,
  uid: string,
  item: ManualJournalEntry,
  forceCreate = false
): Promise<void> {
  const docId = sanitizeId(item.id, `JRN-${Date.now()}`);
  const p = `workspaces/${workspaceId}/journalEntries/${docId}`;
  const ref = doc(db, p);
  try {
    const snap = forceCreate ? null : await getDoc(ref);
    if (!snap || !snap.exists()) {
      await setDoc(ref, {
        id: docId,
        tanggal: clampStr(item.tanggal, 32),
        nomorBukti: clampRequiredStr(item.nomorBukti, 80, docId),
        akunDebitKode: clampRequiredStr(item.akunDebitKode, 32, '1101'),
        akunDebitNama: clampRequiredStr(item.akunDebitNama, 120, 'Kas'),
        akunKreditKode: clampRequiredStr(item.akunKreditKode, 32, '4101'),
        akunKreditNama: clampRequiredStr(item.akunKreditNama, 120, 'Pendapatan'),
        keterangan: clampStr(item.keterangan, 500),
        nominal: clampNum(item.nominal),
        createdBy: clampStr(item.createdBy, 120),
        updatedAtLabel: clampStr(item.updatedAt, 64),
        ownerUid: uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, {
        tanggal: clampStr(item.tanggal, 32),
        nomorBukti: clampRequiredStr(item.nomorBukti, 80, docId),
        akunDebitKode: clampRequiredStr(item.akunDebitKode, 32, '1101'),
        akunDebitNama: clampRequiredStr(item.akunDebitNama, 120, 'Kas'),
        akunKreditKode: clampRequiredStr(item.akunKreditKode, 32, '4101'),
        akunKreditNama: clampRequiredStr(item.akunKreditNama, 120, 'Pendapatan'),
        keterangan: clampStr(item.keterangan, 500),
        nominal: clampNum(item.nominal),
        updatedAtLabel: clampStr(item.updatedAt, 64),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, p);
  }
}

export async function fsDeleteJournalEntry(
  workspaceId: string,
  id: string
): Promise<void> {
  const docId = sanitizeId(id);
  const p = `workspaces/${workspaceId}/journalEntries/${docId}`;
  try {
    await deleteDoc(doc(db, p));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, p);
  }
}

export async function fsCreatePettyCash(
  workspaceId: string,
  uid: string,
  item: PettyCashRequest
): Promise<void> {
  const docId = sanitizeId(item.id, `PC-${Date.now()}`);
  const p = `workspaces/${workspaceId}/pettyCashRequests/${docId}`;
  try {
    await setDoc(doc(db, p), {
      id: docId,
      tanggal: clampStr(item.tanggal, 32),
      judul: clampRequiredStr(item.judul, 200, 'Pengajuan Petty Cash'),
      divisi: clampRequiredStr(item.divisi, 120, 'Operasional'),
      pemohon: clampRequiredStr(item.pemohon, 120, 'Admin'),
      nominal: clampNum(item.nominal),
      rincianKebutuhan: clampStr(item.rincianKebutuhan, 2000),
      buktiFoto: clampImage(item.buktiFoto),
      status: 'Diajukan ke Finance',
      catatanFinance: clampStr(item.catatanFinance, 1000),
      catatanOwner: clampStr(item.catatanOwner, 1000),
      createdBy: clampStr(item.createdBy, 120),
      updatedAtLabel: clampStr(item.updatedAt, 64),
      verifiedByFinanceAt: clampStr(item.verifiedByFinanceAt, 64),
      decidedByOwnerAt: clampStr(item.decidedByOwnerAt, 64),
      ownerUid: uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, p);
  }
}

export async function fsResubmitPettyCash(
  workspaceId: string,
  id: string,
  patch: {
    judul?: string;
    divisi?: string;
    nominal?: number;
    rincianKebutuhan?: string;
    buktiFoto?: string;
  },
  current: PettyCashRequest
): Promise<void> {
  const docId = sanitizeId(id);
  const p = `workspaces/${workspaceId}/pettyCashRequests/${docId}`;
  try {
    await updateDoc(doc(db, p), {
      judul: clampRequiredStr(patch.judul ?? current.judul, 200, 'Pengajuan'),
      divisi: clampRequiredStr(
        patch.divisi ?? current.divisi,
        120,
        'Operasional'
      ),
      nominal: clampNum(patch.nominal ?? current.nominal),
      rincianKebutuhan: clampStr(
        patch.rincianKebutuhan ?? current.rincianKebutuhan,
        2000
      ),
      buktiFoto: clampImage(patch.buktiFoto ?? current.buktiFoto),
      status: 'Diajukan ke Finance',
      updatedAtLabel: new Date().toLocaleString('id-ID'),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, p);
  }
}

export async function fsFinanceReviewPettyCash(
  workspaceId: string,
  id: string,
  action: 'revisi' | 'ajukan_owner',
  catatanFinance: string
): Promise<void> {
  const docId = sanitizeId(id);
  const p = `workspaces/${workspaceId}/pettyCashRequests/${docId}`;
  const nowLabel = new Date().toLocaleString('id-ID');
  try {
    await updateDoc(doc(db, p), {
      status:
        action === 'revisi'
          ? 'Perlu Revisi Bukti'
          : 'Menunggu Persetujuan Owner',
      catatanFinance: clampStr(catatanFinance, 1000),
      verifiedByFinanceAt: nowLabel,
      updatedAtLabel: nowLabel,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, p);
  }
}

export async function fsOwnerDecisionPettyCash(
  workspaceId: string,
  id: string,
  decision: 'tutup' | 'tolak',
  catatanOwner: string
): Promise<void> {
  const docId = sanitizeId(id);
  const p = `workspaces/${workspaceId}/pettyCashRequests/${docId}`;
  const nowLabel = new Date().toLocaleString('id-ID');
  try {
    await updateDoc(doc(db, p), {
      status: decision === 'tutup' ? 'Ditutup / Disetujui' : 'Ditolak',
      catatanOwner: clampStr(catatanOwner, 1000),
      decidedByOwnerAt: nowLabel,
      updatedAtLabel: nowLabel,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, p);
  }
}

export async function fsRevertPettyCash(
  workspaceId: string,
  id: string,
  targetStatus: 'Menunggu Persetujuan Owner' | 'Diajukan ke Finance',
  catatan: string,
  current: PettyCashRequest
): Promise<void> {
  const docId = sanitizeId(id);
  const p = `workspaces/${workspaceId}/pettyCashRequests/${docId}`;
  const nowLabel = new Date().toLocaleString('id-ID');
  const isTerminal =
    current.status === 'Ditutup / Disetujui' || current.status === 'Ditolak';
  const noteText = catatan.trim();

  const payload: Record<string, unknown> = {
    status: targetStatus,
    updatedAtLabel: nowLabel,
    updatedAt: serverTimestamp(),
  };

  if (isTerminal) {
    payload.decidedByOwnerAt = '';
    payload.catatanOwner = noteText
      ? clampStr(`[Dikembalikan] ${noteText}`, 1000)
      : '';
    if (targetStatus === 'Diajukan ke Finance') {
      payload.verifiedByFinanceAt = '';
      if (noteText) {
        payload.catatanFinance = clampStr(
          `[Dikembalikan] ${noteText}`,
          1000
        );
      }
    }
  } else {
    payload.verifiedByFinanceAt = '';
    payload.catatanFinance = noteText
      ? clampStr(`[Dikembalikan] ${noteText}`, 1000)
      : clampStr(current.catatanFinance, 1000);
  }

  try {
    await updateDoc(doc(db, p), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, p);
  }
}

export async function fsUpsertEmployee(
  workspaceId: string,
  uid: string,
  emp: Employee,
  forceCreate = false
): Promise<void> {
  const empId = sanitizeId(emp.id, `EMP-${Date.now()}`);
  const dirPath = `workspaces/${workspaceId}/employees/${empId}`;
  const piiPath = `${dirPath}/private/pii`;
  const dirRef = doc(db, dirPath);
  const piiRef = doc(db, piiPath);

  try {
    const dirSnap = forceCreate ? null : await getDoc(dirRef);
    if (!dirSnap || !dirSnap.exists()) {
      await setDoc(dirRef, {
        id: empId,
        nik: clampRequiredStr(emp.nik, 64, empId),
        nama: clampRequiredStr(emp.nama, 160, 'Karyawan'),
        jabatan: clampRequiredStr(emp.jabatan, 120, 'Staf'),
        divisi: clampRequiredStr(emp.divisi, 120, 'Operasional'),
        statusKerja: emp.statusKerja || 'Tetap',
        pasFoto: clampImage(emp.pasFoto),
        ownerUid: uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(dirRef, {
        nik: clampRequiredStr(emp.nik, 64, empId),
        nama: clampRequiredStr(emp.nama, 160, 'Karyawan'),
        jabatan: clampRequiredStr(emp.jabatan, 120, 'Staf'),
        divisi: clampRequiredStr(emp.divisi, 120, 'Operasional'),
        statusKerja: emp.statusKerja || 'Tetap',
        pasFoto: clampImage(emp.pasFoto),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, dirPath);
  }

  try {
    const piiSnap = forceCreate ? null : await getDoc(piiRef);
    if (!piiSnap || !piiSnap.exists()) {
      await setDoc(piiRef, {
        email: clampStr(emp.email, 200),
        noHp: clampStr(emp.noHp, 40),
        gajiPokok: clampNum(emp.gajiPokok),
        bpjsKesehatanTerdaftar: Boolean(emp.bpjsKesehatan?.terdaftar),
        bpjsKesehatanNoKartu: clampStr(emp.bpjsKesehatan?.noKartu, 64),
        bpjsKesehatanFaskes: clampStr(emp.bpjsKesehatan?.faskes, 160),
        bpjsKesehatanKelas: emp.bpjsKesehatan?.kelas || '-',
        bpjsKesehatanTanggalDaftar: clampStr(
          emp.bpjsKesehatan?.tanggalDaftar,
          32
        ),
        bpjsKetenagakerjaanTerdaftar: Boolean(
          emp.bpjsKetenagakerjaan?.terdaftar
        ),
        bpjsKetenagakerjaanNoKpj: clampStr(emp.bpjsKetenagakerjaan?.noKpj, 64),
        bpjsKetenagakerjaanProgram: clampStr(
          emp.bpjsKetenagakerjaan?.program,
          160
        ),
        bpjsKetenagakerjaanTanggalDaftar: clampStr(
          emp.bpjsKetenagakerjaan?.tanggalDaftar,
          32
        ),
        ownerUid: uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(piiRef, {
        email: clampStr(emp.email, 200),
        noHp: clampStr(emp.noHp, 40),
        gajiPokok: clampNum(emp.gajiPokok),
        bpjsKesehatanTerdaftar: Boolean(emp.bpjsKesehatan?.terdaftar),
        bpjsKesehatanNoKartu: clampStr(emp.bpjsKesehatan?.noKartu, 64),
        bpjsKesehatanFaskes: clampStr(emp.bpjsKesehatan?.faskes, 160),
        bpjsKesehatanKelas: emp.bpjsKesehatan?.kelas || '-',
        bpjsKesehatanTanggalDaftar: clampStr(
          emp.bpjsKesehatan?.tanggalDaftar,
          32
        ),
        bpjsKetenagakerjaanTerdaftar: Boolean(
          emp.bpjsKetenagakerjaan?.terdaftar
        ),
        bpjsKetenagakerjaanNoKpj: clampStr(emp.bpjsKetenagakerjaan?.noKpj, 64),
        bpjsKetenagakerjaanProgram: clampStr(
          emp.bpjsKetenagakerjaan?.program,
          160
        ),
        bpjsKetenagakerjaanTanggalDaftar: clampStr(
          emp.bpjsKetenagakerjaan?.tanggalDaftar,
          32
        ),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, piiPath);
  }
}

export async function fsAddAttendance(
  workspaceId: string,
  uid: string,
  rec: AttendanceRecord
): Promise<void> {
  const docId = sanitizeId(rec.id, `ABS-${Date.now()}`);
  const p = `workspaces/${workspaceId}/attendanceRecords/${docId}`;
  try {
    await setDoc(doc(db, p), {
      id: docId,
      tanggal: clampStr(rec.tanggal, 32),
      employeeId: sanitizeId(rec.employeeId, 'EXT'),
      namaKaryawan: clampRequiredStr(rec.namaKaryawan, 160, 'Karyawan'),
      divisi: clampRequiredStr(rec.divisi, 120, 'Operasional'),
      status: rec.status || 'Hadir',
      jamMasuk: clampStr(rec.jamMasuk, 20),
      keterangan: clampStr(rec.keterangan, 500),
      ownerUid: uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, p);
  }
}

export async function fsDeleteAttendance(
  workspaceId: string,
  id: string
): Promise<void> {
  const docId = sanitizeId(id);
  const p = `workspaces/${workspaceId}/attendanceRecords/${docId}`;
  try {
    await deleteDoc(doc(db, p));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, p);
  }
}

export async function fsCreateLeaveOnly(
  workspaceId: string,
  uid: string,
  leave: LeaveRequest
): Promise<void> {
  const leaveId = sanitizeId(leave.id, `CUTI-${Date.now()}`);
  const leavePath = `workspaces/${workspaceId}/leaveRequests/${leaveId}`;
  const piiPath = `${leavePath}/private/contact`;
  try {
    await setDoc(doc(db, leavePath), {
      id: leaveId,
      employeeId: sanitizeId(leave.employeeId, 'EXT'),
      namaKaryawan: clampRequiredStr(leave.namaKaryawan, 160, 'Karyawan'),
      divisi: clampRequiredStr(leave.divisi, 120, 'Operasional'),
      jenisCuti: leave.jenisCuti || 'Cuti Tahunan',
      tanggalMulai: clampStr(leave.tanggalMulai, 32),
      tanggalSelesai: clampStr(leave.tanggalSelesai, 32),
      jumlahHari: clampNum(leave.jumlahHari, 1),
      alasan: clampStr(leave.alasan, 1000),
      status: leave.status || 'Menunggu',
      createdAtLabel: clampStr(
        leave.createdAt || new Date().toLocaleString('id-ID'),
        64
      ),
      submittedBy: clampStr(leave.submittedBy, 120),
      emailNotificationStatus:
        leave.emailNotificationStatus || 'Menunggu Pengiriman Gmail',
      ownerUid: uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    await setDoc(doc(db, piiPath), {
      emailKaryawan: clampStr(leave.emailKaryawan, 200),
      emailRecipient: clampStr(
        leave.emailRecipient,
        200,
        BOOTSTRAPPED_ADMIN_EMAIL
      ),
      ownerUid: uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, leavePath);
  }
}

export async function fsWriteEmailLog(
  workspaceId: string,
  uid: string,
  log: EmailNotificationLog
): Promise<void> {
  const logId = sanitizeId(log.id, `MAIL-${Date.now()}`);
  const p = `workspaces/${workspaceId}/emailLogs/${logId}`;
  const ref = doc(db, p);
  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      await setDoc(ref, {
        id: logId,
        leaveRequestId: sanitizeId(log.leaveRequestId, 'CUTI-0'),
        recipient: clampStr(log.recipient, 200),
        subject: clampStr(log.subject, 300),
        sentAt: clampStr(log.sentAt, 64),
        channel: log.channel || 'Antrean Sistem',
        status: log.status || 'Menunggu',
        ownerUid: uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, {
        recipient: clampStr(log.recipient, 200),
        sentAt: clampStr(log.sentAt, 64),
        channel: log.channel || 'Gmail API',
        status: log.status || 'Terkirim',
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, p);
  }
}

export async function fsUpdateLeaveStatus(
  workspaceId: string,
  id: string,
  status: 'Menunggu' | 'Disetujui' | 'Ditolak'
): Promise<void> {
  const leaveId = sanitizeId(id);
  const p = `workspaces/${workspaceId}/leaveRequests/${leaveId}`;
  try {
    await updateDoc(doc(db, p), {
      status,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, p);
  }
}

export async function fsMarkLeaveEmailSent(
  workspaceId: string,
  uid: string,
  leaveId: string,
  emailLog: EmailNotificationLog
): Promise<void> {
  const cleanLeaveId = sanitizeId(leaveId);
  const leavePath = `workspaces/${workspaceId}/leaveRequests/${cleanLeaveId}`;
  try {
    const batch = writeBatch(db);
    batch.update(doc(db, leavePath), {
      emailNotificationStatus: 'Terkirim',
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, leavePath);
  }
  await fsWriteEmailLog(workspaceId, uid, emailLog);
}

export async function fsSaveSheetsConfig(
  workspaceId: string,
  uid: string,
  config: SheetsSyncConfig,
  forceCreate = false
): Promise<void> {
  const p = `workspaces/${workspaceId}/sheetsConfig/default`;
  const ref = doc(db, p);
  try {
    const snap = forceCreate ? null : await getDoc(ref);
    if (!snap || !snap.exists()) {
      await setDoc(ref, {
        spreadsheetId: clampStr(config.spreadsheetId, 256),
        spreadsheetUrl: clampStr(config.spreadsheetUrl, 512),
        driveFolderId: clampStr(config.driveFolderId, 256),
        driveFolderUrl: clampStr(config.driveFolderUrl, 512),
        lastSyncedAt: clampStr(config.lastSyncedAt, 64),
        lastDriveBackupAt: clampStr(config.lastDriveBackupAt, 64),
        lastDriveFileUrl: clampStr(config.lastDriveFileUrl, 512),
        hrdNotificationEmail: clampStr(
          config.hrdNotificationEmail,
          200,
          BOOTSTRAPPED_ADMIN_EMAIL
        ),
        lastSyncedBy: clampStr(config.lastSyncedBy, 120),
        ownerUid: uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, {
        spreadsheetId: clampStr(config.spreadsheetId, 256),
        spreadsheetUrl: clampStr(config.spreadsheetUrl, 512),
        driveFolderId: clampStr(config.driveFolderId, 256),
        driveFolderUrl: clampStr(config.driveFolderUrl, 512),
        lastSyncedAt: clampStr(config.lastSyncedAt, 64),
        lastDriveBackupAt: clampStr(config.lastDriveBackupAt, 64),
        lastDriveFileUrl: clampStr(config.lastDriveFileUrl, 512),
        hrdNotificationEmail: clampStr(
          config.hrdNotificationEmail,
          200,
          BOOTSTRAPPED_ADMIN_EMAIL
        ),
        lastSyncedBy: clampStr(config.lastSyncedBy, 120),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, p);
  }
}

export async function fsResetWorkspaceToFresh(
  user: User,
  workspaceId = DEFAULT_WORKSPACE_ID
): Promise<void> {
  const wsPath = `workspaces/${workspaceId}`;
  const isAdminEmail = isBootstrappedAdminUser(user);

  const deleteCollectionDocs = async (subPath: string) => {
    const fullPath = `${wsPath}/${subPath}`;
    const colRef = collection(db, fullPath);
    const q = isAdminEmail
      ? colRef
      : query(colRef, where('ownerUid', '==', user.uid));
    let snap;
    try {
      snap = await getDocs(q);
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, fullPath);
    }
    for (const docSnap of snap.docs) {
      if (subPath === 'employees' || subPath === 'leaveRequests') {
        const privPath = `${fullPath}/${docSnap.id}/private`;
        const privRef = collection(db, privPath);
        const privQ = isAdminEmail
          ? privRef
          : query(privRef, where('ownerUid', '==', user.uid));
        try {
          const privSnap = await getDocs(privQ);
          for (const pDoc of privSnap.docs) {
            await deleteDoc(doc(db, `${privPath}/${pDoc.id}`));
          }
        } catch (error) {
          handleFirestoreError(error, OperationType.DELETE, privPath);
        }
      }
      const docPath = `${fullPath}/${docSnap.id}`;
      try {
        await deleteDoc(doc(db, docPath));
      } catch (error) {
        handleFirestoreError(error, OperationType.DELETE, docPath);
      }
    }
  };

  const collectionsToClear = [
    'operationalActivities',
    'weighbridgeRecords',
    'financialRecords',
    'journalEntries',
    'pettyCashRequests',
    'employees',
    'attendanceRecords',
    'leaveRequests',
    'emailLogs',
  ];

  for (const col of collectionsToClear) {
    await deleteCollectionDocs(col);
  }

  await fsSaveCompanySettings(
    workspaceId,
    user.uid,
    STATIC_FALLBACK_SETTINGS,
    'Sistem'
  );

  const defaultSigs = buildRoleSignaturesDefaults();
  defaultSigs[UserRole.OWNER] = {
    ...defaultSigs[UserRole.OWNER],
    nama: STATIC_FALLBACK_SETTINGS.ownerName,
  };
  for (const def of ROLE_DEFINITIONS) {
    await fsSaveRoleSignature(workspaceId, user.uid, defaultSigs[def.role]);
  }

  await fsSaveSheetsConfig(workspaceId, user.uid, STATIC_FALLBACK_SHEETS);
}
