import { act, type ComponentType } from 'react';
import { View } from 'react-native';
import { ExpoRoot, useIsFocused, router } from 'expo-router';
import { createRoot } from 'test-renderer';
import { session } from '@/portal/client';
import { TABS } from '@/shared/config/tabs';
import RootLayout from '../src/app/_layout';
import Index from '../src/app/index';
import PublicLayout, { unstable_settings as publicSettings } from '../src/app/(public)/_layout';
import DashboardLayout from '../src/app/(protected)/_layout';

jest.mock('@/portal/client', () => ({
  session: { state: jest.requireActual('@/shared/lib/store').createStore({ account: null }) },
}));
jest.mock('@expo-google-fonts/poppins', () => ({ useFonts: () => [true, null] }));
jest.mock('expo-splash-screen', () => ({
  preventAutoHideAsync: async () => {}, hideAsync: async () => {},
}));
jest.mock('expo-linking', () => ({
  ...jest.requireActual('expo-linking'),
  createURL: (path: string) => 'studentportal://' + path,
  resolveScheme: () => 'studentportal',
  addEventListener: () => ({ remove() {} }),
}));
jest.mock('@/features/intro/components/PortalIntro', () => ({ PortalIntro: () => null }));
jest.mock('@/features/updates', () => ({ UpdatePromptHost: () => null }));
jest.mock('@/features/google/lib/backgroundClassroomTask', () => ({}));
jest.mock('@/features/google', () => ({
  checkClassroomUpdatesSilently: jest.fn(async () => 0),
  getConnectedGoogleProfile: () => null,
  loadClassroomCache: () => null,
  registerBackgroundClassroomTask: jest.fn(async () => true),
  unregisterBackgroundClassroomTask: jest.fn(async () => undefined),
}));
jest.mock('@/features/home', () => ({ syncMorningBriefing: jest.fn(async () => 0) }));
jest.mock('@/features/mess', () => ({ syncMessReminders: jest.fn(async () => 0) }));
jest.mock('@/features/timetable', () => ({ syncClassDndSchedule: jest.fn(async () => 0) }));
jest.mock('expo-notifications', () => ({
  addNotificationResponseReceivedListener: () => ({ remove() {} }),
  getLastNotificationResponseAsync: async () => null,
}));
jest.mock('@/shared/ui/toast', () => ({ ToastHost: () => null }));
jest.mock('@/shared/lib/analytics', () => ({ startAnalytics: jest.fn(), trackScreen: jest.fn() }));
const mockPreferences = { startPage: 'last', lastPage: 'marks' };
jest.mock('@/storage/preferences', () => ({
  usePreferences: () => ({ theme: 'light', navigation: 'bottom', biometricLock: false, shakeToCapture: false, classroomAlerts: false, dueAlerts: false, messAlerts: false, morningBriefing: false, whatsappCodeAction: false, classDnd: false }),
  getPreferences: () => mockPreferences,
  setPreferences: (update: Partial<typeof mockPreferences>) => Object.assign(mockPreferences, update),
}));
jest.mock('@/features/navigation/components/BottomBar', () => ({ BottomBar: () => null }));
jest.mock('@/features/navigation/components/DashboardHeader', () => ({ DashboardHeader: () => null }));
jest.mock('@/features/navigation/components/TopBar', () => ({ TopBar: () => null }));
jest.mock('@/features/navigation/components/SideBar', () => ({ SideBar: () => null }));
jest.mock('@/shared/ui/BiometricGate', () => ({ BiometricGate: () => null }));
jest.mock('@/shared/lib/homeWidget', () => ({ pushWidgetSnapshot: jest.fn() }));
jest.mock('@/shared/lib/quickTools', () => ({
  setShakeCaptureEnabled: jest.fn(),
  subscribeShakeCapture: () => () => {},
  setAndroidAlarm: jest.fn(),
  setCodeListenerEnabled: jest.fn(),
}));
jest.mock('@/records/records', () => ({
  useRecord: () => ({ value: undefined, savedAt: 0, loading: false, error: null, refresh: async () => {} }),
}));
jest.mock('expo-blur', () => ({ BlurTargetView: jest.requireActual('react-native').View }));

const routes: Record<string, ComponentType> = {
  _layout: RootLayout,
  index: Index,
  '(public)/_layout': PublicLayout,
  '(protected)/_layout': DashboardLayout,
};
function page(name: string) {
  return function TestPage() {
    return useIsFocused() ? <View testID={name} /> : null;
  };
}
for (const name of ['login', 'forgot', 'landing']) routes['(public)/' + name] = page(name);
for (const { name } of TABS) routes['(protected)/' + name] = page(name);
for (const name of ['terms', 'privacy', 'navigation']) routes[name] = page(name);
const context = Object.assign(
  (key: string) => {
    const name = key.slice(2, -4);
    const settings = name === '(public)/_layout' ? publicSettings : undefined;
    return { default: routes[name], unstable_settings: settings };
  },
  { id: 'app', keys: () => Object.keys(routes).map(key => './' + key + '.tsx'), resolve: (s: string) => s },
);

describe('session navigation through the real router', () => {
  let root: ReturnType<typeof createRoot>;
  function setAccount(account: string | null) {
    session.state.set(previous => ({ ...previous, account }));
  }
  beforeEach(() => {
    jest.useFakeTimers();
    setAccount(null);
    Object.assign(mockPreferences, { startPage: 'last', lastPage: 'marks' });
    root = createRoot();
  });
  afterEach(async () => {
    await act(async () => root.unmount());
    jest.useRealTimers();
  });

  function expectScreen(name: string) {
    const screens = root.container.queryAll(node => !!node.props.testID);
    expect(screens.map(node => node.props.testID)).toEqual([name]);
  }

  it.each(['/', '/login'])('switches from %s without an empty route or stale back history', async location => {
    await act(async () => root.render(<ExpoRoot context={context} location={location} />));
    expectScreen('login');
    await act(async () => setAccount('student'));
    expectScreen('marks');
    expect(router.canGoBack()).toBe(false);
    await act(async () => router.navigate('/timetable'));
    expectScreen('timetable');
    await act(async () => setAccount(null));
    expectScreen('login');
    expect(router.canGoBack()).toBe(false);
    await act(async () => setAccount('student'));
    expectScreen('timetable');
    await act(async () => setAccount(null));
    expectScreen('login');
    expect(router.canGoBack()).toBe(false);
  });

  it('returns a signed-in cold start to the preferred tab and signs out cleanly', async () => {
    setAccount('student');
    await act(async () => root.render(<ExpoRoot context={context} location="/" />));
    expectScreen('marks');
    await act(async () => setAccount(null));
    expectScreen('login');
    expect(router.canGoBack()).toBe(false);
  });

  it('respects a fixed start page and a signed-in deep link', async () => {
    mockPreferences.startPage = 'attendance';
    setAccount('student');
    await act(async () => root.render(<ExpoRoot context={context} location="/marks" />));
    expectScreen('marks');
    await act(async () => setAccount(null));
    expectScreen('login');
    await act(async () => setAccount('student'));
    expectScreen('attendance');
  });
});
