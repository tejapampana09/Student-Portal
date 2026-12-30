import { useMemo, useState } from 'react';
import { ActivityIndicator, RefreshControl, ScrollView, TouchableOpacity, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useRecord } from '@/records/records';
import { describeAge } from '@/shared/lib/dates';
import { createStyles } from '@/shared/lib/scale';
import { Chips } from '@/shared/ui/Chips';
import { RecordNote } from '@/shared/ui/RecordNote';
import { SegmentTabs } from '@/shared/ui/SegmentTabs';
import { Text } from '@/shared/ui/Text';
import { RotateCw } from '@/shared/ui/icons';
import { UI, useChromePadding } from '@/shared/ui/theme';
import { gpaFromTotals, parseSemesterNumber, resultTotals } from '../lib/gpa';

const EXAM_TABS = [
  { value: 'marks', label: 'Internals' },
  { value: 'past-internals', label: 'Past' },
  { value: 'semester-results', label: 'Results' },
  { value: 'cgpa', label: 'CGPA' },
] as const;

export function SemesterResultsScreen() {
  const router = useRouter();
  const chrome = useChromePadding();
  const { value, savedAt, loading, error, refresh } = useRecord('results');
  const [chosen, setChosen] = useState('all');
  const rows = useMemo(() => value?.rows ?? [], [value]);
  const semesters = useMemo(() => [...new Set(rows.map(row => row.semester))].sort((a, b) => parseSemesterNumber(a) - parseSemesterNumber(b)), [rows]);
  const semester = semesters.includes(chosen) ? chosen : 'all';
  const shown = useMemo(() => semester === 'all' ? rows : rows.filter(row => row.semester === semester), [rows, semester]);
  const sgpa = gpaFromTotals(resultTotals(shown));
  const cgpa = gpaFromTotals(semester === 'all' ? resultTotals(rows) : resultTotals(rows, parseSemesterNumber(semester) + 1));

  return (
    <ScrollView contentContainerStyle={[styles.content, chrome]} refreshControl={<RefreshControl refreshing={loading && !!value} onRefresh={refresh} colors={[UI.blue]} progressViewOffset={chrome.paddingTop - 10} />}>
      <View style={styles.headerRow}>
        <View style={styles.headerBlock}>
          <Text style={styles.title}>Exams</Text>
          <Text style={styles.subtitle}>
            {value?.cgpa ? `Semester results · CGPA ${value.cgpa}` : savedAt ? `Semester results · updated ${describeAge(savedAt)}` : 'Semester results'}
          </Text>
        </View>
        <TouchableOpacity style={styles.reloadBtn} onPress={refresh} disabled={loading} hitSlop={8} accessibilityRole="button" accessibilityLabel="Reload results">
          {loading ? <ActivityIndicator size="small" color={UI.blue} /> : <RotateCw size={15} color="#0F172A" />}
        </TouchableOpacity>
      </View>

      <SegmentTabs
        items={EXAM_TABS}
        active="semester-results"
        onSelect={route => {
          if (route !== 'semester-results') router.navigate(`/${route}`);
        }}
      />

      {semesters.length ? (
        <Chips options={[{ value: 'all', label: `All (${rows.length})` }, ...semesters.map(item => ({ value: item, label: `Sem ${item}` }))]} selected={semester} onSelect={setChosen} />
      ) : null}

      {rows.length ? (
        <View style={styles.summary}>
          {semester !== 'all' ? (
            <View style={styles.stat}>
              <Text style={styles.statLabel}>SGPA</Text>
              <Text style={styles.statValue}>{sgpa ?? '—'}</Text>
            </View>
          ) : null}
          <View style={styles.stat}>
            <Text style={styles.statLabel}>{semester === 'all' ? 'Calculated CGPA' : `CGPA to Sem ${semester}`}</Text>
            <Text style={styles.statValue}>{cgpa ?? '—'}</Text>
          </View>
          {semester === 'all' && value?.cgpa ? (
            <View style={styles.stat}>
              <Text style={styles.statLabel}>Official CGPA</Text>
              <Text style={styles.statValue}>{value.cgpa}</Text>
            </View>
          ) : null}
        </View>
      ) : null}

      <RecordNote empty={!shown.length} loading={loading} error={error} emptyText="No semester results are available yet." onRetry={refresh} />

      {shown.length ? (
        <View style={styles.card}>
          {shown.map((item, index) => (
            <View key={`${item.code}-${index}`} style={[styles.row, index < shown.length - 1 && styles.divider]}>
              <View style={styles.names}>
                <Text style={styles.code}>{item.code}</Text>
                <Text style={styles.name}>{item.title}</Text>
                <Text style={styles.meta}>{item.credit} credits{semester === 'all' ? ` · Sem ${item.semester}` : ''}</Text>
              </View>
              <View style={styles.gradeBadge}>
                <Text style={styles.grade}>{item.grade || '-'}</Text>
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
  summary: { flexDirection: 'row', backgroundColor: '#EFF6FF', borderRadius: 18, borderWidth: 1, borderColor: '#DBEAFE', paddingVertical: 15, paddingHorizontal: 12 },
  stat: { flex: 1, alignItems: 'center' },
  statLabel: { fontSize: 11, fontWeight: '600', color: '#1E40AF' },
  statValue: { fontSize: 23, fontWeight: '700', color: '#2563EB', marginTop: 2 },
  card: { backgroundColor: '#FFFFFF', borderRadius: 18, borderWidth: 1, borderColor: '#E2E8F0', paddingHorizontal: 16 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 13 },
  divider: { borderBottomWidth: 1, borderBottomColor: '#F1F5F9' },
  names: { flex: 1, minWidth: 0 },
  code: { fontSize: 10, fontFamily: 'monospace', color: '#64748B', letterSpacing: 0.4, textTransform: 'uppercase' },
  name: { fontSize: 13.5, fontWeight: '600', color: '#0F172A', marginTop: 1 },
  meta: { fontSize: 11.5, color: '#64748B', marginTop: 2 },
  gradeBadge: { minWidth: 42, paddingVertical: 6, paddingHorizontal: 10, borderRadius: 10, backgroundColor: '#EFF6FF', alignItems: 'center' },
  grade: { fontSize: 13, fontWeight: '700', color: '#2563EB' }
});