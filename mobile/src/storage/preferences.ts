import { createStore, useStore } from '@/shared/lib/store';
import { setDarkMode } from '@/shared/lib/themeState';
import { readJson, writeJson } from './files';

export type SortOrder = 'default' | 'asc' | 'desc';
export type StartPage = 'last' | 'attendance' | 'timetable' | 'submit-code';
export type AppTheme = 'light' | 'dark';

export type Navigation = 'bottom' | 'top' | 'sidebar';

export interface Preferences {
  attendanceSort: SortOrder;
  startPage: StartPage;
  lastPage: string;
  navigation: Navigation;
  navigationChosen: boolean;
  theme: AppTheme;
  attendanceAlerts: boolean;
  classroomAlerts: boolean;
  dueAlerts: boolean;
  messAlerts: boolean;
  morningBriefing: boolean;
  whatsappCodeAction: boolean;
  classDnd: boolean;
  timetableAlerts: boolean;
  biometricLock: boolean;
  shakeToCapture: boolean;
  alarmLeadMinutes: number;
}

const defaults: Preferences = {
  attendanceSort: 'default',
  startPage: 'last',
  lastPage: 'attendance',
  navigation: 'bottom',
  navigationChosen: false,
  theme: 'light',
  attendanceAlerts: true,
  classroomAlerts: true,
  dueAlerts: true,
  messAlerts: true,
  morningBriefing: true,
  whatsappCodeAction: false,
  classDnd: false,
  timetableAlerts: true,
  biometricLock: false,
  shakeToCapture: true,
  alarmLeadMinutes: 75,
};
const NAVIGATIONS: Navigation[] = ['bottom', 'top', 'sidebar'];
const THEMES: AppTheme[] = ['light', 'dark'];

function restore(): Preferences {
  const saved = { ...defaults, ...readJson<Partial<Preferences>>('document', [], 'preferences') };
  const next: Preferences = {
    ...saved,
    navigation: NAVIGATIONS.includes(saved.navigation) ? saved.navigation : defaults.navigation,
    theme: THEMES.includes(saved.theme) ? saved.theme : defaults.theme,
  };
  setDarkMode(next.theme === 'dark');
  return next;
}

const store = createStore<Preferences>(restore());

export function getPreferences(): Preferences {
  return store.get();
}

export function setPreferences(change: Partial<Preferences>): void {
  if (change.theme) setDarkMode(change.theme === 'dark');
  store.set(current => ({ ...current, ...change }));
  void writeJson('document', [], 'preferences', store.get());
}

export function usePreferences(): Preferences {
  return useStore(store);
}