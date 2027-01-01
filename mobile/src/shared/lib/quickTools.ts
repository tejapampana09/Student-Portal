import { DeviceEventEmitter, NativeModules, Platform } from 'react-native';

export interface ApkProgressEvent {
  received: number;
  total: number;
  percent: number;
}

export interface ApkDownloadResult {
  status: 'INSTALLING' | 'NEEDS_PERMISSION';
  path: string;
  bytes: number;
}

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

export function subscribeApkProgress(onProgress: (event: ApkProgressEvent) => void): () => void {
  if (Platform.OS !== 'android') return () => {};
  const sub = DeviceEventEmitter.addListener('portalApkProgress', onProgress);
  return () => sub.remove();
}

export async function downloadAndInstallApk(apkUrl: string): Promise<ApkDownloadResult> {
  if (Platform.OS !== 'android') {
    throw new Error('In-app APK updates are supported on Android only.');
  }
  const mod = NativeModules.PortalTools;
  if (!mod?.downloadAndInstallApk) {
    throw new Error('In-app updater requires the installed Android APK (v34+).');
  }
  return (await mod.downloadAndInstallApk(apkUrl)) as ApkDownloadResult;
}

export async function installLocalApk(filePath: string): Promise<'INSTALLING' | 'NEEDS_PERMISSION'> {
  if (Platform.OS !== 'android') {
    throw new Error('In-app APK updates are supported on Android only.');
  }
  const mod = NativeModules.PortalTools;
  if (!mod?.installLocalApk) {
    throw new Error('In-app installer is unavailable.');
  }
  return (await mod.installLocalApk(filePath)) as 'INSTALLING' | 'NEEDS_PERMISSION';
}

export interface SavedDownloadResult {
  uri: string;
  location: string;
  fileName: string;
}

export async function saveFileToDownloads(
  sourceUri: string,
  fileName: string,
  mimeType: string
): Promise<SavedDownloadResult | null> {
  if (Platform.OS !== 'android') return null;
  const mod = NativeModules.PortalTools;
  if (!mod?.saveFileToDownloads) return null;
  return (await mod.saveFileToDownloads(sourceUri, fileName, mimeType || 'application/octet-stream')) as SavedDownloadResult;
}

export interface ClassDndWindow {
  start: number;
  end: number;
}

export async function hasDndPermission(): Promise<boolean> {
  if (Platform.OS !== 'android') return false;
  const mod = NativeModules.PortalTools;
  if (!mod?.hasDndPermission) return false;
  return Boolean(await mod.hasDndPermission());
}

export function openDndSettings(): void {
  if (Platform.OS !== 'android') return;
  NativeModules.PortalTools?.openDndSettings?.();
}

export async function syncClassDndWindows(windows: ClassDndWindow[]): Promise<number> {
  if (Platform.OS !== 'android') return 0;
  const mod = NativeModules.PortalTools;
  if (!mod?.syncClassDndWindows) return 0;
  return Number(await mod.syncClassDndWindows(JSON.stringify(windows)));
}

export async function clearClassDndWindows(): Promise<void> {
  if (Platform.OS !== 'android') return;
  const mod = NativeModules.PortalTools;
  if (!mod?.clearClassDndWindows) return;
  await mod.clearClassDndWindows();
}

export async function readClipboardText(): Promise<string> {
  if (Platform.OS !== 'android') return '';
  const mod = NativeModules.PortalTools;
  if (!mod?.readClipboardText) return '';
  try {
    const val = await mod.readClipboardText();
    return typeof val === 'string' ? val : '';
  } catch {
    return '';
  }
}

export function copyTextToClipboard(text: string): boolean {
  if (Platform.OS !== 'android') return false;
  const mod = NativeModules.PortalTools;
  if (!mod?.copyTextToClipboard) return false;
  try {
    mod.copyTextToClipboard(text);
    return true;
  } catch {
    return false;
  }
}

export async function hasCodeListenerPermission(): Promise<boolean> {
  if (Platform.OS !== 'android') return false;
  const mod = NativeModules.PortalTools;
  if (!mod?.hasCodeListenerPermission) return false;
  return Boolean(await mod.hasCodeListenerPermission());
}

export function openCodeListenerSettings(): void {
  if (Platform.OS !== 'android') return;
  NativeModules.PortalTools?.openCodeListenerSettings?.();
}

export function setCodeListenerEnabled(enabled: boolean): void {
  if (Platform.OS !== 'android') return;
  try {
    NativeModules.PortalTools?.setCodeListenerEnabled?.(enabled);
  } catch {
    // Ignore when unavailable.
  }
}
