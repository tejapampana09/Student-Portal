import { parse } from 'node-html-parser';
import { clean } from '../http/html';
import type { TodayRecord } from '../types';

export function parseToday(html: string): TodayRecord[] {
  return parse(html)
    .querySelectorAll('div.row')
    .flatMap((row): TodayRecord[] => {
      const cells = row.childNodes
        .filter((node) => (node as { tagName?: string }).tagName === 'DIV')
        .map((node) => clean(node.text));
      const status = cells[cells.length - 1];
      if (cells.length < 5 || (status !== 'P' && status !== 'A')) return [];
      return [{ date: cells[0], day: cells[1], hour: cells[2], subject: cells[3], status }];
    });
}
