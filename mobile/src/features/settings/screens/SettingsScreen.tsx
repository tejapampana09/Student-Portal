import { useState } from 'react';
import { Linking, ScrollView, TouchableOpacity, View } from 'react-native';
import { useRouter } from 'expo-router';
import { session } from '@/portal/client';
import { clearHistory } from '@/records/history';
import { clearRecords } from '@/records/records';
import { APP_NAME, APP_VERSION, SUPPORT_EMAIL } from '@/shared/config/app';
import { createStyles } from '@/shared/lib/scale';
import { useStore } from '@/shared/lib/store';
import { Chips } from '@/shared/ui/Chips';
import { Dialog } from '@/shared/ui/Dialog';
import { ScreenHeader } from '@/shared/ui/ScreenHeader';
import { Text } from '@/shared/ui/Text';
import { ChevronRight, Trash2 } from '@/shared/ui/icons';
import { toast } from '@/shared/ui/toast';
import { useChromePadding } from '@/shared/ui/theme';
import { setPreferences, usePreferences, type Navigation, type StartPage } from '@/storage/preferences';
import { getSavedAccounts, removeAccount, sameAccount, type SavedAccount } from '@/storage/vault';

type Question = { title: string; message: string; action: string; run: () => void };

const NAVIGATIONS: { value: Navigation; label: string }[] = [{ value: 'bottom', label: 'Bottom bar' }, { value: 'top', label: 'Top bar' }, { value: 'sidebar', label: 'Side bar' }];
const START_PAGES: { value: StartPage; label: string }[] = [{ value: 'last', label: 'Last opened' }, { value: 'attendance', label: 'Attendance' }, { value: 'timetable', label: 'Timetable' }, { value: 'submit-code', label: 'Capture' }];

function openLink(url: string): void {
  Linking.openURL(url).catch(() => toast.error('No app on this phone can open that link.'));
}

export function SettingsScreen() {
  const router = useRouter();
  const chrome = useChromePadding();
  const { account } = useStore(session.state);
  const { startPage, navigation } = usePreferences();
  const [accounts, setAccounts] = useState<SavedAccount[]>(getSavedAccounts);
  const [question, setQuestion] = useState<Question | null>(null);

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
      <ScreenHeader title="Settings" subtitle={`${APP_NAME} ${APP_VERSION}`} />

      <View style={styles.card}>
        <Text style={styles.title}>Open the app on</Text>
        <Chips options={START_PAGES} selected={startPage} onSelect={value => setPreferences({ startPage: value })} />
      </View>

      <View style={styles.card}>
        <Text style={styles.title}>Navigation</Text>
        <Chips options={NAVIGATIONS} selected={navigation} onSelect={value => setPreferences({ navigation: value })} />
        <Text style={styles.text}>Choose where the list of pages is shown.</Text>
      </View>

      <View style={styles.card}>
        <Text style={styles.title}>Saved accounts</Text>
        {accounts.map(({ username, studentName }) => (
          <View key={username} style={styles.line}>
            <View style={styles.names}>
              <Text style={styles.account}>{username}</Text>
              {studentName ? <Text style={styles.text}>{studentName}</Text> : null}
            </View>
            <TouchableOpacity onPress={() => setQuestion({ title: `Remove ${username}?`, message: 'Its password, saved pages and attendance history are deleted from this phone.', action: 'Remove', run: () => forget(username) })} hitSlop={8} accessibilityLabel={`Remove ${username}`}><Trash2 size={18} color="#B33140" /></TouchableOpacity>
          </View>
        ))}
        <TouchableOpacity style={styles.button} onPress={() => setQuestion({ title: 'Clear saved data?', message: 'Saved pages and the attendance history for this account are deleted. You stay signed in.', action: 'Clear', run: clearSaved })} accessibilityRole="button"><Text style={styles.buttonText}>Clear saved data for this account</Text></TouchableOpacity>
      </View>

      <View style={styles.card}>
        {links.map(({ label, open }) => (
          <TouchableOpacity key={label} style={styles.link} onPress={open} accessibilityRole="link">
            <Text style={styles.linkText}>{label}</Text>
            <ChevronRight size={18} color="#78869C" />
          </TouchableOpacity>
        ))}
      </View>

      <Dialog visible={!!question} title={question?.title ?? ''} message={question?.message} onClose={() => setQuestion(null)} cancelLabel="Cancel" confirmLabel={question?.action} onConfirm={() => { question?.run(); setQuestion(null); }} />
    </ScrollView>
  );
}

const styles = createStyles({
  content: { paddingHorizontal: 10, paddingVertical: 14, gap: 12 },
  card: { backgroundColor: '#FFF', borderRadius: 16, borderWidth: 1, borderColor: '#EAF1FF', padding: 16, gap: 12 },
  line: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  names: { flex: 1 },
  title: { fontSize: 14, fontWeight: '800', color: '#12213F' },
  text: { fontSize: 12, color: '#61718C', lineHeight: 17, marginTop: 2 },
  account: { fontSize: 13, fontWeight: '700', color: '#12213F' },
  button: { height: 44, borderRadius: 12, backgroundColor: '#EAF1FF', alignItems: 'center', justifyContent: 'center' },
  buttonText: { fontSize: 13, fontWeight: '700', color: '#12213F' },
  link: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 4 },
  linkText: { flexShrink: 1, fontSize: 14, fontWeight: '600', color: '#12213F' }
});