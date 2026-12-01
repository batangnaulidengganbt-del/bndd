import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Camera,
  Check,
  ChevronDown,
  Clock,
  CloudUpload,
  Download,
  FileDown,
  FileSpreadsheet,
  FileText,
  Image as ImageIcon,
  Pencil,
  Plus,
  Printer,
  Receipt,
  Search,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { resizeImageFileToDataUrl } from '../lib/imageUtils';
import {
  buildTimbanganPaymentSlipPdf,
  buildTimbanganPdf,
  buildTimbanganSlipPdf,
  PAYMENT_SLIP_PLIES,
} from '../lib/pdfExport';
import { triggerPrint } from '../lib/printUtils';
import {
  calculateAverageDuration,
  calculateWeighbridgeDuration,
} from '../lib/timbanganDuration';
import {
  downloadTimbanganCsv,
  downloadTimbanganExcel,
  downloadTimbanganPaymentSlipContinuousExcel,
  downloadTimbanganSlipContinuousExcel,
} from '../lib/timbanganExport';
import {
  CompanySettings,
  RoleSignatureProfile,
  WeighbridgeRecord,
} from '../types';
import { PrintActionControl } from './PrintActionControl';
import { SignaturePad } from './SignaturePad';

interface TimbanganSectionProps {
  records: WeighbridgeRecord[];
  companySettings: CompanySettings;
  adminSignatureProfile?: RoleSignatureProfile;
  canEdit: boolean;
  workspaceConnected: boolean;
  onAdd: (
    payload: Omit<WeighbridgeRecord, 'id' | 'updatedBy' | 'updatedAt'>
  ) => Promise<void>;
  onUpdate: (id: string, payload: Partial<WeighbridgeRecord>) => Promise<void>;
  onDelete: (id: string) => Promise<void>;
  onRequestSavePdfToDrive: (fileName: string, blob: Blob) => void;
}

function formatKg(val: number): string {
  return `${new Intl.NumberFormat('id-ID', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  }).format(val)} kg`;
}

