import { type ComponentRef, type RefObject, useEffect, useState } from 'react';
import { Animated, Easing, Image, Platform, TouchableOpacity, View } from 'react-native';
import { BlurView } from 'expo-blur';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';
import { PasswordDialog } from '@/features/account';
import { session } from '@/portal/client';
import { toPortalError } from '@/portal/http/errors';
import { reload, useRecord } from '@/records/records';
import { createStyles } from '@/shared/lib/scale';
import { useStore } from '@/shared/lib/store';
import { Text } from '@/shared/ui/Text';
import { RefreshCw } from '@/shared/ui/icons';
import { toast } from '@/shared/ui/toast';
import { TOP_BAR_HEIGHT } from '@/shared/ui/theme';

const portalLogo = require('@/assets/images/portal-logo.png');

interface DashboardHeaderProps {
  blurTarget?: RefObject<ComponentRef<typeof View> | null>;
}

export function DashboardHeader({ blurTarget }: DashboardHeaderProps) {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { account, rejected } = useStore(session.state);
  const profile = useRecord('profile');
  const attendance = useRecord('attendance');
  const schedule = useRecord('schedule');
  const results = useRecord('results');
  const { value: photo } = useRecord('photo');
  const [passwordOpen, setPasswordOpen] = useState(false);
  const [renewing, setRenewing] = useState(false);
  const [connected, setConnected] = useState(false);
  const [blurReady, setBlurReady] = useState(Platform.OS !== 'android');
  const [spin] = useState(() => new Animated.Value(0));
  const [markPulse] = useState(() => new Animated.Value(1));

  // Workaround for expo-blur 58.x Android bug: ExpoBlurView.setBlurTargetId never calls
  // applyCurrentBlurSettings(), so blur stays disabled if blurMethod arrived before blurTargetId.
  useEffect(() => {
    if (Platform.OS !== 'android') return;
    const timer = setTimeout(() => setBlurReady(true), 60);
    return () => clearTimeout(timer);
  }, []);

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
        Animated.timing(markPulse, { toValue: 0.52, duration: 1150, easing: Easing.inOut(Easing.ease), useNativeDriver: true }),
        Animated.timing(markPulse, { toValue: 1, duration: 1150, easing: Easing.inOut(Easing.ease), useNativeDriver: true }),
      ])
    );
    spinLoop.start();
    pulseLoop.start();
    return () => {
      spinLoop.stop();
      pulseLoop.stop();
    };
  }, [syncing, spin, markPulse]);

  const rotate = spin.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '360deg'] });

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
  const parts = displayName.trim().split(/\s+/);
  const initials = parts.length === 1
    ? parts[0].slice(0, 2).toUpperCase()
    : ((parts[0]?.[0] ?? '') + (parts[parts.length - 1]?.[0] ?? '')).toUpperCase() || 'PT';

  return (
    <View style={styles.outer} pointerEvents="box-none">
      {/* Unified edge-to-edge frosted glass top bar (status bar + nav share the exact same veil & real blur) */}
      <BlurView
        intensity={Platform.OS === 'android' ? (blurReady ? 100 : 99) : 80}
        tint={Platform.OS === 'android' ? 'default' : 'light'}
        blurReductionFactor={4}
        blurMethod={Platform.OS === 'android' ? (blurReady ? 'dimezisBlurView' : 'none') : undefined}
        blurTarget={blurTarget}
        style={styles.blur}
      >
        <View style={[styles.scrim, { paddingTop: insets.top }]}>
          <View style={styles.bar}>
            <TouchableOpacity style={styles.brand} activeOpacity={0.75} onPress={() => router.navigate('/home')} accessibilityRole="button" accessibilityLabel="Go to Home">
              <Animated.View style={{ opacity: markPulse }}>
                <Image source={portalLogo} style={styles.logo} resizeMode="contain" />
              </Animated.View>
              <Text style={styles.brandText}>
                SRMAP <Text style={styles.brandAccent}>PORTAL</Text>
              </Text>
            </TouchableOpacity>

            <View style={styles.actions}>
              <TouchableOpacity style={styles.round} onPress={refreshAll} disabled={renewing} hitSlop={6} accessibilityRole="button" accessibilityLabel="Refresh records">
                <Animated.View style={{ transform: [{ rotate }] }}>
                  <RefreshCw size={15} color="#334155" strokeWidth={2} />
                </Animated.View>
              </TouchableOpacity>

              <TouchableOpacity style={styles.avatarRing} onPress={() => router.navigate('/profile')} hitSlop={6} accessibilityRole="button" accessibilityLabel="Profile">
                {photo ? (
                  <Image source={{ uri: photo }} style={styles.avatarImg} />
                ) : (
                  <View style={styles.avatarFill}>
                    <Text style={styles.avatarText}>{initials}</Text>
                  </View>
                )}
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
              <Text style={styles.warningText}>Password rejected. Tap to update.</Text>
            </TouchableOpacity>
          ) : null}
        </View>
      </BlurView>

      {/* Soft seamless feather so scrolled content dissolves cleanly into the top bar with no visible line */}
      <View style={styles.feather} pointerEvents="none">
        <Svg width="100%" height="100%" preserveAspectRatio="none">
          <Defs>
            <LinearGradient id="headerFeather" x1="0" y1="0" x2="0" y2="1">
              <Stop offset="0" stopColor="#F8FAFC" stopOpacity="0.82" />
              <Stop offset="1" stopColor="#F8FAFC" stopOpacity="0" />
            </LinearGradient>
          </Defs>
          <Rect x="0" y="0" width="100%" height="100%" fill="url(#headerFeather)" />
        </Svg>
      </View>

      <PasswordDialog account={account ?? ''} visible={passwordOpen} onClose={() => setPasswordOpen(false)} />
    </View>
  );
}

