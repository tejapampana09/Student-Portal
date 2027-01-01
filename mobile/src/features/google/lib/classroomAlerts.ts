import { Platform } from 'react-native';
import {
  AndroidImportance,
  getPermissionsAsync,
  scheduleNotificationAsync,
  setNotificationChannelAsync,
} from 'expo-notifications';
import { getPreferences } from '@/storage/preferences';
import { shortCourseLabel, type MobileCourse } from './classroomApi';

const CHANNEL_ID = 'classroom-alerts';

export interface ClassroomUpdateAlert {
  id: string;
  kind: 'announcement' | 'assignment' | 'material';
  courseName: string;
  title: string;
  body: string;
}

export function collectClassroomItemIds(courses: MobileCourse[]): string[] {
  const ids: string[] = [];
  for (const c of courses) {
    if (!c.detailsLoaded) continue;
    for (const a of c.announcements) ids.push(`ann:${c.id}:${a.id}`);
    for (const cw of c.assignments) ids.push(`cw:${c.id}:${cw.id}`);
    for (const m of c.materialPosts) ids.push(`mat:${c.id}:${m.id}`);
  }
  return ids;
}

/** Pure diff comparing newly fetched detailed courses against previously seen item IDs. */
export function diffClassroomUpdates(
  hadBaseline: boolean,
  nextCourses: MobileCourse[],
  seenIds: Iterable<string>
): { alerts: ClassroomUpdateAlert[]; nextSeenIds: string[] } {
  const seen = new Set(seenIds);
  const alerts: ClassroomUpdateAlert[] = [];

  for (const c of nextCourses) {
    if (!c.detailsLoaded) continue;
    const courseLabel = shortCourseLabel(c.name);

    for (const a of c.announcements) {
      const key = `ann:${c.id}:${a.id}`;
      if (!seen.has(key)) {
        if (hadBaseline) {
          alerts.push({
            id: key,
            kind: 'announcement',
            courseName: courseLabel,
            title: `${courseLabel} · New announcement`,
            body: a.text.length > 110 ? `${a.text.slice(0, 108)}…` : a.text,
          });
        }
        seen.add(key);
      }
    }

    for (const cw of c.assignments) {
      const key = `cw:${c.id}:${cw.id}`;
      if (!seen.has(key)) {
        if (hadBaseline) {
          alerts.push({
            id: key,
            kind: 'assignment',
            courseName: courseLabel,
            title: `${courseLabel} · New assignment`,
            body: cw.dueLabel && cw.dueLabel !== 'No due date' ? `${cw.title} · Due ${cw.dueLabel}` : cw.title,
          });
        }
        seen.add(key);
      }
    }

    for (const m of c.materialPosts) {
      const key = `mat:${c.id}:${m.id}`;
      if (!seen.has(key)) {
        if (hadBaseline) {
          alerts.push({
            id: key,
            kind: 'material',
            courseName: courseLabel,
            title: `${courseLabel} · New material`,
            body: m.topicName ? `${m.title} (${m.topicName})` : m.title,
          });
        }
        seen.add(key);
      }
    }
  }

  return { alerts, nextSeenIds: Array.from(seen) };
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

export async function notifyClassroomUpdates(alerts: ClassroomUpdateAlert[]): Promise<void> {
  if (!alerts.length || !getPreferences().classroomAlerts) return;
  const perm = await getPermissionsAsync();
  if (!(perm.granted || perm.status === 'granted')) return;

  await ensureChannel();

  if (alerts.length === 1) {
    const item = alerts[0];
    await scheduleNotificationAsync({
      content: {
        title: item.title,
        body: item.body,
        sound: true,
        data: { kind: 'classroom-alert', route: '/classroom' },
      },
      trigger: Platform.OS === 'android' ? { channelId: CHANNEL_ID } : null,
    });
    return;
  }

  const ann = alerts.filter(a => a.kind === 'announcement').length;
  const cw = alerts.filter(a => a.kind === 'assignment').length;
  const mat = alerts.filter(a => a.kind === 'material').length;
  const parts = [
    cw ? `${cw} assignment${cw === 1 ? '' : 's'}` : '',
    ann ? `${ann} announcement${ann === 1 ? '' : 's'}` : '',
    mat ? `${mat} material${mat === 1 ? '' : 's'}` : '',
  ].filter(Boolean);
  const subjects = Array.from(new Set(alerts.map(a => a.courseName))).slice(0, 3).join(', ');

  await scheduleNotificationAsync({
    content: {
      title: `Classroom: ${alerts.length} new updates`,
      body: `${parts.join(', ')}${subjects ? ` · ${subjects}` : ''}`,
      sound: true,
      data: { kind: 'classroom-alert', route: '/classroom' },
    },
    trigger: Platform.OS === 'android' ? { channelId: CHANNEL_ID } : null,
  });
}
