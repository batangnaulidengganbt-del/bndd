import { WeighbridgeRecord } from '../types';

export interface WeighbridgeDurationResult {
  totalMinutes: number;
  hours: number;
  minutes: number;
  label: string;
  shortLabel: string;
  isOvernight: boolean;
}

export function parseTimeToMinutes(timeStr?: string): number | null {
  if (!timeStr) return null;
  const cleaned = timeStr.trim().replace('.', ':');
  const match = /^(\d{1,2}):(\d{2})(?::\d{2})?$/.exec(cleaned);
  if (!match) return null;
  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  if (
    !Number.isInteger(hours) ||
    !Number.isInteger(minutes) ||
    hours < 0 ||
    hours > 23 ||
    minutes < 0 ||
    minutes > 59
  ) {
    return null;
  }
  return hours * 60 + minutes;
}

export function formatDurationMinutes(totalMinutes: number): string {
  const safe = Math.max(0, Math.round(totalMinutes));
  const hours = Math.floor(safe / 60);
  const minutes = safe % 60;
  if (hours === 0) {
    return `${minutes} menit`;
  }
  if (minutes === 0) {
    return `${hours} jam`;
  }
  return `${hours} jam ${minutes} menit`;
}

export function calculateWeighbridgeDuration(
  jamMasuk?: string,
  jamKeluar?: string
): WeighbridgeDurationResult | null {
  const masukMin = parseTimeToMinutes(jamMasuk);
  const keluarMin = parseTimeToMinutes(jamKeluar);
  if (masukMin === null || keluarMin === null) {
    return null;
  }

  let diff = keluarMin - masukMin;
  let isOvernight = false;
  if (diff < 0) {
    diff += 24 * 60;
    isOvernight = true;
  }

  const hours = Math.floor(diff / 60);
  const minutes = diff % 60;
  const shortLabel = formatDurationMinutes(diff);
  const label = isOvernight ? `${shortLabel} (lintas hari)` : shortLabel;

  return {
    totalMinutes: diff,
    hours,
    minutes,
    label,
    shortLabel,
    isOvernight,
  };
}

export function getRecordDurationLabel(record: Pick<WeighbridgeRecord, 'jamMasuk' | 'jamKeluar' | 'jam'>): string {
  const res = calculateWeighbridgeDuration(
    record.jamMasuk || record.jam,
    record.jamKeluar
  );
  return res ? res.label : '-';
}

export function calculateAverageDuration(records: WeighbridgeRecord[]): {
  completedCount: number;
  averageMinutes: number;
  label: string;
} {
  let sum = 0;
  let count = 0;
  for (const r of records) {
    const res = calculateWeighbridgeDuration(r.jamMasuk || r.jam, r.jamKeluar);
    if (res) {
      sum += res.totalMinutes;
      count += 1;
    }
  }
  if (count === 0) {
    return { completedCount: 0, averageMinutes: 0, label: '-' };
  }
  const avg = Math.round(sum / count);
  return {
    completedCount: count,
    averageMinutes: avg,
    label: formatDurationMinutes(avg),
  };
}
