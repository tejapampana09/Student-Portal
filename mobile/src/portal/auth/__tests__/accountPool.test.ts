import type { LiveSession } from '@/storage/vault';
import { PortalError } from '../../http/errors';
import type { PortalRequest, PortalResponse } from '../../http/send';
import { createAccountPool } from '../accountPool';

const LOGIN_PAGE = '<title>SRM AP Student Login</title><input name="txtUserName">';
const REQUEST = { url: 'https://example.test/attendance', method: 'POST' as const, body: 'acode=A123456', retry: false };

function answer(text: string, status = 200): PortalResponse {
  return { status, url: REQUEST.url, text, bytes: null, contentType: 'text/html' };
}

function setup(initial: Record<string, LiveSession> = {}) {
  const saved = new Map<string, LiveSession>(Object.entries(initial));
  const clock = { now: 1000 };
  const store = {
    get: (username: string) => saved.get(username.trim().toUpperCase()) ?? null,
    set: (username: string, session: LiveSession | null) => {
      const key = username.trim().toUpperCase();
      if (!session) saved.delete(key);
      else saved.set(key, session);
    },
  };
  let loginSeq = 0;
  const login = jest.fn(async (username: string) => `${username.toUpperCase()}-fresh-${++loginSeq}`);
  const send = jest.fn(async (request: PortalRequest) =>
    request.sessionId?.includes('fresh') ? answer('{"resultstatus":"1"}') : answer(LOGIN_PAGE)
  );
  const pool = createAccountPool({ send, login, store, now: () => clock.now });
  return { pool, send, login, saved, clock };
}

describe('accountPool', () => {
  it('waits for a pending refresh instead of sending a second request with the stale session', async () => {
    const { pool, send, login, clock } = setup({ TEST: { id: 'old', usedAt: 0 } });
    clock.now += 60 * 60 * 1000;
    const example = { username: 'TEST', password: '' };
    let started!: () => void;
    const refreshing = new Promise<void>(resolve => { started = resolve; });
    let finish!: (id: string) => void;
    login.mockImplementationOnce(() => new Promise(resolve => { finish = resolve; started(); }));
    const refresh = pool.prewarm(example);
    await refreshing;
    const pending = pool.request(example, REQUEST);
    finish('fresh');
    await Promise.all([refresh, pending]);
    // The report itself is read again after expiry. Only the write must be sent once.
    const submissions = send.mock.calls.map(([request]) => request).filter(request => request.url === REQUEST.url);
    expect(submissions.map(request => request.sessionId)).toEqual(['fresh']);
    expect(login).toHaveBeenCalledTimes(1);
  });

  it('does not let a late keep-alive replace a newer session', async () => {
    const { pool, send, saved, clock } = setup({ TEST: { id: 'old', usedAt: 0 } });
    clock.now += 60 * 60 * 1000;
    const example = { username: 'TEST', password: '' };
    let finish!: (response: PortalResponse) => void;
    send.mockImplementationOnce(() => new Promise(resolve => { finish = resolve; }));
    const warming = pool.prewarm(example);
    await pool.request(example, REQUEST);
    finish(answer('<p>Older report</p>'));
    await warming;
    expect(saved.get('TEST')?.id).toBe('TEST-fresh-1');
  });

  it('does not replay a non-retryable request on an ambiguous response', async () => {
    const { pool, send, clock } = setup({ TEST: { id: 'old', usedAt: 0 } });
    clock.now += 60 * 60 * 1000;
    send.mockResolvedValue(answer('', 503));
    await expect(pool.request({ username: 'TEST', password: '' }, REQUEST)).rejects.toMatchObject({ kind: 'server' });
    expect(send).toHaveBeenCalledTimes(1);
  });

  it('reuses a warm cached session with zero extra login calls', async () => {
    const { pool, send, login } = setup({ AP2: { id: 'AP2-fresh-0', usedAt: 1000 } });
    const res = await pool.request({ username: 'ap2', password: 'pw' }, REQUEST);
    expect(res.text).toContain('"resultstatus":"1"');
    expect(send).toHaveBeenCalledTimes(1);
    expect(login).not.toHaveBeenCalled();
  });

  it('auto re-logins once and retries the code when a secondary session expires', async () => {
    const { pool, send, login, saved } = setup({ AP2: { id: 'AP2-old', usedAt: 1000 } });
    const replies = await Promise.all([
      pool.request({ username: 'AP2', password: 'pw' }, REQUEST),
      pool.request({ username: 'AP2', password: 'pw' }, REQUEST),
    ]);
    expect(replies.every(r => r.text.includes('"resultstatus":"1"'))).toBe(true);
    expect(login).toHaveBeenCalledTimes(1);
    expect(send).toHaveBeenCalledTimes(4);
    expect(saved.get('AP2')?.id).toBe('AP2-fresh-1');
  });

  it('keeps sessions isolated across multiple accounts in parallel', async () => {
    const { pool, login } = setup({
      AP2: { id: 'AP2-fresh-0', usedAt: 1000 },
      AP3: { id: 'AP3-old', usedAt: 1000 },
    });
    const [r2, r3] = await Promise.all([
      pool.request({ username: 'AP2', password: 'pw2' }, REQUEST),
      pool.request({ username: 'AP3', password: 'pw3' }, REQUEST),
    ]);
    expect(r2.text).toContain('"resultstatus":"1"');
    expect(r3.text).toContain('"resultstatus":"1"');
    expect(login).toHaveBeenCalledTimes(1);
    expect(login).toHaveBeenCalledWith('AP3', 'pw3');
  });

  it('never blind-retries a code submission when offline', async () => {
    const { pool, send } = setup({ AP2: { id: 'AP2-fresh-0', usedAt: 1000 } });
    send.mockRejectedValue(new PortalError('offline'));
    await expect(pool.request({ username: 'AP2', password: 'pw' }, REQUEST)).rejects.toMatchObject({ kind: 'offline' });
    expect(send).toHaveBeenCalledTimes(1);
  });

  it('skips prewarm for warm sessions and refreshes missing or stale ones', async () => {
    const { pool, login, send, clock } = setup({
      AP2: { id: 'AP2-fresh-0', usedAt: 1000 },
    });
    expect(await pool.prewarm({ username: 'AP2', password: 'pw2' })).toBe(true);
    expect(login).not.toHaveBeenCalled();
    expect(send).not.toHaveBeenCalled();

    expect(await pool.prewarm({ username: 'AP3', password: 'pw3' })).toBe(true);
    expect(login).toHaveBeenCalledTimes(1);
    expect(login).toHaveBeenCalledWith('AP3', 'pw3');

    clock.now += 9 * 60 * 1000;
    expect(await pool.prewarm({ username: 'AP2', password: 'pw2' })).toBe(true);
    expect(send).toHaveBeenCalledTimes(1);
    expect(login).toHaveBeenCalledTimes(1);
  });
});
