import { getAccountSession, keepAccountSession, vault } from '@/storage/vault';
import { createAccountPool } from './auth/accountPool';
import { login } from './auth/login';
import { createSession, type SessionRequest } from './auth/session';
import { ENDPOINTS } from './http/endpoints';
import { encodeForm } from './http/form';
import { send } from './http/send';

export const session = createSession({ send, login, vault });
session.restore();

export const accountPool = createAccountPool({
  send,
  login,
  store: { get: getAccountSession, set: keepAccountSession },
});

export async function post(url: string, fields: Record<string, string | number>, options: Pick<SessionRequest, 'retry' | 'timeout'> = {}): Promise<string> {
  const response = await session.request({ url, method: 'POST', body: encodeForm(fields), ...options });
  return response.text;
}

export function report(ids: number, fields: Record<string, string | number> = {}): Promise<string> {
  return post(ENDPOINTS.report, { ids, ...fields });
}