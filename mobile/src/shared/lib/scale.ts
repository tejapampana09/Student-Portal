import { Dimensions, StyleSheet } from 'react-native';
import { isDarkMode } from './themeState';

const BASE_WIDTH = 375;
const SMALLEST = 0.84;
const SCALED = /^(?:fontSize|lineHeight|letterSpacing|(?:min|max)?(?:width|height)|(?:row|column)?gap|(?:padding|margin).*|border.*Radius|top|right|bottom|left)$/i;

export const MAX_FONT_SCALE = 1.15;

export function scaleFor(width: number, height: number): number {
  const shortest = Math.min(width, height);
  return shortest > 0 ? Math.min(1, Math.max(SMALLEST, shortest / BASE_WIDTH)) : 1;
}

export function scaleStyles<T extends object>(styles: T, scale: number): T {
  if (scale === 1) return styles;
  const resize = (style: object) => Object.fromEntries(Object.entries(style).map(([key, value]) => [key, typeof value === 'number' && Math.abs(value) > 1 && SCALED.test(key) ? Math.round(value * scale * 2) / 2 : value]));
  return Object.fromEntries(Object.entries(styles).map(([name, style]) => [name, resize(style)])) as T;
}

const DARK_BG: Record<string, string> = {
  '#FFFFFF': '#111827',
  '#FFF': '#111827',
  '#FCFDFF': '#111827',
  '#F8FAFC': '#090D16',
  '#F4F7FF': '#090D16',
  '#F2F6FF': '#090D16',
  '#F1F5F9': '#1A2336',
  '#EFF6FF': '#17253D',
  '#EAF1FF': '#17253D',
  '#E8EEF8': '#1A2336',
  '#DBEAFE': '#1E3A5F',
  '#FEE2E2': '#3B161B',
  '#FEF2F2': '#3B161B',
  '#FEF3C7': '#3A2A10',
  '#DCFCE7': '#103224',
  '#F0FDF4': '#103224',
  '#EFEAFE': '#291B45',
  '#ECFDF5': '#0C2D23',
};

const DARK_INK: Record<string, string> = {
  '#0F172A': '#F8FAFC',
  '#12213F': '#F8FAFC',
  '#334155': '#CBD5E1',
  '#475569': '#CBD5E1',
  '#54678B': '#94A3B8',
  '#61718C': '#94A3B8',
  '#64748B': '#94A3B8',
  '#78869C': '#94A3B8',
  '#8C9AB1': '#94A3B8',
  '#007953': '#34D399',
  '#047857': '#34D399',
  '#059669': '#34D399',
  '#B33140': '#F87171',
  '#DC2626': '#F87171',
  '#EF4444': '#F87171',
  '#D97706': '#FBBF24',
  '#92400E': '#FBBF24',
  '#2563EB': '#60A5FA',
  '#195BE2': '#60A5FA',
  '#1D4ED8': '#60A5FA',
  '#236AF0': '#60A5FA',
};

const DARK_BORDER: Record<string, string> = {
  '#E2E8F0': '#1E293B',
  '#DCE4F2': '#1E293B',
  '#F1F5F9': '#1E293B',
  '#CBD5E1': '#334155',
  '#C2D0E6': '#334155',
  '#FECACA': '#5C1D24',
  '#FDE68A': '#5A4016',
};

const BORDER_KEYS = new Set(['borderColor', 'borderTopColor', 'borderBottomColor', 'borderLeftColor', 'borderRightColor']);

export function mapDarkStyles<T extends object>(styles: T): T {
  const convert = (style: object) =>
    Object.fromEntries(
      Object.entries(style).map(([key, value]) => {
        if (typeof value !== 'string') return [key, value];
        const upper = value.toUpperCase();
        if (key === 'backgroundColor' && DARK_BG[upper]) return [key, DARK_BG[upper]];
        if (key === 'color' && DARK_INK[upper]) return [key, DARK_INK[upper]];
        if (BORDER_KEYS.has(key) && DARK_BORDER[upper]) return [key, DARK_BORDER[upper]];
        if (key === 'shadowColor') return [key, '#000000'];
        return [key, value];
      }),
    );
  return Object.fromEntries(Object.entries(styles).map(([name, style]) => [name, convert(style)])) as T;
}

const { width, height } = Dimensions.get('window');
const scale = scaleFor(width, height);

export const createStyles: typeof StyleSheet.create = styles => {
  const lightSheet = StyleSheet.create(scaleStyles(styles, scale));
  const darkSheet = StyleSheet.create(scaleStyles(mapDarkStyles(styles), scale));
  return new Proxy(lightSheet, {
    get(_target, prop) {
      return (isDarkMode() ? darkSheet : lightSheet)[prop as keyof typeof lightSheet];
    },
  });
};