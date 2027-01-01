import { isNewerUpdate } from '../lib/checkUpdate';

jest.mock('expo-constants', () => ({
  expoConfig: { version: '1.1.1', android: { versionCode: 34 } },
  nativeBuildVersion: '34',
}));
jest.mock('@/storage/files', () => ({
  readJson: jest.fn(() => null),
  writeJson: jest.fn(),
}));

describe('app update comparison', () => {
  it('accepts only strictly newer HTTPS APK updates', () => {
    expect(
      isNewerUpdate(
        {
          versionCode: 35,
          versionName: '1.1.2',
          apkUrl: 'https://example.com/Student-Portal.apk',
          changelog: ['Fix'],
        },
        34
      )
    ).toBe(true);
    expect(
      isNewerUpdate(
        {
          versionCode: 34,
          versionName: '1.1.1',
          apkUrl: 'https://example.com/Student-Portal.apk',
          changelog: [],
        },
        34
      )
    ).toBe(false);
    expect(
      isNewerUpdate(
        {
          versionCode: 36,
          versionName: '1.1.3',
          apkUrl: 'http://insecure.example/app.apk',
          changelog: [],
        },
        34
      )
    ).toBe(false);
  });
});
