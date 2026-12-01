import React, { useMemo, useState } from 'react';
import {
  Camera,
  Check,
  CloudUpload,
  Download,
  FileDown,
  Mail,
  Plus,
  RotateCcw,
  Search,
  ShieldPlus,
  UserPlus,
  X,
} from 'lucide-react';
import { resizeImageFileToDataUrl } from '../lib/imageUtils';
import { buildHrdPdf } from '../lib/pdfExport';
import {
  AttendanceRecord,
  CompanySettings,
  EmailNotificationLog,
  Employee,
  LeaveRequest,
} from '../types';
import { AttendanceBreakdownChart, formatRupiah } from './ChartsPanel';
import { PrintActionControl } from './PrintActionControl';

export type HrdSubTab = 'attendance' | 'employees' | 'bpjs' | 'leaves';

interface HrdSectionProps {
  employees: Employee[];
  attendanceRecords: AttendanceRecord[];
  leaveRequests: LeaveRequest[];
  emailLogs: EmailNotificationLog[];
  companySettings: CompanySettings;
  hrdNotificationEmail: string;
  canEditHrd: boolean;
  canSubmitLeave: boolean;
  canSeeSalary: boolean;
  workspaceConnected: boolean;
  initialSubTab?: HrdSubTab;
  onAddEmployee: (
    payload: Omit<Employee, 'id' | 'bpjsKesehatan' | 'bpjsKetenagakerjaan'>
  ) => Promise<void>;
  onUpdateEmployee: (id: string, payload: Partial<Employee>) => Promise<void>;
  onRegisterBpjs: (
    employeeId: string,
    payload: {
      tipe: 'kesehatan' | 'ketenagakerjaan' | 'keduanya';
      noKartu?: string;
      faskes?: string;
      kelas?: 'Kelas 1' | 'Kelas 2' | 'Kelas 3';
      noKpj?: string;
      program?: string;
      tanggalDaftar?: string;
    }
  ) => Promise<void>;
  onAddAttendance: (payload: {
    employeeId: string;
    tanggal: string;
    status: AttendanceRecord['status'];
    jamMasuk: string;
    keterangan: string;
  }) => Promise<void>;
  onSubmitLeave: (payload: {
    employeeId: string;
    jenisCuti: LeaveRequest['jenisCuti'];
    tanggalMulai: string;
    tanggalSelesai: string;
    alasan: string;
    emailRecipient: string;
  }) => Promise<LeaveRequest>;
  onDecideLeave: (
    id: string,
    status: 'Menunggu' | 'Disetujui' | 'Ditolak'
  ) => Promise<void>;
  onRequestSendLeaveEmail: (leave: LeaveRequest) => void;
  onRequestSavePdfToDrive: (fileName: string, blob: Blob) => void;
  onConnectWorkspace: () => void;
}

function getInitials(name: string): string {
  return name
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() || '')
    .join('');
}

