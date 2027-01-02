import type { AttendanceSubject, Subject } from '@/portal/types';
import { getPreferences } from '@/storage/preferences';
import { diffClassroomUpdates, notifyClassroomUpdates } from './classroomAlerts';
import { fetchClassroomCourseList, fetchClassroomDetailsForCourses } from './classroomApi';
import { filterCurrentSemesterCourses } from './classroomFilter';
import { syncDueDateReminders } from './dueReminders';
import { CLASSROOM_SCOPES, getConnectedGoogleProfile, hasGoogleScopes } from './googleAuth';
import { loadClassroomCache, saveClassroomCache } from './googleCache';

const SILENT_SYNC_COOLDOWN_MS = 15 * 60 * 1000;
let running = false;

export async function checkClassroomUpdatesSilently({
  subjects,
  attendance,
  force = false,
}: {
  subjects?: Subject[];
  attendance?: AttendanceSubject[];
  force?: boolean;
}): Promise<number> {
  if (running) return 0;
  if (!getPreferences().classroomAlerts && !getPreferences().dueAlerts) return 0;
  const profile = getConnectedGoogleProfile();
  if (!profile?.email) return 0;

  const cached = loadClassroomCache(profile.email);
  if (!force && cached && Date.now() - cached.syncedAt < SILENT_SYNC_COOLDOWN_MS) {
    return 0;
  }

  // A background run can still refresh reminders offline from the last good sync.
  let reminderCourses = force ? cached?.courses : undefined;
  running = true;
  try {
    if (!hasGoogleScopes(CLASSROOM_SCOPES)) return 0;
    const list = await fetchClassroomCourseList();
    const { currentCourses } = filterCurrentSemesterCourses(list, subjects, attendance);
    const targets = currentCourses.length ? currentCourses : list.slice(0, 6);
    const cachedById = new Map((cached?.courses ?? []).map(c => [c.id, c]));

    const hydratedTargets = targets.map(c => {
      const prev = cachedById.get(c.id);
      return prev ? { ...c, topics: prev.topics } : c;
    });

    const refreshed = await fetchClassroomDetailsForCourses(hydratedTargets, 2);
    if (getConnectedGoogleProfile()?.email !== profile.email) return 0;
    const refreshedMap = new Map(refreshed.map(c => [c.id, c]));
    const merged = list.map(c => refreshedMap.get(c.id) ?? cachedById.get(c.id) ?? c);

    const hadBaseline = !!cached && cached.seenIds.length > 0;
    const { alerts, nextSeenIds } = diffClassroomUpdates(hadBaseline, refreshed, cached?.seenIds ?? []);
    await saveClassroomCache(profile.email, merged, nextSeenIds, Date.now());
    reminderCourses = merged;
    if (alerts.length && getPreferences().classroomAlerts) {
      await notifyClassroomUpdates(alerts);
    }
    return alerts.length;
  } catch {
    return 0;
  } finally {
    if (reminderCourses && getPreferences().dueAlerts && getConnectedGoogleProfile()?.email === profile.email) {
      await syncDueDateReminders(reminderCourses, subjects, attendance).catch(() => {});
    }
    running = false;
  }
}
