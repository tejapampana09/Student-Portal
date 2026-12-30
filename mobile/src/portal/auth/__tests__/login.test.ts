import { ENDPOINTS } from '../../http/endpoints';
import type { PortalRequest, PortalResponse } from '../../http/send';
import { readSessionId, resolveRedirect } from '../../http/send';
import { login, readLoginResult } from '../login';

const LOGIN_PAGE = '<title>SRM AP Student Login</title><input name="txtUserName"><script>var m = "Invalid captcha";</script>';
const HOME = '<h2>Welcome</h2>';

function portal(replies: string[]) {
  return jest.fn(async (request: PortalRequest): Promise<PortalResponse> => {
    const base = { status: 200, url: request.url, text: '', bytes: null, contentType: 'text/html' };
    if (request.url === ENDPOINTS.captcha) return { ...base, bytes: new Uint8Array([1]) };
    if (request.method === 'POST') return { ...base, text: replies.shift() ?? LOGIN_PAGE };
    return { ...base, text: LOGIN_PAGE, sessionId: 'guest' };
  });
}

describe('login', () => {
  it('reads the four kinds of answers', () => {
    expect(readLoginResult(HOME)).toBe('success');
    expect(readLoginResult(`${LOGIN_PAGE}<p>Invalid Captcha</p>`)).toBe('captcha');
    expect(readLoginResult(`${LOGIN_PAGE}<p>Invalid user name or password</p>`)).toBe('credentials');
    expect(readLoginResult(LOGIN_PAGE)).toBe('unknown');
  });

  it('tries again after a misread captcha', async () => {
    const send = portal([`${LOGIN_PAGE}<p>Invalid Captcha</p>`, HOME]);
    await expect(login('AP00000000000', 'a+b&c', send, async () => 'ABCDE')).resolves.toBe('guest');
    const posts = send.mock.calls.map(([request]) => request).filter(request => request.method === 'POST');
    expect(posts).toHaveLength(2);
    expect(posts[0].body).toContain('txtAuthKey=a%2Bb%26c');
  });

  it('stops at once when the password is wrong', async () => {
    const send = portal([`${LOGIN_PAGE}<p>Invalid user name or password</p>`]);
    await expect(login('AP00000000000', 'x', send, async () => 'ABCDE')).rejects.toMatchObject({ kind: 'credentials' });
    expect(send).toHaveBeenCalledTimes(3);
  });
});

describe('http', () => {
  it('reads the session cookie', () => {
    expect(readSessionId('JSESSIONID=ABC123; Path=/srmapstudentcorner; HttpOnly')).toBe('ABC123');
    expect(readSessionId(null)).toBeUndefined();
  });

  it('only follows redirects to the college site', () => {
    const from = ENDPOINTS.loginPage;
    expect(resolveRedirect('/a', from)).toBe('https://student.srmap.edu.in/a');
    expect(resolveRedirect('http://student.srmap.edu.in:80/a', from)).toBe('https://student.srmap.edu.in/a');
    expect(() => resolveRedirect('https://student.srmap.edu.in.evil.test/a', from)).toThrow();
  });
});