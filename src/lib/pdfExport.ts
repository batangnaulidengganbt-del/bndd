import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import {
  AttendanceRecord,
  CompanySettings,
  Employee,
  FinancialRecord,
  OperationalActivity,
  RoleSignatureProfile,
  WeighbridgeRecord,
} from '../types';
import { getRecordDurationLabel } from './timbanganDuration';

export function formatRupiahPlain(amount: number): string {
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  }).format(amount);
}

function addReportHeader(
  doc: jsPDF,
  settings: CompanySettings,
  title: string,
  subtitle: string
): number {
  let startX = 14;
  if (settings.logoDataUrl) {
    try {
      const format = settings.logoDataUrl.startsWith('data:image/png')
        ? 'PNG'
        : 'JPEG';
      doc.addImage(settings.logoDataUrl, format, 14, 12, 16, 16);
      startX = 34;
    } catch {
      // Ignore invalid logo format cleanly
    }
  }

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14);
  doc.setTextColor(15, 41, 66);
  doc.text(settings.companyName || 'Portal Perusahaan', startX, 18);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(100, 116, 139);
  doc.text(`Owner: ${settings.ownerName || '-'} · Dicetak: ${new Date().toLocaleString('id-ID')}`, startX, 24);

  doc.setDrawColor(226, 232, 240);
  doc.line(14, 31, 196, 31);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.setTextColor(15, 23, 42);
  doc.text(title, 14, 39);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.setTextColor(71, 85, 105);
  doc.text(subtitle, 14, 45);

  return 51;
}

export function buildFinancePdf(
  settings: CompanySettings,
  records: FinancialRecord[],
  periodLabel: string
): { doc: jsPDF; fileName: string; blob: Blob } {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const y = addReportHeader(
    doc,
    settings,
    'Laporan Keuangan Perusahaan',
    `Periode Laporan: ${periodLabel}`
  );

  const income = records
    .filter((r) => r.jenis === 'Pemasukan')
    .reduce((s, r) => s + r.nominal, 0);
  const expense = records
    .filter((r) => r.jenis === 'Pengeluaran')
    .reduce((s, r) => s + r.nominal, 0);
  const net = income - expense;

  autoTable(doc, {
    startY: y,
    head: [['Ringkasan Periode', 'Nilai']],
    body: [
      ['Total Pemasukan', formatRupiahPlain(income)],
      ['Total Pengeluaran', formatRupiahPlain(expense)],
      ['Saldo Bersih Periode', formatRupiahPlain(net)],
      ['Jumlah Transaksi', `${records.length} transaksi`],
    ],
    theme: 'grid',
    headStyles: { fillColor: [15, 41, 66], textColor: 255, fontSize: 9 },
    bodyStyles: { fontSize: 9 },
    columnStyles: { 1: { halign: 'right', fontStyle: 'bold' } },
  });

  const nextY = (doc as jsPDF & { lastAutoTable?: { finalY: number } })
    .lastAutoTable?.finalY
    ? (doc as jsPDF & { lastAutoTable: { finalY: number } }).lastAutoTable
        .finalY + 8
    : y + 36;

  autoTable(doc, {
    startY: nextY,
    head: [['Tanggal', 'ID', 'Jenis', 'Kategori', 'Deskripsi', 'Nominal', 'Status']],
    body: records.map((r) => [
      r.tanggal,
      r.id,
      r.jenis,
      r.kategori,
      r.deskripsi,
      formatRupiahPlain(r.nominal),
      r.statusVerifikasi,
    ]),
    theme: 'striped',
    headStyles: { fillColor: [15, 41, 66], textColor: 255, fontSize: 8 },
    bodyStyles: { fontSize: 8 },
    columnStyles: { 5: { halign: 'right' } },
  });

  const safePeriod = periodLabel.toLowerCase().replace(/[^a-z0-9]+/g, '-');
  const fileName = `laporan-keuangan-${safePeriod}.pdf`;
  const blob = doc.output('blob');
  return { doc, fileName, blob };
}

