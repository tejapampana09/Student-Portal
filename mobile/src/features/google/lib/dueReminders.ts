import { Platform } from 'react-native';
import {
  AndroidImportance,
  cancelScheduledNotificationAsync,
  getAllScheduledNotificationsAsync,
  getPermissionsAsync,
  SchedulableTriggerInputTypes,
  scheduleNotificationAsync,
  setNotificationChannelAsync,
} from 'expo-notifications';
import type { AttendanceSubject, Subject } from '@/portal/types';
import { getPreferences } from '@/storage/preferences';
import { shortCourseLabel, type MobileAssignment, type MobileCourse } from './classroomApi';
import { filterCurrentSemesterCourses } from './classroomFilter';

const CHANNEL_ID = 'classroom-alerts';
const KIND = 'classroom-due';
const HOUR_MS = 60 * 60 * 1000;
const MAX_DUE_NOTIFICATIONS = 30;

export interface UpcomingDueItem {
  assignment: MobileAssignment;
  courseLabel: string;
  dueMs: number;
  countdown: string;
  urgent: boolean;
}

export interface DueReminderSpec {
  id: string;
  at: Date;
  title: string;
  body: string;
}

export function formatDueCountdown(dueMs: number, now = Date.now()): string {
  const diffMs = Math.max(0, dueMs - now);
  const mins = Math.round(diffMs / 60_000);
  if (mins < 60) return `in ${Math.max(1, mins)}m`;
  const hrs = Math.floor(mins / 60);
  const remMins = mins % 60;
  if (hrs < 24) return remMins >= 5 ? `in ${hrs}h ${remMins}m` : `in ${hrs}h`;
  const days = Math.floor(hrs / 24);
  const remHrs = hrs % 24;
  return days === 1 && remHrs < 6 ? 'Tomorrow' : `in ${days}d`;
}

/** Returns ONLY strictly future, unsubmitted assignments (never overdue). */
export function getUpcomingAssignments(
  courses: MobileCourse[],
  subjects?: Subject[],
  attendance?: AttendanceSubject[],
  now = Date.now(),
  limit = 5
): UpcomingDueItem[] {
  const { currentCourses } = filterCurrentSemesterCourses(courses, subjects, attendance);
  const scope = currentCourses.some(c => c.detailsLoaded)
    ? currentCourses
    : courses.filter(c => c.detailsLoaded);

  const items: UpcomingDueItem[] = [];
  for (const course of scope) {
    for (const a of course.assignments) {
      if (a.submissionState !== 'ASSIGNED') continue;
      if (typeof a.dueMs !== 'number' || !Number.isFinite(a.dueMs)) continue;
      if (a.dueMs <= now) continue;
      items.push({
        assignment: a,
        courseLabel: shortCourseLabel(course.name),
        dueMs: a.dueMs,
        countdown: formatDueCountdown(a.dueMs, now),
        urgent: a.dueMs - now <= 6 * HOUR_MS,
      });
    }
  }

  return items.sort((a, b) => a.dueMs - b.dueMs).slice(0, limit);
}

/** Builds 24h-before and 2h-before local reminder notifications for upcoming unsubmitted assignments. */
export function buildDueReminderSchedule(items: UpcomingDueItem[], now = Date.now()): DueReminderSpec[] {
  const specs: DueReminderSpec[] = [];
  const leads: { offsetMs: number; label: string }[] = [
    { offsetMs: 24 * HOUR_MS, label: 'Due in 24h' },
    { offsetMs: 2 * HOUR_MS, label: 'Due in 2h' },
  ];

  for (const item of items) {
    for (const lead of leads) {
      const fireAt = item.dueMs - lead.offsetMs;
      if (fireAt <= now + 15_000) continue;
      specs.push({
        id: `${item.assignment.id}:${lead.label}`,
        at: new Date(fireAt),
        title: `${item.courseLabel} · ${lead.label}`,
        body: `${item.assignment.title} (${item.assignment.dueLabel})`,
      });
    }
  }

  return specs.sort((a, b) => a.at.getTime() - b.at.getTime()).slice(0, MAX_DUE_NOTIFICATIONS);
}

export async function cancelDueDateReminders(): Promise<void> {
  const pending = await getAllScheduledNotificationsAsync();
  const owned = pending.filter(item => item.content.data?.kind === KIND);
  await Promise.all(owned.map(item => cancelScheduledNotificationAsync(item.identifier)));
}

async function ensureChannel(): Promise<void> {
  if (Platform.OS !== 'android') return;
  await setNotificationChannelAsync(CHANNEL_ID, {
    name: 'Classroom updates',
    importance: AndroidImportance.HIGH,
    vibrationPattern: [0, 180, 100, 180],
    lightColor: '#2563EB',
  });
}

export async function syncDueDateReminders(
  courses: MobileCourse[],
  subjects?: Subject[],
  attendance?: AttendanceSubject[]
): Promise<number> {
  if (!getPreferences().dueAlerts) {
    await cancelDueDateReminders();
    return 0;
  }
  const perm = await getPermissionsAsync();
  if (!(perm.granted || perm.status === 'granted')) return 0;

  const upcoming = getUpcomingAssignments(courses, subjects, attendance, Date.now(), 25);
  const specs = buildDueReminderSchedule(upcoming, Date.now());
  await cancelDueDateReminders();

  if (!specs.length) return 0;
  await ensureChannel();

  for (const spec of specs) {
    await scheduleNotificationAsync({
      content: {
        title: spec.title,
        body: spec.body,
        sound: true,
        data: { kind: KIND, route: '/classroom' },
      },
      trigger: {
        type: SchedulableTriggerInputTypes.DATE,
        date: spec.at,
        channelId: Platform.OS === 'android' ? CHANNEL_ID : undefined,
      },
    });
  }

  return specs.length;
}
