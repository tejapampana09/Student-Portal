import { useState } from 'react';
import { Linking, ScrollView, Switch, TouchableOpacity, View } from 'react-native';
import { useRouter } from 'expo-router';
import * as LocalAuthentication from 'expo-local-authentication';
import { getPermissionsAsync, requestPermissionsAsync } from 'expo-notifications';
import { AccountsDialog, PasswordDialog } from '@/features/account';
import { getHolidayForDate } from '@/features/calendar';
import {
  cancelDueDateReminders,
  getConnectedGoogleProfile,
  loadClassroomCache,
  registerBackgroundClassroomTask,
  unregisterBackgroundClassroomTask,
} from '@/features/google';
import { cancelMorningBriefing, syncMorningBriefing } from '@/features/home';
import { cancelMessReminders, syncMessReminders } from '@/features/mess';
import { buildWidgetSnapshot } from '@/features/navigation';
import { cancelClassReminders, getRemindersEnabled, saveRemindersEnabled, syncClassReminders } from '@/features/profile';
import { clearClassDndWindows, hasDndPermission, openDndSettings, planTomorrowAlarm, syncClassDndSchedule } from '@/features/timetable';
import { checkForAppUpdate, getInstalledVersionLabel, UpdatePromptModal, type RemoteAppUpdate } from '@/features/updates';
import { session } from '@/portal/client';
import { toPortalError } from '@/portal/http/errors';
import { clearHistory } from '@/records/history';
import { clearRecords, useRecord } from '@/records/records';
import { APP_NAME, APP_VERSION, SUPPORT_EMAIL } from '@/shared/config/app';
import { pushWidgetSnapshot } from '@/shared/lib/homeWidget';
import { hasCodeListenerPermission, openCodeListenerSettings, setAndroidAlarm, setCodeListenerEnabled } from '@/shared/lib/quickTools';
import { createStyles } from '@/shared/lib/scale';
import { useStore } from '@/shared/lib/store';
import { Chips } from '@/shared/ui/Chips';
import { Dialog } from '@/shared/ui/Dialog';
import { Text } from '@/shared/ui/Text';
import { AlarmClock, Bell, BellRing, CalendarClock, ChevronRight, Download, Fingerprint, GraduationCap, LogOut, MessageCircleCode, RefreshCw, ShieldAlert, Smartphone, Sun, Trash2, User, Utensils, VolumeX } from '@/shared/ui/icons';
import { toast } from '@/shared/ui/toast';
import { useChromePadding } from '@/shared/ui/theme';
import { setPreferences, usePreferences, type StartPage } from '@/storage/preferences';
import { getSavedAccounts, removeAccount, sameAccount, type SavedAccount } from '@/storage/vault';

type Question = { title: string; message: string; action: string; run: () => void };

const START_PAGES: { value: StartPage; label: string }[] = [
  { value: 'last', label: 'Last opened' },
  { value: 'attendance', label: 'Attendance' },
  { value: 'timetable', label: 'Timetable' },
  { value: 'submit-code', label: 'Capture' },
];

const ALARM_LEADS: { value: string; label: string }[] = [
  { value: '60', label: '60 min' },
  { value: '75', label: '75 min' },
  { value: '90', label: '90 min' },
];

function openLink(url: string): void {
  Linking.openURL(url).catch(() => toast.error('No app on this phone can open that link.'));
}

