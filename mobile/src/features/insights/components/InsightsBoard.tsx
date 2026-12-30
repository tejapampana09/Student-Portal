import { useCallback, useEffect, useState } from 'react';
import { RefreshControl, ScrollView, TouchableOpacity, View } from 'react-native';
import { getIsoDateString } from '@/shared/lib/dates';
import { createStyles } from '@/shared/lib/scale';
import { Chips } from '@/shared/ui/Chips';
import { DateSheet } from '@/shared/ui/DateSheet';
import { RecordNote } from '@/shared/ui/RecordNote';
import { ScreenHeader } from '@/shared/ui/ScreenHeader';
import { Text } from '@/shared/ui/Text';
import { loadOverview, loadPageTrend } from '../lib/api';
import { formatPeriod, presetRange, PRESETS, type Preset } from '../lib/dates';
import { InsightsError } from '../lib/errors';
import type { Grouping, Overview, Point, Query } from '../lib/report';
import { TrendChart, type Measure } from './TrendChart';

type Loaded<T> = { key: string; value?: T; error?: InsightsError; savedAt: number };

const GROUPINGS: { value: Grouping; label: string }[] = [{ value: 'day', label: 'By day' }, { value: 'month', label: 'By month' }];
const MEASURES: { value: Measure; label: string; unit: string }[] = [{ value: 'users', label: 'Users', unit: 'users' }, { value: 'newUsers', label: 'New users', unit: 'new users' }, { value: 'views', label: 'Page views', unit: 'page views' }];
const PAGE_MEASURES = MEASURES.filter(({ value }) => value !== 'newUsers');
const TABLE_ROWS = 62;
const FIRST_DAY = '2020-01-01';

function useLoaded<T>(key: string, load: () => Promise<T>): { value?: T; error: InsightsError | null; loading: boolean; savedAt: number; reload: () => void } {
  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState<Loaded<T> | null>(null);
  const id = `${key}#${attempt}`;

  useEffect(() => {
    let active = true;
    const finish = (part: Partial<Loaded<T>>) => {
      if (active) setResult(previous => ({ key: id, value: part.error && previous?.key.startsWith(`${key}#`) ? previous.value : undefined, savedAt: previous?.savedAt ?? 0, ...part }));
    };
    load().then(value => finish({ value, savedAt: Date.now() })).catch((error: unknown) => finish({ error: error instanceof InsightsError ? error : new InsightsError('google', 'Google Analytics sent an answer the app could not read.') }));
    return () => { active = false; };
  }, [id, key, load]);

  const reload = useCallback(() => setAttempt(current => current + 1), []);
  const sameQuery = !!result?.key.startsWith(`${key}#`);
  return { value: sameQuery ? result?.value : undefined, error: result?.key === id ? result.error ?? null : null, loading: result?.key !== id, savedAt: sameQuery ? result?.savedAt ?? 0 : 0, reload };
}

function Stat({ label, value }: { label: string; value: number | string }) {
  return (
    <View style={styles.stat}>
      <Text style={[styles.statValue, typeof value === 'string' && styles.statName]} numberOfLines={2}>{typeof value === 'number' ? value.toLocaleString() : value}</Text>
      <Text style={styles.statLabel}>{label}</Text>
    </View>
  );
}

function TrendTable({ points, showNew }: { points: Point[]; showNew: boolean }) {
  const rows = [...points].reverse().slice(0, TABLE_ROWS);
  return (
    <View>
      <View style={styles.row}>
        <Text style={[styles.cellName, styles.heading]}>Date</Text>
        <Text style={[styles.cell, styles.heading]}>Users</Text>
        {showNew ? <Text style={[styles.cell, styles.heading]}>New</Text> : null}
        <Text style={[styles.cell, styles.heading]}>Views</Text>
      </View>
      {rows.map(({ period, users, newUsers, views }) => (
        <View key={period} style={styles.row}>
          <Text style={styles.cellName}>{formatPeriod(period)}</Text>
          <Text style={styles.cell}>{users.toLocaleString()}</Text>
          {showNew ? <Text style={styles.cell}>{newUsers.toLocaleString()}</Text> : null}
          <Text style={styles.cell}>{views.toLocaleString()}</Text>
        </View>
      ))}
      {points.length > TABLE_ROWS ? <Text style={styles.note}>Showing the latest {TABLE_ROWS} days. Pick a shorter range or By month to see the rest.</Text> : null}
    </View>
  );
}

