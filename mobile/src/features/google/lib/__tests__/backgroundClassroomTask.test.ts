import { Platform } from 'react-native';
import { defineTask } from 'expo-task-manager';
import { getItem } from 'expo-secure-store';
import { readJson } from '@/storage/files';
import { getPreferences } from '@/storage/preferences';
import { fetchClassroomCourseList, fetchClassroomDetailsForCourses, type MobileCourse } from '../classroomApi';
import { notifyClassroomUpdates } from '../classroomAlerts';
import { syncDueDateReminders } from '../dueReminders';
import { loadClassroomCache, saveClassroomCache } from '../googleCache';

jest.mock('expo-background-task', () => ({ BackgroundTaskResult: { Success: 1, Failed: 2 } }));
jest.mock('expo-task-manager', () => ({ isTaskDefined: () => false, defineTask: jest.fn() }));
jest.mock('expo-secure-store', () => ({ getItem: jest.fn() }));
jest.mock('@/features/mess', () => ({ syncMessReminders: jest.fn() }));
jest.mock('@/storage/files', () => ({ readJson: jest.fn() }));
jest.mock('@/storage/preferences', () => ({ getPreferences: jest.fn() }));
jest.mock('../googleAuth', () => ({
  getConnectedGoogleProfile: () => ({ email: 'student@example.test' }),
  hasGoogleScopes: () => true,
}));
jest.mock('../googleCache', () => ({ loadClassroomCache: jest.fn(), saveClassroomCache: jest.fn() }));
jest.mock('../classroomApi', () => ({ fetchClassroomCourseList: jest.fn(), fetchClassroomDetailsForCourses: jest.fn() }));
jest.mock('../classroomAlerts', () => ({
  diffClassroomUpdates: () => ({ alerts: ['announcement'], nextSeenIds: ['id'] }),
  notifyClassroomUpdates: jest.fn(),
}));
jest.mock('../dueReminders', () => ({ syncDueDateReminders: jest.fn(async () => 1) }));

// Load the Android entry point without replacing React Native's runtime for Expo.
const originalOS = Platform.OS;
Platform.OS = 'android';
jest.requireActual('../backgroundClassroomTask');
Platform.OS = originalOS;
const runTask = (defineTask as jest.Mock).mock.calls[0][1] as () => Promise<number>;
const courses = [
  { id: 'old', name: 'CSE 101' },
  { id: 'current', name: 'CSE 301' },
  { id: 'lab', name: 'CSE 305' },
] as MobileCourse[];
const subjects = [{ code: 'CSE 301', name: 'Databases' }];
const attendance = [{ subject_code: 'CSE 305', subject_name: 'Operating Systems' }];

beforeEach(() => {
  jest.clearAllMocks();
  (getPreferences as jest.Mock).mockReturnValue({ classroomAlerts: true, dueAlerts: true });
  const store: Record<string, string> = {
    username: 'active', password: 'test', saved_accounts: '[{"username":"OTHER","password":"test"}]',
  };
  jest.mocked(getItem).mockImplementation(key => store[key] ?? null);
  (readJson as jest.Mock).mockImplementation((area, path, key) => {
    if (area !== 'cache' || path.join('/') !== 'records/ACTIVE') return null;
    return { version: 1, savedAt: 123, value: key === 'schedule' ? { subjects } : attendance };
  });
  jest.mocked(loadClassroomCache).mockReturnValue(null);
  jest.mocked(fetchClassroomCourseList).mockResolvedValue(courses);
  jest.mocked(fetchClassroomDetailsForCourses).mockImplementation(async list => list);
});

it('reads the active SecureStore login and filters by its versioned schedule and attendance', async () => {
  expect(await runTask()).toBe(1);
  expect(readJson).toHaveBeenCalledTimes(2);
  expect(fetchClassroomDetailsForCourses).toHaveBeenCalledWith(courses.slice(1), 2);
  expect(notifyClassroomUpdates).toHaveBeenCalledTimes(1);
  expect(syncDueDateReminders).toHaveBeenCalledTimes(1);
  expect(syncDueDateReminders).toHaveBeenCalledWith(courses, subjects, attendance);
});

it('refreshes due dates without announcement alerts and ignores incompatible record versions', async () => {
  (getPreferences as jest.Mock).mockReturnValue({ classroomAlerts: false, dueAlerts: true });
  (readJson as jest.Mock).mockReturnValue({ version: 99, value: { subjects } });
  expect(await runTask()).toBe(1);
  expect(saveClassroomCache).toHaveBeenCalledTimes(1);
  expect(notifyClassroomUpdates).not.toHaveBeenCalled();
  expect(syncDueDateReminders).toHaveBeenCalledWith(courses, undefined, undefined);
});

it('uses the last cached courses for reminders if Classroom is offline', async () => {
  jest.mocked(loadClassroomCache).mockReturnValue({
    email: 'student@example.test', courses: courses.slice(1), seenIds: [], syncedAt: 1,
  });
  jest.mocked(fetchClassroomCourseList).mockRejectedValueOnce(new Error('offline'));
  expect(await runTask()).toBe(1);
  expect(saveClassroomCache).not.toHaveBeenCalled();
  expect(syncDueDateReminders).toHaveBeenCalledWith(courses.slice(1), subjects, attendance);
});

it('skips Classroom after sign-out even with saved logins', async () => {
  jest.mocked(getItem).mockImplementation(key => key === 'saved_accounts' ? '[{"username":"OTHER"}]' : null);
  expect(await runTask()).toBe(1);
  expect(readJson).not.toHaveBeenCalled();
  expect(fetchClassroomCourseList).not.toHaveBeenCalled();
  expect(syncDueDateReminders).not.toHaveBeenCalled();
});
