import { useMemo, useState } from 'react';
import { View, TouchableOpacity, ScrollView } from 'react-native';
import { formatReadableDate, getIsoDateString } from '@/shared/lib/dates';
import { createStyles } from '@/shared/lib/scale';
import { BottomSheet } from '@/shared/ui/BottomSheet';
import { Text } from '@/shared/ui/Text';
import { ChevronLeft, ChevronRight, RotateCcw, X, ShieldCheck, ShieldAlert } from '@/shared/ui/icons';
import type { SimulationDayStatus, SimulationSummary, SubjectSimulationResult } from '../types';

const MONTH_NAMES = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const DAY_LABELS = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'];

interface WhatIfDialogProps {
    visible: boolean;
    onClose: () => void;
    dateStatusMap: Record<string, SimulationDayStatus>;
    summary: SimulationSummary;
    onToggleDate: (date: string) => void;
    onSetDateStatus: (date: string, status: SimulationDayStatus) => void;
    onRemoveDate: (date: string) => void;
    onClear: () => void;
}

export function WhatIfDialog({ visible, onClose, dateStatusMap, summary, onToggleDate, onSetDateStatus, onRemoveDate, onClear }: WhatIfDialogProps) {
    const [viewDate, setViewDate] = useState(() => new Date());
    const selectedDates = useMemo(() => Object.keys(dateStatusMap).sort(), [dateStatusMap]);

    const resetView = () => {
        if (selectedDates.length > 0) {
            const [y, m] = selectedDates[0].split('-').map(Number);
            setViewDate(new Date(y, m - 1, 1));
        } else {
            setViewDate(new Date());
        }
    };

    const year = viewDate.getFullYear();
    const month = viewDate.getMonth();
    const todayStr = getIsoDateString(new Date());
    const tomorrowStr = useMemo(() => {
        const d = new Date();
        d.setDate(d.getDate() + 1);
        return getIsoDateString(d);
    }, []);

    const calendarDays = useMemo(() => {
        const first = new Date(year, month, 1).getDay();
        return Array.from({ length: 42 }, (_, i) => {
            const d = new Date(year, month, i - first + 1);
            return { dateStr: getIsoDateString(d), dayNum: d.getDate(), inMonth: d.getMonth() === month };
        });
    }, [year, month]);

    const quickStyle = (date: string) => [
        styles.quickBtn,
        dateStatusMap[date] === 'absent' && styles.quickAbsent,
        dateStatusMap[date] === 'present' && styles.quickPresent,
    ];

    return (
        <BottomSheet visible={visible} onClose={onClose} onShow={resetView}>
            <View style={styles.header}>
                <View style={{ flex: 1 }}>
                    <Text style={styles.title}>What If Simulation</Text>
                    <Text style={styles.subtitle}>Tap a date: Absent → Present → Clear</Text>
                </View>
                <TouchableOpacity onPress={onClose} style={styles.iconBtn}>
                    <X size={18} color="#61718C" />
                </TouchableOpacity>
            </View>

            <ScrollView contentContainerStyle={styles.body} showsVerticalScrollIndicator={false}>
                <View style={styles.quickRow}>
                    <TouchableOpacity style={quickStyle(todayStr)} onPress={() => onToggleDate(todayStr)}>
                        <Text style={styles.quickText}>Today</Text>
                    </TouchableOpacity>
                    <TouchableOpacity style={quickStyle(tomorrowStr)} onPress={() => onToggleDate(tomorrowStr)}>
                        <Text style={styles.quickText}>Tomorrow</Text>
                    </TouchableOpacity>
                    {selectedDates.length > 0 && (
                        <TouchableOpacity style={styles.clearBtn} onPress={onClear}>
                            <RotateCcw size={13} color="#61718C" />
                            <Text style={styles.clearText}>Clear</Text>
                        </TouchableOpacity>
                    )}
                </View>

                <View style={styles.calendar}>
                    <View style={styles.monthRow}>
                        <Text style={styles.monthText}>{MONTH_NAMES[month]} {year}</Text>
                        <View style={{ flexDirection: 'row', gap: 4 }}>
                            <TouchableOpacity style={styles.iconBtn} onPress={() => setViewDate(new Date(year, month - 1, 1))}>
                                <ChevronLeft size={18} color="#12213F" />
                            </TouchableOpacity>
                            <TouchableOpacity style={styles.iconBtn} onPress={() => setViewDate(new Date(year, month + 1, 1))}>
                                <ChevronRight size={18} color="#12213F" />
                            </TouchableOpacity>
                        </View>
                    </View>
                    <View style={styles.grid}>
                        {DAY_LABELS.map(d => (
                            <Text key={d} style={styles.dayLabel}>{d}</Text>
                        ))}
                        {calendarDays.map(({ dateStr, dayNum, inMonth }) => {
                            const status = dateStatusMap[dateStr];
                            const isToday = dateStr === todayStr;
                            return (
                                <TouchableOpacity key={dateStr} style={styles.cellWrap} onPress={() => onToggleDate(dateStr)}>
                                    <View style={[
                                        styles.cell,
                                        isToday && !status && styles.cellToday,
                                        status === 'absent' && styles.cellAbsent,
                                        status === 'present' && styles.cellPresent,
                                    ]}>
                                        <Text style={[
                                            styles.cellText,
                                            !inMonth && styles.cellTextMuted,
                                            !!status && styles.cellTextSelected,
                                        ]}>{dayNum}</Text>
                                    </View>
                                </TouchableOpacity>
                            );
                        })}
                    </View>
                </View>

                {selectedDates.length > 0 && (
                    <View style={{ gap: 6 }}>
                        <Text style={styles.sectionTitle}>Selected Dates ({selectedDates.length})</Text>
                        {selectedDates.map(date => {
                            const status = dateStatusMap[date];
                            return (
                                <View key={date} style={styles.dateRow}>
                                    <Text style={styles.dateText}>{formatReadableDate(date)}</Text>
                                    <View style={styles.segment}>
                                        <TouchableOpacity
                                            style={[styles.segmentBtn, status === 'absent' && styles.segmentAbsent]}
                                            onPress={() => onSetDateStatus(date, 'absent')}
                                        >
                                            <Text style={[styles.segmentText, status === 'absent' && styles.segmentTextActive]}>Absent</Text>
                                        </TouchableOpacity>
                                        <TouchableOpacity
                                            style={[styles.segmentBtn, status === 'present' && styles.segmentPresent]}
                                            onPress={() => onSetDateStatus(date, 'present')}
                                        >
                                            <Text style={[styles.segmentText, status === 'present' && styles.segmentTextActive]}>Present</Text>
                                        </TouchableOpacity>
                                    </View>
                                    <TouchableOpacity onPress={() => onRemoveDate(date)} style={{ padding: 4 }}>
                                        <X size={14} color="#78869C" />
                                    </TouchableOpacity>
                                </View>
                            );
                        })}
                    </View>
                )}

                <View style={styles.projectedHeader}>
                    <Text style={styles.sectionTitle}>Projected Attendance</Text>
                    <View style={{ flexDirection: 'row', gap: 8 }}>
                        {summary.totalAttendedClasses > 0 && <Text style={styles.plusPresent}>+{summary.totalAttendedClasses} Present</Text>}
                        {summary.totalMissedClasses > 0 && <Text style={styles.plusAbsent}>+{summary.totalMissedClasses} Absent</Text>}
                    </View>
                </View>
                <View style={{ gap: 8 }}>
                    {summary.subjects.map(sub => <SubjectRow key={sub.subject_code} subject={sub} />)}
                </View>
            </ScrollView>

            <TouchableOpacity style={styles.doneBtn} onPress={onClose}>
                <Text style={styles.doneText}>Done</Text>
            </TouchableOpacity>
        </BottomSheet>
    );
}

