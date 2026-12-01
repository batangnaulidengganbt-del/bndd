import React, { useState } from 'react';
import { ArrowRight, Mountain, Pencil, RotateCcw, Scale, Truck, X } from 'lucide-react';
import quarryHeroImg from '../assets/images/quarry_operations_hero_1796104424059.jpg';
import { DashboardPayload, UserRole } from '../types';
import {
  AttendanceBreakdownChart,
  FinanceSummaryChart,
  formatRupiah,
  OperationalStatusChart,
} from './ChartsPanel';
import { PrintActionControl } from './PrintActionControl';
import { SignatureFooter } from './SignatureFooter';

const DEFAULT_RINGKASAN_SUBJUDUL =
  'Operasional Tambang Material & Jembatan Timbang';
const DEFAULT_RINGKASAN_JUDUL =
  'Ringkasan Produksi Material, Tonase Muatan & Kas Lapangan';
const DEFAULT_RINGKASAN_DESKRIPSI =
  'Pantau arus keluar-masuk armada truk material, realisasi pekerjaan quarry, arus kas, serta kehadiran tenaga kerja lapangan secara langsung.';

interface ExecutiveOverviewProps {
  data: DashboardPayload;
  canEditOverview?: boolean;
  onSaveCompanySummary?: (payload: {
    ringkasanSubjudul: string;
    ringkasanJudul: string;
    ringkasanDeskripsi: string;
  }) => Promise<void>;
  onNavigate: (tab: string) => void;
}

