import { createStore, useStore } from '@/shared/lib/store';
import { readJson, writeJson } from './files';

export type SortOrder = 'default' | 'asc' | 'desc';
export type StartPage = 'last' | 'attendance' | 'timetable' | 'submit-code';

export type Navigation = 'bottom' | 'top' | 'sidebar';

export interface Preferences {
  attendanceSort: SortOrder;
  startPage: StartPage;
  lastPage: string;
  navigation: Navigation;
  navigationChosen: boolean;
}

const defaults: Preferences = { attendanceSort: 'default', startPage: 'last', lastPage: 'attendance', navigation: 'bottom', navigationChosen: false };
const NAVIGATIONS: Navigation[] = ['bottom', 'top', 'sidebar'];

function restore(): Preferences {
  const saved = { ...defaults, ...readJson<Partial<Preferences>>('document', [], 'preferences') };
  return NAVIGATIONS.includes(saved.navigation) ? saved : { ...saved, navigation: defaults.navigation };
}

const store = createStore<Preferences>(restore());

export function getPreferences(): Preferences {
  return store.get();
}

export function setPreferences(change: Partial<Preferences>): void {
  store.set(current => ({ ...current, ...change }));
  void writeJson('document', [], 'preferences', store.get());
}

export function usePreferences(): Preferences {
  return useStore(store);
}