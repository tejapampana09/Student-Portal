import type { Credentials, LiveSession } from '@/storage/vault';
import { ENDPOINTS } from '../http/endpoints';
import { PortalError } from '../http/errors';
import { isExpired } from '../http/html';
import type { PortalRequest, PortalResponse, Send } from '../http/send';

export interface AccountSessionStore {
  get: (username: string) => LiveSession | null;
  set: (username: string, session: LiveSession | null) => void;
}

export interface AccountPoolDependencies {
  send: Send;
  login: (username: string, password: string) => Promise<string>;
  store: AccountSessionStore;
  now?: () => number;
  warmWindowMs?: number;
  renewalPauseMs?: number;
}

export interface AccountPoolRequest extends Omit<PortalRequest, 'sessionId'> {
  retry?: boolean;
}

export interface AccountPool {
  request: (credentials: Credentials, request: AccountPoolRequest) => Promise<PortalResponse>;
  prewarm: (credentials: Credentials) => Promise<boolean>;
  prewarmAll: (credentialsList: Credentials[]) => Promise<void>;
  forget: (username: string) => void;
}

export const SESSION_WARM_WINDOW_MS = 8 * 60 * 1000;
const DEFAULT_RENEWAL_PAUSE_MS = 30 * 1000;

function keyFor(username: string): string {
  return username.trim().toUpperCase();
}

export function createAccountPool({
  send,
  login,
  store,
  now = Date.now,
  warmWindowMs = SESSION_WARM_WINDOW_MS,
  renewalPauseMs = DEFAULT_RENEWAL_PAUSE_MS,
}: AccountPoolDependencies): AccountPool {
  const memory = new Map<string, LiveSession>();
  const renewals = new Map<string, Promise<string>>();
  const failures = new Map<string, { error: PortalError; at: number; password: string }>();

  function getCached(username: string): LiveSession | null {
    const key = keyFor(username);
    const inMem = memory.get(key);
    if (inMem) return inMem;
    const saved = store.get(key);
    if (saved) memory.set(key, saved);
    return saved;
  }

  function saveCached(username: string, session: LiveSession | null): void {
    const key = keyFor(username);
    if (!session) memory.delete(key);
    else memory.set(key, session);
    store.set(key, session);
  }

  function open(credentials: Credentials): Promise<string> {
    const key = keyFor(credentials.username);
    const existing = renewals.get(key);
    if (existing) return existing;

    const attempt = login(credentials.username, credentials.password)
      .then(id => {
        const next: LiveSession = { id, usedAt: now() };
        saveCached(key, next);
        failures.delete(key);
        return id;
      })
      .catch((error: unknown) => {
        const known = error instanceof PortalError ? error : new PortalError('server');
        failures.set(key, { error: known, at: now(), password: credentials.password });
        throw known;
      })
      .finally(() => {
        if (renewals.get(key) === attempt) renewals.delete(key);
      });

    renewals.set(key, attempt);
    return attempt;
  }

  function replace(credentials: Credentials, stale: string | null): Promise<string> {
    const key = keyFor(credentials.username);
    const cached = getCached(key);
    if (cached && cached.id !== stale) return Promise.resolve(cached.id);

    const inflight = renewals.get(key);
    if (inflight) return inflight;

    const prevFailure = failures.get(key);
    if (prevFailure && prevFailure.password === credentials.password) {
      if (prevFailure.error.kind === 'credentials') return Promise.reject(prevFailure.error);
      if (prevFailure.error.kind === 'server' && now() - prevFailure.at < renewalPauseMs) {
        return Promise.reject(prevFailure.error);
      }
    }

    return open(credentials);
  }

  async function deliver(request: AccountPoolRequest, sessionId: string): Promise<PortalResponse> {
    const { retry = false, ...rest } = request;
    try {
      return await send({ ...rest, sessionId });
    } catch (error) {
      if (!retry || !(error instanceof PortalError) || !['offline', 'connection'].includes(error.kind)) {
        throw error;
      }
      return send({ ...rest, sessionId });
    }
  }

  function looksDead(response: PortalResponse, sessionId: string, usedAt: number): boolean {
    if (isExpired(response)) return true;
    const unusable = response.status >= 500 || (!response.bytes && response.text.trim() === '');
    if (!unusable) return false;
    const replaced = !!response.sessionId && response.sessionId !== sessionId;
    return replaced || now() - usedAt > warmWindowMs;
  }

  const request: AccountPool['request'] = async (credentials, req) => {
    const key = keyFor(credentials.username);
    const cached = getCached(key);
    const renewal = renewals.get(key);
    let sessionId = renewal ? await renewal : cached?.id ?? await replace(credentials, null);
    const usedAt = cached?.id === sessionId ? cached.usedAt : now();

    let response = await deliver(req, sessionId);

    if (looksDead(response, sessionId, usedAt)) {
      // Never replay a write based only on the age of the cached session.
      if (!req.retry && (response.status >= 500 || !isExpired(response))) {
        throw new PortalError('server');
      }
      sessionId = await replace(credentials, sessionId);
      response = await deliver(req, sessionId);
      if (isExpired(response)) throw new PortalError('expired');
    }

    if (response.status !== 200) throw new PortalError('server');
    // A slow keep-alive may finish after another request renewed this account.
    if (memory.get(key)?.id === sessionId) saveCached(key, { id: sessionId, usedAt: now() });
    return response;
  };

  const prewarm: AccountPool['prewarm'] = async credentials => {
    const key = keyFor(credentials.username);
    const cached = getCached(key);
    if (cached && now() - cached.usedAt < warmWindowMs) return true;

    try {
      if (!cached) {
        await replace(credentials, null);
        return true;
      }
      // Lightweight keep-alive ping verifies cached JSESSIONID and extends Tomcat idle timer.
      await request(credentials, {
        url: ENDPOINTS.report,
        method: 'POST',
        body: 'ids=1',
        timeout: 8000,
        retry: false,
      });
      return true;
    } catch {
      return false;
    }
  };

  return {
    request,
    prewarm,
    prewarmAll: async list => {
      await Promise.allSettled(list.map(prewarm));
    },
    forget: username => {
      const key = keyFor(username);
      saveCached(key, null);
      failures.delete(key);
    },
  };
}
