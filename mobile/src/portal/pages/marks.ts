import { parse } from 'node-html-parser';
import { PortalError } from '../http/errors';
import { cellsOf, clean } from '../http/html';
import type { PastInternalRow, PastSemester, SubjectMarks } from '../types';

export function parseMarks(html: string): SubjectMarks[] {
  const root = parse(html);
  const tables = root.querySelectorAll('table.table.table-striped.table-bordered');
  if (!tables.length && !/no (?:marks|record|data)|not (?:available|found)/i.test(root.text))
    throw new PortalError('format');

  return tables
    .flatMap((table) => table.querySelectorAll('tr'))
    .flatMap((row): SubjectMarks[] => {
      const cells = row.childNodes.filter((node) => (node as { tagName?: string }).tagName === 'TD');
      if (cells.length !== 4) return [];
      const [code, name, obtained, max] = cells.map((cell) => clean(cell.text));
      const exams = (row.nextElementSibling?.querySelectorAll('table tr') ?? [])
        .filter((exam) => !exam.querySelector('td')?.classList.contains('ui-state-active'))
        .map(cellsOf)
        .filter((exam) => exam.length === 3)
        .map((exam) => ({ name: exam[0], conducted: exam[1], converted: exam[2] }));
      return [{ subject_code: code, subject_name: name, marks_obtained: obtained, max_marks: max, exams }];
    });
}

export function parsePastSemesters(html: string): PastSemester[] {
  const root = parse(html);
  return root.querySelectorAll('button').flatMap((button) => {
    const id = button.getAttribute('onclick')?.match(/funEarlierInternalMarks\((\d+)\)/)?.[1];
    return id ? [{ id, name: clean(button.text) || `Semester ${id}` }] : [];
  });
}

export function parsePastInternals(html: string): PastInternalRow[] {
  return parse(html)
    .querySelectorAll('tr')
    .map(cellsOf)
    .filter((cells) => cells.length === 6 && !!cells[0] && !/^sem(?:ester)?$/i.test(cells[0]))
    .map((cells) => ({
      semester: cells[0],
      code: cells[1],
      description: cells[2],
      component_type: cells[3],
      mark_obtained: cells[4],
      max_mark: cells[5],
    }));
}
