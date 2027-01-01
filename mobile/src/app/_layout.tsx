import { useCallback, useEffect, useState } from 'react';
import { View } from 'react-native';
import { Stack, usePathname } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import {
  Poppins_300Light,
  Poppins_400Regular,
  Poppins_500Medium,
  Poppins_600SemiBold,
  Poppins_700Bold,
  Poppins_800ExtraBold,
  useFonts,
} from '@expo-google-fonts/poppins';
import { session } from '@/portal/client';
import { startAnalytics, trackScreen } from '@/shared/lib/analytics';
import { useStore } from '@/shared/lib/store';
import { PortalIntro } from '@/features/intro/components/PortalIntro';
import { UpdatePromptHost } from '@/features/updates';
import '@/features/google/lib/backgroundClassroomTask';
import { ToastHost } from '@/shared/ui/toast';
import { usePreferences } from '@/storage/preferences';

void SplashScreen.preventAutoHideAsync().catch(() => {});

export default function RootLayout() {
  const { account } = useStore(session.state);
  const { theme } = usePreferences();
  const isDark = theme === 'dark';
  const rootBg = isDark ? '#090D16' : '#F8FAFC';
  const pathname = usePathname();
  // Keep this flag above the navigator so logout and back navigation never replay the intro.
  const [launching, setLaunching] = useState(() => !account && pathname === '/');
  const finishIntro = useCallback(() => setLaunching(false), []);
  const onEntry = !account && (pathname === '/' || pathname === '/login');
  const [fontsLoaded, fontError] = useFonts({
    Poppins_300Light,
    Poppins_400Regular,
    Poppins_500Medium,
    Poppins_600SemiBold,
    Poppins_700Bold,
    Poppins_800ExtraBold,
  });
  const ready = fontsLoaded || !!fontError;

  useEffect(() => {
    if (ready) void SplashScreen.hideAsync().catch(() => {});
  }, [ready]);

  useEffect(startAnalytics, []);
  useEffect(() => trackScreen(pathname), [pathname]);

  // Wait for bundled Poppins fonts before laying out text so Android never caches narrow Roboto widths.
  if (!ready) {
    return <View style={{ flex: 1, backgroundColor: isDark ? '#090D16' : '#F2F6FF' }} />;
  }

  return (
    <View style={{ flex: 1, backgroundColor: rootBg }}>
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: rootBg } }}>
        <Stack.Screen name="index" options={{ animation: 'none' }} />
        {/* Sign-in resolves the current tab preference. Sign-out returns to the login anchor. */}
        <Stack.Protected guard={!account} redirectTo="index">
          <Stack.Screen name="(public)" options={{ animation: 'none', contentStyle: { backgroundColor: '#010F32' } }} />
        </Stack.Protected>
        <Stack.Protected guard={!!account} redirectTo="(public)">
          <Stack.Screen name="(protected)" options={{ animation: 'none', contentStyle: { backgroundColor: rootBg } }} />
        </Stack.Protected>
        <Stack.Screen name="navigation" options={{ animation: 'fade' }} />
        <Stack.Screen name="privacy" />
        <Stack.Screen name="terms" />
      </Stack>
      <ToastHost />
      <UpdatePromptHost active={ready && !launching} />
      <StatusBar style={isDark ? 'light' : 'dark'} />
      {launching && <PortalIntro active={onEntry} dark={isDark} onFinish={finishIntro} />}
    </View>
  );
}