import { Image, ScrollView, TouchableOpacity, View } from 'react-native';
import { Link, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { APP_NAME } from '@/shared/config/app';
import { createStyles, MAX_FONT_SCALE } from '@/shared/lib/scale';
import { CampusArt } from '@/shared/ui/CampusArt';
import { Text } from '@/shared/ui/Text';
import { ArrowRight, Calculator, Calendar, CalendarCheck, Clock } from '@/shared/ui/icons';
import { UI } from '@/shared/ui/theme';
import { getPreferences } from '@/storage/preferences';

const portalLogo = require('@/assets/images/portal-logo.png');

const FEATURES = [
  { icon: CalendarCheck, title: 'Attendance & bunk planner', text: 'Track attendance, OD/ML, and plan your bunks' },
  { icon: Clock, title: 'Today & hourly status', text: 'Check hour-by-hour attendance for the day' },
  { icon: Calendar, title: 'Timetable & subjects', text: 'Your day, week, and enrolled courses offline' },
  { icon: Calculator, title: 'Marks & CGPA calculator', text: 'Internal marks, past results, and grade projection' },
];

export function LandingScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  return (
    <ScrollView style={styles.screen} bounces={false} contentContainerStyle={[styles.scroll, { paddingBottom: insets.bottom + 24 }]}>
      <View style={[styles.cover, { paddingTop: insets.top + 10 }]}>
        <CampusArt />
        <View style={[styles.brand, { top: insets.top + 14 }]}>
          <Image source={portalLogo} style={styles.logo} resizeMode="contain" />
          <Text style={styles.brandText}>{APP_NAME}</Text>
        </View>
      </View>

      <View style={styles.sheet}>
        <View style={styles.head}>
          <Text style={styles.eyebrow}>SRM UNIVERSITY AP</Text>
          <Text style={styles.title}>{APP_NAME}</Text>
          <Text style={styles.subtitle}>Your student portal, made simple</Text>
        </View>
        {FEATURES.map(({ icon: Icon, title, text }) => (
          <View key={title} style={styles.feature}>
            <View style={styles.icon}><Icon size={20} color={UI.blue} /></View>
            <View style={styles.names}>
              <Text style={styles.featureTitle}>{title}</Text>
              <Text style={styles.featureText}>{text}</Text>
            </View>
          </View>
        ))}
        <TouchableOpacity style={styles.button} onPress={() => router.push(getPreferences().navigationChosen ? '/login' : '/navigation')} accessibilityRole="button">
          <Text style={styles.buttonText}>Get started</Text>
          <ArrowRight size={20} color="#FFF" />
        </TouchableOpacity>
        <Text style={styles.footer}>By using this app, you agree to our <Link href="/terms" style={styles.link} maxFontSizeMultiplier={MAX_FONT_SCALE}>Terms of Service</Link> and <Link href="/privacy" style={styles.link} maxFontSizeMultiplier={MAX_FONT_SCALE}>Privacy Policy</Link>.</Text>
        <Text style={styles.footer}>Not affiliated with SRM University AP</Text>
      </View>
    </ScrollView>
  );
}

const styles = createStyles({
  screen: { flex: 1, backgroundColor: UI.bgCover },
  scroll: { flexGrow: 1 },
  cover: { backgroundColor: UI.navy, position: 'relative', overflow: 'hidden' },
  brand: { position: 'absolute', left: 22, flexDirection: 'row', alignItems: 'center', gap: 9 },
  logo: { width: 32, height: 32, tintColor: '#FFFFFF' },
  brandText: { fontSize: 17, fontWeight: '800', color: '#FFFFFF', letterSpacing: -0.4 },
  sheet: {
    flex: 1,
    marginTop: -18,
    backgroundColor: UI.bgCover,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingHorizontal: 22,
    paddingTop: 24,
    gap: 10,
  },
  head: { marginBottom: 4, gap: 4 },
  eyebrow: { fontSize: 11, fontWeight: '800', color: UI.blue, letterSpacing: 1.6, textTransform: 'uppercase' },
  title: { fontSize: 32, fontWeight: '800', color: UI.ink, letterSpacing: -1.1 },
  subtitle: { fontSize: 15, color: UI.muted },
  feature: { flexDirection: 'row', alignItems: 'center', gap: 13, backgroundColor: UI.surface, padding: 13, borderRadius: 16, borderWidth: 1, borderColor: UI.border },
  icon: { width: 40, height: 40, borderRadius: 12, backgroundColor: UI.bgSoft, justifyContent: 'center', alignItems: 'center' },
  names: { flex: 1 },
  featureTitle: { fontSize: 14, fontWeight: '700', color: UI.ink },
  featureText: { fontSize: 12, color: UI.muted, marginTop: 2 },
  button: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    height: 54,
    borderRadius: 16,
    backgroundColor: UI.blue,
    marginTop: 10,
    shadowColor: UI.blue,
    shadowOpacity: 0.24,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 6 },
    elevation: 4,
  },
  buttonText: { fontSize: 16, fontWeight: '800', color: '#FFFFFF' },
  footer: { fontSize: 11, color: UI.subtle, textAlign: 'center', lineHeight: 17 },
  link: { color: UI.blue, fontWeight: '600' }
});