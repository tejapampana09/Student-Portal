import * as SecureStore from 'expo-secure-store';
import { MAX_SAVED_ACCOUNTS } from '@/shared/config/app';

export interface Credentials {
  username: string;
  password: string;
}

export interface SavedAccount extends Credentials {
  studentName?: string;
}

export interface LiveSession {
  id: string;
  usedAt: number;
}

export interface Vault {
  read: () => { credentials: Credentials | null; session: LiveSession | null };
  keepCredentials: (credentials: Credentials) => void;
  keepSession: (session: LiveSession | null) => void;
  clear: () => void;
}

const KEYS = {
  username: 'username',
  password: 'password',
  session: 'sessionId',
  sessionTime: 'sessionTime',
  accounts: 'saved_accounts',
  accountSessions: 'saved_account_sessions',
};
const options = { keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY };

function normalizeAccount(username: string): string {
  return username.trim().toUpperCase();
}

function readSessionMap(): Record<string, LiveSession> {
  try {
    const parsed: unknown = JSON.parse(read(KEYS.accountSessions) || '{}');
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
    return parsed as Record<string, LiveSession>;
  } catch {
    return {};
  }
}

function writeSessionMap(map: Record<string, LiveSession>): void {
  write(KEYS.accountSessions, JSON.stringify(map));
}

export function getAccountSession(username: string): LiveSession | null {
  const entry = readSessionMap()[normalizeAccount(username)];
  if (!entry || typeof entry.id !== 'string' || !entry.id) return null;
  return { id: entry.id, usedAt: Number(entry.usedAt) || 0 };
}

export function keepAccountSession(username: string, session: LiveSession | null): void {
  const key = normalizeAccount(username);
  if (!key) return;
  const map = readSessionMap();
  if (!session) {
    if (!(key in map)) return;
    delete map[key];
  } else {
    map[key] = { id: session.id, usedAt: session.usedAt };
  }
  const keys = Object.keys(map);
  if (keys.length > MAX_SAVED_ACCOUNTS) {
    keys.sort((a, b) => (map[b]?.usedAt ?? 0) - (map[a]?.usedAt ?? 0));
    for (const extra of keys.slice(MAX_SAVED_ACCOUNTS)) delete map[extra];
  }
  writeSessionMap(map);
}

export function removeAccountSession(username: string): void {
  keepAccountSession(username, null);
}

function read(key: string): string | null {
  try {
    return SecureStore.getItem(key);
  } catch {
    return null;
  }
}

function write(key: string, value: string): void {
  try {
    SecureStore.setItem(key, value, options);
  } catch {
    remove(key);
  }
}

function remove(key: string): void {
  SecureStore.deleteItemAsync(key).catch(() => undefined);
}

export const vault: Vault = {
  read: () => {
    const username = read(KEYS.username);
    const password = read(KEYS.password);
    const id = read(KEYS.session);
    return { credentials: username && password ? { username, password } : null, session: id ? { id, usedAt: Number(read(KEYS.sessionTime)) || 0 } : null };
  },
  keepCredentials: ({ username, password }) => {
    write(KEYS.username, username);
    write(KEYS.password, password);
  },
  keepSession: (session) => {
    if (!session) {
      write(KEYS.session, '');
      return;
    }
    write(KEYS.session, session.id);
    write(KEYS.sessionTime, String(session.usedAt));
  },
  clear: () => [KEYS.username, KEYS.password, KEYS.session, KEYS.sessionTime].forEach(key => write(key, ''))
};

export function sameAccount(a: string, b: string): boolean {
  return a.trim().toUpperCase() === b.trim().toUpperCase();
}

export function getSavedAccounts(): SavedAccount[] {
  try {
    const parsed: unknown = JSON.parse(read(KEYS.accounts) || '[]');
    return Array.isArray(parsed) ? parsed.filter(item => item?.username && item?.password) : [];
  } catch {
    return [];
  }
}

function keepAccounts(accounts: SavedAccount[]): SavedAccount[] {
  write(KEYS.accounts, JSON.stringify(accounts));
  return accounts;
}

export function saveAccount(account: SavedAccount): SavedAccount[] {
  const existing = getSavedAccounts();
  const previous = existing.find(item => sameAccount(item.username, account.username));
  const others = existing.filter(item => !sameAccount(item.username, account.username));
  return keepAccounts([{ ...account, studentName: account.studentName ?? previous?.studentName }, ...others].slice(0, MAX_SAVED_ACCOUNTS));
}

export function nameAccount(username: string, studentName: string): void {
  const accounts = getSavedAccounts();
  const target = accounts.find(item => sameAccount(item.username, username));
  if (!target || target.studentName === studentName) return;
  keepAccounts(accounts.map(item => item === target ? { ...item, studentName } : item));
}

export function removeAccount(username: string): SavedAccount[] {
  removeAccountSession(username);
  return keepAccounts(getSavedAccounts().filter(item => !sameAccount(item.username, username)));
}