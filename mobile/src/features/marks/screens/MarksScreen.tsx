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

function scoreColor(obtained: number, max: number): string {
  if (!max) return '#2563EB';
  const pct = (obtained / max) * 100;
  if (pct < 45) return '#EF4444';
  if (pct < 70) return '#F59E0B';
  return '#2563EB';
}

export function MarksScreen() {
  const router = useRouter();
  const chrome = useChromePadding();
  const { value, savedAt, loading, error, refresh } = useRecord('marks');
  const marks = value ?? [];

  return (
    <ScrollView contentContainerStyle={[styles.content, chrome]} refreshControl={<RefreshControl refreshing={loading && !!value} onRefresh={refresh} colors={[UI.blue]} progressViewOffset={chrome.paddingTop - 10} />}>
      <View style={styles.headerRow}>
        <View style={styles.headerBlock}>
          <Text style={styles.title}>Exams</Text>
          <Text style={styles.subtitle}>{savedAt ? `Internal marks · ${describeAge(savedAt)}` : 'Current semester internal marks'}</Text>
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
        <View style={styles.list}>
          {marks.map((item, index) => {
            const obtained = parseFloat(String(item.marks_obtained)) || 0;
            const max = parseFloat(String(item.max_marks)) || 0;
            const pct = max ? Math.max(0, Math.min(100, (obtained / max) * 100)) : 0;
            const accent = scoreColor(obtained, max);

            return (
              <View key={`${item.subject_code}-${index}`} style={styles.card}>
                <View style={styles.cardHead}>
                  <View style={styles.names}>
                    <Text style={styles.code}>{item.subject_code}</Text>
                    <Text style={styles.name}>{item.subject_name}</Text>
                  </View>
                  <View style={styles.totalPill}>
                    <Text style={styles.total}>{item.marks_obtained} / {item.max_marks}</Text>
                  </View>
                </View>

                <View style={styles.track}>
                  <View style={[styles.fill, { width: `${pct}%`, backgroundColor: accent }]} />
                </View>

                {item.exams.length ? (
                  <View style={styles.boxGrid}>
                    {item.exams.map((exam, j) => (
                      <View key={`${exam.name}-${j}`} style={styles.examBox}>
                        <Text style={styles.examName} numberOfLines={2}>{exam.name}</Text>
                        <Text style={styles.examScore}>{exam.converted || exam.conducted || '-'}</Text>
                      </View>
                    ))}
                  </View>
                ) : (
                  <Text style={styles.emptyDetail}>No exam breakdown available.</Text>
                )}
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
  examBox: { minWidth: '47%', flexGrow: 1, backgroundColor: '#F8FAFC', borderWidth: 1, borderColor: '#E2E8F0', borderRadius: 12, paddingHorizontal: 11, paddingVertical: 9, gap: 3 },
  examName: { fontSize: 10.5, color: '#64748B', fontWeight: '500', lineHeight: 14 },
  examScore: { fontSize: 13.5, fontWeight: '700', color: '#0F172A' },
  emptyDetail: { fontSize: 12, color: '#64748B' },
});