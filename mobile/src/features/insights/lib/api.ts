import { fetch } from 'expo/fetch';
import { InsightsError, SIGN_IN_ENDED } from './errors';
import { getAccessToken, PROPERTY_ID } from './google';
import { overviewRequests, pageRequests, readOverview, readTrend, type Overview, type Point, type Query, type RawReport } from './report';

const TIMEOUT = 20000;

interface GoogleFailure {
  error?: { message?: string; details?: { reason?: string }[] };
}

async function call(token: string, requests: object[]): Promise<{ status: number; body: unknown }> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT);
  try {
    const response = await fetch(`https://analyticsdata.googleapis.com/v1beta/properties/${PROPERTY_ID}:batchRunReports`, { method: 'POST', headers: { 'Authorization': `Bearer ${token}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ requests }), credentials: 'omit', signal: controller.signal });
    const text = await response.text();
    return { status: response.status, body: text ? JSON.parse(text) : null };
  } catch {
    throw new InsightsError('offline', 'Could not reach Google Analytics. Check your internet connection.');
  } finally {
    clearTimeout(timer);
  }
}

export function readFailure(status: number, body: unknown): InsightsError {
  const failure = (body as GoogleFailure | null)?.error;
  const reasons = failure?.details?.map(detail => detail.reason) ?? [];
  if (reasons.includes('SERVICE_DISABLED')) return new InsightsError('setup', 'Turn on the Google Analytics Data API in Google Cloud, wait a few minutes and try again.');
  if (reasons.includes('ACCESS_TOKEN_SCOPE_INSUFFICIENT')) return new InsightsError('access', 'Google Analytics permission was not given. Connect again and allow it.');
  if (status === 401) return new InsightsError('signIn', SIGN_IN_ENDED);
  if (status === 403) return new InsightsError('access', 'This Google account has no access to the analytics of this app.');
  if (status === 429) return new InsightsError('google', 'Google Analytics has had too many requests. Try again in an hour.');
  return new InsightsError('google', failure?.message ?? 'Google Analytics did not answer properly. Try again.');
}

async function run(requests: object[]): Promise<RawReport[]> {
  const token = await getAccessToken();
  let result = await call(token, requests);
  if (result.status === 401) result = await call(await getAccessToken(token), requests);
  if (result.status !== 200) throw readFailure(result.status, result.body);
  return (result.body as { reports?: RawReport[] } | null)?.reports ?? [];
}

export async function loadOverview(query: Query): Promise<Overview> {
  return readOverview(await run(overviewRequests(query)), query);
}

export async function loadPageTrend(query: Query, page: string): Promise<Point[]> {
  return readTrend((await run(pageRequests(query, page)))[0], query);
}