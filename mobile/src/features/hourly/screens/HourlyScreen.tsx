import { useMemo, useState } from 'react';
import { RefreshControl, ScrollView, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useRecord } from '@/records/records';
import { formatShortDate, monthLabel, weekday } from '@/shared/lib/dates';
import { createStyles } from '@/shared/lib/scale';
import { Chips } from '@/shared/ui/Chips';
import { RecordNote } from '@/shared/ui/RecordNote';
import { Text } from '@/shared/ui/Text';
import { ZipPageTitle, ZipSegments } from '@/shared/ui/ZipUI';
import { UI, useChromePadding } from '@/shared/ui/theme';
import { SummaryCard } from '../components/SummaryCard';
import { OTHER, STATUSES } from '../lib/statuses';

const ATT_SEGMENTS = [
  { value: 'attendance', label: 'Subjects' },
  { value: 'hourly', label: 'Hourly' },
  { value: 'history', label: 'History' },
] as const;

export function HourlyScreen() {
  const router = useRouter();
  const chrome = useChromePadding();
  const { value: report, savedAt, loading, error, refresh } = useRecord('hourly');
  const [month, setMonth] = useState('all');
  const [status, setStatus] = useState('all');

  const { months, codes } = useMemo(() => {
    const present = new Set(report?.days.flatMap(day => day.periods));
    return { months: [...new Set(report?.days.map(day => day.date.slice(0, 7)))], codes: Object.keys(STATUSES).filter(code => present.has(code)) };
  }, [report]);
  const activeMonth = months.includes(month) ? month : 'all';
  const activeStatus = codes.includes(status) ? status : 'all';
  const days = useMemo(() => (report?.days ?? []).filter(day => (activeMonth === 'all' || day.date.startsWith(activeMonth)) && (activeStatus === 'all' || day.periods.includes(activeStatus))), [report, activeMonth, activeStatus]);
  const hasSummary = !!report && Object.values(report.summary).some(value => value !== null);

  return (
    <ScrollView contentContainerStyle={[styles.content, chrome]} refreshControl={<RefreshControl refreshing={loading && !!report} onRefresh={refresh} colors={[UI.blue]} progressViewOffset={chrome.paddingTop - 10} />}>
      <ZipPageTitle title="Attendance" subtitle="Period-by-period report" savedAt={savedAt} loading={loading} onReload={refresh} />
      <ZipSegments
        items={[...ATT_SEGMENTS]}
        active="hourly"
        onSelect={route => {
          if (route === 'attendance') router.navigate('/attendance');
          else if (route === 'history') router.navigate('/history');
        }}
      />
      <RecordNote empty={!report?.days.length} loading={loading} error={error} emptyText="No daily attendance records are available yet." onRetry={refresh} />
      {report && hasSummary ? <SummaryCard summary={report.summary} /> : null}
      {months.length > 1 ? <Chips options={[{ value: 'all', label: 'All months' }, ...months.map(value => ({ value, label: monthLabel(value) }))]} selected={activeMonth} onSelect={setMonth} /> : null}
      {codes.length ? <Chips options={[{ value: 'all', label: 'All' }, ...codes.map(value => ({ value, label: STATUSES[value].label }))]} selected={activeStatus} onSelect={setStatus} /> : null}

      {days.length ? (
        <View style={styles.card}>
          {days.map((item, idx) => (
            <View key={`${item.date}-${idx}`} style={[styles.periodBlock, idx < days.length - 1 && styles.divider]}>
              <Text style={styles.dateTitle}>{formatShortDate(item.date)} · {weekday(item.date)}</Text>
              <View style={styles.pills}>
                {item.periods.map((code, index) => {
                  const look = code ? STATUSES[code] ?? OTHER : null;
                  return (
                    <View key={index} style={styles.pillCol}>
                      <Text style={styles.pillLabel} numberOfLines={1}>{report?.periods[index] || index + 1}</Text>
                      <View style={[styles.pillBox, look && { backgroundColor: look.background }]}>
                        <Text style={[styles.pillText, look && { color: look.color }]}>{code ?? '–'}</Text>
                      </View>
                    </View>
                  );
                })}
              </View>
            </View>
          ))}
        </View>
      ) : null}
    </ScrollView>
  );
}

const styles = createStyles({
  content: { paddingHorizontal: 18, paddingTop: 10, paddingBottom: 32, gap: 12 },
  card: { backgroundColor: UI.surface, borderRadius: 19, borderWidth: 1, borderColor: UI.border, paddingHorizontal: 14, shadowColor: '#193E73', shadowOpacity: 0.04, shadowRadius: 10, shadowOffset: { width: 0, height: 3 }, elevation: 1 },
  periodBlock: { paddingVertical: 14, gap: 9 },
  divider: { borderBottomWidth: 1, borderBottomColor: UI.border },
  dateTitle: { fontSize: 13, fontWeight: '700', color: UI.ink },
  pills: { flexDirection: 'row', gap: 5 },
  pillCol: { flex: 1, alignItems: 'center', gap: 4 },
  pillLabel: { fontSize: 9, fontWeight: '600', color: UI.muted },
  pillBox: { width: '100%', paddingVertical: 7, borderRadius: 9, backgroundColor: UI.surfaceAlt, alignItems: 'center' },
  pillText: { fontSize: 11, fontWeight: '800', color: UI.subtle }
});