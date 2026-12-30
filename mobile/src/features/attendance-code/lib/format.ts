export function formatAttendanceCode(value: string): string {
  const text = value.replace(/\s+/g, '').toUpperCase();
  return /^[A-Z]/.test(text) ? text.charAt(0) + text.slice(1).replace(/[^0-9]/g, '').slice(0, 6) : text.slice(0, 7);
}