export const HrdSection: React.FC<HrdSectionProps> = ({
  employees,
  attendanceRecords,
  leaveRequests,
  emailLogs,
  companySettings,
  hrdNotificationEmail,
  canEditHrd,
  canSubmitLeave,
  canSeeSalary,
  workspaceConnected,
  initialSubTab = 'attendance',
  onAddEmployee,
  onUpdateEmployee,
  onRegisterBpjs,
  onAddAttendance,
  onSubmitLeave,
  onDecideLeave,
  onRequestSendLeaveEmail,
  onRequestSavePdfToDrive,
  onConnectWorkspace,
}) => {
  const [subTab, setSubTab] = useState<HrdSubTab>(initialSubTab);
  const [attendanceFilter, setAttendanceFilter] = useState<
    'Semua' | 'Tidak Hadir & Izin' | 'Hadir'
  >('Tidak Hadir & Izin');
  const [searchQuery, setSearchQuery] = useState('');
  const [divisionFilter, setDivisionFilter] = useState('Semua');

  // Modals
  const [empModalOpen, setEmpModalOpen] = useState(false);
  const [editingEmp, setEditingEmp] = useState<Employee | null>(null);
  const [attModalOpen, setAttModalOpen] = useState(false);
  const [bpjsTarget, setBpjsTarget] = useState<Employee | null>(null);
  const [leaveModalOpen, setLeaveModalOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [photoError, setPhotoError] = useState('');

  // Employee Form
  const [nik, setNik] = useState('');
  const [nama, setNama] = useState('');
  const [jabatan, setJabatan] = useState('');
  const [divisi, setDivisi] = useState('Operasional');
  const [email, setEmail] = useState('');
  const [noHp, setNoHp] = useState('');
  const [statusKerja, setStatusKerja] = useState<Employee['statusKerja']>('Kontrak');
  const [gajiPokok, setGajiPokok] = useState('5500000');
  const [pasFoto, setPasFoto] = useState('');

  // Attendance Form
  const [attEmpId, setAttEmpId] = useState(employees[0]?.id || '');
  const [attDate, setAttDate] = useState(new Date().toISOString().slice(0, 10));
  const [attStatus, setAttStatus] = useState<AttendanceRecord['status']>('Izin');
  const [attTime, setAttTime] = useState('08:00');
  const [attNote, setAttNote] = useState('');

  // BPJS Form
  const [bpjsType, setBpjsType] = useState<
    'kesehatan' | 'ketenagakerjaan' | 'keduanya'
  >('keduanya');
  const [noKartu, setNoKartu] = useState('');
  const [faskes, setFaskes] = useState('');
  const [kelas, setKelas] = useState<'Kelas 1' | 'Kelas 2' | 'Kelas 3'>('Kelas 1');
  const [noKpj, setNoKpj] = useState('');
  const [program, setProgram] = useState('JKK, JKM, JHT, JP');
  const [bpjsDate, setBpjsDate] = useState(new Date().toISOString().slice(0, 10));

  // Leave Form
  const [leaveEmpId, setLeaveEmpId] = useState(employees[0]?.id || '');
  const [jenisCuti, setJenisCuti] =
    useState<LeaveRequest['jenisCuti']>('Cuti Tahunan');
  const [tglMulai, setTglMulai] = useState(new Date().toISOString().slice(0, 10));
  const [tglSelesai, setTglSelesai] = useState(
    new Date().toISOString().slice(0, 10)
  );
  const [alasan, setAlasan] = useState('');
  const [emailRecipient, setEmailRecipient] = useState(hrdNotificationEmail);

  const divisions = useMemo(() => {
    const set = new Set(employees.map((e) => e.divisi).filter(Boolean));
    return ['Semua', ...Array.from(set)];
  }, [employees]);

  const metrics = useMemo(() => {
    const absentOrLeave = attendanceRecords.filter((r) => r.status !== 'Hadir');
    const present = attendanceRecords.filter((r) => r.status === 'Hadir');
    const bpjsKesReady = employees.filter((e) => e.bpjsKesehatan.terdaftar).length;
    const bpjsTkReady = employees.filter(
      (e) => e.bpjsKetenagakerjaan.terdaftar
    ).length;
    const pendingLeaves = leaveRequests.filter((l) => l.status === 'Menunggu').length;
    return {
      absentCount: absentOrLeave.length,
      presentCount: present.length,
      bpjsKesReady,
      bpjsTkReady,
      pendingLeaves,
    };
  }, [attendanceRecords, employees, leaveRequests]);

  const filteredAttendance = useMemo(() => {
    return attendanceRecords.filter((r) => {
      if (attendanceFilter === 'Tidak Hadir & Izin' && r.status === 'Hadir') {
        return false;
      }
      if (attendanceFilter === 'Hadir' && r.status !== 'Hadir') {
        return false;
      }
      if (divisionFilter !== 'Semua' && r.divisi !== divisionFilter) {
        return false;
      }
      const q = searchQuery.trim().toLowerCase();
      return (
        !q ||
        r.namaKaryawan.toLowerCase().includes(q) ||
        r.divisi.toLowerCase().includes(q) ||
        r.status.toLowerCase().includes(q)
      );
    });
  }, [attendanceRecords, attendanceFilter, divisionFilter, searchQuery]);

  const filteredEmployees = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return employees.filter((e) => {
      if (divisionFilter !== 'Semua' && e.divisi !== divisionFilter) {
        return false;
      }
      return (
        !q ||
        e.nama.toLowerCase().includes(q) ||
        e.nik.toLowerCase().includes(q) ||
        e.divisi.toLowerCase().includes(q) ||
        e.jabatan.toLowerCase().includes(q) ||
        e.email.toLowerCase().includes(q) ||
        e.statusKerja.toLowerCase().includes(q)
      );
    });
  }, [employees, divisionFilter, searchQuery]);

  const openAddEmployeeModal = () => {
    setEditingEmp(null);
    setNik('');
    setNama('');
    setJabatan('');
    setDivisi('Operasional');
    setEmail('');
    setNoHp('');
    setStatusKerja('Kontrak');
    setGajiPokok('5500000');
    setPasFoto('');
    setPhotoError('');
    setEmpModalOpen(true);
  };

  const openEditEmployeeModal = (emp: Employee) => {
    setEditingEmp(emp);
    setNik(emp.nik);
    setNama(emp.nama);
    setJabatan(emp.jabatan);
    setDivisi(emp.divisi);
    setEmail(emp.email);
    setNoHp(emp.noHp);
    setStatusKerja(emp.statusKerja);
    setGajiPokok(String(emp.gajiPokok));
    setPasFoto(emp.pasFoto || '');
    setPhotoError('');
    setEmpModalOpen(true);
  };

  const handlePasFotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setPhotoError('');
    try {
      const dataUrl = await resizeImageFileToDataUrl(
        file,
        240,
        300,
        'image/jpeg',
        0.85
      );
      setPasFoto(dataUrl);
    } catch (err) {
      setPhotoError(
        err instanceof Error ? err.message : 'Gagal memproses pas foto.'
      );
    }
  };

  const openBpjsRegistration = (emp: Employee) => {
    setBpjsTarget(emp);
    if (!emp.bpjsKesehatan.terdaftar && !emp.bpjsKetenagakerjaan.terdaftar) {
      setBpjsType('keduanya');
    } else if (!emp.bpjsKesehatan.terdaftar) {
      setBpjsType('kesehatan');
    } else {
      setBpjsType('ketenagakerjaan');
    }
    setNoKartu(emp.bpjsKesehatan.noKartu || '');
    setFaskes(emp.bpjsKesehatan.faskes || 'Klinik Pratama Medika');
    setKelas(
      emp.bpjsKesehatan.kelas === '-' ? 'Kelas 1' : emp.bpjsKesehatan.kelas
    );
    setNoKpj(emp.bpjsKetenagakerjaan.noKpj || '');
    setProgram(emp.bpjsKetenagakerjaan.program || 'JKK, JKM, JHT, JP');
    setBpjsDate(new Date().toISOString().slice(0, 10));
  };

  const handleExportBpjsCsv = () => {
    const header = [
      'NIK',
      'Nama',
      'Divisi',
      'Jabatan',
      'BPJS Kesehatan',
      'No Kartu BPJS Kesehatan',
      'Faskes Tk 1',
      'Kelas',
      'BPJS Ketenagakerjaan',
      'No KPJ',
      'Program',
    ];
    const rows = filteredEmployees.map((e) => [
      e.nik,
      e.nama,
      e.divisi,
      e.jabatan,
      e.bpjsKesehatan.terdaftar ? 'Terdaftar' : 'Belum',
      e.bpjsKesehatan.noKartu || '-',
      e.bpjsKesehatan.faskes || '-',
      e.bpjsKesehatan.kelas,
      e.bpjsKetenagakerjaan.terdaftar ? 'Terdaftar' : 'Belum',
      e.bpjsKetenagakerjaan.noKpj || '-',
      e.bpjsKetenagakerjaan.program || '-',
    ]);
    const csv = [header, ...rows]
      .map((row) => row.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(','))
      .join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `rekap-bpjs-karyawan-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleExportHrdPdf = () => {
    const { doc, fileName } = buildHrdPdf(
      companySettings,
      filteredEmployees,
      filteredAttendance
    );
    doc.save(fileName);
  };

  const handleSaveHrdPdfToDrive = () => {
    const { fileName, blob } = buildHrdPdf(
      companySettings,
      filteredEmployees,
      filteredAttendance
    );
    onRequestSavePdfToDrive(fileName, blob);
  };

  const handleEmployeeFormSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!nik.trim() || !nama.trim()) return;
    setSubmitting(true);
    try {
      if (editingEmp) {
        await onUpdateEmployee(editingEmp.id, {
          nik: nik.trim(),
          nama: nama.trim(),
          jabatan: jabatan.trim(),
          divisi: divisi.trim(),
          email: email.trim(),
          noHp: noHp.trim(),
          statusKerja,
          gajiPokok: Number(gajiPokok) || 5000000,
          pasFoto,
        });
      } else {
        await onAddEmployee({
          nik: nik.trim(),
          nama: nama.trim(),
          jabatan: jabatan.trim(),
          divisi: divisi.trim(),
          email: email.trim(),
          noHp: noHp.trim(),
          statusKerja,
          gajiPokok: Number(gajiPokok) || 5000000,
          pasFoto,
        });
      }
      setEmpModalOpen(false);
    } finally {
      setSubmitting(false);
    }
  };

  const handleAddAttendanceSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!attEmpId) return;
    setSubmitting(true);
    try {
      await onAddAttendance({
        employeeId: attEmpId,
        tanggal: attDate,
        status: attStatus,
        jamMasuk: attStatus === 'Hadir' ? attTime : '-',
        keterangan: attNote.trim(),
      });
      setAttModalOpen(false);
      setAttNote('');
    } finally {
      setSubmitting(false);
    }
  };

  const handleBpjsSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!bpjsTarget) return;
    setSubmitting(true);
    try {
      await onRegisterBpjs(bpjsTarget.id, {
        tipe: bpjsType,
        noKartu,
        faskes,
        kelas,
        noKpj,
        program,
        tanggalDaftar: bpjsDate,
      });
      setBpjsTarget(null);
    } finally {
      setSubmitting(false);
    }
  };

  const handleLeaveSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!alasan.trim()) return;
    setSubmitting(true);
    try {
      const created = await onSubmitLeave({
        employeeId: leaveEmpId || employees[0]?.id || '',
        jenisCuti,
        tanggalMulai: tglMulai,
        tanggalSelesai: tglSelesai,
        alasan: alasan.trim(),
        emailRecipient: emailRecipient.trim() || hrdNotificationEmail,
      });
      setLeaveModalOpen(false);
      setAlasan('');
      onRequestSendLeaveEmail(created);
    } finally {
      setSubmitting(false);
    }
  };

  const attendanceStatusColor = (s: AttendanceRecord['status']) => {
    switch (s) {
      case 'Hadir':
        return 'text-emerald-700';
      case 'Izin':
        return 'text-amber-700';
      case 'Sakit':
        return 'text-blue-700';
      case 'Cuti':
        return 'text-slate-700';
      case 'Alpa':
        return 'text-red-700';
    }
  };

  return (
    <div className="space-y-6">
      {/* HRD KPI Strip */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <div className="rounded-lg border border-slate-200 bg-white p-4">
          <div className="text-xs font-medium text-slate-500">
            Tidak Hadir / Izin / Sakit
          </div>
          <div className="font-mono-tabular mt-1.5 text-2xl font-bold text-red-700">
            {metrics.absentCount}
          </div>
        </div>
        <div className="rounded-lg border border-slate-200 bg-white p-4">
          <div className="text-xs font-medium text-slate-500">
            Total Karyawan Aktif
          </div>
          <div className="font-mono-tabular mt-1.5 text-2xl font-bold text-slate-900">
            {employees.length}
          </div>
        </div>
        <div className="rounded-lg border border-slate-200 bg-white p-4">
          <div className="text-xs font-medium text-slate-500">
            Terdaftar BPJS Kes / TK
          </div>
          <div className="font-mono-tabular mt-1.5 text-2xl font-bold text-emerald-700">
            {metrics.bpjsKesReady} / {metrics.bpjsTkReady}
          </div>
        </div>
        <div className="rounded-lg border border-slate-200 bg-white p-4">
          <div className="text-xs font-medium text-slate-500">
            Pengajuan Cuti Menunggu
          </div>
          <div className="font-mono-tabular mt-1.5 text-2xl font-bold text-amber-700">
            {metrics.pendingLeaves}
          </div>
        </div>
      </div>

      {/* Sub-navigation & Employee Search Bar */}
      <div className="no-print flex flex-col gap-3 rounded-lg border border-slate-200 bg-white p-3 xl:flex-row xl:items-center xl:justify-between">
        <div className="flex flex-wrap items-center gap-1 rounded-md bg-slate-100 p-1">
          <button
            type="button"
            onClick={() => setSubTab('attendance')}
            className={`rounded px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
              subTab === 'attendance'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Absensi & Tidak Hadir / Izin
          </button>
          <button
            type="button"
            onClick={() => setSubTab('employees')}
            className={`rounded px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
              subTab === 'employees'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Data & Pas Foto Karyawan ({employees.length})
          </button>
          <button
            type="button"
            onClick={() => setSubTab('bpjs')}
            className={`rounded px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
              subTab === 'bpjs'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Registrasi BPJS Kes & TK
          </button>
          <button
            type="button"
            onClick={() => setSubTab('leaves')}
            className={`rounded px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
              subTab === 'leaves'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Pengajuan Cuti & Email ({leaveRequests.length})
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={divisionFilter}
            onChange={(e) => setDivisionFilter(e.target.value)}
            aria-label="Filter divisi karyawan"
            className="rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-700 focus:border-blue-700 focus:outline-none"
          >
            {divisions.map((d) => (
              <option key={d} value={d}>
                {d === 'Semua' ? 'Semua Divisi' : d}
              </option>
            ))}
          </select>

          <div className="relative w-full sm:w-64">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Cari NIK, nama, jabatan, divisi..."
              className="w-full rounded-md border border-slate-200 bg-white py-1.5 pl-8 pr-7 text-xs text-slate-900 placeholder:text-slate-400 focus:border-blue-700 focus:outline-none"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
                aria-label="Hapus pencarian"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        </div>
      </div>

      {/* TAB 1: ABSENSI & TIDAK HADIR / IZIN */}
      {subTab === 'attendance' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="print-hide-continuous lg:col-span-4">
            <AttendanceBreakdownChart records={attendanceRecords} />
          </div>

          <div className="rounded-lg border border-slate-200 bg-white lg:col-span-8">
            <div className="flex flex-col gap-3 border-b border-slate-200 p-4 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h3 className="text-sm font-semibold text-slate-900">
                  Daftar Kehadiran & Karyawan Tidak Hadir / Izin
                </h3>
                <p className="text-xs text-slate-500">
                  Menampilkan rekap kehadiran harian termasuk status Izin, Sakit, Cuti, dan Alpa.
                </p>
              </div>
              <div className="no-print flex flex-wrap items-center gap-2 shrink-0">
                <PrintActionControl recommendedMode="a4-portrait" />
                <button
                  type="button"
                  onClick={handleExportHrdPdf}
                  className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
                >
                  <FileDown className="h-3.5 w-3.5" />
                  Ekspor PDF
                </button>
                {canEditHrd && (
                  <button
                    type="button"
                    onClick={() => {
                      setAttEmpId(employees[0]?.id || '');
                      setAttModalOpen(true);
                    }}
                    className="inline-flex items-center gap-1.5 rounded-md px-3.5 py-2 text-xs font-medium text-white hover:opacity-90 whitespace-nowrap"
                    style={{ backgroundColor: companySettings.primaryColor }}
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Catat Absensi / Izin
                  </button>
                )}
              </div>
            </div>

            <div className="flex items-center gap-1 border-b border-slate-100 px-4 py-2.5">
              {(['Tidak Hadir & Izin', 'Semua', 'Hadir'] as const).map((f) => (
                <button
                  key={f}
                  type="button"
                  onClick={() => setAttendanceFilter(f)}
                  className={`rounded px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                    attendanceFilter === f
                      ? 'bg-slate-900 text-white'
                      : 'text-slate-600 hover:bg-slate-100'
                  }`}
                >
                  {f}
                </button>
              ))}
            </div>

            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-slate-600">
                    <th className="px-4 py-2.5 font-semibold">Tanggal</th>
                    <th className="px-4 py-2.5 font-semibold">Karyawan</th>
                    <th className="px-4 py-2.5 font-semibold">Status</th>
                    <th className="px-4 py-2.5 font-semibold">Jam Masuk</th>
                    <th className="px-4 py-2.5 font-semibold">Keterangan</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredAttendance.length === 0 ? (
                    <tr>
                      <td
                        colSpan={5}
                        className="px-4 py-8 text-center text-xs text-slate-500"
                      >
                        Tidak ada catatan kehadiran untuk filter ini.
                      </td>
                    </tr>
                  ) : (
                    filteredAttendance.map((rec) => (
                      <tr key={rec.id} className="hover:bg-slate-50/70">
                        <td className="font-mono-tabular px-4 py-3 text-slate-600">
                          {rec.tanggal}
                        </td>
                        <td className="px-4 py-3">
                          <div className="font-medium text-slate-900">
                            {rec.namaKaryawan}
                          </div>
                          <div className="text-[11px] text-slate-500">
                            {rec.divisi}
                          </div>
                        </td>
                        <td className="px-4 py-3">
                          <span
                            className={`font-semibold ${attendanceStatusColor(
                              rec.status
                            )}`}
                          >
                            {rec.status}
                          </span>
                        </td>
                        <td className="font-mono-tabular px-4 py-3 text-slate-700">
                          {rec.jamMasuk}
                        </td>
                        <td className="px-4 py-3 text-slate-600">
                          {rec.keterangan}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: DATA & PAS FOTO KARYAWAN */}
      {subTab === 'employees' && (
        <div className="rounded-lg border border-slate-200 bg-white">
          <div className="flex flex-col gap-3 border-b border-slate-200 p-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h3 className="text-sm font-semibold text-slate-900">
                Direktori & Pas Foto Karyawan ({filteredEmployees.length} ditampilkan)
              </h3>
              <p className="text-xs text-slate-500">
                Cari karyawan berdasarkan NIK, nama, jabatan, atau divisi serta kelola pas foto resmi karyawan.
              </p>
            </div>
            <div className="no-print flex flex-wrap items-center gap-2 shrink-0">
              <PrintActionControl recommendedMode="a4-landscape" />
              <button
                type="button"
                onClick={handleExportHrdPdf}
                className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
              >
                <FileDown className="h-3.5 w-3.5" />
                Ekspor PDF
              </button>
              {workspaceConnected && (
                <button
                  type="button"
                  onClick={handleSaveHrdPdfToDrive}
                  className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
                >
                  <CloudUpload className="h-3.5 w-3.5" />
                  Simpan PDF ke Drive
                </button>
              )}
              {canEditHrd && (
                <button
                  type="button"
                  onClick={openAddEmployeeModal}
                  className="inline-flex items-center gap-1.5 rounded-md px-3.5 py-2 text-xs font-medium text-white hover:opacity-90 whitespace-nowrap"
                  style={{ backgroundColor: companySettings.primaryColor }}
                >
                  <UserPlus className="h-3.5 w-3.5" />
                  Tambah Karyawan
                </button>
              )}
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-slate-600">
                  <th className="px-4 py-2.5 font-semibold">Pas Foto</th>
                  <th className="px-4 py-2.5 font-semibold">NIK & Nama</th>
                  <th className="px-4 py-2.5 font-semibold">Jabatan / Divisi</th>
                  <th className="px-4 py-2.5 font-semibold">Kontak</th>
                  <th className="px-4 py-2.5 font-semibold">Status Kerja</th>
                  {canSeeSalary && (
                    <th className="px-4 py-2.5 text-right font-semibold">
                      Gaji Pokok
                    </th>
                  )}
                  <th className="px-4 py-2.5 font-semibold">Kepesertaan BPJS</th>
                  {canEditHrd && (
                    <th className="px-4 py-2.5 text-right font-semibold">Aksi</th>
                  )}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredEmployees.length === 0 ? (
                  <tr>
                    <td
                      colSpan={canEditHrd ? 8 : 7}
                      className="px-4 py-8 text-center text-xs text-slate-500"
                    >
                      Tidak ada karyawan yang cocok dengan kata kunci pencarian.
                    </td>
                  </tr>
                ) : (
                  filteredEmployees.map((emp) => (
                    <tr key={emp.id} className="hover:bg-slate-50/70">
                      <td className="px-4 py-3">
                        <div className="flex h-14 w-11 items-center justify-center overflow-hidden rounded border border-slate-200 bg-slate-100 text-xs font-semibold text-slate-600">
                          {emp.pasFoto ? (
                            <img
                              src={emp.pasFoto}
                              alt={`Pas foto ${emp.nama}`}
                              referrerPolicy="no-referrer"
                              className="h-full w-full object-cover"
                            />
                          ) : (
                            <span>{getInitials(emp.nama)}</span>
                          )}
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <div className="font-medium text-slate-900">
                          {emp.nama}
                        </div>
                        <div className="font-mono-tabular text-[11px] text-slate-500">
                          NIK {emp.nik}
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <div className="text-slate-800">{emp.jabatan}</div>
                        <div className="text-[11px] text-slate-500">
                          {emp.divisi}
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <div className="text-slate-700">{emp.email || '-'}</div>
                        <div className="font-mono-tabular text-[11px] text-slate-500">
                          {emp.noHp || '-'}
                        </div>
                      </td>
                      <td className="px-4 py-3 font-medium text-slate-700">
                        {emp.statusKerja}
                      </td>
                      {canSeeSalary && (
                        <td className="font-mono-tabular px-4 py-3 text-right font-medium text-slate-900">
                          {formatRupiah(emp.gajiPokok)}
                        </td>
                      )}
                      <td className="px-4 py-3 text-[11px]">
                        <div
                          className={
                            emp.bpjsKesehatan.terdaftar
                              ? 'font-medium text-emerald-700'
                              : 'font-medium text-red-700'
                          }
                        >
                          Kesehatan:{' '}
                          {emp.bpjsKesehatan.terdaftar ? 'Terdaftar' : 'Belum'}
                        </div>
                        <div
                          className={
                            emp.bpjsKetenagakerjaan.terdaftar
                              ? 'font-medium text-emerald-700'
                              : 'font-medium text-red-700'
                          }
                        >
                          Ketenagakerjaan:{' '}
                          {emp.bpjsKetenagakerjaan.terdaftar
                            ? 'Terdaftar'
                            : 'Belum'}
                        </div>
                      </td>
                      {canEditHrd && (
                        <td className="px-4 py-3 text-right">
                          <button
                            type="button"
                            onClick={() => openEditEmployeeModal(emp)}
                            className="inline-flex items-center gap-1 rounded border border-slate-300 bg-white px-2.5 py-1.5 text-[11px] font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
                          >
                            <Camera className="h-3 w-3" />
                            Edit / Pas Foto
                          </button>
                        </td>
                      )}
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 3: REGISTRASI BPJS KESEHATAN & KETENAGAKERJAAN */}
      {subTab === 'bpjs' && (
        <div className="rounded-lg border border-slate-200 bg-white">
          <div className="flex flex-col gap-3 border-b border-slate-200 p-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h3 className="text-sm font-semibold text-slate-900">
                Menu Registrasi BPJS Kesehatan & BPJS Ketenagakerjaan
              </h3>
              <p className="text-xs text-slate-500">
                Kelola pendaftaran peserta baru BPJS Kesehatan (Faskes & Kelas) dan BPJS Ketenagakerjaan (KPJ & Program JKK/JKM/JHT/JP).
              </p>
            </div>
            <div className="no-print flex flex-wrap items-center gap-2 shrink-0">
              <PrintActionControl recommendedMode="a4-landscape" />
              <button
                type="button"
                onClick={handleExportHrdPdf}
                className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
              >
                <FileDown className="h-3.5 w-3.5" />
                Ekspor PDF
              </button>
              <button
                type="button"
                onClick={handleExportBpjsCsv}
                className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
              >
                <Download className="h-3.5 w-3.5" />
                Ekspor CSV
              </button>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-slate-600">
                  <th className="px-4 py-2.5 font-semibold">Karyawan</th>
                  <th className="px-4 py-2.5 font-semibold">BPJS Kesehatan</th>
                  <th className="px-4 py-2.5 font-semibold">
                    BPJS Ketenagakerjaan
                  </th>
                  {canEditHrd && (
                    <th className="px-4 py-2.5 text-right font-semibold">
                      Registrasi
                    </th>
                  )}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredEmployees.map((emp) => {
                  const needsBpjs =
                    !emp.bpjsKesehatan.terdaftar ||
                    !emp.bpjsKetenagakerjaan.terdaftar;
                  return (
                    <tr key={emp.id} className="hover:bg-slate-50/70">
                      <td className="px-4 py-3 align-top">
                        <div className="flex items-center gap-3">
                          <div className="flex h-10 w-8 shrink-0 items-center justify-center overflow-hidden rounded border border-slate-200 bg-slate-100 text-[10px] font-semibold text-slate-600">
                            {emp.pasFoto ? (
                              <img
                                src={emp.pasFoto}
                                alt={emp.nama}
                                referrerPolicy="no-referrer"
                                className="h-full w-full object-cover"
                              />
                            ) : (
                              <span>{getInitials(emp.nama)}</span>
                            )}
                          </div>
                          <div>
                            <div className="font-medium text-slate-900">
                              {emp.nama}
                            </div>
                            <div className="text-[11px] text-slate-500">
                              <span className="font-mono-tabular">
                                {emp.nik}
                              </span>{' '}
                              · {emp.divisi}
                            </div>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3 align-top">
                        {emp.bpjsKesehatan.terdaftar ? (
                          <div>
                            <div className="font-semibold text-emerald-700">
                              Terdaftar ({emp.bpjsKesehatan.kelas})
                            </div>
                            <div className="font-mono-tabular text-[11px] text-slate-600">
                              No. {emp.bpjsKesehatan.noKartu}
                            </div>
                            <div className="text-[11px] text-slate-500">
                              Faskes: {emp.bpjsKesehatan.faskes}
                            </div>
                          </div>
                        ) : (
                          <span className="font-semibold text-red-700">
                            Belum Terdaftar
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3 align-top">
                        {emp.bpjsKetenagakerjaan.terdaftar ? (
                          <div>
                            <div className="font-semibold text-emerald-700">
                              Terdaftar
                            </div>
                            <div className="font-mono-tabular text-[11px] text-slate-600">
                              KPJ {emp.bpjsKetenagakerjaan.noKpj}
                            </div>
                            <div className="text-[11px] text-slate-500">
                              {emp.bpjsKetenagakerjaan.program}
                            </div>
                          </div>
                        ) : (
                          <span className="font-semibold text-red-700">
                            Belum Terdaftar
                          </span>
                        )}
                      </td>
                      {canEditHrd && (
                        <td className="px-4 py-3 text-right align-top">
                          <button
                            type="button"
                            onClick={() => openBpjsRegistration(emp)}
                            className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium whitespace-nowrap ${
                              needsBpjs
                                ? 'text-white hover:opacity-90'
                                : 'border border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
                            }`}
                            style={
                              needsBpjs
                                ? { backgroundColor: companySettings.primaryColor }
                                : undefined
                            }
                          >
                            <ShieldPlus className="h-3.5 w-3.5" />
                            {needsBpjs ? 'Daftarkan BPJS' : 'Perbarui BPJS'}
                          </button>
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 4: PENGAJUAN CUTI & NOTIFIKASI EMAIL OTOMATIS */}
      {subTab === 'leaves' && (
        <div className="space-y-6">
          <div className="rounded-lg border border-slate-200 bg-white">
            <div className="flex flex-col gap-3 border-b border-slate-200 p-4 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h3 className="text-sm font-semibold text-slate-900">
                  Pengajuan Cuti & Notifikasi Email Otomatis
                </h3>
                <p className="text-xs text-slate-500">
                  Setiap pengajuan cuti yang masuk akan memicu notifikasi email otomatis ke penerima HRD ({hrdNotificationEmail}) melalui Gmail / Apps Script.
                </p>
              </div>
              <div className="no-print flex flex-wrap items-center gap-2">
                <PrintActionControl recommendedMode="a4-portrait" />
                {!workspaceConnected && (
                  <button
                    type="button"
                    onClick={onConnectWorkspace}
                    className="rounded-md border border-blue-200 bg-blue-50 px-3 py-2 text-xs font-medium text-blue-700 hover:bg-blue-100 whitespace-nowrap"
                  >
                    Hubungkan Gmail untuk Kirim Email Langsung
                  </button>
                )}
                {canSubmitLeave && (
                  <button
                    type="button"
                    onClick={() => {
                      setLeaveEmpId(employees[0]?.id || '');
                      setEmailRecipient(hrdNotificationEmail);
                      setLeaveModalOpen(true);
                    }}
                    className="inline-flex items-center gap-1.5 rounded-md px-3.5 py-2 text-xs font-medium text-white hover:opacity-90 whitespace-nowrap"
                    style={{ backgroundColor: companySettings.primaryColor }}
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Ajukan Cuti Baru
                  </button>
                )}
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-slate-600">
                    <th className="px-4 py-2.5 font-semibold">Karyawan & Jenis</th>
                    <th className="px-4 py-2.5 font-semibold">Periode Cuti</th>
                    <th className="px-4 py-2.5 font-semibold">Alasan</th>
                    <th className="px-4 py-2.5 font-semibold">Notifikasi Email</th>
                    <th className="px-4 py-2.5 font-semibold">Status</th>
                    {canEditHrd && (
                      <th className="px-4 py-2.5 text-right font-semibold">
                        Keputusan HRD
                      </th>
                    )}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {leaveRequests.map((leave) => (
                    <tr key={leave.id} className="hover:bg-slate-50/70">
                      <td className="px-4 py-3 align-top">
                        <div className="font-medium text-slate-900">
                          {leave.namaKaryawan}
                        </div>
                        <div className="text-[11px] text-slate-500">
                          {leave.jenisCuti} · {leave.divisi}
                        </div>
                      </td>
                      <td className="font-mono-tabular px-4 py-3 align-top text-slate-700">
                        <div>
                          {leave.tanggalMulai} s/d {leave.tanggalSelesai}
                        </div>
                        <div className="text-[11px] text-slate-500">
                          {leave.jumlahHari} hari kerja
                        </div>
                      </td>
                      <td className="max-w-xs px-4 py-3 align-top text-slate-600">
                        {leave.alasan}
                      </td>
                      <td className="px-4 py-3 align-top">
                        <div
                          className={`font-medium ${
                            leave.emailNotificationStatus === 'Terkirim'
                              ? 'text-emerald-700'
                              : 'text-amber-700'
                          }`}
                        >
                          {leave.emailNotificationStatus}
                        </div>
                        <div className="text-[11px] text-slate-500">
                          Ke: {leave.emailRecipient}
                        </div>
                        {leave.emailNotificationStatus !== 'Terkirim' &&
                          canSubmitLeave && (
                            <button
                              type="button"
                              onClick={() => onRequestSendLeaveEmail(leave)}
                              className="mt-1 inline-flex items-center gap-1 text-[11px] font-medium text-blue-700 hover:underline"
                            >
                              <Mail className="h-3 w-3" />
                              Kirim Notifikasi Gmail
                            </button>
                          )}
                      </td>
                      <td className="px-4 py-3 align-top">
                        <span
                          className={`font-semibold ${
                            leave.status === 'Disetujui'
                              ? 'text-emerald-700'
                              : leave.status === 'Ditolak'
                              ? 'text-red-700'
                              : 'text-amber-700'
                          }`}
                        >
                          {leave.status}
                        </span>
                      </td>
                      {canEditHrd && (
                        <td className="px-4 py-3 text-right align-top">
                          {leave.status === 'Menunggu' ? (
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() =>
                                  onDecideLeave(leave.id, 'Disetujui')
                                }
                                className="inline-flex items-center gap-1 rounded border border-emerald-200 bg-emerald-50 px-2 py-1 text-[11px] font-medium text-emerald-700 hover:bg-emerald-100"
                              >
                                <Check className="h-3 w-3" />
                                Setujui
                              </button>
                              <button
                                type="button"
                                onClick={() => onDecideLeave(leave.id, 'Ditolak')}
                                className="inline-flex items-center gap-1 rounded border border-red-200 bg-red-50 px-2 py-1 text-[11px] font-medium text-red-700 hover:bg-red-100"
                              >
                                <X className="h-3 w-3" />
                                Tolak
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => onDecideLeave(leave.id, 'Menunggu')}
                              className="inline-flex items-center gap-1 rounded border border-stone-300 bg-white px-2.5 py-1 text-[11px] font-medium text-stone-700 hover:bg-stone-50 whitespace-nowrap"
                              title="Kembalikan pengajuan cuti ke status Menunggu"
                            >
                              <RotateCcw className="h-3 w-3" />
                              Kembalikan
                            </button>
                          )}
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="rounded-lg border border-slate-200 bg-white">
            <div className="border-b border-slate-200 px-4 py-3">
              <h4 className="text-xs font-semibold text-slate-900">
                Riwayat Pengiriman Notifikasi Email Cuti
              </h4>
            </div>
            <div className="divide-y divide-slate-100">
              {emailLogs.length === 0 ? (
                <div className="px-4 py-6 text-center text-xs text-slate-500">
                  Belum ada riwayat email notifikasi.
                </div>
              ) : (
                emailLogs.map((log) => (
                  <div
                    key={log.id}
                    className="flex flex-col justify-between gap-2 px-4 py-3 text-xs sm:flex-row sm:items-center"
                  >
                    <div>
                      <div className="font-medium text-slate-900">
                        {log.subject}
                      </div>
                      <div className="text-[11px] text-slate-500">
                        Penerima: {log.recipient} · Kanal: {log.channel} ·{' '}
                        <span className="font-mono-tabular">{log.sentAt}</span>
                      </div>
                    </div>
                    <span
                      className={`font-semibold whitespace-nowrap ${
                        log.status === 'Terkirim'
                          ? 'text-emerald-700'
                          : 'text-amber-700'
                      }`}
                    >
                      {log.status}
                    </span>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* MODAL: TAMBAH / EDIT KARYAWAN & PAS FOTO */}
      {empModalOpen && canEditHrd && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-lg rounded-lg border border-slate-200 bg-white p-6 shadow-lg">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-base font-semibold text-slate-900">
                {editingEmp
                  ? `Edit Data & Pas Foto (${editingEmp.nama})`
                  : 'Tambah Data Karyawan Baru'}
              </h3>
              <button
                type="button"
                onClick={() => setEmpModalOpen(false)}
                className="rounded p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form
              onSubmit={handleEmployeeFormSubmit}
              className="mt-4 space-y-3 text-xs"
            >
              {/* Pas Foto Upload */}
              <div className="flex items-center gap-4 rounded-md border border-slate-200 bg-slate-50 p-3">
                <div className="flex h-20 w-16 shrink-0 items-center justify-center overflow-hidden rounded border border-slate-300 bg-white text-xs font-semibold text-slate-500">
                  {pasFoto ? (
                    <img
                      src={pasFoto}
                      alt="Preview pas foto karyawan"
                      referrerPolicy="no-referrer"
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <span>3x4</span>
                  )}
                </div>
                <div className="space-y-1.5">
                  <div className="font-semibold text-slate-800">
                    Pas Foto Karyawan
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <label className="inline-flex cursor-pointer items-center gap-1.5 rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50">
                      <Camera className="h-3.5 w-3.5" />
                      Pilih Pas Foto
                      <input
                        type="file"
                        accept="image/png,image/jpeg,image/webp"
                        onChange={handlePasFotoUpload}
                        className="hidden"
                      />
                    </label>
                    {pasFoto && (
                      <button
                        type="button"
                        onClick={() => setPasFoto('')}
                        className="rounded border border-red-200 bg-white px-2.5 py-1.5 text-xs font-medium text-red-700 hover:bg-red-50"
                      >
                        Hapus Foto
                      </button>
                    )}
                  </div>
                  {photoError && (
                    <p className="text-[11px] font-medium text-red-600">
                      {photoError}
                    </p>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block font-semibold text-slate-700">
                    NIK
                  </label>
                  <input
                    type="text"
                    required
                    value={nik}
                    onChange={(e) => setNik(e.target.value)}
                    placeholder="202601021"
                    className="font-mono-tabular w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-semibold text-slate-700">
                    Nama Lengkap
                  </label>
                  <input
                    type="text"
                    required
                    value={nama}
                    onChange={(e) => setNama(e.target.value)}
                    className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block font-semibold text-slate-700">
                    Jabatan
                  </label>
                  <input
                    type="text"
                    required
                    value={jabatan}
                    onChange={(e) => setJabatan(e.target.value)}
                    className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-semibold text-slate-700">
                    Divisi
                  </label>
                  <input
                    type="text"
                    required
                    value={divisi}
                    onChange={(e) => setDivisi(e.target.value)}
                    className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block font-semibold text-slate-700">
                    Email
                  </label>
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-semibold text-slate-700">
                    No. HP
                  </label>
                  <input
                    type="text"
                    value={noHp}
                    onChange={(e) => setNoHp(e.target.value)}
                    className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block font-semibold text-slate-700">
                    Status Kerja
                  </label>
                  <select
                    value={statusKerja}
                    onChange={(e) =>
                      setStatusKerja(e.target.value as Employee['statusKerja'])
                    }
                    className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm"
                  >
                    <option value="Tetap">Tetap</option>
                    <option value="Kontrak">Kontrak</option>
                    <option value="Probation">Probation</option>
                  </select>
                </div>
                <div>
                  <label className="mb-1 block font-semibold text-slate-700">
                    Gaji Pokok (Rp)
                  </label>
                  <input
                    type="number"
                    min="0"
                    value={gajiPokok}
                    onChange={(e) => setGajiPokok(e.target.value)}
                    className="font-mono-tabular w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setEmpModalOpen(false)}
                  className="rounded-md border border-slate-300 px-4 py-2 text-xs font-medium text-slate-700"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="rounded-md px-4 py-2 text-xs font-medium text-white hover:opacity-90"
                  style={{ backgroundColor: companySettings.primaryColor }}
                >
                  {submitting ? 'Menyimpan...' : 'Simpan Karyawan'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: CATAT ABSENSI / IZIN */}
      {attModalOpen && canEditHrd && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md rounded-lg border border-slate-200 bg-white p-6 shadow-lg">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-base font-semibold text-slate-900">
                Catat Kehadiran / Izin Karyawan
              </h3>
              <button
                type="button"
                onClick={() => setAttModalOpen(false)}
                className="rounded p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form
              onSubmit={handleAddAttendanceSubmit}
              className="mt-4 space-y-3 text-xs"
            >
              <div>
                <label className="mb-1 block font-semibold text-slate-700">
                  Karyawan
                </label>
                <select
                  value={attEmpId}
                  onChange={(e) => setAttEmpId(e.target.value)}
                  className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm"
                >
                  {employees.map((emp) => (
                    <option key={emp.id} value={emp.id}>
                      {emp.nama} — {emp.divisi}
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block font-semibold text-slate-700">
                    Tanggal
                  </label>
                  <input
                    type="date"
                    required
                    value={attDate}
                    onChange={(e) => setAttDate(e.target.value)}
                    className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-semibold text-slate-700">
                    Status Kehadiran
                  </label>
                  <select
                    value={attStatus}
                    onChange={(e) =>
                      setAttStatus(e.target.value as AttendanceRecord['status'])
                    }
                    className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm"
                  >
                    <option value="Hadir">Hadir</option>
                    <option value="Izin">Izin</option>
                    <option value="Sakit">Sakit</option>
                    <option value="Cuti">Cuti</option>
                    <option value="Alpa">Tidak Hadir (Alpa)</option>
                  </select>
                </div>
              </div>
              {attStatus === 'Hadir' && (
                <div>
                  <label className="mb-1 block font-semibold text-slate-700">
                    Jam Masuk
                  </label>
                  <input
                    type="time"
                    value={attTime}
                    onChange={(e) => setAttTime(e.target.value)}
                    className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
              )}
              <div>
                <label className="mb-1 block font-semibold text-slate-700">
                  Keterangan
                </label>
                <textarea
                  rows={2}
                  value={attNote}
                  onChange={(e) => setAttNote(e.target.value)}
                  placeholder="Alasan izin, nomor surat sakit, atau catatan kehadiran..."
                  className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setAttModalOpen(false)}
                  className="rounded-md border border-slate-300 px-4 py-2 text-xs font-medium text-slate-700"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="rounded-md px-4 py-2 text-xs font-medium text-white hover:opacity-90"
                  style={{ backgroundColor: companySettings.primaryColor }}
                >
                  {submitting ? 'Menyimpan...' : 'Simpan Catatan'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: REGISTRASI BPJS */}
      {bpjsTarget && canEditHrd && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-lg rounded-lg border border-slate-200 bg-white p-6 shadow-lg">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h3 className="text-base font-semibold text-slate-900">
                  Registrasi BPJS Karyawan
                </h3>
                <p className="text-xs text-slate-500">
                  {bpjsTarget.nama} (NIK {bpjsTarget.nik} · {bpjsTarget.divisi})
                </p>
              </div>
              <button
                type="button"
                onClick={() => setBpjsTarget(null)}
                className="rounded p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleBpjsSubmit} className="mt-4 space-y-3.5 text-xs">
              <div>
                <label className="mb-1 block font-semibold text-slate-700">
                  Jenis Pendaftaran BPJS
                </label>
                <select
                  value={bpjsType}
                  onChange={(e) =>
                    setBpjsType(
                      e.target.value as
                        | 'kesehatan'
                        | 'ketenagakerjaan'
                        | 'keduanya'
                    )
                  }
                  className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm"
                >
                  <option value="keduanya">
                    BPJS Kesehatan & BPJS Ketenagakerjaan (Sekaligus)
                  </option>
                  <option value="kesehatan">BPJS Kesehatan Saja</option>
                  <option value="ketenagakerjaan">
                    BPJS Ketenagakerjaan Saja
                  </option>
                </select>
              </div>

              {(bpjsType === 'kesehatan' || bpjsType === 'keduanya') && (
                <div className="space-y-3 rounded-md border border-slate-200 bg-slate-50 p-3.5">
                  <div className="font-semibold text-slate-800">
                    Data BPJS Kesehatan
                  </div>
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div>
                      <label className="mb-1 block font-medium text-slate-700">
                        Nomor Kartu BPJS Kesehatan
                      </label>
                      <input
                        type="text"
                        required
                        value={noKartu}
                        onChange={(e) => setNoKartu(e.target.value)}
                        placeholder="0001234567890"
                        className="font-mono-tabular w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block font-medium text-slate-700">
                        Kelas Rawat
                      </label>
                      <select
                        value={kelas}
                        onChange={(e) =>
                          setKelas(
                            e.target.value as 'Kelas 1' | 'Kelas 2' | 'Kelas 3'
                          )
                        }
                        className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm"
                      >
                        <option value="Kelas 1">Kelas 1</option>
                        <option value="Kelas 2">Kelas 2</option>
                        <option value="Kelas 3">Kelas 3</option>
                      </select>
                    </div>
                  </div>
                  <div>
                    <label className="mb-1 block font-medium text-slate-700">
                      Faskes Tingkat 1
                    </label>
                    <input
                      type="text"
                      required
                      value={faskes}
                      onChange={(e) => setFaskes(e.target.value)}
                      placeholder="Contoh: Klinik Pratama Medika"
                      className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm"
                    />
                  </div>
                </div>
              )}

              {(bpjsType === 'ketenagakerjaan' || bpjsType === 'keduanya') && (
                <div className="space-y-3 rounded-md border border-slate-200 bg-slate-50 p-3.5">
                  <div className="font-semibold text-slate-800">
                    Data BPJS Ketenagakerjaan
                  </div>
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div>
                      <label className="mb-1 block font-medium text-slate-700">
                        Nomor KPJ
                      </label>
                      <input
                        type="text"
                        required
                        value={noKpj}
                        onChange={(e) => setNoKpj(e.target.value)}
                        placeholder="26012345678"
                        className="font-mono-tabular w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block font-medium text-slate-700">
                        Program Kepesertaan
                      </label>
                      <input
                        type="text"
                        required
                        value={program}
                        onChange={(e) => setProgram(e.target.value)}
                        placeholder="JKK, JKM, JHT, JP"
                        className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm"
                      />
                    </div>
                  </div>
                </div>
              )}

              <div>
                <label className="mb-1 block font-semibold text-slate-700">
                  Tanggal Efektif Pendaftaran
                </label>
                <input
                  type="date"
                  required
                  value={bpjsDate}
                  onChange={(e) => setBpjsDate(e.target.value)}
                  className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setBpjsTarget(null)}
                  className="rounded-md border border-slate-300 px-4 py-2 text-xs font-medium text-slate-700"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="rounded-md px-4 py-2 text-xs font-medium text-white hover:opacity-90"
                  style={{ backgroundColor: companySettings.primaryColor }}
                >
                  {submitting ? 'Mendaftarkan...' : 'Simpan Registrasi BPJS'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: AJUKAN CUTI */}
      {leaveModalOpen && canSubmitLeave && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-lg rounded-lg border border-slate-200 bg-white p-6 shadow-lg">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-base font-semibold text-slate-900">
                Form Pengajuan Cuti Karyawan
              </h3>
              <button
                type="button"
                onClick={() => setLeaveModalOpen(false)}
                className="rounded p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleLeaveSubmit} className="mt-4 space-y-3 text-xs">
              <div>
                <label className="mb-1 block font-semibold text-slate-700">
                  Nama Karyawan
                </label>
                <select
                  value={leaveEmpId}
                  onChange={(e) => setLeaveEmpId(e.target.value)}
                  className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm"
                >
                  {employees.map((emp) => (
                    <option key={emp.id} value={emp.id}>
                      {emp.nama} — {emp.divisi}
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div>
                  <label className="mb-1 block font-semibold text-slate-700">
                    Jenis Cuti
                  </label>
                  <select
                    value={jenisCuti}
                    onChange={(e) =>
                      setJenisCuti(e.target.value as LeaveRequest['jenisCuti'])
                    }
                    className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm"
                  >
                    <option value="Cuti Tahunan">Cuti Tahunan</option>
                    <option value="Izin Khusus">Izin Khusus</option>
                    <option value="Cuti Sakit">Cuti Sakit</option>
                    <option value="Cuti Melahirkan">Cuti Melahirkan</option>
                  </select>
                </div>
                <div>
                  <label className="mb-1 block font-semibold text-slate-700">
                    Tanggal Mulai
                  </label>
                  <input
                    type="date"
                    required
                    value={tglMulai}
                    onChange={(e) => setTglMulai(e.target.value)}
                    className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-semibold text-slate-700">
                    Tanggal Selesai
                  </label>
                  <input
                    type="date"
                    required
                    value={tglSelesai}
                    onChange={(e) => setTglSelesai(e.target.value)}
                    className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
              </div>
              <div>
                <label className="mb-1 block font-semibold text-slate-700">
                  Email Penerima Notifikasi Otomatis (HRD / Pimpinan)
                </label>
                <input
                  type="email"
                  required
                  value={emailRecipient}
                  onChange={(e) => setEmailRecipient(e.target.value)}
                  className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block font-semibold text-slate-700">
                  Alasan Pengajuan Cuti
                </label>
                <textarea
                  rows={2}
                  required
                  value={alasan}
                  onChange={(e) => setAlasan(e.target.value)}
                  placeholder="Jelaskan keperluan cuti..."
                  className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setLeaveModalOpen(false)}
                  className="rounded-md border border-slate-300 px-4 py-2 text-xs font-medium text-slate-700"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="rounded-md px-4 py-2 text-xs font-medium text-white hover:opacity-90"
                  style={{ backgroundColor: companySettings.primaryColor }}
                >
                  {submitting
                    ? 'Mengirim...'
                    : 'Ajukan & Siapkan Notifikasi Email'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
