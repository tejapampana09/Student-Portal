import { type ComponentRef, forwardRef } from 'react';
import { StyleSheet, Text as NativeText, TextInput as NativeTextInput, type TextInputProps, type TextProps, type TextStyle } from 'react-native';
import { MAX_FONT_SCALE } from '../lib/scale';

function poppinsFor(weight?: TextStyle['fontWeight']): string {
  switch (String(weight ?? '400')) {
    case '300':
      return 'Poppins_300Light';
    case '500':
      return 'Poppins_500Medium';
    case '600':
      return 'Poppins_600SemiBold';
    case '700':
    case 'bold':
      return 'Poppins_700Bold';
    case '800':
    case '900':
      return 'Poppins_800ExtraBold';
    default:
      return 'Poppins_400Regular';
  }
}

function resolveFont(style: TextProps['style'] | TextInputProps['style']): TextStyle {
  const flat = StyleSheet.flatten(style) ?? {};
  // Keep explicit monospace fonts untouched (e.g. code inputs / reg numbers)
  if (flat.fontFamily && flat.fontFamily !== 'Poppins') return {};
  return { fontFamily: poppinsFor(flat.fontWeight), fontWeight: 'normal' };
}

export function Text({ style, ...props }: TextProps) {
  return (
    <NativeText
      maxFontSizeMultiplier={MAX_FONT_SCALE}
      textBreakStrategy="simple"
      android_hyphenationFrequency="none"
      {...props}
      style={[style, resolveFont(style)]}
    />
  );
}

export const TextInput = forwardRef<ComponentRef<typeof NativeTextInput>, TextInputProps>(function TextInput({ style, ...props }, ref) {
  return <NativeTextInput ref={ref} maxFontSizeMultiplier={MAX_FONT_SCALE} {...props} style={[style, resolveFont(style)]} />;
});