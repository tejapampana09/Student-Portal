import { useState } from 'react';
import { ActivityIndicator, Keyboard, RefreshControl, ScrollView, TouchableOpacity, View } from 'react-native';
import { toPortalError } from '@/portal/http/errors';
import { submitAttendanceCode, type CodeOutcome } from '@/portal/submissions/attendanceCode';
import { load, useRecord } from '@/records/records';
import { track } from '@/shared/lib/analytics';
import { createStyles } from '@/shared/lib/scale';
import { RecordNote } from '@/shared/ui/RecordNote';
import { Text, TextInput } from '@/shared/ui/Text';
import { Fingerprint } from '@/shared/ui/icons';
import { toast } from '@/shared/ui/toast';
import { UI, useChromePadding } from '@/shared/ui/theme';

type Notice = { good: boolean; text: string };

export function AttendanceCodeScreen() {
  const chrome = useChromePadding();
  const today = useRecord('today');
  const [code, setCode] = useState('');
  const [sending, setSending] = useState(false);
  const [notice, setNotice] = useState<Notice | null>(null);
  const records = today.value ?? [];

  const handleChange = (raw: string) => {
    const clean = raw.toUpperCase();
    const first = clean.charAt(0).replace(/[^A-Z]/g, '');
    const rest = clean.slice(1).replace(/[^0-9]/g, '').slice(0, 6);
    setCode(first + rest);
  };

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
    <ScrollView
      contentContainerStyle={[styles.content, chrome]}
      keyboardShouldPersistTaps="always"
      refreshControl={<RefreshControl refreshing={today.loading && !!today.value} onRefresh={today.refresh} colors={[UI.blue]} progressViewOffset={chrome.paddingTop - 10} />}
    >
      <View style={styles.headerBlock}>
        <Text style={styles.title}>Mark Attendance</Text>
        <Text style={styles.subtitle}>Enter code announced in class</Text>
      </View>

      <View style={styles.form}>
        <Text style={styles.fieldLabel}>Attendance Code</Text>
        <TextInput
          style={styles.codeInput}
          value={code}
          onChangeText={handleChange}
          placeholder="A 1 2 3 4 5 6"
          placeholderTextColor="rgba(100,116,139,0.4)"
          autoCapitalize="characters"
          autoCorrect={false}
          maxLength={7}
          editable={!sending}
          returnKeyType="done"
          onSubmitEditing={submit}
          cursorColor="#2563EB"
        />

        <TouchableOpacity style={[styles.submitBtn, sending && styles.busy]} onPress={submit} disabled={sending} accessibilityRole="button">
          {sending ? (
            <ActivityIndicator color="#FFFFFF" />
          ) : (
            <>
              <Fingerprint size={18} color="#FFFFFF" />
              <Text style={styles.submitText}>Mark Attendance</Text>
            </>
          )}
        </TouchableOpacity>

        {notice ? (
          <View style={[styles.noticeBox, notice.good ? styles.noticeGood : styles.noticeBad]}>
            <Text style={[styles.noticeText, notice.good ? styles.good : styles.bad]} accessibilityLiveRegion="polite">{notice.text}</Text>
          </View>
        ) : null}
      </View>

      <View style={styles.hr} />

      <Text style={styles.sectionTitle}>Today’s Attendance</Text>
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
  content: { paddingHorizontal: 16, gap: 16 },
  headerBlock: { gap: 2 },
  title: { fontSize: 22, fontWeight: '700', color: '#0F172A', letterSpacing: -0.4 },
  subtitle: { fontSize: 12, color: '#64748B', fontWeight: '400' },
  form: { gap: 12 },
  fieldLabel: { fontSize: 11, fontWeight: '700', color: '#64748B', letterSpacing: 1, textTransform: 'uppercase' },
  codeInput: { height: 60, borderRadius: 18, borderWidth: 1, borderColor: '#CBD5E1', backgroundColor: '#FFFFFF', textAlign: 'center', fontSize: 20, fontWeight: '700', fontFamily: 'monospace', letterSpacing: 6, color: '#0F172A' },
  submitBtn: { height: 52, borderRadius: 18, backgroundColor: '#0F172A', flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, shadowColor: '#0F172A', shadowOpacity: 0.16, shadowRadius: 8, shadowOffset: { width: 0, height: 4 }, elevation: 3 },
  busy: { opacity: 0.65 },
  submitText: { color: '#FFFFFF', fontSize: 13, fontWeight: '700', letterSpacing: 1, textTransform: 'uppercase' },
  noticeBox: { padding: 12, borderRadius: 14 },
  noticeGood: { backgroundColor: '#DCFCE7' },
  noticeBad: { backgroundColor: '#FEE2E2' },
  noticeText: { fontSize: 12.5, fontWeight: '600', textAlign: 'center', lineHeight: 18 },
  good: { color: '#059669' },
  bad: { color: '#DC2626' },
  hr: { height: 1, backgroundColor: '#E2E8F0', marginVertical: 2 },
  sectionTitle: { fontSize: 16, fontWeight: '700', color: '#0F172A' },
  listCard: { backgroundColor: '#FFFFFF', borderRadius: 18, borderWidth: 1, borderColor: '#E2E8F0', paddingHorizontal: 14 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 14 },
  divider: { borderBottomWidth: 1, borderBottomColor: '#F1F5F9' },
  hour: { fontSize: 12, fontWeight: '600', color: '#64748B', minWidth: 26 },
  subject: { flex: 1, fontSize: 13.5, fontWeight: '600', color: '#0F172A' },
  badge: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999 },
  badgeText: { fontSize: 11, fontWeight: '700' },
  present: { backgroundColor: '#DCFCE7' },
  absent: { backgroundColor: '#FEE2E2' },
});