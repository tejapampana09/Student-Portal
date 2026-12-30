import { useEffect, useState } from 'react';
import { ScrollView, TouchableOpacity, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { session } from '@/portal/client';
import { createStyles } from '@/shared/lib/scale';
import { useStore } from '@/shared/lib/store';
import { Text } from '@/shared/ui/Text';
import { ArrowRight, Check } from '@/shared/ui/icons';
import { UI } from '@/shared/ui/theme';
import { getPreferences, setPreferences, type Navigation } from '@/storage/preferences';
import { NavigationPreview } from '../components/NavigationPreview';
import { startRoute } from '../lib/startRoute';

const WAIT_SECONDS = 5;
const CHOICES: { value: Navigation; title: string; text: string; recommended?: boolean }[] = [
  { value: 'bottom', title: 'Bottom bar', text: 'Icons with names at the bottom, close to your thumb', recommended: true },
  { value: 'sidebar', title: 'Side bar', text: 'A thin column of icons on the left' },
  { value: 'top', title: 'Top bar', text: 'Page names in one row at the top' }
];

export function NavigationScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const signedIn = !!useStore(session.state).account;
  const [selected, setSelected] = useState<Navigation>(() => getPreferences().navigation);
  const [wait, setWait] = useState(WAIT_SECONDS);

  useEffect(() => {
    if (!wait) return;
    const timer = setTimeout(() => setWait(wait - 1), 1000);
    return () => clearTimeout(timer);
  }, [wait]);

  const finish = () => {
    setPreferences({ navigation: selected, navigationChosen: true });
    router.replace(signedIn ? startRoute(true, 1) : '/login');
  };

  return (
    <ScrollView style={styles.screen} contentContainerStyle={[styles.content, { paddingTop: insets.top + 24, paddingBottom: insets.bottom + 24 }]}>
      <View style={styles.head}>
        <Text style={styles.eyebrow}>PERSONALIZE</Text>
        <Text style={styles.title} accessibilityRole="header">Choose your navigation</Text>
        <Text style={styles.subtitle}>How do you want to move between pages?</Text>
      </View>
      {CHOICES.map(({ value, title, text, recommended }) => {
        const active = value === selected;
        return (
          <TouchableOpacity key={value} style={[styles.choice, active && styles.active]} onPress={() => setSelected(value)} activeOpacity={0.85} accessibilityRole="radio" accessibilityState={{ checked: active }} accessibilityLabel={`${title}. ${text}${recommended ? '. Recommended' : ''}`}>
            <NavigationPreview navigation={value} />
            <View style={styles.names}>
              {recommended ? <Text style={styles.badge}>RECOMMENDED</Text> : null}
              <Text style={styles.choiceTitle}>{title}</Text>
              <Text style={styles.choiceText}>{text}</Text>
            </View>
            <View style={[styles.mark, active && styles.marked]}>{active ? <Check size={14} color="#FFF" /> : null}</View>
          </TouchableOpacity>
        );
      })}
      <TouchableOpacity style={[styles.button, wait > 0 && styles.waiting]} onPress={finish} disabled={wait > 0} accessibilityRole="button" accessibilityState={{ disabled: wait > 0 }}>
        <Text style={styles.buttonText}>{wait ? `Continue in ${wait}` : 'Continue'}</Text>
        {wait ? null : <ArrowRight size={20} color="#FFF" />}
      </TouchableOpacity>
      <Text style={styles.footer}>You can change this later in Settings</Text>
    </ScrollView>
  );
}

const styles = createStyles({
  screen: { flex: 1, backgroundColor: UI.bg },
  content: { flexGrow: 1, justifyContent: 'center', paddingHorizontal: 20, gap: 12, width: '100%', maxWidth: 560, alignSelf: 'center' },
  head: { alignItems: 'center', marginBottom: 8, gap: 6 },
  eyebrow: { fontSize: 11, fontWeight: '800', color: UI.blue, letterSpacing: 1.5 },
  title: { fontSize: 24, fontWeight: '800', color: UI.ink, textAlign: 'center', letterSpacing: -0.6 },
  subtitle: { fontSize: 14, color: UI.muted, textAlign: 'center' },
  choice: { flexDirection: 'row', alignItems: 'center', gap: 14, backgroundColor: UI.surface, padding: 12, borderRadius: 18, borderWidth: 2, borderColor: UI.border },
  active: { borderColor: UI.blue, backgroundColor: UI.surface },
  names: { flex: 1, alignItems: 'flex-start', gap: 4 },
  badge: { fontSize: 9, fontWeight: '800', color: UI.blue, backgroundColor: UI.bgSoft, paddingHorizontal: 7, paddingVertical: 3, borderRadius: 6, overflow: 'hidden', marginBottom: 2 },
  choiceTitle: { fontSize: 16, fontWeight: '700', color: UI.ink },
  choiceText: { fontSize: 12, color: UI.muted, lineHeight: 17 },
  mark: { width: 24, height: 24, borderRadius: 12, borderWidth: 2, borderColor: UI.borderStrong, alignItems: 'center', justifyContent: 'center' },
  marked: { backgroundColor: UI.blue, borderColor: UI.blue },
  button: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10, height: 54, borderRadius: 16, backgroundColor: UI.blue, marginTop: 10, shadowColor: UI.blue, shadowOpacity: 0.22, shadowRadius: 10, shadowOffset: { width: 0, height: 5 }, elevation: 3 },
  waiting: { opacity: 0.45 },
  buttonText: { fontSize: 16, fontWeight: '800', color: '#FFFFFF' },
  footer: { fontSize: 11, color: UI.subtle, textAlign: 'center', marginTop: 4 }
});