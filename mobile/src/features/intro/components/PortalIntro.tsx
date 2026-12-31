import { memo, useEffect, useState } from 'react';
import { AccessibilityInfo, AppState, Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle, Defs, Ellipse, LinearGradient, Path, RadialGradient, Rect, Stop } from 'react-native-svg';
import { APP_NAME } from '@/shared/config/app';
import { ease, INTRO_MS, projectMark } from '../lib/portalMark';
import { scaleFor } from '@/shared/lib/scale';
import { Text } from '@/shared/ui/Text';

// Static lighting is drawn once, independently of the moving geometry.
const Sky = memo(function Sky({ dark }: { dark: boolean }) {
  return (
    <Svg width="100%" height="100%" viewBox="0 0 390 844" preserveAspectRatio="xMidYMid slice">
      <Defs>
        <LinearGradient id="sky" x1="0%" y1="0%" x2="45%" y2="100%">
          <Stop offset="0" stopColor={dark ? '#08132D' : '#D5E7FF'} />
          <Stop offset="0.52" stopColor={dark ? '#0B214F' : '#F8FCFF'} />
          <Stop offset="1" stopColor={dark ? '#060D20' : '#DDE9FF'} />
        </LinearGradient>
        <RadialGradient id="light">
          <Stop offset="0" stopColor={dark ? '#1B4896' : '#FFFFFF'} />
          <Stop offset="1" stopColor={dark ? '#1B4896' : '#FFFFFF'} stopOpacity="0" />
        </RadialGradient>
      </Defs>
      <Rect width="390" height="844" fill="url(#sky)" />
      <Circle cx="194" cy="347" r="243" fill="url(#light)" />
      <Path
        d="M-8 184Q195 28 398 184 M-8 594Q195 750 398 594"
        stroke="#FFFFFF"
        strokeOpacity={dark ? 0.09 : 0.72}
        strokeWidth="1"
        fill="none"
      />
      <Path
        d="M-8 117Q195 0 398 117 M-8 661Q195 778 398 661"
        stroke="#809FDC"
        strokeOpacity={dark ? 0.08 : 0.14}
        strokeWidth="1"
        fill="none"
      />
    </Svg>
  );
});

const Mark = memo(function Mark({ ms }: { ms: number }) {
  const { face, sides } = projectMark(ms);
  const sheen = -540 + ease(ms, 620, 1220) * 960;
  const gloss = ease(ms, 0, 300);
  const white = ease(ms, 1440, 1580);
  return (
    <Svg width="100%" height="100%" viewBox="-360 -360 720 720">
      <Defs>
        <LinearGradient id="enamel" x1="15%" y1="0%" x2="66%" y2="98%">
          <Stop offset="0" stopColor="#54D9FF" />
          <Stop offset="0.24" stopColor="#1794FF" />
          <Stop offset="0.63" stopColor="#1163EF" />
          <Stop offset="1" stopColor="#193ECD" />
        </LinearGradient>
        <LinearGradient id="rim" x1="12%" y1="0%" x2="78%" y2="95%">
          <Stop offset="0" stopColor="#F1FFFF" />
          <Stop offset="0.42" stopColor="#75D3FF" />
          <Stop offset="1" stopColor="#2A56DD" />
        </LinearGradient>
        <LinearGradient id="shine" gradientUnits="userSpaceOnUse" x1={sheen} y1="-50" x2={sheen + 196} y2="30">
          <Stop offset="0" stopColor="#FFFFFF" stopOpacity="0" />
          <Stop offset="0.48" stopColor="#FFFFFF" stopOpacity="0.62" />
          <Stop offset="1" stopColor="#FFFFFF" stopOpacity="0" />
        </LinearGradient>
      </Defs>
      {sides.map((d, i) =>
        d ? <Path key={i} d={d} fill={['#102B93', '#1545B9', '#71D9FF'][i]} stroke="#143890" strokeWidth="0.6" /> : null,
      )}
      <Path d={face} fill="#106FEF" />
      <Path d={face} fill="url(#enamel)" opacity={gloss} stroke="url(#rim)" strokeWidth="2.8" strokeLinejoin="round" />
      {ms > 620 && ms < 1220 && <Path d={face} fill="url(#shine)" />}
      {white > 0 && <Path d={face} fill="white" stroke="white" strokeWidth="2.8" opacity={white} />}
    </Svg>
  );
});

const Shadow = memo(function Shadow() {
  return (
    <Svg width="100%" height="100%" viewBox="0 0 180 32">
      <Defs>
        <RadialGradient id="shadow">
          <Stop offset="0" stopColor="#1358D5" stopOpacity="0.32" />
          <Stop offset="1" stopColor="#4788FD" stopOpacity="0" />
        </RadialGradient>
      </Defs>
      <Ellipse cx="90" cy="16" rx="90" ry="16" fill="url(#shadow)" />
    </Svg>
  );
});

type IntroProps = { active: boolean; dark?: boolean; onFinish: () => void };