function SubjectRow({ subject }: { subject: SubjectSimulationResult }) {
    const changed = subject.missedClasses > 0 || subject.attendedClasses > 0;
    const pctColor = subject.simulatedPercentage < 75 ? '#B33140' : subject.simulatedPercentage <= 80 ? '#935500' : '#007953';

    return (
        <View style={[styles.subjectCard, subject.missedClasses > 0 ? styles.subjectAbsent : subject.attendedClasses > 0 ? styles.subjectPresent : null]}>
            <View style={styles.subjectTop}>
                <View style={{ flex: 1 }}>
                    <View style={styles.badgeRow}>
                        <Text style={styles.code}>{subject.subject_code}</Text>
                        {subject.attendedClasses > 0 && <Text style={styles.plusPresent}>+{subject.attendedClasses} P</Text>}
                        {subject.missedClasses > 0 && <Text style={styles.plusAbsent}>+{subject.missedClasses} A</Text>}
                    </View>
                    <Text style={styles.subjectName} numberOfLines={1}>{subject.subject_name}</Text>
                </View>
                <View style={{ alignItems: 'flex-end' }}>
                    <Text style={[styles.pct, { color: pctColor }]}>{subject.simulatedPercentage}%</Text>
                    {changed && subject.percentageDiff !== 0 && (
                        <Text style={subject.percentageDiff > 0 ? styles.plusPresent : styles.plusAbsent}>
                            {subject.percentageDiff > 0 ? `+${subject.percentageDiff}%` : `${subject.percentageDiff}%`}
                        </Text>
                    )}
                </View>
            </View>
            <View style={styles.subjectBottom}>
                <Text style={styles.meta}>Attended: {subject.simulatedAttended} / {subject.simulatedConducted}</Text>
                {subject.classesNeeded > 0 ? (
                    <View style={styles.metaRow}>
                        <ShieldAlert size={12} color="#B33140" />
                        <Text style={[styles.meta, { color: '#B33140' }]}>Attend {subject.classesNeeded} to reach 75%</Text>
                    </View>
                ) : (
                    <View style={styles.metaRow}>
                        <ShieldCheck size={12} color="#007953" />
                        <Text style={[styles.meta, { color: '#007953' }]}>{subject.remainingBunks} safe bunk(s)</Text>
                    </View>
                )}
            </View>
        </View>
    );
}

