import { memo, useState } from 'react';
import { TouchableOpacity, View, type StyleProp, type ViewStyle } from 'react-native';
import type { AttendanceSubject } from '@/portal/types';
import { createStyles } from '@/shared/lib/scale';
import { Dialog } from '@/shared/ui/Dialog';
import { Text } from '@/shared/ui/Text';
import { toneFor } from '@/shared/ui/ZipUI';
import { ChevronDown, ChevronRight, Info, Minus, Plus } from '@/shared/ui/icons';
import { UI } from '@/shared/ui/theme';
import { planSubject, type CardPlan } from '../lib/cardPlan';

const EMPTY_PLAN: CardPlan = { bunks: 0, attends: 0, odMl: 0 };

function Stepper({ label, value, onChange }: { label: string; value: number; onChange: (next: number) => void }) {
  return (
    <View style={styles.counter}>
      <Text style={styles.counterLabel}>{label}</Text>
      <TouchableOpacity style={[styles.stepBtn, value === 0 && styles.stepDisabled]} disabled={value === 0} onPress={() => onChange(Math.max(0, value - 1))} accessibilityLabel={`Decrease ${label}`}>
        <Minus size={16} color={UI.blue} />
      </TouchableOpacity>
      <Text style={styles.counterValue}>{value}</Text>
      <TouchableOpacity style={[styles.stepBtn, value >= 100 && styles.stepDisabled]} disabled={value >= 100} onPress={() => onChange(Math.min(100, value + 1))} accessibilityLabel={`Increase ${label}`}>
        <Plus size={16} color={UI.blue} />
      </TouchableOpacity>
    </View>
  );
}

interface AttendanceCardProps {
  subject: AttendanceSubject;
  changed?: boolean;
  style?: StyleProp<ViewStyle>;
}

export const AttendanceCard = memo(function AttendanceCard({ subject, changed = false, style }: AttendanceCardProps) {
  const [expanded, setExpanded] = useState(false);
  const [plan, setPlan] = useState(EMPTY_PLAN);
  const [details, setDetails] = useState(false);
  const planned = plan.bunks > 0 || plan.attends > 0 || plan.odMl > 0;
  const figures = planSubject(subject, plan);
  const tone = toneFor(figures.percentage);
  const fillWidth = `${Math.max(0, Math.min(100, figures.percentage))}%` as const;

  const advice = !figures.total
    ? 'No classes yet'
    : figures.needed
      ? `Attend the next ${figures.needed} to reach 75%`
      : figures.canSkip
        ? `Can miss ${figures.canSkip} and keep 75%`
        : 'No classes to spare';

  return (
    <View style={[styles.card, (changed || planned) && styles.cardChanged, style]}>
      <TouchableOpacity activeOpacity={0.75} onPress={() => setExpanded(v => !v)} accessibilityRole="button" accessibilityState={{ expanded }}>
        <View style={styles.top}>
          <View style={styles.names}>
            <View style={styles.codeRow}>
              <Text style={styles.code}>{subject.subject_code}</Text>
              {changed || planned ? <Text style={styles.tag}>{planned ? 'PLANNED' : 'PREDICTED'}</Text> : null}
            </View>
            <Text style={styles.name}>{subject.subject_name}</Text>
          </View>
          <View style={[styles.badge, { backgroundColor: tone.bg }]}>
            <Text style={[styles.badgeText, { color: tone.fg }]}>{Number(figures.percentage.toFixed(1))}%</Text>
          </View>
        </View>

        <View style={styles.bar}>
          <View style={[styles.barFill, { width: fillWidth, backgroundColor: tone.fg }]} />
          <View style={styles.barTick} />
        </View>

        <View style={styles.bottom}>
          <Text style={styles.meta}>
            {figures.present} of {figures.total} present
          </Text>
          <View style={styles.whatIf}>
            <Text style={styles.whatIfText}>What if</Text>
            {expanded ? <ChevronDown size={15} color={UI.blue} /> : <ChevronRight size={15} color={UI.blue} />}
          </View>
        </View>
      </TouchableOpacity>

      {expanded ? (
        <View style={styles.plan}>
          <View style={styles.planTop}>
            <Text style={styles.planMeta}>
              {figures.absent} absent · {subject.od_ml_taken || 0} OD / ML
            </Text>
            <TouchableOpacity onPress={() => setDetails(true)} hitSlop={8} accessibilityLabel={`Details for ${subject.subject_name}`}>
              <Info size={16} color={UI.blue} />
            </TouchableOpacity>
          </View>

          <Stepper label="Attend" value={plan.attends} onChange={attends => setPlan({ ...plan, attends })} />
          <Stepper label="Miss" value={plan.bunks} onChange={bunks => setPlan({ ...plan, bunks })} />
          <Stepper label="OD / ML" value={plan.odMl} onChange={odMl => setPlan({ ...plan, odMl })} />

          <View style={styles.projection}>
            <Text style={styles.projPct}>{Number(figures.percentage.toFixed(1))}% </Text>
            <Text style={styles.projAdvice}>{advice}</Text>
          </View>

          <View style={styles.bottom}>
            <Text style={styles.hint}>Estimated with existing leave credit.</Text>
            {planned ? (
              <TouchableOpacity onPress={() => setPlan(EMPTY_PLAN)} hitSlop={8} accessibilityRole="button">
                <Text style={styles.reset}>Reset</Text>
              </TouchableOpacity>
            ) : null}
          </View>
        </View>
      ) : null}

      {details ? (
        <Dialog visible title={subject.subject_name} message={subject.subject_code} onClose={() => setDetails(false)}>
          <View style={styles.details}>
            <Text style={styles.detail}>Present: {subject.present_percentage}%</Text>
            <Text style={styles.detail}>OD/ML: {subject.od_ml_percentage}%{subject.od_ml_taken ? ` (${subject.od_ml_taken} taken)` : ''}</Text>
            <Text style={styles.detail}>Total with OD/ML: {subject.attendance_percentage}%</Text>
          </View>
        </Dialog>
      ) : null}
    </View>
  );
});

