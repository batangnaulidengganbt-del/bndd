import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  CloudUpload,
  FileDown,
  Plus,
  RotateCcw,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import {
  buildAccountingStatements,
  CHART_OF_ACCOUNTS,
} from '../lib/accounting';
import {
  buildAccountingPdf,
  buildFinancePdf,
  formatRupiahPlain,
} from '../lib/pdfExport';
import {
  CompanySettings,
  FinancialRecord,
  ManualJournalEntry,
  OperationalActivity,
  PettyCashRequest,
} from '../types';
import {
  FinanceSummaryChart,
  formatRupiah,
  MonthlyFinanceTrendChart,
} from './ChartsPanel';
import { ConfirmationModal } from './ConfirmationModal';
import { PettyCashSection } from './PettyCashSection';
import { PrintActionControl } from './PrintActionControl';

interface FinanceSectionProps {
  records: FinancialRecord[];
  journalEntries: ManualJournalEntry[];
  pettyCashRequests: PettyCashRequest[];
  operationalUpdates: OperationalActivity[];
  companySettings: CompanySettings;
  canEdit: boolean;
  canSubmitPettyCash: boolean;
  canOwnerDecidePettyCash: boolean;
  workspaceConnected: boolean;
  onAdd: (
    payload: Omit<FinancialRecord, 'id' | 'createdBy' | 'updatedAt'>
  ) => Promise<void>;
  onDelete: (id: string) => Promise<void>;
  onAddJournal: (payload: {
    tanggal: string;
    nomorBukti: string;
    akunDebitKode: string;
    akunDebitNama: string;
    akunKreditKode: string;
    akunKreditNama: string;
    keterangan: string;
    nominal: number;
  }) => Promise<void>;
  onDeleteJournal: (id: string) => Promise<void>;
  onVerifyOperational: (
    opsId: string,
    status: OperationalActivity['statusKeuangan']
  ) => Promise<void>;
  onSubmitPettyCash: (payload: {
    tanggal: string;
    judul: string;
    divisi: string;
    pemohon: string;
    nominal: number;
    rincianKebutuhan: string;
    buktiFoto: string;
  }) => Promise<void>;
  onResubmitPettyCash: (
    id: string,
    payload: {
      judul?: string;
      divisi?: string;
      pemohon?: string;
      nominal?: number;
      rincianKebutuhan?: string;
      buktiFoto?: string;
    }
  ) => Promise<void>;
  onFinanceReviewPettyCash: (
    id: string,
    action: 'revisi' | 'ajukan_owner',
    catatanFinance: string
  ) => Promise<void>;
  onOwnerDecisionPettyCash: (
    id: string,
    decision: 'tutup' | 'tolak',
    catatanOwner: string
  ) => Promise<void>;
  onRevertPettyCash?: (
    id: string,
    targetStatus: 'Menunggu Persetujuan Owner' | 'Diajukan ke Finance',
    catatan: string
  ) => Promise<void>;
  onToggleVerify?: (record: FinancialRecord) => Promise<void>;
  onRequestSavePdfToDrive: (fileName: string, blob: Blob) => void;
}

type FinanceTab =
  | 'ledger'
  | 'reports'
  | 'jurnal'
  | 'neraca_saldo'
  | 'laba_rugi'
  | 'petty_cash'
  | 'ops_updates';

type PeriodMode = 'Harian' | 'Mingguan' | 'Bulanan' | 'Tahunan';

const BULAN_NAMES = [
  'Januari',
  'Februari',
  'Maret',
  'April',
  'Mei',
  'Juni',
  'Juli',
  'Agustus',
  'September',
  'Oktober',
  'November',
  'Desember',
];

