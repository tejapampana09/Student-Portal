import calendar from "@/static/academic_calendar.json";

function dateOf(value: string) {
  const [day, month, year] = value.trim().split(".").map(Number);
  return new Date(year, month - 1, day);
}

function range(value: string) {
  const [start, end = start] = value.split(" - ").map(dateOf);
  return { start, end };
}

// Use the same dates as the website's academic calendar. Prefer a named holiday
// over a longer semester break when they coincide.
const holidays = [
  ...[...calendar.oddSemesterHolidays, ...calendar.evenSemesterHolidays].map(item => ({
    title: item.occasion, type: "holiday" as const, ...range(item.date),
  })),
  ...[...calendar.oddSemesterData, ...calendar.evenSemesterData]
    .filter(item => /break|vacation|recess/i.test(item.details) && item.date.includes(" - "))
    .map(item => ({ title: item.details, type: "break" as const, ...range(item.date) })),
];

export function holidayForDate(date: Date) {
  const day = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  return holidays.find(item => day >= item.start && day <= item.end) ?? null;
}
