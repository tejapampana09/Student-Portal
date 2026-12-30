import type { ComponentRef, RefObject } from 'react';
import type { View } from 'react-native';
import type { Tab, TabName } from '@/shared/config/tabs';

export interface NavigationProps {
  tabs: readonly Tab[];
  active: TabName | null;
  onSelect: (name: TabName) => void;
  blurTarget?: RefObject<ComponentRef<typeof View> | null>;
}