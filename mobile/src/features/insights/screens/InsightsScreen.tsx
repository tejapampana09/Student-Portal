import { useState } from 'react';
import { ActivityIndicator, ScrollView, TouchableOpacity, View } from 'react-native';
import { Redirect } from 'expo-router';
import { session } from '@/portal/client';
import { createStyles } from '@/shared/lib/scale';
import { useStore } from '@/shared/lib/store';
import { ScreenHeader } from '@/shared/ui/ScreenHeader';
import { Text } from '@/shared/ui/Text';
import { toast } from '@/shared/ui/toast';
import { InsightsBoard } from '../components/InsightsBoard';
import { connect, disconnect, isConnected, isReady, PROPERTY_ID } from '../lib/google';
import { isOwner } from '../lib/owner';

function InsightsGate() {
  const [connected, setConnected] = useState(isConnected);
  const [busy, setBusy] = useState(false);

  const run = async (task: () => Promise<boolean>) => {
    setBusy(true);
    try {
      setConnected(await task());
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Google sign in failed.');
    } finally {
      setBusy(false);
    }
  };

  const signIn = async () => {
    try {
      return await connect();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Google sign in failed.');
      return false;
    }
  };

  if (connected) return <InsightsBoard onSignIn={signIn} onDisconnect={() => void run(() => disconnect().then(() => false))} />;
  return (
    <ScrollView contentContainerStyle={styles.content}>
      <ScreenHeader title="App Analytics" />
      <View style={styles.card}>
        <Text style={styles.text}>{isReady() ? 'Connect the Google account that owns the analytics of this app. Google shows the numbers to that account only.' : PROPERTY_ID ? 'App analytics is set up for Android only. The README has the extra step for iPhone.' : 'The Google Analytics property is not set up in this build yet. The steps are in the README.'}</Text>
        {isReady() ? <TouchableOpacity style={styles.button} onPress={() => void run(connect)} disabled={busy} accessibilityRole="button">{busy ? <ActivityIndicator color="#FFF" /> : <Text style={styles.buttonText}>Connect Google</Text>}</TouchableOpacity> : null}
      </View>
    </ScrollView>
  );
}

export function InsightsScreen() {
  const { account } = useStore(session.state);
  return isOwner(account) ? <InsightsGate /> : <Redirect href="/attendance" />;
}

const styles = createStyles({
  content: { paddingHorizontal: 10, paddingVertical: 14, gap: 12 },
  card: { backgroundColor: '#FFF', borderRadius: 16, borderWidth: 1, borderColor: '#EAF1FF', padding: 16, gap: 14 },
  text: { fontSize: 13, color: '#54678B', lineHeight: 20 },
  button: { height: 48, borderRadius: 12, backgroundColor: '#195BE2', alignItems: 'center', justifyContent: 'center' },
  buttonText: { color: '#FFF', fontSize: 14, fontWeight: '800' }
});