export const FinanceSection: React.FC<FinanceSectionProps> = ({
  records,
  journalEntries,
  pettyCashRequests,
  operationalUpdates,
  companySettings,
  canEdit,
  canSubmitPettyCash,
  canOwnerDecidePettyCash,
  workspaceConnected,
  onAdd,
  onDelete,
  onAddJournal,
  onDeleteJournal,
  onVerifyOperational,
  onSubmitPettyCash,
  onResubmitPettyCash,
  onFinanceReviewPettyCash,
  onOwnerDecisionPettyCash,
  onRevertPettyCash,
  onToggleVerify,
  onRequestSavePdfToDrive,
}) => {
  const [tab, setTab] = useState<FinanceTab>('ledger');
  const [jenisFilter, setJenisFilter] = useState<
    'Semua' | 'Pemasukan' | 'Pengeluaran'
  >('Semua');
  const [search, setSearch] = useState('');
  const [formOpen, setFormOpen] = useState(false);
  const [journalModalOpen, setJournalModalOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<FinancialRecord | null>(null);
  const [submitting, setSubmitting] = useState(false);

  // Periodic Report State
  const todayStr = new Date().toISOString().slice(0, 10);
  const [periodMode, setPeriodMode] = useState<PeriodMode>('Bulanan');
  const [selectedDay, setSelectedDay] = useState(todayStr);
  const [selectedMonth, setSelectedMonth] = useState(todayStr.slice(0, 7));
  const [selectedYear, setSelectedYear] = useState(todayStr.slice(0, 4));
  const [accountingPeriodFilter, setAccountingPeriodFilter] = useState('');

  // Transaction Form State (nominal starts at 0 without restriction)
  const [tanggal, setTanggal] = useState(todayStr);
  const [jenis, setJenis] = useState<'Pemasukan' | 'Pengeluaran'>('Pengeluaran');
  const [kategori, setKategori] = useState('Operasional Pengadaan');
  const [deskripsi, setDeskripsi] = useState('');
  const [nominal, setNominal] = useState('0');
  const [referensiOpsId, setReferensiOpsId] = useState('');
  const [statusVerifikasi, setStatusVerifikasi] = useState<
    'Terverifikasi' | 'Menunggu Verifikasi'
  >('Terverifikasi');

  // Manual Journal Form State
  const [jTanggal, setJTanggal] = useState(todayStr);
  const [jNomorBukti, setJNomorBukti] = useState('');
  const [jDebitKode, setJDebitKode] = useState('5101');
  const [jKreditKode, setJKreditKode] = useState('1101');
  const [jKeterangan, setJKeterangan] = useState('');
  const [jNominal, setJNominal] = useState('0');

  const summary = useMemo(() => {
    const pemasukan = records
      .filter((r) => r.jenis === 'Pemasukan')
      .reduce((sum, r) => sum + r.nominal, 0);
    const pengeluaran = records
      .filter((r) => r.jenis === 'Pengeluaran')
      .reduce((sum, r) => sum + r.nominal, 0);
    const pendingOps = operationalUpdates.filter(
      (o) => o.statusKeuangan === 'Menunggu Verifikasi'
    ).length;
    const pendingPettyCash = pettyCashRequests.filter(
      (p) =>
        p.status === 'Diajukan ke Finance' || p.status === 'Perlu Revisi Bukti'
    ).length;
    return {
      pemasukan,
      pengeluaran,
      saldo: pemasukan - pengeluaran,
      pendingOps,
      pendingPettyCash,
    };
  }, [records, operationalUpdates, pettyCashRequests]);

  const filteredRecords = useMemo(() => {
    return records.filter((r) => {
      const matchesJenis = jenisFilter === 'Semua' || r.jenis === jenisFilter;
      const q = search.trim().toLowerCase();
      const matchesQuery =
        !q ||
        r.deskripsi.toLowerCase().includes(q) ||
        r.kategori.toLowerCase().includes(q) ||
        r.id.toLowerCase().includes(q);
      return matchesJenis && matchesQuery;
    });
  }, [records, jenisFilter, search]);

  const accounting = useMemo(
    () =>
      buildAccountingStatements(
        records,
        journalEntries,
        accountingPeriodFilter
      ),
    [records, journalEntries, accountingPeriodFilter]
  );

  const accountingPeriodLabel = accountingPeriodFilter
    ? `Bulan ${accountingPeriodFilter}`
    : 'Semua Periode';

  const periodReport = useMemo(() => {
    let label = '';
    let matched: FinancialRecord[] = [];

    if (periodMode === 'Harian') {
      label = `Harian (${selectedDay})`;
      matched = records.filter((r) => r.tanggal === selectedDay);
    } else if (periodMode === 'Mingguan') {
      const end = new Date(`${selectedDay}T00:00:00`);
      const start = new Date(end.getTime() - 6 * 86400000);
      const startStr = start.toISOString().slice(0, 10);
      label = `Mingguan (${startStr} s/d ${selectedDay})`;
      matched = records.filter(
        (r) => r.tanggal >= startStr && r.tanggal <= selectedDay
      );
    } else if (periodMode === 'Bulanan') {
      const [y, m] = selectedMonth.split('-');
      const monthLabel = BULAN_NAMES[Math.max(0, Number(m) - 1)] || m;
      label = `Bulanan (${monthLabel} ${y})`;
      matched = records.filter((r) => r.tanggal.startsWith(selectedMonth));
    } else {
      label = `Tahunan (${selectedYear})`;
      matched = records.filter((r) => r.tanggal.startsWith(selectedYear));
    }

    const pemasukan = matched
      .filter((r) => r.jenis === 'Pemasukan')
      .reduce((s, r) => s + r.nominal, 0);
    const pengeluaran = matched
      .filter((r) => r.jenis === 'Pengeluaran')
      .reduce((s, r) => s + r.nominal, 0);

    const buckets: Array<{
      key: string;
      pemasukan: number;
      pengeluaran: number;
    }> = [];
    if (periodMode === 'Tahunan') {
      for (let i = 0; i < 12; i++) {
        const mm = String(i + 1).padStart(2, '0');
        const prefix = `${selectedYear}-${mm}`;
        const monthRows = matched.filter((r) => r.tanggal.startsWith(prefix));
        const inc = monthRows
          .filter((r) => r.jenis === 'Pemasukan')
          .reduce((s, r) => s + r.nominal, 0);
        const exp = monthRows
          .filter((r) => r.jenis === 'Pengeluaran')
          .reduce((s, r) => s + r.nominal, 0);
        if (inc > 0 || exp > 0) {
          buckets.push({
            key: `${BULAN_NAMES[i]} ${selectedYear}`,
            pemasukan: inc,
            pengeluaran: exp,
          });
        }
      }
    } else {
      const dateMap = new Map<
        string,
        { pemasukan: number; pengeluaran: number }
      >();
      for (const r of matched) {
        const cur = dateMap.get(r.tanggal) || { pemasukan: 0, pengeluaran: 0 };
        if (r.jenis === 'Pemasukan') cur.pemasukan += r.nominal;
        else cur.pengeluaran += r.nominal;
        dateMap.set(r.tanggal, cur);
      }
      Array.from(dateMap.entries())
        .sort((a, b) => a[0].localeCompare(b[0]))
        .forEach(([key, val]) => buckets.push({ key, ...val }));
    }

    return {
      label,
      matched,
      pemasukan,
      pengeluaran,
      saldo: pemasukan - pengeluaran,
      buckets,
    };
  }, [records, periodMode, selectedDay, selectedMonth, selectedYear]);

  const handleDownloadPdf = (
    sourceRecords: FinancialRecord[],
    label: string
  ) => {
    const { doc, fileName } = buildFinancePdf(
      companySettings,
      sourceRecords,
      label
    );
    doc.save(fileName);
  };

  const handleSavePdfDrive = (
    sourceRecords: FinancialRecord[],
    label: string
  ) => {
    const { fileName, blob } = buildFinancePdf(
      companySettings,
      sourceRecords,
      label
    );
    onRequestSavePdfToDrive(fileName, blob);
  };

  const exportJurnalPdf = (saveToDrive = false) => {
    const body = [
      ...accounting.journalRows.map((r) => [
        r.tanggal,
        r.ref,
        `${r.akunKode} - ${r.akunNama}`,
        r.keterangan,
        r.debit > 0 || r.kredit === 0 ? formatRupiahPlain(r.debit) : '-',
        r.kredit > 0 ? formatRupiahPlain(r.kredit) : '-',
      ]),
      [
        '',
        '',
        '',
        'TOTAL DEBIT & KREDIT',
        formatRupiahPlain(accounting.totalDebit),
        formatRupiahPlain(accounting.totalKredit),
      ],
    ];
    const res = buildAccountingPdf(
      companySettings,
      'Jurnal Umum Perusahaan',
      accountingPeriodLabel,
      [['Tanggal', 'Ref', 'Akun', 'Keterangan', 'Debit', 'Kredit']],
      body,
      [4, 5]
    );
    if (saveToDrive) onRequestSavePdfToDrive(res.fileName, res.blob);
    else res.doc.save(res.fileName);
  };

  const exportNeracaSaldoPdf = (saveToDrive = false) => {
    const body = [
      ...accounting.trialBalance.map((t) => [
        t.kode,
        t.nama,
        t.kategoriAkun,
        formatRupiahPlain(t.mutasiDebit),
        formatRupiahPlain(t.mutasiKredit),
        formatRupiahPlain(t.saldoDebit),
        formatRupiahPlain(t.saldoKredit),
      ]),
      [
        '',
        'TOTAL NERACA SALDO',
        '',
        formatRupiahPlain(accounting.totalMutasiDebit),
        formatRupiahPlain(accounting.totalMutasiKredit),
        formatRupiahPlain(accounting.totalSaldoDebit),
        formatRupiahPlain(accounting.totalSaldoKredit),
      ],
    ];
    const res = buildAccountingPdf(
      companySettings,
      'Neraca Saldo (Trial Balance)',
      accountingPeriodLabel,
      [
        [
          'Kode',
          'Nama Akun',
          'Kategori',
          'Mutasi Debit',
          'Mutasi Kredit',
          'Saldo Debit',
          'Saldo Kredit',
        ],
      ],
      body,
      [3, 4, 5, 6]
    );
    if (saveToDrive) onRequestSavePdfToDrive(res.fileName, res.blob);
    else res.doc.save(res.fileName);
  };

  const exportLabaRugiPdf = (saveToDrive = false) => {
    const body: Array<Array<string | number>> = [
      ['PENDAPATAN USAHA', '', ''],
      ...accounting.pendapatanItems.map((p) => [
        p.kode,
        p.nama,
        formatRupiahPlain(p.nilai),
      ]),
      ['', 'Total Pendapatan', formatRupiahPlain(accounting.totalPendapatan)],
      ['BEBAN OPERASIONAL & USAHA', '', ''],
      ...accounting.bebanItems.map((b) => [
        b.kode,
        b.nama,
        formatRupiahPlain(b.nilai),
      ]),
      ['', 'Total Beban', formatRupiahPlain(accounting.totalBeban)],
      [
        '',
        accounting.labaBersih >= 0 ? 'LABA BERSIH' : 'RUGI BERSIH',
        formatRupiahPlain(accounting.labaBersih),
      ],
    ];
    const res = buildAccountingPdf(
      companySettings,
      'Laporan Laba Rugi (Income Statement)',
      accountingPeriodLabel,
      [['Kode Akun', 'Uraian Akun', 'Nilai (Rp)']],
      body,
      [2]
    );
    if (saveToDrive) onRequestSavePdfToDrive(res.fileName, res.blob);
    else res.doc.save(res.fileName);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const parsedNominal = Number(nominal);
    if (!deskripsi.trim() || Number.isNaN(parsedNominal) || parsedNominal < 0) {
      return;
    }
    setSubmitting(true);
    try {
      await onAdd({
        tanggal,
        jenis,
        kategori: kategori.trim(),
        deskripsi: deskripsi.trim(),
        nominal: parsedNominal,
        referensiOpsId: referensiOpsId || undefined,
        statusVerifikasi,
      });
      setFormOpen(false);
      setDeskripsi('');
      setNominal('0');
      setReferensiOpsId('');
    } finally {
      setSubmitting(false);
    }
  };

  const handleJournalSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = Number(jNominal);
    if (!jKeterangan.trim() || Number.isNaN(parsed) || parsed < 0) return;
    const debitAcc = CHART_OF_ACCOUNTS.find((a) => a.kode === jDebitKode);
    const kreditAcc = CHART_OF_ACCOUNTS.find((a) => a.kode === jKreditKode);
    if (!debitAcc || !kreditAcc) return;

    setSubmitting(true);
    try {
      await onAddJournal({
        tanggal: jTanggal,
        nomorBukti: jNomorBukti.trim() || `BM-${Date.now().toString().slice(-5)}`,
        akunDebitKode: debitAcc.kode,
        akunDebitNama: debitAcc.nama,
        akunKreditKode: kreditAcc.kode,
        akunKreditNama: kreditAcc.nama,
        keterangan: jKeterangan.trim(),
        nominal: parsed,
      });
      setJournalModalOpen(false);
      setJNomorBukti('');
      setJKeterangan('');
      setJNominal('0');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Financial KPI Strip */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <div className="rounded-lg border border-slate-200 bg-white p-4">
          <div className="text-xs font-medium text-slate-500">Total Pemasukan</div>
          <div className="font-mono-tabular mt-1.5 text-xl font-bold text-emerald-700">
            {formatRupiah(summary.pemasukan)}
          </div>
        </div>
        <div className="rounded-lg border border-slate-200 bg-white p-4">
          <div className="text-xs font-medium text-slate-500">
            Total Pengeluaran
          </div>
          <div className="font-mono-tabular mt-1.5 text-xl font-bold text-red-700">
            {formatRupiah(summary.pengeluaran)}
          </div>
        </div>
        <div className="rounded-lg border border-slate-200 bg-white p-4">
          <div className="text-xs font-medium text-slate-500">
            Laba / Rugi Bersih Akuntansi
          </div>
          <div
            className={`font-mono-tabular mt-1.5 text-xl font-bold ${
              accounting.labaBersih >= 0 ? 'text-emerald-700' : 'text-red-700'
            }`}
          >
            {formatRupiah(accounting.labaBersih)}
          </div>
        </div>
        <div className="rounded-lg border border-slate-200 bg-white p-4">
          <div className="text-xs font-medium text-slate-500">
            Antrean Verifikasi Petty Cash / Ops
          </div>
          <div className="font-mono-tabular mt-1.5 text-2xl font-bold text-amber-700">
            {summary.pendingPettyCash} · {summary.pendingOps}
          </div>
        </div>
      </div>

      {/* Sub-view Switcher */}
      <div className="no-print flex flex-col gap-3 rounded-lg border border-slate-200 bg-white p-3 xl:flex-row xl:items-center xl:justify-between">
        <div className="flex flex-wrap items-center gap-1 rounded-md bg-slate-100 p-1">
          {(
            [
              { id: 'ledger', label: `Buku Besar (${records.length})` },
              { id: 'jurnal', label: 'Jurnal Umum' },
              { id: 'neraca_saldo', label: 'Neraca Saldo' },
              { id: 'laba_rugi', label: 'Laba Rugi' },
              { id: 'reports', label: 'Laporan Harian/Mingguan/Bulanan/Tahunan' },
              {
                id: 'petty_cash',
                label: `Verifikasi Petty Cash (${pettyCashRequests.length})`,
              },
              {
                id: 'ops_updates',
                label: `Update Operasional (${operationalUpdates.length})`,
              },
            ] as const
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`rounded px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                tab === item.id
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        {(tab === 'jurnal' ||
          tab === 'neraca_saldo' ||
          tab === 'laba_rugi') && (
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <label className="text-[11px] font-medium text-slate-500">
              Filter Bulan:
            </label>
            <input
              type="month"
              value={accountingPeriodFilter}
              onChange={(e) => setAccountingPeriodFilter(e.target.value)}
              className="font-mono-tabular rounded-md border border-slate-300 px-2.5 py-1.5 text-xs text-slate-900"
            />
            {accountingPeriodFilter && (
              <button
                type="button"
                onClick={() => setAccountingPeriodFilter('')}
                className="rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-600 hover:bg-slate-50"
              >
                Semua
              </button>
            )}
          </div>
        )}
      </div>

      {/* TAB: BUKU BESAR */}
      {tab === 'ledger' && (
        <div className="space-y-6">
          <div className="print-hide-continuous grid grid-cols-1 gap-6 lg:grid-cols-12">
            <div className="lg:col-span-8">
              <MonthlyFinanceTrendChart records={records} />
            </div>
            <div className="lg:col-span-4">
              <FinanceSummaryChart records={records} />
            </div>
          </div>

          <div className="rounded-lg border border-slate-200 bg-white">
            <div className="flex flex-col gap-3 border-b border-slate-200 p-4 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h3 className="text-sm font-semibold text-slate-900">
                  Buku Besar Transaksi Keuangan
                </h3>
                <p className="text-xs text-slate-500">
                  Nominal mendukung input akurat mulai dari Rp 0 tanpa pembatasan angka.
                </p>
              </div>
              <div className="no-print flex flex-wrap items-center gap-2 shrink-0">
                <PrintActionControl recommendedMode="a4-portrait" />
                <button
                  type="button"
                  onClick={() =>
                    handleDownloadPdf(filteredRecords, 'Semua Periode')
                  }
                  className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
                >
                  <FileDown className="h-3.5 w-3.5" />
                  Ekspor PDF
                </button>
                {canEdit && (
                  <button
                    type="button"
                    onClick={() => {
                      setNominal('0');
                      setFormOpen(true);
                    }}
                    className="inline-flex items-center gap-1.5 rounded-md px-3.5 py-2 text-xs font-medium text-white transition-opacity hover:opacity-90 whitespace-nowrap"
                    style={{ backgroundColor: companySettings.primaryColor }}
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Catat Transaksi
                  </button>
                )}
              </div>
            </div>

            <div className="no-print flex flex-col gap-3 border-b border-slate-100 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-center gap-1 rounded-md bg-slate-100 p-1">
                {(['Semua', 'Pemasukan', 'Pengeluaran'] as const).map((j) => (
                  <button
                    key={j}
                    type="button"
                    onClick={() => setJenisFilter(j)}
                    className={`rounded px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                      jenisFilter === j
                        ? 'bg-white text-slate-900 shadow-sm'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {j}
                  </button>
                ))}
              </div>
              <div className="relative w-full sm:w-60">
                <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Cari transaksi atau kategori..."
                  className="w-full rounded-md border border-slate-200 bg-white py-1.5 pl-8 pr-3 text-xs text-slate-900 placeholder:text-slate-400 focus:border-blue-700 focus:outline-none"
                />
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-slate-600">
                    <th className="px-4 py-2.5 font-semibold">
                      Tanggal &amp; Keterangan
                    </th>
                    <th className="px-4 py-2.5 font-semibold">Kategori</th>
                    <th className="px-4 py-2.5 font-semibold">Jenis</th>
                    <th className="px-4 py-2.5 text-right font-semibold">
                      Nominal
                    </th>
                    <th className="px-4 py-2.5 font-semibold">Verifikasi</th>
                    {canEdit && (
                      <th className="no-print px-4 py-2.5 text-right font-semibold">
                        Aksi
                      </th>
                    )}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredRecords.map((rec) => (
                    <tr key={rec.id} className="hover:bg-slate-50/70">
                      <td className="px-4 py-3 align-top">
                        <div className="font-medium text-slate-900">
                          {rec.deskripsi}
                        </div>
                        <div className="mt-0.5 flex items-center gap-1.5 text-[11px] text-slate-500">
                          <span className="font-mono-tabular">{rec.id}</span>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono-tabular">
                            {rec.tanggal}
                          </span>
                          {rec.referensiOpsId && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="font-mono-tabular text-blue-700">
                                Ref {rec.referensiOpsId}
                              </span>
                            </>
                          )}
                        </div>
                      </td>
                      <td className="px-4 py-3 align-top text-slate-700">
                        {rec.kategori}
                      </td>
                      <td className="px-4 py-3 align-top">
                        <span
                          className={`font-semibold ${
                            rec.jenis === 'Pemasukan'
                              ? 'text-emerald-700'
                              : 'text-red-700'
                          }`}
                        >
                          {rec.jenis}
                        </span>
                      </td>
                      <td className="font-mono-tabular px-4 py-3 text-right align-top font-semibold text-slate-900">
                        {rec.jenis === 'Pengeluaran' ? '- ' : '+ '}
                        {formatRupiah(rec.nominal)}
                      </td>
                      <td className="px-4 py-3 align-top text-[11px] text-slate-600">
                        {rec.statusVerifikasi}
                      </td>
                      {canEdit && (
                        <td className="no-print px-4 py-3 text-right align-top">
                          <div className="inline-flex items-center gap-1.5">
                            {onToggleVerify && (
                              <button
                                type="button"
                                onClick={() => void onToggleVerify(rec)}
                                className={`inline-flex items-center gap-1 rounded border px-2 py-1 text-[11px] font-medium whitespace-nowrap ${
                                  rec.statusVerifikasi === 'Terverifikasi'
                                    ? 'border-stone-300 bg-white text-stone-700 hover:bg-stone-50'
                                    : 'border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
                                }`}
                                title={
                                  rec.statusVerifikasi === 'Terverifikasi'
                                    ? 'Kembalikan ke Menunggu Verifikasi'
                                    : 'Verifikasi transaksi'
                                }
                              >
                                {rec.statusVerifikasi === 'Terverifikasi' ? (
                                  <>
                                    <RotateCcw className="h-3 w-3" />
                                    <span>Kembalikan</span>
                                  </>
                                ) : (
                                  <>
                                    <CheckCircle2 className="h-3 w-3" />
                                    <span>Verifikasi</span>
                                  </>
                                )}
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => setDeleteTarget(rec)}
                              className="rounded p-1.5 text-slate-500 hover:bg-red-50 hover:text-red-700"
                              title="Hapus transaksi"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB: JURNAL UMUM */}
      {tab === 'jurnal' && (
        <div className="rounded-lg border border-slate-200 bg-white">
          <div className="flex flex-col gap-3 border-b border-slate-200 p-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h3 className="text-sm font-semibold text-slate-900">
                Jurnal Umum (General Journal) · {accountingPeriodLabel}
              </h3>
              <p className="text-xs text-slate-500">
                Pencatatan berpasangan Debit &amp; Kredit otomatis dari transaksi kas serta entri jurnal manual.
              </p>
            </div>
            <div className="no-print flex flex-wrap items-center gap-2 shrink-0">
              <PrintActionControl recommendedMode="a4-portrait" />
              <button
                type="button"
                onClick={() => exportJurnalPdf(false)}
                className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
              >
                <FileDown className="h-3.5 w-3.5" />
                Ekspor PDF
              </button>
              {workspaceConnected && (
                <button
                  type="button"
                  onClick={() => exportJurnalPdf(true)}
                  className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
                >
                  <CloudUpload className="h-3.5 w-3.5" />
                  Simpan PDF ke Drive
                </button>
              )}
              {canEdit && (
                <button
                  type="button"
                  onClick={() => {
                    setJNominal('0');
                    setJournalModalOpen(true);
                  }}
                  className="inline-flex items-center gap-1.5 rounded-md px-3.5 py-2 text-xs font-medium text-white hover:opacity-90 whitespace-nowrap"
                  style={{ backgroundColor: companySettings.primaryColor }}
                >
                  <Plus className="h-3.5 w-3.5" />
                  Tambah Entri Jurnal
                </button>
              )}
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-slate-600">
                  <th className="px-4 py-2.5 font-semibold">Tanggal</th>
                  <th className="px-4 py-2.5 font-semibold">No. Bukti / Ref</th>
                  <th className="px-4 py-2.5 font-semibold">Kode &amp; Nama Akun</th>
                  <th className="px-4 py-2.5 font-semibold">Keterangan</th>
                  <th className="px-4 py-2.5 text-right font-semibold">Debit</th>
                  <th className="px-4 py-2.5 text-right font-semibold">Kredit</th>
                  {canEdit && (
                    <th className="no-print px-4 py-2.5 text-right font-semibold">
                      Aksi
                    </th>
                  )}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {accounting.journalRows.length === 0 ? (
                  <tr>
                    <td
                      colSpan={canEdit ? 7 : 6}
                      className="px-4 py-8 text-center text-slate-500"
                    >
                      Belum ada entri jurnal pada periode ini.
                    </td>
                  </tr>
                ) : (
                  accounting.journalRows.map((row) => (
                    <tr
                      key={row.rowKey}
                      className={row.kredit > 0 ? 'bg-slate-50/40' : ''}
                    >
                      <td className="font-mono-tabular px-4 py-2.5 text-slate-600">
                        {row.tanggal}
                      </td>
                      <td className="font-mono-tabular px-4 py-2.5 text-slate-700">
                        {row.ref}
                      </td>
                      <td
                        className={`px-4 py-2.5 ${
                          row.kredit > 0 ? 'pl-8 text-slate-700' : 'font-medium text-slate-900'
                        }`}
                      >
                        <span className="font-mono-tabular text-slate-500">
                          {row.akunKode}
                        </span>{' '}
                        · {row.akunNama}
                      </td>
                      <td className="px-4 py-2.5 text-slate-600">
                        {row.keterangan}
                      </td>
                      <td className="font-mono-tabular px-4 py-2.5 text-right font-medium text-slate-900">
                        {row.debit > 0 || row.kredit === 0
                          ? formatRupiah(row.debit)
                          : '-'}
                      </td>
                      <td className="font-mono-tabular px-4 py-2.5 text-right font-medium text-slate-900">
                        {row.kredit > 0 ? formatRupiah(row.kredit) : '-'}
                      </td>
                      {canEdit && (
                        <td className="no-print px-4 py-2.5 text-right">
                          {row.isManual && row.manualId && row.debit > 0 ? (
                            <button
                              type="button"
                              onClick={() => void onDeleteJournal(row.manualId!)}
                              className="rounded p-1 text-slate-500 hover:bg-red-50 hover:text-red-700"
                              title="Hapus entri jurnal manual"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          ) : null}
                        </td>
                      )}
                    </tr>
                  ))
                )}
              </tbody>
              <tfoot>
                <tr className="border-t-2 border-slate-300 bg-slate-50 font-bold text-slate-900">
                  <td colSpan={4} className="px-4 py-3 text-right">
                    TOTAL DEBIT &amp; KREDIT
                  </td>
                  <td className="font-mono-tabular px-4 py-3 text-right">
                    {formatRupiah(accounting.totalDebit)}
                  </td>
                  <td className="font-mono-tabular px-4 py-3 text-right">
                    {formatRupiah(accounting.totalKredit)}
                  </td>
                  {canEdit && <td className="no-print" />}
                </tr>
              </tfoot>
            </table>
          </div>
        </div>
      )}

      {/* TAB: NERACA SALDO */}
      {tab === 'neraca_saldo' && (
        <div className="rounded-lg border border-slate-200 bg-white">
          <div className="flex flex-col gap-3 border-b border-slate-200 p-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h3 className="text-sm font-semibold text-slate-900">
                Neraca Saldo (Trial Balance) · {accountingPeriodLabel}
              </h3>
              <p className="text-xs text-slate-500">
                Rekapitulasi mutasi debit/kredit dan saldo akhir per akun untuk memastikan keseimbangan pembukuan.
              </p>
            </div>
            <div className="no-print flex flex-wrap items-center gap-2 shrink-0">
              <PrintActionControl recommendedMode="a4-landscape" />
              <button
                type="button"
                onClick={() => exportNeracaSaldoPdf(false)}
                className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
              >
                <FileDown className="h-3.5 w-3.5" />
                Ekspor PDF
              </button>
              {workspaceConnected && (
                <button
                  type="button"
                  onClick={() => exportNeracaSaldoPdf(true)}
                  className="inline-flex items-center gap-1.5 rounded-md px-3 py-2 text-xs font-medium text-white hover:opacity-90 whitespace-nowrap"
                  style={{ backgroundColor: companySettings.primaryColor }}
                >
                  <CloudUpload className="h-3.5 w-3.5" />
                  Simpan PDF ke Drive
                </button>
              )}
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-slate-600">
                  <th className="px-4 py-2.5 font-semibold">Kode</th>
                  <th className="px-4 py-2.5 font-semibold">Nama Akun</th>
                  <th className="px-4 py-2.5 font-semibold">Kategori</th>
                  <th className="px-4 py-2.5 text-right font-semibold">
                    Mutasi Debit
                  </th>
                  <th className="px-4 py-2.5 text-right font-semibold">
                    Mutasi Kredit
                  </th>
                  <th className="px-4 py-2.5 text-right font-semibold">
                    Saldo Debit
                  </th>
                  <th className="px-4 py-2.5 text-right font-semibold">
                    Saldo Kredit
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {accounting.trialBalance.length === 0 ? (
                  <tr>
                    <td
                      colSpan={7}
                      className="px-4 py-8 text-center text-slate-500"
                    >
                      Belum ada mutasi akun pada periode ini.
                    </td>
                  </tr>
                ) : (
                  accounting.trialBalance.map((row) => (
                    <tr key={row.kode} className="hover:bg-slate-50/70">
                      <td className="font-mono-tabular px-4 py-2.5 font-semibold text-slate-700">
                        {row.kode}
                      </td>
                      <td className="px-4 py-2.5 font-medium text-slate-900">
                        {row.nama}
                      </td>
                      <td className="px-4 py-2.5 text-slate-600">
                        {row.kategoriAkun}
                      </td>
                      <td className="font-mono-tabular px-4 py-2.5 text-right text-slate-700">
                        {formatRupiah(row.mutasiDebit)}
                      </td>
                      <td className="font-mono-tabular px-4 py-2.5 text-right text-slate-700">
                        {formatRupiah(row.mutasiKredit)}
                      </td>
                      <td className="font-mono-tabular px-4 py-2.5 text-right font-semibold text-slate-900">
                        {formatRupiah(row.saldoDebit)}
                      </td>
                      <td className="font-mono-tabular px-4 py-2.5 text-right font-semibold text-slate-900">
                        {formatRupiah(row.saldoKredit)}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
              <tfoot>
                <tr className="border-t-2 border-slate-300 bg-slate-50 font-bold text-slate-900">
                  <td colSpan={3} className="px-4 py-3 text-right">
                    TOTAL NERACA SALDO (SEIMBANG)
                  </td>
                  <td className="font-mono-tabular px-4 py-3 text-right">
                    {formatRupiah(accounting.totalMutasiDebit)}
                  </td>
                  <td className="font-mono-tabular px-4 py-3 text-right">
                    {formatRupiah(accounting.totalMutasiKredit)}
                  </td>
                  <td className="font-mono-tabular px-4 py-3 text-right text-emerald-700">
                    {formatRupiah(accounting.totalSaldoDebit)}
                  </td>
                  <td className="font-mono-tabular px-4 py-3 text-right text-emerald-700">
                    {formatRupiah(accounting.totalSaldoKredit)}
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>
        </div>
      )}

      {/* TAB: LABA RUGI */}
      {tab === 'laba_rugi' && (
        <div className="rounded-lg border border-slate-200 bg-white">
          <div className="flex flex-col gap-3 border-b border-slate-200 p-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h3 className="text-sm font-semibold text-slate-900">
                Laporan Laba Rugi (Income Statement) · {accountingPeriodLabel}
              </h3>
              <p className="text-xs text-slate-500">
                Ringkasan pendapatan usaha dikurangi seluruh beban operasional dan administrasi.
              </p>
            </div>
            <div className="no-print flex flex-wrap items-center gap-2 shrink-0">
              <PrintActionControl recommendedMode="a4-portrait" />
              <button
                type="button"
                onClick={() => exportLabaRugiPdf(false)}
                className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
              >
                <FileDown className="h-3.5 w-3.5" />
                Ekspor PDF
              </button>
              {workspaceConnected && (
                <button
                  type="button"
                  onClick={() => exportLabaRugiPdf(true)}
                  className="inline-flex items-center gap-1.5 rounded-md px-3 py-2 text-xs font-medium text-white hover:opacity-90 whitespace-nowrap"
                  style={{ backgroundColor: companySettings.primaryColor }}
                >
                  <CloudUpload className="h-3.5 w-3.5" />
                  Simpan PDF ke Drive
                </button>
              )}
            </div>
          </div>

          <div className="p-4 sm:p-6">
            <div className="overflow-x-auto rounded-md border border-slate-200">
              <table className="w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-slate-600">
                    <th className="px-4 py-2.5 font-semibold">Kode Akun</th>
                    <th className="px-4 py-2.5 font-semibold">Komponen Laba Rugi</th>
                    <th className="px-4 py-2.5 text-right font-semibold">
                      Jumlah (Rp)
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  <tr className="bg-slate-50 font-bold text-slate-900">
                    <td colSpan={3} className="px-4 py-2">
                      A. PENDAPATAN
                    </td>
                  </tr>
                  {accounting.pendapatanItems.length === 0 ? (
                    <tr>
                      <td
                        colSpan={3}
                        className="px-4 py-3 text-slate-500 italic"
                      >
                        Tidak ada transaksi pendapatan pada periode ini.
                      </td>
                    </tr>
                  ) : (
                    accounting.pendapatanItems.map((item) => (
                      <tr key={item.kode}>
                        <td className="font-mono-tabular px-4 py-2.5 text-slate-600">
                          {item.kode}
                        </td>
                        <td className="px-4 py-2.5 text-slate-900">
                          {item.nama}
                        </td>
                        <td className="font-mono-tabular px-4 py-2.5 text-right font-medium text-emerald-700">
                          {formatRupiah(item.nilai)}
                        </td>
                      </tr>
                    ))
                  )}
                  <tr className="bg-emerald-50/40 font-semibold text-slate-900">
                    <td colSpan={2} className="px-4 py-2.5">
                      Total Pendapatan
                    </td>
                    <td className="font-mono-tabular px-4 py-2.5 text-right text-emerald-700">
                      {formatRupiah(accounting.totalPendapatan)}
                    </td>
                  </tr>

                  <tr className="bg-slate-50 font-bold text-slate-900">
                    <td colSpan={3} className="px-4 py-2">
                      B. BEBAN USAHA &amp; OPERASIONAL
                    </td>
                  </tr>
                  {accounting.bebanItems.length === 0 ? (
                    <tr>
                      <td
                        colSpan={3}
                        className="px-4 py-3 text-slate-500 italic"
                      >
                        Tidak ada beban tercatat pada periode ini.
                      </td>
                    </tr>
                  ) : (
                    accounting.bebanItems.map((item) => (
                      <tr key={item.kode}>
                        <td className="font-mono-tabular px-4 py-2.5 text-slate-600">
                          {item.kode}
                        </td>
                        <td className="px-4 py-2.5 text-slate-900">
                          {item.nama}
                        </td>
                        <td className="font-mono-tabular px-4 py-2.5 text-right font-medium text-red-700">
                          ({formatRupiah(item.nilai)})
                        </td>
                      </tr>
                    ))
                  )}
                  <tr className="bg-red-50/40 font-semibold text-slate-900">
                    <td colSpan={2} className="px-4 py-2.5">
                      Total Beban
                    </td>
                    <td className="font-mono-tabular px-4 py-2.5 text-right text-red-700">
                      ({formatRupiah(accounting.totalBeban)})
                    </td>
                  </tr>
                </tbody>
                <tfoot>
                  <tr className="border-t-2 border-slate-300 bg-slate-100 text-sm font-bold">
                    <td colSpan={2} className="px-4 py-3 text-slate-900">
                      {accounting.labaBersih >= 0
                        ? 'LABA BERSIH PERIODE (A - B)'
                        : 'RUGI BERSIH PERIODE (A - B)'}
                    </td>
                    <td
                      className={`font-mono-tabular px-4 py-3 text-right ${
                        accounting.labaBersih >= 0
                          ? 'text-emerald-700'
                          : 'text-red-700'
                      }`}
                    >
                      {formatRupiah(accounting.labaBersih)}
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB: LAPORAN PERIODIK */}
      {tab === 'reports' && (
        <div className="rounded-lg border border-slate-200 bg-white p-4 space-y-5">
          <div className="no-print flex flex-col gap-3 border-b border-slate-100 pb-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex flex-wrap items-center gap-1 rounded-md bg-slate-100 p-1">
              {(['Harian', 'Mingguan', 'Bulanan', 'Tahunan'] as PeriodMode[]).map(
                (mode) => (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => setPeriodMode(mode)}
                    className={`rounded px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                      periodMode === mode
                        ? 'bg-white text-slate-900 shadow-sm'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {mode}
                  </button>
                )
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {(periodMode === 'Harian' || periodMode === 'Mingguan') && (
                <input
                  type="date"
                  value={selectedDay}
                  onChange={(e) => setSelectedDay(e.target.value)}
                  className="font-mono-tabular rounded-md border border-slate-300 px-2.5 py-1.5 text-xs text-slate-900"
                />
              )}
              {periodMode === 'Bulanan' && (
                <input
                  type="month"
                  value={selectedMonth}
                  onChange={(e) => setSelectedMonth(e.target.value)}
                  className="font-mono-tabular rounded-md border border-slate-300 px-2.5 py-1.5 text-xs text-slate-900"
                />
              )}
              {periodMode === 'Tahunan' && (
                <input
                  type="number"
                  min="2020"
                  max="2099"
                  value={selectedYear}
                  onChange={(e) => setSelectedYear(e.target.value)}
                  className="font-mono-tabular w-24 rounded-md border border-slate-300 px-2.5 py-1.5 text-xs text-slate-900"
                />
              )}

              <PrintActionControl recommendedMode="a4-portrait" compact />

              <button
                type="button"
                onClick={() =>
                  handleDownloadPdf(periodReport.matched, periodReport.label)
                }
                className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
              >
                <FileDown className="h-3.5 w-3.5" />
                Ekspor PDF
              </button>

              {workspaceConnected && (
                <button
                  type="button"
                  onClick={() =>
                    handleSavePdfDrive(periodReport.matched, periodReport.label)
                  }
                  className="inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium text-white hover:opacity-90 whitespace-nowrap"
                  style={{ backgroundColor: companySettings.primaryColor }}
                >
                  <CloudUpload className="h-3.5 w-3.5" />
                  Simpan PDF ke Drive
                </button>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div className="rounded-md border border-slate-200 bg-slate-50 p-3.5">
              <div className="text-[11px] font-medium text-slate-500">
                Pemasukan · {periodReport.label}
              </div>
              <div className="font-mono-tabular mt-1 text-lg font-bold text-emerald-700">
                {formatRupiah(periodReport.pemasukan)}
              </div>
            </div>
            <div className="rounded-md border border-slate-200 bg-slate-50 p-3.5">
              <div className="text-[11px] font-medium text-slate-500">
                Pengeluaran · {periodReport.label}
              </div>
              <div className="font-mono-tabular mt-1 text-lg font-bold text-red-700">
                {formatRupiah(periodReport.pengeluaran)}
              </div>
            </div>
            <div className="rounded-md border border-slate-200 bg-slate-50 p-3.5">
              <div className="text-[11px] font-medium text-slate-500">
                Surplus / Defisit Bersih
              </div>
              <div className="font-mono-tabular mt-1 text-lg font-bold text-slate-900">
                {formatRupiah(periodReport.saldo)}
              </div>
            </div>
          </div>

          <div className="print-hide-continuous">
            <MonthlyFinanceTrendChart records={records} />
          </div>

          {periodReport.buckets.length > 0 && (
            <div>
              <h4 className="mb-2 text-xs font-semibold text-slate-800">
                Rekapitulasi per {periodMode === 'Tahunan' ? 'Bulan' : 'Tanggal'}
              </h4>
              <div className="overflow-x-auto rounded-md border border-slate-200">
                <table className="w-full border-collapse text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50 text-slate-600">
                      <th className="px-3.5 py-2 font-semibold">Periode</th>
                      <th className="px-3.5 py-2 text-right font-semibold">
                        Pemasukan
                      </th>
                      <th className="px-3.5 py-2 text-right font-semibold">
                        Pengeluaran
                      </th>
                      <th className="px-3.5 py-2 text-right font-semibold">
                        Selisih
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {periodReport.buckets.map((b) => (
                      <tr key={b.key}>
                        <td className="font-mono-tabular px-3.5 py-2 font-medium text-slate-900">
                          {b.key}
                        </td>
                        <td className="font-mono-tabular px-3.5 py-2 text-right text-emerald-700">
                          {formatRupiah(b.pemasukan)}
                        </td>
                        <td className="font-mono-tabular px-3.5 py-2 text-right text-red-700">
                          {formatRupiah(b.pengeluaran)}
                        </td>
                        <td className="font-mono-tabular px-3.5 py-2 text-right font-semibold text-slate-900">
                          {formatRupiah(b.pemasukan - b.pengeluaran)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          <div>
            <h4 className="mb-2 text-xs font-semibold text-slate-800">
              Rincian Transaksi ({periodReport.matched.length})
            </h4>
            <div className="overflow-x-auto rounded-md border border-slate-200">
              <table className="w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-slate-600">
                    <th className="px-3.5 py-2 font-semibold">Tanggal</th>
                    <th className="px-3.5 py-2 font-semibold">Keterangan</th>
                    <th className="px-3.5 py-2 font-semibold">Kategori</th>
                    <th className="px-3.5 py-2 text-right font-semibold">
                      Nominal
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {periodReport.matched.length === 0 ? (
                    <tr>
                      <td
                        colSpan={4}
                        className="px-4 py-6 text-center text-slate-500"
                      >
                        Tidak ada transaksi keuangan pada periode{' '}
                        {periodReport.label}.
                      </td>
                    </tr>
                  ) : (
                    periodReport.matched.map((r) => (
                      <tr key={r.id}>
                        <td className="font-mono-tabular px-3.5 py-2 text-slate-600">
                          {r.tanggal}
                        </td>
                        <td className="px-3.5 py-2 font-medium text-slate-900">
                          {r.deskripsi}
                        </td>
                        <td className="px-3.5 py-2 text-slate-600">
                          {r.kategori}
                        </td>
                        <td
                          className={`font-mono-tabular px-3.5 py-2 text-right font-semibold ${
                            r.jenis === 'Pemasukan'
                              ? 'text-emerald-700'
                              : 'text-red-700'
                          }`}
                        >
                          {r.jenis === 'Pemasukan' ? '+ ' : '- '}
                          {formatRupiah(r.nominal)}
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

      {/* TAB: VERIFIKASI PETTY CASH DALAM TAMPILAN FINANCE */}
      {tab === 'petty_cash' && (
        <PettyCashSection
          requests={pettyCashRequests}
          companySettings={companySettings}
          canSubmit={canSubmitPettyCash}
          canFinanceReview={canEdit}
          canOwnerDecide={canOwnerDecidePettyCash}
          onSubmitNew={onSubmitPettyCash}
          onResubmit={onResubmitPettyCash}
          onFinanceReview={onFinanceReviewPettyCash}
          onOwnerDecision={onOwnerDecisionPettyCash}
          onRevert={onRevertPettyCash}
        />
      )}

      {/* TAB: UPDATE OPERASIONAL */}
      {tab === 'ops_updates' && (
        <div className="rounded-lg border border-slate-200 bg-white overflow-x-auto">
          <div className="flex items-center justify-between border-b border-slate-100 bg-slate-50/50 px-4 py-2.5 text-xs text-slate-600">
            <span>
              Daftar kegiatan operasional yang diperbarui oleh Admin Operasional untuk dipantau dan diverifikasi oleh tim Keuangan.
            </span>
            <PrintActionControl recommendedMode="a4-portrait" compact />
          </div>
          <table className="w-full border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-slate-600">
                <th className="px-4 py-2.5 font-semibold">
                  Kegiatan Operasional
                </th>
                <th className="px-4 py-2.5 font-semibold">Status Ops</th>
                <th className="px-4 py-2.5 text-right font-semibold">
                  Estimasi Biaya
                </th>
                <th className="px-4 py-2.5 font-semibold">Status Keuangan</th>
                {canEdit && (
                  <th className="no-print px-4 py-2.5 text-right font-semibold">
                    Verifikasi Finance
                  </th>
                )}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {operationalUpdates.map((ops) => (
                <tr key={ops.id} className="hover:bg-slate-50/70">
                  <td className="px-4 py-3 align-top">
                    <div className="font-medium text-slate-900">{ops.judul}</div>
                    <div className="mt-0.5 text-[11px] text-slate-500">
                      {ops.divisi} · PIC {ops.pic} · Update {ops.updatedAt}
                    </div>
                  </td>
                  <td className="px-4 py-3 align-top font-medium text-slate-700">
                    {ops.status}
                  </td>
                  <td className="font-mono-tabular px-4 py-3 text-right align-top font-semibold text-slate-900">
                    {formatRupiah(ops.estimasiBiaya)}
                  </td>
                  <td className="px-4 py-3 align-top">
                    <span
                      className={`font-medium ${
                        ops.statusKeuangan === 'Disetujui Finance'
                          ? 'text-emerald-700'
                          : ops.statusKeuangan === 'Menunggu Verifikasi'
                          ? 'text-amber-700'
                          : 'text-slate-500'
                      }`}
                    >
                      {ops.statusKeuangan}
                    </span>
                  </td>
                  {canEdit && (
                    <td className="no-print px-4 py-3 text-right align-top">
                      {ops.statusKeuangan !== 'Disetujui Finance' ? (
                        <button
                          type="button"
                          onClick={() =>
                            onVerifyOperational(ops.id, 'Disetujui Finance')
                          }
                          className="inline-flex items-center gap-1 rounded border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-[11px] font-medium text-emerald-700 hover:bg-emerald-100 whitespace-nowrap"
                        >
                          <CheckCircle2 className="h-3 w-3" />
                          Setujui Anggaran
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() =>
                            onVerifyOperational(ops.id, 'Menunggu Verifikasi')
                          }
                          className="inline-flex items-center gap-1 rounded border border-stone-300 bg-white px-2.5 py-1 text-[11px] font-medium text-stone-700 hover:bg-stone-50 whitespace-nowrap"
                        >
                          <RotateCcw className="h-3 w-3" />
                          Kembalikan Verifikasi
                        </button>
                      )}
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Modal: Catat Transaksi Keuangan (Nominal mulai dari 0 tanpa batasan) */}
      {formOpen && canEdit && (
        <div
          className="no-print fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-lg rounded-lg border border-slate-200 bg-white p-6 shadow-lg">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-base font-semibold text-slate-900">
                Catat Transaksi Keuangan
              </h3>
              <button
                type="button"
                onClick={() => setFormOpen(false)}
                className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="mt-4 space-y-3.5 text-xs">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block font-semibold text-slate-700">
                    Jenis Transaksi
                  </label>
                  <select
                    value={jenis}
                    onChange={(e) =>
                      setJenis(e.target.value as 'Pemasukan' | 'Pengeluaran')
                    }
                    className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-700 focus:outline-none"
                  >
                    <option value="Pemasukan">Pemasukan</option>
                    <option value="Pengeluaran">Pengeluaran</option>
                  </select>
                </div>
                <div>
                  <label className="mb-1 block font-semibold text-slate-700">
                    Tanggal
                  </label>
                  <input
                    type="date"
                    required
                    value={tanggal}
                    onChange={(e) => setTanggal(e.target.value)}
                    className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-blue-700 focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block font-semibold text-slate-700">
                    Kategori
                  </label>
                  <input
                    type="text"
                    required
                    value={kategori}
                    onChange={(e) => setKategori(e.target.value)}
                    placeholder="Contoh: Penjualan B2B / Distribusi"
                    className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-blue-700 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-semibold text-slate-700">
                    Nominal (Rp, mulai 0)
                  </label>
                  <input
                    type="number"
                    required
                    min="0"
                    step="any"
                    value={nominal}
                    onChange={(e) => setNominal(e.target.value)}
                    placeholder="0"
                    className="font-mono-tabular w-full rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-blue-700 focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block font-semibold text-slate-700">
                  Deskripsi Transaksi
                </label>
                <input
                  type="text"
                  required
                  value={deskripsi}
                  onChange={(e) => setDeskripsi(e.target.value)}
                  placeholder="Contoh: Pembayaran vendor atau pelunasan invoice"
                  className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-blue-700 focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block font-semibold text-slate-700">
                    Tautkan Kegiatan Operasional (Opsional)
                  </label>
                  <select
                    value={referensiOpsId}
                    onChange={(e) => setReferensiOpsId(e.target.value)}
                    className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-700 focus:outline-none"
                  >
                    <option value="">Tidak ada referensi</option>
                    {operationalUpdates.map((o) => (
                      <option key={o.id} value={o.id}>
                        {o.id} — {o.judul}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block font-semibold text-slate-700">
                    Status Verifikasi
                  </label>
                  <select
                    value={statusVerifikasi}
                    onChange={(e) =>
                      setStatusVerifikasi(
                        e.target.value as 'Terverifikasi' | 'Menunggu Verifikasi'
                      )
                    }
                    className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-700 focus:outline-none"
                  >
                    <option value="Terverifikasi">Terverifikasi</option>
                    <option value="Menunggu Verifikasi">
                      Menunggu Verifikasi
                    </option>
                  </select>
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setFormOpen(false)}
                  className="rounded-md border border-slate-300 bg-white px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="rounded-md px-4 py-2 text-xs font-medium text-white hover:opacity-90 disabled:opacity-60"
                  style={{ backgroundColor: companySettings.primaryColor }}
                >
                  {submitting ? 'Menyimpan...' : 'Simpan Transaksi'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Tambah Entri Jurnal Umum Manual */}
      {journalModalOpen && canEdit && (
        <div
          className="no-print fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-lg rounded-lg border border-slate-200 bg-white p-6 shadow-lg">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-base font-semibold text-slate-900">
                Tambah Entri Jurnal Umum Manual
              </h3>
              <button
                type="button"
                onClick={() => setJournalModalOpen(false)}
                className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form
              onSubmit={handleJournalSubmit}
              className="mt-4 space-y-3.5 text-xs"
            >
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block font-semibold text-slate-700">
                    Tanggal
                  </label>
                  <input
                    type="date"
                    required
                    value={jTanggal}
                    onChange={(e) => setJTanggal(e.target.value)}
                    className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-900"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-semibold text-slate-700">
                    Nomor Bukti (Opsional)
                  </label>
                  <input
                    type="text"
                    value={jNomorBukti}
                    onChange={(e) => setJNomorBukti(e.target.value)}
                    placeholder="Contoh: BM-2025-002"
                    className="font-mono-tabular w-full rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-900"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block font-semibold text-slate-700">
                    Akun Debit
                  </label>
                  <select
                    value={jDebitKode}
                    onChange={(e) => setJDebitKode(e.target.value)}
                    className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900"
                  >
                    {CHART_OF_ACCOUNTS.map((acc) => (
                      <option key={acc.kode} value={acc.kode}>
                        {acc.kode} — {acc.nama}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block font-semibold text-slate-700">
                    Akun Kredit
                  </label>
                  <select
                    value={jKreditKode}
                    onChange={(e) => setJKreditKode(e.target.value)}
                    className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900"
                  >
                    {CHART_OF_ACCOUNTS.map((acc) => (
                      <option key={acc.kode} value={acc.kode}>
                        {acc.kode} — {acc.nama}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="mb-1 block font-semibold text-slate-700">
                  Nominal (Rp, mulai 0)
                </label>
                <input
                  type="number"
                  required
                  min="0"
                  step="any"
                  value={jNominal}
                  onChange={(e) => setJNominal(e.target.value)}
                  placeholder="0"
                  className="font-mono-tabular w-full rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-900"
                />
              </div>

              <div>
                <label className="mb-1 block font-semibold text-slate-700">
                  Keterangan Jurnal
                </label>
                <input
                  type="text"
                  required
                  value={jKeterangan}
                  onChange={(e) => setJKeterangan(e.target.value)}
                  placeholder="Contoh: Pengisian ulang kas kecil (Petty Cash) / Penyesuaian modal"
                  className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-900"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setJournalModalOpen(false)}
                  className="rounded-md border border-slate-300 bg-white px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="rounded-md px-4 py-2 text-xs font-medium text-white hover:opacity-90 disabled:opacity-60"
                  style={{ backgroundColor: companySettings.primaryColor }}
                >
                  {submitting ? 'Menyimpan...' : 'Simpan Entri Jurnal'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ConfirmationModal
        open={Boolean(deleteTarget)}
        title="Hapus Transaksi Keuangan?"
        description={
          deleteTarget
            ? `Anda akan menghapus catatan "${deleteTarget.deskripsi}" (${formatRupiah(deleteTarget.nominal)}).`
            : ''
        }
        variant="danger"
        confirmLabel="Hapus Transaksi"
        onCancel={() => setDeleteTarget(null)}
        onConfirm={async () => {
          if (!deleteTarget) return;
          await onDelete(deleteTarget.id);
          setDeleteTarget(null);
        }}
      />
    </div>
  );
};
