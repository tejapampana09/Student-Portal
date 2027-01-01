import { type ComponentRef, useEffect, useMemo, useRef } from 'react';
import { View } from 'react-native';
import { BlurTargetView } from 'expo-blur';
import { usePathname, useRouter, type Href } from 'expo-router';
import { Tabs } from 'expo-router/js-tabs';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { getHolidayForDate } from '@/features/calendar';
import { session } from '@/portal/client';
import { useRecord } from '@/records/records';
import { isTab, TABS, type TabName } from '@/shared/config/tabs';
import { pushWidgetSnapshot } from '@/shared/lib/homeWidget';
import { setShakeCaptureEnabled, subscribeShakeCapture } from '@/shared/lib/quickTools';
import { createStyles } from '@/shared/lib/scale';
import { useStore } from '@/shared/lib/store';
import { BiometricGate } from '@/shared/ui/BiometricGate';
import { UI } from '@/shared/ui/theme';
import { setPreferences, usePreferences } from '@/storage/preferences';
import { BottomBar } from '../components/BottomBar';
import { DashboardHeader } from '../components/DashboardHeader';
import { SideBar } from '../components/SideBar';
import { TopBar } from '../components/TopBar';
import { buildWidgetSnapshot } from '../lib/widgetSnapshot';

const PRIMARY_TABS: TabName[] = ['home', 'submit-code', 'attendance'];

export function DashboardLayout() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const blurTargetRef = useRef<ComponentRef<typeof View> | null>(null);
  const { account } = useStore(session.state);
  const { navigation, theme, biometricLock, shakeToCapture } = usePreferences();
  const schedule = useRecord('schedule');
  const attendance = useRecord('attendance');
  const isDark = theme === 'dark';
  const pageBg = isDark ? '#090D16' : UI.bg;
  const tabs = useMemo(
    () => (navigation === 'bottom' ? PRIMARY_TABS : [...PRIMARY_TABS, 'mess'])
      .map(name => TABS.find(tab => tab.name === name)).filter((tab): tab is (typeof TABS)[number] => !!tab),
    [navigation]
  );
  const page = usePathname().split('/').pop() ?? '';
  const active = isTab(page) ? page : null;

  useEffect(() => {
    if (active) setPreferences({ lastPage: active });
  }, [active]);

  // Foreground-only accelerometer listener: double shake jumps straight to Capture with keyboard open.
  useEffect(() => {
    setShakeCaptureEnabled(shakeToCapture);
    if (!shakeToCapture) return () => setShakeCaptureEnabled(false);
    const unsubscribe = subscribeShakeCapture(() => {
      router.navigate({ pathname: '/submit-code', params: { autofocus: String(Date.now()) } } as Href);
    });
    return () => {
      unsubscribe();
      setShakeCaptureEnabled(false);
    };
  }, [router, shakeToCapture]);

  // Keep Android home screen widget fresh whenever attendance or timetable updates.
  useEffect(() => {
    const sync = () => {
      const now = new Date();
      const holiday = getHolidayForDate(now);
      pushWidgetSnapshot(buildWidgetSnapshot({
        schedule: schedule.value,
        attendance: attendance.value,
        holidayTitle: holiday?.title ?? null,
        now,
      }));
    };
    sync();
    const timer = setInterval(sync, 10 * 60_000);
    return () => clearInterval(timer);
  }, [schedule.value, attendance.value]);

  const select = (name: TabName) => router.navigate(`/${name}` as Href);

  return (
    <View style={[styles.screen, { backgroundColor: pageBg }]}>
      <BlurTargetView ref={blurTargetRef} style={styles.blurTarget}>
        <View style={[styles.body, { paddingBottom: navigation === 'bottom' ? 0 : insets.bottom }]}>
          {navigation === 'sidebar' ? <SideBar tabs={tabs} active={active} onSelect={select} /> : null}
          <View key={`${account}-${theme}`} style={styles.content}>
            <Tabs backBehavior="history" tabBar={() => null} screenOptions={{ headerShown: false, lazy: true, freezeOnBlur: true, sceneStyle: { backgroundColor: pageBg } }}>
              {TABS.map(({ name, label }) => <Tabs.Screen key={name} name={name} options={{ title: label }} />)}
            </Tabs>
          </View>
        </View>
      </BlurTargetView>
      {navigation === 'top' ? <TopBar tabs={tabs} active={active} onSelect={select} /> : null}
      <DashboardHeader key={`hdr-${theme}`} blurTarget={blurTargetRef} />
      {navigation === 'bottom' ? <BottomBar key={`dock-${theme}`} tabs={tabs} active={active} onSelect={select} blurTarget={blurTargetRef} /> : null}
      <BiometricGate enabled={biometricLock} dark={isDark} />
    </View>
  );
}

const styles = createStyles({
  screen: { flex: 1, backgroundColor: UI.bg },
  blurTarget: { flex: 1 },
  body: { flex: 1, flexDirection: 'row' },
  content: { flex: 1 },
});