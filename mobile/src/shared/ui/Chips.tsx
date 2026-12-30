import { ScrollView, TouchableOpacity } from 'react-native';
import { createStyles } from '../lib/scale';
import { Text } from './Text';
import { UI } from './theme';

interface ChipsProps<T extends string> {
  options: { value: T; label: string }[];
  selected: T | null;
  onSelect: (value: T) => void;
}

export function Chips<T extends string>({ options, selected, onSelect }: ChipsProps<T>) {
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.row} style={styles.scroll}>
      {options.map(({ value, label }) => {
        const active = value === selected;
        return (
          <TouchableOpacity key={value} style={[styles.chip, active && styles.active]} onPress={() => onSelect(value)} accessibilityRole="button" accessibilityState={{ selected: active }}>
            <Text style={[styles.text, active && styles.activeText]}>{label}</Text>
          </TouchableOpacity>
        );
      })}
    </ScrollView>
  );
}

const styles = createStyles({
  scroll: { flexGrow: 0 },
  row: { gap: 8 },
  chip: { paddingHorizontal: 14, paddingVertical: 8, borderRadius: 14, backgroundColor: UI.surface, borderWidth: 1, borderColor: UI.borderStrong },
  active: { backgroundColor: UI.blue, borderColor: UI.blue },
  text: { fontSize: 12, fontWeight: '700', color: UI.muted },
  activeText: { color: '#FFFFFF' }
});