import { GoogleSignin, isErrorWithCode } from '@react-native-google-signin/google-signin';

export const APP_SHA1_HINT = '5E:8F:16:06:2E:A3:CD:2C:4A:0D:54:78:76:BA:A6:F3:8C:AB:F6:25';

export const GMAIL_SCOPES = [
  'https://www.googleapis.com/auth/gmail.readonly',
];

export const DRIVE_READ_SCOPE = 'https://www.googleapis.com/auth/drive.readonly';
export const TOPICS_SCOPE = 'https://www.googleapis.com/auth/classroom.topics.readonly';

export const CLASSROOM_SCOPES = [
  'https://www.googleapis.com/auth/classroom.courses.readonly',
  'https://www.googleapis.com/auth/classroom.coursework.me',
  'https://www.googleapis.com/auth/classroom.courseworkmaterials.readonly',
  'https://www.googleapis.com/auth/classroom.student-submissions.me.readonly',
  'https://www.googleapis.com/auth/classroom.announcements.readonly',
  'https://www.googleapis.com/auth/drive.file',
];

const DEVELOPER_ERROR = '10';
const CANCELLED = '12501';

const TOKEN_TTL_MS = 45 * 60 * 1000;

let configured = false;
let cachedToken: { token: string; expiresAt: number } | null = null;
let inFlightToken: Promise<string> | null = null;

function ensureConfigured(): void {
  if (configured) return;
  const iosClientId = process.env.EXPO_PUBLIC_IOS_CLIENT_ID || undefined;
  // Keep configure() free of extra scopes so adding optional scopes later never breaks silentSignIn() for existing logins.
  GoogleSignin.configure({
    iosClientId,
  });
  configured = true;
}

async function waitForInFlightToken(): Promise<void> {
  if (!inFlightToken) return;
  try {
    await inFlightToken;
  } catch {
    // Ignore prior fetch failure before starting a fresh auth action.
  }
}

async function clearStoredToken(): Promise<void> {
  await waitForInFlightToken();
  const known = cachedToken?.token;
  cachedToken = null;
  if (known) {
    try {
      await GoogleSignin.clearCachedAccessToken(known);
    } catch {
      // Ignore cache clear failure.
    }
    return;
  }
  try {
    const old = await GoogleSignin.getTokens();
    if (old.accessToken) await GoogleSignin.clearCachedAccessToken(old.accessToken);
  } catch {
    // Ignore when no cached token exists.
  }
}

export interface ConnectedGoogleProfile {
  email: string;
  name: string;
  photo: string | null;
  scopes: string[];
}

export function describeGoogleError(error: unknown): string {
  if (isErrorWithCode(error)) {
    if (error.code === CANCELLED) return 'Google sign-in cancelled.';
    if (error.code === DEVELOPER_ERROR) {
      return `Add Android OAuth client for com.srmap.studentportal with SHA-1 ${APP_SHA1_HINT} in Google Cloud Console.`;
    }
  }
  return error instanceof Error && error.message
    ? error.message
    : 'Google sign-in failed. Please try again.';
}

export function getConnectedGoogleProfile(): ConnectedGoogleProfile | null {
  try {
    ensureConfigured();
    if (!GoogleSignin.hasPreviousSignIn()) return null;
    const current = GoogleSignin.getCurrentUser();
    if (!current?.user?.email) return null;
    return {
      email: current.user.email,
      name: current.user.name || current.user.email,
      photo: current.user.photo || null,
      scopes: current.scopes ?? [],
    };
  } catch {
    return null;
  }
}

export function hasGoogleScopes(required: string[]): boolean {
  const profile = getConnectedGoogleProfile();
  if (!profile) return false;
  return required.every(scope => profile.scopes.includes(scope));
}

export async function connectGoogleWithScopes(required: string[]): Promise<ConnectedGoogleProfile | null> {
  ensureConfigured();
  await waitForInFlightToken();
  await GoogleSignin.hasPlayServices({ showPlayServicesUpdateDialog: true });

  if (!GoogleSignin.hasPreviousSignIn()) {
    const res = await GoogleSignin.signIn();
    if (res.type !== 'success') return null;
    cachedToken = null;
  } else if (!GoogleSignin.getCurrentUser()?.user?.email) {
    const silent = await GoogleSignin.signInSilently();
    if (silent.type !== 'success') {
      const res = await GoogleSignin.signIn();
      if (res.type !== 'success') return null;
      cachedToken = null;
    }
  }

  const current = GoogleSignin.getCurrentUser();
  const granted = current?.scopes ?? [];
  const missing = required.filter(scope => !granted.includes(scope));
  if (missing.length > 0) {
    const added = await GoogleSignin.addScopes({ scopes: missing });
    if (added?.type === 'cancelled') return null;
    await clearStoredToken();
    try {
      await GoogleSignin.signInSilently();
    } catch {
      // Keep current profile if silent refresh is unavailable.
    }
  }

  return getConnectedGoogleProfile();
}

