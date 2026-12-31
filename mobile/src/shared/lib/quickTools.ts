import { DeviceEventEmitter, NativeModules, Platform } from 'react-native';

export function setShakeCaptureEnabled(enabled: boolean): void {
  if (Platform.OS !== 'android') return;
  try {
    NativeModules.PortalTools?.setShakeEnabled?.(enabled);
  } catch {
    // Ignore when native module is unavailable (e.g. Expo Go / tests).
  }
}

export function subscribeShakeCapture(onShake: () => void): () => void {
  if (Platform.OS !== 'android') return () => {};
  const sub = DeviceEventEmitter.addListener('portalShakeCapture', onShake);
  return () => sub.remove();
}

export async function setAndroidAlarm({
  hour,
  minute,
  message,
  skipUi = false,
}: {
  hour: number;
  minute: number;
  message: string;
  skipUi?: boolean;
}): Promise<boolean> {
  if (Platform.OS !== 'android') return false;
  const mod = NativeModules.PortalTools;
  if (!mod?.setSmartAlarm) {
    throw new Error('Smart Alarm works only inside the installed Android APK.');
  }
  return Boolean(await mod.setSmartAlarm(hour, minute, message, skipUi));
}
