import { TouchableOpacity, View } from 'react-native';
import { createStyles } from '../lib/scale';
import { Text } from './Text';

interface SegmentTabsProps<T extends string> {
  items: readonly { value: T; label: string }[];
  active: T;
  onSelect: (value: T) => void;
}

/** Website-styled segmented pill switcher shared across Attendance and Exams views. */
export function SegmentTabs<T extends string>({ items, active, onSelect }: SegmentTabsProps<T>) {
  return (
    <View style={styles.track}>
      {items.map(({ value, label }) => {
        const selected = value === active;
        return (
          <TouchableOpacity
            key={value}
            style={[styles.tab, selected && styles.tabActive]}
            activeOpacity={0.78}
            onPress={() => onSelect(value)}
            accessibilityRole="tab"
            accessibilityState={{ selected }}
          >
            <Text style={[styles.label, selected && styles.labelActive]} numberOfLines={1}>
              {label}
            </Text>
          </TouchableOpacity>
        );
      })}
    </View>
  );
}

const styles = createStyles({
  track: {
    flexDirection: 'row',
    backgroundColor: '#F1F5F9',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 14,
    padding: 3,
    gap: 2,
  },
  tab: {
    flex: 1,
    paddingVertical: 8,
    paddingHorizontal: 6,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tabActive: {
    backgroundColor: '#FFFFFF',
    shadowColor: '#0F172A',
    shadowOpacity: 0.06,
    shadowRadius: 4,
    shadowOffset: { width: 0, height: 1 },
    elevation: 1,
  },
  label: {
    fontSize: 12,
    fontWeight: '500',
    color: '#64748B',
  },
  labelActive: {
    color: '#2563EB',
    fontWeight: '700',
  },
});
