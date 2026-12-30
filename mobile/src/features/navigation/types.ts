import type { Tab, TabName } from '@/shared/config/tabs';

export interface NavigationProps {
  tabs: readonly Tab[];
  active: TabName | null;
  onSelect: (name: TabName) => void;
}