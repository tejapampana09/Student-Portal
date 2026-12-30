import { isDue, nextCheck, shouldLoadOnOpen } from '../freshness';

const MINUTE = 60 * 1000;
const NOW = 1000 * MINUTE;

describe('page freshness', () => {
  it('loads on every open only when the rule asks for it', () => {
    expect(shouldLoadOnOpen({ maxAge: MINUTE, onOpen: true }, true, NOW - 1000, NOW)).toBe(true);
    expect(shouldLoadOnOpen({ maxAge: 15 * MINUTE }, true, NOW - 14 * MINUTE, NOW)).toBe(false);
    expect(shouldLoadOnOpen({ maxAge: 15 * MINUTE }, true, NOW - 15 * MINUTE, NOW)).toBe(true);
    expect(shouldLoadOnOpen({ maxAge: 15 * MINUTE }, false, 0, NOW)).toBe(true);
  });

  it('is due when the time has passed or the clock moved back', () => {
    expect(isDue({ maxAge: MINUTE }, NOW - 59 * 1000, NOW)).toBe(false);
    expect(isDue({ maxAge: MINUTE }, NOW - MINUTE, NOW)).toBe(true);
    expect(isDue({ maxAge: MINUTE }, NOW + MINUTE, NOW)).toBe(true);
  });

  it('waits for the rest of the time, within safe timer limits', () => {
    expect(nextCheck({ maxAge: 5 * MINUTE }, NOW - 2 * MINUTE, NOW)).toBe(3 * MINUTE);
    expect(nextCheck({ maxAge: MINUTE }, NOW - 5 * MINUTE, NOW)).toBe(1000);
    expect(nextCheck({ maxAge: 30 * 24 * 60 * MINUTE }, NOW, NOW)).toBe(60 * MINUTE);
  });
});