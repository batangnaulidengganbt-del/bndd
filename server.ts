import crypto from 'crypto';
import dotenv from 'dotenv';
import express, { NextFunction, Request, Response } from 'express';
import path from 'path';
import { createServer as createViteServer } from 'vite';
import {
  authenticateUser,
  getStore,
  initializeAllRolePasswords,
  isPortalInitialized,
  isValidHexColor,
  isValidImageDataUrl,
  resetStoreToInitial,
  saveStore,
  updateSingleRolePassword,
} from './server/store.ts';
import {
  AttendanceRecord,
  AuthUser,
  Employee,
  FinancialRecord,
  LeaveRequest,
  ManualJournalEntry,
  OperationalActivity,
  PettyCashRequest,
  ROLE_DEFINITIONS,
  UserRole,
  WeighbridgeRecord,
} from './src/types.ts';

dotenv.config();

const PORT = 3000;
const SESSION_SECRET =
  process.env.SESSION_SECRET?.trim() || crypto.randomBytes(32).toString('hex');
const TOKEN_TTL_MS = 12 * 60 * 60 * 1000;

interface AuthenticatedRequest extends Request {
  user?: AuthUser;
}

function signToken(user: AuthUser): string {
  const payload = {
    username: user.username,
    role: user.role,
    displayName: user.displayName,
    isReadOnly: user.isReadOnly,
    exp: Date.now() + TOKEN_TTL_MS,
  };
  const encoded = Buffer.from(JSON.stringify(payload)).toString('base64url');
  const sig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(encoded)
    .digest('base64url');
  return `${encoded}.${sig}`;
}

function verifyToken(token: string): AuthUser | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [encoded, sig] = parts;
  const expectedSig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(encoded)
    .digest('base64url');
  const a = Buffer.from(sig);
  const b = Buffer.from(expectedSig);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    return null;
  }
  try {
    const parsed = JSON.parse(
      Buffer.from(encoded, 'base64url').toString('utf-8')
    ) as AuthUser & { exp: number };
    if (!parsed.exp || Date.now() > parsed.exp) {
      return null;
    }
    return {
      username: parsed.username,
      role: parsed.role,
      displayName: parsed.displayName,
      isReadOnly: parsed.isReadOnly,
    };
  } catch {
    return null;
  }
}

function requireAuth(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): void {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) {
    res
      .status(401)
      .json({ error: 'Sesi tidak ditemukan. Silakan login terlebih dahulu.' });
    return;
  }
  const token = header.slice('Bearer '.length).trim();
  const user = verifyToken(token);
  if (!user) {
    res
      .status(401)
      .json({ error: 'Sesi kedaluwarsa atau tidak valid. Silakan login ulang.' });
    return;
  }
  req.user = user;
  next();
}

function requireRoles(...allowed: UserRole[]) {
  return (
    req: AuthenticatedRequest,
    res: Response,
    next: NextFunction
  ): void => {
    if (!req.user) {
      res.status(401).json({ error: 'Autentikasi diperlukan.' });
      return;
    }
    if (!allowed.includes(req.user.role)) {
      res.status(403).json({
        error: `Akses ditolak. Peran "${req.user.displayName}" tidak memiliki izin untuk mengubah data ini.`,
      });
      return;
    }
    next();
  };
}

