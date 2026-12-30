import type { Href } from 'expo-router';
import { isTab } from '@/shared/config/tabs';
import { getPreferences } from '@/storage/preferences';

export function startRoute(signedIn: boolean, savedAccounts: number): Href {
  const { startPage, lastPage, navigationChosen } = getPreferences();
  if (!signedIn && !savedAccounts) return '/landing';
  if (!navigationChosen) return '/navigation';
  if (!signedIn) return '/login';
  const target = startPage === 'last' ? lastPage : startPage;
  return `/${isTab(target) ? target : 'home'}` as Href;
}