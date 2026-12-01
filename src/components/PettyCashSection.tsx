import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  Camera,
  CheckCircle2,
  Eye,
  Plus,
  RotateCcw,
  ShieldCheck,
  X,
  XCircle,
} from 'lucide-react';
import { resizeImageFileToDataUrl } from '../lib/imageUtils';
import {
  CompanySettings,
  PettyCashRequest,
  PettyCashStatus,
} from '../types';
import { formatRupiah } from './ChartsPanel';
import { PrintActionControl } from './PrintActionControl';

interface PettyCashSectionProps {
  requests: PettyCashRequest[];
  companySettings: CompanySettings;
  canSubmit: boolean; // Admin Operasional & Operator
  canFinanceReview: boolean; // Finance & Operator
  canOwnerDecide: boolean; // Owner & Operator
  onSubmitNew: (payload: {
    tanggal: string;
    judul: string;
    divisi: string;
    pemohon: string;
    nominal: number;
    rincianKebutuhan: string;
    buktiFoto: string;
  }) => Promise<void>;
  onResubmit: (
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
  onFinanceReview: (
    id: string,
    action: 'revisi' | 'ajukan_owner',
    catatanFinance: string
  ) => Promise<void>;
  onOwnerDecision: (
    id: string,
    decision: 'tutup' | 'tolak',
    catatanOwner: string
  ) => Promise<void>;
  onRevert?: (
    id: string,
    targetStatus: 'Menunggu Persetujuan Owner' | 'Diajukan ke Finance',
    catatan: string
  ) => Promise<void>;
}

export const PettyCashSection: React.FC<PettyCashSectionProps> = ({
  requests,
  companySettings,
  canSubmit,
  canFinanceReview,
  canOwnerDecide,
  onSubmitNew,
  onResubmit,
  onFinanceReview,
  onOwnerDecision,
  onRevert,
}) => {
  const [statusFilter, setStatusFilter] = useState<'Semua' | PettyCashStatus>(
    'Semua'
  );
  const [formOpen, setFormOpen] = useState(false);
  const [editingTarget, setEditingTarget] = useState<PettyCashRequest | null>(
    null
  );
  const [financeModalTarget, setFinanceModalTarget] = useState<{
    item: PettyCashRequest;
    action: 'revisi' | 'ajukan_owner';
  } | null>(null);
  const [ownerModalTarget, setOwnerModalTarget] = useState<{
    item: PettyCashRequest;
    decision: 'tutup' | 'tolak';
  } | null>(null);
  const [revertModalTarget, setRevertModalTarget] = useState<{
    item: PettyCashRequest;
    targetStatus: 'Menunggu Persetujuan Owner' | 'Diajukan ke Finance';
  } | null>(null);
  const [revertNote, setRevertNote] = useState('');
  const [previewPhoto, setPreviewPhoto] = useState<{
    title: string;
    src: string;
  } | null>(null);

  // Form states
  const [tanggal, setTanggal] = useState(new Date().toISOString().slice(0, 10));
  const [judul, setJudul] = useState('');
  const [divisi, setDivisi] = useState('Operasional Lapangan');
  const [pemohon, setPemohon] = useState('');
  const [nominal, setNominal] = useState('0');
  const [rincianKebutuhan, setRincianKebutuhan] = useState('');
  const [buktiFoto, setBuktiFoto] = useState('');
  const [photoError, setPhotoError] = useState('');
  const [reviewNote, setReviewNote] = useState('');
  const [ownerNote, setOwnerNote] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState('');

  const counts = useMemo(() => {
    return {
      total: requests.length,
      diajukan: requests.filter((r) => r.status === 'Diajukan ke Finance').length,
      revisi: requests.filter((r) => r.status === 'Perlu Revisi Bukti').length,
      menungguOwner: requests.filter(
        (r) => r.status === 'Menunggu Persetujuan Owner'
      ).length,
      ditutup: requests.filter((r) => r.status === 'Ditutup / Disetujui').length,
      totalNominalDisetujui: requests
        .filter((r) => r.status === 'Ditutup / Disetujui')
        .reduce((s, r) => s + r.nominal, 0),
    };
  }, [requests]);

  const filtered = useMemo(() => {
    if (statusFilter === 'Semua') return requests;
    return requests.filter((r) => r.status === statusFilter);
  }, [requests, statusFilter]);

  const openCreateModal = () => {
    setEditingTarget(null);
    setTanggal(new Date().toISOString().slice(0, 10));
    setJudul('');
    setDivisi('Operasional Lapangan');
    setPemohon('');
    setNominal('0');
    setRincianKebutuhan('');
    setBuktiFoto('');
    setPhotoError('');
    setFormError('');
    setFormOpen(true);
  };

  const openResubmitModal = (item: PettyCashRequest) => {
    setEditingTarget(item);
    setTanggal(item.tanggal);
    setJudul(item.judul);
    setDivisi(item.divisi);
    setPemohon(item.pemohon);
    setNominal(String(item.nominal));
    setRincianKebutuhan(item.rincianKebutuhan);
    setBuktiFoto(item.buktiFoto);
    setPhotoError('');
    setFormError('');
    setFormOpen(true);
  };

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setPhotoError('');
    try {
      const dataUrl = await resizeImageFileToDataUrl(
        file,
        720,
        720,
        'image/jpeg',
        0.82
      );
      setBuktiFoto(dataUrl);
    } catch (err) {
      setPhotoError(
        err instanceof Error ? err.message : 'Gagal memproses foto bukti.'
      );
    }
  };

