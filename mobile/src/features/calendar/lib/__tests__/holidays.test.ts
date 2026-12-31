import { getHolidayForDate, getNextHoliday, weekDateForDayIndex } from '../holidays';

describe('holidays', () => {
  it('detects Winter Break on Dec 31, 2026', () => {
    const info = getHolidayForDate(new Date(2026, 11, 31));
    expect(info).not.toBeNull();
    expect(info?.type).toBe('break');
    expect(info?.title).toMatch(/Winter Break/i);
  });

  it('prefers single-day holiday name over wrapping break', () => {
    const info = getHolidayForDate(new Date(2026, 11, 25));
    expect(info?.type).toBe('holiday');
    expect(info?.title).toMatch(/Christmas/i);
  });

  it('detects Pongal/Sankranthi and derived Summer Break', () => {
    expect(getHolidayForDate(new Date(2027, 0, 15))?.title).toMatch(/Pongal/i);
    expect(getHolidayForDate(new Date(2027, 5, 20))?.title).toMatch(/Summer Break/i);
  });

  it('returns null on a regular instructional day', () => {
    expect(getHolidayForDate(new Date(2027, 1, 10))).toBeNull();
  });

  it('finds the next upcoming holiday', () => {
    const next = getNextHoliday(new Date(2027, 0, 10));
    expect(next?.title).toMatch(/Bhogi/i);
    expect(next?.daysAway).toBe(4);
  });

  it('computes Monday date for a given week', () => {
    // Dec 31, 2026 is Thursday (jsDay=4) -> Monday is Dec 28, 2026
    const mon = weekDateForDayIndex(new Date(2026, 11, 31), 0);
    expect(mon.getFullYear()).toBe(2026);
    expect(mon.getMonth()).toBe(11);
    expect(mon.getDate()).toBe(28);
  });
});
