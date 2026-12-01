import {
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithPopup,
  User,
} from 'firebase/auth';
import { auth } from './firebase';
import {
  AttendanceRecord,
  CompanySettings,
  Employee,
  FinancialRecord,
  LeaveRequest,
  ManualJournalEntry,
  OperationalActivity,
  PettyCashRequest,
  RoleSignatureProfile,
  ROLE_DEFINITIONS,
  UserRole,
  WeighbridgeRecord,
} from '../types';
import { getRecordDurationLabel } from './timbanganDuration';

export const WORKSPACE_SCOPES = [
  'https://www.googleapis.com/auth/spreadsheets',
  'https://www.googleapis.com/auth/gmail.send',
  'https://www.googleapis.com/auth/drive.file',
];

const workspaceProvider = new GoogleAuthProvider();
for (const scope of WORKSPACE_SCOPES) {
  workspaceProvider.addScope(scope);
}

const databaseProvider = new GoogleAuthProvider();

let isSigningIn = false;
let cachedAccessToken: string | null = null;

export const onFirebaseUserChanged = (
  callback: (user: User | null) => void
) => {
  return onAuthStateChanged(auth, callback);
};

export const firebaseDatabaseGoogleSignIn = async (): Promise<User> => {
  try {
    isSigningIn = true;
    const result = await signInWithPopup(auth, databaseProvider);
    const credential = GoogleAuthProvider.credentialFromResult(result);
    if (credential?.accessToken) {
      cachedAccessToken = credential.accessToken;
    }
    return result.user;
  } finally {
    isSigningIn = false;
  }
};

export const initWorkspaceAuth = (
  onAuthSuccess?: (user: User, token: string) => void,
  onAuthFailure?: () => void
) => {
  return onAuthStateChanged(auth, (user: User | null) => {
    if (user && cachedAccessToken) {
      onAuthSuccess?.(user, cachedAccessToken);
    } else if (!isSigningIn) {
      cachedAccessToken = null;
      onAuthFailure?.();
    }
  });
};

export const googleWorkspaceSignIn = async (): Promise<{
  user: User;
  accessToken: string;
} | null> => {
  try {
    isSigningIn = true;
    const result = await signInWithPopup(auth, workspaceProvider);
    const credential = GoogleAuthProvider.credentialFromResult(result);
    if (!credential?.accessToken) {
      throw new Error('Gagal mendapatkan token akses Google Workspace.');
    }
    cachedAccessToken = credential.accessToken;
    return { user: result.user, accessToken: cachedAccessToken };
  } finally {
    isSigningIn = false;
  }
};

export const getWorkspaceAccessToken = (): string | null => cachedAccessToken;

export const googleWorkspaceLogout = async (): Promise<void> => {
  await auth.signOut();
  cachedAccessToken = null;
};

