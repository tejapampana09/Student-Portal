import { Dimensions, StyleSheet } from 'react-native';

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

const { width, height } = Dimensions.get('window');
const scale = scaleFor(width, height);

export const createStyles: typeof StyleSheet.create = styles => StyleSheet.create(scaleStyles(styles, scale));