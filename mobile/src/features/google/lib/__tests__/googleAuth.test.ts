import { GoogleSignin } from '@react-native-google-signin/google-signin';
import { __resetGoogleAuthCacheForTests, getGoogleAccessToken } from '../googleAuth';

jest.mock('@react-native-google-signin/google-signin', () => ({
  GoogleSignin: {
    configure: jest.fn(),
    signInSilently: jest.fn(),
    getTokens: jest.fn(),
    clearCachedAccessToken: jest.fn(),
  },
  isErrorWithCode: () => false,
}));

const mockSignInSilently = GoogleSignin.signInSilently as jest.Mock;
const mockGetTokens = GoogleSignin.getTokens as jest.Mock;
const mockClearCachedAccessToken = GoogleSignin.clearCachedAccessToken as jest.Mock;

describe('googleAuth token single-flight mutex', () => {
  beforeEach(() => {
    jest.resetAllMocks();
    __resetGoogleAuthCacheForTests();
  });

  it('deduplicates concurrent getGoogleAccessToken calls into a single native getTokens call', async () => {
    let resolveTokens!: (v: { accessToken: string }) => void;
    mockSignInSilently.mockResolvedValue({ type: 'success' });
    mockGetTokens.mockReturnValue(new Promise(resolve => { resolveTokens = resolve; }));

    const pending = Promise.all(Array.from({ length: 10 }, () => getGoogleAccessToken()));
    await Promise.resolve();
    await Promise.resolve();
    resolveTokens({ accessToken: 'tok-abc' });

    const results = await pending;
    expect(results).toEqual(Array(10).fill('tok-abc'));
    expect(mockSignInSilently).toHaveBeenCalledTimes(1);
    expect(mockGetTokens).toHaveBeenCalledTimes(1);

    // Subsequent call hits the in-memory cache without touching native module.
    expect(await getGoogleAccessToken()).toBe('tok-abc');
    expect(mockGetTokens).toHaveBeenCalledTimes(1);
  });

  it('refreshes a rejected token exactly once across concurrent 401 callers', async () => {
    mockSignInSilently.mockResolvedValue({ type: 'success' });
    mockClearCachedAccessToken.mockResolvedValue(undefined);
    mockGetTokens
      .mockResolvedValueOnce({ accessToken: 'tok-old' })
      .mockResolvedValueOnce({ accessToken: 'tok-new' });

    expect(await getGoogleAccessToken()).toBe('tok-old');

    const refreshed = await Promise.all([
      getGoogleAccessToken('tok-old'),
      getGoogleAccessToken('tok-old'),
      getGoogleAccessToken('tok-old'),
    ]);

    expect(refreshed).toEqual(['tok-new', 'tok-new', 'tok-new']);
    expect(mockClearCachedAccessToken).toHaveBeenCalledTimes(1);
    expect(mockClearCachedAccessToken).toHaveBeenCalledWith('tok-old');
    expect(mockGetTokens).toHaveBeenCalledTimes(2);
  });
});
