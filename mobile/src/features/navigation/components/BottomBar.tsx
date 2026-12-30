import { useEffect, useState } from 'react';
import { Keyboard, Platform, TouchableOpacity, View } from 'react-native';
import { BlurView } from 'expo-blur';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { TabName } from '@/shared/config/tabs';
import { createStyles } from '@/shared/lib/scale';
import { Text } from '@/shared/ui/Text';
import { MoreHorizontal } from '@/shared/ui/icons';
import { TAB_ICONS } from '../lib/tabIcons';
import type { NavigationProps } from '../types';
import { MoreFeaturesSheet } from './MoreFeaturesSheet';

const PRIMARY_SET = new Set<TabName>(['home', 'submit-code', 'attendance', 'hourly', 'history']);

export function BottomBar({ tabs, active, onSelect, blurTarget }: NavigationProps) {
  const insets = useSafeAreaInsets();
  const [typing, setTyping] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);

  useEffect(() => {
    const shown = Keyboard.addListener('keyboardDidShow', () => setTyping(true));
    const hidden = Keyboard.addListener('keyboardDidHide', () => setTyping(false));
    return () => {
      shown.remove();
      hidden.remove();
    };
  }, []);

  if (typing) return null;

  const effectiveActive: TabName | null = active === 'hourly' || active === 'history' ? 'attendance' : active;
  const moreActive = moreOpen || (!!active && !PRIMARY_SET.has(active));

  return (
    <>
      <View style={[styles.anchor, { bottom: Math.max(insets.bottom, 12) }]} pointerEvents="box-none">
        {/* Exact web .liquid-dock glass recipe: blur(24px) + rgba(255,255,255,0.55) + white rim + top highlight */}
        <View style={styles.pillRing}>
          <BlurView
            intensity={Platform.OS === 'android' ? 100 : 80}
            tint="default"
            blurReductionFactor={4}
            blurMethod={Platform.OS === 'android' ? 'dimezisBlurView' : undefined}
            blurTarget={blurTarget}
            style={styles.pill}
          >
            <View style={styles.scrim}>
              <View style={styles.specular} pointerEvents="none" />
              {tabs.map(({ name, label }) => {
                const Icon = TAB_ICONS[name];
                const selected = name === effectiveActive && !moreOpen;
                const isCapture = name === 'submit-code';
                return (
                  <TouchableOpacity
                    key={name}
                    style={styles.item}
                    activeOpacity={0.78}
                    onPress={() => onSelect(name)}
                    accessibilityRole="tab"
                    accessibilityState={{ selected }}
                  >
                    <View style={styles.iconWrap}>
                      {selected ? (
                        <View style={styles.iconActiveBg} />
                      ) : isCapture ? (
                        <View style={styles.captureIdleBg} />
                      ) : null}
                      <Icon
                        size={isCapture ? 18 : 17}
                        color={selected ? '#FFFFFF' : isCapture ? '#2563EB' : '#475569'}
                        strokeWidth={selected || isCapture ? 2.1 : 1.8}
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
                activeOpacity={0.78}
                onPress={() => setMoreOpen(true)}
                accessibilityRole="button"
                accessibilityLabel="More features"
              >
                <View style={styles.iconWrap}>
                  {moreActive ? <View style={styles.iconActiveBg} /> : null}
                  <MoreHorizontal size={17} color={moreActive ? '#FFFFFF' : '#475569'} strokeWidth={moreActive ? 2.2 : 1.8} />
                </View>
                <Text style={[styles.label, moreActive && styles.labelActive]} numberOfLines={1}>
                  More
                </Text>
              </TouchableOpacity>
            </View>
          </BlurView>
        </View>
      </View>

      <MoreFeaturesSheet visible={moreOpen} active={active} onClose={() => setMoreOpen(false)} onSelect={onSelect} />
    </>
  );
}

const styles = createStyles({
  anchor: { position: 'absolute', left: 14, right: 14, zIndex: 40 },
  pillRing: {
    borderRadius: 999,
    borderWidth: 1,
    borderColor: 'rgba(15,23,42,0.06)',
    shadowColor: '#000000',
    shadowOpacity: 0.14,
    shadowRadius: 20,
    shadowOffset: { width: 0, height: 8 },
  },
  pill: { borderRadius: 999, overflow: 'hidden', borderWidth: 1, borderColor: 'rgba(255,255,255,0.72)', backgroundColor: 'transparent' },
  scrim: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-around', backgroundColor: Platform.OS === 'android' ? 'rgba(255,255,255,0.20)' : 'rgba(255,255,255,0.35)', paddingVertical: 7, paddingHorizontal: 8 },
  specular: { position: 'absolute', top: 0, left: 24, right: 24, height: 1, backgroundColor: 'rgba(255,255,255,0.9)' },
  item: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 2 },
  iconWrap: { width: 34, height: 34, borderRadius: 17, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
  iconActiveBg: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, borderRadius: 17, backgroundColor: '#2563EB' },
  captureIdleBg: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, borderRadius: 17, backgroundColor: '#EFF6FF', borderWidth: 1, borderColor: '#BFDBFE' },
  label: { fontSize: 9.5, fontWeight: '500', color: '#475569' },
  labelActive: { color: '#2563EB', fontWeight: '700' },
});