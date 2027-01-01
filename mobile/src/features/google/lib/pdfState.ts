import { readJson, writeJson } from '@/storage/files';

export interface PdfReadingState {
  page: number;
  bookmarks: number[];
  updatedAt: number;
}

const FILE_NAME = 'pdf-reading-state';
const MAX_ENTRIES = 60;

type StateMap = Record<string, PdfReadingState>;

function loadAll(): StateMap {
  const saved = readJson<StateMap>('document', ['google'], FILE_NAME);
  return saved && typeof saved === 'object' ? saved : {};
}

export function getPdfState(docKey: string): PdfReadingState {
  if (!docKey) return { page: 1, bookmarks: [], updatedAt: 0 };
  const entry = loadAll()[docKey];
  if (!entry) return { page: 1, bookmarks: [], updatedAt: 0 };
  return {
    page: Math.max(1, Number(entry.page) || 1),
    bookmarks: Array.isArray(entry.bookmarks) ? entry.bookmarks.filter(n => typeof n === 'number' && n >= 1) : [],
    updatedAt: Number(entry.updatedAt) || 0,
  };
}

export function savePdfPage(docKey: string, page: number): void {
  if (!docKey || !Number.isFinite(page) || page < 1) return;
  const map = loadAll();
  const prev = map[docKey] ?? { page: 1, bookmarks: [], updatedAt: 0 };
  map[docKey] = { ...prev, page: Math.round(page), updatedAt: Date.now() };
  trimAndSave(map);
}

export function togglePdfBookmark(docKey: string, page: number): number[] {
  if (!docKey || !Number.isFinite(page) || page < 1) return [];
  const p = Math.round(page);
  const map = loadAll();
  const prev = map[docKey] ?? { page: p, bookmarks: [], updatedAt: 0 };
  const exists = prev.bookmarks.includes(p);
  const nextBookmarks = exists
    ? prev.bookmarks.filter(n => n !== p)
    : [...prev.bookmarks, p].sort((a, b) => a - b);
  map[docKey] = { ...prev, bookmarks: nextBookmarks, updatedAt: Date.now() };
  trimAndSave(map);
  return nextBookmarks;
}

function trimAndSave(map: StateMap): void {
  const keys = Object.keys(map);
  if (keys.length > MAX_ENTRIES) {
    const keep = keys
      .sort((a, b) => (map[b]?.updatedAt ?? 0) - (map[a]?.updatedAt ?? 0))
      .slice(0, MAX_ENTRIES);
    const trimmed: StateMap = {};
    for (const k of keep) trimmed[k] = map[k];
    void writeJson('document', ['google'], FILE_NAME, trimmed);
    return;
  }
  void writeJson('document', ['google'], FILE_NAME, map);
}
