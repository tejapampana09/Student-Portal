import { nextMenuChange, todaysMenu, watchMenu } from '../../../../../src/shared/mess/menu';

const ist = (day: number, time: string) => Date.parse(`2027-01-0${day}T${time}+05:30`);

describe('South Mess campus menu', () => {
  it.each([
    [1, 'Friday', 'Carrot Idli', 'Chicken Chettinadu'],
    [2, 'Saturday', 'Aloo Paratha', 'Ice Cream'],
    [3, 'Sunday', 'Muesli & Choco Flakes', 'Papad'],
    [4, 'Monday', 'Plain Idli', 'Miriyalu Chicken Curry'],
    [5, 'Tuesday', 'Poori', 'Sweet Lime'],
    [6, 'Wednesday', 'Medu Vada', 'Andhra Spicy Kodi Kura'],
    [7, 'Thursday', 'Pav', 'Orange'],
  ] as const)('selects only day %i (%s)', (day, name, first, last) => {
    const menu = todaysMenu(ist(day, '12:00'));
    expect(menu.day).toBe(name);
    expect(menu.entries.map(meal => meal.name)).toEqual(['Breakfast', 'Lunch', 'Snacks', 'Dinner']);
    expect(menu.entries[0].dishes[0]).toBe(first);
    expect(menu.entries[3].dishes.slice(-1)).toEqual([last]);
    expect(menu.entries.every(meal => meal.dishes.length > 0)).toBe(true);
    expect(menu.entries[0].time).toBe(day === 2 || day === 3 ? '7:30 AM – 9:30 AM' : '7:00 AM – 9:00 AM');
  });

  it.each([
    [1, '06:59', 'Breakfast', 'Up next'],
    [1, '07:00', 'Breakfast', 'Serving now'],
    [1, '09:00', 'Lunch', 'Up next'],
    [2, '07:00', 'Breakfast', 'Up next'],
    [3, '07:30', 'Breakfast', 'Serving now'],
    [3, '09:29', 'Breakfast', 'Serving now'],
    [3, '09:30', 'Lunch', 'Up next'],
    [4, '12:00', 'Lunch', 'Serving now'],
    [4, '14:30', 'Snacks', 'Up next'],
    [4, '16:30', 'Snacks', 'Serving now'],
    [4, '17:45', 'Dinner', 'Up next'],
    [4, '19:00', 'Dinner', 'Serving now'],
    [4, '21:44', 'Dinner', 'Serving now'],
  ] as const)('marks the right meal on day %i at %s IST', (day, time, name, status) => {
    const menu = todaysMenu(ist(day, time));
    expect(menu.featured).toMatchObject({ name, status });
    expect(menu.entries.filter(meal => meal.status)).toHaveLength(1);
  });

  it('leaves all four meals in place after closing until IST midnight', () => {
    const menu = todaysMenu(ist(1, '21:45'));
    expect(menu.featured).toBeUndefined();
    expect(menu.entries[2].dishes).toContain('Bombay Bhel');
    expect(nextMenuChange(ist(1, '23:59:59.900'))).toBe(100);
  });

  it('rolls over to Saturday, resumes, and cleans up pending updates', () => {
    jest.useFakeTimers({ now: ist(1, '23:59:59') });
    const listener = jest.fn();
    try {
      const watcher = watchMenu(listener);
      expect(listener).toHaveBeenLastCalledWith(expect.objectContaining({ day: 'Friday' }));
      jest.advanceTimersByTime(1000);
      expect(listener).toHaveBeenLastCalledWith(expect.objectContaining({ day: 'Saturday' }));
      jest.setSystemTime(ist(3, '12:35'));
      watcher.refresh();
      expect(listener).toHaveBeenLastCalledWith(expect.objectContaining({ day: 'Sunday' }));
      watcher.stop();
      expect(jest.getTimerCount()).toBe(0);
    } finally {
      jest.useRealTimers();
    }
  });
});
