import { useCallback, useMemo, useState } from 'react';
import { TouchableOpacity, View } from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import type { AttendanceSubject, Subject } from '@/portal/types';
import { createStyles } from '@/shared/lib/scale';
import { Text } from '@/shared/ui/Text';
import { CalendarClock, ChevronRight } from '@/shared/ui/icons';
import { UI } from '@/shared/ui/theme';
import { getUpcomingAssignments } from '../lib/dueReminders';
import { getConnectedGoogleProfile, CLASSROOM_SCOPES, hasGoogleScopes } from '../lib/googleAuth';
import { loadClassroomCache } from '../lib/googleCache';
import type { MobileCourse } from '../lib/classroomApi';

const ACCENT_PALETTE = ['#2563EB', '#7C3AED', '#059669', '#D97706', '#0891B2', '#DB2777'];

function colorFor(seed: string): string {
  let hash = 0;
  for (let i = 0; i < seed.length; i += 1) hash = (hash * 31 + seed.charCodeAt(i)) | 0;
  return ACCENT_PALETTE[Math.abs(hash) % ACCENT_PALETTE.length];
}

export function UpcomingDuesCard({
  subjects,
  attendance,
  now,
}: {
  subjects?: Subject[];
  attendance?: AttendanceSubject[];
  now: number;
}) {
  const router = useRouter();
  const [courses, setCourses] = useState<MobileCourse[]>([]);
  const [connected, setConnected] = useState(false);

  useFocusEffect(useCallback(() => {
    const ok = hasGoogleScopes(CLASSROOM_SCOPES);
    setConnected(ok);
    if (!ok) {
      setCourses([]);
      return;
    }
    const email = getConnectedGoogleProfile()?.email ?? '';
    const cached = loadClassroomCache(email);
    setCourses(cached?.courses ?? []);
  }, []));

  const upcoming = useMemo(
    () => (connected && courses.length ? getUpcomingAssignments(courses, subjects, attendance, now, 4) : []),
    [connected, courses, subjects, attendance, now]
  );

  // Strictly upcoming dues only — never render overdue assignments or empty clutter on Home.
  if (!upcoming.length) return null;

  return (
    <View style={styles.panel}>
      <TouchableOpacity
        style={styles.heading}
        activeOpacity={0.78}
        onPress={() => router.navigate('/classroom')}
        accessibilityRole="button"
      >
        <View style={styles.headingLeft}>
          <CalendarClock size={16} color={UI.blue} />
          <Text style={styles.headingText}>Upcoming dues</Text>
        </View>
        <Text style={styles.link}>Classroom</Text>
      </TouchableOpacity>

      {upcoming.map((item, idx) => {
        const dot = colorFor(item.courseLabel);
        return (
          <TouchableOpacity
            key={item.assignment.id}
            style={[styles.row, idx > 0 && styles.divide]}
            activeOpacity={0.78}
            onPress={() => router.navigate('/classroom')}
            accessibilityRole="button"
          >
            <View style={[styles.dot, { backgroundColor: dot }]} />
            <View style={styles.grow}>
              <Text style={styles.title} numberOfLines={1}>{item.assignment.title}</Text>
              <Text style={styles.sub} numberOfLines={1}>
                {item.courseLabel} · {item.assignment.dueLabel}
              </Text>
            </View>
            <View style={[styles.pill, item.urgent && styles.pillUrgent]}>
              <Text style={[styles.pillText, item.urgent && styles.pillTextUrgent]}>
                {item.countdown}
              </Text>
            </View>
            <ChevronRight size={15} color={UI.subtle} />
          </TouchableOpacity>
        );
      })}
    </View>
  );
}

const styles = createStyles({
  panel: { backgroundColor: UI.surface, borderColor: UI.border, borderWidth: 1, borderRadius: 19, padding: 15, gap: 2 },
  heading: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 6 },
  headingLeft: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  headingText: { color: UI.ink, fontSize: 15.5, fontWeight: '700', letterSpacing: -0.35 },
  link: { fontWeight: '600', fontSize: 12, color: UI.blue },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 9 },
  divide: { borderTopWidth: 1, borderTopColor: UI.border },
  dot: { width: 8, height: 8, borderRadius: 4 },
  grow: { flex: 1, minWidth: 0, gap: 1 },
  title: { fontSize: 13.5, fontWeight: '600', color: UI.ink },
  sub: { fontSize: 11.5, color: UI.muted, fontWeight: '500' },
  pill: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 999, backgroundColor: UI.bgSoft },
  pillUrgent: { backgroundColor: '#FEF3C7' },
  pillText: { fontSize: 11, fontWeight: '700', color: UI.blue },
  pillTextUrgent: { color: '#B45309' },
});
