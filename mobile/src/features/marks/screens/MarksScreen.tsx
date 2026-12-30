import { useState } from 'react';
import { ActivityIndicator, RefreshControl, ScrollView, TouchableOpacity, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useRecord } from '@/records/records';
import { describeAge } from '@/shared/lib/dates';
import { createStyles } from '@/shared/lib/scale';
import { RecordNote } from '@/shared/ui/RecordNote';
import { SegmentTabs } from '@/shared/ui/SegmentTabs';
import { Text } from '@/shared/ui/Text';
import { RotateCw } from '@/shared/ui/icons';
import { UI, useChromePadding } from '@/shared/ui/theme';

const EXAM_TABS = [
  { value: 'marks', label: 'Internals' },
  { value: 'past-internals', label: 'Past' },
  { value: 'semester-results', label: 'Results' },
  { value: 'cgpa', label: 'CGPA' },
] as const;

export function MarksScreen() {
  const router = useRouter();
  const chrome = useChromePadding();
  const { value, savedAt, loading, error, refresh } = useRecord('marks');
  const [openIndex, setOpenIndex] = useState<number | null>(null);
  const marks = value ?? [];

  return (
    <ScrollView contentContainerStyle={[styles.content, chrome]} refreshControl={<RefreshControl refreshing={loading && !!value} onRefresh={refresh} colors={[UI.blue]} progressViewOffset={chrome.paddingTop - 10} />}>
      <View style={styles.headerRow}>
        <View style={styles.headerBlock}>
          <Text style={styles.title}>Exams</Text>
          <Text style={styles.subtitle}>{savedAt ? `Internal marks · updated ${describeAge(savedAt)}` : 'Current semester internal marks'}</Text>
        </View>
        <TouchableOpacity style={styles.reloadBtn} onPress={refresh} disabled={loading} hitSlop={8} accessibilityRole="button" accessibilityLabel="Reload marks">
          {loading ? <ActivityIndicator size="small" color={UI.blue} /> : <RotateCw size={15} color="#0F172A" />}
        </TouchableOpacity>
      </View>

      <SegmentTabs
        items={EXAM_TABS}
        active="marks"
        onSelect={route => {
          if (route !== 'marks') router.navigate(`/${route}`);
        }}
      />

      <RecordNote empty={!marks.length} loading={loading} error={error} emptyText="No internal marks have been published yet." onRetry={refresh} />

      {marks.length ? (
        <View style={styles.card}>
          {marks.map((item, index) => {
            const expanded = openIndex === index;
            const last = index === marks.length - 1;
            return (
              <View key={`${item.subject_code}-${index}`} style={!last && styles.divider}>
                <TouchableOpacity style={styles.row} activeOpacity={0.75} onPress={() => setOpenIndex(expanded ? null : index)} accessibilityRole="button" accessibilityState={{ expanded }}>
                  <View style={styles.names}>
                    <Text style={styles.code}>{item.subject_code}</Text>
                    <Text style={styles.name}>{item.subject_name}</Text>
                  </View>
                  <Text style={styles.total}>{item.marks_obtained} / {item.max_marks}</Text>
                  <Text style={styles.plus}>{expanded ? '−' : '+'}</Text>
                </TouchableOpacity>
                {expanded ? (
                  <View style={styles.breakdown}>
                    {item.exams.length ? item.exams.map((exam, j) => (
                      <View key={j} style={styles.examRow}>
                        <Text style={styles.examName}>{exam.name}</Text>
                        <Text style={styles.examScore}>{exam.converted || exam.conducted || '-'}</Text>
                      </View>
                    )) : <Text style={styles.emptyDetail}>No exam breakdown available.</Text>}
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
  breakdown: { paddingBottom: 14, gap: 8 },
  examRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  examName: { flex: 1, fontSize: 12.5, color: '#64748B', fontWeight: '500' },
  examScore: { fontSize: 12.5, fontWeight: '700', color: '#0F172A' },
  emptyDetail: { fontSize: 12, color: '#64748B' },
});