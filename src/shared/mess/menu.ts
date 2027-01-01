import { campusTime, clock, IST_OFFSET } from '../campus/time';
import south from './south.json';

export const meals = ['Breakfast', 'Lunch', 'Snacks', 'Dinner'] as const;
export type Meal = typeof meals[number];

function hours(weekend: boolean): Record<Meal, [number, number]> {
  return {
    Breakfast: weekend ? [7 * 60 + 30, 9 * 60 + 30] : [7 * 60, 9 * 60],
    Lunch: [12 * 60, 14 * 60 + 30],
    Snacks: [16 * 60 + 30, 17 * 60 + 45],
    Dinner: [19 * 60, 21 * 60 + 45],
  };
}

export function todaysMenu(now: number) {
  const { day, date, minutes, weekend } = campusTime(now);
  const times = hours(weekend);
  const current = meals.find(name => minutes < times[name][1]);
  const serving = current !== undefined && minutes >= times[current][0];
  const entries = meals.map(name => {
    const [start, end] = times[name];
    return {
      name,
      time: `${clock(start)} – ${clock(end)}`,
      dishes: south[day][name],
      status: name === current ? (serving ? 'Serving now' : 'Up next') : null,
    };
  });
  return {
    day,
    date,
    entries,
    featured: entries.find(meal => meal.status !== null),
  };
}

export type TodayMenu = ReturnType<typeof todaysMenu>;

// Only wake for the next serving boundary or campus midnight.
export function nextMenuChange(now: number): number {
  const campus = new Date(now + IST_OFFSET);
  const day = campus.getUTCDay();
  const elapsed = now + IST_OFFSET - Date.UTC(campus.getUTCFullYear(), campus.getUTCMonth(), campus.getUTCDate());
  const boundaries = Object.values(hours(day === 0 || day === 6)).flat();
  const next = boundaries.find(minute => minute * 60_000 > elapsed) ?? 24 * 60;
  return next * 60_000 - elapsed;
}

export function watchMenu(onMenu: (menu: TodayMenu) => void) {
  let timer: ReturnType<typeof setTimeout>;
  function refresh() {
    clearTimeout(timer);
    const now = Date.now();
    onMenu(todaysMenu(now));
    timer = setTimeout(refresh, nextMenuChange(now));
  }
  refresh();
  return { refresh, stop: () => clearTimeout(timer) };
}
