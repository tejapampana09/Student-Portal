import { type ComponentRef, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, AppState, Keyboard, RefreshControl, ScrollView, type TextInput as NativeTextInput, TouchableOpacity, View } from 'react-native';
import { useFocusEffect, useLocalSearchParams } from 'expo-router';
import { AddAccountDialog } from '@/features/account';
import { session } from '@/portal/client';
import { toPortalError } from '@/portal/http/errors';
import { prewarmAttendanceSessions, submitAttendanceCode, submitAttendanceCodeForAccount, type CodeOutcome } from '@/portal/submissions/attendanceCode';
import { load, useRecord } from '@/records/records';
import { MAX_SAVED_ACCOUNTS } from '@/shared/config/app';
import { track } from '@/shared/lib/analytics';
import { readClipboardText } from '@/shared/lib/quickTools';
import { createStyles } from '@/shared/lib/scale';
import { useStore } from '@/shared/lib/store';
import { RecordNote } from '@/shared/ui/RecordNote';
import { Text, TextInput } from '@/shared/ui/Text';
import { ClipboardPaste, Fingerprint, Plus, Users, X } from '@/shared/ui/icons';
import { toast } from '@/shared/ui/toast';
import { UI, useChromePadding } from '@/shared/ui/theme';
import { getSavedAccounts, sameAccount, type SavedAccount } from '@/storage/vault';
import { extractAttendanceCode } from '../lib/codeExtract';

type Notice = { good: boolean; text: string };
type MultiResult = {
  username: string;
  status: 'Sending' | 'Success' | 'Check' | 'Failed';
  message: string;
};