export async function createCompanySpreadsheet(
  accessToken: string,
  title = 'SIM Operasional, Keuangan & HRD Perusahaan'
): Promise<{ spreadsheetId: string; spreadsheetUrl: string }> {
  const res = await fetch('https://sheets.googleapis.com/v4/spreadsheets', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      properties: { title, locale: 'id_ID' },
      sheets: [
        { properties: { title: 'Operasional' } },
        { properties: { title: 'Timbangan' } },
        { properties: { title: 'Keuangan' } },
        { properties: { title: 'Jurnal_Umum' } },
        { properties: { title: 'Petty_Cash' } },
        { properties: { title: 'Data_Karyawan' } },
        { properties: { title: 'Absensi_Izin' } },
        { properties: { title: 'Pengajuan_Cuti' } },
        { properties: { title: 'Tanda_Tangan_Pengguna' } },
        { properties: { title: 'Pengaturan_Perusahaan' } },
      ],
    }),
  });

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Gagal membuat Google Spreadsheet: ${errText}`);
  }

  const data = (await res.json()) as {
    spreadsheetId: string;
    spreadsheetUrl: string;
  };
  return {
    spreadsheetId: data.spreadsheetId,
    spreadsheetUrl: data.spreadsheetUrl,
  };
}

export async function syncAllDataToSpreadsheet(
  accessToken: string,
  spreadsheetId: string,
  payload: {
    companySettings: CompanySettings;
    roleSignatures?: Record<UserRole, RoleSignatureProfile>;
    operationalActivities: OperationalActivity[];
    weighbridgeRecords?: WeighbridgeRecord[];
    financialRecords: FinancialRecord[];
    journalEntries?: ManualJournalEntry[];
    pettyCashRequests?: PettyCashRequest[];
    employees: Employee[];
    attendanceRecords: AttendanceRecord[];
    leaveRequests: LeaveRequest[];
  }
): Promise<void> {
  const metaRes = await fetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(spreadsheetId)}?fields=sheets.properties.title`,
    {
      headers: { Authorization: `Bearer ${accessToken}` },
    }
  );

  if (!metaRes.ok) {
    const errText = await metaRes.text();
    throw new Error(`Gagal membaca metadata Google Sheet: ${errText}`);
  }

  const meta = (await metaRes.json()) as {
    sheets?: Array<{ properties?: { title?: string } }>;
  };
  const existingTitles = new Set(
    (meta.sheets || []).map((s) => s.properties?.title).filter(Boolean) as string[]
  );

  const requiredTabs = [
    'Operasional',
    'Timbangan',
    'Keuangan',
    'Jurnal_Umum',
    'Petty_Cash',
    'Data_Karyawan',
    'Absensi_Izin',
    'Pengajuan_Cuti',
    'Tanda_Tangan_Pengguna',
    'Pengaturan_Perusahaan',
  ];
  const missingTabs = requiredTabs.filter((t) => !existingTitles.has(t));

  if (missingTabs.length > 0) {
    const addRes = await fetch(
      `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(spreadsheetId)}:batchUpdate`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${accessToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          requests: missingTabs.map((title) => ({
            addSheet: { properties: { title } },
          })),
        }),
      }
    );
    if (!addRes.ok) {
      const errText = await addRes.text();
      throw new Error(`Gagal menambahkan tab sheet: ${errText}`);
    }
  }

  const valueRanges = [
    {
      range: 'Operasional!A1',
      values: [
        [
          'ID',
          'Tanggal',
          'Judul Kegiatan',
          'Divisi',
          'PIC',
          'Status',
          'Estimasi Biaya (Rp)',
          'Realisasi Biaya (Rp)',
          'Status Keuangan',
          'Catatan',
          'Diupdate Oleh',
          'Waktu Update',
        ],
        ...payload.operationalActivities.map((o) => [
          o.id,
          o.tanggal,
          o.judul,
          o.divisi,
          o.pic,
          o.status,
          o.estimasiBiaya,
          o.realisasiBiaya,
          o.statusKeuangan,
          o.catatan,
          o.updatedBy,
          o.updatedAt,
        ]),
      ],
    },
    {
      range: 'Keuangan!A1',
      values: [
        [
          'ID',
          'Tanggal',
          'Jenis',
          'Kategori',
          'Deskripsi',
          'Nominal (Rp)',
          'Ref Operasional',
          'Status Verifikasi',
          'Dibuat Oleh',
          'Waktu Update',
        ],
        ...payload.financialRecords.map((f) => [
          f.id,
          f.tanggal,
          f.jenis,
          f.kategori,
          f.deskripsi,
          f.nominal,
          f.referensiOpsId || '-',
          f.statusVerifikasi,
          f.createdBy,
          f.updatedAt,
        ]),
      ],
    },
    {
      range: 'Jurnal_Umum!A1',
      values: [
        [
          'ID',
          'Tanggal',
          'Nomor Bukti',
          'Kode Akun Debit',
          'Nama Akun Debit',
          'Kode Akun Kredit',
          'Nama Akun Kredit',
          'Keterangan',
          'Nominal (Rp)',
          'Dibuat Oleh',
        ],
        ...(payload.journalEntries || []).map((j) => [
          j.id,
          j.tanggal,
          j.nomorBukti,
          j.akunDebitKode,
          j.akunDebitNama,
          j.akunKreditKode,
          j.akunKreditNama,
          j.keterangan,
          j.nominal,
          j.createdBy,
        ]),
      ],
    },
    {
      range: 'Petty_Cash!A1',
      values: [
        [
          'ID',
          'Tanggal',
          'Judul Pengajuan',
          'Divisi',
          'Pemohon',
          'Nominal (Rp)',
          'Status',
          'Bukti Foto',
          'Catatan Finance',
          'Catatan Owner',
          'Diupdate',
        ],
        ...(payload.pettyCashRequests || []).map((p) => [
          p.id,
          p.tanggal,
          p.judul,
          p.divisi,
          p.pemohon,
          p.nominal,
          p.status,
          p.buktiFoto ? 'Foto Bukti Terlampir' : 'Belum Ada Foto',
          p.catatanFinance || '-',
          p.catatanOwner || '-',
          p.updatedAt,
        ]),
      ],
    },
    {
      range: 'Data_Karyawan!A1',
      values: [
        [
          'ID',
          'NIK',
          'Nama',
          'Jabatan',
          'Divisi',
          'Email',
          'No HP',
          'Status Kerja',
          'BPJS Kesehatan',
          'No Kartu BPJS Kes',
          'Faskes Tk 1',
          'Kelas',
          'BPJS Ketenagakerjaan',
          'No KPJ',
          'Program',
        ],
        ...payload.employees.map((e) => [
          e.id,
          e.nik,
          e.nama,
          e.jabatan,
          e.divisi,
          e.email,
          e.noHp,
          e.statusKerja,
          e.bpjsKesehatan.terdaftar ? 'Terdaftar' : 'Belum Terdaftar',
          e.bpjsKesehatan.noKartu || '-',
          e.bpjsKesehatan.faskes || '-',
          e.bpjsKesehatan.kelas,
          e.bpjsKetenagakerjaan.terdaftar ? 'Terdaftar' : 'Belum Terdaftar',
          e.bpjsKetenagakerjaan.noKpj || '-',
          e.bpjsKetenagakerjaan.program || '-',
        ]),
      ],
    },
    {
      range: 'Absensi_Izin!A1',
      values: [
        [
          'ID',
          'Tanggal',
          'ID Karyawan',
          'Nama Karyawan',
          'Divisi',
          'Status Kehadiran',
          'Jam Masuk',
          'Keterangan',
        ],
        ...payload.attendanceRecords.map((a) => [
          a.id,
          a.tanggal,
          a.employeeId,
          a.namaKaryawan,
          a.divisi,
          a.status,
          a.jamMasuk,
          a.keterangan,
        ]),
      ],
    },
    {
      range: 'Pengajuan_Cuti!A1',
      values: [
        [
          'ID',
          'Nama Karyawan',
          'Divisi',
          'Jenis Cuti',
          'Tanggal Mulai',
          'Tanggal Selesai',
          'Jumlah Hari',
          'Alasan',
          'Status Persetujuan',
          'Notifikasi Email',
          'Penerima Email',
          'Diajukan Pada',
        ],
        ...payload.leaveRequests.map((l) => [
          l.id,
          l.namaKaryawan,
          l.divisi,
          l.jenisCuti,
          l.tanggalMulai,
          l.tanggalSelesai,
          l.jumlahHari,
          l.alasan,
          l.status,
          l.emailNotificationStatus,
          l.emailRecipient,
          l.createdAt,
        ]),
      ],
    },
    {
      range: 'Timbangan!A1',
      values: [
        [
          'ID',
          'Nomor Antrian',
          'Nomor SPB',
          'No. Pembayaran',
          'Tgl. Pembayaran',
          'Tanggal',
          'Jam Masuk',
          'Jam Keluar',
          'Lama di Area',
          'Plat Mobil',
          'Nama Supir',
          'Komoditas',
          'Berat Bruto (kg)',
          'Berat Tarra (kg)',
          'Berat Netto (kg)',
          'Foto Masuk',
          'Keterangan Foto Masuk',
          'Foto Keluar',
          'Keterangan Foto Keluar',
          'Nama Admin Timbangan',
          'TTD Supir',
          'TTD Admin',
          'Catatan',
        ],
        ...(payload.weighbridgeRecords || []).map((w) => [
          w.id,
          w.nomorAntrian || '-',
          w.nomorSpb,
          w.noPembayaran || `PAY-${w.nomorSpb}`,
          w.tanggalPembayaran || w.tanggal,
          w.tanggal,
          w.jamMasuk || w.jam || '-',
          w.jamKeluar || '-',
          getRecordDurationLabel(w),
          w.platMobil,
          w.namaSupir,
          w.komoditas,
          w.beratBruto,
          w.beratTarra,
          w.beratNetto,
          w.fotoMasuk ? 'Ada' : '-',
          w.keteranganFotoMasuk || '-',
          w.fotoKeluar ? 'Ada' : '-',
          w.keteranganFotoKeluar || '-',
          w.namaAdmin,
          w.ttdSupir ? 'Sudah TTD' : 'Manual (Pulpen)',
          w.ttdAdmin ? 'Sudah TTD' : 'Manual (Pulpen)',
          w.catatan || '-',
        ]),
      ],
    },
    {
      range: 'Tanda_Tangan_Pengguna!A1',
      values: [
        ['Peran', 'Nama Pejabat', 'Jabatan', 'Status TTD', 'Diperbarui Pada'],
        ...ROLE_DEFINITIONS.map((def) => {
          const sig = payload.roleSignatures?.[def.role];
          return [
            def.label,
            sig?.nama || '-',
            sig?.jabatan || def.label,
            sig?.ttdDataUrl ? 'Sudah TTD' : 'Manual (Pulpen)',
            sig?.updatedAt || '-',
          ];
        }),
      ],
    },
    {
      range: 'Pengaturan_Perusahaan!A1',
      values: [
        ['Parameter', 'Nilai'],
        ['Nama Perusahaan', payload.companySettings.companyName],
        ['Nama Owner', payload.companySettings.ownerName],
        ['Warna Primer', payload.companySettings.primaryColor],
        ['Warna Aksen', payload.companySettings.accentColor],
        ['Diperbarui Pada', payload.companySettings.updatedAt],
        ['Diperbarui Oleh', payload.companySettings.updatedBy],
      ],
    },
  ];

  const clearRes = await fetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(spreadsheetId)}/values:batchClear`,
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        ranges: requiredTabs.map((t) => `${t}!A1:Z1000`),
      }),
    }
  );
  if (!clearRes.ok) {
    const errText = await clearRes.text();
    throw new Error(`Gagal membersihkan range Google Sheet: ${errText}`);
  }

  const updateRes = await fetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(spreadsheetId)}/values:batchUpdate`,
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        valueInputOption: 'USER_ENTERED',
        data: valueRanges,
      }),
    }
  );

  if (!updateRes.ok) {
    const errText = await updateRes.text();
    throw new Error(`Gagal menyinkronkan data ke Google Sheet: ${errText}`);
  }
}