export function buildHrdPdf(
  settings: CompanySettings,
  employees: Employee[],
  attendance: AttendanceRecord[]
): { doc: jsPDF; fileName: string; blob: Blob } {
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  const y = addReportHeader(
    doc,
    settings,
    'Laporan Data Karyawan, Pas Foto, BPJS & Kehadiran (HRD)',
    `Total Karyawan: ${employees.length} · Catatan Absensi: ${attendance.length}`
  );

  autoTable(doc, {
    startY: y,
    head: [
      [
        'Foto',
        'NIK',
        'Nama',
        'Jabatan & Divisi',
        'Status',
        'BPJS Kesehatan',
        'BPJS Ketenagakerjaan',
      ],
    ],
    body: employees.map((e) => [
      '',
      e.nik,
      e.nama,
      `${e.jabatan}\n${e.divisi}`,
      e.statusKerja,
      e.bpjsKesehatan.terdaftar
        ? `Terdaftar (${e.bpjsKesehatan.kelas})\nNo: ${e.bpjsKesehatan.noKartu}`
        : 'Belum Terdaftar',
      e.bpjsKetenagakerjaan.terdaftar
        ? `Terdaftar\nKPJ: ${e.bpjsKetenagakerjaan.noKpj}`
        : 'Belum Terdaftar',
    ]),
    theme: 'grid',
    headStyles: { fillColor: [15, 41, 66], textColor: 255, fontSize: 8 },
    bodyStyles: { fontSize: 8, minCellHeight: 16, valign: 'middle' },
    columnStyles: { 0: { cellWidth: 16 } },
    didDrawCell: (data) => {
      if (data.section === 'body' && data.column.index === 0) {
        const emp = employees[data.row.index];
        if (emp?.pasFoto) {
          try {
            const fmt = emp.pasFoto.startsWith('data:image/png')
              ? 'PNG'
              : 'JPEG';
            doc.addImage(
              emp.pasFoto,
              fmt,
              data.cell.x + 2,
              data.cell.y + 1.5,
              11,
              13
            );
          } catch {
            // Skip invalid thumbnail
          }
        } else {
          doc.setFontSize(7);
          doc.setTextColor(148, 163, 184);
          doc.text('N/A', data.cell.x + 5, data.cell.y + 9);
        }
      }
    },
  });

  const nextY = (doc as jsPDF & { lastAutoTable?: { finalY: number } })
    .lastAutoTable?.finalY
    ? (doc as jsPDF & { lastAutoTable: { finalY: number } }).lastAutoTable
        .finalY + 10
    : y + 60;

  if (attendance.length > 0) {
    autoTable(doc, {
      startY: nextY,
      head: [['Tanggal', 'Karyawan', 'Divisi', 'Status', 'Jam Masuk', 'Keterangan']],
      body: attendance.map((a) => [
        a.tanggal,
        a.namaKaryawan,
        a.divisi,
        a.status,
        a.jamMasuk,
        a.keterangan,
      ]),
      theme: 'striped',
      headStyles: { fillColor: [15, 41, 66], textColor: 255, fontSize: 8 },
      bodyStyles: { fontSize: 8 },
    });
  }

  const fileName = `laporan-hrd-karyawan-${new Date().toISOString().slice(0, 10)}.pdf`;
  const blob = doc.output('blob');
  return { doc, fileName, blob };
}

export function buildOperationalPdf(
  settings: CompanySettings,
  activities: OperationalActivity[]
): { doc: jsPDF; fileName: string; blob: Blob } {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const y = addReportHeader(
    doc,
    settings,
    'Laporan Kegiatan Operasional Perusahaan',
    `Total Kegiatan Tercatat: ${activities.length}`
  );

  autoTable(doc, {
    startY: y,
    head: [['Tanggal', 'ID', 'Kegiatan', 'Divisi / PIC', 'Status', 'Estimasi Biaya']],
    body: activities.map((o) => [
      o.tanggal,
      o.id,
      o.judul,
      `${o.divisi}\nPIC: ${o.pic}`,
      o.status,
      formatRupiahPlain(o.estimasiBiaya),
    ]),
    theme: 'striped',
    headStyles: { fillColor: [15, 41, 66], textColor: 255, fontSize: 8 },
    bodyStyles: { fontSize: 8 },
    columnStyles: { 5: { halign: 'right' } },
  });

  const fileName = `laporan-operasional-${new Date().toISOString().slice(0, 10)}.pdf`;
  const blob = doc.output('blob');
  return { doc, fileName, blob };
}

