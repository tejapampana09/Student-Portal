import { NativeModules, Platform } from 'react-native';

export interface WidgetSnapshot {
  badge: string;
  headline: string;
  detail: string;
  footer: string;
  updatedAt: string;
}

export function pushWidgetSnapshot(snapshot: WidgetSnapshot): void {
  if (Platform.OS !== 'android') return;
  try {
    NativeModules.PortalWidget?.setWidgetData?.(JSON.stringify(snapshot));
  } catch {
    // Widget is optional; ignore bridge errors on unsupported environments.
  }
}