export async function ensureCompanyDriveFolder(
  accessToken: string,
  existingFolderId?: string
): Promise<{ folderId: string; folderUrl: string }> {
  if (existingFolderId) {
    const check = await fetch(
      `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(existingFolderId)}?fields=id,name,trashed,webViewLink`,
      { headers: { Authorization: `Bearer ${accessToken}` } }
    );
    if (check.ok) {
      const info = (await check.json()) as {
        id: string;
        trashed?: boolean;
        webViewLink?: string;
      };
      if (!info.trashed) {
        return {
          folderId: info.id,
          folderUrl:
            info.webViewLink ||
            `https://drive.google.com/drive/folders/${info.id}`,
        };
      }
    }
  }

  const res = await fetch(
    'https://www.googleapis.com/drive/v3/files?fields=id,webViewLink',
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        name: 'SIM Perusahaan - Arsip & Data',
        mimeType: 'application/vnd.google-apps.folder',
      }),
    }
  );

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Gagal membuat folder di Google Drive: ${errText}`);
  }

  const created = (await res.json()) as { id: string; webViewLink?: string };
  return {
    folderId: created.id,
    folderUrl:
      created.webViewLink ||
      `https://drive.google.com/drive/folders/${created.id}`,
  };
}

export async function uploadBlobToGoogleDrive(
  accessToken: string,
  folderId: string,
  fileName: string,
  mimeType: string,
  content: Blob
): Promise<{ fileId: string; fileUrl: string }> {
  const metadata = {
    name: fileName,
    parents: [folderId],
  };

  const form = new FormData();
  form.append(
    'metadata',
    new Blob([JSON.stringify(metadata)], { type: 'application/json' })
  );
  form.append('file', content);

  const res = await fetch(
    'https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,webViewLink',
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
      body: form,
    }
  );

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Gagal mengunggah file ke Google Drive: ${errText}`);
  }

  const data = (await res.json()) as { id: string; webViewLink?: string };
  return {
    fileId: data.id,
    fileUrl:
      data.webViewLink || `https://drive.google.com/file/d/${data.id}/view`,
  };
}

