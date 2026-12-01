import * as XLSX from 'xlsx';
import { CompanySettings, WeighbridgeRecord } from '../types';
import { getRecordDurationLabel } from './timbanganDuration';

function buildRows(records: WeighbridgeRecord[]) {
  return records.map((r) => ({
    ID: r.id,
    'Nomor Antrian': r.nomorAntrian || '-',
    'Nomor SPB': r.nomorSpb,
    Tanggal: r.tanggal,
    'Jam Masuk': r.jamMasuk || r.jam || '-',
    'Jam Keluar': r.jamKeluar || '-',
    'Lama di Area': getRecordDurationLabel(r),
    'Plat Mobil': r.platMobil,
    'Nama Supir': r.namaSupir,
    'Komoditas / Muatan': r.komoditas,
    'Berat Bruto (kg)': r.beratBruto,
    'Berat Tarra (kg)': r.beratTarra,
    'Berat Netto (kg)': r.beratNetto,
    'Foto Masuk': r.fotoMasuk ? 'Ada' : '-',
    'Keterangan Foto Masuk': r.keteranganFotoMasuk || '-',
    'Foto Keluar': r.fotoKeluar ? 'Ada' : '-',
    'Keterangan Foto Keluar': r.keteranganFotoKeluar || '-',
    'Admin Timbangan': r.namaAdmin,
    'TTD Supir': r.ttdSupir ? 'Digital' : 'Manual',
    'TTD Admin': r.ttdAdmin ? 'Digital' : 'Manual',
    Catatan: r.catatan || '',
  }));
}

function computeTotals(records: WeighbridgeRecord[]) {
  return {
    totalTimbangan: records.length,
    totalBruto: Number(
      records.reduce((s, r) => s + r.beratBruto, 0).toFixed(2)
    ),
    totalTarra: Number(
      records.reduce((s, r) => s + r.beratTarra, 0).toFixed(2)
    ),
    totalNetto: Number(
      records.reduce((s, r) => s + r.beratNetto, 0).toFixed(2)
    ),
  };
}

function buildFileBaseName(dateFilter?: string): string {
  const stamp = new Date().toISOString().slice(0, 10);
  return dateFilter
    ? `rekap-timbangan-${dateFilter}`
    : `rekap-timbangan-${stamp}`;
}

