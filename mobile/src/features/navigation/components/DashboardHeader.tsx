import { type ComponentRef, type RefObject, useEffect, useState } from 'react';
import { Animated, Easing, Image, Platform, TouchableOpacity, View } from 'react-native';
import { BlurView } from 'expo-blur';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';
import { PasswordDialog } from '@/features/account';
import { session } from '@/portal/client';
import { useRecord } from '@/records/records';
import { createStyles } from '@/shared/lib/scale';
import { useStore } from '@/shared/lib/store';
import { Dialog } from '@/shared/ui/Dialog';
import { Text } from '@/shared/ui/Text';
import { LogOut, Moon, Sun } from '@/shared/ui/icons';
import { TOP_BAR_HEIGHT } from '@/shared/ui/theme';
import { setPreferences, usePreferences } from '@/storage/preferences';

const portalLogo = require('@/assets/images/portal-logo.png');

interface DashboardHeaderProps {
  blurTarget?: RefObject<ComponentRef<typeof View> | null>;
}

export function DashboardHeader({ blurTarget }: DashboardHeaderProps) {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { account, rejected } = useStore(session.state);
  const { theme } = usePreferences();
  const isDark = theme === 'dark';
  const profile = useRecord('profile');
  const attendance = useRecord('attendance');
  const schedule = useRecord('schedule');
  const results = useRecord('results');
  const { value: photo } = useRecord('photo');
  const [passwordOpen, setPasswordOpen] = useState(false);
  const [confirmLogout, setConfirmLogout] = useState(false);
  const [blurReady, setBlurReady] = useState(Platform.OS !== 'android');
  const [markPulse] = useState(() => new Animated.Value(1));

  // Workaround for expo-blur 58.x Android bug: ExpoBlurView.setBlurTargetId never calls
  // applyCurrentBlurSettings(), so re-arm blurMethod after blurTargetId mounts (and on theme change).
  useEffect(() => {
    if (Platform.OS !== 'android') return;
    const timer = setTimeout(() => setBlurReady(true), 60);
    return () => clearTimeout(timer);
  }, []);

  const syncing = attendance.loading || schedule.loading || results.loading || profile.loading;

  useEffect(() => {
    if (!syncing) {
      markPulse.stopAnimation();
      markPulse.setValue(1);
      return;
    }
    const pulseLoop = Animated.loop(
      Animated.sequence([
        Animated.timing(markPulse, { toValue: 0.52, duration: 1150, easing: Easing.inOut(Easing.ease), useNativeDriver: true }),
        Animated.timing(markPulse, { toValue: 1, duration: 1150, easing: Easing.inOut(Easing.ease), useNativeDriver: true }),
      ]),
    );
    pulseLoop.start();
    return () => pulseLoop.stop();
  }, [syncing, markPulse]);

  const toggleTheme = () => setPreferences({ theme: isDark ? 'light' : 'dark' });

  const displayName = profile.value?.studentName ?? account ?? 'Student';
  const parts = displayName.trim().split(/\s+/);
  const initials = parts.length === 1
    ? parts[0].slice(0, 2).toUpperCase()
    : ((parts[0]?.[0] ?? '') + (parts[parts.length - 1]?.[0] ?? '')).toUpperCase() || 'PT';

  const scrimBg = isDark
    ? (Platform.OS === 'android' ? 'rgba(9,13,22,0.40)' : 'rgba(9,13,22,0.72)')
    : (Platform.OS === 'android' ? 'rgba(248,250,252,0.34)' : 'rgba(248,250,252,0.62)');
  const featherHex = isDark ? '#090D16' : '#F8FAFC';
  const featherOpacity = isDark ? '0.72' : '0.62';

  return (
    <View style={styles.outer} pointerEvents="box-none">
      {/* Unified edge-to-edge frosted glass header matched precisely to page bg (#F8FAFC / #090D16) */}
      <BlurView
        key={theme}
        intensity={Platform.OS === 'android' ? (blurReady ? 100 : 99) : 80}
        tint={isDark ? 'dark' : Platform.OS === 'android' ? 'default' : 'light'}
        blurReductionFactor={4}
        blurMethod={Platform.OS === 'android' ? (blurReady ? 'dimezisBlurView' : 'none') : undefined}
        blurTarget={blurTarget}
        style={styles.blur}
      >
        <View style={[styles.scrim, { paddingTop: insets.top, backgroundColor: scrimBg }]}>
          <View style={styles.bar}>
            <TouchableOpacity style={styles.brand} activeOpacity={0.75} onPress={() => router.navigate('/home')} accessibilityRole="button" accessibilityLabel="Go to Home">
              <Animated.View style={{ opacity: markPulse }}>
                <Image source={portalLogo} style={styles.logo} resizeMode="contain" />
              </Animated.View>
              <View style={styles.brandTitleRow}>
                <Text style={[styles.brandText, { color: isDark ? '#F8FAFC' : '#0F172A' }]} numberOfLines={1}>SRMAP</Text>
                <Text style={[styles.brandAccent, { color: isDark ? '#60A5FA' : '#2563EB' }]} numberOfLines={1}>PORTAL</Text>
              </View>
            </TouchableOpacity>

            <View style={styles.actions}>
              <TouchableOpacity
                style={[styles.round, isDark ? styles.roundDark : styles.roundLight]}
                onPress={toggleTheme}
                hitSlop={6}
                accessibilityRole="button"
                accessibilityLabel={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
              >
                {isDark ? (
                  <Sun size={15} color="#FBBF24" strokeWidth={2.1} />
                ) : (
                  <Moon size={15} color="#334155" strokeWidth={2} />
                )}
              </TouchableOpacity>

              <TouchableOpacity
                style={[styles.round, isDark ? styles.logoutDark : styles.logoutLight]}
                onPress={() => setConfirmLogout(true)}
                hitSlop={6}
                accessibilityRole="button"
                accessibilityLabel="Sign out"
              >
                <LogOut size={15} color={isDark ? '#F87171' : '#DC2626'} strokeWidth={2} />
              </TouchableOpacity>

              <TouchableOpacity style={styles.avatarRing} onPress={() => router.navigate('/profile')} hitSlop={6} accessibilityRole="button" accessibilityLabel="Profile">
                {photo ? (
                  <Image source={{ uri: photo }} style={styles.avatarImg} />
                ) : (
                  <View style={[styles.avatarFill, { backgroundColor: isDark ? '#0C2D23' : '#ECFDF5' }]}>
                    <Text style={[styles.avatarText, { color: isDark ? '#34D399' : '#047857' }]}>{initials}</Text>
                  </View>
                )}
              </TouchableOpacity>
            </View>
          </View>

          {syncing ? (
            <Text style={[styles.syncText, { color: isDark ? '#60A5FA' : '#2563EB' }]} accessibilityLiveRegion="polite">
              Updating from SRM…
            </Text>
          ) : null}

          {rejected ? (
            <TouchableOpacity style={styles.warning} onPress={() => setPasswordOpen(true)} accessibilityRole="button">
              <Text style={styles.warningText}>Password rejected. Tap to update.</Text>
            </TouchableOpacity>
          ) : null}
        </View>
      </BlurView>

      {/* Soft seamless feather matched to page bg so scrolled content dissolves cleanly */}
      <View style={styles.feather} pointerEvents="none">
        <Svg width="100%" height="100%" preserveAspectRatio="none">
          <Defs>
            <LinearGradient id={`headerFeather-${theme}`} x1="0" y1="0" x2="0" y2="1">
              <Stop offset="0" stopColor={featherHex} stopOpacity={featherOpacity} />
              <Stop offset="1" stopColor={featherHex} stopOpacity="0" />
            </LinearGradient>
          </Defs>
          <Rect x="0" y="0" width="100%" height="100%" fill={`url(#headerFeather-${theme})`} />
        </Svg>
      </View>

      <PasswordDialog account={account ?? ''} visible={passwordOpen} onClose={() => setPasswordOpen(false)} />
      <Dialog
        visible={confirmLogout}
        title="Sign out?"
        message="You will need to sign in again to access your portal records."
        confirmLabel="Sign out"
        cancelLabel="Cancel"
        onClose={() => setConfirmLogout(false)}
        onConfirm={() => {
          setConfirmLogout(false);
          session.signOut();
        }}
      />
    </View>
  );
}

const styles = createStyles({
  outer: { position: 'absolute', top: 0, left: 0, right: 0, zIndex: 40 },
  blur: { borderBottomWidth: 0, overflow: 'hidden', backgroundColor: 'transparent' },
  scrim: { paddingHorizontal: 16 },
  feather: { height: 16, width: '100%' },
  bar: { height: TOP_BAR_HEIGHT, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  brand: { flexDirection: 'row', alignItems: 'center', gap: 9, flexShrink: 0 },
  brandTitleRow: { flexDirection: 'row', alignItems: 'center', gap: 5, flexShrink: 0 },
  logo: { width: 29, height: 29 },
  brandText: { fontSize: 15, fontWeight: '800', letterSpacing: -0.2, paddingRight: 1 },
  brandAccent: { fontSize: 15, fontWeight: '800', letterSpacing: -0.1, paddingRight: 2 },
  actions: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  round: { width: 34, height: 34, borderRadius: 12, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  roundLight: { backgroundColor: 'rgba(255,255,255,0.88)', borderColor: 'rgba(15,23,42,0.08)' },
  roundDark: { backgroundColor: 'rgba(255,255,255,0.08)', borderColor: 'rgba(255,255,255,0.12)' },
  logoutLight: { backgroundColor: 'rgba(254,242,242,0.9)', borderColor: 'rgba(254,202,202,0.9)' },
  logoutDark: { backgroundColor: 'rgba(239,68,68,0.14)', borderColor: 'rgba(248,113,113,0.28)' },
  avatarRing: { width: 34, height: 34, borderRadius: 17, borderWidth: 1.5, borderColor: 'rgba(16,185,129,0.42)', overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
  avatarImg: { width: '100%', height: '100%' },
  avatarFill: { width: '100%', height: '100%', alignItems: 'center', justifyContent: 'center' },
  avatarText: { fontSize: 11.5, fontWeight: '700' },
  syncText: { fontSize: 11, fontWeight: '600', paddingBottom: 6, marginTop: -2 },
  warning: { marginBottom: 8, backgroundColor: '#FEF3C7', borderWidth: 1, borderColor: '#FDE68A', borderRadius: 12, paddingHorizontal: 10, paddingVertical: 6 },
  warningText: { fontSize: 11, fontWeight: '600', color: '#92400E', textAlign: 'center' },
});