export function buildAccountingPdf(
  settings: CompanySettings,
  title: string,
  periodLabel: string,
  head: string[][],
  body: Array<Array<string | number>>,
  rightAlignCols: number[] = []
): { doc: jsPDF; fileName: string; blob: Blob } {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const y = addReportHeader(doc, settings, title, `Periode: ${periodLabel}`);

  const columnStyles: Record<number, { halign: 'right' }> = {};
  for (const colIdx of rightAlignCols) {
    columnStyles[colIdx] = { halign: 'right' };
  }

  autoTable(doc, {
    startY: y,
    head,
    body,
    theme: 'grid',
    headStyles: { fillColor: [15, 41, 66], textColor: 255, fontSize: 8.5 },
    bodyStyles: { fontSize: 8.5 },
    columnStyles,
  });

  const safeTitle = title.toLowerCase().replace(/[^a-z0-9]+/g, '-');
  const fileName = `${safeTitle}-${new Date().toISOString().slice(0, 10)}.pdf`;
  const blob = doc.output('blob');
  return { doc, fileName, blob };
}

function formatKgPlain(val: number): string {
  return `${new Intl.NumberFormat('id-ID', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  }).format(val)} kg`;
}

function drawSignatureBox(
  doc: jsPDF,
  x: number,
  y: number,
  width: number,
  title: string,
  personName: string,
  ttdDataUrl?: string
): void {
  doc.setDrawColor(203, 213, 225);
  doc.roundedRect(x, y, width, 42, 2, 2);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(51, 65, 85);
  doc.text(title, x + width / 2, y + 6, { align: 'center' });

  if (ttdDataUrl) {
    try {
      const fmt = ttdDataUrl.startsWith('data:image/png') ? 'PNG' : 'JPEG';
      doc.addImage(ttdDataUrl, fmt, x + width / 2 - 18, y + 9, 36, 20);
    } catch {
      // Skip invalid signature image cleanly
    }
  }

  doc.setDrawColor(148, 163, 184);
  doc.line(x + 10, y + 33, x + width - 10, y + 33);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(15, 23, 42);
  doc.text(`( ${personName || '-'} )`, x + width / 2, y + 38.5, {
    align: 'center',
  });
}

