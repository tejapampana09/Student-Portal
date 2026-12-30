export interface Freshness {
  maxAge: number;
  onOpen?: boolean;
}

const SHORTEST_WAIT = 1000;
const LONGEST_WAIT = 60 * 60 * 1000;

export function isDue({ maxAge }: Freshness, checkedAt: number, now: number): boolean {
  const age = now - checkedAt;
  return age < 0 || age >= maxAge;
}

export function shouldLoadOnOpen(rule: Freshness, saved: boolean, savedAt: number, now: number): boolean {
  return !saved || !!rule.onOpen || isDue(rule, savedAt, now);
}

export function nextCheck({ maxAge }: Freshness, checkedAt: number, now: number): number {
  return Math.min(LONGEST_WAIT, Math.max(SHORTEST_WAIT, checkedAt + maxAge - now));
}