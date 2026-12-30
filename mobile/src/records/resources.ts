import { session, post, report } from '@/portal/client';
import { ENDPOINTS, ORIGIN } from '@/portal/http/endpoints';
import { PortalError } from '@/portal/http/errors';
import { parseAttendance } from '@/portal/pages/attendance';
import { parseHourly } from '@/portal/pages/hourly';
import { parseMarks, parsePastInternals, parsePastSemesters } from '@/portal/pages/marks';
import { parsePhotoSource, parseProfile } from '@/portal/pages/profile';
import { parseResults } from '@/portal/pages/results';
import { parseSchedule } from '@/portal/pages/schedule';
import { parseToday } from '@/portal/pages/today';
import type { AttendanceSubject, HourlyAttendance, PastInternalRow, PastSemester, Profile, Results, Schedule, SubjectMarks, TodayRecord } from '@/portal/types';
import type { Freshness } from './freshness';

export interface ResourceValues {
  attendance: AttendanceSubject[];
  today: TodayRecord[];
  schedule: Schedule;
  hourly: HourlyAttendance;
  marks: SubjectMarks[];
  pastSemesters: PastSemester[];
  pastInternals: PastInternalRow[];
  results: Results;
  profile: Profile;
  photo: string | null;
}

export type ResourceKey = keyof ResourceValues;

interface Resource<T> extends Freshness {
  load: (part: string) => Promise<T>;
}

const MINUTE = 60 * 1000;
const DAY = 24 * 60 * MINUTE;

function toDataUri(bytes: Uint8Array, contentType: string): string {
  let binary = '';
  for (let start = 0; start < bytes.length; start += 4096) binary += String.fromCharCode(...bytes.subarray(start, start + 4096));
  return `data:${contentType.split(';')[0] || 'image/jpeg'};base64,${btoa(binary)}`;
}

async function loadPhoto(): Promise<string | null> {
  const source = parsePhotoSource(await post(ENDPOINTS.dashboard, {}));
  if (!source || source.startsWith('data:')) return source;
  const url = new URL(source, ENDPOINTS.dashboard).toString().replace(/^http:/i, 'https:');
  if (!url.startsWith(`${ORIGIN}/`)) return null;
  const image = await session.request({ url, binary: true });
  if (!image.bytes?.length) throw new PortalError('format');
  return toDataUri(image.bytes, image.contentType);
}

async function loadSchedule(): Promise<Schedule> {
  const [timetable, credits] = await Promise.all([report(10), report(2)]);
  return parseSchedule(timetable, credits);
}

export const resources: { [K in ResourceKey]: Resource<ResourceValues[K]> } = {
  attendance: { maxAge: 2 * MINUTE, load: async () => parseAttendance(await report(3)) },
  today: { maxAge: MINUTE, onOpen: true, load: async () => parseToday(await post(ENDPOINTS.todayAttendance, { ids: 33 })) },
  schedule: { maxAge: 15 * MINUTE, load: loadSchedule },
  hourly: { maxAge: 5 * MINUTE, load: async () => parseHourly(await report(4)) },
  marks: { maxAge: MINUTE, onOpen: true, load: async () => parseMarks(await report(5)) },
  pastSemesters: { maxAge: 15 * MINUTE, load: async () => parsePastSemesters(await report(22)) },
  pastInternals: { maxAge: 15 * MINUTE, load: async (semester) => parsePastInternals(await report(23, { filter: semester })) },
  results: { maxAge: 5 * MINUTE, onOpen: true, load: async () => parseResults(await report(6)) },
  profile: { maxAge: 15 * MINUTE, load: async () => parseProfile(await report(1)) },
  photo: { maxAge: 30 * DAY, load: loadPhoto }
};