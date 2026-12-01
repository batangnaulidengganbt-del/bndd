export enum UserRole {
  OPERATOR = 'operator',
  ADMIN_OPERASIONAL = 'admin_ops',
  FINANCE = 'finance',
  OWNER = 'owner',
  SPV = 'spv',
  DIREKTUR_UTAMA = 'direktur_utama',
  HRD = 'hrd',
  ADMIN_TIMBANGAN = 'admin_timbangan',
}

export interface RoleDefinition {
  role: UserRole;
  username: string;
  label: string;
  shortDesc: string;
  isReadOnly: boolean;
}

export const ROLE_DEFINITIONS: RoleDefinition[] = [
  {
    role: UserRole.OPERATOR,
    username: 'operator',
    label: 'Operator',
    shortDesc: 'Akses penuh seluruh modul & pengaturan logo, warna, nama owner, TTD',
    isReadOnly: false,
  },
  {
    role: UserRole.ADMIN_OPERASIONAL,
    username: 'admin_ops',
    label: 'Admin Operasional',
    shortDesc: 'Kelola kegiatan operasional, laporan harian & pengajuan petty cash',
    isReadOnly: false,
  },
  {
    role: UserRole.ADMIN_TIMBANGAN,
    username: 'admin_timbangan',
    label: 'Admin Timbangan',
    shortDesc: 'Catat timbangan bruto, tarra, netto, SPB, plat mobil & TTD supir/admin',
    isReadOnly: false,
  },
  {
    role: UserRole.FINANCE,
    username: 'finance',
    label: 'Finance',
    shortDesc: 'Keuangan, jurnal, neraca saldo, laba rugi & verifikasi petty cash',
    isReadOnly: false,
  },
  {
    role: UserRole.OWNER,
    username: 'owner',
    label: 'Owner',
    shortDesc: 'Pantau seluruh perusahaan & putuskan pengajuan petty cash (tutup/tolak)',
    isReadOnly: true,
  },
  {
    role: UserRole.SPV,
    username: 'spv',
    label: 'SPV',
    shortDesc: 'Pantau kegiatan, timbangan & laporan operasional (hanya lihat)',
    isReadOnly: true,
  },
  {
    role: UserRole.DIREKTUR_UTAMA,
    username: 'direktur',
    label: 'Direktur Utama',
    shortDesc: 'Pantau seluruh aktivitas perusahaan (hanya lihat)',
    isReadOnly: true,
  },
  {
    role: UserRole.HRD,
    username: 'hrd',
    label: 'HRD',
    shortDesc: 'Absensi, pencarian & pas foto karyawan, BPJS & cuti',
    isReadOnly: false,
  },
];

export interface AuthUser {
  username: string;
  role: UserRole;
  displayName: string;
  isReadOnly: boolean;
}

export interface RoleSignatureProfile {
  role: UserRole;
  nama: string;
  jabatan: string;
  ttdDataUrl: string;
  updatedAt: string;
}

export interface CompanySettings {
  companyName: string;
  ownerName: string;
  logoDataUrl: string;
  primaryColor: string;
  accentColor: string;
  loginBgColor?: string;
  loginBgDataUrl?: string;
  ringkasanSubjudul?: string;
  ringkasanJudul?: string;
  ringkasanDeskripsi?: string;
  updatedAt: string;
  updatedBy: string;
}

export interface OperationalActivity {
  id: string;
  tanggal: string;
  judul: string;
  divisi: string;
  pic: string;
  status: 'Terjadwal' | 'Berjalan' | 'Selesai' | 'Tertunda';
  estimasiBiaya: number;
  realisasiBiaya: number;
  statusKeuangan: 'Belum Diajukan' | 'Menunggu Verifikasi' | 'Disetujui Finance';
  catatan: string;
  updatedBy: string;
  updatedAt: string;
}

