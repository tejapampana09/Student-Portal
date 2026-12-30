import { parse } from 'node-html-parser';
import { ENDPOINTS } from '../http/endpoints';
import { PortalError } from '../http/errors';
import { encodeForm } from '../http/form';
import { parseReply, plain, textOf } from '../http/html';
import { send } from '../http/send';
import { openGuestSession } from './login';

const ATTEMPTS = 2;
const RULES: [RegExp, string][] = [
  [/^.{8,16}$/, 'Between 8 and 16 characters'],
  [/[A-Z]/, 'One uppercase letter'],
  [/[a-z]/, 'One lowercase letter'],
  [/[0-9]/, 'One number'],
  [/[@$!%*?&]/, 'One special character (@$!%*?&)']
];

let resetSession: string | undefined;

export function checkPassword(password: string): { message: string; valid: boolean }[] {
  return RULES.map(([pattern, message]) => ({ message, valid: pattern.test(password) }));
}

export async function requestOtp(username: string): Promise<void> {
  for (let attempt = 0; attempt < ATTEMPTS; attempt++) {
    const guest = await openGuestSession(ENDPOINTS.home);
    if (!guest.captcha) continue;
    const response = await send({ url: ENDPOINTS.passwordOtp, method: 'POST', sessionId: guest.sessionId, body: encodeForm({ ccode: guest.captcha, txtUserName: username, txtAuthKey: '' }) });
    const title = textOf(parse(response.text).querySelector('title'));
    if (title.includes('Password Reset')) {
      resetSession = response.sessionId ?? guest.sessionId;
      return;
    }
    if (title.includes('Student Login')) throw new PortalError('server', 'The college site did not send an OTP. You may have reached its limit for today.');
  }
  throw new PortalError('server', 'The college site did not send an OTP. Try again.');
}

export async function changePassword(username: string, otp: string, password: string): Promise<void> {
  const response = await send({ url: ENDPOINTS.passwordChange, method: 'POST', sessionId: resetSession, body: encodeForm({ cpassword: password, ids: 1, txtUserName: username, passwordotp: otp }) });
  if (response.status !== 200) throw new PortalError('server');
  const reply = parseReply(response.text);
  if (String(reply?.resultstatus ?? '').trim() === '1') return;
  throw new PortalError('server', plain(typeof reply?.result === 'string' ? reply.result : '') || 'The OTP did not match.');
}