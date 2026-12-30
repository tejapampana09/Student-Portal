const ALL_DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export function getIsoDateString(date: Date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getDayNameFromDate(dateStr: string): string {
  const parts = dateStr.split('-').map(Number);
  if (parts.length !== 3) return '';
  return ALL_DAYS[new Date(parts[0], parts[1] - 1, parts[2]).getDay()] || '';
}

export function formatReadableDate(dateStr: string): string {
  const parts = dateStr.split('-').map(Number);
  if (parts.length !== 3) return dateStr;
  const d = new Date(parts[0], parts[1] - 1, parts[2]);
  const month = MONTHS[d.getMonth()];
  return `${ALL_DAYS[d.getDay()].slice(0, 3)}, ${month} ${d.getDate()}, ${d.getFullYear()}`;
}

export function formatDay(date: Date): string {
  return `${date.getDate()} ${MONTHS[date.getMonth()]} ${date.getFullYear()}`;
}

export function formatRange(event: { start: Date; end: Date }): string {
  return event.start.getTime() === event.end.getTime() ? formatDay(event.start) : `${formatDay(event.start)} to ${formatDay(event.end)}`;
}

export function formatShortDate(date: string): string {
  const [, month, day] = date.split('-').map(Number);
  return `${day} ${MONTHS[month - 1]}`;
}

export function weekday(date: string): string {
  const [year, month, day] = date.split('-').map(Number);
  return ALL_DAYS[new Date(year, month - 1, day).getDay()].slice(0, 3);
}

export function monthLabel(month: string): string {
  const [year, index] = month.split('-').map(Number);
  return `${MONTHS[index - 1]} ${year}`;
}

export function describeAge(savedAt: number, now: number = Date.now()): string {
  if (!savedAt) return '';
  const minutes = Math.max(0, Math.floor((now - savedAt) / 60000));
  if (minutes < 1) return 'Updated just now';
  if (minutes < 60) return `Updated ${minutes} min ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `Updated ${hours} hr ago`;
  const days = Math.floor(hours / 24);
  return `Updated ${days} day${days === 1 ? '' : 's'} ago`;
}