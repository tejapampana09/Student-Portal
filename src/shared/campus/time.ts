// SRM AP observes IST year-round. Read shifted UTC fields so the campus
// day and serving hours stay consistent even on devices in another zone.
export const IST_OFFSET = 330 * 60_000;
const days = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'] as const;
const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export function campusTime(now: number) {
  const campus = new Date(now + IST_OFFSET);
  const day = days[campus.getUTCDay()];
  const hour = campus.getUTCHours();
  return {
    day,
    date: `${campus.getUTCDate()} ${months[campus.getUTCMonth()]}`,
    minutes: hour * 60 + campus.getUTCMinutes(),
    weekend: day === 'Saturday' || day === 'Sunday',
    // Calendar helpers use local day fields, not the instant. Noon avoids DST transitions.
    calendarDate: new Date(campus.getUTCFullYear(), campus.getUTCMonth(), campus.getUTCDate(), 12),
    greeting: hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening',
  };
}

export function clock(minutes: number): string {
  const hour = Math.floor(minutes / 60);
  return `${hour % 12 || 12}:${String(minutes % 60).padStart(2, '0')} ${hour >= 12 ? 'PM' : 'AM'}`;
}
