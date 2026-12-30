import { getIsoDateString, formatRange, monthLabel } from '@/shared/lib/dates';

export type Preset = '7' | '28' | '90' | 'year';

export const PRESETS: { value: Preset; label: string }[] = [{ value: '7', label: '7 days' }, { value: '28', label: '28 days' }, { value: '90', label: '90 days' }, { value: 'year', label: 'This year' }];

export function presetRange(preset: Preset, now: Date = new Date()): { from: string; to: string } {
  const start = preset === 'year' ? new Date(now.getFullYear(), 0, 1) : new Date(now.getFullYear(), now.getMonth(), now.getDate() - Number(preset) + 1);
  return { from: getIsoDateString(start), to: getIsoDateString(now) };
}

export function formatPeriod(period: string): string {
  if (period.length === 7) return monthLabel(period);
  const [year, month, day] = period.split('-').map(Number);
  const date = new Date(year, month - 1, day);
  return formatRange({ start: date, end: date });
}