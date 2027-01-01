import { Platform } from 'react-native';
import * as BackgroundTask from 'expo-background-task';
import * as TaskManager from 'expo-task-manager';
import { syncMessReminders } from '@/features/mess';
import { readJson } from '@/storage/files';
import { getPreferences } from '@/storage/preferences';
import type { AttendanceSubject, Schedule } from '@/portal/types';
import { checkClassroomUpdatesSilently } from './classroomSync';
import { syncDueDateReminders } from './dueReminders';
import { getConnectedGoogleProfile } from './googleAuth';
import { loadClassroomCache } from './googleCache';

export const CLASSROOM_BG_TASK = 'classroom-background-sync';

function loadSavedPortalRecords(): { schedule?: Schedule; attendance?: AttendanceSubject[] } {
  const vault = readJson<{ accounts?: { username: string }[] }>('document', [], 'accounts');
  const username = vault?.accounts?.[0]?.username;
  if (!username) return {};
  const folder = ['records', username.toUpperCase()];
  const schedule = readJson<{ value?: Schedule }>('cache', folder, 'schedule')?.value;
  const attendance = readJson<{ value?: AttendanceSubject[] }>('cache', folder, 'attendance')?.value;
  return { schedule, attendance };
}

// Must execute at module top level so Android WorkManager can invoke it from a headless JS context.
if (Platform.OS === 'android') {
  try {
    if (!TaskManager.isTaskDefined(CLASSROOM_BG_TASK)) {
      TaskManager.defineTask(CLASSROOM_BG_TASK, async () => {
        try {
          const prefs = getPreferences();
          const { schedule, attendance } = loadSavedPortalRecords();
          if (prefs.classroomAlerts) {
            await checkClassroomUpdatesSilently({
              subjects: schedule?.subjects,
              attendance,
              force: true,
            });
          }
          if (prefs.dueAlerts) {
            const email = getConnectedGoogleProfile()?.email ?? '';
            const cached = loadClassroomCache(email);
            if (cached?.courses.length) {
              await syncDueDateReminders(cached.courses, schedule?.subjects, attendance);
            }
          }
          if (prefs.messAlerts) {
            await syncMessReminders(false);
          }
          return BackgroundTask.BackgroundTaskResult.Success;
        } catch {
          return BackgroundTask.BackgroundTaskResult.Failed;
        }
      });
    }
  } catch {
    // Ignore in environments without native TaskManager (e.g., tests or Expo Go).
  }
}

export async function registerBackgroundClassroomTask(): Promise<boolean> {
  if (Platform.OS !== 'android') return false;
  try {
    const status = await BackgroundTask.getStatusAsync();
    if (status !== BackgroundTask.BackgroundTaskStatus.Available) return false;
    const registered = await TaskManager.isTaskRegisteredAsync(CLASSROOM_BG_TASK);
    if (registered) return true;
    await BackgroundTask.registerTaskAsync(CLASSROOM_BG_TASK, {
      minimumInterval: 15,
    });
    return true;
  } catch {
    return false;
  }
}

export async function unregisterBackgroundClassroomTask(): Promise<void> {
  if (Platform.OS !== 'android') return;
  try {
    const registered = await TaskManager.isTaskRegisteredAsync(CLASSROOM_BG_TASK);
    if (!registered) return;
    await BackgroundTask.unregisterTaskAsync(CLASSROOM_BG_TASK);
  } catch {
    // Ignore if already removed.
  }
}
