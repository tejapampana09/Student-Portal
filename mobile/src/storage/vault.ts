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

const KEYS = { username: 'username', password: 'password', session: 'sessionId', sessionTime: 'sessionTime', accounts: 'saved_accounts' };
const options = { keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY };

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
  return keepAccounts(getSavedAccounts().filter(item => !sameAccount(item.username, username)));
}