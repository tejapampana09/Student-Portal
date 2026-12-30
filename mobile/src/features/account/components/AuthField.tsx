import { useRef, useState, type ComponentRef } from 'react';
import { Pressable, TextInput as NativeTextInput, TouchableOpacity, View, type TextInputProps } from 'react-native';
import { createStyles, MAX_FONT_SCALE } from '@/shared/lib/scale';
import { Text } from '@/shared/ui/Text';
import { Eye, EyeOff, type LucideIcon } from '@/shared/ui/icons';
import { UI } from '@/shared/ui/theme';

interface AuthFieldProps extends TextInputProps {
  label: string;
  icon: LucideIcon;
  secret?: boolean;
}

export function AuthField({ label, icon: Icon, secret = false, editable = true, ...input }: AuthFieldProps) {
  const inputRef = useRef<ComponentRef<typeof NativeTextInput>>(null);
  const [focused, setFocused] = useState(false);
  const [shown, setShown] = useState(false);
  const Toggle = shown ? EyeOff : Eye;

  return (
    <View>
      <Text style={[styles.label, focused && styles.labelFocused]}>{label}</Text>
      <Pressable
        style={[styles.box, focused && styles.boxFocused]}
        onPress={() => { if (editable) inputRef.current?.focus(); }}
        accessible={false}
      >
        <Icon size={18} color={focused ? UI.blue : UI.muted} />
        <NativeTextInput
          ref={inputRef}
          maxFontSizeMultiplier={MAX_FONT_SCALE}
          {...input}
          editable={editable}
          style={[styles.input, !editable && styles.locked]}
          secureTextEntry={secret && !shown}
          placeholderTextColor={UI.subtle}
          selectionColor={UI.blue}
          cursorColor={UI.blue}
          underlineColorAndroid="transparent"
          autoCorrect={false}
          onFocus={event => {
            setFocused(true);
            input.onFocus?.(event);
          }}
          onBlur={event => {
            setFocused(false);
            input.onBlur?.(event);
          }}
          accessibilityLabel={label}
        />
        {secret ? (
          <TouchableOpacity onPress={() => setShown(prev => !prev)} hitSlop={10} accessibilityLabel={shown ? 'Hide password' : 'Show password'}>
            <Toggle size={18} color={UI.muted} />
          </TouchableOpacity>
        ) : null}
      </Pressable>
    </View>
  );
}

const styles = createStyles({
  label: { fontSize: 13, fontWeight: '600', color: UI.ink, marginBottom: 7 },
  labelFocused: { color: UI.blue },
  box: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: UI.surfaceAlt, borderRadius: 14, borderWidth: 1, borderColor: UI.borderStrong, paddingHorizontal: 14, minHeight: 52 },
  boxFocused: { backgroundColor: UI.surface, borderColor: UI.blue, borderWidth: 1.5 },
  input: { flex: 1, minWidth: 0, minHeight: 48, fontSize: 15, color: UI.ink, paddingVertical: 10, textAlignVertical: 'center', includeFontPadding: false },
  locked: { color: UI.muted }
});