const ID_MONTH_NAMES = [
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

function formatPaymentDateDetail(dateStr?: string): {
  day: string;
  monthName: string;
  year: string;
  fullDate: string;
} {
  const clean = (dateStr || '').trim();
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(clean);
  if (m) {
    const year = m[1];
    const monthName = ID_MONTH_NAMES[Number(m[2]) - 1] || m[2];
    const day = String(Number(m[3]));
    return {
      day,
      monthName,
      year,
      fullDate: `${day} ${monthName} ${year}`,
    };
  }
  const fallback = new Date();
  const day = String(fallback.getDate());
  const monthName = ID_MONTH_NAMES[fallback.getMonth()] || '-';
  const year = String(fallback.getFullYear());
  return {
    day,
    monthName,
    year,
    fullDate: clean || `${day} ${monthName} ${year}`,
  };
}

const PLY_SCREEN_THEMES = [
  {
    bg: 'bg-white',
    border: 'border-slate-300',
    badge: 'bg-slate-900 text-white',
    accentBorder: 'border-slate-300',
  },
  {
    bg: 'bg-rose-50/75',
    border: 'border-rose-300',
    badge: 'bg-rose-700 text-white',
    accentBorder: 'border-rose-200',
  },
  {
    bg: 'bg-amber-50/80',
    border: 'border-amber-300',
    badge: 'bg-amber-700 text-white',
    accentBorder: 'border-amber-200',
  },
  {
    bg: 'bg-emerald-50/75',
    border: 'border-emerald-300',
    badge: 'bg-emerald-700 text-white',
    accentBorder: 'border-emerald-200',
  },
] as const;

export const TimbanganSection: React.FC<TimbanganSectionProps> = ({
  records,
  companySettings,
  adminSignatureProfile,
  canEdit,
  workspaceConnected,
  onAdd,
  onUpdate,
  onDelete,
  onRequestSavePdfToDrive,
}) => {
  const [search, setSearch] = useState('');
  const [dateFilter, setDateFilter] = useState('');
  const [formOpen, setFormOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<WeighbridgeRecord | null>(null);
  const [slipItem, setSlipItem] = useState<WeighbridgeRecord | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [downloadMenuOpen, setDownloadMenuOpen] = useState(false);
  const downloadMenuRef = useRef<HTMLDivElement>(null);
  const bottomSlipRef = useRef<HTMLDivElement>(null);
  const [bottomSlipTab, setBottomSlipTab] = useState<'spb' | 'payment'>('spb');
  const [activePlyIndex, setActivePlyIndex] = useState<0 | 1 | 2 | 3>(0);
  const [paymentPrintPlyMode, setPaymentPrintPlyMode] = useState<'1-ply' | '4-ply'>('4-ply');
  const [quickNoPembayaran, setQuickNoPembayaran] = useState('');
  const [quickTanggalPembayaran, setQuickTanggalPembayaran] = useState('');
  const [savingPaymentMeta, setSavingPaymentMeta] = useState(false);
  const [savedPaymentNotice, setSavedPaymentNotice] = useState(false);

  useEffect(() => {
    if (!downloadMenuOpen) return;
    const handleOutside = (e: MouseEvent) => {
      if (
        downloadMenuRef.current &&
        !downloadMenuRef.current.contains(e.target as Node)
      ) {
        setDownloadMenuOpen(false);
      }
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setDownloadMenuOpen(false);
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleKey);
    };
  }, [downloadMenuOpen]);

  // Form states
  const now = new Date();
  const [nomorAntrian, setNomorAntrian] = useState('ANT-001');
  const [nomorSpb, setNomorSpb] = useState('');
  const [noPembayaran, setNoPembayaran] = useState('');
  const [tanggalPembayaran, setTanggalPembayaran] = useState(
    now.toISOString().slice(0, 10)
  );
  const [tanggal, setTanggal] = useState(now.toISOString().slice(0, 10));
  const [jamMasuk, setJamMasuk] = useState(now.toTimeString().slice(0, 5));
  const [jamKeluar, setJamKeluar] = useState('');
  const [platMobil, setPlatMobil] = useState('');
  const [namaSupir, setNamaSupir] = useState('');
  const [komoditas, setKomoditas] = useState('Batu Split / Andesit');
  const [beratBruto, setBeratBruto] = useState('0');
  const [beratTarra, setBeratTarra] = useState('0');
  const [fotoMasuk, setFotoMasuk] = useState('');
  const [keteranganFotoMasuk, setKeteranganFotoMasuk] = useState('');
  const [fotoKeluar, setFotoKeluar] = useState('');
  const [keteranganFotoKeluar, setKeteranganFotoKeluar] = useState('');
  const [photoError, setPhotoError] = useState('');
  const [submitError, setSubmitError] = useState('');
  const [namaAdmin, setNamaAdmin] = useState(
    adminSignatureProfile?.nama || 'Admin Timbangan'
  );
  const [ttdSupir, setTtdSupir] = useState('');
  const [ttdAdmin, setTtdAdmin] = useState(
    adminSignatureProfile?.ttdDataUrl || ''
  );
  const [catatan, setCatatan] = useState('');

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return records.filter((r) => {
      if (dateFilter && r.tanggal !== dateFilter) return false;
      return (
        !q ||
        (r.nomorAntrian || '').toLowerCase().includes(q) ||
        r.nomorSpb.toLowerCase().includes(q) ||
        r.platMobil.toLowerCase().includes(q) ||
        r.namaSupir.toLowerCase().includes(q) ||
        r.komoditas.toLowerCase().includes(q) ||
        (r.keteranganFotoMasuk || '').toLowerCase().includes(q) ||
        (r.keteranganFotoKeluar || '').toLowerCase().includes(q) ||
        r.id.toLowerCase().includes(q)
      );
    });
  }, [records, search, dateFilter]);

  const totals = useMemo(() => {
    const totalTimbangan = filtered.length;
    const totalBruto = filtered.reduce((s, r) => s + r.beratBruto, 0);
    const totalTarra = filtered.reduce((s, r) => s + r.beratTarra, 0);
    const totalNetto = filtered.reduce((s, r) => s + r.beratNetto, 0);
    const avgDuration = calculateAverageDuration(filtered);
    return { totalTimbangan, totalBruto, totalTarra, totalNetto, avgDuration };
  }, [filtered]);

  const computedNetto = useMemo(() => {
    const b = Number(beratBruto) || 0;
    const t = Number(beratTarra) || 0;
    return Math.max(0, Number((b - t).toFixed(2)));
  }, [beratBruto, beratTarra]);

  const computedDuration = useMemo(
    () => calculateWeighbridgeDuration(jamMasuk, jamKeluar),
    [jamMasuk, jamKeluar]
  );

  const activeSlipPreview = slipItem || filtered[0] || null;
  const activeSlipDuration = useMemo(
    () =>
      activeSlipPreview
        ? calculateWeighbridgeDuration(
            activeSlipPreview.jamMasuk || activeSlipPreview.jam,
            activeSlipPreview.jamKeluar
          )
        : null,
    [activeSlipPreview]
  );

  useEffect(() => {
    if (!activeSlipPreview) {
      setQuickNoPembayaran('');
      setQuickTanggalPembayaran('');
      return;
    }
    setQuickNoPembayaran(
      (activeSlipPreview.noPembayaran || '').trim() ||
        `PAY-${activeSlipPreview.id}`
    );
    setQuickTanggalPembayaran(
      activeSlipPreview.tanggalPembayaran || activeSlipPreview.tanggal
    );
    setSavedPaymentNotice(false);
  }, [activeSlipPreview]);

  const effectivePaymentPreview = useMemo(() => {
    if (!activeSlipPreview) return null;
    return {
      ...activeSlipPreview,
      noPembayaran:
        quickNoPembayaran.trim() ||
        (activeSlipPreview.noPembayaran || '').trim() ||
        `PAY-${activeSlipPreview.id}`,
      tanggalPembayaran:
        quickTanggalPembayaran ||
        activeSlipPreview.tanggalPembayaran ||
        activeSlipPreview.tanggal,
    };
  }, [activeSlipPreview, quickNoPembayaran, quickTanggalPembayaran]);

  const paymentDateParts = useMemo(
    () => formatPaymentDateDetail(effectivePaymentPreview?.tanggalPembayaran),
    [effectivePaymentPreview]
  );

  const handlePhotoUpload = async (
    side: 'masuk' | 'keluar',
    file: File | undefined
  ) => {
    if (!file) return;
    setPhotoError('');
    try {
      let dataUrl = await resizeImageFileToDataUrl(
        file,
        640,
        480,
        'image/jpeg',
        0.72
      );
      if (dataUrl.length > 190000) {
        dataUrl = await resizeImageFileToDataUrl(
          file,
          480,
          360,
          'image/jpeg',
          0.5
        );
      }
      if (dataUrl.length > 195000) {
        setPhotoError(
          'Ukuran foto setelah kompresi masih melebihi batas. Pilih foto dengan resolusi lebih kecil.'
        );
        return;
      }
      if (side === 'masuk') setFotoMasuk(dataUrl);
      else setFotoKeluar(dataUrl);
    } catch (err) {
      setPhotoError(
        err instanceof Error ? err.message : 'Gagal memproses foto timbangan.'
      );
    }
  };

  const openCreate = () => {
    const cur = new Date();
    const todayStr = cur.toISOString().slice(0, 10);
    const sameDayCount = records.filter((r) => r.tanggal === todayStr).length;
    const seqStr = String(records.length + 1).padStart(3, '0');
    const ymPrefix = `${cur.getFullYear()}/${String(cur.getMonth() + 1).padStart(2, '0')}`;
    setEditingItem(null);
    setNomorAntrian(`ANT-${String(sameDayCount + 1).padStart(3, '0')}`);
    setNomorSpb(`SPB/${ymPrefix}/${seqStr}`);
    setNoPembayaran(`PAY/${ymPrefix}/${seqStr}`);
    setTanggalPembayaran(todayStr);
    setTanggal(todayStr);
    setJamMasuk(cur.toTimeString().slice(0, 5));
    setJamKeluar('');
    setPlatMobil('');
    setNamaSupir('');
    setKomoditas('Batu Split / Andesit');
    setBeratBruto('0');
    setBeratTarra('0');
    setFotoMasuk('');
    setKeteranganFotoMasuk('');
    setFotoKeluar('');
    setKeteranganFotoKeluar('');
    setPhotoError('');
    setSubmitError('');
    setNamaAdmin(adminSignatureProfile?.nama || 'Admin Timbangan');
    setTtdSupir('');
    setTtdAdmin(adminSignatureProfile?.ttdDataUrl || '');
    setCatatan('');
    setFormOpen(true);
  };

  const openEdit = (item: WeighbridgeRecord) => {
    setEditingItem(item);
    setNomorAntrian(item.nomorAntrian || '');
    setNomorSpb(item.nomorSpb);
    setNoPembayaran((item.noPembayaran || '').trim() || `PAY-${item.id}`);
    setTanggalPembayaran(item.tanggalPembayaran || item.tanggal);
    setTanggal(item.tanggal);
    setJamMasuk(item.jamMasuk || item.jam || '');
    setJamKeluar(item.jamKeluar || '');
    setPlatMobil(item.platMobil);
    setNamaSupir(item.namaSupir);
    setKomoditas(item.komoditas);
    setBeratBruto(String(item.beratBruto));
    setBeratTarra(String(item.beratTarra));
    setFotoMasuk(item.fotoMasuk || '');
    setKeteranganFotoMasuk(item.keteranganFotoMasuk || '');
    setFotoKeluar(item.fotoKeluar || '');
    setKeteranganFotoKeluar(item.keteranganFotoKeluar || '');
    setPhotoError('');
    setSubmitError('');
    setNamaAdmin(item.namaAdmin);
    setTtdSupir(item.ttdSupir);
    setTtdAdmin(item.ttdAdmin || adminSignatureProfile?.ttdDataUrl || '');
    setCatatan(item.catatan);
    setFormOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const b = Number(beratBruto);
    const t = Number(beratTarra);
    if (
      !nomorSpb.trim() ||
      !platMobil.trim() ||
      !namaSupir.trim() ||
      Number.isNaN(b) ||
      b < 0 ||
      Number.isNaN(t) ||
      t < 0
    ) {
      return;
    }

    setSubmitting(true);
    setSubmitError('');
    try {
      const payload = {
        nomorAntrian: nomorAntrian.trim(),
        nomorSpb: nomorSpb.trim(),
        noPembayaran: noPembayaran.trim(),
        tanggalPembayaran: tanggalPembayaran || tanggal,
        tanggal,
        jamMasuk,
        jamKeluar,
        platMobil: platMobil.trim().toUpperCase(),
        namaSupir: namaSupir.trim(),
        komoditas: komoditas.trim() || 'Muatan Umum',
        beratBruto: b,
        beratTarra: t,
        beratNetto: computedNetto,
        fotoMasuk,
        keteranganFotoMasuk: keteranganFotoMasuk.trim(),
        fotoKeluar,
        keteranganFotoKeluar: keteranganFotoKeluar.trim(),
        ttdSupir,
        ttdAdmin,
        namaAdmin: namaAdmin.trim() || adminSignatureProfile?.nama || 'Admin Timbangan',
        catatan: catatan.trim(),
      };
      if (editingItem) {
        await onUpdate(editingItem.id, payload);
      } else {
        await onAdd(payload);
      }
      setFormOpen(false);
    } catch (err) {
      setSubmitError(
        err instanceof Error
          ? err.message
          : 'Gagal menyimpan data timbangan.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeleteRow = async (id: string) => {
    try {
      await onDelete(id);
      if (slipItem?.id === id) {
        setSlipItem(null);
      }
    } catch {
      // Error feedback is displayed by parent handler
    }
  };

  const handleExportPdf = (saveToDrive = false) => {
    const res = buildTimbanganPdf(
      companySettings,
      filtered,
      adminSignatureProfile
    );
    if (saveToDrive) onRequestSavePdfToDrive(res.fileName, res.blob);
    else res.doc.save(res.fileName);
  };

  const handleExportSlipPdf = (
    item: WeighbridgeRecord,
    paperType: 'a4' | 'continuous' = 'a4'
  ) => {
    const res = buildTimbanganSlipPdf(
      companySettings,
      item,
      adminSignatureProfile,
      paperType
    );
    res.doc.save(res.fileName);
  };

  const handleSaveQuickPaymentMeta = async () => {
    if (!activeSlipPreview || !canEdit) return;
    setSavingPaymentMeta(true);
    setSavedPaymentNotice(false);
    try {
      await onUpdate(activeSlipPreview.id, {
        noPembayaran: quickNoPembayaran.trim() || `PAY-${activeSlipPreview.id}`,
        tanggalPembayaran:
          quickTanggalPembayaran || activeSlipPreview.tanggal,
      });
      setSavedPaymentNotice(true);
    } finally {
      setSavingPaymentMeta(false);
    }
  };

  const handleExportPaymentSlipPdf = (
    item: WeighbridgeRecord,
    plyMode: '1-ply' | '4-ply'
  ) => {
    const res = buildTimbanganPaymentSlipPdf(
      companySettings,
      item,
      adminSignatureProfile,
      plyMode
    );
    res.doc.save(res.fileName);
  };

  return (
    <div className="space-y-6">
      {/* KPI Strip: Total Timbangan, Berat Bruto, Berat Tarra, Berat Netto */}
      <div className="print-hide-on-slip print-hide-on-payment-slip grid grid-cols-2 gap-4 lg:grid-cols-4">
        <div className="rounded-xl border border-[#E4E0D8] bg-white p-4">
          <div className="text-xs font-medium text-stone-500">
            Total Ritase Timbangan
          </div>
          <div className="font-mono-tabular mt-1.5 text-2xl font-bold text-stone-900">
            {totals.totalTimbangan}
          </div>
          <div className="mt-1 text-[11px] text-stone-500">
            {totals.avgDuration.completedCount > 0 ? (
              <span>
                Rata-rata di area:{' '}
                <strong className="font-semibold text-amber-700">
                  {totals.avgDuration.label}
                </strong>{' '}
                ({totals.avgDuration.completedCount} keluar)
              </span>
            ) : (
              'Total tiket / catatan SPB'
            )}
          </div>
        </div>
        <div className="rounded-xl border border-[#E4E0D8] bg-white p-4">
          <div className="text-xs font-medium text-stone-500">
            Total Berat Bruto
          </div>
          <div className="font-mono-tabular mt-1.5 text-xl font-bold text-stone-900">
            {formatKg(totals.totalBruto)}
          </div>
          <div className="mt-1 text-[11px] text-stone-500">
            Berat kotor truk + muatan material
          </div>
        </div>
        <div className="rounded-xl border border-[#E4E0D8] bg-white p-4">
          <div className="text-xs font-medium text-stone-500">
            Total Berat Tarra
          </div>
          <div className="font-mono-tabular mt-1.5 text-xl font-bold text-amber-700">
            {formatKg(totals.totalTarra)}
          </div>
          <div className="mt-1 text-[11px] text-stone-500">
            Berat kosong armada truk
          </div>
        </div>
        <div className="rounded-xl border border-[#E4E0D8] bg-white p-4">
          <div className="text-xs font-medium text-stone-500">
            Total Netto Material
          </div>
          <div className="font-mono-tabular mt-1.5 text-xl font-bold text-emerald-700">
            {formatKg(totals.totalNetto)}
          </div>
          <div className="mt-1 text-[11px] text-stone-500">
            Berat bersih material (Bruto - Tarra)
          </div>
        </div>
      </div>

      {/* Main Weighbridge Table */}
      <div className="print-hide-on-slip print-hide-on-payment-slip rounded-xl border border-[#E4E0D8] bg-white">
        <div className="flex flex-col gap-3 border-b border-[#ECE8E1] p-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h3 className="font-display text-sm font-semibold text-stone-900">
              Jembatan Timbang Material &amp; Nomor SPB
            </h3>
            <p className="text-xs text-stone-500">
              {canEdit
                ? 'Catat berat bruto, tarra, netto material tambang, nama supir, plat mobil, durasi area, serta slip pembayaran 4-ply.'
                : 'Mode pantau data jembatan timbang material dan tanda tangan serah terima.'}
            </p>
          </div>
          <div className="no-print flex flex-wrap items-center gap-2 shrink-0">
            <PrintActionControl recommendedMode="a4-landscape" />
            <div ref={downloadMenuRef} className="relative inline-block">
              <button
                type="button"
                onClick={() => setDownloadMenuOpen((prev) => !prev)}
                aria-haspopup="menu"
                aria-expanded={downloadMenuOpen}
                className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
              >
                <Download className="h-3.5 w-3.5 shrink-0" />
                <span>Unduh Laporan</span>
                <ChevronDown
                  className={`h-3.5 w-3.5 text-slate-400 transition-transform ${
                    downloadMenuOpen ? 'rotate-180' : ''
                  }`}
                />
              </button>

              {downloadMenuOpen && (
                <div
                  role="menu"
                  className="absolute right-0 z-40 mt-1.5 w-72 rounded-lg border border-slate-200 bg-white p-2 shadow-lg"
                >
                  <div className="px-2 py-1 text-[10px] font-bold uppercase tracking-wider text-slate-500">
                    Rekap Timbangan ({filtered.length} data)
                  </div>
                  <div className="space-y-1">
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setDownloadMenuOpen(false);
                        downloadTimbanganExcel(
                          companySettings,
                          filtered,
                          dateFilter || undefined
                        );
                      }}
                      className="flex w-full items-start gap-2.5 rounded-md px-2.5 py-2 text-left text-slate-700 transition-colors hover:bg-slate-50"
                    >
                      <FileSpreadsheet className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700" />
                      <div>
                        <div className="text-xs font-semibold text-slate-900">
                          Unduh Excel (.xlsx)
                        </div>
                        <div className="text-[11px] text-slate-500">
                          Sheet Rekap &amp; Ringkasan siap olah di Excel
                        </div>
                      </div>
                    </button>
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setDownloadMenuOpen(false);
                        downloadTimbanganCsv(filtered, dateFilter || undefined);
                      }}
                      className="flex w-full items-start gap-2.5 rounded-md px-2.5 py-2 text-left text-slate-700 transition-colors hover:bg-slate-50"
                    >
                      <FileText className="mt-0.5 h-4 w-4 shrink-0 text-slate-600" />
                      <div>
                        <div className="text-xs font-semibold text-slate-900">
                          Unduh CSV (.csv)
                        </div>
                        <div className="text-[11px] text-slate-500">
                          Format teks koma UTF-8 untuk Spreadsheet / Olah Data
                        </div>
                      </div>
                    </button>
                    {activeSlipPreview && (
                      <>
                        <div className="my-1 border-t border-slate-100" />
                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => {
                            setDownloadMenuOpen(false);
                            downloadTimbanganSlipContinuousExcel(
                              companySettings,
                              activeSlipPreview,
                              adminSignatureProfile?.nama
                            );
                          }}
                          className="flex w-full items-start gap-2.5 rounded-md px-2.5 py-2 text-left text-slate-700 transition-colors hover:bg-slate-50"
                        >
                          <FileSpreadsheet className="mt-0.5 h-4 w-4 shrink-0 text-blue-700" />
                          <div>
                            <div className="text-xs font-semibold text-slate-900">
                              Slip Continuous Excel (.xlsx)
                            </div>
                            <div className="text-[11px] text-slate-500">
                              Tiket {activeSlipPreview.nomorSpb} (9.5&quot; × 5.5&quot;)
                            </div>
                          </div>
                        </button>
                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => {
                            setDownloadMenuOpen(false);
                            downloadTimbanganPaymentSlipContinuousExcel(
                              companySettings,
                              effectivePaymentPreview || activeSlipPreview,
                              adminSignatureProfile?.nama
                            );
                          }}
                          className="flex w-full items-start gap-2.5 rounded-md px-2.5 py-2 text-left text-slate-700 transition-colors hover:bg-slate-50"
                        >
                          <Receipt className="mt-0.5 h-4 w-4 shrink-0 text-indigo-700" />
                          <div>
                            <div className="text-xs font-semibold text-slate-900">
                              Slip Pembayaran 4-Ply Excel (.xlsx)
                            </div>
                            <div className="text-[11px] text-slate-500">
                              Invoice 4 Rangkap Continuous (9.5&quot; × 5.5&quot;)
                            </div>
                          </div>
                        </button>
                      </>
                    )}
                  </div>
                </div>
              )}
            </div>
            <button
              type="button"
              onClick={() => handleExportPdf(false)}
              className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
            >
              <FileDown className="h-3.5 w-3.5" />
              Ekspor PDF
            </button>
            {workspaceConnected && (
              <button
                type="button"
                onClick={() => handleExportPdf(true)}
                className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
              >
                <CloudUpload className="h-3.5 w-3.5" />
                Simpan PDF ke Drive
              </button>
            )}
            {canEdit && (
              <button
                type="button"
                onClick={openCreate}
                className="inline-flex items-center gap-1.5 rounded-md px-3.5 py-2 text-xs font-medium text-white hover:opacity-90 whitespace-nowrap"
                style={{ backgroundColor: companySettings.primaryColor }}
              >
                <Plus className="h-3.5 w-3.5" />
                Tambah Timbangan
              </button>
            )}
          </div>
        </div>

        <div className="no-print flex flex-col gap-3 border-b border-slate-100 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-wrap items-center gap-2">
            <input
              type="date"
              value={dateFilter}
              onChange={(e) => setDateFilter(e.target.value)}
              className="font-mono-tabular rounded-md border border-slate-300 px-2.5 py-1.5 text-xs text-slate-900"
            />
            {dateFilter && (
              <button
                type="button"
                onClick={() => setDateFilter('')}
                className="rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-600 hover:bg-slate-50"
              >
                Semua Tanggal
              </button>
            )}
          </div>
          <div className="relative w-full sm:w-72">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari Antrian, Nomor SPB, plat mobil, supir..."
              className="w-full rounded-md border border-slate-200 bg-white py-1.5 pl-8 pr-3 text-xs text-slate-900 placeholder:text-slate-400 focus:border-blue-700 focus:outline-none"
            />
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-[#E4E0D8] bg-[#F7F5F0] text-stone-700">
                <th className="px-4 py-2.5 font-semibold">
                  No. Antrian &amp; SPB
                </th>
                <th className="px-4 py-2.5 font-semibold">
                  Tanggal &amp; Jam Masuk / Keluar
                </th>
                <th className="px-4 py-2.5 font-semibold">
                  Plat Mobil &amp; Supir
                </th>
                <th className="px-4 py-2.5 text-right font-semibold">Bruto</th>
                <th className="px-4 py-2.5 text-right font-semibold">Tarra</th>
                <th className="px-4 py-2.5 text-right font-semibold">Netto</th>
                <th className="px-4 py-2.5 font-semibold">
                  Foto &amp; Ket. Masuk / Keluar
                </th>
                <th className="px-4 py-2.5 font-semibold">TTD Supir / Admin</th>
                <th className="no-print px-4 py-2.5 text-right font-semibold">
                  Aksi
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.length === 0 ? (
                <tr>
                  <td
                    colSpan={9}
                    className="px-4 py-8 text-center text-xs text-slate-500"
                  >
                    Belum ada catatan timbangan yang sesuai dengan filter.
                  </td>
                </tr>
              ) : (
                filtered.map((item) => {
                  const rowDuration = calculateWeighbridgeDuration(
                    item.jamMasuk || item.jam,
                    item.jamKeluar
                  );
                  return (
                  <tr
                    key={item.id}
                    onClick={() => setSlipItem(item)}
                    className={`cursor-pointer hover:bg-slate-50/80 ${
                      activeSlipPreview?.id === item.id ? 'bg-blue-50/40' : ''
                    }`}
                  >
                    <td className="px-4 py-3 align-top">
                      <div className="font-mono-tabular text-[11px] font-semibold text-blue-700">
                        Antrian: {item.nomorAntrian || '-'}
                      </div>
                      <div className="font-mono-tabular font-semibold text-slate-900">
                        {item.nomorSpb}
                      </div>
                      <div className="font-mono-tabular text-[11px] text-slate-500">
                        {item.id} · {item.komoditas}
                      </div>
                    </td>
                    <td className="font-mono-tabular px-4 py-3 align-top text-slate-700">
                      <div>{item.tanggal}</div>
                      <div className="text-[11px] text-slate-500">
                        Masuk: {item.jamMasuk || item.jam || '-'} · Keluar:{' '}
                        {item.jamKeluar || '-'}
                      </div>
                      <div
                        className={`mt-1 inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-semibold ${
                          rowDuration
                            ? 'bg-blue-50 text-blue-800'
                            : 'bg-amber-50 text-amber-700'
                        }`}
                      >
                        <Clock className="h-2.5 w-2.5 shrink-0" />
                        <span>
                          {rowDuration
                            ? `Lama di area: ${rowDuration.label}`
                            : 'Masih di area tambang'}
                        </span>
                      </div>
                    </td>
                    <td className="px-4 py-3 align-top">
                      <div className="font-mono-tabular font-semibold text-slate-900">
                        {item.platMobil}
                      </div>
                      <div className="text-[11px] text-slate-600">
                        Supir: {item.namaSupir}
                      </div>
                    </td>
                    <td className="font-mono-tabular px-4 py-3 text-right align-top text-slate-800">
                      {formatKg(item.beratBruto)}
                    </td>
                    <td className="font-mono-tabular px-4 py-3 text-right align-top text-amber-700">
                      {formatKg(item.beratTarra)}
                    </td>
                    <td className="font-mono-tabular px-4 py-3 text-right align-top font-bold text-emerald-700">
                      {formatKg(item.beratNetto)}
                    </td>
                    <td className="px-4 py-3 align-top text-[11px]">
                      <div className="flex items-center gap-1">
                        <span
                          className={
                            item.fotoMasuk
                              ? 'font-medium text-emerald-700'
                              : 'text-slate-500'
                          }
                        >
                          Masuk: {item.fotoMasuk ? 'Ada' : '-'}
                        </span>
                        {item.keteranganFotoMasuk && (
                          <span
                            className="max-w-[140px] truncate text-slate-600"
                            title={item.keteranganFotoMasuk}
                          >
                            · {item.keteranganFotoMasuk}
                          </span>
                        )}
                      </div>
                      <div className="mt-0.5 flex items-center gap-1">
                        <span
                          className={
                            item.fotoKeluar
                              ? 'font-medium text-emerald-700'
                              : 'text-slate-500'
                          }
                        >
                          Keluar: {item.fotoKeluar ? 'Ada' : '-'}
                        </span>
                        {item.keteranganFotoKeluar && (
                          <span
                            className="max-w-[140px] truncate text-slate-600"
                            title={item.keteranganFotoKeluar}
                          >
                            · {item.keteranganFotoKeluar}
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="px-4 py-3 align-top text-[11px]">
                      <div
                        className={
                          item.ttdSupir ? 'text-emerald-700' : 'text-slate-600'
                        }
                      >
                        Supir: {item.ttdSupir ? 'Digital' : 'Manual'}
                      </div>
                      <div
                        className={
                          item.ttdAdmin ? 'text-emerald-700' : 'text-slate-600'
                        }
                      >
                        Admin: {item.ttdAdmin ? 'Digital' : 'Manual'}
                      </div>
                    </td>
                    <td
                      className="no-print px-4 py-3 text-right align-top"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => {
                            setSlipItem(item);
                            setBottomSlipTab('payment');
                            bottomSlipRef.current?.scrollIntoView({
                              behavior: 'smooth',
                              block: 'start',
                            });
                          }}
                          className="rounded border border-blue-200 bg-blue-50 px-2 py-1 text-[11px] font-medium text-blue-700 hover:bg-blue-100 whitespace-nowrap"
                          title="Buka Slip Pembayaran 4-Ply Continuous Form"
                        >
                          <Receipt className="inline h-3 w-3 mr-1" />
                          Slip Bayar
                        </button>
                        <button
                          type="button"
                          onClick={() => handleExportSlipPdf(item)}
                          className="rounded border border-slate-200 bg-white px-2 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
                          title="Unduh Slip Timbangan SPB (PDF)"
                        >
                          <FileText className="inline h-3 w-3 mr-1" />
                          Slip PDF
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            downloadTimbanganSlipContinuousExcel(
                              companySettings,
                              item,
                              adminSignatureProfile?.nama
                            )
                          }
                          className="rounded border border-slate-200 bg-white px-2 py-1 text-[11px] font-medium text-emerald-700 hover:bg-emerald-50 whitespace-nowrap"
                          title="Unduh Slip Continuous Excel (.xlsx)"
                        >
                          <FileSpreadsheet className="inline h-3 w-3 mr-1" />
                          Slip Excel
                        </button>
                        {canEdit && (
                          <>
                            <button
                              type="button"
                              onClick={() => openEdit(item)}
                              className="rounded p-1.5 text-slate-500 hover:bg-slate-100 hover:text-blue-700"
                              title="Edit timbangan & tanda tangan"
                            >
                              <Pencil className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => void handleDeleteRow(item.id)}
                              className="rounded p-1.5 text-slate-500 hover:bg-red-50 hover:text-red-700"
                              title="Hapus data timbangan"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                  );
                })
              )}
            </tbody>
            <tfoot>
              <tr className="border-t-2 border-slate-300 bg-slate-50 font-bold text-slate-900">
                <td colSpan={3} className="px-4 py-3">
                  TOTAL ({totals.totalTimbangan} Timbangan)
                </td>
                <td className="font-mono-tabular px-4 py-3 text-right">
                  {formatKg(totals.totalBruto)}
                </td>
                <td className="font-mono-tabular px-4 py-3 text-right text-amber-700">
                  {formatKg(totals.totalTarra)}
                </td>
                <td className="font-mono-tabular px-4 py-3 text-right text-emerald-700">
                  {formatKg(totals.totalNetto)}
                </td>
                <td colSpan={3} />
              </tr>
            </tfoot>
          </table>
        </div>
      </div>

      {/* Bottom Slip Detail & Slip Pembayaran 4-Ply Continuous Form */}
      {activeSlipPreview && (
        <div ref={bottomSlipRef} className="space-y-3">
          {/* Switcher Tab: Slip SPB vs Slip Pembayaran 4-Ply */}
          <div className="no-print flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-200 bg-slate-50/80 px-4 py-2.5">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setBottomSlipTab('spb')}
                className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors ${
                  bottomSlipTab === 'spb'
                    ? 'bg-slate-900 text-white'
                    : 'border border-slate-300 bg-white text-slate-700 hover:bg-slate-100'
                }`}
              >
                <FileText className="h-3.5 w-3.5" />
                Slip SPB &amp; Foto Timbangan
              </button>
              <button
                type="button"
                onClick={() => setBottomSlipTab('payment')}
                className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors ${
                  bottomSlipTab === 'payment'
                    ? 'bg-blue-700 text-white'
                    : 'border border-slate-300 bg-white text-slate-700 hover:bg-slate-100'
                }`}
              >
                <Receipt className="h-3.5 w-3.5" />
                Slip Pembayaran (Invoice 4-Ply Continuous)
              </button>
            </div>
            <div className="text-[11px] text-slate-500">
              Data aktif:{' '}
              <span className="font-mono-tabular font-semibold text-slate-800">
                {activeSlipPreview.platMobil} · {activeSlipPreview.namaSupir}
              </span>
            </div>
          </div>

          {bottomSlipTab === 'spb' && (
            <div className="print-slip-card print-hide-on-payment-slip rounded-lg border border-slate-200 bg-white p-5">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-3">
                <div>
                  <h3 className="text-sm font-semibold text-slate-900">
                    Tiket / Slip Timbangan Aktif · {activeSlipPreview.nomorSpb}
                  </h3>
                  <p className="text-xs text-slate-500">
                    Antrian{' '}
                    <span className="font-mono-tabular font-semibold text-blue-700">
                      {activeSlipPreview.nomorAntrian || '-'}
                    </span>{' '}
                    · Tanggal {activeSlipPreview.tanggal} · Masuk{' '}
                    {activeSlipPreview.jamMasuk || activeSlipPreview.jam || '-'} · Keluar{' '}
                    {activeSlipPreview.jamKeluar || '-'} · Lama di Area{' '}
                    <span className="font-semibold text-blue-700">
                      {activeSlipDuration ? activeSlipDuration.label : 'Belum keluar'}
                    </span>{' '}
                    · Plat{' '}
                    <span className="font-mono-tabular font-semibold text-slate-800">
                      {activeSlipPreview.platMobil}
                    </span>{' '}
                    · Supir {activeSlipPreview.namaSupir}
                  </p>
                </div>
                <div className="no-print flex flex-wrap items-center gap-2 shrink-0">
                  <PrintActionControl
                    label="Cetak Slip Printer"
                    compact
                    printScope="timbangan-slip"
                    recommendedMode="continuous-half"
                  />
                  <button
                    type="button"
                    onClick={() => handleExportSlipPdf(activeSlipPreview, 'a4')}
                    className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
                  >
                    <FileDown className="h-3.5 w-3.5" />
                    Slip PDF (A4)
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      handleExportSlipPdf(activeSlipPreview, 'continuous')
                    }
                    className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
                  >
                    <FileDown className="h-3.5 w-3.5" />
                    Slip PDF (Continuous)
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      downloadTimbanganSlipContinuousExcel(
                        companySettings,
                        activeSlipPreview,
                        adminSignatureProfile?.nama
                      )
                    }
                    className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-emerald-700 hover:bg-emerald-50 whitespace-nowrap"
                  >
                    <FileSpreadsheet className="h-3.5 w-3.5" />
                    Slip Excel (Continuous)
                  </button>
                </div>
              </div>

              <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
                <div className="rounded border border-blue-200 bg-blue-50/50 p-3">
                  <div className="text-[11px] text-slate-500">Nomor Antrian</div>
                  <div className="font-mono-tabular mt-0.5 text-xs font-bold text-blue-800">
                    {activeSlipPreview.nomorAntrian || '-'}
                  </div>
                </div>
                <div className="rounded border border-slate-200 bg-slate-50 p-3">
                  <div className="text-[11px] text-slate-500">Nomor SPB</div>
                  <div className="font-mono-tabular mt-0.5 text-xs font-bold text-slate-900">
                    {activeSlipPreview.nomorSpb}
                  </div>
                </div>
                <div className="rounded border border-slate-200 bg-slate-50 p-3">
                  <div className="text-[11px] text-slate-500">
                    Jam Masuk / Keluar &amp; Lama
                  </div>
                  <div className="font-mono-tabular mt-0.5 text-xs font-bold text-slate-900">
                    {activeSlipPreview.jamMasuk || activeSlipPreview.jam || '-'} /{' '}
                    {activeSlipPreview.jamKeluar || '-'}
                  </div>
                  <div className="mt-0.5 text-[11px] font-semibold text-blue-700">
                    {activeSlipDuration
                      ? `Lama: ${activeSlipDuration.label}`
                      : 'Masih di area tambang'}
                  </div>
                </div>
                <div className="rounded border border-slate-200 bg-slate-50 p-3">
                  <div className="text-[11px] text-slate-500">Berat Bruto</div>
                  <div className="font-mono-tabular mt-0.5 text-sm font-bold text-slate-900">
                    {formatKg(activeSlipPreview.beratBruto)}
                  </div>
                </div>
                <div className="rounded border border-slate-200 bg-slate-50 p-3">
                  <div className="text-[11px] text-slate-500">Berat Tarra</div>
                  <div className="font-mono-tabular mt-0.5 text-sm font-bold text-amber-700">
                    {formatKg(activeSlipPreview.beratTarra)}
                  </div>
                </div>
                <div className="rounded border border-slate-200 bg-emerald-50/50 p-3">
                  <div className="text-[11px] text-slate-500">Berat Netto</div>
                  <div className="font-mono-tabular mt-0.5 text-sm font-bold text-emerald-700">
                    {formatKg(activeSlipPreview.beratNetto)}
                  </div>
                </div>
              </div>

              {/* Foto & Keterangan Timbangan Masuk / Keluar */}
              <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="rounded-md border border-slate-200 bg-slate-50/40 p-3">
                  <div className="flex items-center justify-between text-xs font-semibold text-slate-700">
                    <span className="inline-flex items-center gap-1.5">
                      <Camera className="h-3.5 w-3.5 text-slate-500" />
                      Foto Timbangan Masuk
                    </span>
                    <span className="font-mono-tabular text-[11px] font-normal text-slate-500">
                      Masuk: {activeSlipPreview.jamMasuk || activeSlipPreview.jam || '-'}
                    </span>
                  </div>
                  <div className="mt-2 flex h-36 items-center justify-center overflow-hidden rounded border border-slate-200 bg-white">
                    {activeSlipPreview.fotoMasuk ? (
                      <img
                        src={activeSlipPreview.fotoMasuk}
                        alt={`Foto Timbangan Masuk ${activeSlipPreview.nomorSpb}`}
                        className="h-full w-full object-contain"
                      />
                    ) : (
                      <div className="flex flex-col items-center gap-1 text-[11px] text-slate-400">
                        <ImageIcon className="h-5 w-5" />
                        <span>Tidak ada foto masuk</span>
                      </div>
                    )}
                  </div>
                  <div className="mt-2 text-xs text-slate-700">
                    <span className="font-semibold text-slate-600">Keterangan: </span>
                    {activeSlipPreview.keteranganFotoMasuk || '-'}
                  </div>
                </div>

                <div className="rounded-md border border-slate-200 bg-slate-50/40 p-3">
                  <div className="flex items-center justify-between text-xs font-semibold text-slate-700">
                    <span className="inline-flex items-center gap-1.5">
                      <Camera className="h-3.5 w-3.5 text-slate-500" />
                      Foto Timbangan Keluar
                    </span>
                    <span className="font-mono-tabular text-[11px] font-normal text-slate-500">
                      Keluar: {activeSlipPreview.jamKeluar || '-'}
                    </span>
                  </div>
                  <div className="mt-2 flex h-36 items-center justify-center overflow-hidden rounded border border-slate-200 bg-white">
                    {activeSlipPreview.fotoKeluar ? (
                      <img
                        src={activeSlipPreview.fotoKeluar}
                        alt={`Foto Timbangan Keluar ${activeSlipPreview.nomorSpb}`}
                        className="h-full w-full object-contain"
                      />
                    ) : (
                      <div className="flex flex-col items-center gap-1 text-[11px] text-slate-400">
                        <ImageIcon className="h-5 w-5" />
                        <span>Tidak ada foto keluar</span>
                      </div>
                    )}
                  </div>
                  <div className="mt-2 text-xs text-slate-700">
                    <span className="font-semibold text-slate-600">Keterangan: </span>
                    {activeSlipPreview.keteranganFotoKeluar || '-'}
                  </div>
                </div>
              </div>

              {/* Tanda Tangan Supir & Admin Timbangan Dibawah (Kosong jika tidak ada TTD digital agar bisa TTD manual pena/pulpen) */}
              <div className="mt-6 grid grid-cols-1 gap-6 border-t border-slate-200 pt-5 sm:grid-cols-2">
                <div className="print-slip-sig-box flex flex-col items-center rounded-md border border-slate-100 bg-slate-50/50 p-4 text-center">
                  <div className="text-xs font-semibold text-slate-700">
                    Tanda Tangan Supir
                  </div>
                  <div className="print-slip-sig-space my-3 flex h-24 w-full items-center justify-center">
                    {activeSlipPreview.ttdSupir ? (
                      <img
                        src={activeSlipPreview.ttdSupir}
                        alt={`TTD Supir ${activeSlipPreview.namaSupir}`}
                        className="max-h-24 max-w-[200px] object-contain"
                      />
                    ) : null}
                  </div>
                  <div className="w-48 border-t border-slate-300 pt-2 text-xs font-bold text-slate-900">
                    ( {activeSlipPreview.namaSupir} )
                  </div>
                </div>

                <div className="print-slip-sig-box flex flex-col items-center rounded-md border border-slate-100 bg-slate-50/50 p-4 text-center">
                  <div className="text-xs font-semibold text-slate-700">
                    Tanda Tangan Admin Timbangan
                  </div>
                  <div className="print-slip-sig-space my-3 flex h-24 w-full items-center justify-center">
                    {activeSlipPreview.ttdAdmin ||
                    adminSignatureProfile?.ttdDataUrl ? (
                      <img
                        src={
                          activeSlipPreview.ttdAdmin ||
                          adminSignatureProfile?.ttdDataUrl
                        }
                        alt={`TTD Admin ${activeSlipPreview.namaAdmin}`}
                        className="max-h-24 max-w-[200px] object-contain"
                      />
                    ) : null}
                  </div>
                  <div className="w-48 border-t border-slate-300 pt-2 text-xs font-bold text-slate-900">
                    ( {activeSlipPreview.namaAdmin} )
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Tab 2: Slip Pembayaran Invoice 4-Ply Continuous Form (9.5" x 5.5" / 241 x 140 mm) */}
          {bottomSlipTab === 'payment' && effectivePaymentPreview && (
            <div className="print-hide-on-slip rounded-lg border border-slate-200 bg-white p-5">
              {/* Toolbar Cetak, Ekspor & Edit No/Tanggal Pembayaran */}
              <div className="no-print space-y-4 border-b border-slate-200 pb-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <h3 className="text-sm font-semibold text-slate-900">
                      Slip Pembayaran Timbangan (Invoice 4-Ply Continuous Form)
                    </h3>
                    <p className="text-xs text-slate-500">
                      Ukuran printout Continuous Form 9,5&quot; × 5,5&quot; (241 × 140 mm)
                      dengan kolom tanda tangan manual Supir &amp; Admin Timbangan.
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <div className="inline-flex rounded-md border border-slate-300 bg-slate-50 p-0.5 text-[11px]">
                      <button
                        type="button"
                        onClick={() => setPaymentPrintPlyMode('1-ply')}
                        className={`rounded px-2.5 py-1 font-medium transition-colors ${
                          paymentPrintPlyMode === '1-ply'
                            ? 'bg-white text-slate-900 shadow-xs'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                        title="Cetak 1 halaman jika menggunakan kertas karbon NCR 4-ply fisik"
                      >
                        1 Lembar (Kertas NCR 4-Ply)
                      </button>
                      <button
                        type="button"
                        onClick={() => setPaymentPrintPlyMode('4-ply')}
                        className={`rounded px-2.5 py-1 font-medium transition-colors ${
                          paymentPrintPlyMode === '4-ply'
                            ? 'bg-white text-slate-900 shadow-xs'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                        title="Cetak 4 lembar berurutan (Putih, Merah, Kuning, Hijau)"
                      >
                        4 Rangkap (Putih–Hijau)
                      </button>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        triggerPrint('continuous-half', 'payment-slip')
                      }
                      className="inline-flex items-center gap-1.5 rounded-md bg-blue-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-800 whitespace-nowrap"
                    >
                      <Printer className="h-3.5 w-3.5" />
                      Cetak Continuous Form (9.5&quot; × 5.5&quot;)
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        handleExportPaymentSlipPdf(
                          effectivePaymentPreview,
                          paymentPrintPlyMode
                        )
                      }
                      className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
                    >
                      <FileDown className="h-3.5 w-3.5" />
                      PDF Continuous ({paymentPrintPlyMode === '1-ply' ? '1 Ply' : '4 Ply'})
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        downloadTimbanganPaymentSlipContinuousExcel(
                          companySettings,
                          effectivePaymentPreview,
                          adminSignatureProfile?.nama
                        )
                      }
                      className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-emerald-700 hover:bg-emerald-50 whitespace-nowrap"
                    >
                      <FileSpreadsheet className="h-3.5 w-3.5" />
                      Excel 4-Ply (.xlsx)
                    </button>
                  </div>
                </div>

                {/* Quick Edit No. Pembayaran & Tanggal Pembayaran */}
                <div className="flex flex-wrap items-end justify-between gap-3 rounded-md border border-slate-200 bg-slate-50/70 p-3">
                  <div className="grid flex-1 grid-cols-1 gap-3 sm:grid-cols-2 lg:max-w-xl">
                    <div>
                      <label className="mb-1 block text-[11px] font-semibold text-slate-700">
                        No. Pembayaran
                      </label>
                      <input
                        type="text"
                        maxLength={80}
                        disabled={!canEdit}
                        value={quickNoPembayaran}
                        onChange={(e) => {
                          setQuickNoPembayaran(e.target.value);
                          setSavedPaymentNotice(false);
                        }}
                        placeholder="PAY/2026/11/001"
                        className="font-mono-tabular w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 disabled:bg-slate-100"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-[11px] font-semibold text-slate-700">
                        Tanggal, Bulan &amp; Tahun Pembayaran
                      </label>
                      <input
                        type="date"
                        disabled={!canEdit}
                        value={quickTanggalPembayaran}
                        onChange={(e) => {
                          setQuickTanggalPembayaran(e.target.value);
                          setSavedPaymentNotice(false);
                        }}
                        className="font-mono-tabular w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 disabled:bg-slate-100"
                      />
                    </div>
                  </div>
                  {canEdit && (
                    <div className="flex items-center gap-2">
                      {savedPaymentNotice && (
                        <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700">
                          <Check className="h-3.5 w-3.5" />
                          Tersimpan
                        </span>
                      )}
                      <button
                        type="button"
                        disabled={savingPaymentMeta}
                        onClick={() => void handleSaveQuickPaymentMeta()}
                        className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-100 disabled:opacity-60"
                      >
                        {savingPaymentMeta
                          ? 'Menyimpan...'
                          : 'Simpan No. & Tgl Bayar'}
                      </button>
                    </div>
                  )}
                </div>

                {/* Selector Pratinjau 4 Rangkap Ply (Putih, Merah, Kuning, Hijau) */}
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-[11px] font-semibold text-slate-500">
                    Pratinjau Rangkap:
                  </span>
                  {PAYMENT_SLIP_PLIES.map((plyInfo, idx) => (
                    <button
                      key={plyInfo.ply}
                      type="button"
                      onClick={() => setActivePlyIndex(idx as 0 | 1 | 2 | 3)}
                      className={`rounded-md border px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                        activePlyIndex === idx
                          ? 'border-slate-900 bg-slate-900 text-white'
                          : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      Lembar {plyInfo.ply} · {plyInfo.colorName}
                    </button>
                  ))}
                </div>
              </div>

              {/* Pratinjau Layar Slip Pembayaran Continuous Form (Proporsi 9.5" x 5.5") */}
              {(() => {
                const activePly = PAYMENT_SLIP_PLIES[activePlyIndex];
                const theme = PLY_SCREEN_THEMES[activePlyIndex];
                const adminLabel =
                  effectivePaymentPreview.namaAdmin ||
                  adminSignatureProfile?.nama ||
                  'Admin Timbangan';

                return (
                  <div className="no-print mt-4 flex justify-center overflow-x-auto pb-2">
                    <div
                      className={`relative w-full max-w-[910px] rounded-md border-2 ${theme.border} ${theme.bg} px-7 py-5 font-mono text-slate-900 shadow-xs`}
                    >
                      {/* Motif lubang pin continuous form di sisi kiri & kanan */}
                      <div
                        aria-hidden="true"
                        className="pointer-events-none absolute inset-y-4 left-2 flex flex-col justify-between"
                      >
                        {Array.from({ length: 10 }).map((_, i) => (
                          <span
                            key={`pin-l-${i}`}
                            className="h-2.5 w-2.5 rounded-full border border-slate-400/70 bg-white/90"
                          />
                        ))}
                      </div>
                      <div
                        aria-hidden="true"
                        className="pointer-events-none absolute inset-y-4 right-2 flex flex-col justify-between"
                      >
                        {Array.from({ length: 10 }).map((_, i) => (
                          <span
                            key={`pin-r-${i}`}
                            className="h-2.5 w-2.5 rounded-full border border-slate-400/70 bg-white/90"
                          />
                        ))}
                      </div>

                      {/* Header Invoice */}
                      <div className="flex flex-wrap items-start justify-between gap-3 border-b-2 border-dashed border-slate-700 pb-3">
                        <div>
                          <div className="text-base font-bold uppercase tracking-wide text-slate-950">
                            {companySettings.companyName || 'Perusahaan Anda'}
                          </div>
                          <div className="text-[11px] text-slate-600">
                            Owner: {companySettings.ownerName || '-'} · Continuous Form 9.5&quot; × 5.5&quot;
                          </div>
                        </div>
                        <div className="text-right">
                          <div className="text-sm font-bold tracking-wider text-slate-950">
                            SLIP PEMBAYARAN TIMBANGAN
                          </div>
                          <div className="mt-1 inline-block">
                            <span
                              className={`rounded px-2 py-0.5 text-[10px] font-bold tracking-wide ${theme.badge}`}
                            >
                              {activePly.label}
                            </span>
                          </div>
                        </div>
                      </div>

                      {/* Grid Data Wajib Slip Pembayaran */}
                      <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-2">
                        <div
                          className={`rounded border ${theme.accentBorder} bg-white/70 p-3 text-xs`}
                        >
                          <div className="mb-2 border-b border-dashed border-slate-400 pb-1 text-[11px] font-bold uppercase text-slate-700">
                            Identitas Pembayaran &amp; Kendaraan
                          </div>
                          <dl className="space-y-1.5">
                            <div className="flex justify-between gap-2">
                              <dt className="text-slate-600">No. Pembayaran</dt>
                              <dd className="font-bold text-slate-950">
                                {effectivePaymentPreview.noPembayaran}
                              </dd>
                            </div>
                            <div className="flex justify-between gap-2">
                              <dt className="text-slate-600">Tgl / Bln / Thn Bayar</dt>
                              <dd className="text-right font-bold text-slate-950">
                                {paymentDateParts.fullDate}
                              </dd>
                            </div>
                            <div className="flex justify-between gap-2 text-[11px] text-slate-600">
                              <dt>Rincian Tanggal</dt>
                              <dd>
                                Tgl {paymentDateParts.day} · Bln{' '}
                                {paymentDateParts.monthName} · Thn{' '}
                                {paymentDateParts.year}
                              </dd>
                            </div>
                            <div className="flex justify-between gap-2">
                              <dt className="text-slate-600">Nomor Plat Mobil</dt>
                              <dd className="font-bold text-slate-950">
                                {effectivePaymentPreview.platMobil}
                              </dd>
                            </div>
                            <div className="flex justify-between gap-2">
                              <dt className="text-slate-600">Nama Supir</dt>
                              <dd className="font-bold text-slate-950">
                                {effectivePaymentPreview.namaSupir}
                              </dd>
                            </div>
                          </dl>
                        </div>

                        <div
                          className={`rounded border ${theme.accentBorder} bg-white/70 p-3 text-xs`}
                        >
                          <div className="mb-2 border-b border-dashed border-slate-400 pb-1 text-[11px] font-bold uppercase text-slate-700">
                            Rincian Berat Timbangan (kg)
                          </div>
                          <dl className="space-y-1.5">
                            <div className="flex justify-between gap-2">
                              <dt className="text-slate-600">Berat Bruto</dt>
                              <dd className="font-bold text-slate-950">
                                {formatKg(effectivePaymentPreview.beratBruto)}
                              </dd>
                            </div>
                            <div className="flex justify-between gap-2">
                              <dt className="text-slate-600">Berat Tarra</dt>
                              <dd className="font-bold text-slate-950">
                                {formatKg(effectivePaymentPreview.beratTarra)}
                              </dd>
                            </div>
                            <div className="flex justify-between gap-2 border-t border-dashed border-slate-400 pt-1.5 text-sm">
                              <dt className="font-bold text-slate-900">
                                Berat Netto Bersih
                              </dt>
                              <dd className="font-bold text-slate-950">
                                {formatKg(effectivePaymentPreview.beratNetto)}
                              </dd>
                            </div>
                            <div className="flex justify-between gap-2 pt-1 text-[11px] text-slate-600">
                              <dt>Ref. No. SPB / Antrian</dt>
                              <dd>
                                {effectivePaymentPreview.nomorSpb} (
                                {effectivePaymentPreview.nomorAntrian || '-'})
                              </dd>
                            </div>
                          </dl>
                        </div>
                      </div>

                      {/* Kolom Tanda Tangan Manual (Kosong untuk tanda tangan pena/pulpen) */}
                      <div className="mt-5 grid grid-cols-2 gap-8 border-t border-dashed border-slate-700 pt-4 text-center text-xs">
                        <div className="flex flex-col items-center">
                          <div className="font-semibold text-slate-800">
                            Tanda Tangan Supir (Manual)
                          </div>
                          <div className="my-2 h-16 w-56 border-b border-dotted border-slate-400" />
                          <div className="font-bold text-slate-950">
                            ( {effectivePaymentPreview.namaSupir} )
                          </div>
                        </div>
                        <div className="flex flex-col items-center">
                          <div className="font-semibold text-slate-800">
                            Tanda Tangan Admin Timbangan (Manual)
                          </div>
                          <div className="my-2 h-16 w-56 border-b border-dotted border-slate-400" />
                          <div className="font-bold text-slate-950">
                            ( {adminLabel} )
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })()}

              {/* Print-Only DOM untuk Printer Continuous Form 9.5" x 5.5" */}
              <div className="print-only font-mono text-black">
                {(paymentPrintPlyMode === '1-ply'
                  ? [PAYMENT_SLIP_PLIES[activePlyIndex]]
                  : PAYMENT_SLIP_PLIES
                ).map((plyInfo) => {
                  const adminLabel =
                    effectivePaymentPreview.namaAdmin ||
                    adminSignatureProfile?.nama ||
                    'Admin Timbangan';
                  return (
                    <div
                      key={`print-ply-${plyInfo.ply}`}
                      className="print-payment-ply-page mx-auto w-full max-w-[232mm] border border-black p-3"
                    >
                      <div className="flex items-start justify-between border-b border-dashed border-black pb-2">
                        <div>
                          <div className="text-sm font-bold uppercase">
                            {companySettings.companyName || 'Perusahaan Anda'}
                          </div>
                          <div className="text-[9.5px]">
                            Owner: {companySettings.ownerName || '-'}
                          </div>
                        </div>
                        <div className="text-right">
                          <div className="text-xs font-bold uppercase">
                            SLIP PEMBAYARAN TIMBANGAN (INVOICE 4-PLY)
                          </div>
                          <div className="text-[9.5px] font-bold">
                            {plyInfo.label}
                          </div>
                        </div>
                      </div>

                      <table className="mt-2 w-full border-collapse text-[10px]">
                        <thead>
                          <tr>
                            <th className="border border-black px-2 py-1 text-left">
                              DATA PEMBAYARAN &amp; KENDARAAN
                            </th>
                            <th className="border border-black px-2 py-1 text-left">
                              RINCIAN TIMBANGAN (KG)
                            </th>
                          </tr>
                        </thead>
                        <tbody>
                          <tr>
                            <td className="border border-black px-2 py-1">
                              No. Pembayaran :{' '}
                              <strong>{effectivePaymentPreview.noPembayaran}</strong>
                            </td>
                            <td className="border border-black px-2 py-1">
                              Berat Bruto :{' '}
                              <strong>
                                {formatKg(effectivePaymentPreview.beratBruto)}
                              </strong>
                            </td>
                          </tr>
                          <tr>
                            <td className="border border-black px-2 py-1">
                              Tgl/Bln/Thn Pembayaran :{' '}
                              <strong>{paymentDateParts.fullDate}</strong> (Tgl{' '}
                              {paymentDateParts.day} / Bln {paymentDateParts.monthName} /
                              Thn {paymentDateParts.year})
                            </td>
                            <td className="border border-black px-2 py-1">
                              Berat Tarra :{' '}
                              <strong>
                                {formatKg(effectivePaymentPreview.beratTarra)}
                              </strong>
                            </td>
                          </tr>
                          <tr>
                            <td className="border border-black px-2 py-1">
                              Nomor Plat Mobil :{' '}
                              <strong>{effectivePaymentPreview.platMobil}</strong>
                            </td>
                            <td className="border border-black px-2 py-1">
                              Berat Netto Bersih :{' '}
                              <strong>
                                {formatKg(effectivePaymentPreview.beratNetto)}
                              </strong>
                            </td>
                          </tr>
                          <tr>
                            <td className="border border-black px-2 py-1">
                              Nama Supir :{' '}
                              <strong>{effectivePaymentPreview.namaSupir}</strong>
                            </td>
                            <td className="border border-black px-2 py-1">
                              No. SPB / Antrian : {effectivePaymentPreview.nomorSpb} (
                              {effectivePaymentPreview.nomorAntrian || '-'})
                            </td>
                          </tr>
                        </tbody>
                      </table>

                      <div className="mt-3 grid grid-cols-2 gap-6 text-center text-[10px]">
                        <div className="flex flex-col items-center">
                          <div className="font-bold">
                            Tanda Tangan Supir (Manual)
                          </div>
                          <div className="h-12 w-48" />
                          <div className="w-48 border-t border-black pt-1 font-bold">
                            ( {effectivePaymentPreview.namaSupir} )
                          </div>
                        </div>
                        <div className="flex flex-col items-center">
                          <div className="font-bold">
                            Tanda Tangan Admin Timbangan (Manual)
                          </div>
                          <div className="h-12 w-48" />
                          <div className="w-48 border-t border-black pt-1 font-bold">
                            ( {adminLabel} )
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Modal: Create / Edit Timbangan */}
      {formOpen && canEdit && (
        <div
          className="no-print fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-lg border border-slate-200 bg-white p-6 shadow-lg">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-base font-semibold text-slate-900">
                {editingItem
                  ? `Edit Data Timbangan (${editingItem.id})`
                  : 'Catat Data Timbangan Baru'}
              </h3>
              <button
                type="button"
                onClick={() => setFormOpen(false)}
                className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="mt-4 space-y-4 text-xs">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
                <div>
                  <label className="mb-1 block font-semibold text-slate-700">
                    Nomor Antrian
                  </label>
                  <input
                    type="text"
                    maxLength={40}
                    value={nomorAntrian}
                    onChange={(e) => setNomorAntrian(e.target.value)}
                    placeholder="ANT-001"
                    className="font-mono-tabular w-full rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-900"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-semibold text-slate-700">
                    Nomor SPB
                  </label>
                  <input
                    type="text"
                    required
                    value={nomorSpb}
                    onChange={(e) => setNomorSpb(e.target.value)}
                    placeholder="SPB/2026/11/003"
                    className="font-mono-tabular w-full rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-900"
                  />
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
                    className="font-mono-tabular w-full rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-900"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-semibold text-slate-700">
                    Jam Masuk
                  </label>
                  <input
                    type="time"
                    required
                    value={jamMasuk}
                    onChange={(e) => setJamMasuk(e.target.value)}
                    className="font-mono-tabular w-full rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-900"
                  />
                </div>
                <div>
                  <div className="mb-1 flex items-center justify-between">
                    <label className="block font-semibold text-slate-700">
                      Jam Keluar
                    </label>
                    <button
                      type="button"
                      onClick={() =>
                        setJamKeluar(new Date().toTimeString().slice(0, 5))
                      }
                      className="text-[10px] font-semibold text-blue-700 hover:underline"
                    >
                      Isi Sekarang
                    </button>
                  </div>
                  <input
                    type="time"
                    value={jamKeluar}
                    onChange={(e) => setJamKeluar(e.target.value)}
                    className="font-mono-tabular w-full rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-900"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 rounded-md border border-indigo-100 bg-indigo-50/40 p-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block font-semibold text-slate-700">
                    No. Pembayaran (Slip Pembayaran 4-Ply)
                  </label>
                  <input
                    type="text"
                    maxLength={80}
                    value={noPembayaran}
                    onChange={(e) => setNoPembayaran(e.target.value)}
                    placeholder="PAY/2026/11/001"
                    className="font-mono-tabular w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-semibold text-slate-700">
                    Tanggal, Bulan &amp; Tahun Pembayaran
                  </label>
                  <input
                    type="date"
                    value={tanggalPembayaran}
                    onChange={(e) => setTanggalPembayaran(e.target.value)}
                    className="font-mono-tabular w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
                  />
                </div>
              </div>

              {/* Penghitung Otomatis Lama Kendaraan di Area Tambang */}
              <div
                className={`flex flex-wrap items-center justify-between gap-2 rounded-md border px-3.5 py-2.5 ${
                  computedDuration
                    ? 'border-blue-200 bg-blue-50/70 text-blue-900'
                    : 'border-slate-200 bg-slate-50 text-slate-600'
                }`}
              >
                <div className="flex items-center gap-2">
                  <Clock
                    className={`h-4 w-4 shrink-0 ${
                      computedDuration ? 'text-blue-700' : 'text-slate-400'
                    }`}
                  />
                  <div>
                    <div className="text-[11px] font-semibold">
                      Penghitung Lama Kendaraan di Area Tambang (Jam Masuk → Jam Keluar)
                    </div>
                    <div className="text-[11px] opacity-80">
                      {computedDuration
                        ? `Masuk ${jamMasuk || '-'} s/d Keluar ${jamKeluar || '-'} (${computedDuration.totalMinutes} menit)`
                        : 'Isi Jam Masuk dan Jam Keluar untuk menghitung otomatis durasi kendaraan di dalam area tambang.'}
                    </div>
                  </div>
                </div>
                <div className="font-mono-tabular text-sm font-bold">
                  {computedDuration ? computedDuration.label : 'Belum keluar'}
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div>
                  <label className="mb-1 block font-semibold text-slate-700">
                    Plat Mobil
                  </label>
                  <input
                    type="text"
                    required
                    value={platMobil}
                    onChange={(e) => setPlatMobil(e.target.value.toUpperCase())}
                    placeholder="BK 8492 XY"
                    className="font-mono-tabular w-full rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-900"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-semibold text-slate-700">
                    Nama Supir
                  </label>
                  <input
                    type="text"
                    required
                    value={namaSupir}
                    onChange={(e) => setNamaSupir(e.target.value)}
                    placeholder="Nama lengkap supir"
                    className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-900"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-semibold text-slate-700">
                    Muatan / Komoditas
                  </label>
                  <input
                    type="text"
                    value={komoditas}
                    onChange={(e) => setKomoditas(e.target.value)}
                    placeholder="Muatan Bahan Baku"
                    className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-900"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div>
                  <label className="mb-1 block font-semibold text-slate-700">
                    Berat Bruto (kg)
                  </label>
                  <input
                    type="number"
                    required
                    min="0"
                    step="any"
                    value={beratBruto}
                    onChange={(e) => setBeratBruto(e.target.value)}
                    className="font-mono-tabular w-full rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-900"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-semibold text-slate-700">
                    Berat Tarra (kg)
                  </label>
                  <input
                    type="number"
                    required
                    min="0"
                    step="any"
                    value={beratTarra}
                    onChange={(e) => setBeratTarra(e.target.value)}
                    className="font-mono-tabular w-full rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-900"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-semibold text-slate-700">
                    Berat Netto (Otomatis)
                  </label>
                  <div className="font-mono-tabular rounded-md border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm font-bold text-emerald-700">
                    {formatKg(computedNetto)}
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block font-semibold text-slate-700">
                    Nama Admin Timbangan
                  </label>
                  <input
                    type="text"
                    required
                    value={namaAdmin}
                    onChange={(e) => setNamaAdmin(e.target.value)}
                    className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-900"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-semibold text-slate-700">
                    Catatan (Opsional)
                  </label>
                  <input
                    type="text"
                    value={catatan}
                    onChange={(e) => setCatatan(e.target.value)}
                    placeholder="Keterangan segel / kondisi muatan"
                    className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-900"
                  />
                </div>
              </div>

              {/* Foto & Keterangan Timbangan Masuk & Keluar */}
              <div className="space-y-3 rounded-md border border-slate-200 bg-slate-50/50 p-3.5">
                <div className="flex items-center justify-between">
                  <div className="font-semibold text-slate-800">
                    Foto &amp; Keterangan Timbangan Masuk / Keluar
                  </div>
                  <span className="text-[11px] text-slate-500">
                    Format PNG/JPG/WEBP (kompresi otomatis)
                  </span>
                </div>

                {photoError && (
                  <div className="rounded border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
                    {photoError}
                  </div>
                )}

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  {/* Foto Masuk */}
                  <div className="space-y-2 rounded border border-slate-200 bg-white p-3">
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-slate-700">
                        Foto Timbangan Masuk
                      </span>
                      <div className="flex items-center gap-1.5">
                        <label className="inline-flex cursor-pointer items-center gap-1 rounded border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-50">
                          <Upload className="h-3 w-3" />
                          {fotoMasuk ? 'Ganti Foto' : 'Unggah Foto'}
                          <input
                            type="file"
                            accept="image/png,image/jpeg,image/webp"
                            className="hidden"
                            onChange={(e) => {
                              const file = e.target.files?.[0];
                              e.target.value = '';
                              void handlePhotoUpload('masuk', file);
                            }}
                          />
                        </label>
                        {fotoMasuk && (
                          <button
                            type="button"
                            onClick={() => setFotoMasuk('')}
                            className="rounded border border-red-200 px-2 py-1 text-[11px] text-red-600 hover:bg-red-50"
                          >
                            Hapus
                          </button>
                        )}
                      </div>
                    </div>

                    <div className="flex h-32 items-center justify-center overflow-hidden rounded border border-dashed border-slate-200 bg-slate-50">
                      {fotoMasuk ? (
                        <img
                          src={fotoMasuk}
                          alt="Preview Foto Timbangan Masuk"
                          className="h-full w-full object-contain"
                        />
                      ) : (
                        <div className="flex flex-col items-center gap-1 text-[11px] text-slate-400">
                          <Camera className="h-5 w-5" />
                          <span>Belum ada foto timbangan masuk</span>
                        </div>
                      )}
                    </div>

                    <div>
                      <label className="mb-1 block text-[11px] font-medium text-slate-600">
                        Keterangan Foto Timbangan Masuk
                      </label>
                      <input
                        type="text"
                        maxLength={300}
                        value={keteranganFotoMasuk}
                        onChange={(e) => setKeteranganFotoMasuk(e.target.value)}
                        placeholder="Misal: Truk masuk penuh, kondisi terpal tertutup rapi"
                        className="w-full rounded-md border border-slate-300 px-2.5 py-1.5 text-xs text-slate-900"
                      />
                    </div>
                  </div>

                  {/* Foto Keluar */}
                  <div className="space-y-2 rounded border border-slate-200 bg-white p-3">
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-slate-700">
                        Foto Timbangan Keluar
                      </span>
                      <div className="flex items-center gap-1.5">
                        <label className="inline-flex cursor-pointer items-center gap-1 rounded border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-50">
                          <Upload className="h-3 w-3" />
                          {fotoKeluar ? 'Ganti Foto' : 'Unggah Foto'}
                          <input
                            type="file"
                            accept="image/png,image/jpeg,image/webp"
                            className="hidden"
                            onChange={(e) => {
                              const file = e.target.files?.[0];
                              e.target.value = '';
                              void handlePhotoUpload('keluar', file);
                            }}
                          />
                        </label>
                        {fotoKeluar && (
                          <button
                            type="button"
                            onClick={() => setFotoKeluar('')}
                            className="rounded border border-red-200 px-2 py-1 text-[11px] text-red-600 hover:bg-red-50"
                          >
                            Hapus
                          </button>
                        )}
                      </div>
                    </div>

                    <div className="flex h-32 items-center justify-center overflow-hidden rounded border border-dashed border-slate-200 bg-slate-50">
                      {fotoKeluar ? (
                        <img
                          src={fotoKeluar}
                          alt="Preview Foto Timbangan Keluar"
                          className="h-full w-full object-contain"
                        />
                      ) : (
                        <div className="flex flex-col items-center gap-1 text-[11px] text-slate-400">
                          <Camera className="h-5 w-5" />
                          <span>Belum ada foto timbangan keluar</span>
                        </div>
                      )}
                    </div>

                    <div>
                      <label className="mb-1 block text-[11px] font-medium text-slate-600">
                        Keterangan Foto Timbangan Keluar
                      </label>
                      <input
                        type="text"
                        maxLength={300}
                        value={keteranganFotoKeluar}
                        onChange={(e) => setKeteranganFotoKeluar(e.target.value)}
                        placeholder="Misal: Truk keluar kosong setelah bongkar muatan"
                        className="w-full rounded-md border border-slate-300 px-2.5 py-1.5 text-xs text-slate-900"
                      />
                    </div>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <SignaturePad
                  label="Tanda Tangan Supir"
                  value={ttdSupir}
                  onChange={setTtdSupir}
                />
                <SignaturePad
                  label="Tanda Tangan Admin Timbangan"
                  value={ttdAdmin}
                  onChange={setTtdAdmin}
                  savedPresetUrl={adminSignatureProfile?.ttdDataUrl}
                  savedPresetLabel="Pakai TTD Admin"
                />
              </div>

              {submitError && (
                <div className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
                  {submitError}
                </div>
              )}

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
                  {submitting ? 'Menyimpan...' : 'Simpan Data Timbangan'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
