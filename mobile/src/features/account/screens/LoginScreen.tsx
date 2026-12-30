import { useState } from 'react';
import { ActivityIndicator, Image, KeyboardAvoidingView, Platform, ScrollView, TouchableOpacity, View } from 'react-native';
import { Link, useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { session } from '@/portal/client';
import { toPortalError } from '@/portal/http/errors';
import { APP_NAME, MAX_SAVED_ACCOUNTS } from '@/shared/config/app';
import { track } from '@/shared/lib/analytics';
import { createStyles, MAX_FONT_SCALE } from '@/shared/lib/scale';
import { CampusArt } from '@/shared/ui/CampusArt';
import { Text } from '@/shared/ui/Text';
import { ArrowRight, Lock, ShieldCheck, Trash2, User } from '@/shared/ui/icons';
import { UI } from '@/shared/ui/theme';
import { getSavedAccounts, removeAccount, saveAccount, type SavedAccount } from '@/storage/vault';
import { AuthField } from '../components/AuthField';
import { formatRegisterNumber } from '../lib/registerNumber';

const portalLogo = require('@/assets/images/portal-logo.png');

export function LoginScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const [accounts, setAccounts] = useState<SavedAccount[]>(getSavedAccounts);
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const signIn = async () => {
    if (busy) return;
    if (!username || !password) {
      setError('Enter your registration number and password.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      await session.signIn({ username, password });
      saveAccount({ username, password });
      track('login', { method: 'portal' });
    } catch (failure) {
      const known = toPortalError(failure);
      track('login_failed', { reason: known.kind });
      setError(known.message);
      setBusy(false);
    }
  };

  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.screen}>
      <StatusBar style="light" />
      <ScrollView keyboardShouldPersistTaps="always" contentContainerStyle={[styles.scroll, { paddingBottom: insets.bottom + 24 }]}>
        <View pointerEvents="none" style={styles.cover}>
          <CampusArt height={224 + insets.top} />
          <View style={[styles.brand, { top: insets.top + 14 }]}>
            <Image source={portalLogo} style={styles.logo} resizeMode="contain" />
            <Text style={styles.brandText}>{APP_NAME}</Text>
          </View>
        </View>

        <View style={styles.sheet}>
          <Text style={styles.eyebrow}>SRM UNIVERSITY AP</Text>
          <Text style={styles.title}>Student sign in</Text>

          {accounts.length ? (
            <View style={styles.saved}>
              <Text style={styles.savedTitle}>Saved accounts ({accounts.length}/{MAX_SAVED_ACCOUNTS})</Text>
              {accounts.map(account => (
                <View key={account.username} style={styles.account}>
                  <TouchableOpacity style={styles.accountButton} disabled={busy} onPress={() => session.switchTo({ username: account.username, password: account.password })} accessibilityRole="button">
                    <View style={styles.avatar}>
                      <User size={15} color="#FFF" />
                    </View>
                    <View style={styles.names}>
                      <Text style={styles.register}>{account.username}</Text>
                      {account.studentName ? <Text style={styles.name}>{account.studentName}</Text> : null}
                    </View>
                  </TouchableOpacity>
                  <TouchableOpacity onPress={() => setAccounts(removeAccount(account.username))} hitSlop={10} accessibilityLabel={`Remove ${account.username}`}>
                    <Trash2 size={16} color={UI.bad} />
                  </TouchableOpacity>
                </View>
              ))}
            </View>
          ) : null}

          <AuthField label="Registration number" icon={User} placeholder="AP2411XXXXXXX" value={username} onChangeText={text => setUsername(formatRegisterNumber(text))} autoCapitalize="characters" autoComplete="username" returnKeyType="next" />
          <AuthField label="Password" icon={Lock} secret placeholder="Enter your password" value={password} onChangeText={setPassword} autoCapitalize="none" autoComplete="current-password" returnKeyType="go" onSubmitEditing={signIn} />

          {error ? <View style={styles.errorBox}><Text style={styles.error} accessibilityLiveRegion="polite">{error}</Text></View> : null}

          <TouchableOpacity style={styles.forgot} onPress={() => router.push('/forgot')} hitSlop={8} accessibilityRole="link">
            <Text style={styles.forgotText}>Forgot password?</Text>
          </TouchableOpacity>

          <TouchableOpacity style={[styles.button, busy && styles.buttonBusy]} onPress={signIn} disabled={busy} accessibilityRole="button">
            {busy ? <ActivityIndicator color="#FFF" /> : <><Text style={styles.buttonText}>Sign in</Text><ArrowRight size={20} color="#FFF" /></>}
          </TouchableOpacity>

          <View style={styles.note}>
            <ShieldCheck size={16} color={UI.blue} />
            <Text style={styles.noteText}>Your credentials stay on this device and are sent only to student.srmap.edu.in.</Text>
          </View>

          <Text style={styles.footer}>
            By signing in, you agree to our <Link href="/terms" style={styles.link} maxFontSizeMultiplier={MAX_FONT_SCALE}>Terms</Link> and <Link href="/privacy" style={styles.link} maxFontSizeMultiplier={MAX_FONT_SCALE}>Privacy Policy</Link>. Unofficial student app.
          </Text>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = createStyles({
  screen: { flex: 1, backgroundColor: UI.bgCover },
  scroll: { flexGrow: 1 },
  cover: { backgroundColor: '#12265E', position: 'relative', overflow: 'hidden' },
  brand: { position: 'absolute', left: 22, flexDirection: 'row', alignItems: 'center', gap: 9 },
  logo: { width: 32, height: 32, tintColor: '#FFFFFF' },
  brandText: { fontSize: 17, fontWeight: '800', color: '#FFFFFF', letterSpacing: -0.4 },
  sheet: {
    flex: 1,
    marginTop: -18,
    zIndex: 2,
    backgroundColor: UI.bgCover,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingHorizontal: 22,
    paddingTop: 26,
    gap: 14,
  },
  eyebrow: { fontSize: 11, fontWeight: '800', color: UI.blue, letterSpacing: 1.6, textTransform: 'uppercase' },
  title: { fontSize: 32, fontWeight: '800', color: UI.ink, letterSpacing: -1.1, marginTop: -8, marginBottom: 4 },
  saved: { backgroundColor: UI.surfaceAlt, borderRadius: 16, padding: 12, borderWidth: 1, borderColor: UI.border, gap: 8 },
  savedTitle: { fontSize: 12, fontWeight: '700', color: UI.muted },
  account: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: UI.surface, borderRadius: 12, borderWidth: 1, borderColor: UI.border, paddingHorizontal: 12, paddingVertical: 10 },
  accountButton: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10 },
  avatar: { width: 32, height: 32, borderRadius: 16, backgroundColor: UI.avatar, alignItems: 'center', justifyContent: 'center' },
  names: { flex: 1 },
  register: { fontSize: 13, fontWeight: '700', color: UI.ink },
  name: { fontSize: 11, color: UI.muted },
  errorBox: { backgroundColor: UI.badBg, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 10 },
  error: { fontSize: 13, fontWeight: '600', color: UI.bad, lineHeight: 19 },
  forgot: { alignSelf: 'flex-end', marginTop: -4 },
  forgotText: { fontSize: 13, fontWeight: '600', color: UI.blue },
  button: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    height: 54,
    borderRadius: 16,
    backgroundColor: UI.blue,
    marginTop: 4,
    shadowColor: UI.blue,
    shadowOpacity: 0.24,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 6 },
    elevation: 4,
  },
  buttonBusy: { opacity: 0.65 },
  buttonText: { fontSize: 16, fontWeight: '800', color: '#FFFFFF' },
  note: { flexDirection: 'row', alignItems: 'flex-start', gap: 9, marginTop: 6, paddingHorizontal: 4 },
  noteText: { flex: 1, fontSize: 12, color: UI.muted, lineHeight: 17 },
  footer: { fontSize: 11, color: UI.subtle, textAlign: 'center', lineHeight: 17, marginTop: 2 },
  link: { color: UI.blue, fontWeight: '600' },
});