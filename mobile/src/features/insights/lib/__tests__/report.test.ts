import { readFailure } from '../api';
import { formatPeriod, presetRange } from '../dates';
import { readTokenFailure } from '../errors';
import { isOwner } from '../owner';
import { overviewRequests, pageLabel, periodsBetween, readOverview, readTrend, type RawReport } from '../report';

jest.mock('../google', () => ({ PROPERTY_ID: '1', getAccessToken: jest.fn() }));

const QUERY = { from: '2026-12-27', to: '2026-12-29', grouping: 'day' as const };
const row = (dimension: string | null, ...metrics: number[]) => ({ dimensionValues: dimension === null ? [] : [{ value: dimension }], metricValues: metrics.map(value => ({ value: String(value) })) });

describe('insights', () => {
  it('asks Google for five reports, the most one call allows', () => {
    expect(overviewRequests(QUERY)).toHaveLength(5);
  });

  it('fills days without any use with zero', () => {
    const report: RawReport = { rows: [row('20261229', 5, 1, 20), row('20261227', 3, 2, 9)] };
    expect(readTrend(report, QUERY)).toEqual([{ period: '2026-12-27', users: 3, newUsers: 2, views: 9 }, { period: '2026-12-28', users: 0, newUsers: 0, views: 0 }, { period: '2026-12-29', users: 5, newUsers: 1, views: 20 }]);
  });

  it('groups by month across a year end', () => {
    expect(periodsBetween({ from: '2026-11-30', to: '2027-01-01', grouping: 'month' })).toEqual(['2026-11', '2026-12', '2027-01']);
  });

  it('reads the whole overview', () => {
    const reports: RawReport[] = [{ rows: [row(null, 4, 1)] }, { rows: [row(null, 250)] }, { rows: [row(null, 30, 6, 90)] }, { rows: [], metadata: { timeZone: 'Asia/Kolkata' } }, { rows: [row('(not set)', 99, 9), row('/submit-code', 60, 25), row('old_page', 3, 2)] }];
    const overview = readOverview(reports, QUERY);
    expect(overview).toMatchObject({ todayUsers: 4, todayNewUsers: 1, allUsers: 250, range: { users: 30, newUsers: 6, views: 90 }, timeZone: 'Asia/Kolkata' });
    expect(overview.pages.map(page => page.label)).toEqual(['Capture', 'Old page']);
  });

  it('shows zero when Google has no data yet', () => {
    expect(readOverview([{}, {}, {}, {}, {}], QUERY)).toMatchObject({ todayUsers: 0, allUsers: 0, pages: [] });
    expect(pageLabel('/privacy')).toBe('Privacy');
  });

  it('explains why Google refused', () => {
    expect(readFailure(403, { error: { details: [{ reason: 'SERVICE_DISABLED' }] } }).kind).toBe('setup');
    expect(readFailure(403, { error: { message: 'User does not have sufficient permissions' } }).kind).toBe('access');
    expect(readFailure(401, null).kind).toBe('signIn');
  });

  it('asks for a new sign in only when Google ended the old one', () => {
    expect(readTokenFailure('-10', 'Unknown error in google sign in.').kind).toBe('signIn');
    expect(readTokenFailure('getTokens', 'NeedRemoteConsent').kind).toBe('signIn');
    expect(readTokenFailure('7', '').kind).toBe('offline');
    expect(readTokenFailure('getTokens', 'NetworkError').kind).toBe('offline');
  });

  it('works out the ranges', () => {
    expect(presetRange('7', new Date(2026, 11, 29))).toEqual({ from: '2026-12-23', to: '2026-12-29' });
    expect(presetRange('year', new Date(2026, 11, 29)).from).toBe('2026-01-01');
    expect(formatPeriod('2026-12')).toBe('Dec 2026');
  });

  it('hides the page from other accounts', () => {
    expect(isOwner('AP00000000000')).toBe(false);
    expect(isOwner(null)).toBe(false);
  });
});