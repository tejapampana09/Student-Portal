import { memo, useState } from 'react';
import { TouchableOpacity, View, type StyleProp, type ViewStyle } from 'react-native';
import type { AttendanceSubject } from '@/portal/types';
import { createStyles } from '@/shared/lib/scale';
import { Dialog } from '@/shared/ui/Dialog';
import { Text, TextInput } from '@/shared/ui/Text';
import { AlertTriangle, Calculator, Info, RotateCcw } from '@/shared/ui/icons';
import { UI } from '@/shared/ui/theme';
import { planSubject, type CardPlan } from '../lib/cardPlan';

const EMPTY_PLAN: CardPlan = { bunks: 0, attends: 0, odMl: 0 };

interface AttendanceCardProps {
  subject: AttendanceSubject;
  changed?: boolean;
  grouped?: boolean;
  style?: StyleProp<ViewStyle>;
}

export const AttendanceCard = memo(function AttendanceCard({ subject, changed = false, grouped = false, style }: AttendanceCardProps) {
  const [plan, setPlan] = useState<CardPlan>(EMPTY_PLAN);
  const [details, setDetails] = useState(false);
  const [simMode, setSimMode] = useState<'bunks' | 'attends' | null>(null);
  const [simValue, setSimValue] = useState('');

  const planned = plan.bunks > 0 || plan.attends > 0 || plan.odMl > 0;
  const figures = planSubject(subject, plan);
  const pct = Math.max(0, Math.min(100, figures.percentage));
  const isCritical = figures.percentage < 75;
  const isWarning = figures.percentage >= 75 && figures.percentage <= 80;

  const accentColor = isCritical ? '#EF4444' : isWarning ? '#F59E0B' : '#10B981';
  const fillWidth = `${pct}%` as const;

  const openSim = (mode: 'bunks' | 'attends') => {
    setSimValue(String(mode === 'bunks' ? plan.bunks || '' : plan.attends || ''));
    setSimMode(mode);
  };

  const applySim = () => {
    const parsed = Math.max(0, Math.min(100, parseInt(simValue, 10) || 0));
    if (simMode === 'bunks') setPlan(current => ({ ...current, bunks: parsed }));
    if (simMode === 'attends') setPlan(current => ({ ...current, attends: parsed }));
    setSimMode(null);
  };

  return (
    <View style={[grouped ? styles.row : styles.card, (changed || planned) && !grouped && styles.cardChanged, style]}>
      {/* Row 1 — code + name + % + OD/ML info */}
      <View style={styles.row1}>
        <View style={styles.names}>
          <View style={styles.codeLine}>
            <Text style={styles.code}>{subject.subject_code}</Text>
            {planned || changed ? (
              <Text style={styles.simTag}>· {planned ? 'simulated' : 'predicted'}</Text>
            ) : null}
          </View>
          <Text style={styles.name}>{subject.subject_name}</Text>
        </View>
        <View style={styles.pctWrap}>
          <Text style={[styles.pctText, { color: accentColor }]}>{figures.percentage.toFixed(1)}%</Text>
          <TouchableOpacity onPress={() => setDetails(true)} hitSlop={8} accessibilityLabel={`OD/ML details for ${subject.subject_name}`}>
            <Info size={16} color="#94A3B8" />
          </TouchableOpacity>
        </View>
      </View>

      {/* Row 2 — 6px progress bar + inline counts */}
      <View style={styles.barSection}>
        <View style={styles.barTrack}>
          <View style={[styles.barFill, { width: fillWidth, backgroundColor: accentColor }]} />
        </View>
        <View style={styles.barMeta}>
          <Text style={styles.metaText}>{figures.present} attended · {figures.absent} absent</Text>
          <Text style={styles.metaText}>{figures.total} total</Text>
        </View>
      </View>

      {/* Row 3 — Quick inline stats */}
      <View style={styles.statsRow}>
        <Text style={styles.statText}>
          OD/ML <Text style={styles.statBold}>{subject.od_ml_taken ?? 0}</Text>
        </Text>
        <Text style={styles.statText}>
          Safe bunks <Text style={[styles.statBold, figures.canSkip > 0 && styles.safeColor]}>{figures.canSkip}</Text>
        </Text>
        {isCritical && figures.needed > 0 ? (
          <View style={styles.needWrap}>
            <AlertTriangle size={12} color="#EF4444" />
            <Text style={styles.needText}>Need +{figures.needed} classes</Text>
          </View>
        ) : null}
      </View>

      {/* Row 4 — Simulate buttons */}
      <View style={styles.simRow}>
        <View style={styles.simLabelWrap}>
          <Calculator size={12} color="#94A3B8" />
          <Text style={styles.simLabel}>Simulate</Text>
        </View>
        <TouchableOpacity style={styles.simBtn} onPress={() => openSim('bunks')} accessibilityRole="button">
          <Text style={styles.simBtnText}>Plan Bunks</Text>
        </TouchableOpacity>
        <TouchableOpacity style={styles.simBtn} onPress={() => openSim('attends')} accessibilityRole="button">
          <Text style={styles.simBtnBlue}>Target %</Text>
        </TouchableOpacity>
        {planned ? (
          <TouchableOpacity style={styles.resetBtn} onPress={() => setPlan(EMPTY_PLAN)} hitSlop={8} accessibilityRole="button">
            <RotateCcw size={12} color={UI.muted} />
            <Text style={styles.resetText}>Reset</Text>
          </TouchableOpacity>
        ) : null}
      </View>

      {details ? (
        <Dialog visible title={subject.subject_name} message={subject.subject_code} onClose={() => setDetails(false)}>
          <View style={styles.details}>
            <Text style={styles.detail}>Present: {subject.present_percentage}%</Text>
            <Text style={styles.detail}>OD/ML: {subject.od_ml_percentage}%{subject.od_ml_taken ? ` (${subject.od_ml_taken} taken)` : ''}</Text>
            <Text style={styles.detail}>Total with OD/ML: {subject.attendance_percentage}%</Text>
          </View>
        </Dialog>
      ) : null}

      {simMode ? (
        <Dialog
          visible
          title={simMode === 'bunks' ? 'Plan Your Bunks' : 'Target Attendance Calculator'}
          message={simMode === 'bunks' ? 'Enter how many upcoming classes you plan to miss.' : 'Enter how many upcoming classes you plan to attend.'}
          onClose={() => setSimMode(null)}
          cancelLabel="Cancel"
          confirmLabel={simMode === 'bunks' ? 'Simulate Bunks' : 'Simulate Attendance'}
          onConfirm={applySim}
        >
          <TextInput
            style={styles.simInput}
            value={simValue}
            onChangeText={text => setSimValue(text.replace(/[^0-9]/g, '').slice(0, 3))}
            keyboardType="number-pad"
            placeholder="0"
            placeholderTextColor="#94A3B8"
            autoFocus
          />
        </Dialog>
      ) : null}
    </View>
  );
});

