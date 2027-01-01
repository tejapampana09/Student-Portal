import { parsePeriod } from '@/portal/period';
import type { TimetableDay } from '@/portal/types';
import { readJson, writeJson } from '@/storage/files';
import { DAYS, findDay, SLOTS } from './timetable';

export interface FriendSchedule {
  id: string;
  name: string;
  busy: boolean[][]; // 5 days (Mon-Fri) x 8 slots
  addedAt: number;
}

const STORAGE_FILE = 'timetable-friends';
const PREFIX = 'SP1:';

export function buildBusyMatrix(timetable: TimetableDay[]): boolean[][] {
  return DAYS.map(day => {
    const row = findDay(timetable, day);
    return SLOTS.map((_, idx) => !!parsePeriod(row?.subjects[idx]).code);
  });
}

function matrixToHex(busy: boolean[][]): string {
  let bits = '';
  for (let d = 0; d < DAYS.length; d += 1) {
    for (let s = 0; s < SLOTS.length; s += 1) {
      bits += busy[d]?.[s] ? '1' : '0';
    }
  }
  let hex = '';
  for (let i = 0; i < bits.length; i += 4) {
    hex += parseInt(bits.slice(i, i + 4), 2).toString(16).toUpperCase();
  }
  return hex;
}

function hexToMatrix(hex: string): boolean[][] | null {
  if (!/^[0-9A-Fa-f]{10}$/.test(hex)) return null;
  let bits = '';
  for (const ch of hex) {
    bits += parseInt(ch, 16).toString(2).padStart(4, '0');
  }
  const matrix: boolean[][] = [];
  for (let d = 0; d < DAYS.length; d += 1) {
    const row: boolean[] = [];
    for (let s = 0; s < SLOTS.length; s += 1) {
      row.push(bits[d * SLOTS.length + s] === '1');
    }
    matrix.push(row);
  }
  return matrix;
}

/** Encodes a privacy-safe busy/free timetable into a tiny ~22-char QR string: `SP1:<name>:<10-hex>`. */
export function encodeTimetableShare(name: string, timetable: TimetableDay[]): string {
  const cleanName = name.trim().replace(/[:\r\n]/g, ' ').slice(0, 18) || 'Friend';
  const hex = matrixToHex(buildBusyMatrix(timetable));
  return `${PREFIX}${cleanName}:${hex}`;
}

export function decodeTimetableShare(raw: string): { name: string; busy: boolean[][] } | null {
  const text = raw.trim();
  if (text.startsWith(PREFIX)) {
    const rest = text.slice(PREFIX.length);
    const sep = rest.lastIndexOf(':');
    if (sep <= 0) return null;
    const name = rest.slice(0, sep).trim() || 'Friend';
    const busy = hexToMatrix(rest.slice(sep + 1).trim());
    return busy ? { name, busy } : null;
  }
  try {
    const parsed = JSON.parse(text) as { name?: string; busy?: boolean[][]; timetable?: TimetableDay[] };
    if (Array.isArray(parsed.busy) && parsed.busy.length === DAYS.length) {
      return { name: String(parsed.name || 'Friend').slice(0, 18), busy: parsed.busy };
    }
    if (Array.isArray(parsed.timetable)) {
      return { name: String(parsed.name || 'Friend').slice(0, 18), busy: buildBusyMatrix(parsed.timetable) };
    }
  } catch {
    // Invalid JSON ignored.
  }
  return null;
}

export interface FreeSlotMatch {
  day: string;
  slotIndex: number;
  slot: string;
  isLunchWindow: boolean;
}

export function computeCommonFreeSlots(myTimetable: TimetableDay[], friends: FriendSchedule[]): FreeSlotMatch[] {
  const mine = buildBusyMatrix(myTimetable);
  const matches: FreeSlotMatch[] = [];
  for (let d = 0; d < DAYS.length; d += 1) {
    for (let s = 0; s < SLOTS.length; s += 1) {
      if (mine[d][s]) continue;
      if (friends.some(f => f.busy[d]?.[s])) continue;
      matches.push({
        day: DAYS[d],
        slotIndex: s,
        slot: SLOTS[s],
        isLunchWindow: s === 3 || s === 4,
      });
    }
  }
  return matches;
}

export function loadSavedFriends(): FriendSchedule[] {
  const saved = readJson<FriendSchedule[]>('document', [], STORAGE_FILE);
  return Array.isArray(saved) ? saved : [];
}

export async function saveFriendSchedule(name: string, busy: boolean[][]): Promise<FriendSchedule[]> {
  const existing = loadSavedFriends();
  const cleanName = name.trim().slice(0, 18) || 'Friend';
  const entry: FriendSchedule = {
    id: `${cleanName.toLowerCase().replace(/[^a-z0-9]/g, '')}-${Date.now()}`,
    name: cleanName,
    busy,
    addedAt: Date.now(),
  };
  const next = [entry, ...existing.filter(f => f.name.toLowerCase() !== cleanName.toLowerCase())].slice(0, 8);
  await writeJson('document', [], STORAGE_FILE, next);
  return next;
}

export async function removeFriendSchedule(id: string): Promise<FriendSchedule[]> {
  const next = loadSavedFriends().filter(f => f.id !== id);
  await writeJson('document', [], STORAGE_FILE, next);
  return next;
}
