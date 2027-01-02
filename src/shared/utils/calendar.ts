import { parseSubject, TIME_SLOTS } from "@/shared/utils/timetable";
import academicCalendar from "@/static/academic_calendar.json";
import { DateTime } from "luxon";

const CAMPUS_ZONE = "Asia/Kolkata";

function teachingWindow(today: DateTime) {
  const terms = [
    academicCalendar.oddSemesterData,
    academicCalendar.evenSemesterData,
    academicCalendar.summerTermData,
  ];
  for (const term of terms) {
    const dateOf = (label: string) => {
      const date = term.find(entry => entry.details === label)?.date.split(" - ")[0];
      return date ? DateTime.fromFormat(date, "dd.MM.yyyy", { zone: CAMPUS_ZONE }) : null;
    };
    const start = dateOf("Commencement of Classes");
    // The summer calendar publishes an exam window instead of a final teaching day.
    const end = dateOf("Last Day of Teaching") ??
      dateOf("Window for Summer Term Examinations")?.minus({ days: 1 });
    if (!start?.isValid || !end?.isValid || end < start || end < today) continue;
    return { start: DateTime.max(start, today), end };
  }

  // Keep exports finite while waiting for the next academic calendar.
  return { start: today, end: today.plus({ weeks: 16 }).minus({ days: 1 }) };
}

export interface ClassEvent {
  day: string;
  dayIndex: number; // 1 = Monday, ..., 5 = Friday
  slotIndex: number;
  timeRange: string;
  code: string;
  name: string;
  venue: string;
}

export function generateICS(timetable: any[], subjects: any[] = [], studentName = "Student"): string {
  const events: ClassEvent[] = [];

  const dayMap: Record<string, number> = {
    Monday: 1,
    Tuesday: 2,
    Wednesday: 3,
    Thursday: 4,
    Friday: 5,
  };

  const subjectMap = new Map<string, string>();
  (subjects || []).forEach((s) => {
    if (s.code) subjectMap.set(s.code, s.name || s.code);
  });

  (timetable || []).forEach((daySchedule) => {
    const dayName = daySchedule.day;
    const dayIdx = dayMap[dayName];
    if (!dayIdx || !Array.isArray(daySchedule.subjects)) return;

    daySchedule.subjects.forEach((slot: string, slotIdx: number) => {
      if (!slot || slot === "-") return;
      const parsed = parseSubject(slot);
      if (!parsed || !parsed.code) return;

      const timeRange = TIME_SLOTS[slotIdx] || "9:00-9:50";
      const name = subjectMap.get(parsed.code) || parsed.code;

      events.push({
        day: dayName,
        dayIndex: dayIdx,
        slotIndex: slotIdx,
        timeRange,
        code: parsed.code,
        name,
        venue: parsed.venue || "Campus Classroom",
      });
    });
  });

  const now = DateTime.now().setZone(CAMPUS_ZONE);
  const { start, end } = teachingWindow(now.startOf("day"));
  const untilDateStr = end.endOf("day").toUTC().toFormat("yyyyLLdd'T'HHmmss'Z'");
  const dtStamp = now.toUTC().toFormat("yyyyLLdd'T'HHmmss'Z'");

  const icsLines: string[] = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//SRMAP Student Portal//Academic Timetable//EN",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    `X-WR-CALNAME:SRMAP Timetable (${studentName})`,
    "X-WR-TIMEZONE:Asia/Kolkata",
  ];

  function parseHourMin(tStr: string): { h: number; m: number } {
    let [h, m] = tStr.split(":").map(Number);
    if (h < 8) h += 12;
    return { h, m: m || 0 };
  }

  // 1. Add Class Schedule Events (Recurring Weekly)
  events.forEach((ev, idx) => {
    const [startStr, endStr] = ev.timeRange.split("-");
    const startHM = parseHourMin(startStr);
    const endHM = parseHourMin(endStr);

    const eventDate = start.plus({ days: (ev.dayIndex - start.weekday + 7) % 7 });
    if (eventDate > end) return;
    const startDT = eventDate.set({ hour: startHM.h, minute: startHM.m, second: 0 });
    const endDT = eventDate.set({ hour: endHM.h, minute: endHM.m, second: 0 });

    const dtStart = startDT.toFormat("yyyyLLdd'T'HHmmss");
    const dtEnd = endDT.toFormat("yyyyLLdd'T'HHmmss");
    const uid = `srmap-class-${ev.code.replace(/[^a-zA-Z0-9]/g, "")}-${ev.day}-${ev.slotIndex}-${idx}@srmap.portal`;

    icsLines.push(
      "BEGIN:VEVENT",
      `UID:${uid}`,
      `DTSTAMP:${dtStamp}`,
      `DTSTART;TZID=Asia/Kolkata:${dtStart}`,
      `DTEND;TZID=Asia/Kolkata:${dtEnd}`,
      `RRULE:FREQ=WEEKLY;UNTIL=${untilDateStr}`,
      `SUMMARY:${ev.code} - ${ev.name}`,
      `LOCATION:${ev.venue}`,
      `DESCRIPTION:Course: ${ev.name} (${ev.code})\\nRoom Venue: ${ev.venue}\\nSchedule: ${ev.day} ${ev.timeRange}`,
      "BEGIN:VALARM",
      "TRIGGER:-PT10M",
      "ACTION:DISPLAY",
      `DESCRIPTION:Upcoming Class: ${ev.code} in 10 mins at ${ev.venue}`,
      "END:VALARM",
      "END:VEVENT"
    );
  });

  // 2. Add Academic Holidays (All-Day Events)
  const allHolidays = [
    ...(academicCalendar.oddSemesterHolidays || []),
    ...(academicCalendar.evenSemesterHolidays || []),
  ];

  allHolidays.forEach((h, hIdx) => {
    try {
      const [d, m, y] = h.date.split(".").map(Number);
      const holDate = DateTime.local(y, m, d, { zone: CAMPUS_ZONE });
      const dateStr = holDate.toFormat("yyyyLLdd");
      const nextDateStr = holDate.plus({ days: 1 }).toFormat("yyyyLLdd");
      const uid = `srmap-holiday-${h.date}-${hIdx}@srmap.portal`;

      icsLines.push(
        "BEGIN:VEVENT",
        `UID:${uid}`,
        `DTSTAMP:${dtStamp}`,
        `DTSTART;VALUE=DATE:${dateStr}`,
        `DTEND;VALUE=DATE:${nextDateStr}`,
        `SUMMARY:🏖️ Holiday: ${h.occasion}`,
        `DESCRIPTION:SRM AP Academic Holiday: ${h.occasion} (${h.day})`,
        "END:VEVENT"
      );
    } catch {}
  });

  icsLines.push("END:VCALENDAR");

  return icsLines.join("\r\n");
}