const styles = createStyles({
  row: { paddingVertical: 15, gap: 10 },
  card: { backgroundColor: UI.surface, padding: 16, borderRadius: 18, borderWidth: 1, borderColor: UI.border, gap: 10 },
  cardChanged: { borderColor: UI.blue },
  row1: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: 10 },
  names: { flex: 1, minWidth: 0 },
  codeLine: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  code: { fontSize: 10, fontFamily: 'monospace', color: '#64748B', letterSpacing: 0.4, textTransform: 'uppercase' },
  simTag: { fontSize: 10, fontWeight: '600', color: '#2563EB' },
  name: { fontSize: 13.5, fontWeight: '600', color: '#0F172A', marginTop: 2, lineHeight: 19 },
  pctWrap: { flexDirection: 'row', alignItems: 'center', gap: 7, marginTop: 2 },
  pctText: { fontSize: 14, fontWeight: '700' },
  barSection: { gap: 4 },
  barTrack: { width: '100%', height: 6, borderRadius: 3, backgroundColor: '#F1F5F9', overflow: 'hidden' },
  barFill: { height: '100%', borderRadius: 3 },
  barMeta: { flexDirection: 'row', justifyContent: 'space-between' },
  metaText: { fontSize: 10.5, color: '#64748B', fontWeight: '400' },
  statsRow: { flexDirection: 'row', alignItems: 'center', gap: 14, flexWrap: 'wrap' },
  statText: { fontSize: 11.5, color: '#64748B' },
  statBold: { fontWeight: '600', color: '#0F172A' },
  safeColor: { color: '#059669' },
  needWrap: { flexDirection: 'row', alignItems: 'center', gap: 4, marginLeft: 'auto' },
  needText: { fontSize: 11, fontWeight: '600', color: '#EF4444' },
  simRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 2 },
  simLabelWrap: { flexDirection: 'row', alignItems: 'center', gap: 4, marginRight: 2 },
  simLabel: { fontSize: 10.5, color: '#94A3B8', fontWeight: '500' },
  simBtn: { paddingHorizontal: 10, paddingVertical: 5, borderRadius: 8 },
  simBtnText: { fontSize: 11.5, fontWeight: '600', color: '#334155' },
  simBtnBlue: { fontSize: 11.5, fontWeight: '600', color: '#2563EB' },
  resetBtn: { marginLeft: 'auto', flexDirection: 'row', alignItems: 'center', gap: 4 },
  resetText: { fontSize: 11, color: '#64748B', fontWeight: '500' },
  details: { gap: 8, marginTop: 14 },
  detail: { fontSize: 13.5, fontWeight: '500', color: UI.ink },
  simInput: { marginTop: 12, height: 48, borderRadius: 12, borderWidth: 1, borderColor: '#CBD5E1', backgroundColor: '#F8FAFC', paddingHorizontal: 14, fontSize: 16, fontWeight: '600', color: '#0F172A', textAlign: 'center' },
});