function encodeBase64UrlUtf8(str: string): string {
  const bytes = new TextEncoder().encode(str);
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary)
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
}

export async function sendLeaveNotificationEmail(
  accessToken: string,
  toEmail: string,
  leave: LeaveRequest
): Promise<void> {
  const subject = `[Pengajuan Cuti Baru] ${leave.namaKaryawan} - ${leave.jenisCuti} (${leave.jumlahHari} Hari)`;
  const bodyLines = [
    'Halo Tim HRD & Pimpinan Perusahaan,',
    '',
    'Terdapat pengajuan cuti/izin baru yang masuk ke sistem:',
    '',
    `ID Pengajuan   : ${leave.id}`,
    `Nama Karyawan  : ${leave.namaKaryawan}`,
    `Divisi         : ${leave.divisi}`,
    `Jenis Cuti     : ${leave.jenisCuti}`,
    `Periode        : ${leave.tanggalMulai} s/d ${leave.tanggalSelesai} (${leave.jumlahHari} hari)`,
    `Alasan         : ${leave.alasan}`,
    `Diajukan Oleh  : ${leave.submittedBy}`,
    `Waktu Pengajuan: ${leave.createdAt}`,
    '',
    'Silakan login ke Portal Manajemen Perusahaan untuk menyetujui atau meninjau pengajuan ini.',
    '',
    'Salam,',
    'SIM Operasional & HRD Perusahaan',
  ].join('\r\n');

  const rawMime = [
    `To: ${toEmail}`,
    `Subject: =?UTF-8?B?${btoa(unescape(encodeURIComponent(subject)))}?=`,
    'MIME-Version: 1.0',
    'Content-Type: text/plain; charset="UTF-8"',
    'Content-Transfer-Encoding: 8bit',
    '',
    bodyLines,
  ].join('\r\n');

  const encodedMessage = encodeBase64UrlUtf8(rawMime);

  const res = await fetch(
    'https://gmail.googleapis.com/gmail/v1/users/me/messages/send',
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ raw: encodedMessage }),
    }
  );

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Gagal mengirim email via Gmail API: ${errText}`);
  }
}
