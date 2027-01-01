import { useCallback, useState } from 'react';
import { AppState, ScrollView, TouchableOpacity, View } from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { createStyles } from '@/shared/lib/scale';
import { ScreenHeader } from '@/shared/ui/ScreenHeader';
import { Text } from '@/shared/ui/Text';
import { ChevronRight, Coffee, Moon, Soup, Sunrise, Utensils } from '@/shared/ui/icons';
import { UI, useChromePadding } from '@/shared/ui/theme';
import { todaysMenu, watchMenu, type TodayMenu } from '../../../../src/shared/mess/menu';

const icons = {
  Breakfast: { Icon: Sunrise, ink: '#AE520C', paper: '#FFF0D8' },
  Lunch: { Icon: Soup, ink: '#107660', paper: '#DDF7EB' },
  Snacks: { Icon: Coffee, ink: '#92432A', paper: '#FFE7DA' },
  Dinner: { Icon: Moon, ink: '#5446BF', paper: '#ECE9FF' },
};

function useTodaysMenu() {
  const [menu, setMenu] = useState(() => todaysMenu(Date.now()));
  useFocusEffect(useCallback(() => {
    const { refresh, stop } = watchMenu(setMenu);
    const subscription = AppState.addEventListener('change', state => {
      if (state === 'active') refresh();
      else stop();
    });
    return () => { subscription.remove(); stop(); };
  }, []));
  return menu;
}

export function MessPreview() {
  const router = useRouter();
  const { featured } = useTodaysMenu();
  return (
    <TouchableOpacity style={styles.preview} accessibilityRole="button" accessibilityHint="Opens today's South Mess menu"
      activeOpacity={0.8} onPress={() => router.navigate('/mess')}>
      <View style={styles.previewMark}><Utensils size={19} color={UI.blue} /></View>
      <View style={styles.grow}>
        <Text style={styles.previewTitle}>South Mess{featured ? ` · ${featured.name}` : ''}</Text>
        <Text style={styles.time}>{featured ? `${featured.status} · ${featured.time}` : 'View today’s menu'}</Text>
        {featured && <Text style={styles.sample} numberOfLines={1}>{featured.dishes.join(' · ')}</Text>}
      </View>
      <ChevronRight size={17} color={UI.subtle} />
    </TouchableOpacity>
  );
}

function MealCard({ meal }: { meal: TodayMenu['entries'][number] }) {
  const { Icon, ink, paper } = icons[meal.name];
  const serving = meal.status === 'Serving now';
  return (
    <View style={[styles.card, meal.status && (serving ? styles.serving : styles.next)]}>
      <View style={styles.row}>
        <View style={[styles.mark, { backgroundColor: paper }]}><Icon size={21} color={ink} /></View>
        <View style={styles.grow}>
          <Text accessibilityRole="header" style={styles.meal}>{meal.name}</Text>
          <Text style={styles.time}>{meal.time}</Text>
        </View>
        {meal.status && (
          <View style={[styles.badge, serving && styles.servingBadge]}>
            <Text style={[styles.label, serving && styles.servingLabel]}>{meal.status}</Text>
          </View>
        )}
      </View>
      <View style={styles.food}>
        {meal.dishes.map(dish => (
          <View style={styles.item} key={dish}>
            <View style={styles.dot} />
            <Text style={styles.dish}>{dish}</Text>
          </View>
        ))}
      </View>
    </View>
  );
}

export function MessScreen() {
  const { day, date, entries } = useTodaysMenu();
  const chrome = useChromePadding();
  return (
    <ScrollView contentContainerStyle={[styles.content, chrome]} showsVerticalScrollIndicator={false}>
      <ScreenHeader title="South Mess" subtitle={`Today · ${day}, ${date} · IST`}>
        <View style={styles.previewMark}><Utensils size={20} color={UI.blue} /></View>
      </ScreenHeader>
      {entries.map(meal => <MealCard key={meal.name} meal={meal} />)}
    </ScrollView>
  );
}

const styles = createStyles({
  content: { paddingHorizontal: 16, gap: 14 },
  preview: { flexDirection: 'row', gap: 12, alignItems: 'center', backgroundColor: UI.surface, borderRadius: 18,
    borderWidth: 1, borderColor: UI.border, paddingHorizontal: 14, paddingVertical: 13 },
  previewMark: { backgroundColor: UI.bgSoft, width: 40, height: 40, alignItems: 'center', justifyContent: 'center', borderRadius: 14 },
  previewTitle: { fontSize: 14, fontWeight: '700', color: UI.ink, letterSpacing: -0.25 },
  sample: { fontSize: 12, color: '#475569', marginTop: 2 },
  grow: { flex: 1 },
  card: { backgroundColor: UI.surface, borderWidth: 1, borderColor: UI.border, borderRadius: 20, padding: 15, gap: 14 },
  next: { borderColor: '#93B8FA' },
  serving: { borderColor: '#42B69C' },
  row: { flexDirection: 'row', gap: 10, alignItems: 'center', flexWrap: 'wrap' },
  mark: { width: 42, height: 42, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  meal: { fontSize: 16, fontWeight: '700', letterSpacing: -0.35, color: UI.ink },
  time: { fontSize: 11.5, fontWeight: '500', color: UI.muted },
  badge: { backgroundColor: UI.bgSoft, borderRadius: 14, paddingHorizontal: 9, paddingVertical: 5 },
  label: { color: UI.blue, fontSize: 11, fontWeight: '600' },
  servingBadge: { backgroundColor: '#ECFDF5' },
  servingLabel: { color: '#047857' },
  food: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 14, rowGap: 7, paddingTop: 12, borderTopWidth: 1, borderTopColor: UI.border },
  item: { flexDirection: 'row', alignItems: 'center', maxWidth: '100%', gap: 6 },
  dot: { width: 4, height: 4, borderRadius: 2, backgroundColor: UI.subtle },
  dish: { fontSize: 13, lineHeight: 20, color: '#334155', flexShrink: 1 },
});
