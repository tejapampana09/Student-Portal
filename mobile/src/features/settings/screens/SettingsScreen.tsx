import { useState } from 'react';
import { Linking, ScrollView, Switch, TouchableOpacity, View } from 'react-native';
import { useRouter } from 'expo-router';
import { AccountsDialog, PasswordDialog } from '@/features/account';
import { cancelClassReminders, getRemindersEnabled, saveRemindersEnabled, syncClassReminders } from '@/features/profile';
import { session } from '@/portal/client';
import { toPortalError } from '@/portal/http/errors';
import { clearHistory } from '@/records/history';
import { clearRecords, useRecord } from '@/records/records';
import { APP_NAME, APP_VERSION, SUPPORT_EMAIL } from '@/shared/config/app';
import { createStyles } from '@/shared/lib/scale';
import { useStore } from '@/shared/lib/store';
import { Chips } from '@/shared/ui/Chips';
import { Dialog } from '@/shared/ui/Dialog';
import { Text } from '@/shared/ui/Text';
import { Bell, ChevronRight, LogOut, RefreshCw, Trash2, User } from '@/shared/ui/icons';
import { toast } from '@/shared/ui/toast';
import { useChromePadding } from '@/shared/ui/theme';
import { setPreferences, usePreferences, type StartPage } from '@/storage/preferences';
import { getSavedAccounts, removeAccount, sameAccount, type SavedAccount } from '@/storage/vault';

type Question = { title: string; message: string; action: string; run: () => void };

const START_PAGES: { value: StartPage; label: string }[] = [
  { value: 'last', label: 'Last opened' },
  { value: 'attendance', label: 'Attendance' },
  { value: 'timetable', label: 'Timetable' },
  { value: 'submit-code', label: 'Capture' },
];

function openLink(url: string): void {
  Linking.openURL(url).catch(() => toast.error('No app on this phone can open that link.'));
}

export function SettingsScreen() {
  const router = useRouter();
  const chrome = useChromePadding();
  const { account } = useStore(session.state);
  const { startPage } = usePreferences();
  const { value: schedule } = useRecord('schedule');
  const [accounts, setAccounts] = useState<SavedAccount[]>(getSavedAccounts);
  const [question, setQuestion] = useState<Question | null>(null);
  const [accountsOpen, setAccountsOpen] = useState(false);
  const [passwordOpen, setPasswordOpen] = useState(false);
  const [confirmLogout, setConfirmLogout] = useState(false);
  const [renewing, setRenewing] = useState(false);
  const [reminders, setReminders] = useState(() => getRemindersEnabled(account));
  const [togglingReminders, setTogglingReminders] = useState(false);

  const toggleReminders = async (next: boolean) => {
    if (!account || togglingReminders) return;
    setTogglingReminders(true);
    try {
      if (next) {
        const count = await syncClassReminders(schedule, true);
        saveRemindersEnabled(account, true);
        setReminders(true);
        toast.success(`Scheduled ${count} class reminder${count === 1 ? '' : 's'} for the next 7 days.`);
      } else {
        await cancelClassReminders();
        saveRemindersEnabled(account, false);
        setReminders(false);
        toast.info('Class reminders turned off.');
      }
    } catch (failure) {
      toast.error(failure instanceof Error ? failure.message : 'Could not update class reminders.');
    } finally {
      setTogglingReminders(false);
    }
  };

  const relogin = async () => {
    setRenewing(true);
    try {
      await session.renew();
      toast.success('You are signed in again.');
    } catch (failure) {
      const known = toPortalError(failure);
      if (known.kind === 'credentials') setPasswordOpen(true);
      else if (known.kind !== 'cancelled') toast.error(known.message);
    } finally {
      setRenewing(false);
    }
  };

  const forget = (username: string) => {
    setAccounts(removeAccount(username));
    clearRecords(username);
    clearHistory(username);
    if (account && sameAccount(username, account)) session.signOut();
  };

  const clearSaved = () => {
    if (!account) return;
    clearRecords(account);
    clearHistory(account);
    toast.success('Saved data cleared. It downloads again when you open a page.');
  };

  const links = [
    { label: 'Privacy policy', open: () => router.push('/privacy') },
    { label: 'Terms of service', open: () => router.push('/terms') },
    { label: 'Report a problem by email', open: () => openLink(`mailto:${SUPPORT_EMAIL}?subject=${encodeURIComponent(`${APP_NAME} ${APP_VERSION}`)}`) }
  ];

  return (
    <ScrollView contentContainerStyle={[styles.content, chrome]}>
      <View style={styles.headerBlock}>
        <Text style={styles.pageTitle}>Settings</Text>
        <Text style={styles.pageSubtitle}>{APP_NAME} {APP_VERSION}</Text>
      </View>

      <Text style={styles.sectionTitle}>On this device</Text>
      <View style={styles.cardFlush}>
        <View style={[styles.actionRow, styles.divider]}>
          <Bell size={18} color="#2563EB" />
          <View style={styles.actionTextWrap}>
            <Text style={styles.actionTitle}>Class reminders</Text>
            <Text style={styles.actionSub}>10 min before class · Next 7 days</Text>
          </View>
          <Switch
            value={reminders}
            onValueChange={value => void toggleReminders(value)}
            disabled={togglingReminders}
            trackColor={{ false: '#CBD5E1', true: '#2563EB' }}
            thumbColor="#FFFFFF"
            accessibilityLabel="Class reminders"
          />
        </View>
        <TouchableOpacity style={[styles.actionRow, styles.divider]} onPress={relogin} disabled={renewing} accessibilityRole="button">
          <RefreshCw size={18} color="#2563EB" />
          <Text style={styles.actionText}>{renewing ? 'Connecting…' : 'Reconnect session'}</Text>
          <ChevronRight size={17} color="#94A3B8" />
        </TouchableOpacity>
        <TouchableOpacity style={styles.actionRow} onPress={() => setAccountsOpen(true)} accessibilityRole="button">
          <User size={18} color="#2563EB" />
          <Text style={styles.actionText}>Switch account</Text>
          <ChevronRight size={17} color="#94A3B8" />
        </TouchableOpacity>
      </View>

      <View style={styles.card}>
        <Text style={styles.title}>Open the app on</Text>
        <Chips options={START_PAGES} selected={startPage} onSelect={value => setPreferences({ startPage: value })} />
      </View>

      <View style={styles.card}>
        <Text style={styles.title}>Saved accounts</Text>
        {accounts.map(({ username, studentName }) => (
          <View key={username} style={styles.line}>
            <View style={styles.names}>
              <Text style={styles.account}>{username}</Text>
              {studentName ? <Text style={styles.text}>{studentName}</Text> : null}
            </View>
            <TouchableOpacity onPress={() => setQuestion({ title: `Remove ${username}?`, message: 'Its password, saved pages and attendance history are deleted from this phone.', action: 'Remove', run: () => forget(username) })} hitSlop={8} accessibilityLabel={`Remove ${username}`}>
              <Trash2 size={18} color="#DC2626" />
            </TouchableOpacity>
          </View>
        ))}
        <TouchableOpacity style={styles.button} onPress={() => setQuestion({ title: 'Clear saved data?', message: 'Saved pages and the attendance history for this account are deleted. You stay signed in.', action: 'Clear', run: clearSaved })} accessibilityRole="button">
          <Text style={styles.buttonText}>Clear saved data for this account</Text>
        </TouchableOpacity>
      </View>

      <View style={styles.cardFlush}>
        {links.map(({ label, open }, idx) => (
          <TouchableOpacity key={label} style={[styles.link, idx < links.length - 1 && styles.divider]} onPress={open} accessibilityRole="link">
            <Text style={styles.linkText}>{label}</Text>
            <ChevronRight size={17} color="#94A3B8" />
          </TouchableOpacity>
        ))}
      </View>

      <TouchableOpacity style={styles.signOut} onPress={() => setConfirmLogout(true)} accessibilityRole="button">
        <LogOut size={18} color="#DC2626" />
        <Text style={styles.signOutText}>Sign out</Text>
      </TouchableOpacity>

      <AccountsDialog visible={accountsOpen} onClose={() => setAccountsOpen(false)} />
      <PasswordDialog account={account ?? ''} visible={passwordOpen} onClose={() => setPasswordOpen(false)} />
      <Dialog
        visible={confirmLogout}
        title="Sign out?"
        message="Your account stays in the saved accounts list on this device."
        onClose={() => setConfirmLogout(false)}
        cancelLabel="Cancel"
        confirmLabel="Sign out"
        onConfirm={() => {
          setConfirmLogout(false);
          void cancelClassReminders().catch(() => {});
          session.signOut();
        }}
      />
      <Dialog visible={!!question} title={question?.title ?? ''} message={question?.message} onClose={() => setQuestion(null)} cancelLabel="Cancel" confirmLabel={question?.action} onConfirm={() => { question?.run(); setQuestion(null); }} />
    </ScrollView>
  );
}

