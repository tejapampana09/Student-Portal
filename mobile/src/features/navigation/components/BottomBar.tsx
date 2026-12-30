import { useEffect, useState } from 'react';
import { Keyboard, Platform, TouchableOpacity, View } from 'react-native';
import { BlurView } from 'expo-blur';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle, Defs, LinearGradient, Stop } from 'react-native-svg';
import type { TabName } from '@/shared/config/tabs';
import { createStyles } from '@/shared/lib/scale';
import { Text } from '@/shared/ui/Text';
import { MoreHorizontal } from '@/shared/ui/icons';
import { TAB_ICONS } from '../lib/tabIcons';
import type { NavigationProps } from '../types';
import { MoreFeaturesSheet } from './MoreFeaturesSheet';

const PRIMARY_SET = new Set<TabName>(['home', 'submit-code', 'attendance', 'hourly', 'history']);

function ActiveCircle({ id }: { id: string }) {
  return (
    <View style={styles.activeCircle} pointerEvents="none">
      <Svg width="100%" height="100%" viewBox="0 0 30 30">
        <Defs>
          <LinearGradient id={id} x1="0" y1="1" x2="1" y2="0">
            <Stop offset="0" stopColor="#2563EB" />
            <Stop offset="0.55" stopColor="#4F46E5" />
            <Stop offset="1" stopColor="#0284C7" />
          </LinearGradient>
        </Defs>
        <Circle cx="15" cy="15" r="15" fill={`url(#${id})`} />
      </Svg>
    </View>
  );
}

export function BottomBar({ tabs, active, onSelect, blurTarget }: NavigationProps) {
  const insets = useSafeAreaInsets();
  const [typing, setTyping] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const [blurReady, setBlurReady] = useState(Platform.OS !== 'android');

  useEffect(() => {
    if (Platform.OS !== 'android') return;
    const timer = setTimeout(() => setBlurReady(true), 60);
    return () => clearTimeout(timer);
  }, []);

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const shown = Keyboard.addListener('keyboardDidShow', () => {
      if (timer) clearTimeout(timer);
      setTyping(true);
      if (Platform.OS === 'android') setBlurReady(false);
    });
    const hidden = Keyboard.addListener('keyboardDidHide', () => {
      setTyping(false);
      if (Platform.OS === 'android') {
        if (timer) clearTimeout(timer);
        timer = setTimeout(() => setBlurReady(true), 60);
      }
    });
    return () => {
      if (timer) clearTimeout(timer);
      shown.remove();
      hidden.remove();
    };
  }, []);

  if (typing) return null;

  const effectiveActive: TabName | null = active === 'hourly' || active === 'history' ? 'attendance' : active;
  const moreActive = moreOpen || (!!active && !PRIMARY_SET.has(active));

  return (
    <>
      <View style={[styles.anchor, { bottom: Math.max(insets.bottom, 14) }]} pointerEvents="box-none">
        <BlurView
          intensity={Platform.OS === 'android' ? (blurReady ? 100 : 99) : 80}
          tint={Platform.OS === 'android' ? 'default' : 'light'}
          blurReductionFactor={4}
          blurMethod={Platform.OS === 'android' ? (blurReady ? 'dimezisBlurView' : 'none') : undefined}
          blurTarget={blurTarget}
          style={styles.pill}
        >
          <View style={styles.scrim}>
            <View style={styles.specular} pointerEvents="none" />
            {tabs.map(({ name, label }) => {
              const Icon = TAB_ICONS[name];
              const selected = name === effectiveActive && !moreOpen;
              return (
                <TouchableOpacity
                  key={name}
                  style={styles.item}
                  activeOpacity={0.75}
                  onPress={() => onSelect(name)}
                  accessibilityRole="tab"
                  accessibilityState={{ selected }}
                >
                  <View style={styles.iconWrap}>
                    {selected ? <ActiveCircle id={`dock-${name}`} /> : null}
                    <Icon
                      size={16}
                      color={selected ? '#FFFFFF' : '#475569'}
                      strokeWidth={selected ? 2.1 : 1.75}
                    />
                  </View>
                  <Text style={[styles.label, selected && styles.labelActive]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8}>
                    {label}
                  </Text>
                </TouchableOpacity>
              );
            })}

            <TouchableOpacity
              style={styles.item}
              activeOpacity={0.75}
              onPress={() => setMoreOpen(true)}
              accessibilityRole="button"
              accessibilityLabel="More features"
            >
              <View style={styles.iconWrap}>
                {moreActive ? <ActiveCircle id="dock-more" /> : null}
                <MoreHorizontal size={16} color={moreActive ? '#FFFFFF' : '#475569'} strokeWidth={moreActive ? 2.1 : 1.75} />
              </View>
              <Text style={[styles.label, moreActive && styles.labelActive]} numberOfLines={1}>
                More
              </Text>
            </TouchableOpacity>
          </View>
        </BlurView>
      </View>

      <MoreFeaturesSheet visible={moreOpen} active={active} onClose={() => setMoreOpen(false)} onSelect={onSelect} />
    </>
  );
}

const styles = createStyles({
  anchor: { position: 'absolute', left: 16, right: 16, zIndex: 40 },
  pill: {
    height: 56,
    borderRadius: 28,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: 'rgba(226,232,240,0.9)',
    backgroundColor: 'transparent',
    shadowColor: '#0F172A',
    shadowOpacity: 0.12,
    shadowRadius: 18,
    shadowOffset: { width: 0, height: 6 },
    elevation: 5,
  },
  scrim: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-around',
    backgroundColor: Platform.OS === 'android' ? 'rgba(255,255,255,0.16)' : 'rgba(255,255,255,0.42)',
    paddingHorizontal: 8,
  },
  specular: { position: 'absolute', top: 0, left: 26, right: 26, height: 1, backgroundColor: 'rgba(255,255,255,0.92)' },
  item: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingVertical: 4 },
  iconWrap: { width: 30, height: 30, alignItems: 'center', justifyContent: 'center' },
  activeCircle: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0 },
  label: { fontSize: 9.5, lineHeight: 11, marginTop: 2, fontWeight: '500', color: '#64748B' },
  labelActive: { color: '#2563EB', fontWeight: '700' },
});