import type { ReactNode } from 'react';
import { ActivityIndicator, TouchableOpacity, View } from 'react-native';
import { describeAge } from '../lib/dates';
import { createStyles } from '../lib/scale';
import { Text } from './Text';
import { RotateCw } from './icons';
import { UI } from './theme';

interface ScreenHeaderProps {
  title: string;
  subtitle?: string;
  savedAt?: number;
  loading?: boolean;
  onReload?: () => void;
  children?: ReactNode;
}

export function ScreenHeader({ title, subtitle, savedAt, loading = false, onReload, children }: ScreenHeaderProps) {
  const detail = subtitle ?? (savedAt ? describeAge(savedAt) : '');
  return (
    <View style={styles.row}>
      <View style={styles.titles}>
        <Text style={styles.title} accessibilityRole="header">{title}</Text>
        {detail ? <Text style={styles.detail}>{detail}</Text> : null}
      </View>
      {children}
      {onReload ? (
        <TouchableOpacity style={styles.reload} onPress={onReload} disabled={loading} hitSlop={8} accessibilityRole="button" accessibilityLabel="Reload">
          {loading ? <ActivityIndicator size="small" color={UI.blue} /> : <RotateCw size={14} color={UI.blue} />}
          <Text style={styles.reloadText}>Reload</Text>
        </TouchableOpacity>
      ) : null}
    </View>
  );
}

const styles = createStyles({
  row: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 },
  titles: { flexGrow: 1, flexShrink: 1, flexBasis: 130 },
  title: { fontSize: 20, fontWeight: '800', color: UI.ink, letterSpacing: -0.5 },
  detail: { fontSize: 11, fontWeight: '600', color: UI.muted, marginTop: 2 },
  reload: { flexDirection: 'row', alignItems: 'center', gap: 6, height: 34, paddingHorizontal: 12, backgroundColor: UI.surface, borderRadius: 17, borderWidth: 1, borderColor: UI.border },
  reloadText: { fontSize: 11, fontWeight: '700', color: UI.blue }
});