import { parse } from 'node-html-parser';
import { PortalError } from '../http/errors';
import { cellsOf } from '../http/html';
import type { AttendanceSubject } from '../types';

export function parseAttendance(html: string): AttendanceSubject[] {
  const root = parse(html);
  const table = root.querySelector('#tblSubjectWiseAttendance');
  if (!table) {
    if (/no (?:attendance|record|data)/i.test(root.text)) return [];
    throw new PortalError('format');
  }
  return table
    .querySelectorAll('tr')
    .map(cellsOf)
    .filter((cells) => cells.length === 9)
    .map((cells) => ({
      subject_code: cells[0],
      subject_name: cells[1],
      classes_conducted: cells[2],
      present: cells[3],
      absent: cells[4],
      od_ml_taken: cells[5],
      present_percentage: cells[6],
      od_ml_percentage: cells[7],
      attendance_percentage: cells[8],
    }));
}
