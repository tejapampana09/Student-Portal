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

const PRIMARY_TABS: TabName[] = ['home', 'attendance', 'submit-code', 'timetable'];

export function DashboardLayout() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { account } = useStore(session.state);
  const { navigation } = usePreferences();
  const tabs = useMemo(
    () => PRIMARY_TABS.map(name => TABS.find(tab => tab.name === name)).filter((tab): tab is (typeof TABS)[number] => !!tab),
    []
  );
  const page = usePathname().split('/').pop() ?? '';
  const active = isTab(page) ? page : null;

  useEffect(() => {
    if (active) setPreferences({ lastPage: active });
  }, [active]);

  const select = (name: TabName) => router.navigate(`/${name}` as Href);

  return (
    <View style={styles.screen}>
      <View style={[styles.body, { paddingBottom: navigation === 'bottom' ? 0 : insets.bottom }]}>
        {navigation === 'sidebar' ? <SideBar tabs={tabs} active={active} onSelect={select} /> : null}
        <View key={account} style={styles.content}>
          <Tabs backBehavior="history" tabBar={() => null} screenOptions={{ headerShown: false, lazy: true, freezeOnBlur: true, sceneStyle: styles.scene }}>
            {TABS.map(({ name, label }) => <Tabs.Screen key={name} name={name} options={{ title: label }} />)}
          </Tabs>
        </View>
      </View>
      {navigation === 'top' ? <TopBar tabs={tabs} active={active} onSelect={select} /> : null}
      <DashboardHeader />
      {navigation === 'bottom' ? <BottomBar tabs={tabs} active={active} onSelect={select} /> : null}
    </View>
  );
}

const styles = createStyles({
  screen: { flex: 1, backgroundColor: UI.bg },
  body: { flex: 1, flexDirection: 'row' },
  content: { flex: 1 },
  scene: { backgroundColor: UI.bg }
});