import { buildUpcomingMessAlerts, parseClockMinutes } from '../lib/messReminders';

jest.mock('expo-notifications', () => ({
  AndroidImportance: { HIGH: 4 },
  SchedulableTriggerInputTypes: { DATE: 'date' },
  cancelScheduledNotificationAsync: jest.fn(async () => undefined),
  getAllScheduledNotificationsAsync: jest.fn(async () => []),
  getPermissionsAsync: jest.fn(async () => ({ granted: true, status: 'granted' })),
  requestPermissionsAsync: jest.fn(async () => ({ granted: true, status: 'granted' })),
  scheduleNotificationAsync: jest.fn(async () => 'id'),
  setNotificationChannelAsync: jest.fn(async () => undefined),
}));

describe('South Mess start-time reminders', () => {
  it('parses 12-hour IST clock labels cleanly', () => {
    expect(parseClockMinutes('7:00 AM')).toBe(7 * 60);
    expect(parseClockMinutes('7:30 AM')).toBe(7 * 60 + 30);
    expect(parseClockMinutes('12:00 PM')).toBe(12 * 60);
    expect(parseClockMinutes('4:30 PM')).toBe(16 * 60 + 30);
    expect(parseClockMinutes('7:00 PM')).toBe(19 * 60);
    expect(parseClockMinutes('invalid')).toBeNull();
  });

  it('uses weekday 7:00 AM and weekend 7:30 AM breakfast start times in IST', () => {
    // Friday 2027-01-01 06:00 AM IST
    const now = Date.parse('2027-01-01T06:00:00+05:30');
    const alerts = buildUpcomingMessAlerts(now, 2);

    expect(alerts[0].meal).toBe('Breakfast');
    expect(alerts[0].at.toISOString()).toBe(new Date('2027-01-01T07:00:00+05:30').toISOString());
    expect(alerts[1].meal).toBe('Lunch');
    expect(alerts[1].at.toISOString()).toBe(new Date('2027-01-01T12:00:00+05:30').toISOString());
    expect(alerts[2].meal).toBe('Snacks');
    expect(alerts[2].at.toISOString()).toBe(new Date('2027-01-01T16:30:00+05:30').toISOString());
    expect(alerts[3].meal).toBe('Dinner');
    expect(alerts[3].at.toISOString()).toBe(new Date('2027-01-01T19:00:00+05:30').toISOString());

    // Saturday 2027-01-02 Breakfast starts at 7:30 AM IST
    expect(alerts[4].meal).toBe('Breakfast');
    expect(alerts[4].at.toISOString()).toBe(new Date('2027-01-02T07:30:00+05:30').toISOString());
    expect(alerts[4].body).toContain('Aloo Paratha');
  });

  it('skips meals that have already started', () => {
    const now = Date.parse('2027-01-01T12:05:00+05:30');
    const alerts = buildUpcomingMessAlerts(now, 1);
    expect(alerts[0].meal).toBe('Snacks');
    expect(alerts[0].at.toISOString()).toBe(new Date('2027-01-01T16:30:00+05:30').toISOString());
  });
});
