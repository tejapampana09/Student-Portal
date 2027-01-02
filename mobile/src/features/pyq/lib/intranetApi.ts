import { Directory, File, Paths } from 'expo-file-system';
import { fetch } from 'expo/fetch';
import * as SecureStore from 'expo-secure-store';
import { saveLocalToDownloadsOrShare, type DrivePreviewPayload } from '@/features/google';
import type { Subject } from '@/portal/types';
import { readJson, listNames, removeFolder, writeJson } from '@/storage/files';
import { extractCodeFromText, normalizeCode, normalizeTitle } from './pyqText';

export const INTRANET_ORIGIN = 'https://intranet.srmap.edu.in';
export const INTRANET_EXAMS_URL = `${INTRANET_ORIGIN}/examinations/`;
export const INTRANET_LOGIN_URL = `${INTRANET_ORIGIN}/wp-login.php`;
export const INTRANET_AJAX_URL = `${INTRANET_ORIGIN}/wp-admin/admin-ajax.php`;
export const ROOT_EXAMS_PID = 53;
export const QUESTION_PAPERS_PID = 77;

const STORE_KEY = 'srmap_intranet_session_v1';
const STORE_OPTS = { keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY };
const CACHE_AREA = 'document' as const;
const CACHE_ROOT = ['pyq', 'intranet'];
const DL_META_PATH = ['pyq'];
const DL_META_NAME = 'intranet-downloads';
const MAX_DOWNLOAD_BYTES = 50 * 1024 * 1024;
const MAX_INLINE_PREVIEW_BYTES = 18 * 1024 * 1024;
const REQUEST_TIMEOUT_MS = 22000;
const BINARY_TIMEOUT_MS = 45000;
const MAX_REDIRECT_HTML_BYTES = 256 * 1024;
const REDIRECTS = new Set([301, 302, 303, 307, 308]);
const USER_AGENT =
  'Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/136.0.0.0 Mobile Safari/537.36';

export interface IntranetFolderItem {
  pid: number;
  name: string;
}

export interface IntranetFileItem {
  fileId: string;
  name: string;
  title: string;
  code: string;
  examType: 'End Term' | 'Mid Term' | 'Other';
  variant: string;
  dateLabel: string;
  sizeLabel: string;
  downloadUrl: string;
  matchedCurrentSem: boolean;
}

export interface IntranetListing {
  pid: number;
  fetchedAt: number;
  folders: IntranetFolderItem[];
  files: IntranetFileItem[];
}

export interface IntranetSession {
  username: string;
  password: string;
  uid: string;
  cookies: Record<string, string>;
}

export interface DownloadedIntranetEntry {
  fileId: string;
  fileName: string;
  localName: string;
  sizeBytes: number;
  savedAt: number;
  title: string;
  code: string;
}

export type DownloadedIntranetMap = Record<string, DownloadedIntranetEntry>;