  const handleSubmitForm = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');
    const parsed = Number(nominal);
    if (!judul.trim() || !pemohon.trim() || Number.isNaN(parsed) || parsed < 0) {
      setFormError('Judul, pemohon, dan nominal (mulai dari 0) wajib diisi.');
      return;
    }
    setSubmitting(true);
    try {
      if (editingTarget) {
        await onResubmit(editingTarget.id, {
          judul: judul.trim(),
          divisi: divisi.trim(),
          pemohon: pemohon.trim(),
          nominal: parsed,
          rincianKebutuhan: rincianKebutuhan.trim(),
          buktiFoto,
        });
      } else {
        await onSubmitNew({
          tanggal,
          judul: judul.trim(),
          divisi: divisi.trim(),
          pemohon: pemohon.trim(),
          nominal: parsed,
          rincianKebutuhan: rincianKebutuhan.trim(),
          buktiFoto,
        });
      }
      setFormOpen(false);
    } catch (err) {
      setFormError(
        err instanceof Error ? err.message : 'Gagal menyimpan pengajuan.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleFinanceSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!financeModalTarget) return;
    setFormError('');
    if (
      financeModalTarget.action === 'revisi' &&
      !reviewNote.trim()
    ) {
      setFormError('Tuliskan data atau bukti foto yang perlu diverifikasi/dilengkapi.');
      return;
    }
    setSubmitting(true);
    try {
      await onFinanceReview(
        financeModalTarget.item.id,
        financeModalTarget.action,
        reviewNote.trim()
      );
      setFinanceModalTarget(null);
      setReviewNote('');
    } catch (err) {
      setFormError(
        err instanceof Error ? err.message : 'Gagal memproses verifikasi Finance.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleOwnerSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!ownerModalTarget) return;
    setSubmitting(true);
    setFormError('');
    try {
      await onOwnerDecision(
        ownerModalTarget.item.id,
        ownerModalTarget.decision,
        ownerNote.trim()
      );
      setOwnerModalTarget(null);
      setOwnerNote('');
    } catch (err) {
      setFormError(
        err instanceof Error ? err.message : 'Gagal menyimpan keputusan Owner.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleRevertSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!revertModalTarget || !onRevert) return;
    setSubmitting(true);
    setFormError('');
    try {
      await onRevert(
        revertModalTarget.item.id,
        revertModalTarget.targetStatus,
        revertNote.trim()
      );
      setRevertModalTarget(null);
      setRevertNote('');
    } catch (err) {
      setFormError(
        err instanceof Error ? err.message : 'Gagal mengembalikan status pengajuan.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const statusColorClass = (status: PettyCashStatus): string => {
    switch (status) {
      case 'Ditutup / Disetujui':
        return 'text-emerald-700';
      case 'Menunggu Persetujuan Owner':
        return 'text-blue-700';
      case 'Perlu Revisi Bukti':
        return 'text-amber-700';
      case 'Ditolak':
        return 'text-red-700';
      default:
        return 'text-slate-700';
    }
  };

  return (
    <div className="space-y-6">
      {/* KPI Summary */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <div className="rounded-lg border border-slate-200 bg-white p-4">
          <div className="text-xs font-medium text-slate-500">
            Diajukan ke Finance
          </div>
          <div className="font-mono-tabular mt-1.5 text-2xl font-bold text-slate-900">
            {counts.diajukan}
          </div>
          <div className="mt-1 text-[11px] text-slate-500">
            Menunggu pemeriksaan bukti foto
          </div>
        </div>
        <div className="rounded-lg border border-slate-200 bg-white p-4">
          <div className="text-xs font-medium text-slate-500">
            Perlu Revisi Bukti
          </div>
          <div className="font-mono-tabular mt-1.5 text-2xl font-bold text-amber-700">
            {counts.revisi}
          </div>
          <div className="mt-1 text-[11px] text-slate-500">
            Diminta verifikasi ulang oleh Finance
          </div>
        </div>
        <div className="rounded-lg border border-slate-200 bg-white p-4">
          <div className="text-xs font-medium text-slate-500">
            Menunggu Keputusan Owner
          </div>
          <div className="font-mono-tabular mt-1.5 text-2xl font-bold text-blue-700">
            {counts.menungguOwner}
          </div>
          <div className="mt-1 text-[11px] text-slate-500">
            Bukti foto terverifikasi akurat
          </div>
        </div>
        <div className="rounded-lg border border-slate-200 bg-white p-4">
          <div className="text-xs font-medium text-slate-500">
            Ditutup / Disetujui ({counts.ditutup})
          </div>
          <div className="font-mono-tabular mt-1.5 text-xl font-bold text-emerald-700">
            {formatRupiah(counts.totalNominalDisetujui)}
          </div>
          <div className="mt-1 text-[11px] text-slate-500">
            Total pencairan disetujui Pemilik
          </div>
        </div>
      </div>

      {/* Main Card */}
      <div className="rounded-lg border border-slate-200 bg-white">
        <div className="flex flex-col gap-3 border-b border-slate-200 p-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h3 className="text-sm font-semibold text-slate-900">
              Alur Pengajuan Petty Cash (Admin Operasional · Finance · Pemilik / Komisaris)
            </h3>
            <p className="text-xs text-slate-500">
              Admin Operasional mengajukan kebutuhan &amp; foto bukti, Finance memverifikasi keakuratan data/foto sebelum diteruskan ke Pemilik/Komisaris untuk ditutup atau ditolak.
            </p>
          </div>
          <div className="no-print flex flex-wrap items-center gap-2 shrink-0">
            <PrintActionControl recommendedMode="a4-portrait" />
            {canSubmit && (
              <button
                type="button"
                onClick={openCreateModal}
                className="inline-flex items-center gap-1.5 rounded-md px-3.5 py-2 text-xs font-medium text-white hover:opacity-90 whitespace-nowrap"
                style={{ backgroundColor: companySettings.primaryColor }}
              >
                <Plus className="h-3.5 w-3.5" />
                Ajukan Petty Cash
              </button>
            )}
          </div>
        </div>

        <div className="no-print flex flex-wrap items-center gap-1 border-b border-slate-100 px-4 py-2.5">
          {(
            [
              'Semua',
              'Diajukan ke Finance',
              'Perlu Revisi Bukti',
              'Menunggu Persetujuan Owner',
              'Ditutup / Disetujui',
              'Ditolak',
            ] as const
          ).map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => setStatusFilter(st)}
              className={`rounded px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                statusFilter === st
                  ? 'bg-slate-900 text-white'
                  : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              {st}
            </button>
          ))}
        </div>

        <div className="divide-y divide-slate-200">
          {filtered.length === 0 ? (
            <div className="px-4 py-10 text-center text-xs text-slate-500">
              Belum ada pengajuan petty cash pada filter ini.
            </div>
          ) : (
            filtered.map((item) => (
              <div
                key={item.id}
                className="flex flex-col gap-4 p-4 lg:flex-row lg:items-start lg:justify-between"
              >
                <div className="flex flex-col gap-3 sm:flex-row sm:items-start">
                  {/* Photo Proof Thumbnail */}
                  <div className="shrink-0">
                    {item.buktiFoto ? (
                      <button
                        type="button"
                        onClick={() =>
                          setPreviewPhoto({
                            title: `${item.id} — ${item.judul}`,
                            src: item.buktiFoto,
                          })
                        }
                        className="group relative block h-24 w-28 overflow-hidden rounded-md border border-slate-200 bg-slate-100"
                        title="Klik untuk perbesar bukti foto"
                      >
                        <img
                          src={item.buktiFoto}
                          alt={`Bukti ${item.judul}`}
                          className="h-full w-full object-cover"
                        />
                        <span className="no-print absolute inset-x-0 bottom-0 flex items-center justify-center gap-1 bg-slate-900/70 py-1 text-[10px] font-medium text-white opacity-90 group-hover:opacity-100">
                          <Eye className="h-3 w-3" />
                          Perbesar Bukti
                        </span>
                      </button>
                    ) : (
                      <div className="flex h-24 w-28 flex-col items-center justify-center rounded-md border border-dashed border-amber-300 bg-amber-50/60 p-2 text-center text-[10px] text-amber-800">
                        <Camera className="mb-1 h-4 w-4 text-amber-600" />
                        Belum Ada Foto Bukti
                      </div>
                    )}
                  </div>

                  {/* Request Info */}
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                      <span className="font-mono-tabular text-xs font-semibold text-slate-500">
                        {item.id}
                      </span>
                      <span aria-hidden="true" className="text-slate-300">
                        ·
                      </span>
                      <span className="font-mono-tabular text-xs text-slate-500">
                        {item.tanggal}
                      </span>
                      <span aria-hidden="true" className="text-slate-300">
                        ·
                      </span>
                      <span
                        className={`text-xs font-bold ${statusColorClass(
                          item.status
                        )}`}
                      >
                        {item.status}
                      </span>
                    </div>

                    <h4 className="text-sm font-bold text-slate-900">
                      {item.judul}
                    </h4>

                    <div className="text-xs text-slate-600">
                      Divisi <span className="font-medium text-slate-800">{item.divisi}</span>{' '}
                      · Pemohon <span className="font-medium text-slate-800">{item.pemohon}</span>
                    </div>

                    {item.rincianKebutuhan && (
                      <p className="max-w-2xl text-xs text-slate-600">
                        {item.rincianKebutuhan}
                      </p>
                    )}

                    {item.catatanFinance && (
                      <div className="rounded border border-slate-200 bg-slate-50 px-3 py-2 text-[11px] text-slate-700">
                        <span className="font-semibold text-slate-900">
                          Catatan Finance:
                        </span>{' '}
                        {item.catatanFinance}
                        {item.verifiedByFinanceAt && (
                          <span className="font-mono-tabular ml-2 text-slate-500">
                            ({item.verifiedByFinanceAt})
                          </span>
                        )}
                      </div>
                    )}

                    {item.catatanOwner && (
                      <div className="rounded border border-slate-200 bg-slate-50 px-3 py-2 text-[11px] text-slate-700">
                        <span className="font-semibold text-slate-900">
                          Keputusan {companySettings.ownerName}:
                        </span>{' '}
                        {item.catatanOwner}
                        {item.decidedByOwnerAt && (
                          <span className="font-mono-tabular ml-2 text-slate-500">
                            ({item.decidedByOwnerAt})
                          </span>
                        )}
                      </div>
                    )}
                  </div>
                </div>

                {/* Right Nominal + Role Actions */}
                <div className="flex flex-col items-start gap-2.5 lg:items-end shrink-0">
                  <div className="font-mono-tabular text-lg font-bold text-slate-900">
                    {formatRupiah(item.nominal)}
                  </div>

                  {/* Admin Operasional: Edit & Re-upload Photo Proof when pending or revision requested */}
                  {canSubmit &&
                    (item.status === 'Perlu Revisi Bukti' ||
                      item.status === 'Diajukan ke Finance') && (
                      <button
                        type="button"
                        onClick={() => openResubmitModal(item)}
                        className="no-print inline-flex items-center gap-1.5 rounded-md border border-amber-300 bg-amber-50 px-3 py-1.5 text-xs font-medium text-amber-800 hover:bg-amber-100 whitespace-nowrap"
                      >
                        <RotateCcw className="h-3.5 w-3.5" />
                        {item.status === 'Perlu Revisi Bukti'
                          ? 'Lengkapi Data & Foto Bukti'
                          : 'Perbarui Data / Foto Bukti'}
                      </button>
                    )}

                  {/* Finance: Request verification/photo revision OR forward to Owner/Komisaris */}
                  {canFinanceReview &&
                    (item.status === 'Diajukan ke Finance' ||
                      item.status === 'Perlu Revisi Bukti') && (
                      <div className="no-print flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setFormError('');
                            setReviewNote(item.catatanFinance || '');
                            setFinanceModalTarget({ item, action: 'revisi' });
                          }}
                          className="inline-flex items-center gap-1.5 rounded-md border border-amber-300 bg-white px-3 py-1.5 text-xs font-medium text-amber-800 hover:bg-amber-50 whitespace-nowrap"
                        >
                          <AlertCircle className="h-3.5 w-3.5" />
                          Minta Verifikasi &amp; Foto Akurat
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setFormError('');
                            setReviewNote(
                              item.catatanFinance ||
                                'Data nominal dan bukti foto telah diverifikasi akurat oleh Finance.'
                            );
                            setFinanceModalTarget({
                              item,
                              action: 'ajukan_owner',
                            });
                          }}
                          className="inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium text-white hover:opacity-90 whitespace-nowrap"
                          style={{ backgroundColor: companySettings.primaryColor }}
                        >
                          <ShieldCheck className="h-3.5 w-3.5" />
                          Ajukan Dana ke Pemilik / Komisaris
                        </button>
                      </div>
                    )}

                  {/* Owner: Explicit choice to Close/Approve (Ditutup) OR Reject (Ditolak) */}
                  {canOwnerDecide &&
                    item.status === 'Menunggu Persetujuan Owner' && (
                      <div className="no-print flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setFormError('');
                            setOwnerNote('');
                            setOwnerModalTarget({ item, decision: 'tolak' });
                          }}
                          className="inline-flex items-center gap-1.5 rounded-md border border-red-300 bg-white px-3 py-1.5 text-xs font-medium text-red-700 hover:bg-red-50 whitespace-nowrap"
                        >
                          <XCircle className="h-3.5 w-3.5" />
                          Ditolak
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setFormError('');
                            setOwnerNote('');
                            setOwnerModalTarget({ item, decision: 'tutup' });
                          }}
                          className="inline-flex items-center gap-1.5 rounded-md bg-emerald-700 px-3 py-1.5 text-xs font-medium text-white hover:bg-emerald-800 whitespace-nowrap"
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          Ditutup / Setujui Dana
                        </button>
                      </div>
                    )}

                  {/* Revert button for processed/decided Petty Cash */}
                  {onRevert &&
                    ((canOwnerDecide &&
                      (item.status === 'Ditutup / Disetujui' ||
                        item.status === 'Ditolak')) ||
                      ((canOwnerDecide || canFinanceReview) &&
                        item.status === 'Menunggu Persetujuan Owner') ||
                      (canFinanceReview &&
                        item.status === 'Perlu Revisi Bukti')) && (
                      <button
                        type="button"
                        onClick={() => {
                          setFormError('');
                          setRevertNote('');
                          const defaultTarget =
                            item.status === 'Ditutup / Disetujui' ||
                            item.status === 'Ditolak'
                              ? 'Menunggu Persetujuan Owner'
                              : 'Diajukan ke Finance';
                          setRevertModalTarget({
                            item,
                            targetStatus: defaultTarget,
                          });
                        }}
                        className="no-print inline-flex items-center gap-1.5 rounded-md border border-stone-300 bg-white px-3 py-1.5 text-xs font-medium text-stone-700 hover:bg-stone-50 whitespace-nowrap"
                      >
                        <RotateCcw className="h-3.5 w-3.5" />
                        Kembalikan ke Proses
                      </button>
                    )}
                </div>
              </div>
            ))
          )}
        </div>
      </div>

      {/* Modal: Admin Ops Create / Resubmit Petty Cash */}
      {formOpen && canSubmit && (
        <div
          className="no-print fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-lg border border-slate-200 bg-white p-6 shadow-lg">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-base font-semibold text-slate-900">
                {editingTarget
                  ? `Perbarui Pengajuan Petty Cash (${editingTarget.id})`
                  : 'Ajukan Petty Cash ke Tim Finance'}
              </h3>
              <button
                type="button"
                onClick={() => setFormOpen(false)}
                className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {editingTarget?.catatanFinance && (
              <div className="mt-3 rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
                <strong>Catatan Verifikasi Finance:</strong>{' '}
                {editingTarget.catatanFinance}
              </div>
            )}

            {formError && (
              <div className="mt-3 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
                {formError}
              </div>
            )}

            <form onSubmit={handleSubmitForm} className="mt-4 space-y-3.5 text-xs">
              <div>
                <label className="mb-1 block font-semibold text-slate-700">
                  Judul Kebutuhan Petty Cash
                </label>
                <input
                  type="text"
                  required
                  value={judul}
                  onChange={(e) => setJudul(e.target.value)}
                  placeholder="Contoh: Pembelian BBM Armada & Tol Pengiriman"
                  className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-blue-700 focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block font-semibold text-slate-700">
                    Tanggal Pengajuan
                  </label>
                  <input
                    type="date"
                    required
                    disabled={Boolean(editingTarget)}
                    value={tanggal}
                    onChange={(e) => setTanggal(e.target.value)}
                    className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-900 disabled:bg-slate-50"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-semibold text-slate-700">
                    Nominal Pengajuan (Rp, mulai 0)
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

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block font-semibold text-slate-700">
                    Divisi
                  </label>
                  <input
                    type="text"
                    required
                    value={divisi}
                    onChange={(e) => setDivisi(e.target.value)}
                    className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-900"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-semibold text-slate-700">
                    Nama Pemohon / PIC
                  </label>
                  <input
                    type="text"
                    required
                    value={pemohon}
                    onChange={(e) => setPemohon(e.target.value)}
                    placeholder="Nama penanggung jawab"
                    className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-900"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block font-semibold text-slate-700">
                  Rincian Data Kebutuhan
                </label>
                <textarea
                  rows={2}
                  value={rincianKebutuhan}
                  onChange={(e) => setRincianKebutuhan(e.target.value)}
                  placeholder="Rincian barang/nota/keperluan dana agar mudah diverifikasi Finance..."
                  className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-900"
                />
              </div>

              <div>
                <label className="mb-1 block font-semibold text-slate-700">
                  Foto Bukti Pendukung (Nota / Struk / Foto Barang)
                </label>
                <div className="flex flex-col gap-3 rounded-md border border-slate-200 bg-slate-50 p-3 sm:flex-row sm:items-center">
                  <div className="flex h-20 w-24 shrink-0 items-center justify-center overflow-hidden rounded border border-slate-300 bg-white">
                    {buktiFoto ? (
                      <img
                        src={buktiFoto}
                        alt="Pratinjau bukti foto"
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <Camera className="h-5 w-5 text-slate-400" />
                    )}
                  </div>
                  <div className="flex-1 space-y-1.5">
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      onChange={handlePhotoUpload}
                      className="block w-full text-xs text-slate-600 file:mr-3 file:rounded file:border file:border-slate-300 file:bg-white file:px-3 file:py-1.5 file:text-xs file:font-medium file:text-slate-700 hover:file:bg-slate-50"
                    />
                    <p className="text-[11px] text-slate-500">
                      Unggah foto nota atau bukti lapangan (PNG/JPG/WEBP) sebagai syarat verifikasi Finance ke Pemilik/Komisaris.
                    </p>
                    {photoError && (
                      <p className="text-[11px] font-medium text-red-700">
                        {photoError}
                      </p>
                    )}
                  </div>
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
                  {submitting
                    ? 'Mengirim...'
                    : editingTarget
                    ? 'Kirim Ulang ke Finance'
                    : 'Kirim Pengajuan ke Finance'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Finance Verification */}
      {financeModalTarget && canFinanceReview && (
        <div
          className="no-print fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md rounded-lg border border-slate-200 bg-white p-6 shadow-lg">
            <h3 className="text-base font-semibold text-slate-900">
              {financeModalTarget.action === 'revisi'
                ? 'Minta Verifikasi Data & Foto Bukti Akurat'
                : 'Verifikasi Akurat & Ajukan ke Pemilik / Komisaris'}
            </h3>
            <p className="mt-1 text-xs text-slate-600">
              {financeModalTarget.item.id} · {financeModalTarget.item.judul} (
              <span className="font-mono-tabular font-semibold">
                {formatRupiah(financeModalTarget.item.nominal)}
              </span>
              )
            </p>

            {financeModalTarget.item.buktiFoto ? (
              <div className="mt-3 overflow-hidden rounded border border-slate-200 bg-slate-50">
                <img
                  src={financeModalTarget.item.buktiFoto}
                  alt="Foto bukti pendukung"
                  className="max-h-48 w-full object-contain"
                />
              </div>
            ) : (
              <div className="mt-3 rounded border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
                Foto bukti pendukung belum diunggah oleh Admin Operasional. Anda harus meminta revisi bukti foto terlebih dahulu sebelum mengajukan ke Pemilik/Komisaris.
              </div>
            )}

            {formError && (
              <div className="mt-3 rounded border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
                {formError}
              </div>
            )}

            <form onSubmit={handleFinanceSubmit} className="mt-4 space-y-3 text-xs">
              <div>
                <label className="mb-1 block font-semibold text-slate-700">
                  {financeModalTarget.action === 'revisi'
                    ? 'Instruksi Verifikasi Bukti untuk Admin Operasional'
                    : 'Catatan Verifikasi Finance untuk Pemilik / Komisaris'}
                </label>
                <textarea
                  rows={3}
                  required={financeModalTarget.action === 'revisi'}
                  value={reviewNote}
                  onChange={(e) => setReviewNote(e.target.value)}
                  placeholder={
                    financeModalTarget.action === 'revisi'
                      ? 'Contoh: Mohon lampirkan foto struk asli beserta nominal yang jelas.'
                      : 'Data dan foto bukti sudah lengkap dan akurat untuk diajukan.'
                  }
                  className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-900"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setFinanceModalTarget(null)}
                  className="rounded-md border border-slate-300 bg-white px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={
                    submitting ||
                    (financeModalTarget.action === 'ajukan_owner' &&
                      !financeModalTarget.item.buktiFoto)
                  }
                  className={`rounded-md px-4 py-2 text-xs font-medium text-white disabled:opacity-50 ${
                    financeModalTarget.action === 'revisi'
                      ? 'bg-amber-600 hover:bg-amber-700'
                      : 'hover:opacity-90'
                  }`}
                  style={
                    financeModalTarget.action === 'ajukan_owner'
                      ? { backgroundColor: companySettings.primaryColor }
                      : undefined
                  }
                >
                  {submitting
                    ? 'Memproses...'
                    : financeModalTarget.action === 'revisi'
                    ? 'Kirim Permintaan Revisi'
                    : 'Ajukan ke Pemilik / Komisaris'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Owner Close / Reject Decision */}
      {ownerModalTarget && canOwnerDecide && (
        <div
          className="no-print fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md rounded-lg border border-slate-200 bg-white p-6 shadow-lg">
            <h3 className="text-base font-semibold text-slate-900">
              {ownerModalTarget.decision === 'tutup'
                ? 'Tutup & Setujui Pengajuan Petty Cash?'
                : 'Tolak Pengajuan Petty Cash?'}
            </h3>
            <p className="mt-1 text-xs text-slate-600">
              {ownerModalTarget.item.id} · {ownerModalTarget.item.judul} (
              <span className="font-mono-tabular font-semibold">
                {formatRupiah(ownerModalTarget.item.nominal)}
              </span>
              )
            </p>
            <p className="mt-2 text-xs text-slate-600">
              {ownerModalTarget.decision === 'tutup'
                ? 'Pengajuan akan ditutup sebagai disetujui dan otomatis dicatat sebagai pengeluaran terverifikasi di buku kas Finance.'
                : 'Pengajuan dana akan ditandai sebagai ditolak dan tidak dicairkan.'}
            </p>

            {formError && (
              <div className="mt-3 rounded border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
                {formError}
              </div>
            )}

            <form onSubmit={handleOwnerSubmit} className="mt-4 space-y-3 text-xs">
              <div>
                <label className="mb-1 block font-semibold text-slate-700">
                  Catatan Keputusan Owner / Komisaris (Opsional)
                </label>
                <textarea
                  rows={2}
                  value={ownerNote}
                  onChange={(e) => setOwnerNote(e.target.value)}
                  placeholder="Contoh: Disetujui untuk segera dicairkan / Ditolak karena di luar anggaran bulan ini."
                  className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-900"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setOwnerModalTarget(null)}
                  className="rounded-md border border-slate-300 bg-white px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className={`rounded-md px-4 py-2 text-xs font-medium text-white disabled:opacity-60 ${
                    ownerModalTarget.decision === 'tutup'
                      ? 'bg-emerald-700 hover:bg-emerald-800'
                      : 'bg-red-700 hover:bg-red-800'
                  }`}
                >
                  {submitting
                    ? 'Menyimpan...'
                    : ownerModalTarget.decision === 'tutup'
                    ? 'Konfirmasi Tutup / Setujui'
                    : 'Konfirmasi Tolak'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Lightbox: View Photo Proof */}
      {previewPhoto && (
        <div
          className="no-print fixed inset-0 z-50 flex items-center justify-center bg-slate-900/75 p-4"
          onClick={() => setPreviewPhoto(null)}
        >
          <div
            className="w-full max-w-2xl rounded-lg bg-white p-4 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-3 flex items-center justify-between border-b border-slate-100 pb-2">
              <div className="text-sm font-semibold text-slate-900">
                Bukti Foto · {previewPhoto.title}
              </div>
              <button
                type="button"
                onClick={() => setPreviewPhoto(null)}
                className="rounded p-1 text-slate-500 hover:bg-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <img
              src={previewPhoto.src}
              alt={previewPhoto.title}
              className="max-h-[75vh] w-full rounded object-contain bg-slate-50"
            />
          </div>
        </div>
      )}

      {/* Modal: Revert Processed / Approved Petty Cash */}
      {revertModalTarget && onRevert && (
        <div
          className="no-print fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md rounded-lg border border-slate-200 bg-white p-6 shadow-lg">
            <h3 className="text-base font-semibold text-slate-900">
              Kembalikan Pengajuan Petty Cash?
            </h3>
            <p className="mt-1 text-xs text-slate-600">
              {revertModalTarget.item.id} · {revertModalTarget.item.judul} (
              <span className="font-mono-tabular font-semibold">
                {formatRupiah(revertModalTarget.item.nominal)}
              </span>
              )
            </p>
            {revertModalTarget.item.status === 'Ditutup / Disetujui' && (
              <div className="mt-2.5 rounded border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
                Pengajuan ini sudah di-ACC. Mengembalikannya akan otomatis membatalkan catatan pengeluaran Petty Cash terkait di Buku Besar Finance.
              </div>
            )}

            {formError && (
              <div className="mt-3 rounded border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
                {formError}
              </div>
            )}

            <form onSubmit={handleRevertSubmit} className="mt-4 space-y-3 text-xs">
              {(revertModalTarget.item.status === 'Ditutup / Disetujui' ||
                revertModalTarget.item.status === 'Ditolak') && (
                <div>
                  <label className="mb-1 block font-semibold text-slate-700">
                    Kembalikan ke Tahap
                  </label>
                  <select
                    value={revertModalTarget.targetStatus}
                    onChange={(e) =>
                      setRevertModalTarget({
                        ...revertModalTarget,
                        targetStatus: e.target.value as
                          | 'Menunggu Persetujuan Owner'
                          | 'Diajukan ke Finance',
                      })
                    }
                    className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900"
                  >
                    <option value="Menunggu Persetujuan Owner">
                      Menunggu Persetujuan Owner (Review Ulang Owner)
                    </option>
                    <option value="Diajukan ke Finance">
                      Diajukan ke Finance (Periksa Ulang Tim Finance)
                    </option>
                  </select>
                </div>
              )}

              <div>
                <label className="mb-1 block font-semibold text-slate-700">
                  Alasan / Catatan Pengembalian (Opsional)
                </label>
                <textarea
                  rows={2}
                  value={revertNote}
                  onChange={(e) => setRevertNote(e.target.value)}
                  placeholder="Contoh: Perlu koreksi nominal atau lampiran nota ulang."
                  className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-900"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setRevertModalTarget(null)}
                  className="rounded-md border border-slate-300 bg-white px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="inline-flex items-center gap-1.5 rounded-md bg-stone-900 px-4 py-2 text-xs font-medium text-white hover:bg-stone-800 disabled:opacity-60"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  {submitting ? 'Memproses...' : 'Kembalikan Sekarang'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