const styles = createStyles({
  content: { paddingHorizontal: 16, gap: 13 },
  headerBlock: { gap: 2 },
  pageTitle: { fontSize: 22, fontWeight: '700', color: '#0F172A', letterSpacing: -0.5, lineHeight: 28 },
  pageSubtitle: { fontSize: 12, color: '#64748B', fontWeight: '400' },
  sectionTitle: { fontSize: 14, fontWeight: '700', color: '#0F172A', marginTop: 2, marginBottom: -4 },
  card: { backgroundColor: '#FFFFFF', borderRadius: 18, borderWidth: 1, borderColor: '#E2E8F0', padding: 16, gap: 12 },
  cardFlush: { backgroundColor: '#FFFFFF', borderRadius: 18, borderWidth: 1, borderColor: '#E2E8F0', paddingHorizontal: 16 },
  divider: { borderBottomWidth: 1, borderBottomColor: '#F1F5F9' },
  actionRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 14 },
  actionTextWrap: { flex: 1 },
  actionTitle: { fontSize: 13.5, fontWeight: '600', color: '#0F172A' },
  actionText: { flex: 1, fontSize: 13.5, fontWeight: '600', color: '#0F172A' },
  actionSub: { fontSize: 11, fontWeight: '400', color: '#64748B', marginTop: 1 },
  line: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  names: { flex: 1 },
  title: { fontSize: 14, fontWeight: '700', color: '#0F172A' },
  text: { fontSize: 12, color: '#64748B', lineHeight: 17, marginTop: 2 },
  account: { fontSize: 13, fontFamily: 'monospace', fontWeight: '600', color: '#0F172A' },
  button: { height: 42, borderRadius: 12, backgroundColor: '#EFF6FF', borderWidth: 1, borderColor: '#DBEAFE', alignItems: 'center', justifyContent: 'center' },
  buttonText: { fontSize: 12.5, fontWeight: '600', color: '#2563EB' },
  link: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 14 },
  linkText: { flexShrink: 1, fontSize: 13.5, fontWeight: '600', color: '#0F172A' },
  signOut: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, paddingVertical: 14, borderRadius: 16, backgroundColor: '#FEF2F2', borderWidth: 1, borderColor: '#FECACA', marginTop: 2 },
  signOutText: { fontSize: 13.5, fontWeight: '700', color: '#DC2626' },
});