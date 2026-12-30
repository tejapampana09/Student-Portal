import { countdown, currentClasses } from '../timetable';

const timetable = [{ day: 'Tuesday', subjects: ['CSE 201(CR-1)', '', 'MAT 112(CR-2)', '', 'PHY 101(CR-3)'] }];
const at = (hour: number, minute: number, day = 29) => new Date(2026, 11, day, hour, minute, 0);

describe('current class', () => {
  it('finds the ongoing and next class', () => {
    const { ongoing, upcoming } = currentClasses(timetable, at(9, 20));
    expect(ongoing).toMatchObject({ code: 'CSE 201', venue: 'CR-1' });
    expect(upcoming?.code).toBe('MAT 112');
    expect(countdown(ongoing?.end ?? 0, at(9, 20))).toBe('30m 0s');
  });

  it('handles the afternoon, breaks and weekends', () => {
    expect(currentClasses(timetable, at(13, 10)).ongoing?.code).toBe('PHY 101');
    expect(currentClasses(timetable, at(9, 55)).ongoing).toBeNull();
    expect(currentClasses(timetable, at(10, 0, 27))).toEqual({ ongoing: null, upcoming: null });
  });
});