export async function reconnectGoogleWithScopes(required: string[]): Promise<ConnectedGoogleProfile | null> {
  ensureConfigured();
  await clearStoredToken();
  try {
    await GoogleSignin.signOut();
  } catch {
    // Ignore if already signed out.
  }
  await GoogleSignin.hasPlayServices({ showPlayServicesUpdateDialog: true });
  const res = await GoogleSignin.signIn();
  if (res.type !== 'success') return null;
  const current = GoogleSignin.getCurrentUser();
  const granted = current?.scopes ?? [];
  const missing = required.filter(scope => !granted.includes(scope));
  if (missing.length > 0) {
    const added = await GoogleSignin.addScopes({ scopes: missing });
    if (added?.type === 'cancelled') return null;
    await clearStoredToken();
    try {
      await GoogleSignin.signInSilently();
    } catch {
      // Ignore silent refresh error.
    }
  }
  return getConnectedGoogleProfile();
}

async function fetchNativeAccessToken(): Promise<string> {
  if (GoogleSignin.hasPreviousSignIn()) {
    try {
      const tokens = await GoogleSignin.getTokens();
      if (tokens.accessToken) return tokens.accessToken;
    } catch {
      // Fall back to silentSignIn() below if Play Services needs re-binding.
    }
  }
  const silent = await GoogleSignin.signInSilently();
  if (silent.type !== 'success') {
    throw new Error('Google session expired. Tap Reconnect Google once.');
  }
  const tokens = await GoogleSignin.getTokens();
  if (!tokens.accessToken) {
    throw new Error('Could not get Google access token.');
  }
  return tokens.accessToken;
}

export async function getGoogleAccessToken(rejected?: string): Promise<string> {
  ensureConfigured();

  if (rejected) {
    if (cachedToken && cachedToken.token !== rejected && Date.now() < cachedToken.expiresAt) {
      return cachedToken.token;
    }
    if (inFlightToken) {
      const next = await inFlightToken;
      if (next !== rejected) return next;
    }
    cachedToken = null;
  } else {
    if (cachedToken && Date.now() < cachedToken.expiresAt) {
      return cachedToken.token;
    }
    if (inFlightToken) {
      return inFlightToken;
    }
  }

  const pending = (async () => {
    if (rejected) {
      try {
        await GoogleSignin.clearCachedAccessToken(rejected);
      } catch {
        // Ignore clear error and continue refreshing.
      }
    }
    const accessToken = await fetchNativeAccessToken();
    cachedToken = { token: accessToken, expiresAt: Date.now() + TOKEN_TTL_MS };
    return accessToken;
  })();

  const wrapped: Promise<string> = pending.finally(() => {
    if (inFlightToken === wrapped) inFlightToken = null;
  });
  inFlightToken = wrapped;

  return wrapped;
}

export async function disconnectGoogleAccount(): Promise<void> {
  ensureConfigured();
  await clearStoredToken();
  await GoogleSignin.signOut();
}

export function __resetGoogleAuthCacheForTests(): void {
  cachedToken = null;
  inFlightToken = null;
  configured = false;
}

export async function googleFetchJson<T>(
  url: string,
  init?: RequestInit
): Promise<T> {
  let token = await getGoogleAccessToken();
  const run = (bearer: string) =>
    fetch(url, {
      ...init,
      headers: {
        Authorization: `Bearer ${bearer}`,
        ...(init?.headers ?? {}),
      },
    });

  let res = await run(token);
  if (res.status === 401) {
    token = await getGoogleAccessToken(token);
    res = await run(token);
  } else if (res.status === 429 || res.status === 503) {
    await new Promise(resolve => setTimeout(resolve, 650));
    res = await run(token);
  }
  if (!res.ok) {
    let message = `Google request failed (${res.status}).`;
    try {
      const errBody = (await res.json()) as { error?: { message?: string } };
      if (errBody?.error?.message) message = errBody.error.message;
    } catch {
      // Keep status fallback.
    }
    const err = new Error(message) as Error & { status?: number };
    err.status = res.status;
    throw err;
  }
  return (await res.json()) as T;
}
