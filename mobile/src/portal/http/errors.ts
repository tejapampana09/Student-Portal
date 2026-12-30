export type PortalErrorKind = 'offline' | 'certificate' | 'connection' | 'timeout' | 'server' | 'format' | 'expired' | 'credentials' | 'signedOut' | 'cancelled';

const messages: Record<PortalErrorKind, string> = {
  offline: 'No internet connection. Check it and try again.',
  certificate: 'This phone could not verify the security certificate of the college site. Check the date and time on the phone.',
  connection: 'Could not connect to the college site. Try again.',
  timeout: 'The college site took too long to answer. Try again.',
  server: 'The college site is not responding properly right now. Try again later.',
  format: 'The college site sent a page the app could not read.',
  expired: 'The college site ended the session. Try again.',
  credentials: 'The college site rejected your registration number or password.',
  signedOut: 'Sign in to continue.',
  cancelled: 'The request was cancelled.'
};

export class PortalError extends Error {
  readonly kind: PortalErrorKind;

  constructor(kind: PortalErrorKind, message: string = messages[kind]) {
    super(message);
    this.name = 'PortalError';
    this.kind = kind;
  }
}

const OFFLINE = /unable to resolve host|unknownhost|no address associated|network is unreachable|enetunreach|appears to be offline|not connected to the internet|hostname could not be found/i;
const CERTIFICATE = /certpath|certificate|trust anchor|sslhandshake|sslpeerunverified|ssl error/i;
const TIMEOUT = /timeout|timed out/i;

export function readNetworkFailure(error: unknown): PortalError {
  const reason = (error instanceof Error ? error.message : String(error)).replace(/^(?:fetch failed: )?(?:Call to function '[^']*' has been rejected\.\s*)?(?:\S*\s*Caused by: )?/i, '').replace(/\s+/g, ' ').trim();
  if (OFFLINE.test(reason)) return new PortalError('offline');
  if (CERTIFICATE.test(reason)) return new PortalError('certificate');
  if (TIMEOUT.test(reason)) return new PortalError('timeout');
  return new PortalError('connection', reason ? `Could not connect to the college site: ${reason.slice(0, 160)}` : undefined);
}

export function toPortalError(error: unknown): PortalError {
  return error instanceof PortalError ? error : new PortalError('format');
}