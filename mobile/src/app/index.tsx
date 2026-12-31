import { useEffect } from 'react';
import { Image, StyleSheet, View } from 'react-native';
import { useRouter } from 'expo-router';
import { startRoute } from '@/features/navigation';
import { session } from '@/portal/client';
import { useStore } from '@/shared/lib/store';
import { usePreferences } from '@/storage/preferences';

const logo = require('@/assets/images/portal-logo.png');

export default function Index() {
  const signedIn = !!useStore(session.state).account;
  const { theme } = usePreferences();
  const router = useRouter();

  // A guard can mount this screen before it receives focus. Route on mount instead.
  useEffect(() => {
    router.replace(startRoute(signedIn));
  }, [router, signedIn]);

  return (
    <View style={[styles.loading, { backgroundColor: theme === 'dark' ? '#090D16' : '#F2F6FF' }]}>
      <Image source={logo} style={styles.logo} resizeMode="contain" accessibilityLabel="Loading Student Portal" />
    </View>
  );
}

const styles = StyleSheet.create({
  loading: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  logo: { width: 72, height: 72 },
});
