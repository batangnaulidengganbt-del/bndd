import { FinancialRecord, ManualJournalEntry } from '../types';

export interface AccountDef {
  kode: string;
  nama: string;
  kategoriAkun: 'Aset' | 'Kewajiban' | 'Ekuitas' | 'Pendapatan' | 'Beban';
}

export const CHART_OF_ACCOUNTS: AccountDef[] = [
  { kode: '1101', nama: 'Kas & Bank Perusahaan', kategoriAkun: 'Aset' },
  { kode: '1102', nama: 'Kas Kecil (Petty Cash)', kategoriAkun: 'Aset' },
  { kode: '1201', nama: 'Piutang Usaha', kategoriAkun: 'Aset' },
  { kode: '2101', nama: 'Utang Usaha & Vendor', kategoriAkun: 'Kewajiban' },
  { kode: '3101', nama: 'Modal Disetor Pemilik', kategoriAkun: 'Ekuitas' },
  { kode: '4101', nama: 'Pendapatan Usaha', kategoriAkun: 'Pendapatan' },
  { kode: '4102', nama: 'Pendapatan Proyek', kategoriAkun: 'Pendapatan' },
  { kode: '5101', nama: 'Beban Pengadaan & Operasional', kategoriAkun: 'Beban' },
  { kode: '5102', nama: 'Beban Distribusi & Armada', kategoriAkun: 'Beban' },
  { kode: '5103', nama: 'Beban Utilitas & Listrik', kategoriAkun: 'Beban' },
  { kode: '5104', nama: 'Beban Gaji & BPJS', kategoriAkun: 'Beban' },
  { kode: '5105', nama: 'Beban Pemeliharaan & Umum', kategoriAkun: 'Beban' },
];

export interface JournalRow {
  rowKey: string;
  tanggal: string;
  ref: string;
  akunKode: string;
  akunNama: string;
  keterangan: string;
  debit: number;
  kredit: number;
  isManual: boolean;
  manualId?: string;
}

export interface TrialBalanceRow {
  kode: string;
  nama: string;
  kategoriAkun: AccountDef['kategoriAkun'];
  mutasiDebit: number;
  mutasiKredit: number;
  saldoDebit: number;
  saldoKredit: number;
}

export interface IncomeStatementLine {
  kode: string;
  nama: string;
  nilai: number;
}

export interface AccountingStatements {
  journalRows: JournalRow[];
  totalDebit: number;
  totalKredit: number;
  trialBalance: TrialBalanceRow[];
  totalMutasiDebit: number;
  totalMutasiKredit: number;
  totalSaldoDebit: number;
  totalSaldoKredit: number;
  pendapatanItems: IncomeStatementLine[];
  totalPendapatan: number;
  bebanItems: IncomeStatementLine[];
  totalBeban: number;
  labaBersih: number;
}

function resolveAccountMeta(kode: string, fallbackNama?: string): AccountDef {
  const found = CHART_OF_ACCOUNTS.find((a) => a.kode === kode);
  if (found) return found;
  let kategoriAkun: AccountDef['kategoriAkun'] = 'Beban';
  if (kode.startsWith('1')) kategoriAkun = 'Aset';
  else if (kode.startsWith('2')) kategoriAkun = 'Kewajiban';
  else if (kode.startsWith('3')) kategoriAkun = 'Ekuitas';
  else if (kode.startsWith('4')) kategoriAkun = 'Pendapatan';
  return {
    kode,
    nama: fallbackNama || `Akun ${kode}`,
    kategoriAkun,
  };
}

function mapFinancialCategoryAccount(
  jenis: FinancialRecord['jenis'],
  kategori: string
): AccountDef {
  const k = kategori.toLowerCase();
  if (jenis === 'Pemasukan') {
    if (k.includes('modal') || k.includes('ekuitas')) {
      return resolveAccountMeta('3101');
    }
    if (k.includes('proyek') || k.includes('kontrak')) {
      return resolveAccountMeta('4102');
    }
    return resolveAccountMeta('4101');
  }

  if (k.includes('distribusi') || k.includes('armada') || k.includes('transport') || k.includes('logistik')) {
    return resolveAccountMeta('5102');
  }
  if (k.includes('utilitas') || k.includes('listrik') || k.includes('air') || k.includes('internet')) {
    return resolveAccountMeta('5103');
  }
  if (k.includes('gaji') || k.includes('bpjs') || k.includes('upah') || k.includes('tunjangan')) {
    return resolveAccountMeta('5104');
  }
  if (k.includes('pemeliharaan') || k.includes('maintenance') || k.includes('umum') || k.includes('kantor')) {
    return resolveAccountMeta('5105');
  }
  return resolveAccountMeta('5101');
}

