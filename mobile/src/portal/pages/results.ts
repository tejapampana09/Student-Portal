import { parse } from 'node-html-parser';
import { cellsOf, clean } from '../http/html';
import type { Results } from '../types';

export function parseResults(html: string): Results {
  const root = parse(html);
  const rows = root
    .querySelectorAll('tr')
    .map(cellsOf)
    .filter((cells) => cells.length >= 9 && !!cells[0] && !/^sem(?:ester)?$/i.test(cells[0]))
    .map((cells) => ({
      semester: cells[0],
      code: cells[2],
      title: cells[3],
      credit: cells[4],
      grade: cells[5],
      grade_points: cells[6],
    }));
  return { cgpa: clean(root.text).match(/CGPA\s*:\s*([0-9.]+)/i)?.[1] ?? '', rows };
}
