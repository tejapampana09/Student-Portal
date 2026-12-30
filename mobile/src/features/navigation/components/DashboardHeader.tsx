import { useEffect, useState } from 'react';
import { Animated, Easing, Image, TouchableOpacity, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { PasswordDialog } from '@/features/account';
import { session } from '@/portal/client';
import { toPortalError } from '@/portal/http/errors';
import { reload, useRecord } from '@/records/records';
import { APP_NAME } from '@/shared/config/app';
import { createStyles } from '@/shared/lib/scale';
import { useStore } from '@/shared/lib/store';
import { Text } from '@/shared/ui/Text';
import { RefreshCw } from '@/shared/ui/icons';
import { toast } from '@/shared/ui/toast';
import { UI } from '@/shared/ui/theme';

const portalLogo = require('@/assets/images/portal-logo.png');

export function DashboardHeader() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { account, rejected } = useStore(session.state);
  const profile = useRecord('profile');
  const attendance = useRecord('attendance');
  const schedule = useRecord('schedule');
  const results = useRecord('results');
  const [passwordOpen, setPasswordOpen] = useState(false);
  const [renewing, setRenewing] = useState(false);
  const [connected, setConnected] = useState(false);
  const [spin] = useState(() => new Animated.Value(0));
  const [markPulse] = useState(() => new Animated.Value(1));

  const syncing = renewing || attendance.loading || schedule.loading || results.loading || profile.loading;

  useEffect(() => {
    if (!syncing) {
      spin.stopAnimation();
      spin.setValue(0);
      markPulse.stopAnimation();
      markPulse.setValue(1);
      return;
    }
    const spinLoop = Animated.loop(
      Animated.timing(spin, {
        toValue: 1,
        duration: 900,
        easing: Easing.linear,
        useNativeDriver: true,
      })
    );
    const pulseLoop = Animated.loop(
      Animated.sequence([
        Animated.timing(markPulse, {
          toValue: 0.52,
          duration: 1150,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
        Animated.timing(markPulse, {
          toValue: 1,
          duration: 1150,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
      ])
    );
    spinLoop.start();
    pulseLoop.start();
    return () => {
      spinLoop.stop();
      pulseLoop.stop();
    };
  }, [syncing, spin, markPulse]);

  const rotate = spin.interpolate({
    inputRange: [0, 1],
    outputRange: ['0deg', '360deg'],
  });

  const refreshAll = async () => {
    setRenewing(true);
    setConnected(false);
    try {
      await session.renew();
      const failure = await reload('attendance', 'schedule', 'results', 'profile');
      if (failure) {
        toast.error(failure.message);
      } else {
        setConnected(true);
        setTimeout(() => setConnected(false), 2600);
      }
    } catch (error) {
      const known = toPortalError(error);
      if (known.kind === 'credentials') setPasswordOpen(true);
      else if (known.kind !== 'cancelled') toast.error(known.message);
    } finally {
      setRenewing(false);
    }
  };

  const displayName = profile.value?.studentName ?? account ?? 'Student';
  const initials = displayName.split(/\s+/).slice(0, 2).map(w => w.charAt(0)).join('').toUpperCase() || 'ST';

  return (
    <View style={[styles.wrap, { paddingTop: insets.top + 8 }]}>
      <View style={styles.bar}>
        <TouchableOpacity style={styles.brand} activeOpacity={0.75} onPress={() => router.navigate('/home')} accessibilityRole="button" accessibilityLabel="Go to Home">
          <Animated.View style={{ opacity: markPulse }}>
            <Image source={portalLogo} style={styles.logo} resizeMode="contain" />
          </Animated.View>
          <Text style={styles.brandText}>{APP_NAME}</Text>
        </TouchableOpacity>
        <View style={styles.actions}>
          <TouchableOpacity style={styles.round} onPress={refreshAll} disabled={renewing} hitSlop={6} accessibilityRole="button" accessibilityLabel="Refresh records">
            <Animated.View style={{ transform: [{ rotate }] }}>
              <RefreshCw size={18} color={UI.blue} />
            </Animated.View>
          </TouchableOpacity>
          <TouchableOpacity style={styles.avatar} onPress={() => router.navigate('/profile')} hitSlop={6} accessibilityRole="button" accessibilityLabel="Profile">
            <Text style={styles.avatarText}>{initials}</Text>
          </TouchableOpacity>
        </View>
      </View>

      {syncing ? (
        <Text style={styles.syncText} accessibilityLiveRegion="polite">Updating from SRM…</Text>
      ) : connected && !rejected ? (
        <Text style={styles.connectedText} accessibilityLiveRegion="polite">Connected to SRM</Text>
      ) : null}

      {rejected ? (
        <TouchableOpacity style={styles.warning} onPress={() => setPasswordOpen(true)} accessibilityRole="button">
          <Text style={styles.warningText}>The college site rejected your saved password. Tap to enter the new one.</Text>
        </TouchableOpacity>
      ) : null}

      <PasswordDialog account={account ?? ''} visible={passwordOpen} onClose={() => setPasswordOpen(false)} />
    </View>
  );
}

const styles = createStyles({
  wrap: { backgroundColor: UI.bg, paddingHorizontal: 18, paddingBottom: 6 },
  bar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 46 },
  brand: { flexDirection: 'row', alignItems: 'center', gap: 9 },
  logo: { width: 34, height: 34 },
  brandText: { fontSize: 17, fontWeight: '800', color: UI.ink, letterSpacing: -0.4 },
  actions: { flexDirection: 'row', alignItems: 'center', gap: 9 },
  round: { width: 40, height: 40, borderRadius: 20, backgroundColor: UI.surface, borderWidth: 1, borderColor: UI.border, alignItems: 'center', justifyContent: 'center' },
  avatar: { width: 40, height: 40, borderRadius: 20, backgroundColor: UI.avatar, alignItems: 'center', justifyContent: 'center' },
  avatarText: { color: '#FFFFFF', fontSize: 13, fontWeight: '800', letterSpacing: 0.4 },
  syncText: { marginTop: 6, fontSize: 12, fontWeight: '600', color: UI.blue },
  connectedText: { marginTop: 6, fontSize: 12, fontWeight: '700', color: '#0B725B' },
  warning: { marginTop: 8, backgroundColor: UI.warnBg, borderWidth: 1, borderColor: UI.warnBorder, borderRadius: 14, paddingHorizontal: 12, paddingVertical: 9 },
  warningText: { fontSize: 12, fontWeight: '700', color: UI.warn, textAlign: 'center' },
});