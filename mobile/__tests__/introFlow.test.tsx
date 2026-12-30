import { act } from 'react';
import { AccessibilityInfo } from 'react-native';
import { createRoot } from 'test-renderer';
import RootLayout from '../src/app/_layout';

let mockAccount = false;
let mockPath = '/';

jest.mock('expo-router', () => ({
  usePathname: () => mockPath,
  Stack: Object.assign(() => null, { Screen: () => null, Protected: () => null }),
}));
jest.mock('@/portal/client', () => ({
  session: { state: { get: () => (mockAccount ? mockSignedIn : mockGuest), subscribe: () => () => {} } },
}));
const mockGuest = { account: null };
const mockSignedIn = { account: {} };
jest.mock('@expo-google-fonts/poppins', () => ({ useFonts: () => [true] }));
jest.mock('@/storage/preferences', () => ({ usePreferences: () => ({ theme: 'dark' }) }));
jest.mock('@/shared/lib/analytics', () => ({ startAnalytics: jest.fn(), trackScreen: jest.fn() }));
jest.mock('@/shared/ui/toast', () => ({ ToastHost: () => null }));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 32, bottom: 16, left: 0, right: 0 }),
}));

describe('cold start', () => {
  let root: ReturnType<typeof createRoot>;
  const overlays = () => root.container.queryAll(n => n.props.accessibilityLabel === 'Skip Student Portal intro');
  beforeEach(() => {
    mockAccount = false;
    mockPath = '/';
    jest.useFakeTimers();
    jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(false);
    root = createRoot();
  });
  afterEach(async () => {
    await act(async () => root.unmount());
    jest.restoreAllMocks();
    jest.useRealTimers();
  });

  it('skips the intro for a signed-in student and keeps it off after logout', async () => {
    mockAccount = true;
    await act(async () => root.render(<RootLayout />));
    expect(overlays()).toHaveLength(0);
    mockAccount = false;
    mockPath = '/login';
    await act(async () => root.render(<RootLayout />));
    expect(overlays()).toHaveLength(0);
  });

  it('does not cover a direct link', async () => {
    mockPath = '/privacy';
    await act(async () => root.render(<RootLayout />));
    expect(overlays()).toHaveLength(0);
  });

  it('can be skipped once on the way from entry to login', async () => {
    await act(async () => root.render(<RootLayout />));
    expect(overlays()).toHaveLength(1);
    mockPath = '/login';
    await act(async () => root.render(<RootLayout />));
    expect(overlays()).toHaveLength(1);
    const target = overlays()[0];
    await act(async () => target.props.onClick({ nativeEvent: {}, currentTarget: 1, target: 1 }));
    expect(overlays()).toHaveLength(0);
    await act(async () => jest.advanceTimersByTime(3000));
    expect(overlays()).toHaveLength(0);
  });
});