export function AttendanceCodeScreen() {
  const chrome = useChromePadding();
  const { autofocus, code: incomingCode } = useLocalSearchParams<{ autofocus?: string; code?: string }>();
  const codeInputRef = useRef<ComponentRef<typeof NativeTextInput> | null>(null);
  const { account: activeAccount } = useStore(session.state);
  const today = useRecord('today');
  const [code, setCode] = useState('');
  const [clipboardValue, setClipCode] = useState<string | null>(null);
  const clipCode = clipboardValue !== code ? clipboardValue : null;
  const submitting = useRef(false);
  const [sending, setSending] = useState(false);
  const [notice, setNotice] = useState<Notice | null>(null);
  const [savedAccounts, setSavedAccounts] = useState<SavedAccount[]>(getSavedAccounts);
  const [selectedUsernames, setSelectedUsernames] = useState<string[]>(() => getSavedAccounts().map(acc => acc.username));
  const [multiResults, setMultiResults] = useState<MultiResult[]>([]);
  const [addOpen, setAddOpen] = useState(false);
  const records = today.value ?? [];

  // Only focus/resume may read the clipboard. Editing the input must not
  // restart the focus effect or clear the previous submission result.
  const checkClipboard = useCallback(async () => {
    const raw = await readClipboardText().catch(() => '');
    setClipCode(extractAttendanceCode(raw, false));
  }, []);

  useFocusEffect(
    useCallback(() => {
      const list = getSavedAccounts();
      setSavedAccounts(list);
      setSelectedUsernames(current => {
        const valid = list.map(acc => acc.username);
        const kept = current.filter(name => valid.some(v => sameAccount(v, name)));
        return kept.length ? kept : valid;
      });
      const secondaries = list
        .filter(acc => !activeAccount || !sameAccount(acc.username, activeAccount))
        .map(({ username, password }) => ({ username, password }));
      prewarmAttendanceSessions(secondaries);
      void checkClipboard();
      const sub = AppState.addEventListener('change', state => {
        if (state === 'active') void checkClipboard();
      });
      const timer = setInterval(() => {
        const latest = getSavedAccounts();
        const others = latest
          .filter(acc => !activeAccount || !sameAccount(acc.username, activeAccount))
          .map(({ username, password }) => ({ username, password }));
        prewarmAttendanceSessions(others);
      }, 8 * 60 * 1000);
      return () => {
        sub.remove();
        clearInterval(timer);
        setNotice(null);
        setMultiResults([]);
      };
    }, [activeAccount, checkClipboard])
  );

  // Auto-hide transient submission status like SRM HRDSystem (6s success, 8s failure).
  useEffect(() => {
    if (sending || (!notice && !multiResults.length)) return;
    const allGood = (notice ? notice.good : true) && multiResults.every(r => r.status === 'Success');
    const id = setTimeout(() => {
      setNotice(null);
      setMultiResults([]);
    }, allGood ? 6000 : 8000);
    return () => clearTimeout(id);
  }, [notice, multiResults, sending]);

  // Open keyboard automatically when triggered from Android Quick Settings Tile or Shake-to-Capture.
  useEffect(() => {
    if (!autofocus) return;
    const id = setTimeout(() => {
      codeInputRef.current?.focus();
    }, 240);
    return () => clearTimeout(id);
  }, [autofocus]);

  // Pre-fill code when launched from WhatsApp/Telegram notification action button (`Submit XXXX`).
  useEffect(() => {
    if (!incomingCode || submitting.current) return;
    const parsed = extractAttendanceCode(incomingCode, false);
    if (!parsed) return;
    const id = setTimeout(() => {
      if (submitting.current) return;
      setCode(parsed);
      setClipCode(null);
      toast.info(`Code ${parsed} ready — tap Mark Attendance!`);
    }, 80);
    return () => clearTimeout(id);
  }, [incomingCode]);

  const clearStatus = () => {
    setNotice(null);
    setMultiResults([]);
  };

  const selectedTargets = useMemo(
    () => savedAccounts.filter(acc => selectedUsernames.some(name => sameAccount(name, acc.username))),
    [savedAccounts, selectedUsernames]
  );

  const toggleAccount = (username: string) => {
    clearStatus();
    setSelectedUsernames(current => {
      const exists = current.some(name => sameAccount(name, username));
      if (exists) return current.filter(name => !sameAccount(name, username));
      return [...current, username];
    });
  };

  const toggleAll = () => {
    clearStatus();
    if (selectedTargets.length === savedAccounts.length) {
      const fallback = activeAccount
        ? savedAccounts.find(acc => sameAccount(acc.username, activeAccount))?.username ?? savedAccounts[0]?.username
        : savedAccounts[0]?.username;
      setSelectedUsernames(fallback ? [fallback] : []);
    } else {
      setSelectedUsernames(savedAccounts.map(acc => acc.username));
    }
  };

  const handleAdded = (added: SavedAccount, updated: SavedAccount[]) => {
    setSavedAccounts(updated);
    setSelectedUsernames(current => (
      current.some(name => sameAccount(name, added.username)) ? current : [...current, added.username]
    ));
    prewarmAttendanceSessions([{ username: added.username, password: added.password }]);
  };

  const handleChange = (raw: string) => {
    clearStatus();
    const clean = raw.toUpperCase();
    const first = clean.charAt(0).replace(/[^A-Z]/g, '');
    const rest = clean.slice(1).replace(/[^0-9]/g, '').slice(0, 6);
    setCode(first + rest);
  };

  const isGoodOutcome = (outcome: CodeOutcome) => outcome.status === 'captured' || outcome.status === 'already';

  const submit = async () => {
    // Keyboard submit and a button tap may arrive before React commits the disabled state.
    if (submitting.current) return;
    if (!code) {
      setNotice({ good: false, text: 'Enter the code first.' });
      return;
    }
    const targets = selectedTargets.map(({ username, password }) => {
      const isCurrent = !!activeAccount && sameAccount(username, activeAccount);
      return {
        username,
        isCurrent,
        send: isCurrent
          ? () => submitAttendanceCode(code)
          : () => submitAttendanceCodeForAccount({ username, password }, code),
      };
    });
    // Never replace an explicitly empty selection with an unintended account.
    if (!targets.length && activeAccount && savedAccounts.length <= 1) {
      targets.push({ username: activeAccount, isCurrent: true, send: () => submitAttendanceCode(code) });
    }
    if (!targets.length) {
      setNotice({ good: false, text: 'Select at least one account.' });
      return;
    }
    const singleActive = targets.length === 1 && targets[0].isCurrent;
    submitting.current = true;
    setSending(true);
    setNotice(null);
    setClipCode(null);
    const initial = targets.map(({ username }): MultiResult =>
      ({ username, status: 'Sending', message: 'Waiting for confirmation…' }));
    setMultiResults(singleActive ? [] : initial);
    Keyboard.dismiss();

    try {
      const results = await Promise.all(targets.map(async ({ username, isCurrent, send }, index): Promise<MultiResult> => {
        let result: MultiResult;
        try {
          const outcome = await send();
          track('attendance_code', { result: outcome.status, ...(!singleActive && { multi: 1 }) });
          result = {
            username,
            status: isGoodOutcome(outcome) ? 'Success' : outcome.status === 'unreadable' ? 'Check' : 'Failed',
            message: outcome.message,
          };
        } catch (error) {
          const known = toPortalError(error);
          track('attendance_code', { result: known.kind, ...(!singleActive && { multi: 1 }) });
          const uncertain = ['timeout', 'offline', 'connection', 'server', 'format'].includes(known.kind);
          result = {
            username,
            status: uncertain ? 'Check' : 'Failed',
            message: uncertain ? 'No confirmation. Check attendance before sending again.' : known.message,
          };
        }

        if (!singleActive) {
          // Publish individual replies immediately, keeping the original display order.
          setMultiResults(rows => rows.map((row, i) => i === index ? result : row));
        }
        if (isCurrent && result.status !== 'Failed') void today.refresh();
        if (isCurrent && result.status === 'Success') void load('attendance', '', true);
        return result;
      }));

      const okCount = results.filter(row => row.status === 'Success').length;
      const allGood = okCount === results.length;
      if (allGood) setCode(current => current === code ? '' : current);
      if (singleActive) {
        setNotice({ good: allGood, text: results[0].message });
        if (allGood) toast.success(results[0].message);
      } else if (allGood) {
        toast.success(`Captured for all ${okCount} accounts!`);
      } else if (okCount > 0) {
        toast.info(`Confirmed for ${okCount} of ${results.length} accounts. Check the remaining results.`);
      } else {
        toast.error(results[0].message);
      }
    } finally {
      submitting.current = false;
      setSending(false);
    }
  };

  const canAddMore = savedAccounts.length < MAX_SAVED_ACCOUNTS;
  const isMultiSelected = selectedTargets.length > 1;

  return (
    <>
      <ScrollView
        contentContainerStyle={[styles.content, chrome]}
        keyboardShouldPersistTaps="always"
        refreshControl={<RefreshControl refreshing={today.loading && !!today.value} onRefresh={today.refresh} colors={[UI.blue]} progressViewOffset={chrome.paddingTop - 10} />}
      >
        <View style={styles.headerRow}>
          <View style={styles.headerBlock}>
            <Text style={styles.title}>Mark Attendance</Text>
            <Text style={styles.subtitle}>Enter code announced in class</Text>
          </View>
          {savedAccounts.length > 1 ? (
            <View style={styles.multiBadge}>
              <Users size={12} color="#2563EB" />
              <Text style={styles.multiBadgeText}>Multi ({savedAccounts.length})</Text>
            </View>
          ) : (
            <TouchableOpacity style={styles.addChip} activeOpacity={0.78} disabled={sending} onPress={() => setAddOpen(true)} accessibilityRole="button" accessibilityLabel="Add account for multi-capture">
              <Plus size={13} color="#2563EB" />
              <Text style={styles.addChipText}>Add</Text>
            </TouchableOpacity>
          )}
        </View>

        {savedAccounts.length > 1 ? (
          <View style={styles.multiCard}>
            <View style={styles.multiHead}>
              <View style={styles.multiHeadLeft}>
                <Users size={14} color="#2563EB" />
                <Text style={styles.multiTitle}>
                  Submit for Accounts ({selectedTargets.length}/{savedAccounts.length})
                </Text>
              </View>
              <TouchableOpacity disabled={sending} onPress={toggleAll} hitSlop={8} accessibilityRole="button">
                <Text style={styles.multiLink}>
                  {selectedTargets.length === savedAccounts.length ? 'Only Active' : 'Select All'}
                </Text>
              </TouchableOpacity>
            </View>

            <View style={styles.chipWrap}>
              {savedAccounts.map(acc => {
                const selected = selectedTargets.some(item => sameAccount(item.username, acc.username));
                const isYou = !!activeAccount && sameAccount(acc.username, activeAccount);
                return (
                  <TouchableOpacity
                    key={acc.username}
                    style={[styles.accChip, selected && styles.accChipActive]}
                    activeOpacity={0.78}
                    disabled={sending}
                    onPress={() => toggleAccount(acc.username)}
                    accessibilityRole="checkbox"
                    accessibilityState={{ checked: selected, disabled: sending }}
                  >
                    <View style={[styles.chipDot, selected ? styles.chipDotActive : styles.chipDotIdle]} />
                    <Text style={[styles.accChipText, selected && styles.accChipTextActive]}>
                      {acc.username}
                    </Text>
                    {isYou ? (
                      <Text style={[styles.youTag, selected && styles.youTagActive]}>(You)</Text>
                    ) : null}
                  </TouchableOpacity>
                );
              })}

              {canAddMore ? (
                <TouchableOpacity style={styles.addChip} activeOpacity={0.78} disabled={sending} onPress={() => setAddOpen(true)} accessibilityRole="button">
                  <Plus size={13} color="#2563EB" />
                  <Text style={styles.addChipText}>Add</Text>
                </TouchableOpacity>
              ) : null}
            </View>
          </View>
        ) : null}

        <View style={styles.form}>
          <View style={styles.labelRow}>
            <Text style={styles.fieldLabel}>ATTENDANCE CODE</Text>
            {!sending && clipCode ? (
              <TouchableOpacity
                style={styles.clipChip}
                activeOpacity={0.8}
                onPress={() => {
                  clearStatus();
                  setCode(clipCode);
                  setClipCode(null);
                }}
                accessibilityRole="button"
                accessibilityLabel={`Paste attendance code ${clipCode}`}
              >
                <ClipboardPaste size={13} color="#2563EB" />
                <Text style={styles.clipChipText}>Paste {clipCode}</Text>
              </TouchableOpacity>
            ) : null}
          </View>
          <TextInput
            ref={codeInputRef}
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
                <Text style={styles.submitText} numberOfLines={1}>
                  {isMultiSelected ? `MARK ATTENDANCE (${selectedTargets.length})` : 'MARK ATTENDANCE'}
                </Text>
              </>
            )}
          </TouchableOpacity>

          {notice ? (
            <View style={[styles.noticeBox, notice.good ? styles.noticeGood : styles.noticeBad]}>
              <Text style={[styles.noticeText, notice.good ? styles.good : styles.bad]} accessibilityLiveRegion="polite">{notice.text}</Text>
              <TouchableOpacity onPress={clearStatus} hitSlop={8} accessibilityRole="button" accessibilityLabel="Dismiss status">
                <X size={15} color={notice.good ? '#059669' : '#DC2626'} />
              </TouchableOpacity>
            </View>
          ) : null}

          {multiResults.length > 0 ? (
            <View style={styles.resultsCard}>
              <View style={styles.resultsHeaderRow}>
                <Text style={styles.resultsHead}>SUBMISSION STATUS</Text>
                <TouchableOpacity disabled={sending} onPress={clearStatus} hitSlop={8} accessibilityRole="button" accessibilityLabel="Dismiss submission status">
                  <X size={15} color="#64748B" />
                </TouchableOpacity>
              </View>
              {multiResults.map((res, idx) => (
                <View key={res.username} style={[styles.resultRow, idx > 0 && styles.resultDivider]}>
                  <View style={styles.resultLeft}>
                    <View style={[styles.resultDot, res.status === 'Success' ? styles.dotGood : res.status === 'Failed' ? styles.dotBad : styles.dotNeutral]} />
                    <View style={styles.resultMeta}>
                      <Text style={styles.resultUser}>{res.username}</Text>
                      <Text style={styles.resultMsg} accessibilityLiveRegion="polite">{res.message}</Text>
                    </View>
                  </View>
                  <View style={[styles.badge, res.status === 'Success' ? styles.present : res.status === 'Failed' ? styles.absent : styles.pending]}>
                    <Text style={[styles.badgeText, res.status === 'Success' ? styles.good : res.status === 'Failed' ? styles.bad : styles.pendingText]}>
                      {res.status}
                    </Text>
                  </View>
                </View>
              ))}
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

      <AddAccountDialog visible={addOpen} onClose={() => setAddOpen(false)} onAdded={handleAdded} />
    </>
  );
}

