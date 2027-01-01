import { GoogleSignin, isErrorWithCode } from '@react-native-google-signin/google-signin';

export const APP_SHA1_HINT = '5E:8F:16:06:2E:A3:CD:2C:4A:0D:54:78:76:BA:A6:F3:8C:AB:F6:25';

export const GMAIL_SCOPES = [
  'https://www.googleapis.com/auth/gmail.readonly',
];

export const DRIVE_READ_SCOPE = 'https://www.googleapis.com/auth/drive.readonly';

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

let configured = false;

function ensureConfigured(): void {
  if (configured) return;
  const iosClientId = process.env.EXPO_PUBLIC_IOS_CLIENT_ID || undefined;
  GoogleSignin.configure({
    scopes: [...GMAIL_SCOPES, ...CLASSROOM_SCOPES, DRIVE_READ_SCOPE],
    iosClientId,
  });
  configured = true;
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
  await GoogleSignin.hasPlayServices({ showPlayServicesUpdateDialog: true });

  if (!GoogleSignin.hasPreviousSignIn()) {
    const res = await GoogleSignin.signIn();
    if (res.type !== 'success') return null;
  } else {
    const silent = await GoogleSignin.signInSilently();
    if (silent.type !== 'success') {
      const res = await GoogleSignin.signIn();
      if (res.type !== 'success') return null;
    }
  }

  const current = GoogleSignin.getCurrentUser();
  const granted = current?.scopes ?? [];
  const missing = required.filter(scope => !granted.includes(scope));
  if (missing.length > 0) {
    const added = await GoogleSignin.addScopes({ scopes: missing });
    if (added?.type === 'cancelled') return null;
    try {
      const old = await GoogleSignin.getTokens();
      if (old.accessToken) await GoogleSignin.clearCachedAccessToken(old.accessToken);
    } catch {
      // Ignore cache clear failure and let next getTokens refresh.
    }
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
  try {
    const old = await GoogleSignin.getTokens();
    if (old.accessToken) await GoogleSignin.clearCachedAccessToken(old.accessToken);
  } catch {
    // Ignore when no cached token exists.
  }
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
    try {
      const stale = await GoogleSignin.getTokens();
      if (stale.accessToken) await GoogleSignin.clearCachedAccessToken(stale.accessToken);
    } catch {
      // Ignore cache clear failure.
    }
    try {
      await GoogleSignin.signInSilently();
    } catch {
      // Ignore silent refresh error.
    }
  }
  return getConnectedGoogleProfile();
}

export async function getGoogleAccessToken(rejected?: string): Promise<string> {
  ensureConfigured();
  if (rejected) {
    await GoogleSignin.clearCachedAccessToken(rejected);
  }
  const silent = await GoogleSignin.signInSilently();
  if (silent.type !== 'success') {
    throw new Error('Google session expired. Tap Connect Google to sign in again.');
  }
  const tokens = await GoogleSignin.getTokens();
  if (!tokens.accessToken) {
    throw new Error('Could not get Google access token.');
  }
  return tokens.accessToken;
}

export async function disconnectGoogleAccount(): Promise<void> {
  ensureConfigured();
  try {
    const old = await GoogleSignin.getTokens();
    if (old.accessToken) await GoogleSignin.clearCachedAccessToken(old.accessToken);
  } catch {
    // Ignore cache clear failure.
  }
  await GoogleSignin.signOut();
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
