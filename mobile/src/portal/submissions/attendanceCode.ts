import type { Credentials } from '@/storage/vault';
import { login } from '../auth/login';
import { post } from '../client';
import { ENDPOINTS } from '../http/endpoints';
import { PortalError } from '../http/errors';
import { encodeForm } from '../http/form';
import { clean, isExpired, parseReply, plain } from '../http/html';
import { send } from '../http/send';

export type CodeOutcome = { status: 'captured' | 'already' | 'wrong' | 'refused' | 'unreadable'; message: string };

export function readCodeReply(text: string): CodeOutcome {
  const reply = parseReply(text);
  if (!reply) return { status: 'unreadable', message: "The college site sent an answer the app could not read. Check today's list below before trying again." };
  const reason = plain(clean(typeof reply.result === 'string' ? reply.result : ''));
  if (String(reply.resultstatus ?? '').trim() === '1') return { status: 'captured', message: 'Attendance captured.' };
  if (/attendance (?:was |is )?captured al/i.test(reason)) return { status: 'already', message: 'Your attendance was already captured.' };
  if (/wrong attendance/i.test(reason)) return { status: 'wrong', message: 'Wrong attendance code.' };
  return { status: 'refused', message: reason || 'The college site refused this code and gave no reason.' };
}

export async function submitAttendanceCode(code: string): Promise<CodeOutcome> {
  return readCodeReply(await post(ENDPOINTS.attendanceCode, { acode: code, dynamiclatdata: 0, dynamiclonxdata: 0, ids: 1 }, { retry: false }));
}

export async function submitAttendanceCodeForAccount(credentials: Credentials, code: string): Promise<CodeOutcome> {
  const sessionId = await login(credentials.username, credentials.password);
  const response = await send({
    url: ENDPOINTS.attendanceCode,
    method: 'POST',
    sessionId,
    body: encodeForm({ acode: code, dynamiclatdata: 0, dynamiclonxdata: 0, ids: 1 }),
  });
  if (isExpired(response)) return { status: 'refused', message: 'Session expired. Try again.' };
  if (response.status !== 200) throw new PortalError('server');
  return readCodeReply(response.text);
}