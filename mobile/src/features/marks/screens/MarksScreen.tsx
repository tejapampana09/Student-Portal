import { useState } from 'react';
import { RefreshControl, ScrollView, TouchableOpacity, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useRecord } from '@/records/records';
import { createStyles } from '@/shared/lib/scale';
import { RecordNote } from '@/shared/ui/RecordNote';
import { Text } from '@/shared/ui/Text';
import { ZipPageTitle, ZipSegments } from '@/shared/ui/ZipUI';
import { UI, useChromePadding } from '@/shared/ui/theme';

const MARKS_SEGMENTS = [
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
      <ZipPageTitle title="Marks" savedAt={savedAt} loading={loading} onReload={refresh} />

      <ZipSegments
        items={[...MARKS_SEGMENTS]}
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
                    <Text style={styles.name}>{item.subject_name}</Text>
                    <Text style={styles.code}>{item.subject_code}</Text>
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
  content: { paddingHorizontal: 18, paddingTop: 10, paddingBottom: 28, gap: 14 },
  card: { backgroundColor: UI.surface, borderRadius: 19, borderWidth: 1, borderColor: UI.border, paddingHorizontal: 16, shadowColor: '#193E73', shadowOpacity: 0.04, shadowRadius: 10, shadowOffset: { width: 0, height: 3 }, elevation: 1 },
  divider: { borderBottomWidth: 1, borderBottomColor: UI.border },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 15 },
  names: { flex: 1, minWidth: 0 },
  name: { fontSize: 14, fontWeight: '600', color: UI.ink },
  code: { fontSize: 11, fontWeight: '500', color: UI.muted, marginTop: 2 },
  total: { fontSize: 13, fontWeight: '800', color: UI.blue },
  plus: { fontSize: 17, fontWeight: '600', color: UI.blue, width: 16, textAlign: 'center' },
  breakdown: { paddingBottom: 14, gap: 8 },
  examRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  examName: { flex: 1, fontSize: 13, color: UI.muted, fontWeight: '500' },
  examScore: { fontSize: 13, fontWeight: '700', color: UI.ink },
  emptyDetail: { fontSize: 12, color: UI.muted },
});