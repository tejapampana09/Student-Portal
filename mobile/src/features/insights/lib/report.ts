import { TABS } from '@/shared/config/tabs';
import { getIsoDateString } from '@/shared/lib/dates';

export type Grouping = 'day' | 'month';

export interface Query {
  from: string;
  to: string;
  grouping: Grouping;
}

export interface Point {
  period: string;
  users: number;
  newUsers: number;
  views: number;
}

export interface PageUse {
  name: string;
  label: string;
  views: number;
  users: number;
}

export interface Overview {
  todayUsers: number;
  todayNewUsers: number;
  allUsers: number;
  range: Omit<Point, 'period'>;
  trend: Point[];
  pages: PageUse[];
  timeZone: string;
}

export interface RawReport {
  rows?: { dimensionValues?: { value?: string }[]; metricValues?: { value?: string }[] }[];
  metadata?: { timeZone?: string };
}

const FIRST_DATE = '2015-08-14';
const PAGE_LIMIT = '50';
const TREND_LIMIT = '10000';
const TREND_METRICS = [{ name: 'activeUsers' }, { name: 'newUsers' }, { name: 'screenPageViews' }];

function dimensionOf(grouping: Grouping): { name: string } {
  return { name: grouping === 'day' ? 'date' : 'yearMonth' };
}

export function overviewRequests({ from, to, grouping }: Query): object[] {
  const range = [{ startDate: from, endDate: to }];
  return [
    { dateRanges: [{ startDate: 'today', endDate: 'today' }], metrics: [{ name: 'activeUsers' }, { name: 'newUsers' }] },
    { dateRanges: [{ startDate: FIRST_DATE, endDate: 'today' }], metrics: [{ name: 'totalUsers' }] },
    { dateRanges: range, metrics: TREND_METRICS },
    { dateRanges: range, dimensions: [dimensionOf(grouping)], metrics: TREND_METRICS, limit: TREND_LIMIT },
    { dateRanges: range, dimensions: [{ name: 'unifiedScreenName' }], metrics: [{ name: 'screenPageViews' }, { name: 'activeUsers' }], orderBys: [{ metric: { metricName: 'screenPageViews' }, desc: true }], limit: PAGE_LIMIT }
  ];
}

export function pageRequests({ from, to, grouping }: Query, page: string): object[] {
  return [{ dateRanges: [{ startDate: from, endDate: to }], dimensions: [dimensionOf(grouping)], metrics: TREND_METRICS, dimensionFilter: { filter: { fieldName: 'unifiedScreenName', stringFilter: { matchType: 'EXACT', value: page, caseSensitive: true } } }, limit: TREND_LIMIT }];
}

function numbersOf(report: RawReport | undefined, row = 0): number[] {
  return report?.rows?.[row]?.metricValues?.map(({ value }) => Number(value) || 0) ?? [];
}

export function periodsBetween({ from, to, grouping }: Query): string[] {
  const [year, month, day] = from.split('-').map(Number);
  const periods: string[] = [];
  for (let step = 0; ; step++) {
    const date = grouping === 'day' ? new Date(year, month - 1, day + step) : new Date(year, month - 1 + step, 1);
    const period = getIsoDateString(date).slice(0, grouping === 'day' ? 10 : 7);
    if (period > to.slice(0, period.length)) return periods;
    periods.push(period);
  }
}

export function readTrend(report: RawReport | undefined, query: Query): Point[] {
  const known = new Map(report?.rows?.map((row, index) => [row.dimensionValues?.[0]?.value ?? '', numbersOf(report, index)]));
  return periodsBetween(query).map(period => {
    const [users = 0, newUsers = 0, views = 0] = known.get(period.replace(/-/g, '')) ?? [];
    return { period, users, newUsers, views };
  });
}

export function pageLabel(name: string): string {
  const key = name.replace(/^.*\//, '');
  const words = key.replace(/[-_]+/g, ' ').trim();
  return TABS.find(tab => tab.name === key)?.label ?? (words ? words.charAt(0).toUpperCase() + words.slice(1) : name);
}

export function readOverview(reports: RawReport[], query: Query): Overview {
  const [today, all, range, trend, pages] = reports;
  const [todayUsers = 0, todayNewUsers = 0] = numbersOf(today);
  const [users = 0, newUsers = 0, views = 0] = numbersOf(range);
  const used = pages?.rows?.flatMap((row, index): PageUse[] => {
    const name = row.dimensionValues?.[0]?.value ?? '';
    const [pageViews = 0, pageUsers = 0] = numbersOf(pages, index);
    return !name || name === '(not set)' ? [] : [{ name, label: pageLabel(name), views: pageViews, users: pageUsers }];
  }) ?? [];
  return { todayUsers, todayNewUsers, allUsers: numbersOf(all)[0] ?? 0, range: { users, newUsers, views }, trend: readTrend(trend, query), pages: used, timeZone: trend?.metadata?.timeZone ?? today?.metadata?.timeZone ?? '' };
}