import { sha256 } from 'js-sha256';
import { session } from '@/portal/client';
import { InsightsError } from './errors';

const OWNER = process.env.EXPO_PUBLIC_OWNER_HASH;

export function isOwner(account: string | null): boolean {
  return !!OWNER && !!account && sha256(account.trim().toUpperCase()) === OWNER;
}

export function requireOwner(): void {
  if (!isOwner(session.state.get().account)) throw new InsightsError('access', 'This page is not available for this account.');
}