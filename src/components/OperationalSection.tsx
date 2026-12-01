import React, { useMemo, useState } from 'react';
import { FileDown, Pencil, Plus, RotateCcw, Search, Trash2, X } from 'lucide-react';
import { buildOperationalPdf } from '../lib/pdfExport';
import { CompanySettings, OperationalActivity } from '../types';
import { formatRupiah, OperationalStatusChart } from './ChartsPanel';
import { ConfirmationModal } from './ConfirmationModal';
import { PrintActionControl } from './PrintActionControl';

interface OperationalSectionProps {
  activities: OperationalActivity[];
  companySettings: CompanySettings;
  canEdit: boolean;
  onAdd: (
    payload: Omit<
      OperationalActivity,
      'id' | 'updatedBy' | 'updatedAt' | 'statusKeuangan'
    >
  ) => Promise<void>;
  onUpdate: (id: string, payload: Partial<OperationalActivity>) => Promise<void>;
  onDelete: (id: string) => Promise<void>;
}

const STATUS_FILTERS = [
  'Semua',
  'Berjalan',
  'Selesai',
  'Terjadwal',
  'Tertunda',
] as const;

export const OperationalSection: React.FC<OperationalSectionProps> = ({
  activities,
  companySettings,
  canEdit,
  onAdd,
  onUpdate,
  onDelete,
}) => {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('Semua');
  const [formOpen, setFormOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<OperationalActivity | null>(
    null
  );
  const [deleteTarget, setDeleteTarget] = useState<OperationalActivity | null>(
    null
  );
  const [submitting, setSubmitting] = useState(false);

  const [judul, setJudul] = useState('');
  const [tanggal, setTanggal] = useState(new Date().toISOString().slice(0, 10));
  const [divisi, setDivisi] = useState('Quarry & Crusher');
  const [pic, setPic] = useState('');
  const [status, setStatus] =
    useState<OperationalActivity['status']>('Terjadwal');
  const [estimasiBiaya, setEstimasiBiaya] = useState('0');
  const [realisasiBiaya, setRealisasiBiaya] = useState('0');
  const [catatan, setCatatan] = useState('');

  const filtered = useMemo(() => {
    return activities.filter((item) => {
      const matchesStatus =
        statusFilter === 'Semua' || item.status === statusFilter;
      const q = search.trim().toLowerCase();
      const matchesQuery =
        !q ||
        item.judul.toLowerCase().includes(q) ||
        item.divisi.toLowerCase().includes(q) ||
        item.pic.toLowerCase().includes(q) ||
        item.id.toLowerCase().includes(q);
      return matchesStatus && matchesQuery;
    });
  }, [activities, search, statusFilter]);

  const metrics = useMemo(() => {
    const total = activities.length;
    const selesai = activities.filter((a) => a.status === 'Selesai').length;
    const berjalan = activities.filter((a) => a.status === 'Berjalan').length;
    const totalEstimasi = activities.reduce(
      (sum, a) => sum + a.estimasiBiaya,
      0
    );
    return { total, selesai, berjalan, totalEstimasi };
  }, [activities]);

  const openCreate = () => {
    setEditingItem(null);
    setJudul('');
    setTanggal(new Date().toISOString().slice(0, 10));
    setDivisi('Quarry & Crusher');
    setPic('');
    setStatus('Terjadwal');
    setEstimasiBiaya('0');
    setRealisasiBiaya('0');
    setCatatan('');
    setFormOpen(true);
  };

  const openEdit = (item: OperationalActivity) => {
    setEditingItem(item);
    setJudul(item.judul);
    setTanggal(item.tanggal);
    setDivisi(item.divisi);
    setPic(item.pic);
    setStatus(item.status);
    setEstimasiBiaya(String(item.estimasiBiaya));
    setRealisasiBiaya(String(item.realisasiBiaya));
    setCatatan(item.catatan);
    setFormOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!judul.trim() || !pic.trim()) return;
    setSubmitting(true);
    try {
      if (editingItem) {
        await onUpdate(editingItem.id, {
          judul: judul.trim(),
          tanggal,
          divisi: divisi.trim(),
          pic: pic.trim(),
          status,
          estimasiBiaya: Number(estimasiBiaya) || 0,
          realisasiBiaya: Number(realisasiBiaya) || 0,
          catatan: catatan.trim(),
        });
      } else {
        await onAdd({
          judul: judul.trim(),
          tanggal,
          divisi: divisi.trim(),
          pic: pic.trim(),
          status,
          estimasiBiaya: Number(estimasiBiaya) || 0,
          realisasiBiaya: Number(realisasiBiaya) || 0,
          catatan: catatan.trim(),
        });
      }
      setFormOpen(false);
    } finally {
      setSubmitting(false);
    }
  };

  const statusTextColor = (s: OperationalActivity['status']) => {
    switch (s) {
      case 'Selesai':
        return 'text-emerald-700';
      case 'Berjalan':
        return 'text-blue-700';
      case 'Tertunda':
        return 'text-amber-700';
      default:
        return 'text-slate-600';
    }
  };

  const handleExportPdf = () => {
    const { doc, fileName } = buildOperationalPdf(companySettings, filtered);
    doc.save(fileName);
  };

  return (
    <div className="space-y-6">
      {/* KPI Summary Strip */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <div className="rounded-xl border border-[#E4E0D8] bg-white p-4">
          <div className="text-xs font-medium text-stone-500">
            Total Kegiatan Tambang
          </div>
          <div className="font-mono-tabular mt-1.5 text-2xl font-bold text-stone-900">
            {metrics.total}
          </div>
        </div>
        <div className="rounded-xl border border-[#E4E0D8] bg-white p-4">
          <div className="text-xs font-medium text-stone-500">
            Sedang Berjalan
          </div>
          <div className="font-mono-tabular mt-1.5 text-2xl font-bold text-amber-700">
            {metrics.berjalan}
          </div>
        </div>
        <div className="rounded-xl border border-[#E4E0D8] bg-white p-4">
          <div className="text-xs font-medium text-stone-500">
            Kegiatan Selesai
          </div>
          <div className="font-mono-tabular mt-1.5 text-2xl font-bold text-emerald-700">
            {metrics.selesai}
          </div>
        </div>
        <div className="rounded-xl border border-[#E4E0D8] bg-white p-4">
          <div className="text-xs font-medium text-stone-500">
            Total Estimasi Anggaran
          </div>
          <div className="font-mono-tabular mt-1.5 text-xl font-bold text-stone-900">
            {formatRupiah(metrics.totalEstimasi)}
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="print-hide-continuous lg:col-span-4">
          <OperationalStatusChart activities={activities} />
        </div>

        <div className="rounded-xl border border-[#E4E0D8] bg-white lg:col-span-8">
          <div className="flex flex-col gap-3 border-b border-[#ECE8E1] p-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h3 className="font-display text-sm font-semibold text-stone-900">
                Laporan Kegiatan Tambang &amp; Operasional
              </h3>
              <p className="text-xs text-stone-500">
                {canEdit
                  ? 'Kelola kegiatan produksi quarry, alat berat, dan logistik material harian.'
                  : 'Mode hanya lihat: memantau pembaruan kegiatan operasional lapangan.'}
              </p>
            </div>
            <div className="no-print flex flex-wrap items-center gap-2 shrink-0">
              <PrintActionControl recommendedMode="a4-portrait" />
              <button
                type="button"
                onClick={handleExportPdf}
                className="inline-flex items-center gap-1.5 rounded-md border border-stone-300 bg-white px-3 py-2 text-xs font-medium text-stone-700 hover:bg-stone-50 whitespace-nowrap"
              >
                <FileDown className="h-3.5 w-3.5" />
                Ekspor PDF
              </button>
              {canEdit && (
                <button
                  type="button"
                  onClick={openCreate}
                  className="inline-flex items-center gap-1.5 rounded-md px-3.5 py-2 text-xs font-medium text-white transition-opacity hover:opacity-90 whitespace-nowrap"
                  style={{ backgroundColor: companySettings.primaryColor }}
                >
                  <Plus className="h-3.5 w-3.5" />
                  Tambah Kegiatan
                </button>
              )}
            </div>
          </div>

          <div className="no-print flex flex-col gap-3 border-b border-[#ECE8E1] px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex flex-wrap items-center gap-1 rounded-md bg-stone-100 p-1">
              {STATUS_FILTERS.map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setStatusFilter(st)}
                  className={`rounded px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                    statusFilter === st
                      ? 'bg-white text-stone-900 shadow-sm'
                      : 'text-stone-600 hover:text-stone-900'
                  }`}
                >
                  {st}
                </button>
              ))}
            </div>
            <div className="relative w-full sm:w-60">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-stone-400" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Cari kegiatan, divisi, PIC..."
                className="w-full rounded-md border border-stone-200 bg-white py-1.5 pl-8 pr-3 text-xs text-stone-900 placeholder:text-stone-400 focus:border-amber-600 focus:outline-none"
              />
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-[#E4E0D8] bg-[#F7F5F0] text-stone-700">
                  <th className="px-4 py-2.5 font-semibold">Tanggal & Kegiatan</th>
                  <th className="px-4 py-2.5 font-semibold">Divisi / PIC</th>
                  <th className="px-4 py-2.5 font-semibold">Status</th>
                  <th className="px-4 py-2.5 text-right font-semibold">
                    Estimasi Biaya
                  </th>
                  <th className="px-4 py-2.5 font-semibold">Keuangan</th>
                  {canEdit && (
                    <th className="px-4 py-2.5 text-right font-semibold">Aksi</th>
                  )}
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F0ECE4]">
                {filtered.length === 0 ? (
                  <tr>
                    <td
                      colSpan={canEdit ? 6 : 5}
                      className="px-4 py-8 text-center text-xs text-slate-500"
                    >
                      Belum ada kegiatan operasional yang sesuai dengan filter.
                    </td>
                  </tr>
                ) : (
                  filtered.map((item) => (
                    <tr key={item.id} className="hover:bg-slate-50/70">
                      <td className="px-4 py-3 align-top">
                        <div className="font-medium text-slate-900">
                          {item.judul}
                        </div>
                        <div className="mt-0.5 flex items-center gap-1.5 text-[11px] text-slate-500">
                          <span className="font-mono-tabular">{item.id}</span>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono-tabular">
                            {item.tanggal}
                          </span>
                        </div>
                        {item.catatan && (
                          <p className="mt-1 max-w-md text-[11px] text-slate-500">
                            {item.catatan}
                          </p>
                        )}
                      </td>
                      <td className="px-4 py-3 align-top">
                        <div className="text-slate-800">{item.divisi}</div>
                        <div className="text-[11px] text-slate-500">
                          PIC: {item.pic}
                        </div>
                      </td>
                      <td className="px-4 py-3 align-top">
                        <span
                          className={`font-semibold ${statusTextColor(item.status)}`}
                        >
                          {item.status}
                        </span>
                      </td>
                      <td className="font-mono-tabular px-4 py-3 text-right align-top font-medium text-slate-900">
                        {formatRupiah(item.estimasiBiaya)}
                      </td>
                      <td className="px-4 py-3 align-top text-[11px] text-slate-600">
                        {item.statusKeuangan}
                      </td>
                      {canEdit && (
                        <td className="px-4 py-3 text-right align-top">
                          <div className="inline-flex items-center gap-1">
                            {item.status === 'Selesai' && (
                              <button
                                type="button"
                                onClick={() =>
                                  void onUpdate(item.id, { status: 'Berjalan' })
                                }
                                className="inline-flex items-center gap-1 rounded border border-amber-200 bg-amber-50 px-2 py-1 text-[11px] font-medium text-amber-800 hover:bg-amber-100 whitespace-nowrap"
                                title="Kembalikan status kegiatan dari Selesai ke Berjalan"
                              >
                                <RotateCcw className="h-3 w-3" />
                                <span>Kembalikan</span>
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => openEdit(item)}
                              className="rounded p-1.5 text-slate-500 hover:bg-slate-100 hover:text-blue-700"
                              title="Edit kegiatan"
                            >
                              <Pencil className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setDeleteTarget(item)}
                              className="rounded p-1.5 text-slate-500 hover:bg-red-50 hover:text-red-700"
                              title="Hapus kegiatan"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </td>
                      )}
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* Create / Edit Modal */}
      {formOpen && canEdit && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-lg rounded-lg border border-slate-200 bg-white p-6 shadow-lg">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-base font-semibold text-slate-900">
                {editingItem
                  ? 'Edit Kegiatan Operasional'
                  : 'Tambah Kegiatan Operasional'}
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
              <div>
                <label className="mb-1 block font-semibold text-slate-700">
                  Judul Kegiatan
                </label>
                <input
                  type="text"
                  required
                  value={judul}
                  onChange={(e) => setJudul(e.target.value)}
                  placeholder="Contoh: Pengiriman Barang Gudang Barat"
                  className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-blue-700 focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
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
                <div>
                  <label className="mb-1 block font-semibold text-slate-700">
                    Status Pelaksanaan
                  </label>
                  <select
                    value={status}
                    onChange={(e) =>
                      setStatus(e.target.value as OperationalActivity['status'])
                    }
                    className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-700 focus:outline-none"
                  >
                    <option value="Terjadwal">Terjadwal</option>
                    <option value="Berjalan">Berjalan</option>
                    <option value="Selesai">Selesai</option>
                    <option value="Tertunda">Tertunda</option>
                  </select>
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
                    className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-blue-700 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-semibold text-slate-700">
                    PIC (Penanggung Jawab)
                  </label>
                  <input
                    type="text"
                    required
                    value={pic}
                    onChange={(e) => setPic(e.target.value)}
                    placeholder="Nama PIC"
                    className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-blue-700 focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block font-semibold text-slate-700">
                    Estimasi Biaya (Rp)
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="any"
                    value={estimasiBiaya}
                    onChange={(e) => setEstimasiBiaya(e.target.value)}
                    className="font-mono-tabular w-full rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-blue-700 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-semibold text-slate-700">
                    Realisasi Biaya (Rp)
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="any"
                    value={realisasiBiaya}
                    onChange={(e) => setRealisasiBiaya(e.target.value)}
                    className="font-mono-tabular w-full rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-blue-700 focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block font-semibold text-slate-700">
                  Catatan Operasional
                </label>
                <textarea
                  rows={2}
                  value={catatan}
                  onChange={(e) => setCatatan(e.target.value)}
                  placeholder="Rincian progres atau kebutuhan anggaran untuk tim Finance..."
                  className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-blue-700 focus:outline-none"
                />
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
                  {submitting ? 'Menyimpan...' : 'Simpan Kegiatan'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ConfirmationModal
        open={Boolean(deleteTarget)}
        title="Hapus Kegiatan Operasional?"
        description={
          deleteTarget
            ? `Anda akan menghapus kegiatan "${deleteTarget.judul}" (${deleteTarget.id}). Tindakan ini tidak dapat dibatalkan.`
            : ''
        }
        variant="danger"
        confirmLabel="Hapus Kegiatan"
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