export function buildAccountingStatements(
  financialRecords: FinancialRecord[],
  manualJournals: ManualJournalEntry[],
  periodPrefix = ''
): AccountingStatements {
  const prefix = periodPrefix.trim();
  const filteredFin = prefix
    ? financialRecords.filter((f) => f.tanggal.startsWith(prefix))
    : financialRecords;
  const filteredManual = prefix
    ? manualJournals.filter((j) => j.tanggal.startsWith(prefix))
    : manualJournals;

  const journalRows: JournalRow[] = [];

  for (const rec of filteredFin) {
    const mapped = mapFinancialCategoryAccount(rec.jenis, rec.kategori);
    const kasAcc = rec.kategori.toLowerCase().includes('petty')
      ? resolveAccountMeta('1102')
      : resolveAccountMeta('1101');

    if (rec.jenis === 'Pemasukan') {
      journalRows.push({
        rowKey: `${rec.id}-D`,
        tanggal: rec.tanggal,
        ref: rec.id,
        akunKode: kasAcc.kode,
        akunNama: kasAcc.nama,
        keterangan: rec.deskripsi,
        debit: rec.nominal,
        kredit: 0,
        isManual: false,
      });
      journalRows.push({
        rowKey: `${rec.id}-K`,
        tanggal: rec.tanggal,
        ref: rec.id,
        akunKode: mapped.kode,
        akunNama: mapped.nama,
        keterangan: `${rec.kategori} — ${rec.deskripsi}`,
        debit: 0,
        kredit: rec.nominal,
        isManual: false,
      });
    } else {
      journalRows.push({
        rowKey: `${rec.id}-D`,
        tanggal: rec.tanggal,
        ref: rec.id,
        akunKode: mapped.kode,
        akunNama: mapped.nama,
        keterangan: rec.deskripsi,
        debit: rec.nominal,
        kredit: 0,
        isManual: false,
      });
      journalRows.push({
        rowKey: `${rec.id}-K`,
        tanggal: rec.tanggal,
        ref: rec.id,
        akunKode: kasAcc.kode,
        akunNama: kasAcc.nama,
        keterangan: `Pembayaran ${rec.kategori} — ${rec.deskripsi}`,
        debit: 0,
        kredit: rec.nominal,
        isManual: false,
      });
    }
  }

  for (const entry of filteredManual) {
    journalRows.push({
      rowKey: `${entry.id}-D`,
      tanggal: entry.tanggal,
      ref: entry.nomorBukti || entry.id,
      akunKode: entry.akunDebitKode,
      akunNama: entry.akunDebitNama,
      keterangan: entry.keterangan,
      debit: entry.nominal,
      kredit: 0,
      isManual: true,
      manualId: entry.id,
    });
    journalRows.push({
      rowKey: `${entry.id}-K`,
      tanggal: entry.tanggal,
      ref: entry.nomorBukti || entry.id,
      akunKode: entry.akunKreditKode,
      akunNama: entry.akunKreditNama,
      keterangan: entry.keterangan,
      debit: 0,
      kredit: entry.nominal,
      isManual: true,
      manualId: entry.id,
    });
  }

  // Sort chronologically descending (newest transactions at top, keeping Debit before Kredit for each pair)
  journalRows.sort((a, b) => {
    const dateDiff = b.tanggal.localeCompare(a.tanggal);
    if (dateDiff !== 0) return dateDiff;
    const refDiff = a.ref.localeCompare(b.ref);
    if (refDiff !== 0) return refDiff;
    return b.debit - a.debit;
  });

  const totalDebit = journalRows.reduce((s, r) => s + r.debit, 0);
  const totalKredit = journalRows.reduce((s, r) => s + r.kredit, 0);

  // Aggregate into Trial Balance (Neraca Saldo)
  const accountTotals = new Map<
    string,
    { def: AccountDef; mutasiDebit: number; mutasiKredit: number }
  >();

  for (const row of journalRows) {
    const existing = accountTotals.get(row.akunKode);
    if (existing) {
      existing.mutasiDebit += row.debit;
      existing.mutasiKredit += row.kredit;
    } else {
      accountTotals.set(row.akunKode, {
        def: resolveAccountMeta(row.akunKode, row.akunNama),
        mutasiDebit: row.debit,
        mutasiKredit: row.kredit,
      });
    }
  }

  const trialBalance: TrialBalanceRow[] = Array.from(accountTotals.values())
    .sort((a, b) => a.def.kode.localeCompare(b.def.kode))
    .map(({ def, mutasiDebit, mutasiKredit }) => {
      const net = mutasiDebit - mutasiKredit;
      return {
        kode: def.kode,
        nama: def.nama,
        kategoriAkun: def.kategoriAkun,
        mutasiDebit,
        mutasiKredit,
        saldoDebit: net >= 0 ? net : 0,
        saldoKredit: net < 0 ? Math.abs(net) : 0,
      };
    });

  const totalMutasiDebit = trialBalance.reduce((s, r) => s + r.mutasiDebit, 0);
  const totalMutasiKredit = trialBalance.reduce((s, r) => s + r.mutasiKredit, 0);
  const totalSaldoDebit = trialBalance.reduce((s, r) => s + r.saldoDebit, 0);
  const totalSaldoKredit = trialBalance.reduce((s, r) => s + r.saldoKredit, 0);

  // Income Statement (Laba Rugi)
  const pendapatanItems: IncomeStatementLine[] = trialBalance
    .filter((r) => r.kategoriAkun === 'Pendapatan')
    .map((r) => ({
      kode: r.kode,
      nama: r.nama,
      nilai: r.mutasiKredit - r.mutasiDebit,
    }));

  const bebanItems: IncomeStatementLine[] = trialBalance
    .filter((r) => r.kategoriAkun === 'Beban')
    .map((r) => ({
      kode: r.kode,
      nama: r.nama,
      nilai: r.mutasiDebit - r.mutasiKredit,
    }));

  const totalPendapatan = pendapatanItems.reduce((s, i) => s + i.nilai, 0);
  const totalBeban = bebanItems.reduce((s, i) => s + i.nilai, 0);
  const labaBersih = totalPendapatan - totalBeban;

  return {
    journalRows,
    totalDebit,
    totalKredit,
    trialBalance,
    totalMutasiDebit,
    totalMutasiKredit,
    totalSaldoDebit,
    totalSaldoKredit,
    pendapatanItems,
    totalPendapatan,
    bebanItems,
    totalBeban,
    labaBersih,
  };
}
