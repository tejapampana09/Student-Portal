import { Capacitor, registerPlugin } from '@capacitor/core';
import { LocalNotifications } from '@capacitor/local-notifications';
import { clock, remindersFor, type Student, type Reader } from './academics';

export const native = Capacitor.isNativePlatform();
export const portal = registerPlugin<{
  open(options: { login: boolean }): Promise<{ done: boolean }>;
  report(options: { id: string; semester?: string }): Promise<{ html: string }>;
  restore(): Promise<{ value?: string } | undefined>;
  save(options: { value: string }): Promise<void>;
  clear(): Promise<void>;
}>('Portal');

export const read: Reader = async (id, semester) => (await portal.report({ id, semester })).html;
export async function saved(): Promise<Student | null> {
  if (!native) return null;
  const entry = await portal.restore();
  if (!entry?.value) return null;
  const snapshot = JSON.parse(entry.value);
  return snapshot.version === 1 && snapshot.student?.profile?.registerNo ? snapshot.student : null;
}
export async function save(student: Student) {
  await portal.save({ value: JSON.stringify({ version: 1, student }) });
}
export async function cancelAlerts() {
  const { notifications } = await LocalNotifications.getPending();
  const owned = notifications.filter((n) => n.id >= 8200 && n.id < 8260);
  if (owned.length) await LocalNotifications.cancel({ notifications: owned.map(({ id }) => ({ id })) });
}
export async function setAlerts(data: Student, on: boolean, request = false) {
  if (!on) {
    await cancelAlerts();
    return;
  }
  const status = request
    ? await LocalNotifications.requestPermissions()
    : await LocalNotifications.checkPermissions();
  if (status.display !== 'granted') throw Error('Allow notifications in system settings first.');
  const notifications = remindersFor(data.schedule).map(({ item, at }, i) => ({
    id: 8200 + i,
    title: item.title,
    body: [clock(item.start) + ' IST', item.room].filter(Boolean).join(' · '),
    schedule: { at },
  }));
  if (!notifications.length && request) throw Error('No upcoming classes in your timetable.');
  await cancelAlerts();
  if (notifications.length) await LocalNotifications.schedule({ notifications });
}
