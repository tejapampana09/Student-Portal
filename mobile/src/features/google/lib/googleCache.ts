import { readJson, removeFile, writeJson } from '@/storage/files';
import type { MobileCourse } from './classroomApi';
import type { MobileEmailDetail, MobileEmailItem } from './gmailApi';

export interface GmailCacheData {
  email: string;
  messages: MobileEmailItem[];
  syncedAt: number;
}

export interface ClassroomCacheData {
  email: string;
  courses: MobileCourse[];
  syncedAt: number;
  seenIds: string[];
}

export interface CachedEmailBody {
  id: string;
  detail: MobileEmailDetail;
  savedAt: number;
}

const MAX_SEEN_IDS = 1200;
const MAX_CACHED_BODIES = 12;

function emailSlug(email: string): string {
  const safe = email.trim().toLowerCase().replace(/[^a-z0-9]/g, '_');
  return safe || 'default';
}

export function loadGmailCache(email: string): GmailCacheData | null {
  if (!email) return null;
  const saved = readJson<GmailCacheData>('document', ['google'], `gmail_${emailSlug(email)}`);
  if (!saved || saved.email !== email || !Array.isArray(saved.messages)) return null;
  return saved;
}

export async function saveGmailCache(email: string, messages: MobileEmailItem[], syncedAt = Date.now()): Promise<void> {
  if (!email) return;
  await writeJson('document', ['google'], `gmail_${emailSlug(email)}`, {
    email,
    messages: messages.slice(0, 60),
    syncedAt,
  } satisfies GmailCacheData);
}

export function loadGmailBodyCache(email: string, messageId: string): MobileEmailDetail | null {
  if (!email || !messageId) return null;
  const saved = readJson<CachedEmailBody[]>('cache', ['google'], `bodies_${emailSlug(email)}`);
  if (!Array.isArray(saved)) return null;
  return saved.find(item => item.id === messageId)?.detail ?? null;
}

export async function saveGmailBodyCache(email: string, messageId: string, detail: MobileEmailDetail): Promise<void> {
  if (!email || !messageId) return;
  // Skip storing very large base64 inline image payloads on disk so cache stays fast and light.
  const totalInlineLen = detail.inlineImages.reduce((sum, img) => sum + img.dataUri.length, 0);
  if (totalInlineLen > 2_000_000) return;
  const existing = readJson<CachedEmailBody[]>('cache', ['google'], `bodies_${emailSlug(email)}`) ?? [];
  const next = [{ id: messageId, detail, savedAt: Date.now() }, ...existing.filter(item => item.id !== messageId)].slice(
    0,
    MAX_CACHED_BODIES
  );
  await writeJson('cache', ['google'], `bodies_${emailSlug(email)}`, next);
}

export function loadClassroomCache(email: string): ClassroomCacheData | null {
  if (!email) return null;
  const saved = readJson<ClassroomCacheData>('document', ['google'], `classroom_${emailSlug(email)}`);
  if (!saved || saved.email !== email || !Array.isArray(saved.courses)) return null;
  return {
    ...saved,
    seenIds: Array.isArray(saved.seenIds) ? saved.seenIds : [],
  };
}

export async function saveClassroomCache(
  email: string,
  courses: MobileCourse[],
  seenIds: string[],
  syncedAt = Date.now()
): Promise<void> {
  if (!email) return;
  await writeJson('document', ['google'], `classroom_${emailSlug(email)}`, {
    email,
    courses,
    syncedAt,
    seenIds: seenIds.slice(-MAX_SEEN_IDS),
  } satisfies ClassroomCacheData);
}

export function clearGoogleCaches(email: string): void {
  if (!email) return;
  const slug = emailSlug(email);
  removeFile('document', ['google'], `gmail_${slug}`);
  removeFile('document', ['google'], `classroom_${slug}`);
  removeFile('cache', ['google'], `bodies_${slug}`);
}

export function formatSyncAge(ts: number): string {
  if (!ts || !Number.isFinite(ts)) return '';
  const diffSec = Math.max(0, Math.round((Date.now() - ts) / 1000));
  if (diffSec < 45) return 'Just now';
  const diffMin = Math.round(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.round(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDay = Math.round(diffHr / 24);
  return `${diffDay}d ago`;
}