function Trend({ points, measures, showNew }: { points: Point[]; measures: typeof MEASURES; showNew: boolean }) {
  const [measure, setMeasure] = useState<Measure>(measures[0].value);
  const [table, setTable] = useState(false);
  const active = measures.find(({ value }) => value === measure) ?? measures[0];
  return (
    <View style={styles.trend}>
      {table ? <TrendTable points={points} showNew={showNew} /> : (
        <>
          <Chips options={measures} selected={active.value} onSelect={setMeasure} />
          <TrendChart points={points} measure={active.value} unit={active.unit} />
        </>
      )}
      <TouchableOpacity onPress={() => setTable(!table)} hitSlop={8} accessibilityRole="button"><Text style={styles.toggle}>{table ? 'Show as chart' : 'Show as table'}</Text></TouchableOpacity>
    </View>
  );
}

function PageTrend({ query, queryKey, page, onExpired }: { query: Query; queryKey: string; page: string; onExpired: () => void }) {
  const load = useCallback(() => loadPageTrend(query, page), [query, page]);
  const { value, error, loading, reload } = useLoaded(`${queryKey}/${page}`, load);
  return (
    <View style={styles.pageTrend}>
      <RecordNote empty={!value} loading={loading} error={error} emptyText="" onRetry={error?.kind === 'signIn' ? onExpired : reload} />
      {value ? <Trend points={value} measures={PAGE_MEASURES} showNew={false} /> : null}
    </View>
  );
}

function Pages({ overview, query, queryKey, onExpired }: { overview: Overview; query: Query; queryKey: string; onExpired: () => void }) {
  const [open, setOpen] = useState<string | null>(null);
  const most = overview.pages[0]?.views || 1;
  return (
    <View style={styles.card}>
      <Text style={styles.section}>Pages, most used first</Text>
      <Text style={styles.note}>Tap a page to see its trend.</Text>
      {overview.pages.map(({ name, label, views, users }) => (
        <View key={name}>
          <TouchableOpacity style={styles.page} onPress={() => setOpen(open === name ? null : name)} accessibilityRole="button" accessibilityState={{ expanded: open === name }}>
            <View style={styles.pageText}>
              <Text style={styles.pageName}>{label}</Text>
              <Text style={styles.pageCount}>{views.toLocaleString()} views, {users.toLocaleString()} users</Text>
            </View>
            <View style={styles.track}><View style={[styles.fill, { width: `${Math.max(1, (views / most) * 100)}%` }]} /></View>
          </TouchableOpacity>
          {open === name ? <PageTrend query={query} queryKey={queryKey} page={name} onExpired={onExpired} /> : null}
        </View>
      ))}
      {overview.pages.length ? null : <Text style={styles.note}>No page was opened in this range.</Text>}
    </View>
  );
}

export function InsightsBoard({ onSignIn, onDisconnect }: { onSignIn: () => Promise<boolean>; onDisconnect: () => void }) {
  const [preset, setPreset] = useState<Preset | null>('28');
  const [query, setQuery] = useState<Query>(() => ({ ...presetRange('28'), grouping: 'day' }));
  const [picking, setPicking] = useState<'from' | 'to' | null>(null);
  const queryKey = `${query.from}/${query.to}/${query.grouping}`;
  const load = useCallback(() => loadOverview(query), [query]);
  const { value, error, loading, savedAt, reload } = useLoaded(queryKey, load);
  const today = getIsoDateString();
  const signIn = async () => {
    if (await onSignIn()) reload();
  };

  const choosePreset = (next: Preset) => {
    setPreset(next);
    setQuery({ ...presetRange(next), grouping: next === 'year' ? 'month' : 'day' });
  };
  const chooseDate = (date: string) => {
    if (picking) setQuery({ ...query, [picking]: date });
    setPreset(null);
    setPicking(null);
  };

  return (
    <ScrollView contentContainerStyle={styles.content} refreshControl={<RefreshControl refreshing={loading && !!value} onRefresh={reload} />}>
      <ScreenHeader title="App Analytics" savedAt={savedAt} loading={loading} onReload={reload} />
      <View style={styles.filters}>
        <Chips options={PRESETS} selected={preset} onSelect={choosePreset} />
        <View style={styles.dates}>
          <TouchableOpacity style={styles.date} onPress={() => setPicking('from')} accessibilityRole="button"><Text style={styles.dateLabel}>From</Text><Text style={styles.dateValue}>{formatPeriod(query.from)}</Text></TouchableOpacity>
          <TouchableOpacity style={styles.date} onPress={() => setPicking('to')} accessibilityRole="button"><Text style={styles.dateLabel}>To</Text><Text style={styles.dateValue}>{formatPeriod(query.to)}</Text></TouchableOpacity>
        </View>
        <Chips options={GROUPINGS} selected={query.grouping} onSelect={grouping => setQuery({ ...query, grouping })} />
      </View>
      <RecordNote empty={!value} loading={loading} error={error} emptyText="" onRetry={reload} />
      {error?.kind === 'signIn' ? <TouchableOpacity style={styles.button} onPress={() => void signIn()} accessibilityRole="button"><Text style={styles.buttonText}>Sign in to Google again</Text></TouchableOpacity> : null}
      {error?.kind === 'access' ? <TouchableOpacity style={styles.button} onPress={onDisconnect} accessibilityRole="button"><Text style={styles.buttonText}>Use another Google account</Text></TouchableOpacity> : null}

      {value ? (
        <>
          <View style={styles.stats}>
            <Stat label="Users today" value={value.todayUsers} />
            <Stat label="New users today" value={value.todayNewUsers} />
            <Stat label="Users till date" value={value.allUsers} />
            <Stat label="Most used page" value={value.pages[0]?.label ?? '-'} />
          </View>
          <View style={styles.card}>
            <Text style={styles.section}>Trend</Text>
            <Text style={styles.note}>{value.range.users.toLocaleString()} users, {value.range.newUsers.toLocaleString()} new, {value.range.views.toLocaleString()} page views in this range</Text>
            <Trend points={value.trend} measures={MEASURES} showNew />
          </View>
          <Pages key={queryKey} overview={value} query={query} queryKey={queryKey} onExpired={reload} />
          <Text style={styles.note}>Google can take a day to finish counting, so today is an early number. A user is one installed app.{value.timeZone ? ` Days follow the ${value.timeZone} time zone.` : ''}</Text>
        </>
      ) : null}
      <TouchableOpacity onPress={onDisconnect} hitSlop={8} accessibilityRole="button"><Text style={styles.toggle}>Disconnect Google</Text></TouchableOpacity>
      {picking ? <DateSheet title={picking === 'from' ? 'From date' : 'To date'} value={query[picking]} min={picking === 'from' ? FIRST_DAY : query.from} max={picking === 'from' ? query.to : today} onClose={() => setPicking(null)} onSelect={chooseDate} /> : null}
    </ScrollView>
  );
}

