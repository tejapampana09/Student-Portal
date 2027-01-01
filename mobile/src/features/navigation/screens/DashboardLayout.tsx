import { type ComponentRef, useEffect, useMemo, useRef } from 'react';
import { AppState, View } from 'react-native';
import { BlurTargetView } from 'expo-blur';
import { addNotificationResponseReceivedListener, getLastNotificationResponseAsync } from 'expo-notifications';
import { usePathname, useRouter, type Href } from 'expo-router';
import { Tabs } from 'expo-router/js-tabs';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { getHolidayForDate } from '@/features/calendar';
import {
  checkClassroomUpdatesSilently,
  getConnectedGoogleProfile,
  loadClassroomCache,
  registerBackgroundClassroomTask,
  unregisterBackgroundClassroomTask,
} from '@/features/google';
import { syncMorningBriefing } from '@/features/home';
import { syncMessReminders } from '@/features/mess';
import { syncClassDndSchedule } from '@/features/timetable';
import { session } from '@/portal/client';
import { useRecord } from '@/records/records';
import { isTab, TABS, type TabName } from '@/shared/config/tabs';
import { pushWidgetSnapshot } from '@/shared/lib/homeWidget';
import { setCodeListenerEnabled, setShakeCaptureEnabled, subscribeShakeCapture } from '@/shared/lib/quickTools';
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
  const {
    navigation,
    theme,
    biometricLock,
    shakeToCapture,
    classroomAlerts,
    dueAlerts,
    messAlerts,
    morningBriefing,
    whatsappCodeAction,
    classDnd,
  } = usePreferences();
  const schedule = useRecord('schedule');
  const attendance = useRecord('attendance');
  const subjectsRef = useRef(schedule.value?.subjects);
  const attendanceRef = useRef(attendance.value);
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
    subjectsRef.current = schedule.value?.subjects;
    attendanceRef.current = attendance.value;
  }, [schedule.value?.subjects, attendance.value]);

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

  // Mirror optional WhatsApp/Telegram notification-listener preference to native SharedPreferences.
  useEffect(() => {
    setCodeListenerEnabled(whatsappCodeAction);
  }, [whatsappCodeAction]);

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

  // Register Android WorkManager background sync task + foreground/resume checks.
  useEffect(() => {
    if (!classroomAlerts && !dueAlerts) {
      void unregisterBackgroundClassroomTask();
      return;
    }
    void registerBackgroundClassroomTask();
    const run = () => {
      void checkClassroomUpdatesSilently({
        subjects: subjectsRef.current,
        attendance: attendanceRef.current,
      });
    };
    const startTimer = setTimeout(run, 15_000);
    const interval = setInterval(run, 20 * 60_000);
    const sub = AppState.addEventListener('change', state => {
      if (state === 'active') run();
    });
    return () => {
      clearTimeout(startTimer);
      clearInterval(interval);
      sub.remove();
    };
  }, [classroomAlerts, dueAlerts]);

  // Keep the 7-day rolling South Mess start-time notifications scheduled without prompting uninvited.
  useEffect(() => {
    if (!messAlerts) return;
    const run = () => {
      void syncMessReminders(false).catch(() => {});
    };
    const startTimer = setTimeout(run, 4_000);
    const sub = AppState.addEventListener('change', state => {
      if (state === 'active') run();
    });
    return () => {
      clearTimeout(startTimer);
      sub.remove();
    };
  }, [messAlerts]);

  // Keep the 8:00 AM IST Morning Briefing rolling 7-day notifications scheduled.
  useEffect(() => {
    if (!morningBriefing) return;
    const run = () => {
      const email = getConnectedGoogleProfile()?.email ?? '';
      const courses = loadClassroomCache(email)?.courses ?? [];
      void syncMorningBriefing({
        schedule: schedule.value,
        attendance: attendance.value,
        courses,
        requestPermission: false,
      }).catch(() => {});
    };
    const startTimer = setTimeout(run, 6_000);
    const sub = AppState.addEventListener('change', state => {
      if (state === 'active') run();
    });
    return () => {
      clearTimeout(startTimer);
      sub.remove();
    };
  }, [morningBriefing, schedule.value, attendance.value]);

  // Keep holiday-aware Auto-Silent (DND) class alarms synced while enabled.
  useEffect(() => {
    if (!classDnd) return;
    const sync = () => {
      void syncClassDndSchedule(schedule.value).catch(() => {});
    };
    const t = setTimeout(sync, 3_000);
    const sub = AppState.addEventListener('change', state => {
      if (state === 'active') sync();
    });
    return () => {
      clearTimeout(t);
      sub.remove();
    };
  }, [classDnd, schedule.value]);

  // Route taps on Classroom, Mess, Timetable, and Morning Briefing notifications straight to their screens.
  useEffect(() => {
    const openFromData = (data: Record<string, unknown> | undefined) => {
      const route = data?.route;
      if (route === '/classroom' || route === '/mess' || route === '/timetable' || route === '/home') {
        router.navigate(route as Href);
      }
    };
    void getLastNotificationResponseAsync()
      .then(res => openFromData(res?.notification.request.content.data as Record<string, unknown> | undefined))
      .catch(() => {});
    const sub = addNotificationResponseReceivedListener(res => {
      openFromData(res.notification.request.content.data as Record<string, unknown> | undefined);
    });
    return () => sub.remove();
  }, [router]);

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