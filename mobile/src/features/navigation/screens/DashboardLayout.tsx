import { useEffect, useMemo } from 'react';
import { View } from 'react-native';
import { usePathname, useRouter, type Href } from 'expo-router';
import { Tabs } from 'expo-router/js-tabs';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { session } from '@/portal/client';
import { isTab, TABS, type TabName } from '@/shared/config/tabs';
import { createStyles } from '@/shared/lib/scale';
import { useStore } from '@/shared/lib/store';
import { UI } from '@/shared/ui/theme';
import { setPreferences, usePreferences } from '@/storage/preferences';
import { BottomBar } from '../components/BottomBar';
import { DashboardHeader } from '../components/DashboardHeader';
import { SideBar } from '../components/SideBar';
import { TopBar } from '../components/TopBar';

const NAV_TABS: TabName[] = [
  'home',
  'attendance',
  'timetable',
  'marks',
  'submit-code',
  'feedback',
];

const NAV_TAB_SET = new Set<TabName>(NAV_TABS);

const PARENT_TAB: Partial<Record<TabName, TabName>> = {
  hourly: 'attendance',
  history: 'attendance',
  subjects: 'timetable',
  'past-internals': 'marks',
  'semester-results': 'marks',
  cgpa: 'marks',
};

export function DashboardLayout() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { account } = useStore(session.state);
  const { navigation } = usePreferences();
  const tabs = useMemo(() => NAV_TABS.map(name => TABS.find(tab => tab.name === name)).filter((tab): tab is (typeof TABS)[number] => !!tab), []);
  const page = usePathname().split('/').pop() ?? '';
  const active = isTab(page) ? page : null;
  const navActive: TabName | null = active ? (NAV_TAB_SET.has(active) ? active : (PARENT_TAB[active] ?? null)) : null;

  useEffect(() => {
    if (active) setPreferences({ lastPage: active });
  }, [active]);

  const select = (name: TabName) => router.navigate(`/${name}` as Href);

  return (
    <View style={styles.screen}>
      <DashboardHeader />
      {navigation === 'top' ? <TopBar tabs={tabs} active={navActive} onSelect={select} /> : null}
      <View style={[styles.body, { paddingBottom: navigation === 'bottom' ? 0 : insets.bottom }]}>
        {navigation === 'sidebar' ? <SideBar tabs={tabs} active={navActive} onSelect={select} /> : null}
        <View key={account} style={styles.content}>
          <Tabs backBehavior="history" tabBar={() => null} screenOptions={{ headerShown: false, lazy: true, freezeOnBlur: true, sceneStyle: styles.scene }}>
            {TABS.map(({ name, label }) => <Tabs.Screen key={name} name={name} options={{ title: label }} />)}
          </Tabs>
        </View>
      </View>
      {navigation === 'bottom' ? <BottomBar tabs={tabs} active={navActive} onSelect={select} /> : null}
    </View>
  );
}

const styles = createStyles({
  screen: { flex: 1, backgroundColor: UI.bg },
  body: { flex: 1, flexDirection: 'row' },
  content: { flex: 1 },
  scene: { backgroundColor: UI.bg }
});