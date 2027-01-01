import { act } from 'react';
import { createRoot } from 'test-renderer';
import { HomeScreen } from '../screens/HomeScreen';
import { MessScreen } from '@/features/mess';

// Lucide's native entry points are ESM. The tests assert the screen content.
jest.mock('@/shared/ui/icons', () => {
  const Icon = () => null;
  return {
    ArrowRight: Icon, CalendarDays: Icon, Check: Icon, ChevronRight: Icon, MapPin: Icon,
    Play: Icon, Search: Icon, Sparkles: Icon, Utensils: Icon, Moon: Icon, Soup: Icon, Sunrise: Icon, Coffee: Icon,
    CalendarClock: Icon,
  };
});
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 32, bottom: 16, left: 0, right: 0 }),
}));
jest.mock('expo-router', () => ({
  useFocusEffect: (callback: () => () => void) => jest.requireActual('react').useEffect(callback, [callback]),
  useRouter: () => ({ navigate: jest.fn() }),
}));
jest.mock('@/records/records', () => ({
  useRecord: (key: string) => ({
    value: key === 'schedule' ? {
      timetable: [{ day: 'Wednesday', subjects: ['CSE 101(A-104)'] }],
      subjects: [{ code: 'CSE 101', name: 'Data Structures' }],
    } : null,
  }),
}));
jest.mock('@/features/wrapped', () => ({
  buildWrappedStats: () => ({}),
  WrappedStoryModal: () => null,
}));
jest.mock('@/features/google', () => ({
  GmailPreview: () => null,
  UpcomingDuesCard: () => null,
}));
jest.mock('../components/GlobalSearchModal', () => ({
  GlobalSearchModal: () => null,
}));

// Allow React Native's first render to initialize on cold CI workers.
jest.setTimeout(30_000);

describe('Home and South Mess screens', () => {
  let root: ReturnType<typeof createRoot>;
  const text = () => root.container.queryAll(node => node.children.some(child => typeof child === 'string'))
    .flatMap(node => node.children.filter(child => typeof child === 'string')).join('');

  beforeEach(() => {
    jest.useFakeTimers();
    root = createRoot();
  });
  afterEach(async () => {
    await act(async () => root.unmount());
    jest.useRealTimers();
  });

  it('shows the room and changes the class state without navigating away', async () => {
    jest.setSystemTime(new Date('2027-02-10T08:59:59+05:30'));
    await act(async () => root.render(<HomeScreen />));
    expect(text()).toContain('NEXT CLASS');
    expect(text()).toContain('A-104');
    expect(text()).toContain('Data Structures');
    expect(text()).toContain('South Mess · Breakfast');
    await act(async () => jest.advanceTimersByTime(1000));
    expect(text()).toContain('IN CLASS');
    expect(text()).toContain('South Mess · Lunch');
  });

  it('replaces Friday dishes with Saturday dishes at IST midnight', async () => {
    jest.setSystemTime(new Date('2027-01-01T23:59:59+05:30'));
    await act(async () => root.render(<MessScreen />));
    expect(text()).toContain('Chicken Chettinadu');
    expect(text()).not.toContain('Aloo Paratha');
    await act(async () => jest.advanceTimersByTime(1000));
    expect(text()).not.toContain('Chicken Chettinadu');
    expect(text()).toContain('Aloo Paratha');
    expect(text()).toContain('7:30 AM – 9:30 AM');
  });
});
