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
  const [open, setOpen] = useState<string | null>(null);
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
          <Text style={styles.subtitle}>{marks.savedAt ? `Past internals · updated ${describeAge(marks.savedAt)}` : 'Past internal assessments'}</Text>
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
        <View style={styles.card}>
          {groups.map((item, idx) => {
            const expanded = open === item.id;
            return (
              <View key={item.id} style={idx < groups.length - 1 && styles.divider}>
                <TouchableOpacity style={styles.row} activeOpacity={0.75} onPress={() => setOpen(expanded ? null : item.id)} accessibilityRole="button" accessibilityState={{ expanded }}>
                  <View style={styles.names}>
                    <Text style={styles.code}>{item.code}</Text>
                    <Text style={styles.name}>{item.description}</Text>
                  </View>
                  <Text style={styles.total}>{Number(item.obtained.toFixed(2))} / {Number(item.max.toFixed(2))}</Text>
                  <Text style={styles.plus}>{expanded ? '−' : '+'}</Text>
                </TouchableOpacity>
                {expanded ? (
                  <View style={styles.parts}>
                    {item.rows.map((row, index) => (
                      <View key={index} style={styles.part}>
                        <Text style={styles.partName}>{row.component_type || 'Internal'}</Text>
                        <Text style={styles.partMark}>{row.mark_obtained} / {row.max_mark}</Text>
                      </View>
                    ))}
                  </View>
                ) : null}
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
  card: { backgroundColor: '#FFFFFF', borderRadius: 18, borderWidth: 1, borderColor: '#E2E8F0', paddingHorizontal: 16 },
  divider: { borderBottomWidth: 1, borderBottomColor: '#F1F5F9' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 14 },
  names: { flex: 1, minWidth: 0 },
  code: { fontSize: 10, fontFamily: 'monospace', color: '#64748B', letterSpacing: 0.4, textTransform: 'uppercase' },
  name: { fontSize: 13.5, fontWeight: '600', color: '#0F172A', marginTop: 1 },
  total: { fontSize: 13, fontWeight: '700', color: '#2563EB' },
  plus: { fontSize: 17, fontWeight: '600', color: '#2563EB', width: 16, textAlign: 'center' },
  parts: { paddingBottom: 14, gap: 8 },
  part: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  partName: { flex: 1, fontSize: 12.5, color: '#64748B', fontWeight: '500' },
  partMark: { fontSize: 12.5, color: '#0F172A', fontWeight: '700' }
});