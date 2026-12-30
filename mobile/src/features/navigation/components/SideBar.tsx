import { useEffect, useRef, type ComponentRef } from 'react';
import { ScrollView, TouchableOpacity } from 'react-native';
import { createStyles } from '@/shared/lib/scale';
import { UI } from '@/shared/ui/theme';
import { TAB_ICONS } from '../lib/tabIcons';
import type { NavigationProps } from '../types';

export function SideBar({ tabs, active, onSelect }: NavigationProps) {
  const scroller = useRef<ComponentRef<typeof ScrollView>>(null);
  const height = useRef(0);
  const position = tabs.findIndex(({ name }) => name === active);

  const center = (index: number, animated: boolean) => {
    if (index >= 0 && height.current) scroller.current?.scrollTo({ y: Math.max(0, styles.content.paddingVertical + index * (styles.item.height + styles.content.gap) + styles.item.height / 2 - height.current / 2), animated });
  };

  useEffect(() => center(position, true), [position]);

  return (
    <ScrollView ref={scroller} showsVerticalScrollIndicator={false} style={styles.bar} contentContainerStyle={styles.content} onLayout={event => { height.current = event.nativeEvent.layout.height; center(position, false); }}>
      {tabs.map(({ name, label }) => {
        const Icon = TAB_ICONS[name];
        return (
          <TouchableOpacity key={name} style={[styles.item, name === active && styles.active]} onPress={() => onSelect(name)} accessibilityRole="tab" accessibilityLabel={label} accessibilityState={{ selected: name === active }}>
            <Icon size={20} color={name === active ? UI.blue : UI.muted} />
          </TouchableOpacity>
        );
      })}
    </ScrollView>
  );
}

const styles = createStyles({
  bar: { flexGrow: 0, flexShrink: 0, width: 52, backgroundColor: UI.surface, borderRightWidth: 1, borderRightColor: UI.borderNav },
  content: { alignItems: 'center', paddingVertical: 8, gap: 4 },
  item: { width: 42, height: 42, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  active: { backgroundColor: UI.bgSoft }
});