import { useState } from 'react';
import { ActivityIndicator, ScrollView, TouchableOpacity, View } from 'react-native';
import { useRouter } from 'expo-router';
import { describeAge } from '@/shared/lib/dates';
import { createStyles } from '@/shared/lib/scale';
import { Plus, RotateCcw, RotateCw } from '@/shared/ui/icons';
import { SegmentTabs } from '@/shared/ui/SegmentTabs';
import { Text } from '@/shared/ui/Text';
import { UI, useChromePadding } from '@/shared/ui/theme';
import { GradeSheet } from '../components/GradeSheet';
import { ProjectionCard } from '../components/ProjectionCard';
import { SubjectRow } from '../components/SubjectRow';
import { useCgpaCalculator } from '../hooks/useCgpaCalculator';

const EXAM_TABS = [
  { value: 'marks', label: 'Internals' },
  { value: 'past-internals', label: 'Past' },
  { value: 'semester-results', label: 'Results' },
  { value: 'cgpa', label: 'CGPA' },
] as const;

export function CgpaScreen() {
  const router = useRouter();
  const chrome = useChromePadding();
  const { subjects, manualMode, setManualMode, semesterLabel, currentCGPA, projectedCGPA, sgpa, diff, totalCredits, gradedCount, historyMissing, savedAt, loading, refresh, setGrade, renameSubject, changeCredits, stepGrade, addSubject, removeSubject, resetGrades } = useCgpaCalculator();
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const selectedSubject = subjects.find(s => s.id === selectedId);

  const selectGrade = (grade: string) => {
    if (selectedId) setGrade(selectedId, grade);
    setSelectedId(null);
  };

  return (
    <>
      <ScrollView style={styles.container} showsVerticalScrollIndicator={false} contentContainerStyle={[styles.content, chrome]}>
        <View style={styles.headerRow}>
          <View style={styles.headerBlock}>
            <Text style={styles.title}>Exams</Text>
            <Text style={styles.subtitle}>
              {semesterLabel ? `CGPA Calculator · Sem ${semesterLabel}` : savedAt ? `CGPA Calculator · updated ${describeAge(savedAt)}` : 'CGPA Calculator'}
            </Text>
          </View>
          <TouchableOpacity style={styles.reloadBtn} onPress={refresh} disabled={loading} hitSlop={8} accessibilityRole="button" accessibilityLabel="Reload CGPA data">
            {loading ? <ActivityIndicator size="small" color={UI.blue} /> : <RotateCw size={15} color="#0F172A" />}
          </TouchableOpacity>
        </View>

        <SegmentTabs
          items={EXAM_TABS}
          active="cgpa"
          onSelect={route => {
            if (route !== 'cgpa') router.navigate(`/${route}`);
          }}
        />

        <View style={styles.projectionWrap}>
          <ProjectionCard projected={projectedCGPA} current={currentCGPA} sgpa={sgpa} credits={totalCredits} diff={diff} />
        </View>

        {historyMissing && (
          <View style={styles.notice}>
            <Text style={styles.noticeText}>Previous semester results are unavailable. Reload to include them in the projected CGPA.</Text>
          </View>
        )}

        <View style={styles.toolbar}>
          <View style={styles.segment}>
            {(['Auto', 'Manual'] as const).map(label => {
              const active = (label === 'Manual') === manualMode;
              return (
                <TouchableOpacity
                  key={label}
                  style={[styles.segmentBtn, active && styles.segmentBtnActive]}
                  onPress={() => setManualMode(label === 'Manual')}
                >
                  <Text style={[styles.segmentText, active && styles.segmentTextActive]}>{label}</Text>
                </TouchableOpacity>
              );
            })}
          </View>
          <View style={styles.toolRight}>
            {gradedCount > 0 && (
              <TouchableOpacity style={styles.iconBtn} onPress={resetGrades}>
                <RotateCcw size={15} color="#64748B" strokeWidth={2.3} />
              </TouchableOpacity>
            )}
            {manualMode && (
              <TouchableOpacity style={styles.addBtn} onPress={addSubject}>
                <Plus size={14} color="#FFF" strokeWidth={3} />
                <Text style={styles.addBtnText}>Add</Text>
              </TouchableOpacity>
            )}
          </View>
        </View>

        <View style={styles.listHeader}>
          <Text style={styles.sectionTitle}>Expected grades</Text>
          <Text style={styles.sectionMeta}>{gradedCount}/{subjects.length} graded</Text>
        </View>

        <View style={styles.subjectList}>
          {subjects.length === 0 && (
            <View style={styles.empty}>
              <Text style={styles.emptyText}>
                {manualMode ? 'Tap Add to enter your subjects.' : 'No subjects found for this semester.'}
              </Text>
            </View>
          )}
          {subjects.map(item => <SubjectRow key={item.id} subject={item} editable={manualMode} onRename={name => renameSubject(item.id, name)} onChangeCredits={delta => changeCredits(item.id, delta)} onRemove={() => removeSubject(item.id)} onStepGrade={delta => stepGrade(item, delta)} onPickGrade={() => setSelectedId(item.id)} />)}
        </View>
      </ScrollView>

      <GradeSheet visible={!!selectedId} subject={selectedSubject} onSelect={selectGrade} onClose={() => setSelectedId(null)} />
    </>
  );
}

const styles = createStyles({
  container: { flex: 1, backgroundColor: UI.bg },
  content: { paddingHorizontal: 16, gap: 13 },
  headerRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  headerBlock: { flex: 1, minWidth: 0, gap: 2 },
  title: { fontSize: 22, fontWeight: '700', color: '#0F172A', letterSpacing: -0.5, lineHeight: 28 },
  subtitle: { fontSize: 12, color: '#64748B', fontWeight: '400' },
  reloadBtn: { width: 38, height: 38, borderRadius: 12, backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#E2E8F0', alignItems: 'center', justifyContent: 'center' },
  projectionWrap: { marginHorizontal: -14 },
  notice: { backgroundColor: UI.warnBg, borderWidth: 1, borderColor: UI.warnBorder, borderRadius: 14, padding: 12 },
  noticeText: { fontSize: 12, fontWeight: '600', color: UI.warn },
  toolbar: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  toolRight: { flexDirection: 'row', gap: 8 },
  segment: { flexDirection: 'row', backgroundColor: '#F1F5F9', borderWidth: 1, borderColor: '#E2E8F0', borderRadius: 12, padding: 3 },
  segmentBtn: { paddingHorizontal: 16, paddingVertical: 6, borderRadius: 9 },
  segmentBtnActive: { backgroundColor: '#FFFFFF', elevation: 1 },
  segmentText: { fontSize: 12, fontWeight: '600', color: '#64748B' },
  segmentTextActive: { color: '#2563EB', fontWeight: '700' },
  iconBtn: { width: 36, height: 36, borderRadius: 12, backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#E2E8F0', justifyContent: 'center', alignItems: 'center' },
  addBtn: { flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: '#2563EB', paddingHorizontal: 12, height: 36, borderRadius: 12 },
  addBtnText: { fontSize: 12, fontWeight: '700', color: '#FFFFFF' },
  listHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 2 },
  sectionTitle: { fontSize: 17, fontWeight: '700', color: '#0F172A', letterSpacing: -0.3 },
  sectionMeta: { fontSize: 12, fontWeight: '500', color: '#64748B' },
  subjectList: { gap: 10 },
  empty: { backgroundColor: '#FFFFFF', borderRadius: 18, padding: 22, alignItems: 'center', borderWidth: 1, borderColor: '#E2E8F0' },
  emptyText: { fontSize: 13, fontWeight: '500', color: '#64748B' }
});