export function buildTimbanganPdf(
  settings: CompanySettings,
  records: WeighbridgeRecord[],
  adminSignature?: RoleSignatureProfile
): { doc: jsPDF; fileName: string; blob: Blob } {
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  const y = addReportHeader(
    doc,
    settings,
    'Laporan Rekapitulasi Timbangan Kendaraan & Nomor SPB',
    `Total Timbangan: ${records.length} tiket`
  );

  const totalBruto = records.reduce((s, r) => s + r.beratBruto, 0);
  const totalTarra = records.reduce((s, r) => s + r.beratTarra, 0);
  const totalNetto = records.reduce((s, r) => s + r.beratNetto, 0);

  autoTable(doc, {
    startY: y,
    head: [
      [
        'Total Timbangan',
        'Total Berat Bruto',
        'Total Berat Tarra',
        'Total Berat Netto',
      ],
    ],
    body: [
      [
        `${records.length} tiket`,
        formatKgPlain(totalBruto),
        formatKgPlain(totalTarra),
        formatKgPlain(totalNetto),
      ],
    ],
    theme: 'grid',
    headStyles: { fillColor: [15, 41, 66], textColor: 255, fontSize: 8.5 },
    bodyStyles: { fontSize: 9, fontStyle: 'bold' },
  });

  const nextY =
    (doc as jsPDF & { lastAutoTable?: { finalY: number } }).lastAutoTable
      ?.finalY
      ? (doc as jsPDF & { lastAutoTable: { finalY: number } }).lastAutoTable
          .finalY + 6
      : y + 24;

  autoTable(doc, {
    startY: nextY,
    head: [
      [
        'Antrian',
        'No. SPB',
        'Tanggal',
        'Masuk',
        'Keluar',
        'Lama',
        'Plat Mobil',
        'Nama Supir',
        'Komoditas',
        'Bruto',
        'Tarra',
        'Netto',
        'Ket. Foto (Masuk / Keluar)',
        'TTD',
      ],
    ],
    body: records.map((r) => [
      r.nomorAntrian || '-',
      r.nomorSpb,
      r.tanggal,
      r.jamMasuk || r.jam || '-',
      r.jamKeluar || '-',
      getRecordDurationLabel(r),
      r.platMobil,
      r.namaSupir,
      r.komoditas,
      formatKgPlain(r.beratBruto),
      formatKgPlain(r.beratTarra),
      formatKgPlain(r.beratNetto),
      `M: ${r.fotoMasuk ? 'Ada' : '-'}${r.keteranganFotoMasuk ? ` (${r.keteranganFotoMasuk})` : ''}\nK: ${r.fotoKeluar ? 'Ada' : '-'}${r.keteranganFotoKeluar ? ` (${r.keteranganFotoKeluar})` : ''}`,
      `Supir: ${r.ttdSupir ? 'Digital' : 'Manual'} / Admin: ${
        r.ttdAdmin ? 'Digital' : 'Manual'
      }`,
    ]),
    theme: 'striped',
    headStyles: { fillColor: [15, 41, 66], textColor: 255, fontSize: 7.2 },
    bodyStyles: { fontSize: 7.2 },
    columnStyles: {
      9: { halign: 'right' },
      10: { halign: 'right' },
      11: { halign: 'right', fontStyle: 'bold' },
    },
  });

  const tableEndY =
    (doc as jsPDF & { lastAutoTable?: { finalY: number } }).lastAutoTable
      ?.finalY || nextY + 30;
  let sigY = tableEndY + 8;
  if (sigY + 46 > 198) {
    doc.addPage();
    sigY = 20;
  }

  drawSignatureBox(
    doc,
    205,
    sigY,
    76,
    adminSignature?.jabatan || 'Admin Timbangan',
    adminSignature?.nama || 'Admin Timbangan',
    adminSignature?.ttdDataUrl
  );

  const fileName = `laporan-timbangan-${new Date().toISOString().slice(0, 10)}.pdf`;
  const blob = doc.output('blob');
  return { doc, fileName, blob };
}

