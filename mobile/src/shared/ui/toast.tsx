import { useEffect, useState } from 'react';
import { Animated, Pressable } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { createStyles } from '../lib/scale';
import { createStore, useStore } from '../lib/store';
import { Text } from './Text';
import { CircleAlert, CircleCheck, Info } from './icons';

type ToastType = 'success' | 'error' | 'info';
type ToastItem = { id: number; type: ToastType; message: string };

const DURATION: Record<ToastType, number> = { success: 3000, info: 3500, error: 5000 };
const COLORS: Record<ToastType, string> = { success: '#059669', error: '#DC2626', info: '#1F2937' };
const ICONS = { success: CircleCheck, error: CircleAlert, info: Info };
const store = createStore<ToastItem | null>(null);
let counter = 0;

function show(type: ToastType, message: string): void {
  store.set({ id: ++counter, type, message });
}

export const toast = {
  success: (message: string) => show('success', message),
  error: (message: string) => show('error', message),
  info: (message: string) => show('info', message)
};

export function ToastHost() {
  const item = useStore(store);
  return item ? <ToastCard key={item.id} item={item} /> : null;
}

function ToastCard({ item }: { item: ToastItem }) {
  const insets = useSafeAreaInsets();
  const [progress] = useState(() => new Animated.Value(0));
  const Icon = ICONS[item.type];

  useEffect(() => {
    Animated.timing(progress, { toValue: 1, duration: 180, useNativeDriver: true }).start();
    const timer = setTimeout(() => {
      Animated.timing(progress, { toValue: 0, duration: 180, useNativeDriver: true }).start(() => store.set(current => current?.id === item.id ? null : current));
    }, DURATION[item.type]);
    return () => clearTimeout(timer);
  }, [item, progress]);

  const translateY = progress.interpolate({ inputRange: [0, 1], outputRange: [-30, 0] });
  return (
    <Animated.View style={[styles.wrap, { top: insets.top + 12, opacity: progress, transform: [{ translateY }] }]} accessibilityLiveRegion="polite">
      <Pressable style={[styles.card, { backgroundColor: COLORS[item.type] }]} onPress={() => store.set(null)}>
        <Icon size={20} color="#FFF" />
        <Text style={styles.text}>{item.message}</Text>
      </Pressable>
    </Animated.View>
  );
}

const styles = createStyles({
  wrap: { position: 'absolute', left: 16, right: 16, zIndex: 50 },
  card: { flexDirection: 'row', alignItems: 'center', gap: 12, borderRadius: 16, paddingHorizontal: 18, paddingVertical: 14 },
  text: { flex: 1, color: '#FFF', fontSize: 14, fontWeight: '600', lineHeight: 20 }
});