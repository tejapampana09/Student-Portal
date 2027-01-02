import Constants from 'expo-constants';
import { Platform } from 'react-native';
import { readJson, writeJson } from '@/storage/files';

export const UPDATE_MANIFEST_URL =
  'https://raw.githubusercontent.com/tejapampana09/Student-Portal/main/mobile/version.json';

export interface RemoteAppUpdate {
  versionCode: number;
  versionName: string;
  apkUrl: string;
  changelog: string[];
  sha256: string;
  publishedAt?: string;
}

interface SnoozeRecord {
  versionCode: number;
  snoozedUntil: number;
}

const SNOOZE_MS = 24 * 60 * 60 * 1000;

export function getInstalledVersionCode(): number {
  const fromConfig = Constants.expoConfig?.android?.versionCode;
  if (typeof fromConfig === 'number' && Number.isFinite(fromConfig) && fromConfig > 0) {
    return fromConfig;
  }
  const native = Number(Constants.nativeBuildVersion);
  return Number.isFinite(native) && native > 0 ? native : 0;
}

export function getInstalledVersionLabel(): string {
  const name = Constants.expoConfig?.version ?? '1.1.1';
  const code = getInstalledVersionCode();
  return code > 0 ? `v${name} (Build ${code})` : `v${name}`;
}

type ReleaseInfo = Pick<RemoteAppUpdate, 'versionCode' | 'versionName' | 'apkUrl' | 'sha256'>;

function hasValidDownload(data: Partial<RemoteAppUpdate>): data is Partial<RemoteAppUpdate> & ReleaseInfo {
  if (
    !Number.isSafeInteger(data.versionCode) || (data.versionCode ?? 0) <= 0 ||
    typeof data.versionName !== 'string' || !data.versionName.trim() ||
    typeof data.sha256 !== 'string' || !/^[a-f0-9]{64}$/i.test(data.sha256) ||
    typeof data.apkUrl !== 'string'
  ) return false;
  try {
    const url = new URL(data.apkUrl);
    return url.protocol === 'https:' && !!url.hostname && !url.username && !url.password;
  } catch {
    return false;
  }
}

export function isNewerUpdate(remote: RemoteAppUpdate | null, installedCode: number): boolean {
  return !!remote && hasValidDownload(remote) && remote.versionCode > installedCode;
}

export function isUpdateSnoozed(versionCode: number): boolean {
  const saved = readJson<SnoozeRecord>('document', ['updates'], 'snooze');
  if (!saved || saved.versionCode !== versionCode) return false;
  return Date.now() < saved.snoozedUntil;
}

export async function snoozeUpdate(versionCode: number): Promise<void> {
  await writeJson('document', ['updates'], 'snooze', {
    versionCode,
    snoozedUntil: Date.now() + SNOOZE_MS,
  } satisfies SnoozeRecord);
}

export async function fetchRemoteUpdate(): Promise<RemoteAppUpdate | null> {
  if (Platform.OS !== 'android') return null;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 7000);
  try {
    const bust = Math.floor(Date.now() / 60000);
    const res = await fetch(`${UPDATE_MANIFEST_URL}?t=${bust}`, {
      headers: { 'Cache-Control': 'no-cache' },
      signal: controller.signal,
    });
    if (!res.ok) return null;
    const data = (await res.json()) as Partial<RemoteAppUpdate>;
    if (!data || !hasValidDownload(data)) return null;
    return {
      versionCode: data.versionCode,
      versionName: data.versionName,
      apkUrl: data.apkUrl,
      changelog: Array.isArray(data.changelog) ? data.changelog.filter(item => typeof item === 'string') : [],
      sha256: data.sha256.toLowerCase(),
      publishedAt: typeof data.publishedAt === 'string' ? data.publishedAt : undefined,
    };
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

export async function checkForAppUpdate({ ignoreSnooze = false }: { ignoreSnooze?: boolean } = {}): Promise<RemoteAppUpdate | null> {
  if (Platform.OS !== 'android') return null;
  const remote = await fetchRemoteUpdate();
  if (!remote) throw new Error('Could not verify the release manifest.');
  if (!isNewerUpdate(remote, getInstalledVersionCode())) return null;
  if (!ignoreSnooze && isUpdateSnoozed(remote.versionCode)) return null;
  return remote;
}
