import { DateTime } from "luxon";
import { decryptData, encryptData } from "@/server/utils/functions";
import { fetchFromWebsite, type WebsiteData } from "@/server/srmapi/fetchData";
import { parseSubject, parseTime, TIME_SLOTS } from "@/shared/utils/timetable";
import { database } from "./store";

const ZONE = "Asia/Kolkata";
const MAX_AGE = 5 * 60_000;

function ownsRecord(data: unknown, username: string): data is WebsiteData {
  const snapshot = data as WebsiteData | null;
  const id = snapshot?.profile?.registerNo || snapshot?.id;
  return typeof id === "string" && id.trim().toUpperCase() === username &&
    (!snapshot?.id || snapshot.id.trim().toUpperCase() === username) &&
    Array.isArray(snapshot?.attendance) && Array.isArray(snapshot.subjects) && Array.isArray(snapshot.timetable);
}

export async function academics(username: string) {
  const users = (await database()).collection("users");
  const user = await users.findOne({ username }, { projection: { data: 1, session_id: 1, dataUpdatedAt: 1 } });
  if (!user) return null;
  const updated = user.dataUpdatedAt instanceof Date ? user.dataUpdatedAt : null;
  const stale = !updated || Date.now() - updated.getTime() > MAX_AGE;
  // Only the portal's current session may be used. Never use a stored password
  // or trigger a background sign-in on behalf of an assistant.
  if (user.session_id && (stale || !user.data)) {
    try {
      const session = decryptData(user.session_id);
      const fresh = typeof session === "string" && session ? await fetchFromWebsite(session) : null;
      if (fresh && ownsRecord(fresh, username) && fresh.attendance.length) {
        const now = new Date();
        await users.updateOne(
          { _id: user._id, username, session_id: user.session_id, dataUpdatedAt: updated },
          { $set: { data: encryptData(fresh), dataUpdatedAt: now } },
        );
        return { data: fresh, source: "university", syncedAt: now.toISOString(), stale: false };
      }
    } catch { /* Fall back to a verified snapshot if the university is offline. */ }
  }
  if (!user.data) return null;
  const cached = decryptData(user.data);
  if (!ownsRecord(cached, username)) return null;
  return { data: cached, source: "portal_cache", syncedAt: updated?.toISOString() ?? null, stale };
}

function count(raw: string) {
  return /^\d+$/.test(String(raw).trim()) ? Number(raw) : null;
}

function matching(filter: string | undefined, code: string, name: string) {
  const normalize = (v: string) => v.toLowerCase().replace(/\s/g, "");
  return !filter || normalize(code).includes(normalize(filter)) || normalize(name).includes(normalize(filter));
}

export function attendance(data: WebsiteData, subject?: string, target = 75) {
  const courses = data.attendance
    .filter(row => matching(subject, row.subject_code, row.subject_name))
    .map(row => {
      const present = count(row.present);
      const conducted = count(row.classes_conducted);
      const excused = count(row.od_ml_taken || "0");
      const record = {
        code: row.subject_code, name: row.subject_name, present, excused, conducted,
        portalPercentage: row.attendance_percentage || null,
      };
      if (!conducted || present === null || excused === null || present + excused > conducted) {
        return { ...record, estimate: null };
      }
      const credited = present + excused;
      const margin = 100 * credited - target * conducted;
      return {
        ...record,
        estimate: {
          percentage: Number((100 * credited / conducted).toFixed(2)),
          belowTarget: margin < 0,
          classesToAttend: margin < 0 ? Math.ceil(-margin / (100 - target)) : 0,
          classesCanMiss: margin > 0 ? Math.floor(margin / target) : 0,
        },
      };
    });
  return { target, courses, assumption: "Estimates count OD/ML as present and assume each future class has equal weight." };
}

function clock(value: string) {
  const mins = parseTime(value);
  return String(Math.floor(mins / 60)).padStart(2, "0") + ":" + String(mins % 60).padStart(2, "0");
}

export function timetable(data: WebsiteData, day?: string, now = DateTime.now()) {
  const today = now.setZone(ZONE).setLocale("en");
  const date = day === "today" ? today : day === "tomorrow" ? today.plus({ days: 1 }) : null;
  const weekday = date?.toFormat("cccc") ?? day;
  const schedule = data.timetable
    .filter(row => !weekday || row.day.toLowerCase() === weekday.toLowerCase())
    .map(row => ({
      day: row.day,
      classes: row.subjects.flatMap((subject, index) => {
        if (!subject?.trim() || subject.trim() === "-") return [];
        const { code, venue } = parseSubject(subject.trim());
        const course = data.subjects.find(item => item.code === code);
        const [start, end] = TIME_SLOTS[index]?.split("-") || [];
        return [{
          code, name: course?.name || null, room: venue || course?.classrooms || null,
          start: start ? clock(start) : null, end: end ? clock(end) : null,
        }];
      }),
    }));
  return {
    timeZone: ZONE, date: date?.toISODate() ?? null, schedule,
    note: "Regular weekly timetable. Holidays and cancellations may differ. An absent day has no published schedule.",
  };
}

export function subjects(data: WebsiteData, subject?: string) {
  return {
    courses: data.subjects.filter(row => matching(subject, row.code, row.name))
      .map(({ code, name, credit, semester, faculty, classrooms }) => ({
        code, name, credit, semester, faculty, classrooms,
      })),
  };
}

export function cgpa(data: WebsiteData) {
  const raw = typeof data.cgpa === "string" ? data.cgpa : data.cgpa?.cgpa;
  const value = Number(raw);
  // The portal parser uses "0" for a missing CGPA.
  return { cgpa: value > 0 && value <= 10 ? value : null };
}
