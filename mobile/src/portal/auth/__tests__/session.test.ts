import type { Credentials, LiveSession } from '@/storage/vault';
import { PortalError } from '../../http/errors';
import type { PortalRequest, PortalResponse } from '../../http/send';
import { createSession } from '../session';

const LOGIN_PAGE = '<title>SRM AP Student Login</title><input name="txtUserName">';
const REQUEST = { url: 'https://example.test/report', method: 'POST' as const, body: 'ids=3' };

function answer(text: string, status = 200): PortalResponse {
  return { status, url: REQUEST.url, text, bytes: null, contentType: 'text/html' };
}

function setup(live: LiveSession | null = { id: 'old', usedAt: 0 }) {
  const saved: { credentials: Credentials | null; session: LiveSession | null } = { credentials: { username: 'AP00000000000', password: 'secret' }, session: live };
  const clock = { now: 1000 };
  const vault = {
    read: () => saved,
    keepCredentials: (credentials: Credentials) => { saved.credentials = credentials; },
    keepSession: (session: LiveSession | null) => { saved.session = session; },
    clear: () => { saved.credentials = null; saved.session = null; }
  };
  const send = jest.fn(async (request: PortalRequest) => request.sessionId === 'fresh' ? answer('<p>data</p>') : answer(LOGIN_PAGE));
  const login = jest.fn(async () => 'fresh');
  const session = createSession({ send, login, vault, now: () => clock.now });
  session.restore();
  return { session, send, login, saved, clock };
}

describe('session', () => {
  it('waits for a renewal already in progress before sending', async () => {
    const { session, login, send } = setup();
    const renewal = session.renew();
    const pending = session.request({ ...REQUEST, retry: false });
    await Promise.all([renewal, pending]);
    expect(login).toHaveBeenCalledTimes(1);
    expect(send.mock.calls.map(([request]) => request.sessionId)).toEqual(['fresh']);
  });

  it('does not replay a non-retryable request after an ambiguous server error', async () => {
    const { session, send, clock } = setup();
    clock.now += 60 * 60 * 1000;
    send.mockResolvedValue(answer('', 503));
    await expect(session.request({ ...REQUEST, retry: false })).rejects.toMatchObject({ kind: 'server' });
    expect(send).toHaveBeenCalledTimes(1);
  });

  it('uses the saved session without signing in again', async () => {
    const { session, send, login } = setup({ id: 'fresh', usedAt: 0 });
    await session.request(REQUEST);
    expect(send).toHaveBeenCalledTimes(1);
    expect(login).not.toHaveBeenCalled();
  });

  it('signs in once for many expired requests and repeats each of them', async () => {
    const { session, login, send, saved } = setup();
    const replies = await Promise.all([session.request(REQUEST), session.request(REQUEST), session.request(REQUEST)]);
    expect(replies.every(reply => reply.text === '<p>data</p>')).toBe(true);
    expect(login).toHaveBeenCalledTimes(1);
    expect(send).toHaveBeenCalledTimes(6);
    expect(saved.session?.id).toBe('fresh');
  });

  it('sends the same attendance code again after an expired session', async () => {
    const { session, send } = setup();
    await session.request({ ...REQUEST, body: 'acode=ABC1234', retry: false });
    expect(send.mock.calls.map(([request]) => request.body)).toEqual(['acode=ABC1234', 'acode=ABC1234']);
  });

  it('does not repeat a code when the connection drops', async () => {
    const { session, send } = setup({ id: 'fresh', usedAt: 0 });
    send.mockRejectedValue(new PortalError('offline'));
    await expect(session.request({ ...REQUEST, retry: false })).rejects.toMatchObject({ kind: 'offline' });
    expect(send).toHaveBeenCalledTimes(1);
  });

  it('keeps the saved login when the college site rejects it', async () => {
    const { session, login, saved } = setup();
    login.mockRejectedValue(new PortalError('credentials'));
    await expect(session.request(REQUEST)).rejects.toMatchObject({ kind: 'credentials' });
    await expect(session.request(REQUEST)).rejects.toMatchObject({ kind: 'credentials' });
    expect(login).toHaveBeenCalledTimes(1);
    expect(session.state.get()).toEqual({ account: 'AP00000000000', rejected: true });
    expect(saved.credentials?.password).toBe('secret');
  });

  it('stays signed in without internet and recovers on the next request', async () => {
    const { session, login } = setup(null);
    login.mockRejectedValueOnce(new PortalError('offline'));
    await expect(session.request(REQUEST)).rejects.toMatchObject({ kind: 'offline' });
    expect(session.state.get()).toEqual({ account: 'AP00000000000', rejected: false });
    await expect(session.request(REQUEST)).resolves.toMatchObject({ text: '<p>data</p>' });
  });

  it('renews after an empty answer only when the session has been idle', async () => {
    const { session, send, login, clock } = setup({ id: 'old', usedAt: 1000 });
    send.mockImplementation(async request => request.sessionId === 'fresh' ? answer('<p>data</p>') : answer(''));
    await session.request(REQUEST);
    expect(login).not.toHaveBeenCalled();
    clock.now += 60 * 60 * 1000;
    await session.request(REQUEST);
    expect(login).toHaveBeenCalledTimes(1);
  });

  it('drops answers that arrive after signing out', async () => {
    const { session, send } = setup({ id: 'fresh', usedAt: 0 });
    let release: (response: PortalResponse) => void = () => undefined;
    send.mockImplementation(() => new Promise(resolve => { release = resolve; }));
    const pending = session.request(REQUEST);
    session.signOut();
    release(answer('<p>data</p>'));
    await expect(pending).rejects.toMatchObject({ kind: 'cancelled' });
  });
});