function decodeHtmlEntities(raw: string): string {
  return raw
    .replace(/&amp;/gi, '&')
    .replace(/&quot;/gi, '"')
    .replace(/&#0*39;/g, "'")
    .replace(/&apos;/gi, "'")
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&raquo;/gi, '»')
    .replace(/&laquo;/gi, '«')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&#(\d+);/g, (_, num: string) => String.fromCharCode(Number(num)))
    .replace(/&#x([0-9a-f]+);/gi, (_, hex: string) => String.fromCharCode(parseInt(hex, 16)));
}

function stripTags(raw: string): string {
  return decodeHtmlEntities(raw.replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim();
}

export function mergeSetCookies(
  jar: Record<string, string>,
  setCookieHeader: string | string[] | null | undefined
): Record<string, string> {
  const next = { ...jar };
  if (!setCookieHeader) return next;
  const rawList = Array.isArray(setCookieHeader)
    ? setCookieHeader
    : setCookieHeader.split(/,(?=\s*[A-Za-z0-9_.-]+=)/);
  for (const raw of rawList) {
    const pair = raw.split(';', 1)[0]?.trim();
    if (!pair) continue;
    const eq = pair.indexOf('=');
    if (eq <= 0) continue;
    const name = pair.slice(0, eq).trim();
    const value = pair.slice(eq + 1).trim();
    if (!name) continue;
    if (value === '' || value.toLowerCase() === 'deleted') delete next[name];
    else next[name] = value;
  }
  return next;
}

function serializeCookies(jar: Record<string, string>): string {
  return Object.entries(jar)
    .filter(([, v]) => v !== '')
    .map(([k, v]) => `${k}=${v}`)
    .join('; ');
}

function hasWpLoggedInCookie(jar: Record<string, string>): boolean {
  return Object.keys(jar).some(k => k.startsWith('wordpress_logged_in_'));
}

export function getStoredIntranetSession(): IntranetSession | null {
  try {
    const raw = SecureStore.getItem(STORE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<IntranetSession>;
    if (!parsed.username || !parsed.password) return null;
    return {
      username: parsed.username,
      password: parsed.password,
      uid: typeof parsed.uid === 'string' ? parsed.uid : '',
      cookies: parsed.cookies && typeof parsed.cookies === 'object' ? parsed.cookies : {},
    };
  } catch {
    return null;
  }
}

export function saveIntranetSession(session: IntranetSession): void {
  try {
    SecureStore.setItem(STORE_KEY, JSON.stringify(session), STORE_OPTS);
  } catch {
    // Ignore storage quota issues.
  }
}

export function clearIntranetSession(): void {
  try {
    SecureStore.deleteItemAsync(STORE_KEY).catch(() => undefined);
  } catch {
    // Ignore cleanup errors.
  }
}

export function clearIntranetCache(): void {
  removeFolder(CACHE_AREA, CACHE_ROOT);
}

export function readCachedIntranetListing(pid: number): IntranetListing | null {
  const cached = readJson<IntranetListing>(CACHE_AREA, CACHE_ROOT, `pid-${pid}`);
  if (!cached || !Array.isArray(cached.folders) || !Array.isArray(cached.files)) return null;
  return cached;
}

export function readAllCachedIntranetFiles(): IntranetFileItem[] {
  const seen = new Set<string>();
  const out: IntranetFileItem[] = [];
  for (const name of listNames(CACHE_AREA, CACHE_ROOT)) {
    const cached = readJson<IntranetListing>(CACHE_AREA, CACHE_ROOT, name);
    if (!cached?.files) continue;
    for (const file of cached.files) {
      if (!file?.fileId || seen.has(file.fileId)) continue;
      seen.add(file.fileId);
      out.push(file);
    }
  }
  return out;
}

function writeCachedIntranetListing(listing: IntranetListing): Promise<void> {
  return writeJson(CACHE_AREA, CACHE_ROOT, `pid-${listing.pid}`, listing);
}

const MONTH_INDEX: Record<string, number> = {
  jan: 1, january: 1,
  feb: 2, february: 2,
  mar: 3, march: 3,
  apr: 4, april: 4,
  may: 5,
  jun: 6, june: 6,
  jul: 7, july: 7,
  aug: 8, august: 8,
  sep: 9, sept: 9, september: 9,
  oct: 10, october: 10,
  nov: 11, november: 11,
  dec: 12, december: 12,
};

function folderDateRank(name: string): number | null {
  const m = name.trim().match(/^([A-Za-z]+)\s+(\d{4})$/);
  if (!m) return null;
  const month = MONTH_INDEX[m[1].toLowerCase()];
  if (!month) return null;
  return Number(m[2]) * 100 + month;
}

function parseIntranetMeta(rawName: string): {
  title: string;
  code: string;
  examType: 'End Term' | 'Mid Term' | 'Other';
  variant: string;
} {
  const cleaned = rawName.replace(/\.pdf$/i, '').replace(/\s+/g, ' ').trim();
  const lower = cleaned.toLowerCase();
  const code = extractCodeFromText(cleaned);

  let examType: 'End Term' | 'Mid Term' | 'Other' = 'Other';
  if (/(?:^|[^a-z0-9])mid[\s-]*(?:term|sem|semester|exam)/i.test(lower)) examType = 'Mid Term';
  else if (/(?:^|[^a-z0-9])end[\s-]*(?:term|sem|semester|exam)/i.test(lower)) examType = 'End Term';

  let variant = '';
  if (/(?:^|[^A-Za-z0-9])QP[-\s]?II(?=$|[^A-Za-z0-9])/i.test(cleaned)) variant = 'Set II';
  else if (/(?:^|[^A-Za-z0-9])QP[-\s]?I(?=$|[^A-Za-z0-9])/i.test(cleaned)) variant = 'Set I';
  else if (/[-_\s]RR[-_\s]/i.test(cleaned) || /re[\s-]*reg/i.test(lower)) variant = 'Re-Reg (RR)';
  else if (/(?:^|[^A-Za-z0-9])Ph\.?D(?=$|[^A-Za-z0-9])/i.test(cleaned)) variant = 'Ph.D';
  else if (/(?:^|[^A-Za-z0-9])M\.?Tech(?=$|[^A-Za-z0-9])/i.test(cleaned)) variant = 'M.Tech';
  else if (/(?:^|[^A-Za-z0-9])B\.?Sc(?=$|[^A-Za-z0-9])/i.test(cleaned)) variant = 'B.Sc';

  return {
    title: cleaned,
    code,
    examType,
    variant,
  };
}

function decodeCdmFileId(url: string): string {
  const m = url.match(/cdm-download-file-id=([^&"'#\s]+)/i);
  if (!m?.[1]) return '';
  try {
    const raw = decodeURIComponent(m[1]);
    const decoded = atob(raw);
    const id = decoded.split('|', 1)[0]?.trim() ?? '';
    return /^\d+$/.test(id) ? id : '';
  } catch {
    return '';
  }
}

export function extractWpUid(html: string): string {
  const patterns = [
    /sp_cdm_premium_public_file_list[^}]{0,200}uid['"]?\s*[:=]\s*['"]?(\d{2,9})/i,
    /action['"]?\s*[:=]\s*['"]cdm_premium_public_file_list['"][\s\S]{0,200}?uid['"]?\s*[:=]\s*['"]?(\d{2,9})/i,
    /data-uid=['"](\d{2,9})['"]/i,
    /var\s+sp_cu_user_id\s*=\s*['"]?(\d{2,9})/i,
    /"current_user_id"\s*:\s*(\d{2,9})/i,
    /name=['"]uid['"][^>]*value=['"](\d{2,9})['"]/i,
    /\buid['"]?\s*:\s*['"]?(\d{2,9})['"]?(?=\s*[,}])/i,
  ];
  for (const re of patterns) {
    const m = html.match(re);
    if (m?.[1] && Number(m[1]) > 0) return m[1];
  }
  return '';
}

export function parseCdmListing(
  pid: number,
  html: string,
  subjects: Subject[] = []
): IntranetListing {
  const folders: IntranetFolderItem[] = [];
  const seenPids = new Set<number>();
  const folderBlocks = html.split(/<div\s+class=["']sp-cdm-r-folder["']/i).slice(1);
  for (const block of folderBlocks) {
    if (/go\s*back/i.test(block.slice(0, 320))) continue;
    const pidMatch = block.match(/sp_cdm_load_project\(\s*(\d+)\s*\)/i);
    if (!pidMatch?.[1]) continue;
    const folderPid = Number(pidMatch[1]);
    if (!folderPid || seenPids.has(folderPid)) continue;
    const titleMatch = block.match(/<strong>([\s\S]*?)<\/strong>/i);
    const name = titleMatch?.[1] ? stripTags(titleMatch[1]) : `Folder ${folderPid}`;
    if (!name || /go\s*back/i.test(name)) continue;
    seenPids.add(folderPid);
    folders.push({ pid: folderPid, name });
  }

  // Sort exam month folders newest-first (May 2026 -> Dec 2025 -> ... -> June 2023); others A-Z.
  folders.sort((a, b) => {
    const ra = folderDateRank(a.name);
    const rb = folderDateRank(b.name);
    if (ra !== null && rb !== null) return rb - ra;
    if (ra !== null) return -1;
    if (rb !== null) return 1;
    return a.name.localeCompare(b.name);
  });

  const files: IntranetFileItem[] = [];
  const seenFiles = new Set<string>();
  const fileBlocks = html.split(/<div\s+class=["']sp-cdm-r-file["']/i).slice(1);
  for (const block of fileBlocks) {
    const urlMatch = block.match(/href=["'](https?:\/\/[^"']*cdm-download-file-id=[^"']+)["']/i)
      ?? block.match(/window\.location\s*=\s*['"](https?:\/\/[^'"]*cdm-download-file-id=[^'"]+)['"]/i);
    if (!urlMatch?.[1]) continue;
    const downloadUrl = decodeHtmlEntities(urlMatch[1]).replace(/^http:/i, 'https:');
    const dataId = block.match(/data-id=["'](\d+)["']/i)?.[1] ?? '';
    const fileId = dataId || decodeCdmFileId(downloadUrl) || downloadUrl;
    if (seenFiles.has(fileId)) continue;
    seenFiles.add(fileId);

    const nameMatch = block.match(/<strong>([\s\S]*?)<\/strong>/i);
    const rawName = nameMatch?.[1] ? stripTags(nameMatch[1]) : `paper-${fileId}.pdf`;
    const dateRaw = block.match(/class=["']sp-cdm-r-file-date["'][^>]*>([\s\S]*?)<\/span>/i)?.[1] ?? '';
    const sizeRaw = block.match(/class=["']sp-cdm-r-file-size["'][^>]*>([\s\S]*?)<\/span>/i)?.[1] ?? '';
    const dateLabel = stripTags(dateRaw).replace(/^Modified\s+on\s+/i, '').trim();
    const sizeLabel = stripTags(sizeRaw);

    const meta = parseIntranetMeta(rawName);
    const codeNorm = normalizeCode(meta.code);
    const titleNorm = normalizeTitle(meta.title);
    const matchedCurrentSem = subjects.some(s => {
      const sCode = normalizeCode(s.code);
      if (codeNorm && sCode) return codeNorm === sCode;
      if (codeNorm) return false;
      const sTitle = normalizeTitle(s.name);
      return sTitle.length >= 6 && titleNorm.includes(sTitle);
    });

    files.push({
      fileId,
      name: rawName,
      title: meta.title,
      code: meta.code,
      examType: meta.examType,
      variant: meta.variant,
      dateLabel,
      sizeLabel,
      downloadUrl,
      matchedCurrentSem,
    });
  }

  return {
    pid,
    fetchedAt: Date.now(),
    folders,
    files,
  };
}

export function tagCurrentSemesterFiles(
  listing: IntranetListing,
  subjects: Subject[] = []
): IntranetListing {
  if (subjects.length === 0) return listing;
  return {
    ...listing,
    files: listing.files.map(f => {
      const codeNorm = normalizeCode(f.code);
      const titleNorm = normalizeTitle(f.title);
      const matched = subjects.some(s => {
        const sCode = normalizeCode(s.code);
        if (codeNorm && sCode && codeNorm === sCode) return true;
        const sTitle = normalizeTitle(s.name);
        return sTitle.length >= 6 && titleNorm.includes(sTitle);
      });
      return matched === f.matchedCurrentSem ? f : { ...f, matchedCurrentSem: matched };
    }),
  };
}

function formEncode(data: Record<string, string>): string {
  return Object.entries(data)
    .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(v)}`)
    .join('&');
}

function readSetCookieHeader(headers: Headers): string | string[] | null {
  const anyHeaders = headers as Headers & { getSetCookie?: () => string[] };
  if (typeof anyHeaders.getSetCookie === 'function') {
    const arr = anyHeaders.getSetCookie();
    if (arr && arr.length > 0) return arr;
  }
  return headers.get('set-cookie');
}

function resolveIntranetUrl(location: string, from: string): string {
  const next = new URL(location.trim(), from).toString().replace(/^http:/i, 'https:');
  if (!next.startsWith(INTRANET_ORIGIN)) {
    throw new Error('Unexpected redirect outside SRMAP Intranet.');
  }
  return next;
}

function tryResolveIntranetUrl(raw: string, from: string): string | null {
  try {
    const cleaned = decodeHtmlEntities(raw.trim().replace(/\\\//g, '/'));
    if (!cleaned || /^javascript:/i.test(cleaned) || cleaned === '#') return null;
    const parsed = new URL(cleaned, from);
    // Unwrap Google Docs / Office viewer links pointing back to SRMAP Intranet PDFs.
    if (!parsed.origin.startsWith(INTRANET_ORIGIN)) {
      const inner = parsed.searchParams.get('url') ?? parsed.searchParams.get('src');
      if (inner) return tryResolveIntranetUrl(inner, from);
      return null;
    }
    const normalized = parsed.toString().replace(/^http:/i, 'https:');
    return normalized.startsWith(INTRANET_ORIGIN) ? normalized : null;
  } catch {
    return null;
  }
}

function parseRefreshHeaderUrl(header: string | null): string | null {
  if (!header) return null;
  const m = header.match(/url\s*=\s*['"]?([^'";]+)['"]?/i);
  return m?.[1]?.trim() || null;
}

function decodeAsciiSnippet(bytes: Uint8Array | null, maxBytes = MAX_REDIRECT_HTML_BYTES): string {
  if (!bytes || bytes.byteLength === 0) return '';
  const limit = Math.min(bytes.byteLength, maxBytes);
  let out = '';
  const chunk = 0x4000;
  for (let i = 0; i < limit; i += chunk) {
    const end = Math.min(i + chunk, limit);
    const codes: number[] = [];
    for (let j = i; j < end; j += 1) {
      const b = bytes[j];
      codes.push(b === 9 || b === 10 || b === 13 || (b >= 32 && b <= 126) ? b : 32);
    }
    out += String.fromCharCode(...codes);
  }
  return out;
}

export function extractPdfBytes(bytes: Uint8Array | null): Uint8Array | null {
  if (!bytes || bytes.byteLength < 128) return null;
  const scanLimit = Math.min(bytes.byteLength - 6, 4096);
  for (let i = 0; i <= scanLimit; i += 1) {
    if (
      bytes[i] === 0x25 && // %
      bytes[i + 1] === 0x50 && // P
      bytes[i + 2] === 0x44 && // D
      bytes[i + 3] === 0x46 && // F
      bytes[i + 4] === 0x2d && // -
      bytes[i + 5] >= 0x30 &&
      bytes[i + 5] <= 0x39
    ) {
      const remaining = bytes.byteLength - i;
      if (remaining < 128) return null;
      return i === 0 ? bytes : bytes.slice(i);
    }
  }
  return null;
}

export function extractPdfUrlFromHtml(html: string, baseUrl: string = INTRANET_EXAMS_URL): string | null {
  if (!html) return null;
  const unescaped = decodeHtmlEntities(html.replace(/\\\//g, '/'));
  const patterns = [
    /<meta[^>]+http-equiv=["']?refresh["']?[^>]+content=["'][^"']*url\s*=\s*([^"';>\s]+)/i,
    /(?:window\.)?location(?:\.href)?\s*=\s*['"]([^'"]+)['"]/i,
    /location\.(?:replace|assign)\(\s*['"]([^'"]+)['"]\s*\)/i,
    /<(?:iframe|embed)[^>]+src=["']([^"']+\.pdf(?:\?[^"']*)?)["']/i,
    /<object[^>]+data=["']([^"']+\.pdf(?:\?[^"']*)?)["']/i,
    /href=["']([^"']*\/wp-content\/uploads\/[^"']+\.pdf(?:\?[^"']*)?)["']/i,
    /["'](https?:\/\/intranet\.srmap\.edu\.in\/wp-content\/uploads\/[^"'\s<>]+\.pdf(?:\?[^"'\s<>]*)?)["']/i,
    /(https?:\/\/intranet\.srmap\.edu\.in\/wp-content\/uploads\/[^\s"'<>]+\.pdf(?:\?[^\s"'<>]*)?)/i,
    /href=["']([^"']*cdm-download-file-id=[^"']+)["']/i,
    /src=["']([^"']*docs\.google\.com\/[^"']*url=[^"']+)["']/i,
  ];
  for (const re of patterns) {
    const m = unescaped.match(re);
    if (!m?.[1]) continue;
    const resolved = tryResolveIntranetUrl(m[1], baseUrl);
    if (!resolved) continue;
    if (/\.pdf(?:$|\?)/i.test(resolved) || /cdm-download-file-id=/i.test(resolved)) {
      return resolved;
    }
  }
  return null;
}

export function describeDownloadFailure(
  status: number,
  contentType: string,
  bytes: Uint8Array | null,
  text: string
): string {
  const size = bytes ? bytes.byteLength : text.length;
  const typeLabel = contentType ? contentType.split(';', 1)[0].trim() : 'unknown';
  const rawBody = text || (size > 0 && size <= 4096 ? decodeAsciiSnippet(bytes, 4096) : '');
  const snippet = stripTags(rawBody)
    .replace(/(?:cookie|nonce|password|pwd|token|auth)\s*[:=]\s*\S+/gi, '[redacted]')
    .slice(0, 96);
  const details = [`HTTP ${status || 0}`, typeLabel, `${size}B`].join(', ');
  return snippet
    ? `Could not download PDF (${details}: "${snippet}"). Sign in again and retry.`
    : `Could not download PDF (${details}). Sign in again and retry.`;
}

async function fetchWithJar(
  url: string,
  jar: Record<string, string>,
  opts: { method?: 'GET' | 'POST'; body?: string; ajax?: boolean; referer?: string; binary?: boolean } = {}
): Promise<{
  status: number;
  url: string;
  text: string;
  bytes: Uint8Array | null;
  contentType: string;
  cookies: Record<string, string>;
}> {
  let currentUrl = url;
  let method = opts.method ?? 'GET';
  let body = opts.body;
  let cookies = { ...jar };

  const controller = new AbortController();
  const timeoutMs = opts.binary ? BINARY_TIMEOUT_MS : REQUEST_TIMEOUT_MS;
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    for (let hop = 0; hop <= 6; hop += 1) {
      const headers: Record<string, string> = {
        'User-Agent': USER_AGENT,
        Accept: opts.binary
          ? 'application/pdf,application/octet-stream,*/*;q=0.8'
          : 'text/html,application/xhtml+xml,*/*;q=0.8',
        Referer: opts.referer ?? INTRANET_EXAMS_URL,
      };
      if (method === 'POST') {
        headers['Content-Type'] = 'application/x-www-form-urlencoded; charset=UTF-8';
        headers.Origin = INTRANET_ORIGIN;
      }
      if (opts.ajax) {
        headers['X-Requested-With'] = 'XMLHttpRequest';
      }
      const cookieStr = serializeCookies(cookies);
      if (cookieStr) headers.Cookie = cookieStr;

      const res = await fetch(currentUrl, {
        method,
        headers,
        body: method === 'POST' ? (body ?? '') : undefined,
        credentials: 'omit',
        redirect: 'manual',
        signal: controller.signal,
      });
      cookies = mergeSetCookies(cookies, readSetCookieHeader(res.headers));

      const location = res.headers.get('location') ?? parseRefreshHeaderUrl(res.headers.get('refresh'));
      if ((REDIRECTS.has(res.status) || res.headers.get('refresh')) && location) {
        currentUrl = resolveIntranetUrl(location, currentUrl);
        if (res.status < 307 || !REDIRECTS.has(res.status)) {
          method = 'GET';
          body = undefined;
        }
        continue;
      }

      const contentType = (res.headers.get('content-type') ?? '').toLowerCase();
      if (opts.binary) {
        const bytes = new Uint8Array(await res.arrayBuffer());
        const pdf = extractPdfBytes(bytes);
        if (pdf) {
          return { status: res.status, url: currentUrl, text: '', bytes: pdf, contentType, cookies };
        }
        const text = bytes.byteLength <= MAX_REDIRECT_HTML_BYTES ? decodeAsciiSnippet(bytes) : '';
        return { status: res.status, url: currentUrl, text, bytes, contentType, cookies };
      }
      const text = await res.text();
      return { status: res.status, url: currentUrl, text, bytes: null, contentType, cookies };
    }
    throw new Error('Too many redirects from SRMAP Intranet.');
  } catch (err) {
    if (controller.signal.aborted) {
      throw new Error('SRMAP Intranet timed out. Connect to campus Wi-Fi or retry.');
    }
    if (err instanceof Error && /network|fetch|failed/i.test(err.message)) {
      throw new Error('Cannot reach intranet.srmap.edu.in. Try campus Wi-Fi or check your connection.');
    }
    throw err;
  } finally {
    clearTimeout(timer);
  }
}

export async function loginIntranet(username: string, password: string): Promise<IntranetSession> {
  const user = username.trim();
  if (!user || !password) throw new Error('Enter your Intranet ID and password.');

  // Step 1: prime WordPress test cookie & any WAF cookie.
  const prime = await fetchWithJar(`${INTRANET_LOGIN_URL}?redirect_to=%2Fexaminations%2F`, {});
  let jar = prime.cookies;

  // Step 2: submit WordPress credentials.
  const loginRes = await fetchWithJar(INTRANET_LOGIN_URL, jar, {
    method: 'POST',
    body: formEncode({
      log: user,
      pwd: password,
      'wp-submit': 'Log In',
      redirect_to: '/examinations/',
      testcookie: '1',
      rememberme: 'forever',
    }),
    referer: `${INTRANET_LOGIN_URL}?redirect_to=%2Fexaminations%2F`,
  });
  jar = loginRes.cookies;

  if (!hasWpLoggedInCookie(jar) && loginRes.url.includes('wp-login.php')) {
    const errMatch = loginRes.text.match(/id=["']login_error["'][^>]*>([\s\S]*?)<\/div>/i);
    const errText = errMatch?.[1] ? stripTags(errMatch[1]) : 'Invalid Intranet ID or password.';
    throw new Error(errText);
  }

  let uid = extractWpUid(loginRes.text);
  if (!uid) {
    const examsRes = await fetchWithJar(INTRANET_EXAMS_URL, jar);
    jar = examsRes.cookies;
    uid = extractWpUid(examsRes.text);
  }

  const session: IntranetSession = {
    username: user,
    password,
    uid: uid || '0',
    cookies: jar,
  };
  saveIntranetSession(session);
  return session;
}

function looksLoggedOutHtml(html: string, url: string): boolean {
  if (url.includes('wp-login.php')) return true;
  const trimmed = html.trim();
  if (!trimmed || trimmed === '0' || trimmed === '-1') return true;
  return /name=["']loginform["']|id=["']loginform["']/i.test(trimmed);
}

export async function fetchIntranetFolder(
  pid: number,
  subjects: Subject[] = []
): Promise<IntranetListing> {
  let session = getStoredIntranetSession();
  if (!session) throw new Error('AUTH_REQUIRED');

  const requestList = async (sess: IntranetSession) =>
    fetchWithJar(INTRANET_AJAX_URL, sess.cookies, {
      method: 'POST',
      ajax: true,
      referer: INTRANET_EXAMS_URL,
      body: formEncode({
        action: 'cdm_premium_public_file_list',
        uid: sess.uid || '0',
        pid: String(pid),
        'atts[template]': 'responsive',
        'atts[pid]': String(ROOT_EXAMS_PID),
        'atts[search]': '1',
        _: String(Date.now()),
      }),
    });

  let res = await requestList(session);
  if (looksLoggedOutHtml(res.text, res.url) || res.status === 401 || res.status === 403) {
    session = await loginIntranet(session.username, session.password);
    res = await requestList(session);
    if (looksLoggedOutHtml(res.text, res.url)) {
      throw new Error('Intranet session expired. Please sign in again.');
    }
  } else {
    session = { ...session, cookies: res.cookies };
    saveIntranetSession(session);
  }

  if (res.status < 200 || res.status >= 300) {
    throw new Error(`Intranet returned HTTP ${res.status}.`);
  }

  const listing = parseCdmListing(pid, res.text, subjects);
  await writeCachedIntranetListing(listing);
  return listing;
}

// Offline PDF storage for Intranet papers.
function pdfDir(): Directory {
  const dir = new Directory(Paths.document, 'student-portal', 'intranet-pdfs');
  dir.create({ intermediates: true, idempotent: true });
  return dir;
}

function localFileNameFor(fileId: string): string {
  const safe = fileId.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 48) || 'paper';
  return `intranet-${safe}.pdf`;
}

function safeDownloadName(raw: string): string {
  const cleaned = raw.trim().replace(/[^a-zA-Z0-9._-]/g, '_').replace(/_+/g, '_');
  const base = cleaned || 'intranet_paper.pdf';
  return base.toLowerCase().endsWith('.pdf') ? base : `${base}.pdf`;
}

function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

export function getIntranetDownloadsMap(): DownloadedIntranetMap {
  const raw = readJson<DownloadedIntranetMap>('document', DL_META_PATH, DL_META_NAME);
  if (!raw || typeof raw !== 'object') return {};
  const verified: DownloadedIntranetMap = {};
  const dir = pdfDir();
  for (const [id, entry] of Object.entries(raw)) {
    if (!entry?.localName) continue;
    try {
      const f = new File(dir, entry.localName);
      if (f.exists) verified[id] = entry;
    } catch {
      // Skip missing files.
    }
  }
  return verified;
}

export async function removeOfflineIntranetPdf(fileId: string): Promise<DownloadedIntranetMap> {
  try {
    const f = new File(pdfDir(), localFileNameFor(fileId));
    if (f.exists) f.delete();
  } catch {
    // Ignore errors.
  }
  const map = getIntranetDownloadsMap();
  delete map[fileId];
  await writeJson('document', DL_META_PATH, DL_META_NAME, map);
  return map;
}

async function ensureIntranetPdfLocal(file: IntranetFileItem): Promise<{
  uri: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  bytes: Uint8Array;
}> {
  const localName = localFileNameFor(file.fileId);
  const existing = new File(pdfDir(), localName);
  const map = getIntranetDownloadsMap();
  if (existing.exists) {
    const rawBytes = await existing.bytes();
    const cachedPdf = extractPdfBytes(rawBytes);
    if (cachedPdf) {
      return {
        uri: existing.uri,
        fileName: map[file.fileId]?.fileName || safeDownloadName(file.name),
        mimeType: 'application/pdf',
        sizeBytes: cachedPdf.byteLength,
        bytes: cachedPdf,
      };
    }
  }

  let session = getStoredIntranetSession();
  if (!session) throw new Error('Sign in to Intranet first to download this PDF.');

  const downloadWithHtmlFollow = async (
    startUrl: string,
    jar: Record<string, string>
  ): Promise<{
    pdf: Uint8Array | null;
    status: number;
    url: string;
    contentType: string;
    bytes: Uint8Array | null;
    text: string;
    cookies: Record<string, string>;
  }> => {
    let target = startUrl;
    let cookies = { ...jar };
    const visited = new Set<string>();
    for (let step = 0; step < 3; step += 1) {
      visited.add(target);
      const attempt = await fetchWithJar(target, cookies, {
        binary: true,
        referer: INTRANET_EXAMS_URL,
      });
      cookies = attempt.cookies;
      const pdf = extractPdfBytes(attempt.bytes);
      if (pdf) {
        return { pdf, status: attempt.status, url: attempt.url, contentType: attempt.contentType, bytes: attempt.bytes, text: '', cookies };
      }
      const nextUrl = extractPdfUrlFromHtml(attempt.text, attempt.url);
      if (nextUrl && !visited.has(nextUrl)) {
        target = nextUrl;
        continue;
      }
      return { pdf: null, status: attempt.status, url: attempt.url, contentType: attempt.contentType, bytes: attempt.bytes, text: attempt.text, cookies };
    }
    return { pdf: null, status: 0, url: target, contentType: '', bytes: null, text: '', cookies };
  };

  let res = await downloadWithHtmlFollow(file.downloadUrl, session.cookies);
  session = { ...session, cookies: res.cookies };

  const shouldRelogin =
    !res.pdf &&
    (res.status === 401 ||
      res.status === 403 ||
      looksLoggedOutHtml(res.text, res.url));

  if (shouldRelogin) {
    // Only re-authenticate when the response actually looks logged out to avoid unnecessary login alerts.
    session = await loginIntranet(session.username, session.password);
    res = await downloadWithHtmlFollow(file.downloadUrl, session.cookies);
    session = { ...session, cookies: res.cookies };
  }

  // Authenticated fallback: resolve direct file URL via SP CDM's preview endpoint for numeric file IDs.
  if (!res.pdf && /^\d+$/.test(file.fileId) && hasWpLoggedInCookie(session.cookies)) {
    const viewUrl = `${INTRANET_AJAX_URL}?action=cdm_view_file&id=${encodeURIComponent(file.fileId)}`;
    const viewRes = await fetchWithJar(viewUrl, session.cookies, {
      ajax: true,
      referer: INTRANET_EXAMS_URL,
    });
    session = { ...session, cookies: viewRes.cookies };
    const resolvedPdfUrl = extractPdfUrlFromHtml(viewRes.text, viewRes.url);
    if (resolvedPdfUrl) {
      res = await downloadWithHtmlFollow(resolvedPdfUrl, session.cookies);
      session = { ...session, cookies: res.cookies };
    }
  }

  if (!res.pdf) {
    throw new Error(describeDownloadFailure(res.status, res.contentType, res.bytes, res.text));
  }
  saveIntranetSession(session);
  const pdfBytes = res.pdf;
  if (pdfBytes.byteLength > MAX_DOWNLOAD_BYTES) {
    throw new Error('This PDF exceeds 50 MB.');
  }

  const displayName = safeDownloadName(file.name);
  await existing.write(pdfBytes);
  const nextMap: DownloadedIntranetMap = {
    ...map,
    [file.fileId]: {
      fileId: file.fileId,
      fileName: displayName,
      localName,
      sizeBytes: pdfBytes.byteLength,
      savedAt: Date.now(),
      title: file.title,
      code: file.code,
    },
  };
  await writeJson('document', DL_META_PATH, DL_META_NAME, nextMap);

  return {
    uri: existing.uri,
    fileName: displayName,
    mimeType: 'application/pdf',
    sizeBytes: pdfBytes.byteLength,
    bytes: pdfBytes,
  };
}

export async function loadIntranetPdfForPreview(file: IntranetFileItem): Promise<DrivePreviewPayload> {
  const local = await ensureIntranetPdfLocal(file);
  if (local.bytes.byteLength <= MAX_INLINE_PREVIEW_BYTES) {
    return {
      kind: 'pdf',
      fileName: local.fileName,
      mimeType: 'application/pdf',
      uri: local.uri,
      sizeBytes: local.sizeBytes,
      base64: bytesToBase64(local.bytes),
    };
  }
  return {
    kind: 'other',
    fileName: local.fileName,
    mimeType: 'application/pdf',
    uri: local.uri,
    sizeBytes: local.sizeBytes,
  };
}

export async function saveIntranetPdfToDownloads(file: IntranetFileItem): Promise<{
  fileName: string;
  location: string;
  savedDirectly: boolean;
}> {
  const local = await ensureIntranetPdfLocal(file);
  return saveLocalToDownloadsOrShare(local.uri, local.mimeType, local.fileName);
}