export function downloadTimbanganCsv(
  records: WeighbridgeRecord[],
  dateFilter?: string
): void {
  const headers = [
    'ID',
    'Nomor Antrian',
    'Nomor SPB',
    'Tanggal',
    'Jam Masuk',
    'Jam Keluar',
    'Lama di Area',
    'Plat Mobil',
    'Nama Supir',
    'Komoditas / Muatan',
    'Berat Bruto (kg)',
    'Berat Tarra (kg)',
    'Berat Netto (kg)',
    'Foto Masuk',
    'Keterangan Foto Masuk',
    'Foto Keluar',
    'Keterangan Foto Keluar',
    'Admin Timbangan',
    'TTD Supir',
    'TTD Admin',
    'Catatan',
  ];

  const totals = computeTotals(records);

  const dataRows = records.map((r) => [
    r.id,
    r.nomorAntrian || '-',
    r.nomorSpb,
    r.tanggal,
    r.jamMasuk || r.jam || '-',
    r.jamKeluar || '-',
    getRecordDurationLabel(r),
    r.platMobil,
    r.namaSupir,
    r.komoditas,
    r.beratBruto,
    r.beratTarra,
    r.beratNetto,
    r.fotoMasuk ? 'Ada' : '-',
    r.keteranganFotoMasuk || '-',
    r.fotoKeluar ? 'Ada' : '-',
    r.keteranganFotoKeluar || '-',
    r.namaAdmin,
    r.ttdSupir ? 'Digital' : 'Manual',
    r.ttdAdmin ? 'Digital' : 'Manual',
    r.catatan || '',
  ]);

  const totalRow = [
    '',
    '',
    `TOTAL (${totals.totalTimbangan} Timbangan)`,
    '',
    '',
    '',
    '',
    '',
    '',
    '',
    totals.totalBruto,
    totals.totalTarra,
    totals.totalNetto,
    '',
    '',
    '',
    '',
    '',
    '',
    '',
    '',
  ];

  const escapeCsvCell = (val: string | number) =>
    `"${String(val).replace(/"/g, '""')}"`;

  const csvContent = [headers, ...dataRows, totalRow]
    .map((row) => row.map(escapeCsvCell).join(','))
    .join('\r\n');

  const blob = new Blob([`\uFEFF${csvContent}`], {
    type: 'text/csv;charset=utf-8;',
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `${buildFileBaseName(dateFilter)}.csv`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export function downloadTimbanganExcel(
  companySettings: CompanySettings,
  records: WeighbridgeRecord[],
  dateFilter?: string
): void {
  const totals = computeTotals(records);
  const rows = buildRows(records);

  const totalRowObj = {
    ID: '',
    'Nomor Antrian': '',
    'Nomor SPB': `TOTAL (${totals.totalTimbangan} Timbangan)`,
    Tanggal: '',
    'Jam Masuk': '',
    'Jam Keluar': '',
    'Lama di Area': '',
    'Plat Mobil': '',
    'Nama Supir': '',
    'Komoditas / Muatan': '',
    'Berat Bruto (kg)': totals.totalBruto,
    'Berat Tarra (kg)': totals.totalTarra,
    'Berat Netto (kg)': totals.totalNetto,
    'Foto Masuk': '',
    'Keterangan Foto Masuk': '',
    'Foto Keluar': '',
    'Keterangan Foto Keluar': '',
    'Admin Timbangan': '',
    'TTD Supir': '',
    'TTD Admin': '',
    Catatan: '',
  };

  const rekapSheet = XLSX.utils.json_to_sheet([...rows, totalRowObj]);
  rekapSheet['!cols'] = [
    { wch: 12 }, // ID
    { wch: 14 }, // Nomor Antrian
    { wch: 20 }, // Nomor SPB
    { wch: 12 }, // Tanggal
    { wch: 11 }, // Jam Masuk
    { wch: 11 }, // Jam Keluar
    { wch: 20 }, // Lama di Area
    { wch: 14 }, // Plat Mobil
    { wch: 22 }, // Nama Supir
    { wch: 24 }, // Komoditas
    { wch: 16 }, // Bruto
    { wch: 16 }, // Tarra
    { wch: 16 }, // Netto
    { wch: 12 }, // Foto Masuk
    { wch: 28 }, // Ket. Foto Masuk
    { wch: 12 }, // Foto Keluar
    { wch: 28 }, // Ket. Foto Keluar
    { wch: 20 }, // Admin
    { wch: 12 }, // TTD Supir
    { wch: 12 }, // TTD Admin
    { wch: 28 }, // Catatan
  ];

  const summaryRows = [
    { Keterangan: 'Nama Perusahaan', Nilai: companySettings.companyName },
    { Keterangan: 'Owner', Nilai: companySettings.ownerName },
    {
      Keterangan: 'Filter Tanggal',
      Nilai: dateFilter ? dateFilter : 'Semua Tanggal',
    },
    {
      Keterangan: 'Waktu Ekspor',
      Nilai: new Date().toLocaleString('id-ID'),
    },
    { Keterangan: 'Total Timbangan (SPB)', Nilai: totals.totalTimbangan },
    { Keterangan: 'Total Berat Bruto (kg)', Nilai: totals.totalBruto },
    { Keterangan: 'Total Berat Tarra (kg)', Nilai: totals.totalTarra },
    { Keterangan: 'Total Berat Netto (kg)', Nilai: totals.totalNetto },
  ];
  const summarySheet = XLSX.utils.json_to_sheet(summaryRows);
  summarySheet['!cols'] = [{ wch: 28 }, { wch: 36 }];

  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, rekapSheet, 'Rekap Timbangan');
  XLSX.utils.book_append_sheet(workbook, summarySheet, 'Ringkasan');

  XLSX.writeFile(workbook, `${buildFileBaseName(dateFilter)}.xlsx`);
}

export function downloadTimbanganSlipContinuousExcel(
  companySettings: CompanySettings,
  record: WeighbridgeRecord,
  adminNamaFallback = 'Admin Timbangan'
): void {
  const jamMasuk = record.jamMasuk || record.jam || '-';
  const jamKeluar = record.jamKeluar || '-';
  const durasiArea = getRecordDurationLabel(record);
  const adminName = record.namaAdmin || adminNamaFallback;

  const sheetData: Array<Array<string | number>> = [
    [
      companySettings.companyName || 'Perusahaan Anda',
      '',
      '',
      'SLIP TIMBANGAN (CONTINUOUS 9.5" x 5.5")',
    ],
    [
      `Owner: ${companySettings.ownerName || '-'}`,
      '',
      `Antrian: ${record.nomorAntrian || '-'} | No. SPB: ${record.nomorSpb}`,
      `Tanggal: ${record.tanggal} (${record.id})`,
    ],
    [
      '------------------------------------------------------------------------------------',
      '',
      '',
      '',
    ],
    ['DATA KENDARAAN & SUPIR', '', 'HASIL TIMBANGAN (KG)', ''],
    ['Plat Mobil', record.platMobil, 'Berat Bruto (kg)', record.beratBruto],
    ['Nama Supir', record.namaSupir, 'Berat Tarra (kg)', record.beratTarra],
    ['Komoditas / Muatan', record.komoditas, 'Berat Netto (kg)', record.beratNetto],
    [
      'Jam Masuk / Keluar',
      `${jamMasuk} / ${jamKeluar}`,
      'Lama di Area Tambang',
      durasiArea,
    ],
    [
      'Ket. Foto Masuk',
      record.keteranganFotoMasuk || (record.fotoMasuk ? 'Foto terlampir' : '-'),
      'Ket. Foto Keluar',
      record.keteranganFotoKeluar || (record.fotoKeluar ? 'Foto terlampir' : '-'),
    ],
    ['Catatan', record.catatan || '-', '', ''],
    [
      '------------------------------------------------------------------------------------',
      '',
      '',
      '',
    ],
    ['Tanda Tangan Supir,', '', 'Tanda Tangan Admin Timbangan,', ''],
    ['', '', '', ''],
    [`( ${record.namaSupir} )`, '', `( ${adminName} )`, ''],
  ];

  const ws = XLSX.utils.aoa_to_sheet(sheetData);

  ws['!cols'] = [
    { wch: 20 },
    { wch: 24 },
    { wch: 24 },
    { wch: 24 },
  ];

  ws['!rows'] = [
    { hpt: 20 },
    { hpt: 18 },
    { hpt: 12 },
    { hpt: 18 },
    { hpt: 18 },
    { hpt: 18 },
    { hpt: 20 },
    { hpt: 18 },
    { hpt: 18 },
    { hpt: 18 },
    { hpt: 12 },
    { hpt: 18 },
    { hpt: 44 }, // Ruang tanda tangan manual pena / pulpen
    { hpt: 18 },
  ];

  ws['!merges'] = [
    { s: { r: 0, c: 0 }, e: { r: 0, c: 2 } },
    { s: { r: 1, c: 0 }, e: { r: 1, c: 1 } },
    { s: { r: 2, c: 0 }, e: { r: 2, c: 3 } },
    { s: { r: 3, c: 0 }, e: { r: 3, c: 1 } },
    { s: { r: 3, c: 2 }, e: { r: 3, c: 3 } },
    { s: { r: 9, c: 1 }, e: { r: 9, c: 3 } },
    { s: { r: 10, c: 0 }, e: { r: 10, c: 3 } },
    { s: { r: 11, c: 0 }, e: { r: 11, c: 1 } },
    { s: { r: 11, c: 2 }, e: { r: 11, c: 3 } },
    { s: { r: 12, c: 0 }, e: { r: 12, c: 1 } },
    { s: { r: 12, c: 2 }, e: { r: 12, c: 3 } },
    { s: { r: 13, c: 0 }, e: { r: 13, c: 1 } },
    { s: { r: 13, c: 2 }, e: { r: 13, c: 3 } },
  ];

  ws['!margins'] = {
    left: 0.25,
    right: 0.25,
    top: 0.2,
    bottom: 0.2,
    header: 0.1,
    footer: 0.1,
  };

  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, ws, 'Slip Continuous');

  const safeSpb = record.nomorSpb.toLowerCase().replace(/[^a-z0-9]+/g, '-');
  XLSX.writeFile(workbook, `slip-timbangan-continuous-${safeSpb}.xlsx`);
}

export function downloadTimbanganPaymentSlipContinuousExcel(
  companySettings: CompanySettings,
  record: WeighbridgeRecord,
  adminNamaFallback = 'Admin Timbangan'
): void {
  const noPembayaran =
    (record.noPembayaran || '').trim() || `PAY-${record.id}`;
  const rawPayDate = (record.tanggalPembayaran || record.tanggal || '').trim();
  const parsed = /^(\d{4})-(\d{2})-(\d{2})$/.exec(rawPayDate);
  const months = [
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
  const tglFull = parsed
    ? `${Number(parsed[3])} ${months[Number(parsed[2]) - 1] || parsed[2]} ${parsed[1]}`
    : rawPayDate || '-';
  const adminName = record.namaAdmin || adminNamaFallback;

  const workbook = XLSX.utils.book_new();
  const plies = [
    { name: 'Ply 1 Putih (Asli)', label: 'LEMBAR 1 - PUTIH (ASLI / PENERIMA)' },
    { name: 'Ply 2 Merah (Keuangan)', label: 'LEMBAR 2 - MERAH (ARSIP KEUANGAN)' },
    { name: 'Ply 3 Kuning (Timbangan)', label: 'LEMBAR 3 - KUNING (ARSIP TIMBANGAN)' },
    { name: 'Ply 4 Hijau (Supir)', label: 'LEMBAR 4 - HIJAU (ARSIP SUPIR)' },
  ];

  for (const ply of plies) {
    const sheetData: Array<Array<string | number>> = [
      [
        companySettings.companyName || 'Perusahaan Anda',
        '',
        '',
        'SLIP PEMBAYARAN (INVOICE 4-PLY CONTINUOUS)',
      ],
      [`Owner: ${companySettings.ownerName || '-'}`, '', '', ply.label],
      [
        '====================================================================================',
        '',
        '',
        '',
      ],
      ['DATA PEMBAYARAN & KENDARAAN', '', 'RINCIAN BERAT TIMBANGAN (KG)', ''],
      ['No. Pembayaran', noPembayaran, 'Berat Bruto (kg)', record.beratBruto],
      [
        'Tanggal Pembayaran',
        tglFull,
        'Berat Tarra (kg)',
        record.beratTarra,
      ],
      [
        'Nomor Plat Mobil',
        record.platMobil,
        'Berat Netto Bersih (kg)',
        record.beratNetto,
      ],
      [
        'Nama Supir',
        record.namaSupir,
        'Nomor SPB / Antrian',
        `${record.nomorSpb} (${record.nomorAntrian || '-'})`,
      ],
      [
        '------------------------------------------------------------------------------------',
        '',
        '',
        '',
      ],
      [
        'Tanda Tangan Supir (Manual),',
        '',
        'Tanda Tangan Admin Timbangan (Manual),',
        '',
      ],
      ['', '', '', ''],
      [`( ${record.namaSupir} )`, '', `( ${adminName} )`, ''],
    ];

    const ws = XLSX.utils.aoa_to_sheet(sheetData);
    ws['!cols'] = [{ wch: 24 }, { wch: 24 }, { wch: 26 }, { wch: 24 }];
    ws['!rows'] = [
      { hpt: 20 },
      { hpt: 18 },
      { hpt: 12 },
      { hpt: 18 },
      { hpt: 19 },
      { hpt: 19 },
      { hpt: 19 },
      { hpt: 19 },
      { hpt: 12 },
      { hpt: 18 },
      { hpt: 46 }, // Ruang TTD manual pena/pulpen
      { hpt: 18 },
    ];
    ws['!merges'] = [
      { s: { r: 0, c: 0 }, e: { r: 0, c: 2 } },
      { s: { r: 1, c: 0 }, e: { r: 1, c: 2 } },
      { s: { r: 2, c: 0 }, e: { r: 2, c: 3 } },
      { s: { r: 3, c: 0 }, e: { r: 3, c: 1 } },
      { s: { r: 3, c: 2 }, e: { r: 3, c: 3 } },
      { s: { r: 8, c: 0 }, e: { r: 8, c: 3 } },
      { s: { r: 9, c: 0 }, e: { r: 9, c: 1 } },
      { s: { r: 9, c: 2 }, e: { r: 9, c: 3 } },
      { s: { r: 10, c: 0 }, e: { r: 10, c: 1 } },
      { s: { r: 10, c: 2 }, e: { r: 10, c: 3 } },
      { s: { r: 11, c: 0 }, e: { r: 11, c: 1 } },
      { s: { r: 11, c: 2 }, e: { r: 11, c: 3 } },
    ];
    ws['!margins'] = {
      left: 0.25,
      right: 0.25,
      top: 0.2,
      bottom: 0.2,
      header: 0.1,
      footer: 0.1,
    };

    XLSX.utils.book_append_sheet(workbook, ws, ply.name);
  }

  const safePay = noPembayaran.toLowerCase().replace(/[^a-z0-9]+/g, '-');
  XLSX.writeFile(workbook, `slip-pembayaran-4ply-${safePay}.xlsx`);
}
