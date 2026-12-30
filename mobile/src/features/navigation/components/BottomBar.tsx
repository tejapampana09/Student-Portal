import { useEffect, useState } from 'react';
import { Keyboard, TouchableOpacity, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { createStyles } from '@/shared/lib/scale';
import { Text } from '@/shared/ui/Text';
import { UI } from '@/shared/ui/theme';
import { TAB_ICONS } from '../lib/tabIcons';
import type { NavigationProps } from '../types';

export function BottomBar({ tabs, active, onSelect }: NavigationProps) {
  const insets = useSafeAreaInsets();
  const [typing, setTyping] = useState(false);

  useEffect(() => {
    const shown = Keyboard.addListener('keyboardDidShow', () => setTyping(true));
    const hidden = Keyboard.addListener('keyboardDidHide', () => setTyping(false));
    return () => {
      shown.remove();
      hidden.remove();
    };
  }, []);

  if (typing) return null;
  return (
    <View style={[styles.bar, { paddingBottom: Math.max(insets.bottom, 8) }]}>
      <View style={styles.row}>
        {tabs.map(({ name, label }) => {
          const Icon = TAB_ICONS[name];
          const selected = name === active;
          return (
            <TouchableOpacity key={name} style={[styles.tab, selected && styles.active]} activeOpacity={0.75} onPress={() => onSelect(name)} accessibilityRole="tab" accessibilityState={{ selected }}>
              <Icon size={19} color={selected ? UI.blue : UI.muted} />
              <Text style={[styles.text, selected && styles.activeText]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8}>{label}</Text>
            </TouchableOpacity>
          );
        })}
      </View>
    </View>
  );
}

const styles = createStyles({
  bar: { flexGrow: 0, flexShrink: 0, backgroundColor: 'rgba(255,255,255,0.96)', borderTopWidth: 1, borderTopColor: '#DFE7F6', paddingHorizontal: 5, paddingTop: 7, shadowColor: '#17366C', shadowOpacity: 0.05, shadowRadius: 16, shadowOffset: { width: 0, height: -4 }, elevation: 6 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 2 },
  tab: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 3, paddingVertical: 6, paddingHorizontal: 2, borderRadius: 14 },
  active: { backgroundColor: UI.bgSoft },
  text: { fontSize: 10, fontWeight: '600', color: UI.muted },
  activeText: { color: UI.blue, fontWeight: '700' }
});