import { Platform, NativeModules } from 'react-native';
import { downloadAndInstallApk, installLocalApk } from '@/shared/lib/quickTools';
import { checkForAppUpdate, fetchRemoteUpdate, isNewerUpdate } from '../lib/checkUpdate';

jest.mock('expo-constants', () => ({
  expoConfig: { version: '1.1.1', android: { versionCode: 34 } },
  nativeBuildVersion: '34',
}));
jest.mock('@/storage/files', () => ({
  readJson: jest.fn(() => null),
  writeJson: jest.fn(),
}));

const update = {
  versionCode: 35,
  versionName: '1.1.2',
  apkUrl: 'https://example.com/Student-Portal.apk',
  sha256: 'AB'.repeat(32),
  changelog: ['Fix'],
};

describe('verified APK updates', () => {
  const originalOS = Platform.OS;
  const originalTools = NativeModules.PortalTools;
  beforeEach(() => {
    Platform.OS = 'android';
  });
  afterEach(() => {
    jest.restoreAllMocks();
    Platform.OS = originalOS;
    NativeModules.PortalTools = originalTools;
  });

  it('accepts only strictly newer HTTPS releases with a SHA-256 checksum', () => {
    expect(isNewerUpdate(update, 34)).toBe(true);
    expect(isNewerUpdate(update, 35)).toBe(false);
    expect(isNewerUpdate({ ...update, versionCode: 35.5 }, 34)).toBe(false);
    expect(isNewerUpdate({ ...update, apkUrl: 'http://example.com/app.apk' }, 34)).toBe(false);
    expect(isNewerUpdate({ ...update, apkUrl: 'https://' }, 34)).toBe(false);
  });

  it.each([undefined, '', '0'.repeat(63), 'g'.repeat(64), '0'.repeat(65)])(
    'rejects a missing or malformed digest (%s) before prompting',
    async sha256 => {
      jest.spyOn(global, 'fetch').mockResolvedValue({
        ok: true, json: async () => ({ ...update, sha256 }),
      } as Response);
      await expect(fetchRemoteUpdate()).resolves.toBeNull();
      await expect(checkForAppUpdate({ ignoreSnooze: true })).rejects.toThrow('manifest');
    }
  );

  it('passes the manifest digest to the download and the permission retry', async () => {
    jest.spyOn(global, 'fetch').mockResolvedValue({ ok: true, json: async () => update } as Response);
    const tools = {
      downloadAndInstallVerifiedApk: jest.fn(async () => 'NEEDS_PERMISSION'),
      installVerifiedApk: jest.fn(async () => 'INSTALLING'),
    };
    NativeModules.PortalTools = tools;
    const remote = await checkForAppUpdate();
    if (!remote) throw new Error('Missing update');
    await expect(downloadAndInstallApk(remote.apkUrl, remote.sha256)).resolves.toBe('NEEDS_PERMISSION');
    await expect(installLocalApk(remote.sha256)).resolves.toBe('INSTALLING');
    expect(tools.downloadAndInstallVerifiedApk).toHaveBeenCalledWith(update.apkUrl, update.sha256.toLowerCase());
    expect(tools.installVerifiedApk).toHaveBeenCalledWith(update.sha256.toLowerCase());
  });

  it('never calls the previous unchecked native installer', async () => {
    const legacy = jest.fn();
    NativeModules.PortalTools = { downloadAndInstallApk: legacy, installLocalApk: legacy };
    await expect(downloadAndInstallApk(update.apkUrl, update.sha256)).rejects.toThrow('verified');
    await expect(installLocalApk(update.sha256)).rejects.toThrow('unavailable');
    expect(legacy).not.toHaveBeenCalled();
  });
});