const styles = createStyles({
  outer: { position: 'absolute', top: 0, left: 0, right: 0, zIndex: 40 },
  blur: { borderBottomWidth: 0, overflow: 'hidden', backgroundColor: 'transparent' },
  scrim: { backgroundColor: Platform.OS === 'android' ? 'rgba(248,250,252,0.68)' : 'rgba(248,250,252,0.62)', paddingHorizontal: 16 },
  feather: { height: 18, width: '100%' },
  bar: { height: TOP_BAR_HEIGHT, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  brand: { flexDirection: 'row', alignItems: 'center', gap: 9 },
  logo: { width: 29, height: 29 },
  brandText: { fontSize: 15, fontWeight: '800', color: '#0F172A', letterSpacing: -0.35 },
  brandAccent: { fontSize: 15, fontWeight: '800', color: '#2563EB' },
  actions: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  round: { width: 34, height: 34, borderRadius: 12, backgroundColor: 'rgba(255,255,255,0.92)', borderWidth: 1, borderColor: 'rgba(15,23,42,0.08)', alignItems: 'center', justifyContent: 'center' },
  avatarRing: { width: 34, height: 34, borderRadius: 17, borderWidth: 1.5, borderColor: 'rgba(16,185,129,0.38)', overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
  avatarImg: { width: '100%', height: '100%' },
  avatarFill: { width: '100%', height: '100%', backgroundColor: '#ECFDF5', alignItems: 'center', justifyContent: 'center' },
  avatarText: { color: '#047857', fontSize: 11.5, fontWeight: '700' },
  syncText: { fontSize: 11, fontWeight: '600', color: '#2563EB', paddingBottom: 6, marginTop: -2 },
  connectedText: { fontSize: 11, fontWeight: '600', color: '#059669', paddingBottom: 6, marginTop: -2 },
  warning: { marginBottom: 8, backgroundColor: '#FEF3C7', borderWidth: 1, borderColor: '#FDE68A', borderRadius: 12, paddingHorizontal: 10, paddingVertical: 6 },
  warningText: { fontSize: 11, fontWeight: '600', color: '#92400E', textAlign: 'center' },
});