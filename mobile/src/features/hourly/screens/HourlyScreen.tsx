import { useMemo, useState } from 'react';
import { ActivityIndicator, RefreshControl, ScrollView, TouchableOpacity, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useRecord } from '@/records/records';
import { describeAge, formatShortDate, monthLabel, weekday } from '@/shared/lib/dates';
import { createStyles } from '@/shared/lib/scale';
import { Chips } from '@/shared/ui/Chips';
import { RecordNote } from '@/shared/ui/RecordNote';
import { SegmentTabs } from '@/shared/ui/SegmentTabs';
import { Text } from '@/shared/ui/Text';
import { RotateCw } from '@/shared/ui/icons';
import { UI, useChromePadding } from '@/shared/ui/theme';
import { SummaryCard } from '../components/SummaryCard';
import { OTHER, STATUSES } from '../lib/statuses';

const ATT_TABS = [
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
      <View style={styles.headerRow}>
        <View style={styles.headerBlock}>
          <Text style={styles.title}>Hourly Attendance</Text>
          <Text style={styles.subtitle}>{savedAt ? `Period-by-period · updated ${describeAge(savedAt)}` : 'Period-by-period report'}</Text>
        </View>
        <TouchableOpacity style={styles.reloadBtn} onPress={refresh} disabled={loading} hitSlop={8} accessibilityRole="button" accessibilityLabel="Reload hourly attendance">
          {loading ? <ActivityIndicator size="small" color={UI.blue} /> : <RotateCw size={15} color="#0F172A" />}
        </TouchableOpacity>
      </View>

      <SegmentTabs
        items={ATT_TABS}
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
  content: { paddingHorizontal: 16, gap: 13 },
  headerRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  headerBlock: { flex: 1, minWidth: 0, gap: 2 },
  title: { fontSize: 22, fontWeight: '700', color: '#0F172A', letterSpacing: -0.5, lineHeight: 28 },
  subtitle: { fontSize: 12, color: '#64748B', fontWeight: '400' },
  reloadBtn: { width: 38, height: 38, borderRadius: 12, backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#E2E8F0', alignItems: 'center', justifyContent: 'center' },
  card: { backgroundColor: '#FFFFFF', borderRadius: 18, borderWidth: 1, borderColor: '#E2E8F0', paddingHorizontal: 14 },
  periodBlock: { paddingVertical: 14, gap: 9 },
  divider: { borderBottomWidth: 1, borderBottomColor: '#F1F5F9' },
  dateTitle: { fontSize: 13, fontWeight: '600', color: '#0F172A' },
  pills: { flexDirection: 'row', gap: 5 },
  pillCol: { flex: 1, alignItems: 'center', gap: 4 },
  pillLabel: { fontSize: 9, fontWeight: '500', color: '#64748B' },
  pillBox: { width: '100%', paddingVertical: 7, borderRadius: 9, backgroundColor: '#F1F5F9', alignItems: 'center' },
  pillText: { fontSize: 11, fontWeight: '700', color: '#94A3B8' }
});