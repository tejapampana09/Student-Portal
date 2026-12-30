import { fetch } from 'expo/fetch';
import { ENDPOINTS, ORIGIN } from './endpoints';
import { PortalError, readNetworkFailure } from './errors';

export interface PortalRequest {
  url: string;
  method?: 'GET' | 'POST';
  body?: string;
  sessionId?: string;
  binary?: boolean;
  timeout?: number;
}

export interface PortalResponse {
  status: number;
  url: string;
  text: string;
  bytes: Uint8Array | null;
  contentType: string;
  sessionId?: string;
}

export type Send = (request: PortalRequest) => Promise<PortalResponse>;

const DEFAULT_TIMEOUT = 20000;
const MAX_REDIRECTS = 5;
const REDIRECTS = new Set([301, 302, 303, 307, 308]);
const USER_AGENT = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/146.0.0.0 Safari/537.36';

export function readSessionId(header: string | null): string | undefined {
  return header?.match(/JSESSIONID=([^;,\s]+)/i)?.[1];
}

export function resolveRedirect(location: string, from: string): string {
  const target = new URL(location, from).toString().replace(/^http:/i, 'https:').replace(/^(https:\/\/[^/:]+):(?:80|443)(?=\/|$)/i, '$1');
  if (target !== ORIGIN && !target.startsWith(`${ORIGIN}/`)) throw new PortalError('server');
  return target;
}

function buildHeaders(request: PortalRequest, sessionId?: string): Record<string, string> {
  const headers: Record<string, string> = { 'User-Agent': USER_AGENT, 'Accept': request.binary ? 'image/*,*/*;q=0.8' : 'text/html, */*; q=0.01', 'Accept-Language': 'en-GB,en;q=0.5', 'Referer': sessionId ? ENDPOINTS.dashboard : ENDPOINTS.loginPage };
  if (request.method === 'POST') {
    headers['Content-Type'] = 'application/x-www-form-urlencoded; charset=UTF-8';
    headers['Origin'] = ORIGIN;
    headers['X-Requested-With'] = 'XMLHttpRequest';
  }
  if (sessionId) headers['Cookie'] = `JSESSIONID=${sessionId}`;
  return headers;
}

async function follow(request: PortalRequest, signal: AbortSignal): Promise<PortalResponse> {
  let current = request;
  let cookie = request.sessionId;
  let issued: string | undefined;

  for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
    const response = await fetch(current.url, { method: current.method ?? 'GET', headers: buildHeaders(current, cookie), body: current.method === 'POST' ? current.body ?? '' : undefined, credentials: 'omit', redirect: 'manual', signal });
    const received = readSessionId(response.headers.get('set-cookie'));
    if (received) {
      issued = received;
      cookie = received;
    }

    const location = response.headers.get('location');
    if (REDIRECTS.has(response.status) && location) {
      const next = resolveRedirect(location, current.url);
      current = response.status >= 307 ? { ...current, url: next } : { ...current, url: next, method: 'GET', body: undefined };
      continue;
    }

    const contentType = (response.headers.get('content-type') ?? '').toLowerCase();
    const binary = !!request.binary && !contentType.includes('html');
    const bytes = binary ? new Uint8Array(await response.arrayBuffer()) : null;
    const text = binary ? '' : await response.text();
    return { status: response.status, url: current.url, text, bytes, contentType, sessionId: issued };
  }

  throw new PortalError('server');
}

export const send: Send = async (request) => {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), request.timeout ?? DEFAULT_TIMEOUT);
  try {
    return await follow(request, controller.signal);
  } catch (error) {
    if (controller.signal.aborted) throw new PortalError('timeout');
    throw error instanceof PortalError ? error : readNetworkFailure(error);
  } finally {
    clearTimeout(timer);
  }
};