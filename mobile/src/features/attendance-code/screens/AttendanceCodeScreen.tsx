import { useState } from 'react';
import { ActivityIndicator, Keyboard, RefreshControl, ScrollView, TouchableOpacity, View } from 'react-native';
import { toPortalError } from '@/portal/http/errors';
import { submitAttendanceCode, type CodeOutcome } from '@/portal/submissions/attendanceCode';
import { load, useRecord } from '@/records/records';
import { track } from '@/shared/lib/analytics';
import { createStyles } from '@/shared/lib/scale';
import { RecordNote } from '@/shared/ui/RecordNote';
import { Text } from '@/shared/ui/Text';
import { ZipPageTitle } from '@/shared/ui/ZipUI';
import { toast } from '@/shared/ui/toast';
import { UI } from '@/shared/ui/theme';
import { CodeInput } from '../components/CodeInput';

type Notice = { good: boolean; text: string };

export function AttendanceCodeScreen() {
  const today = useRecord('today');
  const [code, setCode] = useState('');
  const [sending, setSending] = useState(false);
  const [notice, setNotice] = useState<Notice | null>(null);
  const records = today.value ?? [];

  const finish = (outcome: CodeOutcome) => {
    const good = outcome.status === 'captured' || outcome.status === 'already';
    setNotice({ good, text: outcome.message });
    if (good) {
      setCode('');
      toast.success(outcome.message);
    }
    if (good || outcome.status === 'unreadable') void today.refresh();
    if (good) void load('attendance', '', true);
  };

  const submit = async () => {
    if (sending) return;
    if (!code) {
      setNotice({ good: false, text: 'Enter the code first.' });
      return;
    }
    Keyboard.dismiss();
    setSending(true);
    setNotice(null);
    try {
      const outcome = await submitAttendanceCode(code);
      track('attendance_code', { result: outcome.status });
      finish(outcome);
    } catch (error) {
      const known = toPortalError(error);
      track('attendance_code', { result: known.kind });
      const uncertain = known.kind === 'timeout' || known.kind === 'offline' || known.kind === 'connection';
      setNotice({ good: false, text: uncertain ? `${known.message} Your code is still here. Check today's list before sending it again.` : known.message });
      if (uncertain) void today.refresh();
    } finally {
      setSending(false);
    }
  };

  return (
    <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="always" refreshControl={<RefreshControl refreshing={today.loading && !!today.value} onRefresh={today.refresh} colors={[UI.blue]} />}>
      <ZipPageTitle title="Capture" subtitle="Submit your class attendance code" savedAt={today.savedAt} loading={today.loading} onReload={today.refresh} />

      <View style={styles.card}>
        <CodeInput value={code} onChange={setCode} onSubmit={submit} editable={!sending} />
        <TouchableOpacity style={[styles.button, sending && styles.buttonBusy]} onPress={submit} disabled={sending} accessibilityRole="button">
          {sending ? <ActivityIndicator color="#FFF" /> : <Text style={styles.buttonText}>Submit code</Text>}
        </TouchableOpacity>
        {notice ? (
          <View style={[styles.noticeBox, notice.good ? styles.noticeGood : styles.noticeBad]}>
            <Text style={[styles.notice, notice.good ? styles.good : styles.bad]} accessibilityLiveRegion="polite">{notice.text}</Text>
          </View>
        ) : null}
      </View>

      <Text style={styles.sectionTitle}>Marked today</Text>
      <RecordNote empty={!records.length} loading={today.loading} error={today.error} emptyText="No attendance has been marked for today yet." onRetry={today.refresh} />

      {records.length ? (
        <View style={styles.listCard}>
          {records.map((item, index) => (
            <View key={`${item.subject}-${item.hour}-${index}`} style={[styles.row, index < records.length - 1 && styles.divider]}>
              <Text style={styles.hour}>#{item.hour}</Text>
              <Text style={styles.subject} numberOfLines={2}>{item.subject}</Text>
              <View style={[styles.badge, item.status === 'P' ? styles.present : styles.absent]}>
                <Text style={[styles.badgeText, item.status === 'P' ? styles.good : styles.bad]}>{item.status === 'P' ? 'Present' : 'Absent'}</Text>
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
  card: { backgroundColor: UI.surface, borderRadius: 20, padding: 16, borderWidth: 1, borderColor: UI.border, gap: 12, shadowColor: '#193E73', shadowOpacity: 0.04, shadowRadius: 10, shadowOffset: { width: 0, height: 3 }, elevation: 1 },
  button: { backgroundColor: UI.blue, height: 52, borderRadius: 16, alignItems: 'center', justifyContent: 'center', shadowColor: UI.blue, shadowOpacity: 0.22, shadowRadius: 10, shadowOffset: { width: 0, height: 4 }, elevation: 3 },
  buttonBusy: { opacity: 0.65 },
  buttonText: { color: '#FFFFFF', fontWeight: '800', fontSize: 15 },
  noticeBox: { padding: 12, borderRadius: 12 },
  noticeGood: { backgroundColor: UI.goodBg },
  noticeBad: { backgroundColor: UI.badBg },
  notice: { fontSize: 13, fontWeight: '700', textAlign: 'center', lineHeight: 19 },
  good: { color: UI.good },
  bad: { color: UI.bad },
  sectionTitle: { fontSize: 19, fontWeight: '800', color: UI.ink, letterSpacing: -0.4, marginTop: 4 },
  listCard: { backgroundColor: UI.surface, borderRadius: 19, borderWidth: 1, borderColor: UI.border, paddingHorizontal: 16 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 14 },
  divider: { borderBottomWidth: 1, borderBottomColor: UI.border },
  hour: { fontSize: 12, fontWeight: '700', color: UI.muted, minWidth: 26 },
  subject: { flex: 1, fontSize: 14, fontWeight: '600', color: UI.ink },
  badge: { paddingHorizontal: 10, paddingVertical: 5, borderRadius: 9 },
  badgeText: { fontSize: 12, fontWeight: '800' },
  present: { backgroundColor: UI.goodBg },
  absent: { backgroundColor: UI.badBg }
});