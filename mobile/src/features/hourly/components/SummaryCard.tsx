import { useState } from 'react';
import { TouchableOpacity, View } from 'react-native';
import type { HourlySummary } from '@/portal/types';
import { createStyles } from '@/shared/lib/scale';
import { Text } from '@/shared/ui/Text';

export function SummaryCard({ summary }: { summary: HourlySummary }) {
  const [open, setOpen] = useState(false);
  const stats = [
    { label: 'Working days', value: summary.workingDays },
    { label: 'Total hours', value: summary.totalHours },
    { label: 'Present', value: summary.present },
    { label: 'Absent', value: summary.absent }
  ];
  const breakdown = [
    { label: 'Leave', value: summary.leave },
    { label: 'Casual leave', value: summary.CL },
    { label: 'Medical leave', value: summary.ML },
    { label: 'On duty', value: summary.OD },
    { label: 'Disciplinary action', value: summary.DA },
    { label: 'Late', value: summary.LA }
  ].filter(item => item.value !== null);

  return (
    <View style={styles.summary}>
      <Text style={styles.percentage}>{summary.percentage === null ? 'Overall not given' : `${summary.percentage}% overall`}</Text>
      <View style={styles.stats}>
        {stats.map(({ label, value }) => (
          <View key={label} style={styles.stat}>
            <Text style={styles.statValue}>{value ?? '-'}</Text>
            <Text style={styles.statLabel}>{label}</Text>
          </View>
        ))}
      </View>
      {breakdown.length || summary.calculation ? <TouchableOpacity onPress={() => setOpen(!open)} hitSlop={8} accessibilityRole="button"><Text style={styles.toggle}>{open ? 'Hide absences and calculation' : 'Show absences and calculation'}</Text></TouchableOpacity> : null}
      {open ? (
        <View style={styles.breakdown}>
          {breakdown.map(({ label, value }) => <Text key={label} style={styles.breakdownText}>{label}: {value}</Text>)}
          <Text style={styles.breakdownText}>The college site counts leave, on duty hours, late arrivals and disciplinary action as absent here, and gives the overall percentage separately.</Text>
          {summary.calculation ? <Text style={styles.breakdownText}>{summary.calculation}</Text> : null}
        </View>
      ) : null}
    </View>
  );
}

const styles = createStyles({
  summary: { backgroundColor: '#FFFFFF', borderRadius: 18, borderWidth: 1, borderColor: '#E2E8F0', padding: 16, gap: 12 },
  percentage: { fontSize: 19, fontWeight: '700', color: '#0F172A', letterSpacing: -0.3 },
  stats: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, justifyContent: 'space-between' },
  stat: { alignItems: 'center' },
  statValue: { fontSize: 16, fontWeight: '700', color: '#0F172A' },
  statLabel: { fontSize: 10, fontWeight: '500', color: '#64748B' },
  toggle: { fontSize: 12, fontWeight: '600', color: '#2563EB' },
  breakdown: { gap: 4 },
  breakdownText: { fontSize: 12, color: '#64748B', lineHeight: 18 }
});