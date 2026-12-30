import { useCallback, useEffect, useRef, type ComponentRef } from 'react';
import type { LayoutChangeEvent, ScrollView } from 'react-native';
import type { TabName } from '@/shared/config/tabs';

export function useCenteredTab(active: TabName | null) {
  const scroller = useRef<ComponentRef<typeof ScrollView>>(null);
  const layouts = useRef<Partial<Record<TabName, { x: number; width: number }>>>({});
  const width = useRef(0);

  const center = useCallback((animated: boolean) => {
    const layout = active ? layouts.current[active] : undefined;
    if (layout && width.current) scroller.current?.scrollTo({ x: Math.max(0, layout.x + layout.width / 2 - width.current / 2), animated });
  }, [active]);

  useEffect(() => center(true), [center]);

  const onBarLayout = (event: LayoutChangeEvent) => {
    width.current = event.nativeEvent.layout.width;
    center(false);
  };
  const onTabLayout = (name: TabName, event: LayoutChangeEvent) => {
    layouts.current[name] = event.nativeEvent.layout;
    if (name === active) center(false);
  };

  return { scroller, onBarLayout, onTabLayout };
}