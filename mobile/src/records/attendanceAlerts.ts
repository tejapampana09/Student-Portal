import { Platform } from 'react-native';
import {
  AndroidImportance,
  getPermissionsAsync,
  scheduleNotificationAsync,
  setNotificationChannelAsync,
} from 'expo-notifications';
import type { AttendanceSubject } from '@/portal/types';
import { getPreferences } from '@/storage/preferences';

const CHANNEL_ID = 'attendance-alerts';

export interface AttendanceAlert {
  kind: 'absent' | 'below75';
  code: string;
  name: string;
  delta: number;
  pct: number;
  present: number;
  conducted: number;
}

/** Pure diff comparing a previously saved attendance snapshot against newly fetched data. */
export function diffAttendance(prev: AttendanceSubject[] | undefined, next: AttendanceSubject[]): AttendanceAlert[] {
  if (!prev?.length || !next.length) return [];
  const byCode = new Map(prev.map(row => [row.subject_code.trim().toUpperCase(), row]));
  const alerts: AttendanceAlert[] = [];

  for (const row of next) {
    const key = row.subject_code.trim().toUpperCase();
    const before = byCode.get(key);
    if (!before) continue;

    const prevAbsent = Number(before.absent) || 0;
    const nextAbsent = Number(row.absent) || 0;
    const prevPct = parseFloat(before.attendance_percentage) || 0;
    const nextPct = parseFloat(row.attendance_percentage) || 0;
    const present = Number(row.present) || 0;
    const conducted = Number(row.classes_conducted) || 0;

    if (nextAbsent > prevAbsent) {
      alerts.push({
        kind: 'absent',
        code: row.subject_code,
        name: row.subject_name || row.subject_code,
        delta: nextAbsent - prevAbsent,
        pct: nextPct,
        present,
        conducted,
      });
    } else if (conducted > 0 && prevPct >= 75 && nextPct < 75) {
      alerts.push({
        kind: 'below75',
        code: row.subject_code,
        name: row.subject_name || row.subject_code,
        delta: 0,
        pct: nextPct,
        present,
        conducted,
      });
    }
  }

  return alerts;
}

async function ensureAlertChannel(): Promise<void> {
  if (Platform.OS !== 'android') return;
  await setNotificationChannelAsync(CHANNEL_ID, {
    name: 'Attendance change alerts',
    importance: AndroidImportance.HIGH,
    vibrationPattern: [0, 220, 120, 220],
    lightColor: '#DC2626',
  });
}

export async function notifyAttendanceChanges(prev: AttendanceSubject[] | undefined, next: AttendanceSubject[]): Promise<void> {
  if (!getPreferences().attendanceAlerts) return;
  const alerts = diffAttendance(prev, next);
  if (!alerts.length) return;

  const perm = await getPermissionsAsync();
  if (!(perm.granted || perm.status === 'granted')) return;

  await ensureAlertChannel();

  if (alerts.length === 1) {
    const item = alerts[0];
    const title = item.kind === 'absent'
      ? `Absent marked in ${item.name}`
      : `${item.name} dropped below 75%`;
    const body = item.kind === 'absent'
      ? `+${item.delta} absent · Now ${Number(item.pct.toFixed(1))}% (${item.present}/${item.conducted})`
      : `Now ${Number(item.pct.toFixed(1))}% (${item.present}/${item.conducted} classes)`;
    await scheduleNotificationAsync({
      content: { title, body, sound: true, data: { kind: 'attendance-alert', code: item.code } },
      trigger: Platform.OS === 'android' ? { channelId: CHANNEL_ID } : null,
    });
    return;
  }

  const absentCount = alerts.filter(a => a.kind === 'absent').length;
  const names = alerts.map(a => a.code || a.name).slice(0, 3).join(', ');
  await scheduleNotificationAsync({
    content: {
      title: absentCount ? `Absent marked in ${absentCount} subject${absentCount === 1 ? '' : 's'}` : 'Attendance alert',
      body: `${names}${alerts.length > 3 ? ` +${alerts.length - 3} more` : ''} updated`,
      sound: true,
      data: { kind: 'attendance-alert' },
    },
    trigger: Platform.OS === 'android' ? { channelId: CHANNEL_ID } : null,
  });
}
