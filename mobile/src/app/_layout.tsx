import { useCallback, useEffect, useState } from 'react';
import { Stack, usePathname } from 'expo-router';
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
import { PortalIntro } from '@/shared/ui/PortalIntro';
import { ToastHost } from '@/shared/ui/toast';
import { usePreferences } from '@/storage/preferences';

export default function RootLayout() {
  const { account } = useStore(session.state);
  const { theme } = usePreferences();
  const pathname = usePathname();
  // Keep this flag above the navigator so logout and back navigation never replay the intro.
  const [launching, setLaunching] = useState(() => !account && pathname === '/');
  const finishIntro = useCallback(() => setLaunching(false), []);
  const onEntry = !account && (pathname === '/' || pathname === '/login');
  useFonts({
    Poppins_300Light,
    Poppins_400Regular,
    Poppins_500Medium,
    Poppins_600SemiBold,
    Poppins_700Bold,
    Poppins_800ExtraBold,
  });

  useEffect(startAnalytics, []);
  useEffect(() => trackScreen(pathname), [pathname]);

  return (
    <>
      <Stack screenOptions={{ headerShown: false }}>
        <Stack.Screen name="index" options={{ animation: 'none' }} />
        <Stack.Protected guard={!account}><Stack.Screen name="(public)" options={{ animation: 'fade' }} /></Stack.Protected>
        <Stack.Protected guard={!!account}><Stack.Screen name="(protected)" options={{ animation: 'fade' }} /></Stack.Protected>
        <Stack.Screen name="navigation" options={{ animation: 'fade' }} />
        <Stack.Screen name="privacy" />
        <Stack.Screen name="terms" />
      </Stack>
      <ToastHost />
      <StatusBar style={theme === 'dark' ? 'light' : 'dark'} />
      {launching && <PortalIntro active={onEntry} dark={theme === 'dark'} onFinish={finishIntro} />}
    </>
  );
}