export function buildTimbanganSlipPdf(
  settings: CompanySettings,
  record: WeighbridgeRecord,
  adminSignature?: RoleSignatureProfile,
  paperType: 'a4' | 'continuous' = 'a4'
): { doc: jsPDF; fileName: string; blob: Blob } {
  const isContinuous = paperType === 'continuous';
  const doc = isContinuous
    ? new jsPDF({
        orientation: 'landscape',
        unit: 'mm',
        format: [241, 140],
      })
    : new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });

  if (isContinuous) {
    doc.setFont('courier', 'bold');
    doc.setFontSize(12);
    doc.setTextColor(0, 0, 0);
    doc.text(settings.companyName || 'Portal Perusahaan', 10, 11);

    doc.setFont('courier', 'normal');
    doc.setFontSize(8);
    doc.text(
      `ANTRIAN: ${record.nomorAntrian || '-'} | SPB: ${record.nomorSpb} | TGL: ${record.tanggal} | MASUK: ${
        record.jamMasuk || record.jam || '-'
      } | KELUAR: ${record.jamKeluar || '-'} | LAMA: ${getRecordDurationLabel(record)}`,
      10,
      16
    );
    doc.setDrawColor(0, 0, 0);
    doc.line(10, 19, 231, 19);

    autoTable(doc, {
      startY: 21,
      margin: { left: 10, right: 10 },
      head: [['Keterangan Kendaraan & Muatan', 'Hasil Timbangan']],
      body: [
        [
          `Plat Mobil: ${record.platMobil}  |  Supir: ${record.namaSupir}`,
          `Bruto : ${formatKgPlain(record.beratBruto)}`,
        ],
        [
          `Komoditas : ${record.komoditas}`,
          `Tarra : ${formatKgPlain(record.beratTarra)}`,
        ],
        [
          `Ket. Foto Masuk : ${record.keteranganFotoMasuk || (record.fotoMasuk ? 'Foto terlampir' : '-')}`,
          `Netto : ${formatKgPlain(record.beratNetto)}`,
        ],
        [
          `Ket. Foto Keluar: ${record.keteranganFotoKeluar || (record.fotoKeluar ? 'Foto terlampir' : '-')}`,
          `Catatan: ${record.catatan || '-'}`,
        ],
      ],
      theme: 'plain',
      styles: {
        font: 'courier',
        fontSize: 8.5,
        textColor: [0, 0, 0],
        cellPadding: 1.6,
        lineColor: [0, 0, 0],
        lineWidth: 0.2,
      },
      headStyles: {
        fontStyle: 'bold',
        fillColor: [255, 255, 255],
        textColor: [0, 0, 0],
      },
      columnStyles: {
        1: { cellWidth: 74, fontStyle: 'bold' },
      },
    });

    const tableEndY =
      (doc as jsPDF & { lastAutoTable?: { finalY: number } }).lastAutoTable
        ?.finalY || 72;
    const sigY = Math.min(tableEndY + 5, 86);

    drawSignatureBox(
      doc,
      10,
      sigY,
      95,
      'Tanda Tangan Supir',
      record.namaSupir,
      record.ttdSupir
    );
    drawSignatureBox(
      doc,
      136,
      sigY,
      95,
      'Tanda Tangan Admin Timbangan',
      record.namaAdmin || adminSignature?.nama || 'Admin Timbangan',
      record.ttdAdmin || adminSignature?.ttdDataUrl
    );

    const safeSpb = record.nomorSpb.toLowerCase().replace(/[^a-z0-9]+/g, '-');
    const fileName = `slip-timbangan-continuous-${safeSpb}.pdf`;
    const blob = doc.output('blob');
    return { doc, fileName, blob };
  }

  const y = addReportHeader(
    doc,
    settings,
    `Slip / Tiket Timbangan Kendaraan (${record.nomorSpb})`,
    `Antrian: ${record.nomorAntrian || '-'} · Tanggal: ${record.tanggal} · Masuk: ${record.jamMasuk || record.jam || '-'} · Keluar: ${record.jamKeluar || '-'} · ID: ${record.id}`
  );

  autoTable(doc, {
    startY: y,
    head: [['Parameter Timbangan', 'Keterangan / Nilai']],
    body: [
      ['Nomor Antrian', record.nomorAntrian || '-'],
      ['Nomor SPB', record.nomorSpb],
      ['Tanggal', record.tanggal],
      ['Jam Masuk', record.jamMasuk || record.jam || '-'],
      ['Jam Keluar', record.jamKeluar || '-'],
      ['Lama di Area Tambang', getRecordDurationLabel(record)],
      ['Plat Mobil', record.platMobil],
      ['Nama Supir', record.namaSupir],
      ['Komoditas / Muatan', record.komoditas],
      ['Berat Bruto (Kotor)', formatKgPlain(record.beratBruto)],
      ['Berat Tarra (Kosong)', formatKgPlain(record.beratTarra)],
      ['Berat Netto (Bersih)', formatKgPlain(record.beratNetto)],
      ['Keterangan Foto Masuk', record.keteranganFotoMasuk || '-'],
      ['Keterangan Foto Keluar', record.keteranganFotoKeluar || '-'],
      ['Catatan', record.catatan || '-'],
    ],
    theme: 'grid',
    headStyles: { fillColor: [15, 41, 66], textColor: 255, fontSize: 9 },
    bodyStyles: { fontSize: 9 },
    columnStyles: {
      0: { cellWidth: 62, fontStyle: 'bold' },
    },
  });

  const tableEndY =
    (doc as jsPDF & { lastAutoTable?: { finalY: number } }).lastAutoTable
      ?.finalY || y + 90;
  let cursorY = tableEndY + 8;

  if (record.fotoMasuk || record.fotoKeluar) {
    if (cursorY + 56 > 275) {
      doc.addPage();
      cursorY = 18;
    }

    const drawPhotoBox = (
      boxX: number,
      title: string,
      photoData: string | undefined,
      caption: string | undefined
    ) => {
      doc.setDrawColor(203, 213, 225);
      doc.roundedRect(boxX, cursorY, 84, 52, 2, 2);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8.5);
      doc.setTextColor(51, 65, 85);
      doc.text(title, boxX + 4, cursorY + 6);

      if (photoData) {
        try {
          const fmt = photoData.startsWith('data:image/png') ? 'PNG' : 'JPEG';
          doc.addImage(photoData, fmt, boxX + 4, cursorY + 9, 76, 32);
        } catch {
          doc.setFont('helvetica', 'normal');
          doc.setFontSize(8);
          doc.setTextColor(148, 163, 184);
          doc.text('Foto tidak valid', boxX + 42, cursorY + 25, {
            align: 'center',
          });
        }
      } else {
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(8);
        doc.setTextColor(148, 163, 184);
        doc.text('Tidak ada foto', boxX + 42, cursorY + 25, {
          align: 'center',
        });
      }

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.5);
      doc.setTextColor(71, 85, 105);
      const ketLine = doc.splitTextToSize(`Ket: ${caption || '-'}`, 76);
      doc.text(ketLine.slice(0, 2), boxX + 4, cursorY + 45);
    };

    drawPhotoBox(
      14,
      'Foto Timbangan Masuk',
      record.fotoMasuk,
      record.keteranganFotoMasuk
    );
    drawPhotoBox(
      112,
      'Foto Timbangan Keluar',
      record.fotoKeluar,
      record.keteranganFotoKeluar
    );
    cursorY += 58;
  }

  if (cursorY + 46 > 282) {
    doc.addPage();
    cursorY = 20;
  }

  drawSignatureBox(
    doc,
    14,
    cursorY,
    84,
    'Tanda Tangan Supir',
    record.namaSupir,
    record.ttdSupir
  );
  drawSignatureBox(
    doc,
    112,
    cursorY,
    84,
    'Tanda Tangan Admin Timbangan',
    record.namaAdmin || adminSignature?.nama || 'Admin Timbangan',
    record.ttdAdmin || adminSignature?.ttdDataUrl
  );

  const safeSpb = record.nomorSpb.toLowerCase().replace(/[^a-z0-9]+/g, '-');
  const fileName = `slip-timbangan-${safeSpb}.pdf`;
  const blob = doc.output('blob');
  return { doc, fileName, blob };
}