const styles = createStyles({
  content: { paddingHorizontal: 10, paddingVertical: 14, gap: 12, paddingBottom: 32 },
  filters: { gap: 8 },
  dates: { flexDirection: 'row', gap: 8 },
  date: { flex: 1, backgroundColor: '#FFF', borderRadius: 12, borderWidth: 1, borderColor: '#DCE4F2', paddingHorizontal: 14, paddingVertical: 8 },
  dateLabel: { fontSize: 10, fontWeight: '700', color: '#78869C' },
  dateValue: { fontSize: 13, fontWeight: '700', color: '#12213F' },
  stats: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  stat: { flexBasis: 140, flexGrow: 1, backgroundColor: '#FFF', borderRadius: 15, borderWidth: 1, borderColor: '#EAF1FF', padding: 14 },
  statValue: { fontSize: 24, fontWeight: '900', color: '#12213F' },
  statName: { fontSize: 15, lineHeight: 29 },
  statLabel: { fontSize: 11, fontWeight: '700', color: '#61718C', marginTop: 2 },
  card: { backgroundColor: '#FFF', borderRadius: 15, borderWidth: 1, borderColor: '#EAF1FF', padding: 16, gap: 6 },
  section: { fontSize: 14, fontWeight: '800', color: '#12213F' },
  note: { fontSize: 11, color: '#61718C', lineHeight: 16 },
  trend: { gap: 12, marginTop: 6 },
  toggle: { fontSize: 12, fontWeight: '700', color: '#2563EB' },
  row: { flexDirection: 'row', paddingVertical: 7, borderBottomWidth: 1, borderBottomColor: '#EAF1FF' },
  heading: { color: '#78869C' },
  cellName: { flex: 1.5, fontSize: 12, fontWeight: '600', color: '#12213F' },
  cell: { flex: 1, textAlign: 'right', fontSize: 12, fontWeight: '700', color: '#12213F' },
  page: { paddingVertical: 9, gap: 6 },
  pageText: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', gap: 10 },
  pageName: { flexGrow: 1, fontSize: 13, fontWeight: '700', color: '#12213F' },
  pageCount: { fontSize: 12, fontWeight: '600', color: '#61718C' },
  track: { height: 6, borderRadius: 3, backgroundColor: '#EAF1FF' },
  fill: { height: 6, borderRadius: 3, backgroundColor: '#2563EB' },
  pageTrend: { backgroundColor: '#F4F7FF', borderRadius: 12, padding: 12, marginBottom: 8 },
  button: { height: 44, borderRadius: 12, backgroundColor: '#195BE2', alignItems: 'center', justifyContent: 'center' },
  buttonText: { color: '#FFF', fontSize: 13, fontWeight: '800' }
});