export function SettingsScreen() {
  const router = useRouter();
  const chrome = useChromePadding();
  const { account } = useStore(session.state);
  const { startPage, attendanceAlerts, classroomAlerts, dueAlerts, messAlerts, morningBriefing, whatsappCodeAction, classDnd, timetableAlerts, biometricLock, shakeToCapture, alarmLeadMinutes } = usePreferences();
  const { value: schedule } = useRecord('schedule');
  const { value: attendance } = useRecord('attendance');
  const alarmPlan = planTomorrowAlarm(schedule, alarmLeadMinutes);
  const [accounts, setAccounts] = useState<SavedAccount[]>(getSavedAccounts);
  const [question, setQuestion] = useState<Question | null>(null);
  const [accountsOpen, setAccountsOpen] = useState(false);
  const [passwordOpen, setPasswordOpen] = useState(false);
  const [confirmLogout, setConfirmLogout] = useState(false);
  const [renewing, setRenewing] = useState(false);
  const [reminders, setReminders] = useState(() => getRemindersEnabled(account));
  const [togglingReminders, setTogglingReminders] = useState(false);
  const [togglingMess, setTogglingMess] = useState(false);
  const [togglingBriefing, setTogglingBriefing] = useState(false);
  const [togglingDnd, setTogglingDnd] = useState(false);
  const [togglingBiometric, setTogglingBiometric] = useState(false);
  const [checkingUpdate, setCheckingUpdate] = useState(false);
  const [availableUpdate, setAvailableUpdate] = useState<RemoteAppUpdate | null>(null);

  const checkUpdates = async () => {
    if (checkingUpdate) return;
    setCheckingUpdate(true);
    try {
      const found = await checkForAppUpdate({ ignoreSnooze: true });
      if (found) setAvailableUpdate(found);
      else toast.success(`You are on the latest build (${getInstalledVersionLabel()})!`);
    } catch {
      toast.error('Could not check for updates right now.');
    } finally {
      setCheckingUpdate(false);
    }
  };

  const toggleReminders = async (next: boolean) => {
    if (!account || togglingReminders) return;
    setTogglingReminders(true);
    try {
      if (next) {
        const count = await syncClassReminders(schedule, true);
        saveRemindersEnabled(account, true);
        setReminders(true);
        toast.success(
          count > 0
            ? `Scheduled ${count} holiday-aware reminder${count === 1 ? '' : 's'} for the next 7 days.`
            : 'Reminders enabled! Holidays & breaks are skipped automatically.'
        );
      } else {
        await cancelClassReminders();
        saveRemindersEnabled(account, false);
        setReminders(false);
        toast.info('Class reminders turned off.');
      }
    } catch (failure) {
      toast.error(failure instanceof Error ? failure.message : 'Could not update class reminders.');
    } finally {
      setTogglingReminders(false);
    }
  };

  const ensureNotificationPermission = async (): Promise<boolean> => {
    const current = await getPermissionsAsync();
    let granted = current.granted || current.status === 'granted';
    if (!granted) {
      const asked = await requestPermissionsAsync();
      granted = asked.granted || asked.status === 'granted';
    }
    if (!granted) toast.error('Allow notifications in Android settings first.');
    return granted;
  };

  const toggleAlerts = async (next: boolean) => {
    if (next) {
      if (!(await ensureNotificationPermission())) return;
      setPreferences({ attendanceAlerts: true });
      toast.success('Attendance change alerts enabled.');
    } else {
      setPreferences({ attendanceAlerts: false });
      toast.info('Attendance change alerts turned off.');
    }
  };

  const toggleClassroomAlerts = async (next: boolean) => {
    if (next) {
      if (!(await ensureNotificationPermission())) return;
      setPreferences({ classroomAlerts: true });
      void registerBackgroundClassroomTask();
      toast.success('Classroom background alerts enabled.');
    } else {
      setPreferences({ classroomAlerts: false });
      if (!dueAlerts) void unregisterBackgroundClassroomTask();
      toast.info('Classroom update alerts turned off.');
    }
  };

  const toggleDueAlerts = async (next: boolean) => {
    if (next) {
      if (!(await ensureNotificationPermission())) return;
      setPreferences({ dueAlerts: true });
      void registerBackgroundClassroomTask();
      toast.success('Upcoming assignment countdown alerts enabled (24h & 2h before).');
    } else {
      setPreferences({ dueAlerts: false });
      await cancelDueDateReminders().catch(() => {});
      if (!classroomAlerts) void unregisterBackgroundClassroomTask();
      toast.info('Assignment due-date alerts turned off.');
    }
  };

  const toggleTimetableAlerts = async (next: boolean) => {
    if (next) {
      if (!(await ensureNotificationPermission())) return;
      setPreferences({ timetableAlerts: true });
      toast.success('Timetable change alerts enabled.');
    } else {
      setPreferences({ timetableAlerts: false });
      toast.info('Timetable change alerts turned off.');
    }
  };

  const toggleClassDnd = async (next: boolean) => {
    if (togglingDnd) return;
    setTogglingDnd(true);
    try {
      if (next) {
        const granted = await hasDndPermission();
        if (!granted) {
          openDndSettings();
          toast.info('Allow Student Portal under Do Not Disturb access, then switch this ON.');
          return;
        }
        setPreferences({ classDnd: true });
        const count = await syncClassDndSchedule(schedule);
        toast.success(
          count > 0
            ? `Auto-Silent enabled for ${count} class window${count === 1 ? '' : 's'} (holidays skipped).`
            : 'Auto-Silent enabled! Sync your timetable to schedule windows.'
        );
      } else {
        await clearClassDndWindows();
        setPreferences({ classDnd: false });
        toast.info('Auto-Silent during classes turned off.');
      }
    } catch (failure) {
      toast.error(failure instanceof Error ? failure.message : 'Could not update Auto-Silent.');
    } finally {
      setTogglingDnd(false);
    }
  };

  const toggleMorningBriefing = async (next: boolean) => {
    if (togglingBriefing) return;
    setTogglingBriefing(true);
    try {
      if (next) {
        const email = getConnectedGoogleProfile()?.email ?? '';
        const courses = loadClassroomCache(email)?.courses ?? [];
        const count = await syncMorningBriefing({
          schedule,
          attendance,
          courses,
          requestPermission: true,
          force: true,
        });
        setPreferences({ morningBriefing: true });
        toast.success(
          count > 0
            ? `Scheduled ${count} 8:00 AM morning briefing${count === 1 ? '' : 's'}.`
            : 'Morning briefing enabled!'
        );
      } else {
        await cancelMorningBriefing();
        setPreferences({ morningBriefing: false });
        toast.info('Morning briefing turned off.');
      }
    } catch (failure) {
      toast.error(failure instanceof Error ? failure.message : 'Could not update morning briefing.');
    } finally {
      setTogglingBriefing(false);
    }
  };

  const toggleWhatsappCodeAction = async (next: boolean) => {
    if (next) {
      const granted = await hasCodeListenerPermission();
      if (!granted) {
        openCodeListenerSettings();
        toast.info('Enable Student Portal Code Reader in Notification Access, then switch this ON.');
        return;
      }
      if (!(await ensureNotificationPermission())) return;
      setCodeListenerEnabled(true);
      setPreferences({ whatsappCodeAction: true });
      toast.success('WhatsApp/Telegram code Submit button enabled!');
    } else {
      setCodeListenerEnabled(false);
      setPreferences({ whatsappCodeAction: false });
      toast.info('WhatsApp code notification action turned off.');
    }
  };

  const toggleMessAlerts = async (next: boolean) => {
    if (togglingMess) return;
    setTogglingMess(true);
    try {
      if (next) {
        const count = await syncMessReminders(true, true);
        setPreferences({ messAlerts: true });
        toast.success(
          count > 0
            ? `Scheduled ${count} meal-start alerts for the next 7 days.`
            : 'Mess meal alerts enabled.'
        );
      } else {
        await cancelMessReminders();
        setPreferences({ messAlerts: false });
        toast.info('Mess meal alerts turned off.');
      }
    } catch (failure) {
      toast.error(failure instanceof Error ? failure.message : 'Could not update mess alerts.');
    } finally {
      setTogglingMess(false);
    }
  };

  const toggleBiometric = async (next: boolean) => {
    if (togglingBiometric) return;
    setTogglingBiometric(true);
    try {
      const hasHw = await LocalAuthentication.hasHardwareAsync();
      const enrolled = await LocalAuthentication.isEnrolledAsync();
      if (next && (!hasHw || !enrolled)) {
        toast.error('Set up fingerprint or screen lock in Android Settings first.');
        return;
      }
      if (hasHw && enrolled) {
        const auth = await LocalAuthentication.authenticateAsync({
          promptMessage: next ? 'Enable Biometric App Lock' : 'Disable Biometric App Lock',
          cancelLabel: 'Cancel',
          disableDeviceFallback: false,
        });
        if (!auth.success) return;
      }
      setPreferences({ biometricLock: next });
      toast.success(next ? 'Biometric app lock enabled.' : 'Biometric app lock turned off.');
    } catch {
      toast.error('Could not update biometric app lock.');
    } finally {
      setTogglingBiometric(false);
    }
  };

  const refreshWidget = () => {
    const now = new Date();
    const holiday = getHolidayForDate(now);
    pushWidgetSnapshot(buildWidgetSnapshot({ schedule, attendance, holidayTitle: holiday?.title ?? null, now }));
    toast.success('Widget updated! Long-press Home Screen → Widgets → Student Portal.');
  };

  const syncSmartAlarm = async () => {
    if (!alarmPlan.needed || alarmPlan.hour === undefined || alarmPlan.minute === undefined) {
      toast.info(alarmPlan.reason);
      return;
    }
    try {
      await setAndroidAlarm({
        hour: alarmPlan.hour,
        minute: alarmPlan.minute,
        message: `SRMAP ${alarmPlan.firstClassName ?? 'Class'} (${alarmPlan.firstClassTime ?? ''})`,
      });
      toast.success(`Android Clock opened for ${alarmPlan.alarmLabel}!`);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Could not open Android Clock.');
    }
  };

  const relogin = async () => {
    setRenewing(true);
    try {
      await session.renew();
      toast.success('You are signed in again.');
    } catch (failure) {
      const known = toPortalError(failure);
      if (known.kind === 'credentials') setPasswordOpen(true);
      else if (known.kind !== 'cancelled') toast.error(known.message);
    } finally {
      setRenewing(false);
    }
  };

  const forget = (username: string) => {
    setAccounts(removeAccount(username));
    clearRecords(username);
    clearHistory(username);
    if (account && sameAccount(username, account)) session.signOut();
  };

  const clearSaved = () => {
    if (!account) return;
    clearRecords(account);
    clearHistory(account);
    toast.success('Saved data cleared. It downloads again when you open a page.');
  };

  const links = [
    { label: 'Privacy policy', open: () => router.push('/privacy') },
    { label: 'Terms of service', open: () => router.push('/terms') },
    { label: 'Report a problem by email', open: () => openLink(`mailto:${SUPPORT_EMAIL}?subject=${encodeURIComponent(`${APP_NAME} ${APP_VERSION}`)}`) }
  ];

  return (
    <ScrollView contentContainerStyle={[styles.content, chrome]}>
      <View style={styles.headerBlock}>
        <Text style={styles.pageTitle}>Settings</Text>
        <Text style={styles.pageSubtitle}>{APP_NAME} {APP_VERSION}</Text>
      </View>

      <Text style={styles.sectionTitle}>On this device</Text>
      <View style={styles.cardFlush}>
        <View style={[styles.actionRow, styles.divider]}>
          <Bell size={18} color="#2563EB" />
          <View style={styles.actionTextWrap}>
            <Text style={styles.actionTitle}>Class reminders</Text>
            <Text style={styles.actionSub}>Holiday-aware · 10 min before class</Text>
          </View>
          <Switch
            value={reminders}
            onValueChange={value => void toggleReminders(value)}
            disabled={togglingReminders}
            trackColor={{ false: '#CBD5E1', true: '#2563EB' }}
            thumbColor="#FFFFFF"
            accessibilityLabel="Class reminders"
          />
        </View>
        <View style={[styles.actionRow, styles.divider]}>
          <ShieldAlert size={18} color="#D97706" />
          <View style={styles.actionTextWrap}>
            <Text style={styles.actionTitle}>Attendance change alerts</Text>
            <Text style={styles.actionSub}>Notify when absent is marked or below 75%</Text>
          </View>
          <Switch
            value={attendanceAlerts}
            onValueChange={value => void toggleAlerts(value)}
            trackColor={{ false: '#CBD5E1', true: '#2563EB' }}
            thumbColor="#FFFFFF"
            accessibilityLabel="Attendance change alerts"
          />
        </View>
        <View style={[styles.actionRow, styles.divider]}>
          <GraduationCap size={18} color="#2563EB" />
          <View style={styles.actionTextWrap}>
            <Text style={styles.actionTitle}>Classroom update alerts</Text>
            <Text style={styles.actionSub}>Background sync · New posts, tasks & docs</Text>
          </View>
          <Switch
            value={classroomAlerts}
            onValueChange={value => void toggleClassroomAlerts(value)}
            trackColor={{ false: '#CBD5E1', true: '#2563EB' }}
            thumbColor="#FFFFFF"
            accessibilityLabel="Classroom update alerts"
          />
        </View>
        <View style={[styles.actionRow, styles.divider]}>
          <CalendarClock size={18} color="#0891B2" />
          <View style={styles.actionTextWrap}>
            <Text style={styles.actionTitle}>Assignment due-date alerts</Text>
            <Text style={styles.actionSub}>Upcoming only · 24h & 2h before deadline</Text>
          </View>
          <Switch
            value={dueAlerts}
            onValueChange={value => void toggleDueAlerts(value)}
            trackColor={{ false: '#CBD5E1', true: '#2563EB' }}
            thumbColor="#FFFFFF"
            accessibilityLabel="Assignment due-date alerts"
          />
        </View>
        <View style={[styles.actionRow, styles.divider]}>
          <BellRing size={18} color="#D97706" />
          <View style={styles.actionTextWrap}>
            <Text style={styles.actionTitle}>Timetable change alerts</Text>
            <Text style={styles.actionSub}>Notify when room, subject, or slot changes</Text>
          </View>
          <Switch
            value={timetableAlerts}
            onValueChange={value => void toggleTimetableAlerts(value)}
            trackColor={{ false: '#CBD5E1', true: '#2563EB' }}
            thumbColor="#FFFFFF"
            accessibilityLabel="Timetable change alerts"
          />
        </View>
        <View style={[styles.actionRow, styles.divider]}>
          <VolumeX size={18} color="#7C3AED" />
          <View style={styles.actionTextWrap}>
            <Text style={styles.actionTitle}>Auto-Silent during classes</Text>
            <Text style={styles.actionSub}>Android DND during class slots (skips holidays)</Text>
          </View>
          <Switch
            value={classDnd}
            onValueChange={value => void toggleClassDnd(value)}
            disabled={togglingDnd}
            trackColor={{ false: '#CBD5E1', true: '#2563EB' }}
            thumbColor="#FFFFFF"
            accessibilityLabel="Auto-Silent during classes"
          />
        </View>
        <View style={[styles.actionRow, styles.divider]}>
          <Utensils size={18} color="#059669" />
          <View style={styles.actionTextWrap}>
            <Text style={styles.actionTitle}>Mess meal alerts</Text>
            <Text style={styles.actionSub}>South Mess · Notify when each meal starts</Text>
          </View>
          <Switch
            value={messAlerts}
            onValueChange={value => void toggleMessAlerts(value)}
            disabled={togglingMess}
            trackColor={{ false: '#CBD5E1', true: '#2563EB' }}
            thumbColor="#FFFFFF"
            accessibilityLabel="Mess meal alerts"
          />
        </View>
        <View style={[styles.actionRow, styles.divider]}>
          <Sun size={18} color="#F59E0B" />
          <View style={styles.actionTextWrap}>
            <Text style={styles.actionTitle}>Morning briefing (8:00 AM)</Text>
            <Text style={styles.actionSub}>Classes, room, breakfast, dues & low attendance</Text>
          </View>
          <Switch
            value={morningBriefing}
            onValueChange={value => void toggleMorningBriefing(value)}
            disabled={togglingBriefing}
            trackColor={{ false: '#CBD5E1', true: '#2563EB' }}
            thumbColor="#FFFFFF"
            accessibilityLabel="Morning briefing"
          />
        </View>
        <View style={[styles.actionRow, styles.divider]}>
          <MessageCircleCode size={18} color="#16A34A" />
          <View style={styles.actionTextWrap}>
            <Text style={styles.actionTitle}>WhatsApp code action</Text>
            <Text style={styles.actionSub}>Show Submit button on WhatsApp/Telegram codes</Text>
          </View>
          <Switch
            value={whatsappCodeAction}
            onValueChange={value => void toggleWhatsappCodeAction(value)}
            trackColor={{ false: '#CBD5E1', true: '#2563EB' }}
            thumbColor="#FFFFFF"
            accessibilityLabel="WhatsApp code action"
          />
        </View>
        <View style={[styles.actionRow, styles.divider]}>
          <Fingerprint size={18} color="#059669" />
          <View style={styles.actionTextWrap}>
            <Text style={styles.actionTitle}>Biometric app lock</Text>
            <Text style={styles.actionSub}>Fingerprint or screen lock on open</Text>
          </View>
          <Switch
            value={biometricLock}
            onValueChange={value => void toggleBiometric(value)}
            disabled={togglingBiometric}
            trackColor={{ false: '#CBD5E1', true: '#2563EB' }}
            thumbColor="#FFFFFF"
            accessibilityLabel="Biometric app lock"
          />
        </View>
        <View style={[styles.actionRow, styles.divider]}>
          <Smartphone size={18} color="#7C3AED" />
          <View style={styles.actionTextWrap}>
            <Text style={styles.actionTitle}>Shake-to-Capture</Text>
            <Text style={styles.actionSub}>Shake twice inside app to open Capture + keyboard</Text>
          </View>
          <Switch
            value={shakeToCapture}
            onValueChange={value => {
              setPreferences({ shakeToCapture: value });
              toast.info(value ? 'Shake-to-Capture on inside the app.' : 'Shake-to-Capture turned off.');
            }}
            trackColor={{ false: '#CBD5E1', true: '#2563EB' }}
            thumbColor="#FFFFFF"
            accessibilityLabel="Shake-to-Capture"
          />
        </View>
        <TouchableOpacity
          style={[styles.actionRow, styles.divider]}
          onPress={() => toast.info('Pull down Android Quick Settings → Edit → drag "Mark Attendance" into your tiles.')}
          accessibilityRole="button"
        >
          <Fingerprint size={18} color="#0EA5E9" />
          <View style={styles.actionTextWrap}>
            <Text style={styles.actionTitle}>Quick Settings tile</Text>
            <Text style={styles.actionSub}>Pull-down shade → Edit → Mark Attendance</Text>
          </View>
          <ChevronRight size={17} color="#94A3B8" />
        </TouchableOpacity>
        <TouchableOpacity style={[styles.actionRow, styles.divider]} onPress={refreshWidget} accessibilityRole="button">
          <RefreshCw size={18} color="#2563EB" />
          <View style={styles.actionTextWrap}>
            <Text style={styles.actionTitle}>Home screen widget</Text>
            <Text style={styles.actionSub}>Tap to sync · Long-press Home → Widgets</Text>
          </View>
          <ChevronRight size={17} color="#94A3B8" />
        </TouchableOpacity>
        <TouchableOpacity style={[styles.actionRow, styles.divider]} onPress={() => void checkUpdates()} disabled={checkingUpdate} accessibilityRole="button">
          <Download size={18} color="#059669" />
          <View style={styles.actionTextWrap}>
            <Text style={styles.actionTitle}>{checkingUpdate ? 'Checking updates…' : 'Check for updates'}</Text>
            <Text style={styles.actionSub}>{getInstalledVersionLabel()} · In-app APK updater</Text>
          </View>
          <ChevronRight size={17} color="#94A3B8" />
        </TouchableOpacity>
        <TouchableOpacity style={[styles.actionRow, styles.divider]} onPress={relogin} disabled={renewing} accessibilityRole="button">
          <RefreshCw size={18} color="#2563EB" />
          <Text style={styles.actionText}>{renewing ? 'Connecting…' : 'Reconnect session'}</Text>
          <ChevronRight size={17} color="#94A3B8" />
        </TouchableOpacity>
        <TouchableOpacity style={styles.actionRow} onPress={() => setAccountsOpen(true)} accessibilityRole="button">
          <User size={18} color="#2563EB" />
          <Text style={styles.actionText}>Switch account</Text>
          <ChevronRight size={17} color="#94A3B8" />
        </TouchableOpacity>
      </View>

      <View style={styles.card}>
        <View style={styles.alarmHeader}>
          <AlarmClock size={18} color="#2563EB" />
          <Text style={styles.title}>Smart Alarm Sync</Text>
        </View>
        <Text style={styles.text}>
          {alarmPlan.needed
            ? `Tomorrow (${alarmPlan.dayLabel}): Set alarm for ${alarmPlan.alarmLabel}. ${alarmPlan.reason}`
            : alarmPlan.reason}
        </Text>
        <Chips
          options={ALARM_LEADS}
          selected={String(alarmLeadMinutes)}
          onSelect={value => setPreferences({ alarmLeadMinutes: Number(value) })}
        />
        <TouchableOpacity style={styles.button} onPress={() => void syncSmartAlarm()} accessibilityRole="button">
          <Text style={styles.buttonText}>
            {alarmPlan.needed ? `Sync ${alarmPlan.alarmLabel} to Android Clock` : 'Check Tomorrow’s Alarm'}
          </Text>
        </TouchableOpacity>
      </View>

      <View style={styles.card}>
        <Text style={styles.title}>Open the app on</Text>
        <Chips options={START_PAGES} selected={startPage} onSelect={value => setPreferences({ startPage: value })} />
      </View>

      <View style={styles.card}>
        <Text style={styles.title}>Saved accounts</Text>
        {accounts.map(({ username, studentName }) => (
          <View key={username} style={styles.line}>
            <View style={styles.names}>
              <Text style={styles.account}>{username}</Text>
              {studentName ? <Text style={styles.text}>{studentName}</Text> : null}
            </View>
            <TouchableOpacity onPress={() => setQuestion({ title: `Remove ${username}?`, message: 'Its password, saved pages and attendance history are deleted from this phone.', action: 'Remove', run: () => forget(username) })} hitSlop={8} accessibilityLabel={`Remove ${username}`}>
              <Trash2 size={18} color="#DC2626" />
            </TouchableOpacity>
          </View>
        ))}
        <TouchableOpacity style={styles.button} onPress={() => setQuestion({ title: 'Clear saved data?', message: 'Saved pages and the attendance history for this account are deleted. You stay signed in.', action: 'Clear', run: clearSaved })} accessibilityRole="button">
          <Text style={styles.buttonText}>Clear saved data for this account</Text>
        </TouchableOpacity>
      </View>

      <View style={styles.cardFlush}>
        {links.map(({ label, open }, idx) => (
          <TouchableOpacity key={label} style={[styles.link, idx < links.length - 1 && styles.divider]} onPress={open} accessibilityRole="link">
            <Text style={styles.linkText}>{label}</Text>
            <ChevronRight size={17} color="#94A3B8" />
          </TouchableOpacity>
        ))}
      </View>

      <TouchableOpacity style={styles.signOut} onPress={() => setConfirmLogout(true)} accessibilityRole="button">
        <LogOut size={18} color="#DC2626" />
        <Text style={styles.signOutText}>Sign out</Text>
      </TouchableOpacity>

      <AccountsDialog visible={accountsOpen} onClose={() => setAccountsOpen(false)} />
      <PasswordDialog account={account ?? ''} visible={passwordOpen} onClose={() => setPasswordOpen(false)} />
      <Dialog
        visible={confirmLogout}
        title="Sign out?"
        message="Your account stays in the saved accounts list on this device."
        onClose={() => setConfirmLogout(false)}
        cancelLabel="Cancel"
        confirmLabel="Sign out"
        onConfirm={() => {
          setConfirmLogout(false);
          void cancelClassReminders().catch(() => {});
          session.signOut();
        }}
      />
      <Dialog visible={!!question} title={question?.title ?? ''} message={question?.message} onClose={() => setQuestion(null)} cancelLabel="Cancel" confirmLabel={question?.action} onConfirm={() => { question?.run(); setQuestion(null); }} />
      <UpdatePromptModal update={availableUpdate} onClose={() => setAvailableUpdate(null)} />
    </ScrollView>
  );
}

