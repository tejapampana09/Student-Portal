import { useState } from 'react';
import { createStyles } from '@/shared/lib/scale';
import { TextInput } from '@/shared/ui/Text';
import { formatAttendanceCode } from '../lib/format';

interface CodeInputProps {
  value: string;
  onChange: (code: string) => void;
  onSubmit: () => void;
  editable: boolean;
}

export function CodeInput({ value, onChange, onSubmit, editable }: CodeInputProps) {
  const [focused, setFocused] = useState(false);
  return <TextInput value={value} onChangeText={text => onChange(formatAttendanceCode(text))} onSubmitEditing={onSubmit} editable={editable} placeholder="AXXXXXX" placeholderTextColor="#78869C" autoCapitalize="characters" autoCorrect={false} spellCheck={false} autoComplete="off" returnKeyType="send" selectionColor="#12213F" onFocus={() => setFocused(true)} onBlur={() => setFocused(false)} accessibilityLabel="Attendance code" style={[styles.input, focused && styles.focused]} />;
}

const styles = createStyles({
  input: { height: 56, borderRadius: 12, borderWidth: 1, borderColor: '#DCE4F2', backgroundColor: '#F4F7FF', fontSize: 20, fontWeight: '800', letterSpacing: 4, color: '#12213F', textAlign: 'center', paddingVertical: 0 },
  focused: { borderColor: '#12213F' }
});