/**
 * Extracts SRMAP attendance codes matching `[A-Z][0-9]{3,6}` (1 letter + 3-6 digits).
 * When strictKeywords is true (notifications), avoids false positives like room codes (C201).
 */
export function extractAttendanceCode(rawText: string, strictKeywords = false): string | null {
  const text = rawText.trim();
  if (!text || text.length > 400) return null;

  // Exact standalone code message (e.g. "A4829" or "k73812")
  const exact = text.match(/^([A-Za-z][0-9]{3,6})$/);
  if (exact) return exact[1].toUpperCase();

  // Keyword-tagged code (e.g. "code: A4829", "att code is C12345", "mark K9921")
  const keywordMatch = text.match(/(?:code|att(?:endance)?|mark|pin|pass)\s*(?:is|[:=-])?\s*([A-Za-z][0-9]{3,6})\b/i);
  if (keywordMatch) return keywordMatch[1].toUpperCase();

  if (strictKeywords) return null;

  // Fallback for clipboard paste when the user explicitly copied a short snippet.
  const token = text.match(/\b([A-Za-z][0-9]{3,6})\b/);
  if (!token) return null;
  const candidate = token[1].toUpperCase();
  // Exclude common 3-digit room-code style tokens if surrounded by "room" / "block".
  if (/\b(?:room|block|hall|lab|floor)\s*$/i.test(text.slice(0, token.index ?? 0))) {
    return null;
  }
  return candidate;
}
