import React, { useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  AttendanceRecord,
  FinancialRecord,
  OperationalActivity,
} from '../types';

export function formatRupiah(amount: number): string {
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  }).format(amount);
}

function formatRupiahCompact(value: number): string {
  const abs = Math.abs(value);
  const sign = value < 0 ? '-' : '';
  if (abs >= 1_000_000_000) {
    return `${sign}Rp ${(abs / 1_000_000_000).toFixed(1).replace(/\.0$/, '')} M`;
  }
  if (abs >= 1_000_000) {
    return `${sign}Rp ${(abs / 1_000_000).toFixed(1).replace(/\.0$/, '')} Jt`;
  }
  if (abs >= 1_000) {
    return `${sign}Rp ${(abs / 1_000).toFixed(0)} Rb`;
  }
  return `${sign}Rp ${abs}`;
}

const MONTH_SHORT_ID = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'Mei',
  'Jun',
  'Jul',
  'Agu',
  'Sep',
  'Okt',
  'Nov',
  'Des',
];

const MONTH_FULL_ID = [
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

interface MonthlyChartPoint {
  key: string;
  label: string;
  fullLabel: string;
  pemasukan: number;
  pengeluaran: number;
}

interface MonthlyTooltipProps {
  active?: boolean;
  payload?: Array<{
    payload?: MonthlyChartPoint;
  }>;
}

const MonthlyTrendTooltip: React.FC<MonthlyTooltipProps> = ({
  active,
  payload,
}) => {
  if (!active || !payload || payload.length === 0) return null;
  const point = payload[0]?.payload;
  if (!point) return null;
  const net = point.pemasukan - point.pengeluaran;

  return (
    <div className="rounded-md border border-slate-200 bg-white p-3 text-xs shadow-sm">
      <div className="border-b border-slate-100 pb-1.5 font-semibold text-slate-900">
        {point.fullLabel}
      </div>
      <div className="mt-2 space-y-1">
        <div className="flex items-center justify-between gap-5">
          <span className="text-slate-600">Pendapatan</span>
          <span className="font-mono-tabular font-semibold text-emerald-700">
            {formatRupiah(point.pemasukan)}
          </span>
        </div>
        <div className="flex items-center justify-between gap-5">
          <span className="text-slate-600">Pengeluaran</span>
          <span className="font-mono-tabular font-semibold text-red-700">
            {formatRupiah(point.pengeluaran)}
          </span>
        </div>
        <div className="flex items-center justify-between gap-5 border-t border-slate-100 pt-1">
          <span className="font-medium text-slate-700">Selisih Bersih</span>
          <span
            className={`font-mono-tabular font-bold ${
              net >= 0 ? 'text-slate-900' : 'text-red-700'
            }`}
          >
            {formatRupiah(net)}
          </span>
        </div>
      </div>
    </div>
  );
};

interface MonthlyFinanceTrendChartProps {
  records: FinancialRecord[];
}

export const MonthlyFinanceTrendChart: React.FC<
  MonthlyFinanceTrendChartProps
> = ({ records }) => {
  const availableYears = useMemo(() => {
    const set = new Set<string>();
    for (const r of records) {
      const y = r.tanggal?.slice(0, 4);
      if (y && /^\d{4}$/.test(y)) set.add(y);
    }
    if (set.size === 0) {
      set.add(new Date().toISOString().slice(0, 4));
    }
    return Array.from(set).sort((a, b) => b.localeCompare(a));
  }, [records]);

  const [selectedYear, setSelectedYear] = useState<string>(
    availableYears[0] || new Date().toISOString().slice(0, 4)
  );

  const activeYear =
    selectedYear === 'ALL' || availableYears.includes(selectedYear)
      ? selectedYear
      : availableYears[0];

  const chartData = useMemo<MonthlyChartPoint[]>(() => {
    if (activeYear === 'ALL') {
      const map = new Map<string, { pemasukan: number; pengeluaran: number }>();
      for (const r of records) {
        const ym = r.tanggal?.slice(0, 7);
        if (!ym || !/^\d{4}-\d{2}$/.test(ym)) continue;
        const current = map.get(ym) || { pemasukan: 0, pengeluaran: 0 };
        if (r.jenis === 'Pemasukan') current.pemasukan += r.nominal;
        else current.pengeluaran += r.nominal;
        map.set(ym, current);
      }
      return Array.from(map.entries())
        .sort((a, b) => a[0].localeCompare(b[0]))
        .map(([ym, vals]) => {
          const [y, m] = ym.split('-');
          const mIdx = Math.max(0, Math.min(11, Number(m) - 1));
          return {
            key: ym,
            label: `${MONTH_SHORT_ID[mIdx]} '${y.slice(2)}`,
            fullLabel: `${MONTH_FULL_ID[mIdx]} ${y}`,
            pemasukan: vals.pemasukan,
            pengeluaran: vals.pengeluaran,
          };
        });
    }

    return MONTH_SHORT_ID.map((shortName, idx) => {
      const mm = String(idx + 1).padStart(2, '0');
      const prefix = `${activeYear}-${mm}`;
      let pemasukan = 0;
      let pengeluaran = 0;
      for (const r of records) {
        if (r.tanggal?.startsWith(prefix)) {
          if (r.jenis === 'Pemasukan') pemasukan += r.nominal;
          else pengeluaran += r.nominal;
        }
      }
      return {
        key: prefix,
        label: shortName,
        fullLabel: `${MONTH_FULL_ID[idx]} ${activeYear}`,
        pemasukan,
        pengeluaran,
      };
    });
  }, [records, activeYear]);

  const yearTotals = useMemo(() => {
    return chartData.reduce(
      (acc, d) => {
        acc.pemasukan += d.pemasukan;
        acc.pengeluaran += d.pengeluaran;
        return acc;
      },
      { pemasukan: 0, pengeluaran: 0 }
    );
  }, [chartData]);

  return (
    <div className="rounded-xl border border-[#E4E0D8] bg-white p-5">
      <div className="flex flex-col gap-3 border-b border-[#ECE8E1] pb-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h3 className="font-display text-sm font-semibold text-stone-900">
            Tren Pendapatan &amp; Pengeluaran Bulanan
          </h3>
          <p className="mt-0.5 text-xs text-stone-500">
            Perbandingan arus pendapatan dan pengeluaran per bulan ·{' '}
            <span className="font-mono-tabular text-emerald-700">
              Pendapatan {formatRupiah(yearTotals.pemasukan)}
            </span>{' '}
            ·{' '}
            <span className="font-mono-tabular text-red-700">
              Pengeluaran {formatRupiah(yearTotals.pengeluaran)}
            </span>
          </p>
        </div>

        <div className="no-print flex flex-wrap items-center gap-3 shrink-0">
          <div className="flex items-center gap-3 text-[11px] font-medium text-stone-600">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-sm bg-emerald-700" />
              Pendapatan
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-sm bg-red-700" />
              Pengeluaran
            </span>
          </div>

          <select
            aria-label="Pilih tahun tren bulanan"
            value={activeYear}
            onChange={(e) => setSelectedYear(e.target.value)}
            className="font-mono-tabular rounded-md border border-stone-300 bg-white px-2.5 py-1.5 text-xs font-medium text-stone-800 focus:border-amber-600 focus:outline-none"
          >
            {availableYears.map((y) => (
              <option key={y} value={y}>
                Tahun {y}
              </option>
            ))}
            <option value="ALL">Semua Bulan Tercatat</option>
          </select>
        </div>
      </div>

      {records.length === 0 ? (
        <div className="flex h-64 items-center justify-center text-center text-xs text-slate-500">
          Belum ada transaksi keuangan tercatat untuk ditampilkan dalam grafik tren bulanan.
        </div>
      ) : (
        <div className="mt-4 h-68 w-full min-w-0">
          <ResponsiveContainer width="100%" height={272}>
            <BarChart
              data={chartData}
              margin={{ top: 8, right: 8, left: 4, bottom: 0 }}
              barGap={4}
            >
              <CartesianGrid
                strokeDasharray="3 3"
                vertical={false}
                stroke="#e2e8f0"
              />
              <XAxis
                dataKey="label"
                tick={{ fontSize: 11, fill: '#64748b' }}
                axisLine={{ stroke: '#cbd5e1' }}
                tickLine={false}
              />
              <YAxis
                tickFormatter={formatRupiahCompact}
                tick={{ fontSize: 11, fill: '#64748b' }}
                axisLine={false}
                tickLine={false}
                width={66}
              />
              <Tooltip
                cursor={{ fill: '#f8fafc' }}
                content={<MonthlyTrendTooltip />}
              />
              <Bar
                dataKey="pemasukan"
                name="Pendapatan"
                fill="#059669"
                radius={[4, 4, 0, 0]}
                maxBarSize={28}
              />
              <Bar
                dataKey="pengeluaran"
                name="Pengeluaran"
                fill="#DC2626"
                radius={[4, 4, 0, 0]}
                maxBarSize={28}
              />
            </BarChart>
          </ResponsiveContainer>
        </div>
      )}
    </div>
  );
};

interface OperationalStatusChartProps {
  activities: OperationalActivity[];
}

export const OperationalStatusChart: React.FC<OperationalStatusChartProps> = ({
  activities,
}) => {
  const counts = {
    Selesai: activities.filter((a) => a.status === 'Selesai').length,
    Berjalan: activities.filter((a) => a.status === 'Berjalan').length,
    Terjadwal: activities.filter((a) => a.status === 'Terjadwal').length,
    Tertunda: activities.filter((a) => a.status === 'Tertunda').length,
  };
  const total = Math.max(1, activities.length);

  const rows: Array<{
    label: string;
    count: number;
    barClass: string;
    textClass: string;
  }> = [
    {
      label: 'Selesai',
      count: counts.Selesai,
      barClass: 'bg-emerald-700',
      textClass: 'text-emerald-800',
    },
    {
      label: 'Berjalan',
      count: counts.Berjalan,
      barClass: 'bg-amber-600',
      textClass: 'text-amber-700',
    },
    {
      label: 'Terjadwal',
      count: counts.Terjadwal,
      barClass: 'bg-stone-600',
      textClass: 'text-stone-700',
    },
    {
      label: 'Tertunda',
      count: counts.Tertunda,
      barClass: 'bg-rose-700',
      textClass: 'text-rose-700',
    },
  ];

  return (
    <div className="rounded-xl border border-[#E4E0D8] bg-white p-5">
      <div className="flex items-baseline justify-between border-b border-[#ECE8E1] pb-3">
        <h3 className="font-display text-sm font-semibold text-stone-900">
          Distribusi Status Operasional
        </h3>
        <span className="font-mono-tabular text-xs text-stone-500">
          {activities.length} kegiatan
        </span>
      </div>
      <div className="mt-4 space-y-3.5">
        {rows.map((row) => {
          const pct = Math.round((row.count / total) * 100);
          return (
            <div key={row.label} className="space-y-1.5">
              <div className="flex items-center justify-between text-xs">
                <span className="font-medium text-stone-700">{row.label}</span>
                <span className={`font-mono-tabular font-medium ${row.textClass}`}>
                  {row.count} ({pct}%)
                </span>
              </div>
              <div className="h-2 w-full overflow-hidden rounded-sm bg-stone-100">
                <div
                  className={`h-full transition-all duration-300 ${row.barClass}`}
                  style={{ width: `${pct}%` }}
                />
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};

interface FinanceSummaryChartProps {
  records: FinancialRecord[];
}

export const FinanceSummaryChart: React.FC<FinanceSummaryChartProps> = ({
  records,
}) => {
  const income = records
    .filter((r) => r.jenis === 'Pemasukan')
    .reduce((acc, r) => acc + r.nominal, 0);
  const expense = records
    .filter((r) => r.jenis === 'Pengeluaran')
    .reduce((acc, r) => acc + r.nominal, 0);
  const maxVal = Math.max(1, income, expense);

  const byCategory = Object.entries(
    records
      .filter((r) => r.jenis === 'Pengeluaran')
      .reduce<Record<string, number>>((acc, r) => {
        acc[r.kategori] = (acc[r.kategori] || 0) + r.nominal;
        return acc;
      }, {})
  ).sort((a, b) => b[1] - a[1]);

  return (
    <div className="rounded-xl border border-[#E4E0D8] bg-white p-5">
      <div className="flex items-baseline justify-between border-b border-[#ECE8E1] pb-3">
        <h3 className="font-display text-sm font-semibold text-stone-900">
          Arus Kas &amp; Komposisi Pengeluaran
        </h3>
        <span className="text-xs text-stone-500">Periode Berjalan</span>
      </div>

      <div className="mt-4 space-y-3">
        <div>
          <div className="flex justify-between text-xs">
            <span className="font-medium text-stone-700">Total Pemasukan</span>
            <span className="font-mono-tabular font-semibold text-emerald-700">
              {formatRupiah(income)}
            </span>
          </div>
          <div className="mt-1.5 h-2.5 w-full rounded-sm bg-stone-100">
            <div
              className="h-full rounded-sm bg-emerald-700"
              style={{ width: `${Math.round((income / maxVal) * 100)}%` }}
            />
          </div>
        </div>

        <div>
          <div className="flex justify-between text-xs">
            <span className="font-medium text-stone-700">Total Pengeluaran</span>
            <span className="font-mono-tabular font-semibold text-red-700">
              {formatRupiah(expense)}
            </span>
          </div>
          <div className="mt-1.5 h-2.5 w-full rounded-sm bg-stone-100">
            <div
              className="h-full rounded-sm bg-red-700"
              style={{ width: `${Math.round((expense / maxVal) * 100)}%` }}
            />
          </div>
        </div>
      </div>

      {byCategory.length > 0 && (
        <div className="mt-5 border-t border-[#ECE8E1] pt-3.5">
          <div className="text-xs font-medium text-stone-500">
            Rincian Pengeluaran per Kategori
          </div>
          <div className="mt-2.5 space-y-2">
            {byCategory.slice(0, 4).map(([cat, amt]) => (
              <div
                key={cat}
                className="flex items-center justify-between text-xs"
              >
                <span className="truncate text-stone-700">{cat}</span>
                <span className="font-mono-tabular text-stone-900">
                  {formatRupiah(amt)}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};

interface AttendanceBreakdownChartProps {
  records: AttendanceRecord[];
}

export const AttendanceBreakdownChart: React.FC<
  AttendanceBreakdownChartProps
> = ({ records }) => {
  const counts = {
    Hadir: records.filter((r) => r.status === 'Hadir').length,
    Izin: records.filter((r) => r.status === 'Izin').length,
    Sakit: records.filter((r) => r.status === 'Sakit').length,
    Cuti: records.filter((r) => r.status === 'Cuti').length,
    Alpa: records.filter((r) => r.status === 'Alpa').length,
  };
  const total = Math.max(1, records.length);

  const rows = [
    { label: 'Hadir', count: counts.Hadir, color: 'bg-emerald-700' },
    { label: 'Izin', count: counts.Izin, color: 'bg-amber-500' },
    { label: 'Sakit', count: counts.Sakit, color: 'bg-sky-700' },
    { label: 'Cuti', count: counts.Cuti, color: 'bg-stone-600' },
    { label: 'Tidak Hadir (Alpa)', count: counts.Alpa, color: 'bg-red-700' },
  ];

  return (
    <div className="rounded-xl border border-[#E4E0D8] bg-white p-5">
      <div className="flex items-baseline justify-between border-b border-[#ECE8E1] pb-3">
        <h3 className="font-display text-sm font-semibold text-stone-900">
          Rekap Kehadiran &amp; Ketidakhadiran
        </h3>
        <span className="font-mono-tabular text-xs text-stone-500">
          {records.length} catatan
        </span>
      </div>
      <div className="mt-4 space-y-3">
        {rows.map((r) => {
          const pct = Math.round((r.count / total) * 100);
          return (
            <div key={r.label} className="space-y-1">
              <div className="flex items-center justify-between text-xs">
                <span className="text-stone-700">{r.label}</span>
                <span className="font-mono-tabular font-medium text-stone-900">
                  {r.count} ({pct}%)
                </span>
              </div>
              <div className="h-2 w-full rounded-sm bg-stone-100">
                <div
                  className={`h-full rounded-sm ${r.color}`}
                  style={{ width: `${pct}%` }}
                />
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