const INDONESIAN_MONTHS = [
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

function formatPaymentDateParts(dateStr?: string): {
  day: string;
  monthName: string;
  year: string;
  fullDate: string;
} {
  const clean = (dateStr || '').trim();
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(clean);
  if (match) {
    const year = match[1];
    const monthIdx = Number(match[2]) - 1;
    const day = String(Number(match[3]));
    const monthName = INDONESIAN_MONTHS[monthIdx] || match[2];
    return {
      day,
      monthName,
      year,
      fullDate: `${day} ${monthName} ${year}`,
    };
  }
  const now = new Date();
  const day = String(now.getDate());
  const monthName = INDONESIAN_MONTHS[now.getMonth()] || '-';
  const year = String(now.getFullYear());
  return {
    day,
    monthName,
    year,
    fullDate: clean || `${day} ${monthName} ${year}`,
  };
}

export const PAYMENT_SLIP_PLIES = [
  { ply: 1, colorName: 'Putih', label: 'LEMBAR 1 · PUTIH (ASLI / PENERIMA)' },
  { ply: 2, colorName: 'Merah', label: 'LEMBAR 2 · MERAH (ARSIP KEUANGAN)' },
  { ply: 3, colorName: 'Kuning', label: 'LEMBAR 3 · KUNING (ARSIP TIMBANGAN)' },
  { ply: 4, colorName: 'Hijau', label: 'LEMBAR 4 · HIJAU (ARSIP SUPIR)' },
] as const;

export function buildTimbanganPaymentSlipPdf(
  settings: CompanySettings,
  record: WeighbridgeRecord,
  adminSignature?: RoleSignatureProfile,
  plyMode: '1-ply' | '4-ply' = '4-ply'
): { doc: jsPDF; fileName: string; blob: Blob } {
  const doc = new jsPDF({
    orientation: 'landscape',
    unit: 'mm',
    format: [241, 140], // Continuous form 9.5" x 5.5"
  });

  const noPembayaran =
    (record.noPembayaran || '').trim() || `PAY-${record.id}`;
  const tglParts = formatPaymentDateParts(
    record.tanggalPembayaran || record.tanggal
  );
  const adminName =
    record.namaAdmin || adminSignature?.nama || 'Admin Timbangan';

  const pliesToRender =
    plyMode === '1-ply' ? [PAYMENT_SLIP_PLIES[0]] : PAYMENT_SLIP_PLIES;

  pliesToRender.forEach((plyInfo, idx) => {
    if (idx > 0) {
      doc.addPage([241, 140], 'landscape');
    }

    doc.setDrawColor(0, 0, 0);
    doc.setTextColor(0, 0, 0);

    // Header
    doc.setFont('courier', 'bold');
    doc.setFontSize(12);
    doc.text(settings.companyName || 'Perusahaan Anda', 10, 11);

    doc.setFontSize(10.5);
    doc.text('SLIP PEMBAYARAN TIMBANGAN (INVOICE 4-PLY)', 231, 11, {
      align: 'right',
    });

    doc.setFont('courier', 'normal');
    doc.setFontSize(8.2);
    doc.text(`Owner: ${settings.ownerName || '-'}`, 10, 16);

    doc.setFont('courier', 'bold');
    doc.text(plyInfo.label, 231, 16, { align: 'right' });

    doc.setLineWidth(0.35);
    doc.line(10, 19, 231, 19);

    // Payment Slip Metadata & Weight Table
    autoTable(doc, {
      startY: 22,
      margin: { left: 10, right: 10 },
      head: [['KETERANGAN SLIP PEMBAYARAN', 'RINCIAN TIMBANGAN (KG)']],
      body: [
        [
          `No. Pembayaran      : ${noPembayaran}`,
          `Berat Bruto         : ${formatKgPlain(record.beratBruto)}`,
        ],
        [
          `Tgl/Bln/Thn Bayar   : ${tglParts.fullDate}`,
          `Berat Tarra         : ${formatKgPlain(record.beratTarra)}`,
        ],
        [
          `Rincian Tanggal     : Tgl ${tglParts.day} / Bln ${tglParts.monthName} / Thn ${tglParts.year}`,
          `Berat Netto Bersih  : ${formatKgPlain(record.beratNetto)}`,
        ],
        [
          `Nomor Plat Mobil    : ${record.platMobil}`,
          `No. SPB / Antrian   : ${record.nomorSpb} (${record.nomorAntrian || '-'})`,
        ],
        [
          `Nama Supir          : ${record.namaSupir}`,
          `Muatan / Komoditas  : ${record.komoditas || '-'}`,
        ],
      ],
      theme: 'grid',
      styles: {
        font: 'courier',
        fontSize: 8.6,
        textColor: [0, 0, 0],
        cellPadding: 1.8,
        lineColor: [0, 0, 0],
        lineWidth: 0.25,
      },
      headStyles: {
        fontStyle: 'bold',
        fillColor: [248, 250, 252],
        textColor: [0, 0, 0],
      },
      columnStyles: {
        0: { cellWidth: 122 },
        1: { cellWidth: 99, fontStyle: 'bold' },
      },
    });

    const tableEndY =
      (doc as jsPDF & { lastAutoTable?: { finalY: number } }).lastAutoTable
        ?.finalY || 74;
    const sigY = Math.min(tableEndY + 6, 87);

    // Strictly manual signatures (blank area for ballpoint/pen)
    drawSignatureBox(
      doc,
      10,
      sigY,
      95,
      'Tanda Tangan Supir (Manual)',
      record.namaSupir,
      ''
    );
    drawSignatureBox(
      doc,
      136,
      sigY,
      95,
      'Tanda Tangan Admin Timbangan (Manual)',
      adminName,
      ''
    );

    doc.setFont('courier', 'normal');
    doc.setFontSize(7.2);
    doc.text(
      `Ukuran Continuous Form 9.5" x 5.5" · ${plyInfo.colorName} (${plyInfo.ply}/4 Ply) · Dicetak ${new Date().toLocaleDateString('id-ID')}`,
      120.5,
      134,
      { align: 'center' }
    );
  });

  const safePay = noPembayaran.toLowerCase().replace(/[^a-z0-9]+/g, '-');
  const fileName = `slip-pembayaran-${plyMode}-continuous-${safePay}.pdf`;
  const blob = doc.output('blob');
  return { doc, fileName, blob };
}
