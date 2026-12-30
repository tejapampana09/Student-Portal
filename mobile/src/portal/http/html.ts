import type { HTMLElement } from 'node-html-parser';

export function clean(value: string | null | undefined): string {
  return (value ?? '')
    .replace(/&nbsp;|\u00a0/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function textOf(node: HTMLElement | null | undefined): string {
  return clean(node?.text);
}

export function cellsOf(row: HTMLElement): string[] {
  return row.querySelectorAll('td').map(textOf);
}
