const PERIOD = /^([A-Z]{2,4} \d{3}[A-Z]?)(?:\((.+)\))?$/;

export function parsePeriod(value: string | undefined): { code: string; venue: string } {
  if (!value) return { code: '', venue: '' };
  const match = value.match(PERIOD);
  return match ? { code: match[1], venue: match[2] ?? '' } : { code: value, venue: '' };
}