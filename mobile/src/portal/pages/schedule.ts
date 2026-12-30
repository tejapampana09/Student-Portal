import { parse } from 'node-html-parser';
import { PortalError } from '../http/errors';
import { cellsOf } from '../http/html';
import type { Schedule, Subject } from '../types';

const WEEKDAY = /^(?:mon|tues|wednes|thurs|fri|satur|sun)day$/i;
const DAYS_SHOWN = 7;

export function parseCredits(html: string): Map<string, { semester: string; credit: string }> {
  const credits = new Map<string, { semester: string; credit: string }>();
  parse(html)
    .querySelectorAll('table.table-striped tr')
    .forEach((row) => {
      const cells = cellsOf(row).filter(Boolean);
      if (cells.length >= 4) credits.set(cells[1].toUpperCase(), { semester: cells[0], credit: cells[3] });
    });
  return credits;
}

export function parseSchedule(timetableHtml: string, creditsHtml: string): Schedule {
  const rows = parse(timetableHtml)
    .querySelectorAll('tr')
    .map(cellsOf)
    .filter((cells) => cells.length > 1);
  if (!rows.length && !/no (?:time ?table|record|data)/i.test(timetableHtml))
    throw new PortalError('format');

  const timetable = rows
    .filter((cells) => WEEKDAY.test(cells[0]))
    .slice(0, DAYS_SHOWN)
    .map(([day, ...subjects]) => ({ day, subjects }));
  const lastDay = rows.reduce((last, cells, index) => (WEEKDAY.test(cells[0]) ? index : last), -1);
  const credits = parseCredits(creditsHtml);
  const subjects = rows
    .slice(lastDay + 1)
    .filter((cells) => cells.length >= 5 && /\d/.test(cells[0]))
    .map((cells): Subject => {
      const code = cells[0].toUpperCase();
      const extra = credits.get(code);
      return {
        code,
        name: cells[1],
        ltp: cells[2],
        faculty: cells[3],
        classrooms: cells[4],
        credit: extra?.credit ?? '',
        semester: extra?.semester ?? '',
      };
    });
  return { timetable, subjects };
}