const styles = createStyles({
  content: { paddingHorizontal: 16, gap: 15 },
  headerRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  headerBlock: { flex: 1, minWidth: 0, gap: 2 },
  title: { fontSize: 22, fontWeight: '700', color: '#0F172A', letterSpacing: -0.3 },
  subtitle: { fontSize: 12, color: '#64748B', fontWeight: '400' },
  multiBadge: { flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 10, paddingVertical: 5, borderRadius: 999, backgroundColor: '#EFF6FF', borderWidth: 1, borderColor: '#DBEAFE', flexShrink: 0 },
  multiBadgeText: { fontSize: 11, fontWeight: '600', color: '#2563EB' },
  multiCard: { backgroundColor: '#FFFFFF', borderRadius: 18, borderWidth: 1, borderColor: '#E2E8F0', padding: 14, gap: 10 },
  multiHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  multiHeadLeft: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  multiTitle: { fontSize: 12, fontWeight: '600', color: '#0F172A' },
  multiLink: { fontSize: 11.5, fontWeight: '600', color: '#2563EB' },
  chipWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  accChip: { flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 11, paddingVertical: 7, borderRadius: 12, backgroundColor: '#F8FAFC', borderWidth: 1, borderColor: '#CBD5E1' },
  accChipActive: { backgroundColor: '#2563EB', borderColor: '#2563EB' },
  chipDot: { width: 6, height: 6, borderRadius: 3 },
  chipDotIdle: { backgroundColor: '#94A3B8' },
  chipDotActive: { backgroundColor: '#6EE7B7' },
  accChipText: { fontSize: 11.5, fontFamily: 'monospace', fontWeight: '600', color: '#334155' },
  accChipTextActive: { color: '#FFFFFF' },
  youTag: { fontSize: 10, fontWeight: '500', color: '#64748B' },
  youTagActive: { color: 'rgba(255,255,255,0.85)' },
  addChip: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 12, paddingVertical: 7, borderRadius: 11, backgroundColor: '#EFF6FF', borderWidth: 1, borderColor: '#BFDBFE', flexShrink: 0 },
  addChipText: { fontSize: 11.5, fontWeight: '600', color: '#2563EB', paddingRight: 1 },
  multiInvite: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: '#FFFFFF', borderRadius: 16, borderWidth: 1, borderColor: '#E2E8F0', paddingHorizontal: 13, paddingVertical: 11 },
  inviteIcon: { width: 32, height: 32, borderRadius: 10, backgroundColor: '#EFF6FF', alignItems: 'center', justifyContent: 'center' },
  inviteText: { flex: 1, minWidth: 0 },
  inviteTitle: { fontSize: 12.5, fontWeight: '600', color: '#0F172A' },
  inviteSub: { fontSize: 10.5, color: '#64748B', marginTop: 1 },
  form: { gap: 12 },
  fieldLabel: { fontSize: 11, fontWeight: '700', color: '#64748B', letterSpacing: 0.9 },
  labelRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  clipChip: { flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 10, paddingVertical: 5, borderRadius: 999, backgroundColor: '#EFF6FF', borderWidth: 1, borderColor: '#BFDBFE' },
  clipChipText: { fontSize: 11.5, fontFamily: 'monospace', fontWeight: '700', color: '#2563EB' },
  codeInput: { height: 60, borderRadius: 18, borderWidth: 1, borderColor: '#CBD5E1', backgroundColor: '#FFFFFF', textAlign: 'center', fontSize: 20, fontWeight: '700', fontFamily: 'monospace', letterSpacing: 6, color: '#0F172A' },
  submitBtn: { height: 52, borderRadius: 18, backgroundColor: '#0F172A', flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, paddingHorizontal: 16, shadowColor: '#0F172A', shadowOpacity: 0.16, shadowRadius: 8, shadowOffset: { width: 0, height: 4 }, elevation: 3 },
  busy: { opacity: 0.65 },
  submitText: { color: '#FFFFFF', fontSize: 12.5, fontWeight: '700', letterSpacing: 0.6, paddingRight: 2, flexShrink: 0 },
  noticeBox: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 11, paddingHorizontal: 14, borderRadius: 14 },
  noticeGood: { backgroundColor: '#DCFCE7' },
  noticeBad: { backgroundColor: '#FEE2E2' },
  noticeText: { flex: 1, fontSize: 12.5, fontWeight: '600', lineHeight: 18 },
  resultsCard: { backgroundColor: '#FFFFFF', borderRadius: 16, borderWidth: 1, borderColor: '#E2E8F0', paddingHorizontal: 14, paddingTop: 12, paddingBottom: 4 },
  resultsHeaderRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 6 },
  resultsHead: { fontSize: 10.5, fontWeight: '700', color: '#64748B', letterSpacing: 0.8 },
  resultRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10, paddingVertical: 10 },
  resultDivider: { borderTopWidth: 1, borderTopColor: '#F1F5F9' },
  resultLeft: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: 9 },
  resultDot: { width: 8, height: 8, borderRadius: 4 },
  dotNeutral: { backgroundColor: UI.blue },
  pending: { backgroundColor: UI.bgSoft },
  pendingText: { color: UI.blue },
  dotGood: { backgroundColor: '#10B981' },
  dotBad: { backgroundColor: '#EF4444' },
  resultMeta: { flex: 1, minWidth: 0 },
  resultUser: { fontSize: 12, fontFamily: 'monospace', fontWeight: '700', color: '#0F172A' },
  resultMsg: { fontSize: 11, color: '#64748B', marginTop: 1 },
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
