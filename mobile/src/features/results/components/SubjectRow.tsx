import { TouchableOpacity, View } from 'react-native';
import { createStyles } from '@/shared/lib/scale';
import { ChevronDown, Minus, Plus, Trash2 } from '@/shared/ui/icons';
import { Text, TextInput } from '@/shared/ui/Text';
import { GRADE_POINTS } from '../lib/gpa';
import { gradeColor, type CalculatorSubject } from '../lib/grades';

interface SubjectRowProps {
  subject: CalculatorSubject;
  editable: boolean;
  onRename: (name: string) => void;
  onChangeCredits: (delta: number) => void;
  onRemove: () => void;
  onStepGrade: (delta: number) => void;
  onPickGrade: () => void;
}

export function SubjectRow({ subject, editable, onRename, onChangeCredits, onRemove, onStepGrade, onPickGrade }: SubjectRowProps) {
  const colors = subject.grade ? gradeColor(subject.grade) : null;
  return (
    <View style={styles.subjectCard}>
      <View style={styles.subjectMain}>
        {editable ? (
          <TextInput
            style={styles.subjectInput}
            placeholder="Subject name"
            placeholderTextColor="#C2D0E6"
            value={subject.name}
            onChangeText={onRename}
          />
        ) : (
          <Text style={styles.subjectName} numberOfLines={2}>{subject.name}</Text>
        )}
        <View style={styles.subjectMeta}>
          {editable ? (
            <View style={styles.creditStepper}>
              <TouchableOpacity style={styles.stepBtn} onPress={() => onChangeCredits(-1)}>
                <Minus size={11} color="#54678B" strokeWidth={3} />
              </TouchableOpacity>
              <Text style={styles.creditValue}>{subject.credits} cr</Text>
              <TouchableOpacity style={styles.stepBtn} onPress={() => onChangeCredits(1)}>
                <Plus size={11} color="#54678B" strokeWidth={3} />
              </TouchableOpacity>
            </View>
          ) : (
            <View style={styles.creditBadge}>
              <Text style={styles.creditBadgeText}>{subject.credits} credits</Text>
            </View>
          )}
          {editable && (
            <TouchableOpacity style={styles.removeBtn} onPress={onRemove}>
              <Trash2 size={13} color="#78869C" />
            </TouchableOpacity>
          )}
        </View>
      </View>
      <View style={styles.gradeControl}>
        <TouchableOpacity
          style={[styles.roundBtn, subject.grade === 'F' && styles.roundBtnDisabled]}
          disabled={subject.grade === 'F'}
          onPress={() => onStepGrade(-1)}
        >
          <Minus size={12} color="#54678B" strokeWidth={3} />
        </TouchableOpacity>
        <TouchableOpacity
          style={[
            styles.gradeChip,
            colors && { backgroundColor: colors.bg, borderColor: colors.border },
          ]}
          onPress={onPickGrade}
        >
          {subject.grade ? (
            <>
              <Text style={[styles.gradeChipText, { color: colors!.text }]}>{subject.grade}</Text>
              <Text style={[styles.gradeChipPts, { color: colors!.text }]}>{GRADE_POINTS[subject.grade]} pts</Text>
            </>
          ) : (
            <View style={styles.selectRow}>
              <Text style={styles.selectText}>Select</Text>
              <ChevronDown size={12} color="#78869C" />
            </View>
          )}
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.roundBtn, subject.grade === 'O' && styles.roundBtnDisabled]}
          disabled={subject.grade === 'O'}
          onPress={() => onStepGrade(1)}
        >
          <Plus size={12} color="#54678B" strokeWidth={3} />
        </TouchableOpacity>
      </View>
    </View>
  );
}

const styles = createStyles({
  subjectCard: { backgroundColor: '#FFF', borderRadius: 14, padding: 14, flexDirection: 'row', alignItems: 'center', gap: 12, borderWidth: 1, borderColor: '#EAF1FF' },
  subjectMain: { flex: 1, gap: 8 },
  subjectName: { fontSize: 13, fontWeight: '700', color: '#12213F', lineHeight: 18 },
  subjectInput: { fontSize: 13, fontWeight: '700', color: '#12213F', borderBottomWidth: 1, borderBottomColor: '#DCE4F2', paddingVertical: 2 },
  subjectMeta: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  creditStepper: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#EAF1FF', borderRadius: 8 },
  stepBtn: { paddingHorizontal: 8, paddingVertical: 5 },
  creditValue: { fontSize: 11, fontWeight: '800', color: '#34496E', minWidth: 30, textAlign: 'center' },
  creditBadge: { backgroundColor: '#EAF1FF', borderRadius: 8, paddingHorizontal: 10, paddingVertical: 5 },
  creditBadgeText: { fontSize: 11, fontWeight: '800', color: '#34496E' },
  gradeControl: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  roundBtn: { width: 28, height: 28, borderRadius: 14, backgroundColor: '#EAF1FF', borderWidth: 1, borderColor: '#DCE4F2', justifyContent: 'center', alignItems: 'center' },
  roundBtnDisabled: { opacity: 0.35 },
  removeBtn: { padding: 4 },
  gradeChip: { width: 58, paddingVertical: 8, borderRadius: 12, alignItems: 'center', borderWidth: 1, borderColor: '#DCE4F2', backgroundColor: '#F4F7FF' },
  gradeChipText: { fontSize: 16, fontWeight: '900' },
  gradeChipPts: { fontSize: 9, fontWeight: '700', marginTop: 1 },
  selectRow: { flexDirection: 'row', alignItems: 'center', gap: 2, paddingVertical: 6 },
  selectText: { fontSize: 11, fontWeight: '700', color: '#78869C' }
});