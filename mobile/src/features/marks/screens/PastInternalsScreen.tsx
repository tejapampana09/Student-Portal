import { useMemo, useState } from 'react';
import { ActivityIndicator, RefreshControl, ScrollView, TouchableOpacity, View } from 'react-native';
import { useRouter } from 'expo-router';
import type { PastInternalRow } from '@/portal/types';
import { useRecord } from '@/records/records';
import { describeAge } from '@/shared/lib/dates';
import { createStyles } from '@/shared/lib/scale';
import { Chips } from '@/shared/ui/Chips';
import { RecordNote } from '@/shared/ui/RecordNote';
import { SegmentTabs } from '@/shared/ui/SegmentTabs';
import { Text } from '@/shared/ui/Text';
import { RotateCw } from '@/shared/ui/icons';
import { UI, useChromePadding } from '@/shared/ui/theme';

interface Group {
  id: string;
  code: string;
  description: string;
  obtained: number;
  max: number;
  rows: PastInternalRow[];
}

const EXAM_TABS = [
  { value: 'marks', label: 'Internals' },
  { value: 'past-internals', label: 'Past' },
  { value: 'semester-results', label: 'Results' },
  { value: 'cgpa', label: 'CGPA' },
] as const;

function scoreColor(obtained: number, max: number): string {
  if (!max) return '#2563EB';
  const pct = (obtained / max) * 100;
  if (pct < 45) return '#EF4444';
  if (pct < 70) return '#F59E0B';
  return '#2563EB';
}

function groupRows(rows: PastInternalRow[]): Group[] {
  const groups = new Map<string, Group>();
  rows.forEach(row => {
    const id = `${row.semester}-${row.code}-${row.description}`;
    const group = groups.get(id) ?? { id, code: row.code, description: row.description, obtained: 0, max: 0, rows: [] };
    group.obtained += parseFloat(row.mark_obtained) || 0;
    group.max += parseFloat(row.max_mark) || 0;
    group.rows.push(row);
    groups.set(id, group);
  });
  return [...groups.values()];
}

export function PastInternalsScreen() {
  const router = useRouter();
  const chrome = useChromePadding();
  const semesters = useRecord('pastSemesters');
  const [chosen, setChosen] = useState<string | null>(null);
  const options = semesters.value ?? [];
  const semester = chosen ?? options[0]?.id ?? '';
  const marks = useRecord('pastInternals', semester, !!semester);
  const groups = useMemo(() => groupRows(marks.value ?? []), [marks.value]);
  const loading = semesters.loading || marks.loading;
  const refresh = () => {
    void semesters.refresh();
    if (semester) void marks.refresh();
  };

  return (
    <ScrollView contentContainerStyle={[styles.content, chrome]} refreshControl={<RefreshControl refreshing={loading && !!marks.value} onRefresh={refresh} colors={[UI.blue]} progressViewOffset={chrome.paddingTop - 10} />}>
      <View style={styles.headerRow}>
        <View style={styles.headerBlock}>
          <Text style={styles.title}>Exams</Text>
          <Text style={styles.subtitle}>{marks.savedAt ? `Past internals · ${describeAge(marks.savedAt)}` : 'Past internal assessments'}</Text>
        </View>
        <TouchableOpacity style={styles.reloadBtn} onPress={refresh} disabled={loading} hitSlop={8} accessibilityRole="button" accessibilityLabel="Reload past internals">
          {loading ? <ActivityIndicator size="small" color={UI.blue} /> : <RotateCw size={15} color="#0F172A" />}
        </TouchableOpacity>
      </View>

      <SegmentTabs
        items={EXAM_TABS}
        active="past-internals"
        onSelect={route => {
          if (route !== 'past-internals') router.navigate(`/${route}`);
        }}
      />

      {options.length ? <Chips options={options.map(({ id, name }) => ({ value: id, label: name }))} selected={semester} onSelect={setChosen} /> : null}
      <RecordNote empty={!groups.length} loading={loading} error={semesters.error ?? marks.error} emptyText="No past internal marks for this semester." onRetry={refresh} />
      {groups.length ? (
        <View style={styles.list}>
          {groups.map(item => {
            const pct = item.max ? Math.max(0, Math.min(100, (item.obtained / item.max) * 100)) : 0;
            const accent = scoreColor(item.obtained, item.max);

            return (
              <View key={item.id} style={styles.card}>
                <View style={styles.cardHead}>
                  <View style={styles.names}>
                    <Text style={styles.code}>{item.code}</Text>
                    <Text style={styles.name}>{item.description}</Text>
                  </View>
                  <View style={styles.totalPill}>
                    <Text style={styles.total}>{Number(item.obtained.toFixed(2))} / {Number(item.max.toFixed(2))}</Text>
                  </View>
                </View>

                <View style={styles.track}>
                  <View style={[styles.fill, { width: `${pct}%`, backgroundColor: accent }]} />
                </View>

                <View style={styles.boxGrid}>
                  {item.rows.map((row, index) => (
                    <View key={`${row.component_type}-${index}`} style={styles.partBox}>
                      <Text style={styles.partName} numberOfLines={2}>{row.component_type || 'Internal'}</Text>
                      <Text style={styles.partMark}>{row.mark_obtained} / {row.max_mark}</Text>
                    </View>
                  ))}
                </View>
              </View>
            );
          })}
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
  list: { gap: 12 },
  card: { backgroundColor: '#FFFFFF', borderRadius: 18, borderWidth: 1, borderColor: '#E2E8F0', padding: 15, gap: 11 },
  cardHead: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: 10 },
  names: { flex: 1, minWidth: 0 },
  code: { fontSize: 10, fontFamily: 'monospace', color: '#64748B', letterSpacing: 0.4, textTransform: 'uppercase' },
  name: { fontSize: 13.5, fontWeight: '600', color: '#0F172A', marginTop: 1, lineHeight: 19 },
  totalPill: { backgroundColor: '#EFF6FF', borderWidth: 1, borderColor: '#DBEAFE', borderRadius: 11, paddingHorizontal: 10, paddingVertical: 5 },
  total: { fontSize: 12.5, fontWeight: '700', color: '#2563EB' },
  track: { width: '100%', height: 5, borderRadius: 3, backgroundColor: '#F1F5F9', overflow: 'hidden' },
  fill: { height: '100%', borderRadius: 3 },
  boxGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  partBox: { minWidth: '47%', flexGrow: 1, backgroundColor: '#F8FAFC', borderWidth: 1, borderColor: '#E2E8F0', borderRadius: 12, paddingHorizontal: 11, paddingVertical: 9, gap: 3 },
  partName: { fontSize: 10.5, color: '#64748B', fontWeight: '500', lineHeight: 14 },
  partMark: { fontSize: 13.5, color: '#0F172A', fontWeight: '700' },
});