const styles = createStyles({
  content: { paddingHorizontal: 16, gap: 13 },
  headerBlock: { gap: 2 },
  pageTitle: { fontSize: 22, fontWeight: '700', color: '#0F172A', letterSpacing: -0.5, lineHeight: 28 },
  pageSubtitle: { fontSize: 12, color: '#64748B', fontWeight: '400' },
  sectionTitle: { fontSize: 14, fontWeight: '700', color: '#0F172A', marginTop: 2, marginBottom: -4 },
  card: { backgroundColor: '#FFFFFF', borderRadius: 18, borderWidth: 1, borderColor: '#E2E8F0', padding: 16, gap: 12 },
  cardFlush: { backgroundColor: '#FFFFFF', borderRadius: 18, borderWidth: 1, borderColor: '#E2E8F0', paddingHorizontal: 16 },
  divider: { borderBottomWidth: 1, borderBottomColor: '#F1F5F9' },
  actionRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 14 },
  actionTextWrap: { flex: 1 },
  actionTitle: { fontSize: 13.5, fontWeight: '600', color: '#0F172A' },
  actionText: { flex: 1, fontSize: 13.5, fontWeight: '600', color: '#0F172A' },
  actionSub: { fontSize: 11, fontWeight: '400', color: '#64748B', marginTop: 1 },
  line: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  names: { flex: 1 },
  alarmHeader: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  title: { fontSize: 14, fontWeight: '700', color: '#0F172A' },
  text: { fontSize: 12, color: '#64748B', lineHeight: 17, marginTop: 2 },
  account: { fontSize: 13, fontFamily: 'monospace', fontWeight: '600', color: '#0F172A' },
  button: { height: 42, borderRadius: 12, backgroundColor: '#EFF6FF', borderWidth: 1, borderColor: '#DBEAFE', alignItems: 'center', justifyContent: 'center' },
  buttonText: { fontSize: 12.5, fontWeight: '600', color: '#2563EB' },
  link: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 14 },
  linkText: { flexShrink: 1, fontSize: 13.5, fontWeight: '600', color: '#0F172A' },
  signOut: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, paddingVertical: 14, borderRadius: 16, backgroundColor: '#FEF2F2', borderWidth: 1, borderColor: '#FECACA', marginTop: 2 },
  signOutText: { fontSize: 13.5, fontWeight: '700', color: '#DC2626' },
});