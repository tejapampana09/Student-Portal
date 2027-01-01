import { useCallback, useSyncExternalStore } from 'react';
import { AppState } from 'react-native';
import { useFocusEffect } from 'expo-router';
import { session } from '@/portal/client';
import { toPortalError, type PortalError } from '@/portal/http/errors';
import type { AttendanceSubject, Profile, Schedule } from '@/portal/types';
import { getIsoDateString } from '@/shared/lib/dates';
import { useStore } from '@/shared/lib/store';
import { readJson, removeFolder, writeJson } from '@/storage/files';
import { nameAccount } from '@/storage/vault';
import { isDue, nextCheck, shouldLoadOnOpen } from './freshness';
import { recordHistory } from './history';
import { notifyAttendanceChanges } from './attendanceAlerts';
import { recordAndNotifyTimetableDiff } from './timetableAlerts';
import { resources, type ResourceKey, type ResourceValues } from './resources';

export interface Entry<T> {
  value: T | undefined;
  savedAt: number;
  loading: boolean;
  error: PortalError | null;
}

export interface RecordView<T> extends Entry<T> {
  refresh: () => Promise<void>;
}

interface Saved<T> {
  version: number;
  savedAt: number;
  value: T;
}

const VERSION = 1;
const EMPTY: Entry<never> = { value: undefined, savedAt: 0, loading: false, error: null };
const entries = new Map<string, Entry<unknown>>();
const listeners = new Map<string, Set<() => void>>();
const running = new Map<string, Promise<void>>();
const startedAt = new Map<string, number>();

function folder(account: string): string[] {
  return ['records', account.toUpperCase()];
}

function fileName(key: ResourceKey, part: string): string {
  return part ? `${key}-${part}` : key;
}

function idOf(account: string, key: ResourceKey, part: string): string {
  return `${account.toUpperCase()}/${fileName(key, part)}`;
}

function publish(id: string, entry: Entry<unknown>): void {
  entries.set(id, entry);
  listeners.get(id)?.forEach(listener => listener());
}

function getEntry<K extends ResourceKey>(account: string | null, key: K, part: string): Entry<ResourceValues[K]> {
  if (!account) return EMPTY;
  const id = idOf(account, key, part);
  const known = entries.get(id);
  if (known) return known as Entry<ResourceValues[K]>;
  const saved = readJson<Saved<ResourceValues[K]>>('cache', folder(account), fileName(key, part));
  const entry: Entry<ResourceValues[K]> = saved?.version === VERSION ? { value: saved.value, savedAt: saved.savedAt, loading: false, error: null } : EMPTY;
  entries.set(id, entry);
  return entry;
}

function keepSame<T>(known: T | undefined, value: T): T {
  return known !== undefined && JSON.stringify(known) === JSON.stringify(value) ? known : value;
}

function afterLoad(account: string, key: ResourceKey, previous: unknown, value: unknown): void {
  if (key === 'attendance') {
    void recordHistory(account, getIsoDateString(), value as AttendanceSubject[]);
    void notifyAttendanceChanges(previous as AttendanceSubject[] | undefined, value as AttendanceSubject[]).catch(() => {});
  }
  if (key === 'schedule') {
    void recordAndNotifyTimetableDiff(account, previous as Schedule | undefined, value as Schedule).catch(() => {});
  }
  if (key === 'profile' && (value as Profile).studentName) nameAccount(account, (value as Profile).studentName as string);
}

export function load<K extends ResourceKey>(key: K, part = '', quiet = false): Promise<void> {
  const account = session.state.get().account;
  if (!account) return Promise.resolve();
  const id = idOf(account, key, part);
  const active = running.get(id);
  const saved = getEntry(account, key, part);
  if (!saved.loading && (!quiet || saved.value === undefined)) publish(id, { ...saved, loading: true, error: null });
  if (active) return active;

  startedAt.set(id, Date.now());
  const task = resources[key].load(part).then(loaded => {
    const previous = getEntry(account, key, part).value;
    const value = keepSame(previous, loaded);
    const savedAt = Date.now();
    publish(id, { value, savedAt, loading: false, error: null });
    void writeJson('cache', folder(account), fileName(key, part), { version: VERSION, savedAt, value } satisfies Saved<unknown>);
    afterLoad(account, key, previous, value);
  }).catch((error: unknown) => {
    const known = toPortalError(error);
    publish(id, { ...getEntry(account, key, part), loading: false, error: known.kind === 'cancelled' ? null : known });
  }).finally(() => {
    running.delete(id);
  });
  running.set(id, task);
  return task;
}

function keepFresh(id: string, key: ResourceKey, part: string): () => void {
  const rule = resources[key];
  let timer: ReturnType<typeof setTimeout> | undefined;
  const checkedAt = () => Math.max(getEntry(session.state.get().account, key, part).savedAt, startedAt.get(id) ?? 0);
  const stop = () => clearTimeout(timer);
  const wait = () => {
    stop();
    timer = setTimeout(() => {
      if (isDue(rule, checkedAt(), Date.now())) void load(key, part, true);
      wait();
    }, nextCheck(rule, checkedAt(), Date.now()));
  };
  const open = () => {
    const { value, savedAt } = getEntry(session.state.get().account, key, part);
    if (shouldLoadOnOpen(rule, value !== undefined, savedAt, Date.now())) void load(key, part, true);
    wait();
  };

  if (AppState.currentState !== 'background') open();
  const subscription = AppState.addEventListener('change', state => state === 'active' ? open() : stop());
  return () => {
    stop();
    subscription.remove();
  };
}

export async function reload(...keys: ResourceKey[]): Promise<PortalError | null> {
  await Promise.all(keys.map(key => load(key)));
  const account = session.state.get().account;
  return keys.map(key => getEntry(account, key, '').error).find(error => !!error) ?? null;
}

export function peek<K extends ResourceKey>(key: K): ResourceValues[K] | undefined {
  return getEntry(session.state.get().account, key, '').value;
}

export function clearRecords(account: string): void {
  const prefix = `${account.toUpperCase()}/`;
  removeFolder('cache', folder(account));
  [...entries.keys()].filter(id => id.startsWith(prefix)).forEach(id => publish(id, EMPTY));
}

export function useRecord<K extends ResourceKey>(key: K, part = '', enabled = true): RecordView<ResourceValues[K]> {
  const { account } = useStore(session.state);
  const id = account ? idOf(account, key, part) : '';

  const subscribe = useCallback((listener: () => void) => {
    const group = listeners.get(id) ?? new Set<() => void>();
    group.add(listener);
    listeners.set(id, group);
    return () => { group.delete(listener); };
  }, [id]);
  const snapshot = useCallback(() => getEntry(account, key, part), [account, key, part]);
  const entry = useSyncExternalStore(subscribe, snapshot, snapshot);

  useFocusEffect(useCallback(() => {
    if (!id || !enabled) return;
    return keepFresh(id, key, part);
  }, [id, key, part, enabled]));

  const refresh = useCallback(() => load(key, part), [key, part]);
  return { ...entry, refresh };
}