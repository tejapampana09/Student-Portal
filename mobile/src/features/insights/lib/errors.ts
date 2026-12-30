export type InsightsErrorKind = 'setup' | 'signIn' | 'access' | 'google' | 'offline';

export class InsightsError extends Error {
  readonly kind: InsightsErrorKind;

  constructor(kind: InsightsErrorKind, message: string) {
    super(message);
    this.name = 'InsightsError';
    this.kind = kind;
  }
}

const OFFLINE_CODES = ['7', '-5'];
export const SIGN_IN_ENDED = 'Your Google sign in has expired. Sign in again to see the numbers.';

export function readTokenFailure(code: string | null, message: string): InsightsError {
  if (OFFLINE_CODES.includes(code ?? '') || /network|timed? ?out|offline/i.test(message)) return new InsightsError('offline', 'Could not reach Google. Check your internet connection.');
  return new InsightsError('signIn', SIGN_IN_ENDED);
}