export function generateAppsScriptCode(hrdEmail: string): string {
  const safeEmail = hrdEmail || 'hrd@perusahaan.co.id';
  return `/**
 * Google Apps Script (Code.gs) — SIM Operasional, Keuangan & HRD Perusahaan
 * Tempelkan skrip ini pada Extensions > Apps Script di Google Spreadsheet Anda.
 * Fitur:
 * 1. Inisialisasi 5 Tab Sheet: Operasional, Keuangan, Data_Karyawan, Absensi_Izin, Pengajuan_Cuti
 * 2. Endpoint Web App (doGet & doPost) berbasis peran
 * 3. Trigger Notifikasi Email Otomatis (MailApp.sendEmail) saat pengajuan cuti masuk
 */

const CONFIG = {
  HRD_NOTIFICATION_EMAIL: '${safeEmail}',
  SHEETS: {
    OPERASIONAL: 'Operasional',
    KEUANGAN: 'Keuangan',
    KARYAWAN: 'Data_Karyawan',
    ABSENSI: 'Absensi_Izin',
    CUTI: 'Pengajuan_Cuti',
  },
};

function onOpen() {
  SpreadsheetApp.getUi()
    .createMenu('Portal Perusahaan')
    .addItem('Siapkan Struktur Sheet', 'setupSheets')
    .addItem('Aktifkan Trigger Email Cuti', 'setupTriggers')
    .addToUi();
}

function setupSheets() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const schemas = {
    Operasional: ['ID', 'Tanggal', 'Judul Kegiatan', 'Divisi', 'PIC', 'Status', 'Estimasi Biaya', 'Realisasi Biaya', 'Status Keuangan', 'Catatan', 'Diupdate Oleh', 'Waktu Update'],
    Keuangan: ['ID', 'Tanggal', 'Jenis', 'Kategori', 'Deskripsi', 'Nominal', 'Ref Operasional', 'Status Verifikasi', 'Dibuat Oleh', 'Waktu Update'],
    Data_Karyawan: ['ID', 'NIK', 'Nama', 'Jabatan', 'Divisi', 'Email', 'No HP', 'Status Kerja', 'BPJS Kesehatan', 'No Kartu BPJS Kes', 'Faskes Tk 1', 'Kelas', 'BPJS Ketenagakerjaan', 'No KPJ', 'Program'],
    Absensi_Izin: ['ID', 'Tanggal', 'ID Karyawan', 'Nama Karyawan', 'Divisi', 'Status Kehadiran', 'Jam Masuk', 'Keterangan'],
    Pengajuan_Cuti: ['ID', 'Nama Karyawan', 'Divisi', 'Jenis Cuti', 'Tanggal Mulai', 'Tanggal Selesai', 'Jumlah Hari', 'Alasan', 'Status Persetujuan', 'Notifikasi Email', 'Penerima Email', 'Diajukan Pada'],
  };

  Object.keys(schemas).forEach(function (name) {
    let sheet = ss.getSheetByName(name);
    if (!sheet) {
      sheet = ss.insertSheet(name);
    }
    if (sheet.getLastRow() === 0) {
      sheet.appendRow(schemas[name]);
      sheet.getRange(1, 1, 1, schemas[name].length).setFontWeight('bold').setBackground('#0F2942').setFontColor('#FFFFFF');
      sheet.setFrozenRows(1);
    }
  });
}

function doGet() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const result = {};
  Object.keys(CONFIG.SHEETS).forEach(function (key) {
    const sheet = ss.getSheetByName(CONFIG.SHEETS[key]);
    result[key] = sheet ? sheet.getDataRange().getValues() : [];
  });
  return ContentService.createTextOutput(JSON.stringify(result)).setMimeType(ContentService.MimeType.JSON);
}

function doPost(e) {
  const payload = JSON.parse(e.postData.contents);
  const ss = SpreadsheetApp.getActiveSpreadsheet();

  if (payload.action === 'submitLeave') {
    const sheet = ss.getSheetByName(CONFIG.SHEETS.CUTI);
    const id = 'CUTI-' + new Date().getTime().toString().slice(-4);
    const row = [
      id,
      payload.namaKaryawan,
      payload.divisi,
      payload.jenisCuti,
      payload.tanggalMulai,
      payload.tanggalSelesai,
      payload.jumlahHari,
      payload.alasan,
      'Menunggu',
      'Terkirim',
      CONFIG.HRD_NOTIFICATION_EMAIL,
      new Date().toISOString(),
    ];
    sheet.appendRow(row);
    sendLeaveEmailNotification(payload, id);
    return ContentService.createTextOutput(JSON.stringify({ ok: true, id: id })).setMimeType(ContentService.MimeType.JSON);
  }

  return ContentService.createTextOutput(JSON.stringify({ ok: false, error: 'Unknown action' })).setMimeType(ContentService.MimeType.JSON);
}

function sendLeaveEmailNotification(data, leaveId) {
  const subject = '[Pengajuan Cuti Baru] ' + data.namaKaryawan + ' - ' + data.jenisCuti + ' (' + data.jumlahHari + ' Hari)';
  const body = [
    'Halo Tim HRD & Pimpinan,',
    '',
    'Pengajuan cuti baru telah tercatat di Google Sheet:',
    'ID Pengajuan : ' + leaveId,
    'Nama         : ' + data.namaKaryawan,
    'Divisi       : ' + data.divisi,
    'Jenis        : ' + data.jenisCuti,
    'Periode      : ' + data.tanggalMulai + ' s/d ' + data.tanggalSelesai + ' (' + data.jumlahHari + ' hari)',
    'Alasan       : ' + data.alasan,
    '',
    'Mohon segera ditinjau pada tab Pengajuan_Cuti.',
  ].join('\\n');

  MailApp.sendEmail({
    to: CONFIG.HRD_NOTIFICATION_EMAIL,
    subject: subject,
    body: body,
  });
}

function onSheetChange(e) {
  const sheet = e.source.getActiveSheet();
  if (sheet.getName() !== CONFIG.SHEETS.CUTI) return;
  const row = e.range.getRow();
  if (row <= 1) return;
  const values = sheet.getRange(row, 1, 1, 12).getValues()[0];
  if (values[0] && values[9] !== 'Terkirim') {
    sendLeaveEmailNotification(
      {
        namaKaryawan: values[1],
        divisi: values[2],
        jenisCuti: values[3],
        tanggalMulai: values[4],
        tanggalSelesai: values[5],
        jumlahHari: values[6],
        alasan: values[7],
      },
      values[0]
    );
    sheet.getRange(row, 10).setValue('Terkirim');
  }
}

function setupTriggers() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  ScriptApp.newTrigger('onSheetChange').forSpreadsheet(ss).onChange().create();
}
`;
}
