import { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Animated,
  BackHandler,
  Easing,
  Image,
  Keyboard,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  TouchableOpacity,
  useWindowDimensions,
  View,
} from 'react-native';
import { Link, useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Defs, Ellipse, LinearGradient, RadialGradient, Rect, Stop } from 'react-native-svg';
import { session } from '@/portal/client';
import { toPortalError } from '@/portal/http/errors';
import { APP_NAME, MAX_SAVED_ACCOUNTS } from '@/shared/config/app';
import { track } from '@/shared/lib/analytics';
import { createStyles, MAX_FONT_SCALE } from '@/shared/lib/scale';
import { Text } from '@/shared/ui/Text';
import { ArrowRight, ChevronDown, Lock, ShieldCheck, Trash2, User } from '@/shared/ui/icons';
import { UI } from '@/shared/ui/theme';
import { getSavedAccounts, removeAccount, saveAccount, type SavedAccount } from '@/storage/vault';
import { AuthField } from '../components/AuthField';
import { formatRegisterNumber } from '../lib/registerNumber';

const portalLogo = require('@/assets/images/portal-logo.png');
const campusBanner = require('@/assets/images/campus-banner.jpg');

export function LoginScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();

  const [accounts, setAccounts] = useState<SavedAccount[]>(getSavedAccounts);
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [sheetOpen, setSheetOpen] = useState(false);

  // Lazy-initialized Animated.Values satisfy React 19 Compiler ref rules.
  const [progress] = useState(() => new Animated.Value(0));
  const [formReveal] = useState(() => new Animated.Value(0));
  const [kenBurns] = useState(() => new Animated.Value(0));
  const [ctaScale] = useState(() => new Animated.Value(1));

  // Subtle looping breathing zoom on the blue-hour campus photo.
  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(kenBurns, {
          toValue: 1,
          duration: 11000,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
        Animated.timing(kenBurns, {
          toValue: 0,
          duration: 11000,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [kenBurns]);

  const openSheet = () => {
    setSheetOpen(true);
    Animated.parallel([
      Animated.spring(progress, {
        toValue: 1,
        tension: 64,
        friction: 10,
        useNativeDriver: true,
      }),
      Animated.timing(formReveal, {
        toValue: 1,
        duration: 360,
        delay: 110,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
    ]).start();
  };

  const closeSheet = () => {
    if (busy) return;
    Keyboard.dismiss();
    Animated.parallel([
      Animated.timing(formReveal, {
        toValue: 0,
        duration: 150,
        easing: Easing.in(Easing.cubic),
        useNativeDriver: true,
      }),
      Animated.timing(progress, {
        toValue: 0,
        duration: 280,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
    ]).start(({ finished }) => {
      if (finished) setSheetOpen(false);
    });
  };

  useEffect(() => {
    if (!sheetOpen) return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (busy) return true;
      Keyboard.dismiss();
      Animated.parallel([
        Animated.timing(formReveal, {
          toValue: 0,
          duration: 150,
          easing: Easing.in(Easing.cubic),
          useNativeDriver: true,
        }),
        Animated.timing(progress, {
          toValue: 0,
          duration: 280,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
        }),
      ]).start(({ finished }) => {
        if (finished) setSheetOpen(false);
      });
      return true;
    });
    return () => sub.remove();
  }, [sheetOpen, busy, formReveal, progress]);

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

  const quickSignIn = async (account: SavedAccount) => {
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      await session.switchTo({ username: account.username, password: account.password });
    } catch (failure) {
      const known = toPortalError(failure);
      setError(known.message);
      setBusy(false);
      openSheet();
    }
  };

  const pressCtaIn = () => {
    Animated.spring(ctaScale, { toValue: 0.96, tension: 200, friction: 12, useNativeDriver: true }).start();
  };
  const pressCtaOut = () => {
    Animated.spring(ctaScale, { toValue: 1, tension: 200, friction: 10, useNativeDriver: true }).start();
  };

  // Show ~94% of the 16:9 blue-hour banner width so the roof and SRM UNIVERSITY AP sign stay unclipped.
  const photoHeight = Math.max(216, Math.min(310, Math.round(width * 0.61)));
  const heroRestTop = Math.max(insets.top + 56, Math.round(height * 0.135));
  const heroOpenTop = insets.top + 42;
  const heroShift = heroOpenTop - heroRestTop;

  const imageScale = Animated.multiply(
    kenBurns.interpolate({ inputRange: [0, 1], outputRange: [1, 1.055] }),
    progress.interpolate({ inputRange: [0, 1], outputRange: [1, 0.97] }),
  );
  const heroTranslateY = progress.interpolate({ inputRange: [0, 1], outputRange: [0, heroShift] });
  const heroDimOpacity = progress.interpolate({ inputRange: [0, 1], outputRange: [0, 0.24] });

  const welcomeOpacity = progress.interpolate({ inputRange: [0, 0.42], outputRange: [1, 0], extrapolate: 'clamp' });
  const welcomeTranslateY = progress.interpolate({ inputRange: [0, 1], outputRange: [0, 34] });

  const sheetTranslateY = progress.interpolate({ inputRange: [0, 1], outputRange: [height, 0] });
  const sheetBackdropOpacity = progress.interpolate({ inputRange: [0, 1], outputRange: [0, 1] });
  const formOpacity = formReveal;
  const formTranslateY = formReveal.interpolate({ inputRange: [0, 1], outputRange: [16, 0] });

  return (
    <View style={styles.screen}>
      <StatusBar style="light" />

      {/* Full-screen atmospheric blue-hour backdrop */}
      <View pointerEvents="none" style={styles.backdrop}>
        <Svg width="100%" height="100%" preserveAspectRatio="none">
          <Defs>
            <LinearGradient id="topSkyMatch" x1="0" y1="0" x2="1" y2="0.08">
              <Stop offset="0" stopColor="#033267" />
              <Stop offset="0.5" stopColor="#1F4175" />
              <Stop offset="1" stopColor="#2D4B80" />
            </LinearGradient>
            <LinearGradient id="verticalNavy" x1="0" y1="0" x2="0" y2="1">
              <Stop offset="0" stopColor="#033267" stopOpacity="0" />
              <Stop offset="0.34" stopColor="#051B3E" stopOpacity="0.65" />
              <Stop offset="0.58" stopColor="#041026" stopOpacity="1" />
              <Stop offset="1" stopColor="#020817" stopOpacity="1" />
            </LinearGradient>
            <RadialGradient id="ambientGlow" cx="50%" cy="76%" r="58%">
              <Stop offset="0" stopColor="#1D4ED8" stopOpacity="0.28" />
              <Stop offset="0.55" stopColor="#1E3A8A" stopOpacity="0.1" />
              <Stop offset="1" stopColor="#020817" stopOpacity="0" />
            </RadialGradient>
          </Defs>
          <Rect width="100%" height="100%" fill="url(#topSkyMatch)" />
          <Rect width="100%" height="100%" fill="url(#verticalNavy)" />
          <Ellipse cx="50%" cy="76%" rx="75%" ry="32%" fill="url(#ambientGlow)" />
        </Svg>
      </View>

      {/* Edge-feathered Option 1 Blue-Hour Campus Banner */}
      <Animated.View
        pointerEvents="none"
        style={[
          styles.heroPhotoWrap,
          { top: heroRestTop, height: photoHeight, transform: [{ translateY: heroTranslateY }] },
        ]}
      >
        <Animated.Image
          source={campusBanner}
          resizeMode="cover"
          style={[styles.heroPhoto, { transform: [{ scale: imageScale }] }]}
        />
        {/* Seamless top & bottom edge feathers */}
        <Svg width="100%" height="100%" style={styles.photoOverlay} preserveAspectRatio="none">
          <Defs>
            <LinearGradient id="topFeather" x1="0" y1="0" x2="0" y2="1">
              <Stop offset="0" stopColor="#0F3568" stopOpacity="0.9" />
              <Stop offset="0.14" stopColor="#0F3568" stopOpacity="0.38" />
              <Stop offset="0.28" stopColor="#0F3568" stopOpacity="0" />
              <Stop offset="0.64" stopColor="#041026" stopOpacity="0" />
              <Stop offset="0.88" stopColor="#041026" stopOpacity="0.72" />
              <Stop offset="1" stopColor="#041026" stopOpacity="1" />
            </LinearGradient>
          </Defs>
          <Rect x="0" y="0" width="100%" height="100%" fill="url(#topFeather)" />
        </Svg>
        <Animated.View style={[styles.photoDim, { opacity: heroDimOpacity }]} />
      </Animated.View>

      {/* Top-left Brand (visible in both stages) */}
      <View pointerEvents="none" style={[styles.brand, { top: insets.top + 14 }]}>
        <Image source={portalLogo} style={styles.logo} resizeMode="contain" />
        <Text style={styles.brandText}>{APP_NAME}</Text>
      </View>

      {/* Stage 1: Welcome Hero & Tap-to-Login CTA */}
      <Animated.View
        pointerEvents={sheetOpen ? 'none' : 'auto'}
        style={[
          styles.welcome,
          {
            paddingBottom: insets.bottom + 24,
            opacity: welcomeOpacity,
            transform: [{ translateY: welcomeTranslateY }],
          },
        ]}
      >
        <View style={styles.badge}>
          <View style={styles.badgeDot} />
          <Text style={styles.badgeText}>SRM UNIVERSITY AP</Text>
        </View>

        <Text style={styles.heroTitle}>Your campus,{'\n'}all in one place.</Text>
        <Text style={styles.heroSub}>
          Attendance, timetable, exams &amp; quick capture — designed for students.
        </Text>

        {accounts.length ? (
          <View style={styles.quickList}>
            <Text style={styles.quickHeading}>Saved accounts ({accounts.length}/{MAX_SAVED_ACCOUNTS})</Text>
            {accounts.map(account => (
              <View key={account.username} style={styles.quickCard}>
                <TouchableOpacity
                  style={styles.quickTap}
                  disabled={busy}
                  onPress={() => quickSignIn(account)}
                  accessibilityRole="button"
                >
                  <View style={styles.quickAvatar}>
                    <User size={14} color="#DBEAFE" />
                  </View>
                  <View style={styles.names}>
                    <Text style={styles.quickReg}>{account.username}</Text>
                    {account.studentName ? <Text style={styles.quickName} numberOfLines={1}>{account.studentName}</Text> : null}
                  </View>
                  {busy ? <ActivityIndicator size="small" color="#93C5FD" /> : <ArrowRight size={16} color="#93C5FD" />}
                </TouchableOpacity>
                <TouchableOpacity
                  onPress={() => setAccounts(removeAccount(account.username))}
                  hitSlop={10}
                  accessibilityLabel={`Remove ${account.username}`}
                >
                  <Trash2 size={15} color="#FCA5A5" />
                </TouchableOpacity>
              </View>
            ))}
          </View>
        ) : null}

        <Animated.View style={{ transform: [{ scale: ctaScale }] }}>
          <Pressable
            onPress={openSheet}
            onPressIn={pressCtaIn}
            onPressOut={pressCtaOut}
            style={styles.ctaWrap}
            accessibilityRole="button"
            accessibilityLabel={accounts.length ? 'Use another account' : 'Sign in to Student Portal'}
          >
            <Svg width="100%" height="100%" style={styles.ctaGradient} preserveAspectRatio="none">
              <Defs>
                <LinearGradient id="ctaBlueGrad" x1="0" y1="0" x2="1" y2="0.4">
                  <Stop offset="0" stopColor="#2563EB" />
                  <Stop offset="0.55" stopColor="#3B82F6" />
                  <Stop offset="1" stopColor="#0EA5E9" />
                </LinearGradient>
              </Defs>
              <Rect width="100%" height="100%" rx="18" ry="18" fill="url(#ctaBlueGrad)" />
            </Svg>
            <Text style={styles.ctaText}>{accounts.length ? 'Use another account' : 'Sign in'}</Text>
            <View style={styles.ctaArrowPill}>
              <ArrowRight size={18} color="#1D4ED8" />
            </View>
          </Pressable>
        </Animated.View>

        <Text style={styles.heroFooter}>
          By continuing, you agree to our{' '}
          <Link href="/terms" style={styles.heroLink} maxFontSizeMultiplier={MAX_FONT_SCALE}>Terms</Link> and{' '}
          <Link href="/privacy" style={styles.heroLink} maxFontSizeMultiplier={MAX_FONT_SCALE}>Privacy Policy</Link>.
        </Text>
      </Animated.View>

      {/* Stage 2: Animated Slide-Up Login Sheet */}
      {sheetOpen ? (
        <View style={styles.sheetOverlay}>
          <Animated.View style={[styles.backdropDismiss, { opacity: sheetBackdropOpacity }]}>
            <Pressable style={styles.flex} onPress={closeSheet} accessibilityLabel="Back to campus welcome" />
          </Animated.View>

          <KeyboardAvoidingView
            behavior={Platform.OS === 'ios' ? 'padding' : undefined}
            style={styles.sheetAnchor}
          >
            <Animated.View
              style={[
                styles.sheet,
                { maxHeight: height - (insets.top + 108), transform: [{ translateY: sheetTranslateY }] },
              ]}
            >
              <TouchableOpacity
                style={styles.handleRow}
                onPress={closeSheet}
                activeOpacity={0.7}
                hitSlop={8}
                accessibilityRole="button"
                accessibilityLabel="Close sign in sheet"
              >
                <View style={styles.handle} />
              </TouchableOpacity>

              <ScrollView
                keyboardShouldPersistTaps="always"
                showsVerticalScrollIndicator={false}
                contentContainerStyle={[styles.sheetScroll, { paddingBottom: insets.bottom + 24 }]}
              >
                <Animated.View style={{ opacity: formOpacity, transform: [{ translateY: formTranslateY }], gap: 14 }}>
                  <View style={styles.sheetHeader}>
                    <View style={styles.flex}>
                      <Text style={styles.eyebrow}>SRM UNIVERSITY AP</Text>
                      <Text style={styles.title}>Student sign in</Text>
                    </View>
                    <TouchableOpacity
                      style={styles.closeBtn}
                      onPress={closeSheet}
                      disabled={busy}
                      hitSlop={8}
                      accessibilityRole="button"
                      accessibilityLabel="Hide sign in form"
                    >
                      <ChevronDown size={20} color={UI.muted} />
                    </TouchableOpacity>
                  </View>

                  <AuthField
                    label="Registration number"
                    icon={User}
                    placeholder="AP2411XXXXXXX"
                    value={username}
                    onChangeText={text => setUsername(formatRegisterNumber(text))}
                    autoCapitalize="characters"
                    autoComplete="username"
                    returnKeyType="next"
                  />
                  <AuthField
                    label="Password"
                    icon={Lock}
                    secret
                    placeholder="Enter your password"
                    value={password}
                    onChangeText={setPassword}
                    autoCapitalize="none"
                    autoComplete="current-password"
                    returnKeyType="go"
                    onSubmitEditing={signIn}
                  />

                  {error ? (
                    <View style={styles.errorBox}>
                      <Text style={styles.error} accessibilityLiveRegion="polite">{error}</Text>
                    </View>
                  ) : null}

                  <TouchableOpacity
                    style={styles.forgot}
                    onPress={() => router.push('/forgot')}
                    hitSlop={8}
                    accessibilityRole="link"
                  >
                    <Text style={styles.forgotText}>Forgot password?</Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={[styles.button, busy && styles.buttonBusy]}
                    onPress={signIn}
                    disabled={busy}
                    accessibilityRole="button"
                  >
                    {busy ? (
                      <ActivityIndicator color="#FFF" />
                    ) : (
                      <>
                        <Text style={styles.buttonText}>Sign in</Text>
                        <ArrowRight size={20} color="#FFF" />
                      </>
                    )}
                  </TouchableOpacity>

                  <View style={styles.note}>
                    <ShieldCheck size={16} color={UI.blue} />
                    <Text style={styles.noteText}>
                      Your credentials stay on this device and are sent only to student.srmap.edu.in.
                    </Text>
                  </View>

                  <Text style={styles.footer}>
                    By signing in, you agree to our{' '}
                    <Link href="/terms" style={styles.link} maxFontSizeMultiplier={MAX_FONT_SCALE}>Terms</Link> and{' '}
                    <Link href="/privacy" style={styles.link} maxFontSizeMultiplier={MAX_FONT_SCALE}>Privacy Policy</Link>. Unofficial student app.
                  </Text>
                </Animated.View>
              </ScrollView>
            </Animated.View>
          </KeyboardAvoidingView>
        </View>
      ) : null}
    </View>
  );
}

const styles = createStyles({
  flex: { flex: 1 },
  screen: { flex: 1, backgroundColor: '#040E22' },
  backdrop: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 },
  heroPhotoWrap: { position: 'absolute', left: 0, right: 0, overflow: 'hidden' },
  heroPhoto: { width: '100%', height: '100%' },
  photoOverlay: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 },
  photoDim: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: '#020817' },
  brand: { position: 'absolute', left: 22, flexDirection: 'row', alignItems: 'center', gap: 9, zIndex: 4 },
  logo: { width: 32, height: 32, tintColor: '#FFFFFF' },
  brandText: { fontSize: 17, fontWeight: '800', color: '#FFFFFF', letterSpacing: -0.4 },

  welcome: {
    flex: 1,
    justifyContent: 'flex-end',
    paddingHorizontal: 22,
    gap: 12,
    zIndex: 2,
  },
  badge: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    backgroundColor: 'rgba(59,130,246,0.16)',
    borderWidth: 1,
    borderColor: 'rgba(147,197,253,0.34)',
    paddingHorizontal: 11,
    paddingVertical: 5,
    borderRadius: 999,
  },
  badgeDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: '#38BDF8' },
  badgeText: { fontSize: 10.5, fontWeight: '700', color: '#DBEAFE', letterSpacing: 1.4 },
  heroTitle: { fontSize: 34, fontWeight: '800', color: '#FFFFFF', letterSpacing: -1.1, lineHeight: 40 },
  heroSub: { fontSize: 14, color: 'rgba(226,232,240,0.78)', lineHeight: 21, marginBottom: 4 },

  quickList: {
    backgroundColor: 'rgba(255,255,255,0.08)',
    borderRadius: 18,
    padding: 12,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.14)',
    gap: 8,
    marginBottom: 4,
  },
  quickHeading: { fontSize: 11.5, fontWeight: '600', color: 'rgba(219,234,254,0.78)', paddingHorizontal: 2 },
  quickCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: 'rgba(15,23,42,0.52)',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: 'rgba(147,197,253,0.18)',
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  quickTap: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10 },
  quickAvatar: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: 'rgba(37,99,235,0.55)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  names: { flex: 1 },
  quickReg: { fontSize: 13, fontWeight: '700', color: '#FFFFFF' },
  quickName: { fontSize: 11, color: 'rgba(203,213,225,0.78)' },

  ctaWrap: {
    height: 58,
    borderRadius: 18,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingLeft: 24,
    paddingRight: 10,
    overflow: 'hidden',
    shadowColor: '#2563EB',
    shadowOpacity: 0.45,
    shadowRadius: 18,
    shadowOffset: { width: 0, height: 8 },
    elevation: 8,
    marginTop: 4,
  },
  ctaGradient: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 },
  ctaText: { fontSize: 16, fontWeight: '800', color: '#FFFFFF', letterSpacing: -0.2 },
  ctaArrowPill: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  heroFooter: { fontSize: 11, color: 'rgba(148,163,184,0.75)', textAlign: 'center', lineHeight: 16, marginTop: 2 },
  heroLink: { color: '#93C5FD', fontWeight: '600' },

  sheetOverlay: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, zIndex: 10, justifyContent: 'flex-end' },
  backdropDismiss: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(2,8,23,0.18)' },
  sheetAnchor: { width: '100%', justifyContent: 'flex-end' },
  sheet: {
    backgroundColor: UI.bgCover,
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    shadowColor: '#020817',
    shadowOpacity: 0.35,
    shadowRadius: 24,
    shadowOffset: { width: 0, height: -8 },
    elevation: 18,
  },
  handleRow: { alignItems: 'center', paddingTop: 10, paddingBottom: 4 },
  handle: { width: 38, height: 4, borderRadius: 2, backgroundColor: UI.borderStrong },
  sheetScroll: { paddingHorizontal: 22, paddingTop: 8 },
  sheetHeader: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  eyebrow: { fontSize: 11, fontWeight: '800', color: UI.blue, letterSpacing: 1.6, textTransform: 'uppercase' },
  title: { fontSize: 30, fontWeight: '800', color: UI.ink, letterSpacing: -1, marginTop: 2 },
  closeBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: UI.surfaceAlt,
    borderWidth: 1,
    borderColor: UI.border,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 4,
  },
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
  note: { flexDirection: 'row', alignItems: 'flex-start', gap: 9, marginTop: 4, paddingHorizontal: 4 },
  noteText: { flex: 1, fontSize: 12, color: UI.muted, lineHeight: 17 },
  footer: { fontSize: 11, color: UI.subtle, textAlign: 'center', lineHeight: 17, marginTop: 2 },
  link: { color: UI.blue, fontWeight: '600' },
});