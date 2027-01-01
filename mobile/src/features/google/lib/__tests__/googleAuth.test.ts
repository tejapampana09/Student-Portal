import { GoogleSignin } from '@react-native-google-signin/google-signin';
import { __resetGoogleAuthCacheForTests, getGoogleAccessToken } from '../googleAuth';

jest.mock('@react-native-google-signin/google-signin', () => ({
  GoogleSignin: {
    configure: jest.fn(),
    hasPreviousSignIn: jest.fn(),
    signInSilently: jest.fn(),
    getTokens: jest.fn(),
    clearCachedAccessToken: jest.fn(),
  },
  isErrorWithCode: () => false,
}));

const mockHasPreviousSignIn = GoogleSignin.hasPreviousSignIn as jest.Mock;
const mockSignInSilently = GoogleSignin.signInSilently as jest.Mock;
const mockGetTokens = GoogleSignin.getTokens as jest.Mock;
const mockClearCachedAccessToken = GoogleSignin.clearCachedAccessToken as jest.Mock;

describe('googleAuth token single-flight mutex and persistence', () => {
  beforeEach(() => {
    jest.resetAllMocks();
    __resetGoogleAuthCacheForTests();
  });

  it('uses getTokens directly on persisted sign-in without requiring signInSilently', async () => {
    mockHasPreviousSignIn.mockReturnValue(true);
    mockGetTokens.mockResolvedValue({ accessToken: 'tok-persist' });

    expect(await getGoogleAccessToken()).toBe('tok-persist');
    expect(mockGetTokens).toHaveBeenCalledTimes(1);
    expect(mockSignInSilently).not.toHaveBeenCalled();
  });

  it('deduplicates concurrent getGoogleAccessToken calls into a single native getTokens call', async () => {
    let resolveTokens!: (v: { accessToken: string }) => void;
    mockHasPreviousSignIn.mockReturnValue(true);
    mockGetTokens.mockReturnValue(new Promise(resolve => { resolveTokens = resolve; }));

    const pending = Promise.all(Array.from({ length: 10 }, () => getGoogleAccessToken()));
    await Promise.resolve();
    await Promise.resolve();
    resolveTokens({ accessToken: 'tok-abc' });

    const results = await pending;
    expect(results).toEqual(Array(10).fill('tok-abc'));
    expect(mockGetTokens).toHaveBeenCalledTimes(1);

    expect(await getGoogleAccessToken()).toBe('tok-abc');
    expect(mockGetTokens).toHaveBeenCalledTimes(1);
  });

  it('refreshes a rejected token exactly once across concurrent 401 callers', async () => {
    mockHasPreviousSignIn.mockReturnValue(true);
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

  it('falls back to signInSilently if direct getTokens fails', async () => {
    mockHasPreviousSignIn.mockReturnValue(true);
    mockGetTokens
      .mockRejectedValueOnce(new Error('transient'))
      .mockResolvedValueOnce({ accessToken: 'tok-fallback' });
    mockSignInSilently.mockResolvedValue({ type: 'success' });

    expect(await getGoogleAccessToken()).toBe('tok-fallback');
    expect(mockSignInSilently).toHaveBeenCalledTimes(1);
  });
});
