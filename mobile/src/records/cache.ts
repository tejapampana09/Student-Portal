import { readJson, removeFolder, writeJson } from '@/storage/files';
import type { ResourceKey, ResourceValues } from './resources';

interface Saved<T> {
  version: number;
  savedAt: number;
  value: T;
}

const VERSION = 1;

function folder(account: string): string[] {
  return ['records', account.toUpperCase()];
}

export function recordName(key: ResourceKey, part: string): string {
  return part ? `${key}-${part}` : key;
}

// WorkManager can start without React or an initialized in-memory record store.
export function readCachedRecord<K extends ResourceKey>(account: string, key: K, part = '') {
  const saved = readJson<Saved<ResourceValues[K]>>('cache', folder(account), recordName(key, part));
  return saved?.version === VERSION ? saved : null;
}

export function writeCachedRecord<K extends ResourceKey>(
  account: string, key: K, part: string, savedAt: number, value: ResourceValues[K]
) {
  return writeJson('cache', folder(account), recordName(key, part), {
    version: VERSION, savedAt, value,
  } satisfies Saved<ResourceValues[K]>);
}

export function clearCachedRecords(account: string): void {
  removeFolder('cache', folder(account));
}
