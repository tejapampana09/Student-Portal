import { Platform } from 'react-native';
import { GoogleSignin, isErrorWithCode } from '@react-native-google-signin/google-signin';
import { InsightsError, readTokenFailure, SIGN_IN_ENDED } from './errors';
import { requireOwner } from './owner';

const propertyId = process.env.EXPO_PUBLIC_GA_PROPERTY_ID ?? '';
const iosClientId = process.env.EXPO_PUBLIC_IOS_CLIENT_ID ?? '';
const SCOPE = 'https://www.googleapis.com/auth/analytics.readonly';
const DEVELOPER_ERROR = '10';
let configured = false;
let pending: Promise<string> | null = null;

export const PROPERTY_ID: string = propertyId;

export function isReady(): boolean {
  return !!propertyId && (Platform.OS !== 'ios' || !!iosClientId);
}

function configure(): void {
  if (configured) return;
  GoogleSignin.configure({ scopes: [SCOPE], iosClientId: iosClientId || undefined });
  configured = true;
}

function describe(error: unknown): InsightsError {
  if (error instanceof InsightsError) return error;
  if (isErrorWithCode(error) && error.code === DEVELOPER_ERROR) return new InsightsError('setup', 'Google does not recognise this build. Add the SHA-1 of its signing key to the Android OAuth client.');
  return new InsightsError('google', error instanceof Error && error.message ? `Google sign in failed: ${error.message}` : 'Google sign in failed.');
}

export function isConnected(): boolean {
  return isReady() && GoogleSignin.hasPreviousSignIn();
}

export async function connect(): Promise<boolean> {
  try {
    requireOwner();
    configure();
    await GoogleSignin.hasPlayServices({ showPlayServicesUpdateDialog: true });
    return (await GoogleSignin.signIn()).type === 'success';
  } catch (error) {
    throw describe(error);
  }
}

export async function disconnect(): Promise<void> {
  try {
    configure();
    await GoogleSignin.signOut();
  } catch (error) {
    throw describe(error);
  }
}

async function requestToken(rejected?: string): Promise<string> {
  try {
    requireOwner();
    configure();
    if (rejected) await GoogleSignin.clearCachedAccessToken(rejected);
    const saved = await GoogleSignin.signInSilently();
    if (saved.type !== 'success') throw new InsightsError('signIn', SIGN_IN_ENDED);
    return (await GoogleSignin.getTokens()).accessToken;
  } catch (error) {
    const known = describe(error);
    if (error instanceof InsightsError || known.kind === 'setup') throw known;
    throw readTokenFailure(isErrorWithCode(error) ? error.code : null, error instanceof Error ? error.message : '');
  }
}

export function getAccessToken(rejected?: string): Promise<string> {
  pending ??= requestToken(rejected).finally(() => { pending = null; });
  return pending;
}