const styles = createStyles({
  card: { backgroundColor: UI.surface, padding: 16, borderRadius: 19, borderWidth: 1, borderColor: UI.border, shadowColor: '#193E73', shadowOpacity: 0.04, shadowRadius: 10, shadowOffset: { width: 0, height: 3 }, elevation: 1 },
  cardChanged: { borderColor: UI.blue },
  top: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: 10 },
  names: { flex: 1, minWidth: 0 },
  codeRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 6 },
  code: { fontSize: 12, fontWeight: '600', color: UI.muted },
  tag: { fontSize: 9, fontWeight: '800', color: UI.blue, backgroundColor: UI.bgSoft, paddingHorizontal: 6, paddingVertical: 2, borderRadius: 6, overflow: 'hidden' },
  name: { fontSize: 15, fontWeight: '700', color: UI.ink, marginTop: 3 },
  badge: { paddingHorizontal: 9, paddingVertical: 5, borderRadius: 10 },
  badgeText: { fontSize: 13, fontWeight: '800' },
  bar: { position: 'relative', width: '100%', height: 6, borderRadius: 5, backgroundColor: UI.track, marginTop: 14, marginBottom: 10 },
  barFill: { height: '100%', borderRadius: 5 },
  barTick: { position: 'absolute', left: '75%', width: 2, height: 12, top: -3, backgroundColor: '#253F6A' },
  bottom: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  meta: { fontSize: 12, fontWeight: '500', color: UI.muted },
  whatIf: { flexDirection: 'row', alignItems: 'center', gap: 2 },
  whatIfText: { fontSize: 12, fontWeight: '700', color: UI.blue },
  plan: { marginTop: 13, borderTopWidth: 1, borderTopColor: UI.border, paddingTop: 12, gap: 6 },
  planTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 4 },
  planMeta: { fontSize: 13, color: UI.muted, fontWeight: '500' },
  counter: { flexDirection: 'row', alignItems: 'center', gap: 10, marginVertical: 2 },
  counterLabel: { flex: 1, fontSize: 14, fontWeight: '500', color: UI.ink },
  stepBtn: { width: 38, height: 38, borderRadius: 12, backgroundColor: UI.surfaceMuted, alignItems: 'center', justifyContent: 'center' },
  stepDisabled: { opacity: 0.45 },
  counterValue: { minWidth: 26, textAlign: 'center', fontSize: 15, fontWeight: '800', color: UI.ink },
  projection: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', backgroundColor: UI.surfaceMuted, padding: 13, borderRadius: 14, marginTop: 6 },
  projPct: { fontSize: 16, fontWeight: '800', color: '#214E99' },
  projAdvice: { fontSize: 13, fontWeight: '600', color: '#214E99', flexShrink: 1 },
  hint: { fontSize: 11, color: UI.muted, fontWeight: '500' },
  reset: { fontSize: 12, color: UI.blue, fontWeight: '700' },
  details: { gap: 8, marginTop: 14 },
  detail: { fontSize: 14, fontWeight: '600', color: UI.ink }
});