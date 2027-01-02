const SMALL_WORDS = new Set(['and', 'of', 'the', 'for', 'in', 'to', 'on', 'at', 'with', 'by', 'a', 'an']);
const IGNORED_CODE_PREFIXES = new Set(['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC', 'SEM', 'END', 'MID', 'REV', 'SET']);

export function normalizeCode(raw?: string | null): string {
  if (!raw) return '';
  return raw.toUpperCase().replace(/[^A-Z0-9]/g, '');
}

export function normalizeTitle(raw?: string | null): string {
  if (!raw) return '';
  return raw
    .toLowerCase()
    .replace(/&/g, ' ')
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter(w => w && !SMALL_WORDS.has(w))
    .join(' ');
}

export function extractCodeFromText(text?: string | null): string {
  if (!text) return '';
  const m = text.match(/(?:^|[^A-Za-z0-9])([A-Za-z]{2,5})\s*[-_ ]?\s*(\d{3}[A-Za-z]?)(?=$|[^A-Za-z0-9])/);
  if (!m) return '';
  const prefix = m[1].toUpperCase();
  if (IGNORED_CODE_PREFIXES.has(prefix)) return '';
  return `${prefix} ${m[2].toUpperCase()}`;
}