export function PortalIntro({ active, dark = false, onFinish }: IntroProps) {
  const [ms, setMs] = useState(0);
  const { width, height } = useWindowDimensions();
  const { top } = useSafeAreaInsets();

  useEffect(() => {
    if (!active) {
      onFinish();
      return;
    }
    let frame = 0;
    let stopped = false;
    function finish() {
      if (stopped) return;
      stopped = true;
      cancelAnimationFrame(frame);
      onFinish();
    }
    const motion = AccessibilityInfo.addEventListener('reduceMotionChanged', reduced => {
      if (reduced) finish();
    });
    const app = AppState.addEventListener('change', state => {
      if (state === 'background') finish();
    });
    // The login UI mounts underneath. Never let a stalled frame block access.
    const timeout = setTimeout(finish, INTRO_MS + 400);
    AccessibilityInfo.isReduceMotionEnabled()
      .then(reduced => {
        if (stopped) return;
        if (reduced) return finish();
        const start = performance.now();
        function tick() {
          if (stopped) return;
          const elapsed = performance.now() - start;
          if (elapsed >= INTRO_MS) return finish();
          setMs(elapsed);
          frame = requestAnimationFrame(tick);
        }
        frame = requestAnimationFrame(tick);
      })
      .catch(finish);
    return () => {
      stopped = true;
      clearTimeout(timeout);
      cancelAnimationFrame(frame);
      motion.remove();
      app.remove();
    };
  }, [active, onFinish]);

  if (!active) return null;
  const scale = scaleFor(width, height);
  const lift = ease(ms, 0, 490);
  const dock = ease(ms, 1260, 1810);
  const reveal = ease(ms, 1320, 1660);
  const caption = ease(ms, 380, 780) - ease(ms, 1150, 1340);
  const rest = height / 2 - 60 * scale;
  const size = 90 + (194 * scale - 90) * lift - scale * 30 * ease(ms, 480, 1090);
  // Match the login header: 22 left, safe area + 14 top, 32 square.
  const x = width / 2 + (38 * scale - width / 2) * ease(ms, 1320, 1790);
  const y = height / 2 - 60 * scale * lift + (top + 14 + 16 * scale - rest) * dock;
  const side = size + (32 * scale - size) * dock;

  return (
    <Pressable
      style={styles.cover}
      accessibilityRole="button"
      accessibilityLabel="Skip Student Portal intro"
      accessibilityViewIsModal
      onPress={onFinish}
    >
      <StatusBar style={!dark && ms < 1480 ? 'dark' : 'light'} />
      <View style={[styles.veil, { opacity: 1 - ease(ms, 1740, INTRO_MS) }]}>
        <Svg width="100%" height="100%">
          <Defs>
            <LinearGradient id="veil" x1="0%" x2="0%" y1="0%" y2="100%">
              <Stop offset="0" stopColor="#041536" />
              <Stop offset="0.32" stopColor="#041536" />
              <Stop offset="1" stopColor="#041536" stopOpacity="0" />
            </LinearGradient>
          </Defs>
          <Rect width="100%" height="100%" fill="url(#veil)" />
        </Svg>
      </View>
      <View style={[StyleSheet.absoluteFill, { backgroundColor: dark ? '#090D16' : '#F2F6FF', opacity: 1 - reveal }]}>
        <View style={[StyleSheet.absoluteFill, { opacity: lift }]}>
          <Sky dark={dark} />
        </View>
      </View>
      <View style={[styles.shadow, { top: rest + 78 * scale, opacity: lift * (1 - ease(ms, 1210, 1430)) }]}>
        <Shadow />
      </View>
      <View
        style={[
          styles.caption,
          { top: rest + 117 * scale, opacity: caption, transform: [{ translateY: 14 * (1 - caption) }] },
        ]}
      >
        <Text style={[styles.title, dark && styles.titleDark]}>{APP_NAME}</Text>
        <Text style={[styles.university, dark && styles.universityDark]}>SRM UNIVERSITY AP</Text>
      </View>
      <View
        pointerEvents="none"
        style={[
          styles.mark,
          {
            left: x - 144,
            top: y - 144,
            opacity: 1 - ease(ms, 1790, INTRO_MS),
            transform: [{ scale: side / ((288 * 512) / 720) }],
          },
        ]}
      >
        <Mark ms={Math.min(ms, 1590)} />
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  cover: { ...StyleSheet.absoluteFill, zIndex: 100, alignItems: 'center' },
  veil: { position: 'absolute', left: 0, right: 0, top: 0, height: '40%' },
  shadow: { position: 'absolute', width: 180, height: 32 },
  mark: { position: 'absolute', width: 288, height: 288 },
  caption: { position: 'absolute', left: 0, right: 0, paddingHorizontal: 24, alignItems: 'center' },
  title: { width: '100%', textAlign: 'center', fontSize: 29, lineHeight: 39, fontWeight: '800', letterSpacing: -0.4, color: '#0D2046' },
  titleDark: { color: '#F3F7FF' },
  universityDark: { color: '#98C5FF' },
  university: { width: '100%', textAlign: 'center', marginTop: 5, fontSize: 10, lineHeight: 15, fontWeight: '700', letterSpacing: 1.8, color: '#456CB1' },
});
