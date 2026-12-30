import type { HTMLElement } from 'node-html-parser';
import type { PortalResponse } from './send';

const LOGIN_MARKERS = ['<title>SRM AP Student Login</title>', 'name="txtUserName"', 'name="txtPassword"', 'Please Login', 'StudentLoginToPortal'];

export function isLoginPage(html: string): boolean {
  return LOGIN_MARKERS.some(marker => html.includes(marker));
}

export function isExpired(response: PortalResponse): boolean {
  if (response.status === 401 || response.status === 403) return true;
  if (response.url.includes('/StudentLoginPage')) return true;
  return isLoginPage(response.text) || /session (?:has )?(?:expired|timed out)/i.test(response.text.slice(0, 4000));
}

export function clean(value: string | null | undefined): string {
  return (value ?? '').replace(/&nbsp;|\u00a0/g, ' ').replace(/\s+/g, ' ').trim();
}

export function textOf(node: HTMLElement | null | undefined): string {
  return clean(node?.text);
}

export function cellsOf(row: HTMLElement): string[] {
  return row.querySelectorAll('td').map(textOf);
}

export function plain(html: string): string {
  return clean(html.replace(/<[^>]+>/g, ' '));
}

export function parseReply(text: string): Record<string, unknown> | null {
  for (const candidate of [text, text.replace(/<[^>]+>/g, '')]) {
    try {
      const value: unknown = JSON.parse(candidate.trim());
      if (value && typeof value === 'object' && !Array.isArray(value)) return value as Record<string, unknown>;
    } catch {
      continue;
    }
  }
  return null;
}