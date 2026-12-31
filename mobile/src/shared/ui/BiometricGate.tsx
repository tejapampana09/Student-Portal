import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, Image, TouchableOpacity, View } from 'react-native';
import * as LocalAuthentication from 'expo-local-authentication';
import { createStyles } from '@/shared/lib/scale';
import { Text } from './Text';
import { Fingerprint } from './icons';
import { UI } from './theme';

const portalLogo = require('@/assets/images/portal-logo.png');
const RELOCK_MS = 3000;

export function BiometricGate({ enabled, dark }: { enabled: boolean; dark: boolean }) {
  const [locked, setLocked] = useState(() => enabled);
  const [checking, setChecking] = useState(false);
  const [note, setNote] = useState('');
  const awayAt = useRef<number>(0);
  const prompting = useRef(false);

  const unlock = useCallback(async () => {
    if (prompting.current) return;
    prompting.current = true;
    setChecking(true);
    setNote('');
    try {
      const hasHw = await LocalAuthentication.hasHardwareAsync();
      const enrolled = await LocalAuthentication.isEnrolledAsync();
      if (!hasHw || !enrolled) {
        // Never permanently trap the user if device biometrics/PIN were removed in OS settings.
        setLocked(false);
        return;
      }
      const res = await LocalAuthentication.authenticateAsync({
        promptMessage: 'Unlock Student Portal',
        cancelLabel: 'Cancel',
        disableDeviceFallback: false,
      });
      if (res.success) {
        setLocked(false);
      } else if (res.error !== 'user_cancel' && res.error !== 'system_cancel') {
        setNote('Verification failed. Tap Unlock to try again.');
      }
    } catch {
      setNote('Could not start biometric unlock. Tap Unlock to retry.');
    } finally {
      prompting.current = false;
      setChecking(false);
    }
  }, []);

  // Trigger prompt slightly after mount so the Android window is ready for BiometricPrompt.
  useEffect(() => {
    if (!enabled || !locked) return;
    const timer = setTimeout(() => { void unlock(); }, 150);
    return () => clearTimeout(timer);
  }, [enabled, locked, unlock]);

  // Re-lock after being in the background for more than RELOCK_MS.
  useEffect(() => {
    if (!enabled) return;
    const sub = AppState.addEventListener('change', next => {
      if (next === 'background') {
        awayAt.current = Date.now();
      } else if (next === 'active' && awayAt.current > 0) {
        const elapsed = Date.now() - awayAt.current;
        awayAt.current = 0;
        if (elapsed >= RELOCK_MS && !prompting.current) {
          setLocked(true);
        }
      }
    });
    return () => sub.remove();
  }, [enabled]);

  if (!enabled || !locked) return null;

  return (
    <View style={[styles.cover, { backgroundColor: dark ? '#090D16' : '#F8FAFC' }]}>
      <Image source={portalLogo} style={styles.logo} resizeMode="contain" />
      <Text style={[styles.title, { color: dark ? '#F8FAFC' : '#0F172A' }]}>Student Portal</Text>
      <Text style={[styles.sub, { color: dark ? '#94A3B8' : '#64748B' }]}>
        Unlock with fingerprint or screen lock
      </Text>

      <TouchableOpacity
        style={styles.btn}
        activeOpacity={0.82}
        disabled={checking}
        onPress={() => void unlock()}
        accessibilityRole="button"
        accessibilityLabel="Unlock app"
      >
        <Fingerprint size={20} color="#FFFFFF" />
        <Text style={styles.btnText}>{checking ? 'VERIFYING…' : 'UNLOCK'}</Text>
      </TouchableOpacity>

      {note ? <Text style={styles.note}>{note}</Text> : null}
    </View>
  );
}

const styles = createStyles({
  cover: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    zIndex: 99,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 28,
    gap: 12,
  },
  logo: { width: 64, height: 64, marginBottom: 4 },
  title: { fontSize: 24, fontWeight: '800', letterSpacing: -0.3 },
  sub: { fontSize: 13.5, fontWeight: '500', textAlign: 'center', marginBottom: 8 },
  btn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 9,
    height: 52,
    paddingHorizontal: 28,
    borderRadius: 16,
    backgroundColor: UI.blue,
    shadowColor: UI.blue,
    shadowOpacity: 0.25,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 6 },
    elevation: 4,
  },
  btnText: { fontSize: 13.5, fontWeight: '800', color: '#FFFFFF', letterSpacing: 0.8 },
  note: { fontSize: 12, fontWeight: '500', color: '#EF4444', textAlign: 'center', marginTop: 4 },
});
