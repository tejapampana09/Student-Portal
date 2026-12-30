import { ScrollView, TouchableOpacity } from 'react-native';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { createStyles } from '@/shared/lib/scale';
import { Text } from '@/shared/ui/Text';
import { ArrowLeft } from '@/shared/ui/icons';
import { UI } from '@/shared/ui/theme';

interface LegalPageProps {
  title: string;
  updated: string;
  sections: { title: string; text: string }[];
}

export function LegalPage({ title, updated, sections }: LegalPageProps) {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  return (
    <ScrollView style={styles.screen} contentContainerStyle={[styles.content, { paddingTop: insets.top + 16, paddingBottom: insets.bottom + 32 }]}>
      <TouchableOpacity style={styles.back} onPress={() => router.canGoBack() ? router.back() : router.replace('/')} hitSlop={10} accessibilityRole="button">
        <ArrowLeft size={20} color={UI.blue} />
        <Text style={styles.backText}>Back</Text>
      </TouchableOpacity>
      <Text style={styles.title} accessibilityRole="header">{title}</Text>
      <Text style={styles.updated}>Last updated {updated}</Text>
      {sections.map(section => (
        <Text key={section.title} style={styles.text}>
          <Text style={styles.heading}>{section.title}{'\n'}</Text>
          {section.text}
        </Text>
      ))}
    </ScrollView>
  );
}

const styles = createStyles({
  screen: { flex: 1, backgroundColor: UI.bg },
  content: { paddingHorizontal: 22, gap: 16 },
  back: { flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'flex-start', paddingVertical: 8, paddingHorizontal: 12, borderRadius: 16, backgroundColor: UI.surface, borderWidth: 1, borderColor: UI.border },
  backText: { fontSize: 13, fontWeight: '700', color: UI.blue },
  title: { fontSize: 28, fontWeight: '800', color: UI.ink, letterSpacing: -0.8 },
  updated: { fontSize: 12, color: UI.muted, marginTop: -10 },
  heading: { fontSize: 15, fontWeight: '800', color: UI.ink, lineHeight: 26 },
  text: { fontSize: 14, color: UI.muted, lineHeight: 21 }
});