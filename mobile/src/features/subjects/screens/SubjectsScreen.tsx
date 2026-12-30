import { useState } from 'react';
import { RefreshControl, ScrollView, TouchableOpacity, View } from 'react-native';
import { useRecord } from '@/records/records';
import { createStyles } from '@/shared/lib/scale';
import { RecordNote } from '@/shared/ui/RecordNote';
import { Text } from '@/shared/ui/Text';
import { ZipPageTitle } from '@/shared/ui/ZipUI';
import { UI, useChromePadding } from '@/shared/ui/theme';

export function SubjectsScreen() {
  const chrome = useChromePadding();
  const { value, savedAt, loading, error, refresh } = useRecord('schedule');
  const [openCode, setOpenCode] = useState<string | null>(null);
  const subjects = value?.subjects ?? [];

  return (
    <ScrollView contentContainerStyle={[styles.content, chrome]} refreshControl={<RefreshControl refreshing={loading && !!value} onRefresh={refresh} colors={[UI.blue]} progressViewOffset={chrome.paddingTop - 10} />}>
      <ZipPageTitle title="Subjects" subtitle={`${subjects.length} registered courses`} savedAt={savedAt} loading={loading} onReload={refresh} />
      <RecordNote empty={!subjects.length} loading={loading} error={error} emptyText="No registered subjects were found." onRetry={refresh} />

      {subjects.length ? (
        <View style={styles.card}>
          {subjects.map((item, index) => {
            const expanded = openCode === `${item.code}-${index}`;
            const last = index === subjects.length - 1;
            return (
              <View key={`${item.code}-${index}`} style={!last && styles.divider}>
                <TouchableOpacity style={styles.row} activeOpacity={0.75} onPress={() => setOpenCode(expanded ? null : `${item.code}-${index}`)} accessibilityRole="button" accessibilityState={{ expanded }}>
                  <Text style={styles.name}>{item.name}</Text>
                  <Text style={styles.credit}>{item.credit ? `${item.credit} cr` : '—'}</Text>
                  <Text style={styles.plus}>{expanded ? '−' : '+'}</Text>
                </TouchableOpacity>
                {expanded ? (
                  <View style={styles.details}>
                    <Text style={styles.meta}>
                      {[item.code, item.ltp ? `LTP ${item.ltp}` : '', item.semester ? `Sem ${item.semester}` : ''].filter(Boolean).join(' · ')}
                    </Text>
                    {item.faculty ? <Text style={styles.faculty}>{item.faculty}</Text> : null}
                    {item.classrooms ? <View style={styles.roomBadge}><Text style={styles.roomText}>{item.classrooms}</Text></View> : null}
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
  name: { flex: 1, fontSize: 14, fontWeight: '600', color: UI.ink },
  credit: { fontSize: 13, fontWeight: '800', color: UI.blue },
  plus: { fontSize: 17, fontWeight: '600', color: UI.blue, width: 16, textAlign: 'center' },
  details: { paddingBottom: 14, gap: 6 },
  meta: { fontSize: 12, color: UI.muted, fontWeight: '500' },
  faculty: { fontSize: 12, color: UI.ink, fontWeight: '600' },
  roomBadge: { alignSelf: 'flex-start', backgroundColor: UI.bgSoft, paddingHorizontal: 9, paddingVertical: 4, borderRadius: 8 },
  roomText: { fontSize: 11, fontWeight: '700', color: UI.blue }
});