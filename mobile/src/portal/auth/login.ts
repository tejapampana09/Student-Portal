import { solveCaptcha } from '../captcha/solve';
import { ENDPOINTS } from '../http/endpoints';
import { PortalError } from '../http/errors';
import { encodeForm } from '../http/form';
import { isLoginPage, plain } from '../http/html';
import { send as defaultSend, type Send } from '../http/send';

type Solve = (image: Uint8Array) => Promise<string | null>;
type LoginResult = 'success' | 'credentials' | 'captcha' | 'unknown';

const ATTEMPTS = 3;
const WRONG = '(?:invalid|incorrect|wrong|mismatch|not match)';
const CODE = '(?:captcha|verification|security code)';
const CAPTCHA_REJECTED = new RegExp(`${WRONG}[^.!]{0,30}${CODE}|${CODE}[^.!]{0,30}${WRONG}`, 'i');

export async function openGuestSession(url: string, send: Send = defaultSend, solve: Solve = solveCaptcha): Promise<{ sessionId: string; captcha: string | null }> {
  const page = await send({ url });
  if (page.status !== 200 || !page.sessionId) throw new PortalError('server');
  const image = await send({ url: ENDPOINTS.captcha, sessionId: page.sessionId, binary: true });
  if (image.status !== 200 || !image.bytes) throw new PortalError('server');
  return { sessionId: image.sessionId ?? page.sessionId, captcha: await solve(image.bytes) };
}

export function readLoginResult(html: string): LoginResult {
  if (!isLoginPage(html) && /<h2[^>]*>[\s\S]*?<\/h2>/i.test(html)) return 'success';
  const visible = plain(html.replace(/<(script|style)[\s\S]*?<\/\1>/gi, ' ').replace(/<!--[\s\S]*?-->/g, ' '));
  if (CAPTCHA_REJECTED.test(visible)) return 'captcha';
  return /invalid|incorrect/i.test(visible) ? 'credentials' : 'unknown';
}

export async function login(username: string, password: string, send: Send = defaultSend, solve: Solve = solveCaptcha): Promise<string> {
  let last = '';
  for (let attempt = 0; attempt < ATTEMPTS; attempt++) {
    const guest = await openGuestSession(ENDPOINTS.loginPage, send, solve);
    if (!guest.captcha) continue;
    const response = await send({ url: ENDPOINTS.login, method: 'POST', sessionId: guest.sessionId, body: encodeForm({ txtUserName: username, txtAuthKey: password, ccode: guest.captcha }) });
    if (response.status !== 200) throw new PortalError('server');
    const result = readLoginResult(response.text);
    if (result === 'success') return response.sessionId ?? guest.sessionId;
    if (result === 'credentials') throw new PortalError('credentials');
    last = result === 'unknown' ? response.text : '';
  }
  if (/invalid|incorrect/i.test(last)) throw new PortalError('credentials');
  throw new PortalError('server', 'The college site did not accept the sign in. Check your details and try again.');
}