function formatNow(): string {
  const now = new Date();
  const date = now.toISOString().slice(0, 10);
  const time = now.toTimeString().slice(0, 5);
  return `${date} ${time}`;
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '4mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok' });
  });

  app.get('/api/auth/status', (_req, res) => {
    const store = getStore();
    res.json({
      initialized: isPortalInitialized(),
      companySettings: store.companySettings,
      roles: ROLE_DEFINITIONS.map((r) => ({
        username: r.username,
        label: r.label,
        shortDesc: r.shortDesc,
        isReadOnly: r.isReadOnly,
      })),
    });
  });

  app.post('/api/auth/setup', (req, res) => {
    if (isPortalInitialized()) {
      res.status(409).json({
        error:
          'Portal sudah diaktifkan. Silakan login dengan username dan password.',
      });
      return;
    }
    const { password, username } = req.body as {
      password?: unknown;
      username?: unknown;
    };
    if (typeof password !== 'string' || password.trim().length < 6) {
      res.status(400).json({ error: 'Password awal minimal 6 karakter.' });
      return;
    }
    const targetUsername =
      typeof username === 'string' && username.trim()
        ? username.trim().toLowerCase()
        : 'operator';
    const def = ROLE_DEFINITIONS.find((r) => r.username === targetUsername);
    if (!def) {
      res.status(400).json({ error: 'Username peran tidak dikenali.' });
      return;
    }

    initializeAllRolePasswords(password.trim());
    const store = getStore();
    const displayName =
      def.role === UserRole.OWNER
        ? `${store.companySettings.ownerName} (Owner)`
        : def.label;
    const user: AuthUser = {
      username: def.username,
      role: def.role,
      displayName,
      isReadOnly: def.isReadOnly,
    };
    const token = signToken(user);
    res.status(201).json({ token, user });
  });

  app.post('/api/auth/login', (req, res) => {
    if (!isPortalInitialized()) {
      res.status(409).json({
        error:
          'Akun portal belum diaktifkan. Silakan buat password portal terlebih dahulu.',
      });
      return;
    }
    const { username, password } = req.body as {
      username?: unknown;
      password?: unknown;
    };
    if (
      typeof username !== 'string' ||
      typeof password !== 'string' ||
      !username.trim() ||
      !password
    ) {
      res.status(400).json({ error: 'Username dan password wajib diisi.' });
      return;
    }
    const user = authenticateUser(username, password);
    if (!user) {
      res.status(401).json({ error: 'Username atau password salah.' });
      return;
    }
    const token = signToken(user);
    res.json({ token, user });
  });

  app.get('/api/dashboard', requireAuth, (req: AuthenticatedRequest, res) => {
    const user = req.user!;
    const store = getStore();

    if (user.role === UserRole.SPV) {
      res.json({
        user,
        companySettings: store.companySettings,
        roleSignatures: store.roleSignatures,
        operationalActivities: store.operationalActivities,
        weighbridgeRecords: store.weighbridgeRecords,
        financialRecords: [],
        journalEntries: [],
        pettyCashRequests: [],
        employees: [],
        attendanceRecords: [],
        leaveRequests: [],
        emailLogs: [],
        sheetsConfig: store.sheetsConfig,
      });
      return;
    }

    if (user.role === UserRole.ADMIN_TIMBANGAN) {
      res.json({
        user,
        companySettings: store.companySettings,
        roleSignatures: store.roleSignatures,
        operationalActivities: [],
        weighbridgeRecords: store.weighbridgeRecords,
        financialRecords: [],
        journalEntries: [],
        pettyCashRequests: [],
        employees: [],
        attendanceRecords: [],
        leaveRequests: [],
        emailLogs: [],
        sheetsConfig: store.sheetsConfig,
      });
      return;
    }

    if (user.role === UserRole.ADMIN_OPERASIONAL) {
      res.json({
        user,
        companySettings: store.companySettings,
        roleSignatures: store.roleSignatures,
        operationalActivities: store.operationalActivities,
        weighbridgeRecords: store.weighbridgeRecords,
        financialRecords: [],
        journalEntries: [],
        pettyCashRequests: store.pettyCashRequests,
        employees: store.employees.map((e) => ({
          ...e,
          gajiPokok: 0,
        })),
        attendanceRecords: store.attendanceRecords,
        leaveRequests: store.leaveRequests,
        emailLogs: store.emailLogs,
        sheetsConfig: store.sheetsConfig,
      });
      return;
    }

    if (user.role === UserRole.FINANCE) {
      res.json({
        user,
        companySettings: store.companySettings,
        roleSignatures: store.roleSignatures,
        operationalActivities: store.operationalActivities,
        weighbridgeRecords: [],
        financialRecords: store.financialRecords,
        journalEntries: store.journalEntries,
        pettyCashRequests: store.pettyCashRequests,
        employees: [],
        attendanceRecords: [],
        leaveRequests: [],
        emailLogs: [],
        sheetsConfig: store.sheetsConfig,
      });
      return;
    }

    // Operator, Owner, Direktur Utama, and HRD receive full corporate dataset
    const resolvedUser: AuthUser =
      user.role === UserRole.OWNER
        ? {
            ...user,
            displayName: `${store.companySettings.ownerName} (Owner)`,
          }
        : user;

    res.json({
      user: resolvedUser,
      companySettings: store.companySettings,
      roleSignatures: store.roleSignatures,
      operationalActivities: store.operationalActivities,
      weighbridgeRecords: store.weighbridgeRecords,
      financialRecords: store.financialRecords,
      journalEntries: store.journalEntries,
      pettyCashRequests: store.pettyCashRequests,
      employees: store.employees,
      attendanceRecords: store.attendanceRecords,
      leaveRequests: store.leaveRequests,
      emailLogs: store.emailLogs,
      sheetsConfig: store.sheetsConfig,
    });
  });

  // App Settings: Company Name, Owner Name, Logo, Theme Colors (Operator only)
  app.put(
    '/api/settings',
    requireAuth,
    requireRoles(UserRole.OPERATOR),
    (req: AuthenticatedRequest, res) => {
      const body = req.body as {
        companyName?: unknown;
        ownerName?: unknown;
        logoDataUrl?: unknown;
        primaryColor?: unknown;
        accentColor?: unknown;
        loginBgColor?: unknown;
        loginBgDataUrl?: unknown;
        ringkasanSubjudul?: unknown;
        ringkasanJudul?: unknown;
        ringkasanDeskripsi?: unknown;
      };

      const store = getStore();
      const nextCompanyName =
        typeof body.companyName === 'string' && body.companyName.trim()
          ? body.companyName.trim().slice(0, 120)
          : store.companySettings.companyName;
      const nextOwnerName =
        typeof body.ownerName === 'string' && body.ownerName.trim()
          ? body.ownerName.trim().slice(0, 120)
          : store.companySettings.ownerName;

      let nextLogo = store.companySettings.logoDataUrl;
      if (typeof body.logoDataUrl === 'string') {
        if (!isValidImageDataUrl(body.logoDataUrl)) {
          res.status(400).json({
            error:
              'Format logo tidak valid. Gunakan gambar PNG, JPG, atau WEBP maksimal 500 KB.',
          });
          return;
        }
        nextLogo = body.logoDataUrl;
      }

      let nextPrimary = store.companySettings.primaryColor;
      if (typeof body.primaryColor === 'string') {
        if (!isValidHexColor(body.primaryColor)) {
          res.status(400).json({ error: 'Kode warna primer tidak valid.' });
          return;
        }
        nextPrimary = body.primaryColor;
      }

      let nextAccent = store.companySettings.accentColor;
      if (typeof body.accentColor === 'string') {
        if (!isValidHexColor(body.accentColor)) {
          res.status(400).json({ error: 'Kode warna aksen tidak valid.' });
          return;
        }
        nextAccent = body.accentColor;
      }

      let nextLoginBgColor = store.companySettings.loginBgColor || '#f8fafc';
      if (typeof body.loginBgColor === 'string') {
        if (!isValidHexColor(body.loginBgColor)) {
          res.status(400).json({
            error: 'Kode warna background halaman login tidak valid.',
          });
          return;
        }
        nextLoginBgColor = body.loginBgColor;
      }

      let nextLoginBgDataUrl = store.companySettings.loginBgDataUrl || '';
      if (typeof body.loginBgDataUrl === 'string') {
        if (
          !isValidImageDataUrl(body.loginBgDataUrl) ||
          body.loginBgDataUrl.length > 350_000
        ) {
          res.status(400).json({
            error:
              'Format gambar background login tidak valid atau ukuran melebihi batas (maksimal ~260 KB).',
          });
          return;
        }
        nextLoginBgDataUrl = body.loginBgDataUrl;
      }

      const nextRingkasanSubjudul =
        typeof body.ringkasanSubjudul === 'string'
          ? body.ringkasanSubjudul.trim().slice(0, 160)
          : store.companySettings.ringkasanSubjudul || '';
      const nextRingkasanJudul =
        typeof body.ringkasanJudul === 'string'
          ? body.ringkasanJudul.trim().slice(0, 200)
          : store.companySettings.ringkasanJudul || '';
      const nextRingkasanDeskripsi =
        typeof body.ringkasanDeskripsi === 'string'
          ? body.ringkasanDeskripsi.trim().slice(0, 1000)
          : store.companySettings.ringkasanDeskripsi || '';

      store.companySettings = {
        companyName: nextCompanyName,
        ownerName: nextOwnerName,
        logoDataUrl: nextLogo,
        primaryColor: nextPrimary,
        accentColor: nextAccent,
        loginBgColor: nextLoginBgColor,
        loginBgDataUrl: nextLoginBgDataUrl,
        ringkasanSubjudul: nextRingkasanSubjudul,
        ringkasanJudul: nextRingkasanJudul,
        ringkasanDeskripsi: nextRingkasanDeskripsi,
        updatedAt: formatNow(),
        updatedBy: req.user!.displayName,
      };
      if (store.roleSignatures[UserRole.OWNER]) {
        store.roleSignatures[UserRole.OWNER] = {
          ...store.roleSignatures[UserRole.OWNER],
          nama: nextOwnerName,
          updatedAt: formatNow(),
        };
      }
      saveStore(store);
      res.json(store.companySettings);
    }
  );

  // Any logged-in user: update their own Name & TTD (Signature)
  app.put(
    '/api/my-signature',
    requireAuth,
    (req: AuthenticatedRequest, res) => {
      const body = req.body as {
        nama?: unknown;
        jabatan?: unknown;
        ttdDataUrl?: unknown;
      };
      const store = getStore();
      const role = req.user!.role;
      const existing = store.roleSignatures[role];

      if (
        typeof body.ttdDataUrl === 'string' &&
        !isValidImageDataUrl(body.ttdDataUrl)
      ) {
        res.status(400).json({
          error:
            'Format tanda tangan tidak valid. Gunakan PNG, JPG, atau WEBP maksimal 500 KB.',
        });
        return;
      }

      const nextNama =
        typeof body.nama === 'string' && body.nama.trim()
          ? body.nama.trim().slice(0, 120)
          : existing.nama;
      const nextJabatan =
        typeof body.jabatan === 'string' && body.jabatan.trim()
          ? body.jabatan.trim().slice(0, 120)
          : existing.jabatan;

      store.roleSignatures[role] = {
        role,
        nama: nextNama,
        jabatan: nextJabatan,
        ttdDataUrl:
          typeof body.ttdDataUrl === 'string'
            ? body.ttdDataUrl
            : existing.ttdDataUrl,
        updatedAt: formatNow(),
      };

      if (role === UserRole.OWNER) {
        store.companySettings = {
          ...store.companySettings,
          ownerName: nextNama,
          updatedAt: formatNow(),
          updatedBy: nextNama,
        };
      }

      saveStore(store);
      res.json(store.roleSignatures[role]);
    }
  );

  // Operator: update Name, Jabatan & TTD for any role
  app.put(
    '/api/settings/signatures/:role',
    requireAuth,
    requireRoles(UserRole.OPERATOR),
    (req: AuthenticatedRequest, res) => {
      const targetRole = req.params.role as UserRole;
      if (!Object.values(UserRole).includes(targetRole)) {
        res.status(400).json({ error: 'Peran pengguna tidak valid.' });
        return;
      }
      const body = req.body as {
        nama?: unknown;
        jabatan?: unknown;
        ttdDataUrl?: unknown;
      };
      if (
        typeof body.ttdDataUrl === 'string' &&
        !isValidImageDataUrl(body.ttdDataUrl)
      ) {
        res.status(400).json({
          error:
            'Format tanda tangan tidak valid. Gunakan PNG, JPG, atau WEBP maksimal 500 KB.',
        });
        return;
      }

      const store = getStore();
      const existing = store.roleSignatures[targetRole];
      const nextNama =
        typeof body.nama === 'string' && body.nama.trim()
          ? body.nama.trim().slice(0, 120)
          : existing.nama;
      const nextJabatan =
        typeof body.jabatan === 'string' && body.jabatan.trim()
          ? body.jabatan.trim().slice(0, 120)
          : existing.jabatan;

      store.roleSignatures[targetRole] = {
        role: targetRole,
        nama: nextNama,
        jabatan: nextJabatan,
        ttdDataUrl:
          typeof body.ttdDataUrl === 'string'
            ? body.ttdDataUrl
            : existing.ttdDataUrl,
        updatedAt: formatNow(),
      };

      if (targetRole === UserRole.OWNER) {
        store.companySettings = {
          ...store.companySettings,
          ownerName: nextNama,
          updatedAt: formatNow(),
          updatedBy: req.user!.displayName,
        };
      }

      saveStore(store);
      res.json(store.roleSignatures[targetRole]);
    }
  );

  // Operator: Update password for any role account
  app.post(
    '/api/settings/password',
    requireAuth,
    requireRoles(UserRole.OPERATOR),
    (req: AuthenticatedRequest, res) => {
      const { username, newPassword } = req.body as {
        username?: unknown;
        newPassword?: unknown;
      };
      if (typeof username !== 'string' || typeof newPassword !== 'string') {
        res.status(400).json({ error: 'Username dan password baru wajib diisi.' });
        return;
      }
      if (newPassword.trim().length < 6) {
        res.status(400).json({ error: 'Password baru minimal 6 karakter.' });
        return;
      }
      const updated = updateSingleRolePassword(username, newPassword.trim());
      if (!updated) {
        res.status(404).json({ error: 'Username peran tidak ditemukan.' });
        return;
      }
      res.json({ ok: true });
    }
  );

  // Admin Timbangan & Operator: Weighbridge (Timbangan) CRUD
  app.post(
    '/api/timbangan',
    requireAuth,
    requireRoles(UserRole.ADMIN_TIMBANGAN, UserRole.OPERATOR),
    (req: AuthenticatedRequest, res) => {
      const body = req.body as Partial<WeighbridgeRecord>;
      const bruto = Number(body.beratBruto);
      const tarra = Number(body.beratTarra);
      if (
        !body.nomorSpb?.trim() ||
        !body.platMobil?.trim() ||
        !body.namaSupir?.trim() ||
        Number.isNaN(bruto) ||
        bruto < 0 ||
        Number.isNaN(tarra) ||
        tarra < 0
      ) {
        res.status(400).json({
          error:
            'Nomor SPB, plat mobil, nama supir, berat bruto, dan berat tarra (minimal 0) wajib diisi.',
        });
        return;
      }
      if (
        (body.ttdSupir && !isValidImageDataUrl(body.ttdSupir)) ||
        (body.ttdAdmin && !isValidImageDataUrl(body.ttdAdmin)) ||
        (body.fotoMasuk &&
          (!isValidImageDataUrl(body.fotoMasuk) ||
            body.fotoMasuk.length > 220_000)) ||
        (body.fotoKeluar &&
          (!isValidImageDataUrl(body.fotoKeluar) ||
            body.fotoKeluar.length > 220_000))
      ) {
        res.status(400).json({
          error:
            'Format gambar tanda tangan atau foto timbangan tidak valid (maksimal 200 KB per foto).',
        });
        return;
      }

      const store = getStore();
      const adminProfile = store.roleSignatures[UserRole.ADMIN_TIMBANGAN];
      const netto = Math.max(0, Number((bruto - tarra).toFixed(2)));
      const now = new Date();
      const targetTanggal = body.tanggal || now.toISOString().slice(0, 10);
      const sameDayCount = store.weighbridgeRecords.filter(
        (r) => r.tanggal === targetTanggal
      ).length;
      const defaultAntrian = `ANT-${String(sameDayCount + 1).padStart(3, '0')}`;

      const defaultNoPembayaran = `PAY/${targetTanggal.slice(0, 4)}/${targetTanggal.slice(5, 7)}/${String(store.weighbridgeRecords.length + 1).padStart(3, '0')}`;

      const record: WeighbridgeRecord = {
        id: `TMB-${Date.now().toString().slice(-6)}`,
        nomorAntrian:
          typeof body.nomorAntrian === 'string' && body.nomorAntrian.trim()
            ? body.nomorAntrian.trim().slice(0, 40)
            : defaultAntrian,
        nomorSpb: body.nomorSpb.trim(),
        noPembayaran:
          typeof body.noPembayaran === 'string' && body.noPembayaran.trim()
            ? body.noPembayaran.trim().slice(0, 80)
            : defaultNoPembayaran,
        tanggalPembayaran:
          typeof body.tanggalPembayaran === 'string' &&
          body.tanggalPembayaran.trim()
            ? body.tanggalPembayaran.trim().slice(0, 32)
            : targetTanggal,
        tanggal: targetTanggal,
        jamMasuk:
          (typeof body.jamMasuk === 'string' && body.jamMasuk.trim()) ||
          (typeof body.jam === 'string' && body.jam.trim()) ||
          now.toTimeString().slice(0, 5),
        jamKeluar:
          typeof body.jamKeluar === 'string' ? body.jamKeluar.trim() : '',
        platMobil: body.platMobil.trim().toUpperCase(),
        namaSupir: body.namaSupir.trim(),
        komoditas: (body.komoditas || 'Muatan Umum').trim(),
        beratBruto: bruto,
        beratTarra: tarra,
        beratNetto: netto,
        fotoMasuk: typeof body.fotoMasuk === 'string' ? body.fotoMasuk : '',
        keteranganFotoMasuk:
          typeof body.keteranganFotoMasuk === 'string'
            ? body.keteranganFotoMasuk.trim().slice(0, 300)
            : '',
        fotoKeluar: typeof body.fotoKeluar === 'string' ? body.fotoKeluar : '',
        keteranganFotoKeluar:
          typeof body.keteranganFotoKeluar === 'string'
            ? body.keteranganFotoKeluar.trim().slice(0, 300)
            : '',
        ttdSupir: body.ttdSupir || '',
        ttdAdmin: body.ttdAdmin || adminProfile?.ttdDataUrl || '',
        namaAdmin:
          body.namaAdmin?.trim() || adminProfile?.nama || req.user!.displayName,
        catatan: (body.catatan || '').trim(),
        updatedBy: req.user!.displayName,
        updatedAt: formatNow(),
      };
      store.weighbridgeRecords.unshift(record);
      saveStore(store);
      res.status(201).json(record);
    }
  );

  app.patch(
    '/api/timbangan/:id',
    requireAuth,
    requireRoles(UserRole.ADMIN_TIMBANGAN, UserRole.OPERATOR),
    (req: AuthenticatedRequest, res) => {
      const store = getStore();
      const idx = store.weighbridgeRecords.findIndex(
        (t) => t.id === req.params.id
      );
      if (idx === -1) {
        res.status(404).json({ error: 'Data timbangan tidak ditemukan.' });
        return;
      }
      const current = store.weighbridgeRecords[idx];
      const body = req.body as Partial<WeighbridgeRecord>;
      if (
        (body.ttdSupir !== undefined && !isValidImageDataUrl(body.ttdSupir)) ||
        (body.ttdAdmin !== undefined && !isValidImageDataUrl(body.ttdAdmin)) ||
        (body.fotoMasuk !== undefined &&
          (!isValidImageDataUrl(body.fotoMasuk) ||
            body.fotoMasuk.length > 220_000)) ||
        (body.fotoKeluar !== undefined &&
          (!isValidImageDataUrl(body.fotoKeluar) ||
            body.fotoKeluar.length > 220_000))
      ) {
        res.status(400).json({
          error:
            'Format gambar tanda tangan atau foto timbangan tidak valid (maksimal 200 KB per foto).',
        });
        return;
      }

      const bruto =
        body.beratBruto !== undefined && !Number.isNaN(Number(body.beratBruto))
          ? Math.max(0, Number(body.beratBruto))
          : current.beratBruto;
      const tarra =
        body.beratTarra !== undefined && !Number.isNaN(Number(body.beratTarra))
          ? Math.max(0, Number(body.beratTarra))
          : current.beratTarra;
      const netto = Math.max(0, Number((bruto - tarra).toFixed(2)));

      const updated: WeighbridgeRecord = {
        ...current,
        nomorAntrian:
          body.nomorAntrian !== undefined
            ? body.nomorAntrian.trim().slice(0, 40)
            : current.nomorAntrian || '',
        nomorSpb: body.nomorSpb?.trim() || current.nomorSpb,
        noPembayaran:
          body.noPembayaran !== undefined
            ? body.noPembayaran.trim().slice(0, 80)
            : current.noPembayaran || '',
        tanggalPembayaran:
          body.tanggalPembayaran !== undefined
            ? body.tanggalPembayaran.trim().slice(0, 32)
            : current.tanggalPembayaran || current.tanggal || '',
        tanggal: body.tanggal ?? current.tanggal,
        jamMasuk:
          body.jamMasuk !== undefined
            ? body.jamMasuk.trim()
            : current.jamMasuk || current.jam || '',
        jamKeluar:
          body.jamKeluar !== undefined
            ? body.jamKeluar.trim()
            : current.jamKeluar || '',
        platMobil: body.platMobil?.trim().toUpperCase() || current.platMobil,
        namaSupir: body.namaSupir?.trim() || current.namaSupir,
        komoditas:
          body.komoditas !== undefined
            ? body.komoditas.trim()
            : current.komoditas,
        beratBruto: bruto,
        beratTarra: tarra,
        beratNetto: netto,
        fotoMasuk:
          body.fotoMasuk !== undefined
            ? body.fotoMasuk
            : current.fotoMasuk || '',
        keteranganFotoMasuk:
          body.keteranganFotoMasuk !== undefined
            ? body.keteranganFotoMasuk.trim().slice(0, 300)
            : current.keteranganFotoMasuk || '',
        fotoKeluar:
          body.fotoKeluar !== undefined
            ? body.fotoKeluar
            : current.fotoKeluar || '',
        keteranganFotoKeluar:
          body.keteranganFotoKeluar !== undefined
            ? body.keteranganFotoKeluar.trim().slice(0, 300)
            : current.keteranganFotoKeluar || '',
        ttdSupir: body.ttdSupir !== undefined ? body.ttdSupir : current.ttdSupir,
        ttdAdmin: body.ttdAdmin !== undefined ? body.ttdAdmin : current.ttdAdmin,
        namaAdmin:
          body.namaAdmin !== undefined
            ? body.namaAdmin.trim() || current.namaAdmin
            : current.namaAdmin,
        catatan:
          body.catatan !== undefined ? body.catatan.trim() : current.catatan,
        updatedBy: req.user!.displayName,
        updatedAt: formatNow(),
      };
      store.weighbridgeRecords[idx] = updated;
      saveStore(store);
      res.json(updated);
    }
  );

  app.delete(
    '/api/timbangan/:id',
    requireAuth,
    requireRoles(UserRole.ADMIN_TIMBANGAN, UserRole.OPERATOR),
    (req: AuthenticatedRequest, res) => {
      const store = getStore();
      const before = store.weighbridgeRecords.length;
      store.weighbridgeRecords = store.weighbridgeRecords.filter(
        (t) => t.id !== req.params.id
      );
      if (store.weighbridgeRecords.length === before) {
        res.status(404).json({ error: 'Data timbangan tidak ditemukan.' });
        return;
      }
      saveStore(store);
      res.json({ ok: true });
    }
  );

  // Operational CRUD (Admin Operasional & Operator)
  app.post(
    '/api/operational',
    requireAuth,
    requireRoles(UserRole.ADMIN_OPERASIONAL, UserRole.OPERATOR),
    (req: AuthenticatedRequest, res) => {
      const body = req.body as Partial<OperationalActivity>;
      if (!body.judul?.trim() || !body.divisi?.trim() || !body.pic?.trim()) {
        res
          .status(400)
          .json({ error: 'Judul kegiatan, divisi, dan PIC wajib diisi.' });
        return;
      }
      const store = getStore();
      const nextNum = store.operationalActivities.length + 1;
      const item: OperationalActivity = {
        id: `OPS-${String(nextNum).padStart(3, '0')}-${Date.now().toString().slice(-3)}`,
        tanggal: body.tanggal || new Date().toISOString().slice(0, 10),
        judul: body.judul.trim(),
        divisi: body.divisi.trim(),
        pic: body.pic.trim(),
        status: body.status || 'Terjadwal',
        estimasiBiaya: Math.max(0, Number(body.estimasiBiaya) || 0),
        realisasiBiaya: Math.max(0, Number(body.realisasiBiaya) || 0),
        statusKeuangan: body.statusKeuangan || 'Menunggu Verifikasi',
        catatan: (body.catatan || '').trim(),
        updatedBy: req.user!.displayName,
        updatedAt: formatNow(),
      };
      store.operationalActivities.unshift(item);
      saveStore(store);
      res.status(201).json(item);
    }
  );

  app.patch(
    '/api/operational/:id',
    requireAuth,
    requireRoles(UserRole.ADMIN_OPERASIONAL, UserRole.OPERATOR),
    (req: AuthenticatedRequest, res) => {
      const store = getStore();
      const idx = store.operationalActivities.findIndex(
        (o) => o.id === req.params.id
      );
      if (idx === -1) {
        res
          .status(404)
          .json({ error: 'Kegiatan operasional tidak ditemukan.' });
        return;
      }
      const current = store.operationalActivities[idx];
      const body = req.body as Partial<OperationalActivity>;
      const updated: OperationalActivity = {
        ...current,
        tanggal: body.tanggal ?? current.tanggal,
        judul: body.judul?.trim() || current.judul,
        divisi: body.divisi?.trim() || current.divisi,
        pic: body.pic?.trim() || current.pic,
        status: body.status ?? current.status,
        estimasiBiaya:
          body.estimasiBiaya !== undefined
            ? Math.max(0, Number(body.estimasiBiaya) || 0)
            : current.estimasiBiaya,
        realisasiBiaya:
          body.realisasiBiaya !== undefined
            ? Math.max(0, Number(body.realisasiBiaya) || 0)
            : current.realisasiBiaya,
        catatan:
          body.catatan !== undefined ? body.catatan.trim() : current.catatan,
        updatedBy: req.user!.displayName,
        updatedAt: formatNow(),
      };
      store.operationalActivities[idx] = updated;
      saveStore(store);
      res.json(updated);
    }
  );

  app.delete(
    '/api/operational/:id',
    requireAuth,
    requireRoles(UserRole.ADMIN_OPERASIONAL, UserRole.OPERATOR),
    (req: AuthenticatedRequest, res) => {
      const store = getStore();
      const before = store.operationalActivities.length;
      store.operationalActivities = store.operationalActivities.filter(
        (o) => o.id !== req.params.id
      );
      if (store.operationalActivities.length === before) {
        res
          .status(404)
          .json({ error: 'Kegiatan operasional tidak ditemukan.' });
        return;
      }
      saveStore(store);
      res.json({ ok: true });
    }
  );

  // Finance verification on Admin Operational items (Finance & Operator)
  app.patch(
    '/api/operational/:id/finance-status',
    requireAuth,
    requireRoles(UserRole.FINANCE, UserRole.OPERATOR),
    (req: AuthenticatedRequest, res) => {
      const store = getStore();
      const idx = store.operationalActivities.findIndex(
        (o) => o.id === req.params.id
      );
      if (idx === -1) {
        res
          .status(404)
          .json({ error: 'Kegiatan operasional tidak ditemukan.' });
        return;
      }
      const { statusKeuangan } = req.body as {
        statusKeuangan?: OperationalActivity['statusKeuangan'];
      };
      if (
        !statusKeuangan ||
        ![
          'Belum Diajukan',
          'Menunggu Verifikasi',
          'Disetujui Finance',
        ].includes(statusKeuangan)
      ) {
        res.status(400).json({ error: 'Status keuangan tidak valid.' });
        return;
      }
      store.operationalActivities[idx] = {
        ...store.operationalActivities[idx],
        statusKeuangan,
      };
      saveStore(store);
      res.json(store.operationalActivities[idx]);
    }
  );

  // Finance CRUD (Finance & Operator) — nominal starts from 0 with exact numeric precision
  app.post(
    '/api/finance',
    requireAuth,
    requireRoles(UserRole.FINANCE, UserRole.OPERATOR),
    (req: AuthenticatedRequest, res) => {
      const body = req.body as Partial<FinancialRecord>;
      const parsedNominal = Number(body.nominal);
      if (
        !body.deskripsi?.trim() ||
        !body.kategori?.trim() ||
        body.nominal === undefined ||
        body.nominal === null ||
        Number.isNaN(parsedNominal) ||
        parsedNominal < 0
      ) {
        res.status(400).json({
          error: 'Deskripsi, kategori, dan nominal (minimal 0) wajib diisi.',
        });
        return;
      }
      const store = getStore();
      const item: FinancialRecord = {
        id: `FIN-${Date.now().toString().slice(-4)}`,
        tanggal: body.tanggal || new Date().toISOString().slice(0, 10),
        jenis: body.jenis === 'Pemasukan' ? 'Pemasukan' : 'Pengeluaran',
        kategori: body.kategori.trim(),
        deskripsi: body.deskripsi.trim(),
        nominal: parsedNominal,
        referensiOpsId: body.referensiOpsId?.trim() || undefined,
        statusVerifikasi:
          body.statusVerifikasi === 'Menunggu Verifikasi'
            ? 'Menunggu Verifikasi'
            : 'Terverifikasi',
        createdBy: req.user!.displayName,
        updatedAt: formatNow(),
      };
      store.financialRecords.unshift(item);
      saveStore(store);
      res.status(201).json(item);
    }
  );

  app.patch(
    '/api/finance/:id',
    requireAuth,
    requireRoles(UserRole.FINANCE, UserRole.OPERATOR),
    (req: AuthenticatedRequest, res) => {
      const store = getStore();
      const idx = store.financialRecords.findIndex(
        (f) => f.id === req.params.id
      );
      if (idx === -1) {
        res.status(404).json({ error: 'Catatan keuangan tidak ditemukan.' });
        return;
      }
      const current = store.financialRecords[idx];
      const body = req.body as Partial<FinancialRecord>;
      const updated: FinancialRecord = {
        ...current,
        tanggal: body.tanggal ?? current.tanggal,
        jenis: body.jenis ?? current.jenis,
        kategori: body.kategori?.trim() || current.kategori,
        deskripsi: body.deskripsi?.trim() || current.deskripsi,
        nominal:
          body.nominal !== undefined && !Number.isNaN(Number(body.nominal))
            ? Math.max(0, Number(body.nominal))
            : current.nominal,
        statusVerifikasi: body.statusVerifikasi ?? current.statusVerifikasi,
        updatedAt: formatNow(),
      };
      store.financialRecords[idx] = updated;
      saveStore(store);
      res.json(updated);
    }
  );

  app.delete(
    '/api/finance/:id',
    requireAuth,
    requireRoles(UserRole.FINANCE, UserRole.OPERATOR),
    (req: AuthenticatedRequest, res) => {
      const store = getStore();
      const before = store.financialRecords.length;
      store.financialRecords = store.financialRecords.filter(
        (f) => f.id !== req.params.id
      );
      if (store.financialRecords.length === before) {
        res.status(404).json({ error: 'Catatan keuangan tidak ditemukan.' });
        return;
      }
      saveStore(store);
      res.json({ ok: true });
    }
  );

  // Manual General Journal Entries (Finance & Operator)
  app.post(
    '/api/journal',
    requireAuth,
    requireRoles(UserRole.FINANCE, UserRole.OPERATOR),
    (req: AuthenticatedRequest, res) => {
      const body = req.body as Partial<ManualJournalEntry>;
      const parsedNominal = Number(body.nominal);
      if (
        !body.akunDebitKode?.trim() ||
        !body.akunDebitNama?.trim() ||
        !body.akunKreditKode?.trim() ||
        !body.akunKreditNama?.trim() ||
        !body.keterangan?.trim() ||
        body.nominal === undefined ||
        Number.isNaN(parsedNominal) ||
        parsedNominal < 0
      ) {
        res.status(400).json({
          error:
            'Akun debit, akun kredit, keterangan, dan nominal (minimal 0) wajib diisi.',
        });
        return;
      }
      const store = getStore();
      const entry: ManualJournalEntry = {
        id: `JRN-${Date.now().toString().slice(-4)}`,
        tanggal: body.tanggal || new Date().toISOString().slice(0, 10),
        nomorBukti: (body.nomorBukti || `BM-${Date.now().toString().slice(-5)}`).trim(),
        akunDebitKode: body.akunDebitKode.trim(),
        akunDebitNama: body.akunDebitNama.trim(),
        akunKreditKode: body.akunKreditKode.trim(),
        akunKreditNama: body.akunKreditNama.trim(),
        keterangan: body.keterangan.trim(),
        nominal: parsedNominal,
        createdBy: req.user!.displayName,
        updatedAt: formatNow(),
      };
      store.journalEntries.unshift(entry);
      saveStore(store);
      res.status(201).json(entry);
    }
  );

  app.delete(
    '/api/journal/:id',
    requireAuth,
    requireRoles(UserRole.FINANCE, UserRole.OPERATOR),
    (req: AuthenticatedRequest, res) => {
      const store = getStore();
      const before = store.journalEntries.length;
      store.journalEntries = store.journalEntries.filter(
        (j) => j.id !== req.params.id
      );
      if (store.journalEntries.length === before) {
        res.status(404).json({ error: 'Entri jurnal tidak ditemukan.' });
        return;
      }
      saveStore(store);
      res.json({ ok: true });
    }
  );

  // Petty Cash Workflow:
  // 1. Admin Operasional (or Operator) submits request with photo proof
  app.post(
    '/api/petty-cash',
    requireAuth,
    requireRoles(UserRole.ADMIN_OPERASIONAL, UserRole.OPERATOR),
    (req: AuthenticatedRequest, res) => {
      const body = req.body as Partial<PettyCashRequest>;
      const parsedNominal = Number(body.nominal);
      if (
        !body.judul?.trim() ||
        !body.divisi?.trim() ||
        !body.pemohon?.trim() ||
        body.nominal === undefined ||
        Number.isNaN(parsedNominal) ||
        parsedNominal < 0
      ) {
        res.status(400).json({
          error:
            'Judul pengajuan, divisi, pemohon, dan nominal (minimal 0) wajib diisi.',
        });
        return;
      }
      if (body.buktiFoto && !isValidImageDataUrl(body.buktiFoto)) {
        res.status(400).json({
          error:
            'Format foto bukti tidak valid. Gunakan PNG, JPG, atau WEBP maksimal 500 KB.',
        });
        return;
      }
      const store = getStore();
      const pc: PettyCashRequest = {
        id: `PC-${Date.now().toString().slice(-4)}`,
        tanggal: body.tanggal || new Date().toISOString().slice(0, 10),
        judul: body.judul.trim(),
        divisi: body.divisi.trim(),
        pemohon: body.pemohon.trim(),
        nominal: parsedNominal,
        rincianKebutuhan: (body.rincianKebutuhan || '').trim(),
        buktiFoto: body.buktiFoto || '',
        status: 'Diajukan ke Finance',
        catatanFinance: '',
        catatanOwner: '',
        createdBy: req.user!.displayName,
        updatedAt: formatNow(),
        verifiedByFinanceAt: '',
        decidedByOwnerAt: '',
      };
      store.pettyCashRequests.unshift(pc);
      saveStore(store);
      res.status(201).json(pc);
    }
  );

  // 2. Admin Operasional (or Operator) updates data & uploads accurate photo proof after Finance revision request
  app.patch(
    '/api/petty-cash/:id/resubmit',
    requireAuth,
    requireRoles(UserRole.ADMIN_OPERASIONAL, UserRole.OPERATOR),
    (req: AuthenticatedRequest, res) => {
      const store = getStore();
      const idx = store.pettyCashRequests.findIndex(
        (p) => p.id === req.params.id
      );
      if (idx === -1) {
        res.status(404).json({ error: 'Pengajuan petty cash tidak ditemukan.' });
        return;
      }
      const current = store.pettyCashRequests[idx];
      if (
        current.status === 'Ditutup / Disetujui' ||
        current.status === 'Ditolak'
      ) {
        res.status(400).json({
          error: 'Pengajuan yang sudah diputuskan Owner tidak dapat diubah.',
        });
        return;
      }
      const body = req.body as Partial<PettyCashRequest>;
      if (body.buktiFoto !== undefined && !isValidImageDataUrl(body.buktiFoto)) {
        res.status(400).json({
          error:
            'Format foto bukti tidak valid. Gunakan PNG, JPG, atau WEBP maksimal 500 KB.',
        });
        return;
      }
      const parsedNominal =
        body.nominal !== undefined && !Number.isNaN(Number(body.nominal))
          ? Math.max(0, Number(body.nominal))
          : current.nominal;
      store.pettyCashRequests[idx] = {
        ...current,
        judul: body.judul?.trim() || current.judul,
        divisi: body.divisi?.trim() || current.divisi,
        pemohon: body.pemohon?.trim() || current.pemohon,
        nominal: parsedNominal,
        rincianKebutuhan:
          body.rincianKebutuhan !== undefined
            ? body.rincianKebutuhan.trim()
            : current.rincianKebutuhan,
        buktiFoto:
          body.buktiFoto !== undefined ? body.buktiFoto : current.buktiFoto,
        status: 'Diajukan ke Finance',
        updatedAt: formatNow(),
      };
      saveStore(store);
      res.json(store.pettyCashRequests[idx]);
    }
  );

  // 3. Finance reviews data & photo proof: request revision OR forward to Owner/Komisaris
  app.patch(
    '/api/petty-cash/:id/finance-review',
    requireAuth,
    requireRoles(UserRole.FINANCE, UserRole.OPERATOR),
    (req: AuthenticatedRequest, res) => {
      const store = getStore();
      const idx = store.pettyCashRequests.findIndex(
        (p) => p.id === req.params.id
      );
      if (idx === -1) {
        res.status(404).json({ error: 'Pengajuan petty cash tidak ditemukan.' });
        return;
      }
      const current = store.pettyCashRequests[idx];
      const { action, catatanFinance } = req.body as {
        action?: 'revisi' | 'ajukan_owner';
        catatanFinance?: string;
      };
      if (action !== 'revisi' && action !== 'ajukan_owner') {
        res.status(400).json({ error: 'Aksi verifikasi Finance tidak valid.' });
        return;
      }
      if (action === 'revisi' && !catatanFinance?.trim()) {
        res.status(400).json({
          error:
            'Mohon isi catatan permintaan verifikasi data/foto bukti yang diperlukan.',
        });
        return;
      }
      if (action === 'ajukan_owner' && !current.buktiFoto) {
        res.status(400).json({
          error:
            'Foto bukti pendukung wajib dilampirkan dan akurat sebelum diajukan ke Pemilik/Komisaris.',
        });
        return;
      }

      store.pettyCashRequests[idx] = {
        ...current,
        status:
          action === 'revisi'
            ? 'Perlu Revisi Bukti'
            : 'Menunggu Persetujuan Owner',
        catatanFinance: (catatanFinance || current.catatanFinance || '').trim(),
        verifiedByFinanceAt: action === 'ajukan_owner' ? formatNow() : '',
        updatedAt: formatNow(),
      };
      saveStore(store);
      res.json(store.pettyCashRequests[idx]);
    }
  );

  // 4. Owner (or Operator) decides to close/approve OR reject Petty Cash
  app.patch(
    '/api/petty-cash/:id/owner-decision',
    requireAuth,
    requireRoles(UserRole.OWNER, UserRole.OPERATOR),
    (req: AuthenticatedRequest, res) => {
      const store = getStore();
      const idx = store.pettyCashRequests.findIndex(
        (p) => p.id === req.params.id
      );
      if (idx === -1) {
        res.status(404).json({ error: 'Pengajuan petty cash tidak ditemukan.' });
        return;
      }
      const current = store.pettyCashRequests[idx];
      const { decision, catatanOwner } = req.body as {
        decision?: 'tutup' | 'tolak';
        catatanOwner?: string;
      };
      if (decision !== 'tutup' && decision !== 'tolak') {
        res.status(400).json({ error: 'Pilihan keputusan harus tutup atau tolak.' });
        return;
      }

      const nextStatus =
        decision === 'tutup' ? 'Ditutup / Disetujui' : 'Ditolak';
      store.pettyCashRequests[idx] = {
        ...current,
        status: nextStatus,
        catatanOwner: (catatanOwner || '').trim(),
        decidedByOwnerAt: formatNow(),
        updatedAt: formatNow(),
      };

      // If approved/closed by Owner, record Petty Cash expense in Finance ledger automatically
      if (decision === 'tutup' && current.status !== 'Ditutup / Disetujui') {
        store.financialRecords.unshift({
          id: `FIN-PC-${Date.now().toString().slice(-4)}`,
          tanggal: new Date().toISOString().slice(0, 10),
          jenis: 'Pengeluaran',
          kategori: 'Petty Cash Operasional',
          deskripsi: `Pencairan Petty Cash ${current.id}: ${current.judul} (${current.divisi})`,
          nominal: current.nominal,
          referensiOpsId: current.id,
          statusVerifikasi: 'Terverifikasi',
          createdBy: req.user!.displayName,
          updatedAt: formatNow(),
        });
      }

      saveStore(store);
      res.json(store.pettyCashRequests[idx]);
    }
  );

  // 5. Revert processed/approved Petty Cash back to Owner review or Finance queue
  app.patch(
    '/api/petty-cash/:id/revert',
    requireAuth,
    requireRoles(UserRole.OWNER, UserRole.FINANCE, UserRole.OPERATOR),
    (req: AuthenticatedRequest, res) => {
      const store = getStore();
      const idx = store.pettyCashRequests.findIndex(
        (p) => p.id === req.params.id
      );
      if (idx === -1) {
        res.status(404).json({ error: 'Pengajuan petty cash tidak ditemukan.' });
        return;
      }
      const current = store.pettyCashRequests[idx];
      const { targetStatus, catatan } = req.body as {
        targetStatus?: 'Menunggu Persetujuan Owner' | 'Diajukan ke Finance';
        catatan?: string;
      };
      if (
        targetStatus !== 'Menunggu Persetujuan Owner' &&
        targetStatus !== 'Diajukan ke Finance'
      ) {
        res.status(400).json({ error: 'Status tujuan pengembalian tidak valid.' });
        return;
      }
      const isTerminal =
        current.status === 'Ditutup / Disetujui' || current.status === 'Ditolak';
      if (isTerminal && req.user!.role === UserRole.FINANCE) {
        res.status(403).json({
          error:
            'Hanya Owner atau Operator yang dapat mengembalikan pengajuan yang sudah diputuskan Owner.',
        });
        return;
      }
      if (
        !isTerminal &&
        targetStatus === 'Menunggu Persetujuan Owner' &&
        current.status !== 'Menunggu Persetujuan Owner'
      ) {
        res.status(400).json({
          error: 'Pengajuan belum diverifikasi Finance untuk review Owner.',
        });
        return;
      }

      // Remove linked auto-created ledger entry when reverting an approved payout
      if (current.status === 'Ditutup / Disetujui') {
        store.financialRecords = store.financialRecords.filter(
          (f) =>
            !(
              f.kategori === 'Petty Cash Operasional' &&
              (f.referensiOpsId === current.id ||
                f.deskripsi.includes(`Pencairan Petty Cash ${current.id}:`))
            )
        );
      }

      const noteText = (catatan || '').trim();
      store.pettyCashRequests[idx] = {
        ...current,
        status: targetStatus,
        catatanOwner: isTerminal
          ? noteText
            ? `[Dikembalikan] ${noteText}`
            : ''
          : current.catatanOwner,
        decidedByOwnerAt: '',
        verifiedByFinanceAt:
          targetStatus === 'Diajukan ke Finance'
            ? ''
            : current.verifiedByFinanceAt,
        catatanFinance:
          targetStatus === 'Diajukan ke Finance' && !isTerminal && noteText
            ? `[Dikembalikan] ${noteText}`
            : current.catatanFinance,
        updatedAt: formatNow(),
      };

      saveStore(store);
      res.json(store.pettyCashRequests[idx]);
    }
  );

  // HRD & Operator: Employees, Pas Foto & BPJS Registration
  app.post(
    '/api/employees',
    requireAuth,
    requireRoles(UserRole.HRD, UserRole.OPERATOR),
    (req: AuthenticatedRequest, res) => {
      const body = req.body as Partial<Employee>;
      if (
        !body.nama?.trim() ||
        !body.nik?.trim() ||
        !body.jabatan?.trim() ||
        !body.divisi?.trim()
      ) {
        res.status(400).json({
          error: 'NIK, nama, jabatan, dan divisi karyawan wajib diisi.',
        });
        return;
      }
      if (body.pasFoto && !isValidImageDataUrl(body.pasFoto)) {
        res.status(400).json({
          error:
            'Format pas foto tidak valid. Gunakan PNG, JPG, atau WEBP maksimal 500 KB.',
        });
        return;
      }
      const store = getStore();
      const employee: Employee = {
        id: `EMP-${Date.now().toString().slice(-4)}`,
        nik: body.nik.trim(),
        nama: body.nama.trim(),
        jabatan: body.jabatan.trim(),
        divisi: body.divisi.trim(),
        email: (body.email || '').trim(),
        noHp: (body.noHp || '').trim(),
        statusKerja: body.statusKerja || 'Kontrak',
        gajiPokok: Math.max(0, Number(body.gajiPokok) || 5000000),
        pasFoto: body.pasFoto || '',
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
      store.employees.unshift(employee);
      saveStore(store);
      res.status(201).json(employee);
    }
  );

  app.patch(
    '/api/employees/:id',
    requireAuth,
    requireRoles(UserRole.HRD, UserRole.OPERATOR),
    (req: AuthenticatedRequest, res) => {
      const store = getStore();
      const idx = store.employees.findIndex((e) => e.id === req.params.id);
      if (idx === -1) {
        res.status(404).json({ error: 'Data karyawan tidak ditemukan.' });
        return;
      }
      const current = store.employees[idx];
      const body = req.body as Partial<Employee>;
      if (body.pasFoto !== undefined && !isValidImageDataUrl(body.pasFoto)) {
        res.status(400).json({
          error:
            'Format pas foto tidak valid. Gunakan PNG, JPG, atau WEBP maksimal 500 KB.',
        });
        return;
      }
      const updated: Employee = {
        ...current,
        nik: body.nik?.trim() || current.nik,
        nama: body.nama?.trim() || current.nama,
        jabatan: body.jabatan?.trim() || current.jabatan,
        divisi: body.divisi?.trim() || current.divisi,
        email: body.email !== undefined ? body.email.trim() : current.email,
        noHp: body.noHp !== undefined ? body.noHp.trim() : current.noHp,
        statusKerja: body.statusKerja ?? current.statusKerja,
        gajiPokok:
          body.gajiPokok !== undefined
            ? Math.max(0, Number(body.gajiPokok) || 0)
            : current.gajiPokok,
        pasFoto: body.pasFoto !== undefined ? body.pasFoto : current.pasFoto,
      };
      store.employees[idx] = updated;
      saveStore(store);
      res.json(updated);
    }
  );

  app.post(
    '/api/employees/:id/bpjs',
    requireAuth,
    requireRoles(UserRole.HRD, UserRole.OPERATOR),
    (req: AuthenticatedRequest, res) => {
      const store = getStore();
      const idx = store.employees.findIndex((e) => e.id === req.params.id);
      if (idx === -1) {
        res.status(404).json({ error: 'Data karyawan tidak ditemukan.' });
        return;
      }
      const {
        tipe,
        noKartu,
        faskes,
        kelas,
        noKpj,
        program,
        tanggalDaftar,
      } = req.body as {
        tipe?: 'kesehatan' | 'ketenagakerjaan' | 'keduanya';
        noKartu?: string;
        faskes?: string;
        kelas?: 'Kelas 1' | 'Kelas 2' | 'Kelas 3';
        noKpj?: string;
        program?: string;
        tanggalDaftar?: string;
      };

      const emp = store.employees[idx];
      const regDate = tanggalDaftar || new Date().toISOString().slice(0, 10);

      if (tipe === 'kesehatan' || tipe === 'keduanya') {
        if (!noKartu?.trim() || !faskes?.trim()) {
          res.status(400).json({
            error:
              'Nomor kartu BPJS Kesehatan dan Faskes Tingkat 1 wajib diisi.',
          });
          return;
        }
        emp.bpjsKesehatan = {
          terdaftar: true,
          noKartu: noKartu.trim(),
          faskes: faskes.trim(),
          kelas: kelas || 'Kelas 1',
          tanggalDaftar: regDate,
        };
      }

      if (tipe === 'ketenagakerjaan' || tipe === 'keduanya') {
        if (!noKpj?.trim()) {
          res
            .status(400)
            .json({ error: 'Nomor KPJ BPJS Ketenagakerjaan wajib diisi.' });
          return;
        }
        emp.bpjsKetenagakerjaan = {
          terdaftar: true,
          noKpj: noKpj.trim(),
          program: (program || 'JKK, JKM, JHT, JP').trim(),
          tanggalDaftar: regDate,
        };
      }

      store.employees[idx] = emp;
      saveStore(store);
      res.json(emp);
    }
  );

  // HRD & Operator: Attendance
  app.post(
    '/api/attendance',
    requireAuth,
    requireRoles(UserRole.HRD, UserRole.OPERATOR),
    (req: AuthenticatedRequest, res) => {
      const body = req.body as Partial<AttendanceRecord>;
      const store = getStore();
      const emp = store.employees.find((e) => e.id === body.employeeId);
      if (!emp) {
        res.status(400).json({ error: 'Karyawan wajib dipilih.' });
        return;
      }
      const status = body.status || 'Hadir';
      const record: AttendanceRecord = {
        id: `ABS-${Date.now().toString().slice(-4)}`,
        tanggal: body.tanggal || new Date().toISOString().slice(0, 10),
        employeeId: emp.id,
        namaKaryawan: emp.nama,
        divisi: emp.divisi,
        status,
        jamMasuk: status === 'Hadir' ? body.jamMasuk || '08:00' : '-',
        keterangan:
          (body.keterangan || '').trim() ||
          (status === 'Hadir' ? 'Tepat waktu' : `Status ${status}`),
      };
      store.attendanceRecords.unshift(record);
      saveStore(store);
      res.status(201).json(record);
    }
  );

  // Leave Requests (HRD, Admin Operasional, Finance, Operator can submit; HRD & Operator can approve/reject)
  app.post(
    '/api/leaves',
    requireAuth,
    requireRoles(
      UserRole.HRD,
      UserRole.ADMIN_OPERASIONAL,
      UserRole.FINANCE,
      UserRole.OPERATOR
    ),
    (req: AuthenticatedRequest, res) => {
      const body = req.body as {
        employeeId?: string;
        namaKaryawan?: string;
        divisi?: string;
        emailKaryawan?: string;
        jenisCuti?: LeaveRequest['jenisCuti'];
        tanggalMulai?: string;
        tanggalSelesai?: string;
        alasan?: string;
        emailRecipient?: string;
      };

      if (!body.tanggalMulai || !body.tanggalSelesai || !body.alasan?.trim()) {
        res.status(400).json({
          error: 'Tanggal mulai, tanggal selesai, dan alasan cuti wajib diisi.',
        });
        return;
      }

      const store = getStore();
      const emp = store.employees.find((e) => e.id === body.employeeId);
      const start = new Date(body.tanggalMulai);
      const end = new Date(body.tanggalSelesai);
      const diffDays = Math.max(
        1,
        Math.round((end.getTime() - start.getTime()) / 86400000) + 1
      );
      const recipient =
        body.emailRecipient?.trim() ||
        store.sheetsConfig.hrdNotificationEmail ||
        'batangnaulidengganbt@gmail.com';

      const leave: LeaveRequest = {
        id: `CUTI-${Date.now().toString().slice(-4)}`,
        employeeId: emp?.id || body.employeeId || 'EXT',
        namaKaryawan:
          emp?.nama || body.namaKaryawan?.trim() || req.user!.displayName,
        divisi: emp?.divisi || body.divisi?.trim() || 'Operasional',
        emailKaryawan: emp?.email || body.emailKaryawan?.trim() || '-',
        jenisCuti: body.jenisCuti || 'Cuti Tahunan',
        tanggalMulai: body.tanggalMulai,
        tanggalSelesai: body.tanggalSelesai,
        jumlahHari: diffDays,
        alasan: body.alasan.trim(),
        status: 'Menunggu',
        createdAt: formatNow(),
        submittedBy: req.user!.displayName,
        emailNotificationStatus: 'Menunggu Pengiriman Gmail',
        emailRecipient: recipient,
      };

      store.leaveRequests.unshift(leave);
      store.emailLogs.unshift({
        id: `MAIL-${Date.now().toString().slice(-4)}`,
        leaveRequestId: leave.id,
        recipient,
        subject: `[Pengajuan Cuti Baru] ${leave.namaKaryawan} — ${leave.jenisCuti} (${leave.jumlahHari} Hari)`,
        sentAt: formatNow(),
        channel: 'Antrean Sistem',
        status: 'Menunggu',
      });
      saveStore(store);
      res.status(201).json(leave);
    }
  );

  app.patch(
    '/api/leaves/:id',
    requireAuth,
    requireRoles(UserRole.HRD, UserRole.OPERATOR),
    (req: AuthenticatedRequest, res) => {
      const store = getStore();
      const idx = store.leaveRequests.findIndex((l) => l.id === req.params.id);
      if (idx === -1) {
        res.status(404).json({ error: 'Pengajuan cuti tidak ditemukan.' });
        return;
      }
      const { status } = req.body as {
        status?: 'Menunggu' | 'Disetujui' | 'Ditolak';
      };
      if (
        status !== 'Menunggu' &&
        status !== 'Disetujui' &&
        status !== 'Ditolak'
      ) {
        res
          .status(400)
          .json({ error: 'Status cuti harus Menunggu, Disetujui, atau Ditolak.' });
        return;
      }
      const prevStatus = store.leaveRequests[idx].status;
      const l = store.leaveRequests[idx];
      store.leaveRequests[idx].status = status;
      if (status === 'Disetujui' && prevStatus !== 'Disetujui') {
        store.attendanceRecords.unshift({
          id: `ABS-${Date.now().toString().slice(-4)}`,
          tanggal: l.tanggalMulai,
          employeeId: l.employeeId,
          namaKaryawan: l.namaKaryawan,
          divisi: l.divisi,
          status:
            l.jenisCuti === 'Izin Khusus'
              ? 'Izin'
              : l.jenisCuti === 'Cuti Sakit'
              ? 'Sakit'
              : 'Cuti',
          jamMasuk: '-',
          keterangan: `${l.jenisCuti}: ${l.alasan}`,
        });
      } else if (status === 'Menunggu' && prevStatus === 'Disetujui') {
        const expectedKet = `${l.jenisCuti}: ${l.alasan}`;
        store.attendanceRecords = store.attendanceRecords.filter(
          (a) =>
            !(
              a.employeeId === l.employeeId &&
              a.tanggal === l.tanggalMulai &&
              a.keterangan === expectedKet
            )
        );
      }
      saveStore(store);
      res.json(store.leaveRequests[idx]);
    }
  );

  app.post(
    '/api/leaves/:id/email-sent',
    requireAuth,
    requireRoles(
      UserRole.HRD,
      UserRole.ADMIN_OPERASIONAL,
      UserRole.FINANCE,
      UserRole.OPERATOR
    ),
    (req: AuthenticatedRequest, res) => {
      const store = getStore();
      const leave = store.leaveRequests.find((l) => l.id === req.params.id);
      if (!leave) {
        res.status(404).json({ error: 'Pengajuan cuti tidak ditemukan.' });
        return;
      }
      const { recipient, channel } = req.body as {
        recipient?: string;
        channel?: 'Gmail API' | 'Apps Script Trigger';
      };
      leave.emailNotificationStatus = 'Terkirim';
      if (recipient?.trim()) {
        leave.emailRecipient = recipient.trim();
      }
      const logIdx = store.emailLogs.findIndex(
        (m) => m.leaveRequestId === leave.id
      );
      const updatedLog = {
        id:
          logIdx >= 0
            ? store.emailLogs[logIdx].id
            : `MAIL-${Date.now().toString().slice(-4)}`,
        leaveRequestId: leave.id,
        recipient: leave.emailRecipient,
        subject: `[Pengajuan Cuti Baru] ${leave.namaKaryawan} — ${leave.jenisCuti} (${leave.jumlahHari} Hari)`,
        sentAt: formatNow(),
        channel: channel || 'Gmail API',
        status: 'Terkirim' as const,
      };
      if (logIdx >= 0) {
        store.emailLogs[logIdx] = updatedLog;
      } else {
        store.emailLogs.unshift(updatedLog);
      }
      saveStore(store);
      res.json({ leave, emailLog: updatedLog });
    }
  );

  // Google Sheets & Drive config persistence
  app.post(
    '/api/sheets-config',
    requireAuth,
    requireRoles(
      UserRole.ADMIN_OPERASIONAL,
      UserRole.ADMIN_TIMBANGAN,
      UserRole.FINANCE,
      UserRole.HRD,
      UserRole.OPERATOR
    ),
    (req: AuthenticatedRequest, res) => {
      const {
        spreadsheetId,
        spreadsheetUrl,
        driveFolderId,
        driveFolderUrl,
        lastDriveBackupAt,
        lastDriveFileUrl,
        hrdNotificationEmail,
        lastSyncedAt,
      } = req.body as {
        spreadsheetId?: string;
        spreadsheetUrl?: string;
        driveFolderId?: string;
        driveFolderUrl?: string;
        lastDriveBackupAt?: string;
        lastDriveFileUrl?: string;
        hrdNotificationEmail?: string;
        lastSyncedAt?: string;
      };
      const store = getStore();
      store.sheetsConfig = {
        spreadsheetId:
          spreadsheetId !== undefined
            ? spreadsheetId.trim()
            : store.sheetsConfig.spreadsheetId,
        spreadsheetUrl:
          spreadsheetUrl !== undefined
            ? spreadsheetUrl.trim()
            : store.sheetsConfig.spreadsheetUrl,
        driveFolderId:
          driveFolderId !== undefined
            ? driveFolderId.trim()
            : store.sheetsConfig.driveFolderId,
        driveFolderUrl:
          driveFolderUrl !== undefined
            ? driveFolderUrl.trim()
            : store.sheetsConfig.driveFolderUrl,
        lastDriveBackupAt:
          lastDriveBackupAt !== undefined
            ? lastDriveBackupAt
            : store.sheetsConfig.lastDriveBackupAt,
        lastDriveFileUrl:
          lastDriveFileUrl !== undefined
            ? lastDriveFileUrl
            : store.sheetsConfig.lastDriveFileUrl,
        hrdNotificationEmail:
          hrdNotificationEmail !== undefined
            ? hrdNotificationEmail.trim()
            : store.sheetsConfig.hrdNotificationEmail,
        lastSyncedAt: lastSyncedAt || formatNow(),
        lastSyncedBy: req.user!.displayName,
      };
      saveStore(store);
      res.json(store.sheetsConfig);
    }
  );

  // Operator: Reset all store data & credentials back to clean initial state
  app.post(
    '/api/admin/reset-all',
    requireAuth,
    requireRoles(UserRole.OPERATOR),
    (_req: AuthenticatedRequest, res) => {
      const fresh = resetStoreToInitial();
      res.json({
        ok: true,
        requiresSetup: !isPortalInitialized(),
        companySettings: fresh.companySettings,
      });
    }
  );

  if (process.env.NODE_ENV === 'production') {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
