import { useState } from 'react';
import { ScrollView, TouchableOpacity, View } from 'react-native';
import { useRouter } from 'expo-router';
import { createStyles } from '@/shared/lib/scale';
import { Plus, RotateCcw } from '@/shared/ui/icons';
import { Text } from '@/shared/ui/Text';
import { ZipPageTitle, ZipSegments } from '@/shared/ui/ZipUI';
import { UI, useChromePadding } from '@/shared/ui/theme';
import { GradeSheet } from '../components/GradeSheet';
import { ProjectionCard } from '../components/ProjectionCard';
import { SubjectRow } from '../components/SubjectRow';
import { useCgpaCalculator } from '../hooks/useCgpaCalculator';

const MARKS_SEGMENTS = [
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
        <ZipPageTitle title="Marks" subtitle={semesterLabel ? `CGPA Calculator · Sem ${semesterLabel}` : 'CGPA Calculator'} savedAt={savedAt} loading={loading} onReload={refresh} />
        <ZipSegments
          items={[...MARKS_SEGMENTS]}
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
                <RotateCcw size={15} color="#54678B" strokeWidth={2.5} />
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
  content: { paddingHorizontal: 18, paddingTop: 10, paddingBottom: 32, gap: 14 },
  projectionWrap: { marginHorizontal: -14 },
  notice: { backgroundColor: UI.warnBg, borderWidth: 1, borderColor: UI.warnBorder, borderRadius: 14, padding: 12 },
  noticeText: { fontSize: 12, fontWeight: '600', color: UI.warn },
  toolbar: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  toolRight: { flexDirection: 'row', gap: 8 },
  segment: { flexDirection: 'row', backgroundColor: UI.bgTint, borderRadius: 12, padding: 3 },
  segmentBtn: { paddingHorizontal: 16, paddingVertical: 7, borderRadius: 10 },
  segmentBtnActive: { backgroundColor: UI.surface, elevation: 1 },
  segmentText: { fontSize: 12, fontWeight: '700', color: UI.muted },
  segmentTextActive: { color: UI.blue },
  iconBtn: { width: 36, height: 36, borderRadius: 12, backgroundColor: UI.surface, borderWidth: 1, borderColor: UI.borderStrong, justifyContent: 'center', alignItems: 'center' },
  addBtn: { flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: UI.blue, paddingHorizontal: 12, height: 36, borderRadius: 12 },
  addBtnText: { fontSize: 12, fontWeight: '700', color: '#FFFFFF' },
  listHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 2 },
  sectionTitle: { fontSize: 18, fontWeight: '800', color: UI.ink, letterSpacing: -0.4 },
  sectionMeta: { fontSize: 12, fontWeight: '600', color: UI.muted },
  subjectList: { gap: 10 },
  empty: { backgroundColor: UI.surface, borderRadius: 19, padding: 22, alignItems: 'center', borderWidth: 1, borderColor: UI.border },
  emptyText: { fontSize: 13, fontWeight: '600', color: UI.muted }
});