export const ExecutiveOverview: React.FC<ExecutiveOverviewProps> = ({
  data,
  canEditOverview = false,
  onSaveCompanySummary,
  onNavigate,
}) => {
  const [editOpen, setEditOpen] = useState(false);
  const [subjudulInput, setSubjudulInput] = useState('');
  const [judulInput, setJudulInput] = useState('');
  const [deskripsiInput, setDeskripsiInput] = useState('');
  const [savingSummary, setSavingSummary] = useState(false);

  const activeSubjudul =
    data.companySettings.ringkasanSubjudul?.trim() ||
    DEFAULT_RINGKASAN_SUBJUDUL;
  const activeJudul =
    data.companySettings.ringkasanJudul?.trim() || DEFAULT_RINGKASAN_JUDUL;
  const activeDeskripsi =
    data.companySettings.ringkasanDeskripsi?.trim() ||
    DEFAULT_RINGKASAN_DESKRIPSI;

  const openEditSummary = () => {
    setSubjudulInput(activeSubjudul);
    setJudulInput(activeJudul);
    setDeskripsiInput(activeDeskripsi);
    setEditOpen(true);
  };

  const handleSaveSummary = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!onSaveCompanySummary || !judulInput.trim()) return;
    setSavingSummary(true);
    try {
      await onSaveCompanySummary({
        ringkasanSubjudul: subjudulInput.trim() || DEFAULT_RINGKASAN_SUBJUDUL,
        ringkasanJudul: judulInput.trim(),
        ringkasanDeskripsi:
          deskripsiInput.trim() || DEFAULT_RINGKASAN_DESKRIPSI,
      });
      setEditOpen(false);
    } finally {
      setSavingSummary(false);
    }
  };

  const pemasukan = data.financialRecords
    .filter((r) => r.jenis === 'Pemasukan')
    .reduce((sum, r) => sum + r.nominal, 0);
  const pengeluaran = data.financialRecords
    .filter((r) => r.jenis === 'Pengeluaran')
    .reduce((sum, r) => sum + r.nominal, 0);
  const opsDone = data.operationalActivities.filter(
    (o) => o.status === 'Selesai'
  ).length;
  const absentToday = data.attendanceRecords.filter(
    (a) => a.status !== 'Hadir'
  );
  const bpjsIncomplete = data.employees.filter(
    (e) => !e.bpjsKesehatan.terdaftar || !e.bpjsKetenagakerjaan.terdaftar
  ).length;
  const pendingLeaves = data.leaveRequests.filter(
    (l) => l.status === 'Menunggu'
  ).length;
  const weighbridgeRecords = data.weighbridgeRecords || [];
  const totalNetto = weighbridgeRecords.reduce(
    (sum, r) => sum + r.beratNetto,
    0
  );
  const totalTon = totalNetto / 1000;

  return (
    <div className="space-y-6">
      {/* Quarry Operations Hero Strip */}
      <div className="overflow-hidden rounded-xl border border-[#E4E0D8] bg-white">
        <div className="grid grid-cols-1 items-stretch lg:grid-cols-12">
          <div className="flex flex-col justify-between gap-5 p-5 sm:p-6 lg:col-span-7">
            <div className="space-y-2.5">
              <div className="flex flex-wrap items-center gap-2 text-xs font-medium text-stone-500">
                <Mountain className="h-3.5 w-3.5 text-amber-600" />
                <span>{data.companySettings.companyName}</span>
                <span aria-hidden="true">·</span>
                <span>{activeSubjudul}</span>
              </div>
              <h2 className="font-display text-xl font-bold tracking-tight text-stone-900 sm:text-2xl">
                {activeJudul}
              </h2>
              <p className="max-w-xl text-xs leading-relaxed text-stone-600 sm:text-sm">
                {activeDeskripsi}
              </p>
            </div>

            <div className="no-print flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={() => onNavigate('timbangan')}
                className="inline-flex items-center gap-1.5 rounded-md bg-stone-900 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-stone-800 whitespace-nowrap"
              >
                <Scale className="h-3.5 w-3.5 text-amber-400" />
                <span>Buka Jembatan Timbang</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => onNavigate('operational')}
                className="inline-flex items-center gap-1.5 rounded-md border border-stone-300 bg-white px-3.5 py-2 text-xs font-medium text-stone-700 transition-colors hover:bg-stone-50 whitespace-nowrap"
              >
                <Truck className="h-3.5 w-3.5 text-stone-500" />
                <span>Kegiatan Tambang</span>
              </button>
              {canEditOverview && onSaveCompanySummary && (
                <button
                  type="button"
                  onClick={openEditSummary}
                  className="inline-flex items-center gap-1.5 rounded-md border border-amber-300 bg-amber-50 px-3.5 py-2 text-xs font-semibold text-amber-900 transition-colors hover:bg-amber-100 whitespace-nowrap"
                >
                  <Pencil className="h-3.5 w-3.5 text-amber-700" />
                  <span>Edit Ringkasan</span>
                </button>
              )}
              <PrintActionControl recommendedMode="a4-portrait" compact />
            </div>
          </div>

          <div className="relative min-h-[180px] bg-stone-900 lg:col-span-5">
            <img
              src={quarryHeroImg}
              alt="Area stockpile tambang material dan stasiun jembatan timbang"
              referrerPolicy="no-referrer"
              className="h-full w-full object-cover"
            />
            <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-stone-950/75 via-stone-950/20 to-transparent" />
            <div className="absolute bottom-3 left-4 right-4 flex items-end justify-between gap-3 text-white">
              <div>
                <div className="text-[11px] font-medium text-amber-300">
                  Muatan Bersih Tercatat
                </div>
                <div className="font-mono-tabular text-lg font-bold tracking-tight">
                  {new Intl.NumberFormat('id-ID', {
                    maximumFractionDigits: 2,
                  }).format(totalTon)}{' '}
                  Ton
                </div>
              </div>
              <div className="text-right text-[11px] text-stone-200">
                {weighbridgeRecords.length} tiket SPB
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Executive 4-KPI Row */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <button
          type="button"
          onClick={() => onNavigate('finance')}
          className="rounded-xl border border-[#E4E0D8] bg-white p-4 text-left transition-colors hover:border-amber-500/60"
        >
          <div className="text-xs font-medium text-stone-500">
            Saldo Kas Tambang
          </div>
          <div className="font-mono-tabular mt-1.5 text-xl font-bold text-stone-900">
            {formatRupiah(pemasukan - pengeluaran)}
          </div>
          <div className="mt-1 text-[11px] text-emerald-700">
            Pemasukan {formatRupiah(pemasukan)}
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('operational')}
          className="rounded-xl border border-[#E4E0D8] bg-white p-4 text-left transition-colors hover:border-amber-500/60"
        >
          <div className="text-xs font-medium text-stone-500">
            Kegiatan Quarry &amp; Alat
          </div>
          <div className="font-mono-tabular mt-1.5 text-2xl font-bold text-stone-900">
            {opsDone} / {data.operationalActivities.length}
          </div>
          <div className="mt-1 text-[11px] text-stone-500">
            Pekerjaan lapangan berstatus selesai
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('timbangan')}
          className="rounded-xl border border-[#E4E0D8] bg-white p-4 text-left transition-colors hover:border-amber-500/60"
        >
          <div className="text-xs font-medium text-stone-500">
            Total Netto Material
          </div>
          <div className="font-mono-tabular mt-1.5 text-xl font-bold text-stone-900">
            {new Intl.NumberFormat('id-ID').format(totalNetto)} kg
          </div>
          <div className="mt-1 text-[11px] text-amber-700">
            {weighbridgeRecords.length} armada ritase tercatat
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('hrd_attendance')}
          className="rounded-xl border border-[#E4E0D8] bg-white p-4 text-left transition-colors hover:border-amber-500/60"
        >
          <div className="text-xs font-medium text-stone-500">
            Absen · Cuti · BPJS Tertunda
          </div>
          <div className="font-mono-tabular mt-1.5 text-2xl font-bold text-amber-700">
            {absentToday.length} · {pendingLeaves} · {bpjsIncomplete}
          </div>
          <div className="mt-1 text-[11px] text-stone-500">
            Tidak hadir · Cuti menunggu · Belum BPJS
          </div>
        </button>
      </div>

      {/* 3 Charts */}
      <div className="print-hide-continuous grid grid-cols-1 gap-6 lg:grid-cols-3">
        <OperationalStatusChart activities={data.operationalActivities} />
        <FinanceSummaryChart records={data.financialRecords} />
        <AttendanceBreakdownChart records={data.attendanceRecords} />
      </div>

      {/* Dual Snapshot Tables: Recent Operational & Absent Employees */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="rounded-xl border border-[#E4E0D8] bg-white">
          <div className="flex items-center justify-between border-b border-[#ECE8E1] px-5 py-3.5">
            <h3 className="font-display text-sm font-semibold text-stone-900">
              Aktivitas Tambang &amp; Operasional Terbaru
            </h3>
            <button
              type="button"
              onClick={() => onNavigate('operational')}
              className="text-xs font-semibold text-amber-700 hover:underline"
            >
              Lihat semua
            </button>
          </div>
          <div className="divide-y divide-[#F0ECE4]">
            {data.operationalActivities.length === 0 ? (
              <div className="px-5 py-8 text-center text-xs text-stone-500">
                Belum ada aktivitas operasional tercatat.
              </div>
            ) : (
              data.operationalActivities.slice(0, 4).map((ops) => (
                <div
                  key={ops.id}
                  className="flex items-start justify-between gap-4 px-5 py-3.5 text-xs"
                >
                  <div>
                    <div className="font-medium text-stone-900">{ops.judul}</div>
                    <div className="mt-0.5 text-[11px] text-stone-500">
                      {ops.divisi} · PIC {ops.pic} · {ops.tanggal}
                    </div>
                  </div>
                  <span className="shrink-0 font-semibold text-stone-700">
                    {ops.status}
                  </span>
                </div>
              ))
            )}
          </div>
        </div>

        <div className="rounded-xl border border-[#E4E0D8] bg-white">
          <div className="flex items-center justify-between border-b border-[#ECE8E1] px-5 py-3.5">
            <h3 className="font-display text-sm font-semibold text-stone-900">
              Kru Tambang Tidak Hadir / Izin / Sakit
            </h3>
            <button
              type="button"
              onClick={() => onNavigate('hrd_attendance')}
              className="text-xs font-semibold text-amber-700 hover:underline"
            >
              Lihat absensi
            </button>
          </div>
          <div className="divide-y divide-[#F0ECE4]">
            {absentToday.length === 0 ? (
              <div className="px-5 py-8 text-center text-xs text-stone-500">
                Seluruh karyawan tercatat hadir.
              </div>
            ) : (
              absentToday.map((att) => (
                <div
                  key={att.id}
                  className="flex items-start justify-between gap-4 px-5 py-3.5 text-xs"
                >
                  <div>
                    <div className="font-medium text-stone-900">
                      {att.namaKaryawan}
                    </div>
                    <div className="mt-0.5 text-[11px] text-stone-500">
                      {att.divisi} · {att.keterangan}
                    </div>
                  </div>
                  <span
                    className={`shrink-0 font-semibold ${
                      att.status === 'Alpa' ? 'text-red-700' : 'text-amber-700'
                    }`}
                  >
                    {att.status}
                  </span>
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      {/* Bottom Executive Signatures */}
      <SignatureFooter
        title="Pengesahan & Tanda Tangan Pimpinan & Divisi"
        roles={[
          UserRole.OWNER,
          UserRole.DIREKTUR_UTAMA,
          UserRole.FINANCE,
          UserRole.ADMIN_OPERASIONAL,
          UserRole.HRD,
          UserRole.SPV,
          UserRole.ADMIN_TIMBANGAN,
        ]}
        roleSignatures={data.roleSignatures}
        companySettings={data.companySettings}
      />

      {/* Modal Edit Ringkasan Perusahaan (Operator) */}
      {editOpen && canEditOverview && onSaveCompanySummary && (
        <div
          className="no-print fixed inset-0 z-50 flex items-center justify-center bg-stone-950/60 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="edit-ringkasan-title"
        >
          <div className="w-full max-w-lg rounded-xl border border-[#E4E0D8] bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between border-b border-[#ECE8E1] pb-3">
              <div>
                <h3
                  id="edit-ringkasan-title"
                  className="font-display text-base font-bold text-stone-900"
                >
                  Edit Ringkasan Perusahaan
                </h3>
                <p className="mt-0.5 text-xs text-stone-500">
                  Perubahan teks ini tampil langsung pada header Ringkasan Perusahaan untuk seluruh pengguna.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEditOpen(false)}
                className="rounded p-1 text-stone-400 hover:bg-stone-100 hover:text-stone-700"
                aria-label="Tutup modal edit ringkasan"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSaveSummary} className="mt-4 space-y-3.5 text-xs">
              <div>
                <label className="mb-1 block font-semibold text-stone-700">
                  Subjudul Operasional / Tagline Unit
                </label>
                <input
                  type="text"
                  maxLength={160}
                  value={subjudulInput}
                  onChange={(e) => setSubjudulInput(e.target.value)}
                  placeholder={DEFAULT_RINGKASAN_SUBJUDUL}
                  className="w-full rounded-md border border-stone-300 px-3 py-2 text-sm text-stone-900 focus:border-amber-600 focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1 block font-semibold text-stone-700">
                  Judul Utama Ringkasan Perusahaan
                </label>
                <input
                  type="text"
                  required
                  maxLength={200}
                  value={judulInput}
                  onChange={(e) => setJudulInput(e.target.value)}
                  placeholder={DEFAULT_RINGKASAN_JUDUL}
                  className="w-full rounded-md border border-stone-300 px-3 py-2 text-sm text-stone-900 focus:border-amber-600 focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1 block font-semibold text-stone-700">
                  Deskripsi Profil &amp; Ringkasan Operasi
                </label>
                <textarea
                  rows={4}
                  maxLength={1000}
                  value={deskripsiInput}
                  onChange={(e) => setDeskripsiInput(e.target.value)}
                  placeholder={DEFAULT_RINGKASAN_DESKRIPSI}
                  className="w-full rounded-md border border-stone-300 px-3 py-2 text-sm text-stone-900 focus:border-amber-600 focus:outline-none"
                />
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => {
                    setSubjudulInput(DEFAULT_RINGKASAN_SUBJUDUL);
                    setJudulInput(DEFAULT_RINGKASAN_JUDUL);
                    setDeskripsiInput(DEFAULT_RINGKASAN_DESKRIPSI);
                  }}
                  className="inline-flex items-center gap-1.5 rounded-md border border-stone-300 bg-white px-3 py-2 text-xs font-medium text-stone-700 hover:bg-stone-50 whitespace-nowrap"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  <span>Reset Default</span>
                </button>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setEditOpen(false)}
                    className="rounded-md border border-stone-300 bg-white px-4 py-2 text-xs font-medium text-stone-700 hover:bg-stone-50 whitespace-nowrap"
                  >
                    Batal
                  </button>
                  <button
                    type="submit"
                    disabled={savingSummary || !judulInput.trim()}
                    className="rounded-md bg-stone-900 px-4 py-2 text-xs font-semibold text-white hover:bg-stone-800 disabled:opacity-60 whitespace-nowrap"
                  >
                    {savingSummary ? 'Menyimpan...' : 'Simpan Ringkasan'}
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