export interface WeighbridgeRecord {
  id: string;
  nomorAntrian: string;
  nomorSpb: string;
  noPembayaran?: string;
  tanggalPembayaran?: string;
  tanggal: string;
  jamMasuk: string;
  jamKeluar: string;
  jam?: string;
  platMobil: string;
  namaSupir: string;
  komoditas: string;
  beratBruto: number;
  beratTarra: number;
  beratNetto: number;
  fotoMasuk: string;
  keteranganFotoMasuk: string;
  fotoKeluar: string;
  keteranganFotoKeluar: string;
  ttdSupir: string;
  ttdAdmin: string;
  namaAdmin: string;
  catatan: string;
  updatedBy: string;
  updatedAt: string;
}

export interface FinancialRecord {
  id: string;
  tanggal: string;
  jenis: 'Pemasukan' | 'Pengeluaran';
  kategori: string;
  deskripsi: string;
  nominal: number;
  referensiOpsId?: string;
  statusVerifikasi: 'Terverifikasi' | 'Menunggu Verifikasi';
  createdBy: string;
  updatedAt: string;
}

export interface ManualJournalEntry {
  id: string;
  tanggal: string;
  nomorBukti: string;
  akunDebitKode: string;
  akunDebitNama: string;
  akunKreditKode: string;
  akunKreditNama: string;
  keterangan: string;
  nominal: number;
  createdBy: string;
  updatedAt: string;
}

export type PettyCashStatus =
  | 'Diajukan ke Finance'
  | 'Perlu Revisi Bukti'
  | 'Menunggu Persetujuan Owner'
  | 'Ditutup / Disetujui'
  | 'Ditolak';

export interface PettyCashRequest {
  id: string;
  tanggal: string;
  judul: string;
  divisi: string;
  pemohon: string;
  nominal: number;
  rincianKebutuhan: string;
  buktiFoto: string;
  status: PettyCashStatus;
  catatanFinance: string;
  catatanOwner: string;
  createdBy: string;
  updatedAt: string;
  verifiedByFinanceAt: string;
  decidedByOwnerAt: string;
}

export interface Employee {
  id: string;
  nik: string;
  nama: string;
  jabatan: string;
  divisi: string;
  email: string;
  noHp: string;
  statusKerja: 'Tetap' | 'Kontrak' | 'Probation';
  gajiPokok: number;
  pasFoto?: string;
  bpjsKesehatan: {
    terdaftar: boolean;
    noKartu: string;
    faskes: string;
    kelas: 'Kelas 1' | 'Kelas 2' | 'Kelas 3' | '-';
    tanggalDaftar: string;
  };
  bpjsKetenagakerjaan: {
    terdaftar: boolean;
    noKpj: string;
    program: string;
    tanggalDaftar: string;
  };
}

export interface AttendanceRecord {
  id: string;
  tanggal: string;
  employeeId: string;
  namaKaryawan: string;
  divisi: string;
  status: 'Hadir' | 'Izin' | 'Sakit' | 'Cuti' | 'Alpa';
  jamMasuk: string;
  keterangan: string;
}

export interface LeaveRequest {
  id: string;
  employeeId: string;
  namaKaryawan: string;
  divisi: string;
  emailKaryawan: string;
  jenisCuti: 'Cuti Tahunan' | 'Izin Khusus' | 'Cuti Sakit' | 'Cuti Melahirkan';
  tanggalMulai: string;
  tanggalSelesai: string;
  jumlahHari: number;
  alasan: string;
  status: 'Menunggu' | 'Disetujui' | 'Ditolak';
  createdAt: string;
  submittedBy: string;
  emailNotificationStatus: 'Terkirim' | 'Menunggu Pengiriman Gmail' | 'Gagal';
  emailRecipient: string;
}

export interface EmailNotificationLog {
  id: string;
  leaveRequestId: string;
  recipient: string;
  subject: string;
  sentAt: string;
  channel: 'Gmail API' | 'Apps Script Trigger' | 'Antrean Sistem';
  status: 'Terkirim' | 'Menunggu';
}

export interface SheetsSyncConfig {
  spreadsheetId: string;
  spreadsheetUrl: string;
  driveFolderId: string;
  driveFolderUrl: string;
  lastSyncedAt: string;
  lastDriveBackupAt: string;
  lastDriveFileUrl: string;
  hrdNotificationEmail: string;
  lastSyncedBy: string;
}

export interface DashboardPayload {
  user: AuthUser;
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
