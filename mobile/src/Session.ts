import { useEffect, useRef, useState } from 'react';
import { App } from '@capacitor/app';
import { SystemBars, SystemBarsStyle } from '@capacitor/core';
import { initial, synchronize, earlier, expired, needed, type Student, type Section } from './academics';
import { portal, read, save, saved, native, cancelAlerts, setAlerts } from './device';
import { sample } from './sample';

export type Tab = 'Home' | 'Attendance' | 'Timetable' | 'Marks' | 'Profile';
const visible: Record<Tab, Section[]> = {
  Home: initial,
  Attendance: ['attendance', 'today', 'hourly'],
  Timetable: ['schedule'],
  Marks: ['marks', 'results', 'schedule', 'past'],
  Profile: [],
};
export function useSession() {
  const [tab, setTab] = useState<Tab>('Home');
  const [data, setData] = useState<Student | null>(null);
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [demo, setDemo] = useState(false);
  const [message, say] = useState('');
  const [auth, setAuth] = useState(false);
  const [now, setNow] = useState(() => new Date());
  const running = useRef(false);
  const retryAfter = useRef(0);
  useEffect(() => {
    if (native) void SystemBars.setStyle({ style: SystemBarsStyle.Light }).catch(() => {});
    saved()
      .then(setData)
      .catch(() => say('Could not open the saved records. Sign in again.'))
      .finally(() => setReady(true));
    const clock = setInterval(() => setNow(new Date()), 30000);
    const focus = () => setNow(new Date());
    document.addEventListener('visibilitychange', focus);
    return () => {
      clearInterval(clock);
      document.removeEventListener('visibilitychange', focus);
    };
  }, []);
  useEffect(() => {
    window.scrollTo(0, 0);
    if (!native) return;
    const listener = App.addListener('backButton', () => {
      if (tab !== 'Home') setTab('Home');
      else void App.minimizeApp();
    });
    return () => {
      void listener.then((l) => l.remove());
    };
  }, [tab]);
  async function guard(task: () => Promise<void>) {
    if (running.current) return;
    running.current = true;
    setBusy(true);
    say('');
    try {
      await task();
    } catch (e) {
      retryAfter.current = Date.now() + 120000;
      if (expired(e)) {
        setAuth(true);
        say(
          data
            ? 'Session ended or account changed. Sign in with the same account, or sign out to switch.'
            : 'Finish signing in on the SRM page, then tap Done.',
        );
      } else
        say(
          data
            ? 'Could not update from SRM. Showing saved records.'
            : 'Unable to load your SRM profile. Check your connection and try again.',
        );
    } finally {
      setBusy(false);
      running.current = false;
    }
  }
  async function persist(student: Student) {
    setData(student);
    try {
      await save(student);
    } catch {
      say('Records loaded. Could not save an offline copy.');
    }
  }
  async function fetchReports(keys: Section[]) {
    const { next, failed } = await synchronize(read, data, keys);
    setAuth(false);
    if (failed.length) {
      say('Could not update ' + failed.join(', ') + '. Last available records are shown.');
      retryAfter.current = Date.now() + 120000;
    } else retryAfter.current = 0;
    if (next.reminders && keys.includes('schedule') && !failed.includes('schedule')) {
      try {
        await setAlerts(next, true);
      } catch {
        next.reminders = false;
        say('Could not renew reminders. Check notification settings.');
      }
    } else if (data?.reminders && !next.reminders) await cancelAlerts().catch(() => {});
    await persist(next);
  }
  useEffect(() => {
    if (!data || demo || auth || document.hidden || busy || !native || Date.now() < retryAfter.current)
      return;
    const keys = needed(data, visible[tab], Date.now());
    if (keys.length) void guard(() => fetchReports(keys));
  }, [tab, now, data, demo, auth, busy]);
  const open = (login = true) =>
    guard(async () => {
      if (!native) {
        say('SRM sign-in is available in the Android and iOS apps. Try the demo here.');
        return;
      }
      const { done } = await portal.open({ login });
      if (done) await fetchReports([...new Set([...initial, ...visible[tab]])]);
    });
  const refresh = () => guard(() => fetchReports([...new Set([...initial, ...visible[tab]])]));
  const signOut = () =>
    guard(async () => {
      if (!demo) {
        try {
          await cancelAlerts();
        } catch {
          /* Notification permission may be off. */
        }
        try {
          await portal.clear();
        } catch {
          say('Could not clear records. Please retry.');
          return;
        }
      }
      setData(null);
      setTab('Home');
      setDemo(false);
      setAuth(false);
      retryAfter.current = 0;
    });
  const preview = () => {
    setDemo(true);
    setData(sample());
    setTab('Home');
    say('');
    setAuth(false);
  };
  const alerts = () =>
    guard(async () => {
      if (!data || demo) return;
      try {
        await setAlerts(data, !data.reminders, true);
        await persist({ ...data, reminders: !data.reminders });
      } catch (e) {
        say(e instanceof Error ? e.message : 'Could not change class reminders.');
      }
    });
  const loadPast = (id: string) =>
    guard(async () => {
      if (!data || demo) return;
      const { next } = await synchronize(read, data, []);
      const rows = await earlier(read, id);
      await persist({ ...next, archive: { ...next.archive, [id]: rows } });
    });
  return {
    data,
    tab,
    setTab,
    now,
    demo,
    ready,
    busy,
    message,
    auth,
    say,
    signOut,
    preview,
    open,
    refresh,
    alerts,
    loadPast,
  };
}
export type Session = ReturnType<typeof useSession>;