const styles = createStyles({
  header: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 20, paddingTop: 18, paddingBottom: 12, borderBottomWidth: 1, borderBottomColor: '#EAF1FF' },
  title: { fontSize: 16, fontWeight: '800', color: '#12213F' },
  subtitle: { fontSize: 11, color: '#78869C', fontWeight: '600', marginTop: 2 },
  iconBtn: { padding: 6, borderRadius: 8 },
  body: { padding: 20, gap: 14 },
  quickRow: { flexDirection: 'row', gap: 8 },
  quickBtn: { flex: 1, borderWidth: 1, borderColor: '#DCE4F2', borderRadius: 8, paddingVertical: 8, alignItems: 'center' },
  quickAbsent: { backgroundColor: '#FFE7E9', borderColor: '#FCA5A5' },
  quickPresent: { backgroundColor: '#F0FDF4', borderColor: '#86EFAC' },
  quickText: { fontSize: 12, fontWeight: '700', color: '#12213F' },
  clearBtn: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 8 },
  clearText: { fontSize: 12, fontWeight: '700', color: '#61718C' },
  calendar: { borderWidth: 1, borderColor: '#DCE4F2', borderRadius: 14, padding: 10 },
  monthRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6, paddingHorizontal: 4 },
  monthText: { fontSize: 14, fontWeight: '800', color: '#12213F' },
  grid: { flexDirection: 'row', flexWrap: 'wrap' },
  dayLabel: { width: '14.28%', textAlign: 'center', fontSize: 10, fontWeight: '700', color: '#78869C', paddingVertical: 4 },
  cellWrap: { width: '14.28%', padding: 2 },
  cell: { height: 36, borderRadius: 8, justifyContent: 'center', alignItems: 'center' },
  cellToday: { borderWidth: 1, borderColor: '#195BE2' },
  cellAbsent: { backgroundColor: '#B33140' },
  cellPresent: { backgroundColor: '#007953' },
  cellText: { fontSize: 12, fontWeight: '600', color: '#12213F' },
  cellTextMuted: { color: '#C2D0E6' },
  cellTextSelected: { color: '#FFF', fontWeight: '800' },
  sectionTitle: { fontSize: 13, fontWeight: '800', color: '#12213F' },
  dateRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', borderWidth: 1, borderColor: '#DCE4F2', borderRadius: 10, padding: 8, backgroundColor: '#F4F7FF' },
  dateText: { fontSize: 12, fontWeight: '600', color: '#12213F', flex: 1 },
  segment: { flexDirection: 'row', backgroundColor: '#DCE4F2', borderRadius: 6, padding: 2, marginRight: 4 },
  segmentBtn: { paddingHorizontal: 10, paddingVertical: 3, borderRadius: 5 },
  segmentAbsent: { backgroundColor: '#B33140' },
  segmentPresent: { backgroundColor: '#007953' },
  segmentText: { fontSize: 11, fontWeight: '700', color: '#61718C' },
  segmentTextActive: { color: '#FFF' },
  projectedHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', borderTopWidth: 1, borderTopColor: '#EAF1FF', paddingTop: 12 },
  plusPresent: { fontSize: 11, fontWeight: '700', color: '#007953' },
  plusAbsent: { fontSize: 11, fontWeight: '700', color: '#B33140' },
  subjectCard: { borderWidth: 1, borderColor: '#DCE4F2', borderRadius: 12, padding: 12, backgroundColor: '#F4F7FF', gap: 6 },
  subjectAbsent: { borderColor: '#FECACA', backgroundColor: '#FFE7E9' },
  subjectPresent: { borderColor: '#BBF7D0', backgroundColor: '#F0FDF4' },
  subjectTop: { flexDirection: 'row', gap: 8 },
  badgeRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  code: { fontSize: 11, fontWeight: '800', color: '#61718C' },
  subjectName: { fontSize: 12, fontWeight: '700', color: '#12213F', marginTop: 2 },
  pct: { fontSize: 18, fontWeight: '900' },
  subjectBottom: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', borderTopWidth: 1, borderTopColor: '#DCE4F2', paddingTop: 6 },
  meta: { fontSize: 11, color: '#61718C', fontWeight: '600' },
  metaRow: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  doneBtn: { marginHorizontal: 20, backgroundColor: '#195BE2', paddingVertical: 13, borderRadius: 12, alignItems: 'center' },
  doneText: { color: '#FFF', fontWeight: '800', fontSize: 14 },
});