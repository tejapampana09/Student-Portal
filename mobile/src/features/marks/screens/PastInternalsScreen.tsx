import { useMemo, useState } from 'react';
import { RefreshControl, ScrollView, TouchableOpacity, View } from 'react-native';
import { useRouter } from 'expo-router';
import type { PastInternalRow } from '@/portal/types';
import { useRecord } from '@/records/records';
import { createStyles } from '@/shared/lib/scale';
import { Chips } from '@/shared/ui/Chips';
import { RecordNote } from '@/shared/ui/RecordNote';
import { Text } from '@/shared/ui/Text';
import { ZipPageTitle, ZipSegments } from '@/shared/ui/ZipUI';
import { UI, useChromePadding } from '@/shared/ui/theme';

interface Group {
  id: string;
  code: string;
  description: string;
  obtained: number;
  max: number;
  rows: PastInternalRow[];
}

const MARKS_SEGMENTS = [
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
      <ZipPageTitle title="Marks" subtitle="Past internal assessments" savedAt={marks.savedAt} loading={loading} onReload={refresh} />
      <ZipSegments
        items={[...MARKS_SEGMENTS]}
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
                    <Text style={styles.name}>{item.description}</Text>
                    <Text style={styles.code}>{item.code}</Text>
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
  content: { paddingHorizontal: 18, paddingTop: 10, paddingBottom: 28, gap: 14 },
  card: { backgroundColor: UI.surface, borderRadius: 19, borderWidth: 1, borderColor: UI.border, paddingHorizontal: 16, shadowColor: '#193E73', shadowOpacity: 0.04, shadowRadius: 10, shadowOffset: { width: 0, height: 3 }, elevation: 1 },
  divider: { borderBottomWidth: 1, borderBottomColor: UI.border },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 15 },
  names: { flex: 1, minWidth: 0 },
  name: { fontSize: 14, fontWeight: '600', color: UI.ink },
  code: { fontSize: 11, fontWeight: '500', color: UI.muted, marginTop: 2 },
  total: { fontSize: 13, fontWeight: '800', color: UI.blue },
  plus: { fontSize: 17, fontWeight: '600', color: UI.blue, width: 16, textAlign: 'center' },
  parts: { paddingBottom: 14, gap: 8 },
  part: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  partName: { flex: 1, fontSize: 13, color: UI.muted, fontWeight: '500' },
  partMark: { fontSize: 13, color: UI.ink, fontWeight: '700' }
});