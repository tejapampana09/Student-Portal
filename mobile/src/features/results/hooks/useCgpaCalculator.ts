import { useMemo, useState } from 'react';
import { reload, useRecord } from '@/records/records';
import { gpaFromTotals, parseSemesterNumber, resultTotals, subjectTotals } from '../lib/gpa';
import { moveGrade, toCalculatorSubjects, type CalculatorSubject } from '../lib/grades';

export function useCgpaCalculator() {
  const { value: profile } = useRecord('profile');
  const results = useRecord('results');
  const schedule = useRecord('schedule');
  const registered = useMemo(() => toCalculatorSubjects(schedule.value?.subjects ?? []), [schedule.value]);
  const [grades, setGrades] = useState<Record<string, string>>({});
  const [manualSubjects, setManualSubjects] = useState<CalculatorSubject[]>([]);
  const [manualMode, setManualMode] = useState(false);
  const subjects = useMemo(() => manualMode ? manualSubjects : registered.map(s => ({ ...s, grade: grades[s.id] ?? '' })), [manualMode, manualSubjects, registered, grades]);

  const semesterNumber = parseSemesterNumber(profile?.semester || '') || 1;
  const semesterLabel = (profile?.semester || '').trim().split(/\s+/)[0];
  const resultRows = useMemo(() => results.value?.rows ?? [], [results.value]);
  const previousTotals = useMemo(() => resultTotals(resultRows, semesterNumber), [resultRows, semesterNumber]);
  const currentCGPA = gpaFromTotals(resultTotals(resultRows)) || results.value?.cgpa || '0.00';

  const currentTotals = useMemo(() => subjectTotals(subjects), [subjects]);
  const sgpa = gpaFromTotals(currentTotals);
  const historyMissing = semesterNumber > 1 && previousTotals.credits === 0;
  const projectedCGPA = sgpa && !historyMissing
    ? gpaFromTotals({
      credits: previousTotals.credits + currentTotals.credits,
      gradePoints: previousTotals.gradePoints + currentTotals.gradePoints,
    }) || currentCGPA
    : currentCGPA;

  const totalCredits = subjects.reduce((sum, s) => sum + (Number(s.credits) || 0), 0);
  const gradedCount = subjects.filter(s => s.grade).length;
  const diff = sgpa && !historyMissing ? parseFloat(projectedCGPA) - parseFloat(currentCGPA) : 0;

  const setGrade = (id: string, grade: string) => {
    if (manualMode) setManualSubjects(prev => prev.map(s => s.id === id ? { ...s, grade } : s));
    else setGrades(prev => ({ ...prev, [id]: grade }));
  };

  const renameSubject = (id: string, name: string) => setManualSubjects(prev => prev.map(s => s.id === id ? { ...s, name } : s));

  const changeCredits = (id: string, delta: number) => setManualSubjects(prev => prev.map(s => s.id === id ? { ...s, credits: Math.min(10, Math.max(0, s.credits + delta)) } : s));

  const stepGrade = (item: CalculatorSubject, delta: number) => {
    setGrade(item.id, moveGrade(item.grade, delta));
  };

  const addSubject = () => setManualSubjects(prev => [...prev, { id: `m-${Date.now()}`, name: '', credits: 3, grade: '' }]);

  const removeSubject = (id: string) => setManualSubjects(prev => prev.filter(s => s.id !== id));

  const resetGrades = () => {
    if (manualMode) setManualSubjects(prev => prev.map(s => ({ ...s, grade: '' })));
    else setGrades({});
  };

  return { subjects, manualMode, setManualMode, semesterLabel, currentCGPA, projectedCGPA, sgpa, diff, totalCredits, gradedCount, historyMissing, savedAt: results.savedAt, loading: results.loading || schedule.loading, refresh: () => void reload('profile', 'results', 'schedule'), setGrade, renameSubject, changeCredits, stepGrade, addSubject, removeSubject, resetGrades };
}