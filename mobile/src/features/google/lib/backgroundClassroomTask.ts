import { Platform } from 'react-native';
import * as BackgroundTask from 'expo-background-task';
import * as TaskManager from 'expo-task-manager';
import { syncMessReminders } from '@/features/mess';
import { readCachedRecord } from '@/records/cache';
import { getPreferences } from '@/storage/preferences';
import { vault } from '@/storage/vault';
import { checkClassroomUpdatesSilently } from './classroomSync';

export const CLASSROOM_BG_TASK = 'classroom-background-sync';

// Must execute at module top level so Android WorkManager can invoke it from a headless JS context.
if (Platform.OS === 'android') {
  try {
    if (!TaskManager.isTaskDefined(CLASSROOM_BG_TASK)) {
      TaskManager.defineTask(CLASSROOM_BG_TASK, async () => {
        try {
          const prefs = getPreferences();
          if (prefs.classroomAlerts || prefs.dueAlerts) {
            // The active login can change between runs. A saved account may be signed out.
            const username = vault.read().credentials?.username;
            if (username) {
              await checkClassroomUpdatesSilently({
                subjects: readCachedRecord(username, 'schedule')?.value?.subjects,
                attendance: readCachedRecord(username, 'attendance')?.value,
                force: true,
              });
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
