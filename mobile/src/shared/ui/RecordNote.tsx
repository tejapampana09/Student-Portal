import { ActivityIndicator, TouchableOpacity, View } from 'react-native';
import { createStyles } from '../lib/scale';
import { Text } from './Text';
import { UI } from './theme';

interface RecordNoteProps {
  empty: boolean;
  loading: boolean;
  error: { message: string } | null;
  emptyText: string;
  onRetry: () => void;
}

export function RecordNote({ empty, loading, error, emptyText, onRetry }: RecordNoteProps) {
  if (error) {
    return (
      <View style={styles.error}>
        <Text style={styles.errorText}>{error.message}{empty ? '' : ' Showing the last saved copy.'}</Text>
        <TouchableOpacity onPress={onRetry} disabled={loading} hitSlop={8} accessibilityRole="button"><Text style={styles.retry}>Retry</Text></TouchableOpacity>
      </View>
    );
  }
  if (!empty) return null;
  if (loading) return <ActivityIndicator style={styles.loading} size="large" color={UI.blue} />;
  return <View style={styles.empty}><Text style={styles.emptyText}>{emptyText}</Text></View>;
}

const styles = createStyles({
  error: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: UI.badBg, borderRadius: 14, padding: 12, borderWidth: 1, borderColor: '#F5C2C7' },
  errorText: { flex: 1, fontSize: 12, fontWeight: '600', color: UI.bad, lineHeight: 17 },
  retry: { fontSize: 12, fontWeight: '800', color: UI.bad },
  loading: { paddingVertical: 48 },
  empty: { paddingVertical: 32, paddingHorizontal: 18, alignItems: 'center', backgroundColor: UI.surface, borderRadius: 19, borderWidth: 1, borderColor: UI.border },
  emptyText: { alignSelf: 'stretch', fontSize: 13, fontWeight: '600', color: UI.muted, textAlign: 'center', lineHeight: 19 }
});