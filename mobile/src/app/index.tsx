import { useEffect, useState } from 'react';
import { Animated, Easing, Image, View } from 'react-native';
import { useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { startRoute } from '@/features/navigation';
import { session } from '@/portal/client';
import { createStyles } from '@/shared/lib/scale';
import { useStore } from '@/shared/lib/store';
import { getSavedAccounts } from '@/storage/vault';

const logo = require('@/assets/images/portal-logo.png');

export default function Index() {
  const router = useRouter();
  const signedIn = !!useStore(session.state).account;
  const [pulse] = useState(() => new Animated.Value(1));

  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, {
          toValue: 0.52,
          duration: 1150,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
        Animated.timing(pulse, {
          toValue: 1,
          duration: 1150,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
      ])
    );
    loop.start();

    const timer = setTimeout(() => {
      router.replace(startRoute(signedIn, getSavedAccounts().length));
    }, 650);

    return () => {
      loop.stop();
      clearTimeout(timer);
    };
  }, [router, signedIn, pulse]);

  return (
    <View style={styles.boot}>
      <StatusBar style="dark" />
      <Animated.View style={{ opacity: pulse }}>
        <Image source={logo} style={styles.logo} resizeMode="contain" accessibilityLabel="Loading Student Portal" />
      </Animated.View>
    </View>
  );
}

const styles = createStyles({
  boot: { flex: 1, backgroundColor: '#F2F6FF', alignItems: 'center', justifyContent: 'center' },
  logo: { width: 96, height: 96 },
});