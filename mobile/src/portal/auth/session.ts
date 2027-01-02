import { createStore, type Store } from '@/shared/lib/store';
import type { Credentials, LiveSession, Vault } from '@/storage/vault';
import { ENDPOINTS } from '../http/endpoints';
import { PortalError } from '../http/errors';
import { isExpired } from '../http/html';
import type { PortalRequest, PortalResponse, Send } from '../http/send';

export interface SessionState {
  account: string | null;
  rejected: boolean;
}

export interface SessionDependencies {
  send: Send;
  login: (username: string, password: string) => Promise<string>;
  vault: Vault;
  now?: () => number;
}

export interface SessionRequest extends Omit<PortalRequest, 'sessionId'> {
  retry?: boolean;
}

export interface Session {
  state: Store<SessionState>;
  restore: () => void;
  signIn: (credentials: Credentials) => Promise<void>;
  switchTo: (credentials: Credentials) => void;
  renew: () => Promise<void>;
  prewarm: () => Promise<void>;
  signOut: () => void;
  request: (request: SessionRequest) => Promise<PortalResponse>;
}

const IDLE_LIMIT = 8 * 60 * 1000;
const RENEWAL_PAUSE = 30 * 1000;

export function createSession({ send, login, vault, now = Date.now }: SessionDependencies): Session {
  const state = createStore<SessionState>({ account: null, rejected: false });
  let credentials: Credentials | null = null;
  let live: LiveSession | null = null;
  let renewal: Promise<string> | null = null;
  let failure: { error: PortalError; at: number } | null = null;
  let epoch = 0;

  function activate(next: Credentials | null, session: LiveSession | null) {
    epoch++;
    credentials = next;
    live = session;
    renewal = null;
    failure = null;
    state.set({ account: next?.username ?? null, rejected: false });
  }

  function open(): Promise<string> {
    if (!credentials) return Promise.reject(new PortalError('signedOut'));
    const started = epoch;
    const attempt = login(credentials.username, credentials.password).then(id => {
      if (started !== epoch) throw new PortalError('cancelled');
      live = { id, usedAt: now() };
      failure = null;
      vault.keepSession(live);
      state.set(current => current.rejected ? { ...current, rejected: false } : current);
      return id;
    }).catch((error: unknown) => {
      const known = error instanceof PortalError ? error : new PortalError('server');
      if (started === epoch) {
        failure = { error: known, at: now() };
        if (known.kind === 'credentials') state.set(current => ({ ...current, rejected: true }));
      }
      throw known;
    }).finally(() => {
      if (renewal === attempt) renewal = null;
    });
    renewal = attempt;
    return attempt;
  }

  function replace(stale: string | null): Promise<string> {
    if (live && live.id !== stale) return Promise.resolve(live.id);
    if (renewal) return renewal;
    if (failure && (failure.error.kind === 'credentials' || (failure.error.kind === 'server' && now() - failure.at < RENEWAL_PAUSE))) return Promise.reject(failure.error);
    return open();
  }

  async function deliver(request: SessionRequest, sessionId: string): Promise<PortalResponse> {
    const { retry = true, ...rest } = request;
    try {
      return await send({ ...rest, sessionId });
    } catch (error) {
      if (!retry || !(error instanceof PortalError) || !['offline', 'connection'].includes(error.kind)) throw error;
      return send({ ...rest, sessionId });
    }
  }

  function looksDead(response: PortalResponse, sessionId: string): boolean {
    if (isExpired(response)) return true;
    const unusable = response.status >= 500 || (!response.bytes && response.text.trim() === '');
    if (!unusable) return false;
    const replaced = !!response.sessionId && response.sessionId !== sessionId;
    return replaced || now() - (live?.usedAt ?? 0) > IDLE_LIMIT;
  }

  const request: Session['request'] = async (req) => {
    if (!credentials) throw new PortalError('signedOut');
    const started = epoch;
    const guard = () => {
      if (started !== epoch) throw new PortalError('cancelled');
    };

    // A background renewal may already be replacing the cached session.
    let sessionId = renewal ? await renewal : live?.id ?? await replace(null);
    guard();
    let response = await deliver(req, sessionId);
    guard();

    if (looksDead(response, sessionId)) {
      // Idle time and a blank/error response cannot confirm whether a write landed.
      if (req.retry === false && (response.status >= 500 || !isExpired(response))) {
        throw new PortalError('server');
      }
      sessionId = await replace(sessionId);
      guard();
      response = await deliver(req, sessionId);
      guard();
      if (isExpired(response)) throw new PortalError('expired');
    }

    if (response.status !== 200) throw new PortalError('server');
    if (live?.id === sessionId) {
      live.usedAt = now();
      vault.keepSession(live);
    }
    return response;
  };

  return {
    state,
    restore: () => {
      const saved = vault.read();
      if (saved.credentials) activate(saved.credentials, saved.session);
    },
    signIn: async (next) => {
      const id = await login(next.username, next.password);
      const session = { id, usedAt: now() };
      vault.keepCredentials(next);
      vault.keepSession(session);
      activate(next, session);
    },
    switchTo: (next) => {
      vault.keepCredentials(next);
      vault.keepSession(null);
      activate(next, null);
    },
    renew: async () => {
      await (renewal ?? open());
    },
    prewarm: async () => {
      if (!credentials) return;
      if (live && now() - live.usedAt < IDLE_LIMIT) return;
      try {
        if (!live) {
          await replace(null);
          return;
        }
        await request({ url: ENDPOINTS.report, method: 'POST', body: 'ids=1', retry: false, timeout: 8000 });
      } catch {
        // Background warm-up never interrupts the user.
      }
    },
    signOut: () => {
      vault.clear();
      activate(null, null);
    },
    request,
  };
}