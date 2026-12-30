import { useSafeAreaInsets } from 'react-native-safe-area-context';

/** Design tokens blending the website slate/blue glass UI with Student Portal palette. */
export const UI = {
  bg: '#F8FAFC',
  bgCover: '#FCFDFF',
  bgSoft: '#EFF6FF',
  bgTint: '#E8EEF8',
  surface: '#FFFFFF',
  surfaceAlt: '#F1F5F9',
  surfaceMuted: '#EFF6FF',
  border: '#E2E8F0',
  borderStrong: '#CBD5E1',
  borderNav: '#E2E8F0',
  ink: '#0F172A',
  muted: '#64748B',
  subtle: '#94A3B8',
  blue: '#2563EB',
  blueBright: '#3B82F6',
  blueDeep: '#1D4ED8',
  navy: '#0F172A',
  navyDark: '#0C2662',
  navyMid: '#123887',
  avatar: '#183564',
  good: '#059669',
  goodBg: '#DCFCE7',
  warn: '#D97706',
  warnBg: '#FEF3C7',
  warnBorder: '#FDE68A',
  bad: '#DC2626',
  badBg: '#FEE2E2',
  purple: '#7842CF',
  purpleBg: '#EFEAFE',
  track: '#E2E8F0',
} as const;

export const TOP_BAR_HEIGHT = 60;
export const FLOATING_DOCK_CLEARANCE = 92;

export function useChromePadding() {
  const insets = useSafeAreaInsets();
  return {
    paddingTop: insets.top + TOP_BAR_HEIGHT + 14,
    paddingBottom: Math.max(insets.bottom, 12) + FLOATING_DOCK_CLEARANCE,
  };
}
