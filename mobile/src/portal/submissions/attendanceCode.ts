import type { Credentials } from '@/storage/vault';
import { accountPool, post, session } from '../client';
import { ENDPOINTS } from '../http/endpoints';
import { encodeForm } from '../http/form';
import { clean, parseReply, plain } from '../http/html';

const CODE_SUBMIT_TIMEOUT_MS = 12_000;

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

export function prewarmAttendanceSessions(secondaryAccounts: Credentials[]): void {
  void session.prewarm();
  if (secondaryAccounts.length > 0) {
    void accountPool.prewarmAll(secondaryAccounts);
  }
}

export async function submitAttendanceCode(code: string): Promise<CodeOutcome> {
  return readCodeReply(
    await post(
      ENDPOINTS.attendanceCode,
      { acode: code, dynamiclatdata: 0, dynamiclonxdata: 0, ids: 1 },
      { retry: false, timeout: CODE_SUBMIT_TIMEOUT_MS }
    )
  );
}

export async function submitAttendanceCodeForAccount(credentials: Credentials, code: string): Promise<CodeOutcome> {
  const response = await accountPool.request(credentials, {
    url: ENDPOINTS.attendanceCode,
    method: 'POST',
    body: encodeForm({ acode: code, dynamiclatdata: 0, dynamiclonxdata: 0, ids: 1 }),
    retry: false,
    timeout: CODE_SUBMIT_TIMEOUT_MS,
  });
  return readCodeReply(response.text);
}