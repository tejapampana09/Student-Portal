import type { AttendanceSubject } from '@/portal/types';
import { listNames, readJson, removeFile, removeFolder, writeJson } from '@/storage/files';

const LIMIT = 200;

function folder(account: string): string[] {
  return ['history', account.toUpperCase()];
}

export function listHistory(account: string): string[] {
  return listNames('document', folder(account)).filter(name => /^\d{4}-\d{2}-\d{2}$/.test(name)).sort((a, b) => b.localeCompare(a));
}

export function readHistory(account: string, date: string): AttendanceSubject[] | null {
  return readJson<AttendanceSubject[]>('document', folder(account), date);
}

export async function recordHistory(account: string, date: string, subjects: AttendanceSubject[]): Promise<void> {
  if (!subjects.length) return;
  await writeJson('document', folder(account), date, subjects);
  listHistory(account).slice(LIMIT).forEach(old => removeFile('document', folder(account), old));
}

export function clearHistory(account: string): void {
  removeFolder('document', folder(account));
}