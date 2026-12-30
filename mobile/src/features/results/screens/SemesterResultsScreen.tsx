import { useMemo, useState } from 'react';
import { RefreshControl, ScrollView, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useRecord } from '@/records/records';
import { createStyles } from '@/shared/lib/scale';
import { Chips } from '@/shared/ui/Chips';
import { RecordNote } from '@/shared/ui/RecordNote';
import { Text } from '@/shared/ui/Text';
import { ZipPageTitle, ZipSegments } from '@/shared/ui/ZipUI';
import { UI, useChromePadding } from '@/shared/ui/theme';
import { gpaFromTotals, parseSemesterNumber, resultTotals } from '../lib/gpa';

const MARKS_SEGMENTS = [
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
      <ZipPageTitle title="Marks" subtitle={value?.cgpa ? `Overall CGPA ${value.cgpa}` : 'Semester results'} savedAt={savedAt} loading={loading} onReload={refresh} />
      <ZipSegments
        items={[...MARKS_SEGMENTS]}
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
                <Text style={styles.name}>{item.title}</Text>
                <Text style={styles.meta}>{item.code} · {item.credit} credits{semester === 'all' ? ` · Sem ${item.semester}` : ''}</Text>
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
  content: { paddingHorizontal: 18, paddingTop: 10, paddingBottom: 28, gap: 14 },
  summary: { flexDirection: 'row', backgroundColor: UI.surfaceMuted, borderRadius: 18, borderWidth: 1, borderColor: UI.border, paddingVertical: 16, paddingHorizontal: 12 },
  stat: { flex: 1, alignItems: 'center' },
  statLabel: { fontSize: 11, fontWeight: '600', color: '#214E99' },
  statValue: { fontSize: 24, fontWeight: '800', color: UI.blue, marginTop: 2 },
  card: { backgroundColor: UI.surface, borderRadius: 19, borderWidth: 1, borderColor: UI.border, paddingHorizontal: 16, shadowColor: '#193E73', shadowOpacity: 0.04, shadowRadius: 10, shadowOffset: { width: 0, height: 3 }, elevation: 1 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 14 },
  divider: { borderBottomWidth: 1, borderBottomColor: UI.border },
  names: { flex: 1, minWidth: 0 },
  name: { fontSize: 14, fontWeight: '600', color: UI.ink },
  meta: { fontSize: 12, color: UI.muted, marginTop: 3 },
  gradeBadge: { minWidth: 42, paddingVertical: 6, paddingHorizontal: 10, borderRadius: 10, backgroundColor: UI.bgSoft, alignItems: 'center' },
  grade: { fontSize: 13, fontWeight: '800', color: UI.blue }
});