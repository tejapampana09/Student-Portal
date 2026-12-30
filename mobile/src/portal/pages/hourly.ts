import { parse, type HTMLElement } from 'node-html-parser';
import { PortalError } from '../http/errors';
import { textOf } from '../http/html';
import type { AttendanceDay, HourlyAttendance } from '../types';

const NAMES: Record<string, string> = {
  PRESENT: 'P',
  ABSENT: 'A',
  'ON DUTY': 'OD',
  'MEDICAL LEAVE': 'ML',
  'CASUAL LEAVE': 'CL',
  'DISCIPLINARY ACTION': 'DA',
  'LATE COMER': 'LA',
};
const CODES = new Set(['P', 'A', 'CL', 'ML', 'OD', 'DA', 'LA']);
const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
const EMPTY = /no (?:attendance |data |records? )*(?:available|found|to display)|no records?\b/i;

function readStatus(cell: HTMLElement): string | null {
  const value = textOf(cell).toUpperCase();
  if (value && !/^[-–—]+$/.test(value)) return NAMES[value] ?? value;
  for (const name of (cell.getAttribute('class') ?? '').toUpperCase().split(/\s+/)) {
    if (NAMES[name]) return NAMES[name];
    if (CODES.has(name)) return name;
  }
  return null;
}

function toIso(year: number, month: number, day: number): string | null {
  const date = new Date(Date.UTC(year, month - 1, day));
  if (date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day)
    return null;
  return date.toISOString().slice(0, 10);
}

export function readDate(label: string): string | null {
  const text = label.trim().replace(/[-,\s]+[a-z]+$/i, '');
  const iso = text.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (iso) return toIso(Number(iso[1]), Number(iso[2]), Number(iso[3]));
  const named = text.match(/^(\d{1,2})-([a-z]{3})[a-z]*-(\d{4})$/i);
  if (named) return toIso(Number(named[3]), MONTHS.indexOf(named[2].toLowerCase()) + 1, Number(named[1]));
  const numeric = text.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})$/);
  return numeric ? toIso(Number(numeric[3]), Number(numeric[2]), Number(numeric[1])) : null;
}

function rowCells(row: HTMLElement): HTMLElement[] {
  return row.querySelectorAll('td, th').filter((cell) => cell.closest('tr') === row);
}

function readDays(rows: HTMLElement[], periods: string[]): AttendanceDay[] {
  const days: AttendanceDay[] = [];
  for (const row of rows) {
    const cells = rowCells(row);
    const label = textOf(cells[0]);
    if (!label || EMPTY.test(label) || /^total/i.test(label)) continue;
    const date = readDate(label);
    if (!date || cells.length < 2) throw new PortalError('format');
    const values = cells.slice(1).flatMap((cell) => {
      const span = Number(cell.getAttribute('colspan') || 1);
      if (!Number.isInteger(span) || span < 1 || span > 48) throw new PortalError('format');
      return Array<string | null>(span).fill(readStatus(cell));
    });
    while (periods.length < values.length) periods.push(String(periods.length + 1));
    days.push({ date, periods: values });
  }
  days.forEach((day) => {
    while (day.periods.length < periods.length) day.periods.push(null);
  });
  return days.sort((a, b) => b.date.localeCompare(a.date));
}

export function parseHourly(html: string): HourlyAttendance {
  const root = parse(html);
  const table = root
    .querySelectorAll('table')
    .filter(
      (item) =>
        item.classList.contains('att-table') || /^attendance date$/i.test(textOf(item.querySelector('th'))),
    )
    .pop();
  const hasSummary = !!root.querySelector('#hdnHrsPresent, #hdnTotalHours, #hdnPresentPercentage');
  if (!table && !hasSummary && !(/hour[ -]*wise attendance/i.test(html) && EMPTY.test(root.text)))
    throw new PortalError('format');

  const rows = table?.querySelectorAll('tr') ?? [];
  const headers = rows.length ? rowCells(rows[0]) : [];
  if (table && headers.length < 2 && !EMPTY.test(table.text)) throw new PortalError('format');
  const periods = headers.slice(1).map((cell, index) => textOf(cell) || String(index + 1));
  const days = readDays(rows.slice(1), periods);

  const number = (id: string, cell?: number): number | null => {
    for (const raw of [
      cell ? textOf(root.querySelector(`#td_${cell}`)) : '',
      root.querySelector(`#${id}`)?.getAttribute('value') ?? '',
    ]) {
      const value = raw.trim().replace(/%$/, '');
      if (/^\d+(?:\.\d+)?$/.test(value)) return Number(value);
    }
    return null;
  };

  const percentage = number('hdnPresentPercentage', 9);
  const well = root
    .querySelectorAll('.well')
    .find((item) => /calculation.*overall attendance/is.test(item.text));
  const calculation = well
    ? parse(well.innerHTML.replace(/<br\s*\/?>/gi, '\n'))
        .text.replace(/&nbsp;/g, ' ')
        .trim()
        .replace(/[^\S\n]+/g, ' ')
        .replace(/\s*\n\s*/g, '\n')
    : '';
  return {
    periods,
    days,
    summary: {
      calculation: calculation || null,
      workingDays: number('hdnWorkingDays', 1),
      totalHours: number('hdnTotalHours', 10),
      present: number('hdnHrsPresent', 2),
      absent: number('hdnHrsOverAllAbsent', 7),
      percentage: percentage !== null && percentage <= 100 ? percentage : null,
      leave: number('hdnHrsAbsent', 3),
      CL: number('hdnCL', 4),
      ML: number('hdnML', 5),
      OD: number('hdnOD', 6),
      DA: number('hdnDA', 8),
      LA: number('hdnLA'),
    },
  };
}
