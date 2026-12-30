import { View } from 'react-native';
import type { TabName } from '@/shared/config/tabs';
import { createStyles } from '@/shared/lib/scale';
import { UI } from '@/shared/ui/theme';
import type { Navigation } from '@/storage/preferences';
import { TAB_ICONS } from '../lib/tabIcons';

const SHOWN: TabName[] = ['attendance', 'timetable', 'marks', 'profile'];

function Page() {
  return (
    <View style={styles.page}>
      <View style={styles.heading} />
      {[0, 1].map(card => (
        <View key={card} style={styles.card}>
          <View style={styles.line} />
          <View style={styles.shortLine} />
        </View>
      ))}
    </View>
  );
}

function Icons({ named }: { named: boolean }) {
  return SHOWN.map((name, index) => {
    const Icon = TAB_ICONS[name];
    return (
      <View key={name} style={[styles.item, index === 0 && styles.active]}>
        <Icon size={10} color={index === 0 ? UI.blue : UI.muted} />
        {named ? <View style={[styles.name, index === 0 && styles.activeName]} /> : null}
      </View>
    );
  });
}

export function NavigationPreview({ navigation }: { navigation: Navigation }) {
  return (
    <View style={styles.phone} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
      <View style={styles.header}><View style={styles.student} /></View>
      {navigation === 'top' ? <View style={styles.top}>{SHOWN.slice(0, 3).map((name, index) => <View key={name} style={[styles.tab, index === 0 && styles.active]}><View style={[styles.name, index === 0 && styles.activeName]} /></View>)}</View> : null}
      <View style={styles.body}>
        {navigation === 'sidebar' ? <View style={styles.side}><Icons named={false} /></View> : null}
        <Page />
      </View>
      {navigation === 'bottom' ? <View style={styles.bottom}><Icons named /></View> : null}
    </View>
  );
}

const styles = createStyles({
  phone: { width: 96, height: 136, borderRadius: 12, borderWidth: 2, borderColor: UI.borderStrong, backgroundColor: UI.bg, overflow: 'hidden' },
  header: { height: 20, backgroundColor: UI.navyDark, alignItems: 'center', justifyContent: 'center' },
  student: { width: 40, height: 4, borderRadius: 2, backgroundColor: '#FFFFFF' },
  body: { flex: 1, flexDirection: 'row' },
  page: { flex: 1, padding: 6, gap: 5 },
  heading: { width: 28, height: 4, borderRadius: 2, backgroundColor: UI.ink },
  card: { backgroundColor: UI.surface, borderRadius: 5, borderWidth: 1, borderColor: UI.border, padding: 6, gap: 4 },
  line: { height: 4, borderRadius: 2, backgroundColor: UI.borderStrong },
  shortLine: { width: '55%', height: 4, borderRadius: 2, backgroundColor: UI.bgSoft },
  bottom: { flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: 4, paddingVertical: 3, backgroundColor: UI.surface, borderTopWidth: 1, borderTopColor: UI.borderNav },
  side: { width: 22, alignItems: 'center', paddingVertical: 4, gap: 3, backgroundColor: UI.surface, borderRightWidth: 1, borderRightColor: UI.borderNav },
  top: { flexDirection: 'row', gap: 3, paddingHorizontal: 4, paddingVertical: 4, backgroundColor: UI.surface, borderBottomWidth: 1, borderBottomColor: UI.borderNav },
  tab: { flex: 1, height: 12, borderRadius: 5, alignItems: 'center', justifyContent: 'center' },
  item: { alignItems: 'center', justifyContent: 'center', gap: 2, padding: 4, borderRadius: 5 },
  name: { width: 13, height: 3, borderRadius: 1.5, backgroundColor: UI.subtle },
  activeName: { backgroundColor: UI.blue },
  active: { backgroundColor: UI.bgSoft }
});