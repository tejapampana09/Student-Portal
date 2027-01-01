import { googleFetchJson } from './googleAuth';

export interface MobileEmailItem {
  id: string;
  threadId: string;
  from: string;
  fromEmail: string;
  subject: string;
  snippet: string;
  date: string;
  timestamp: number;
  unread: boolean;
  isImportant: boolean;
}

interface GmailListResponse {
  messages?: { id?: string; threadId?: string }[];
}

interface GmailHeader {
  name?: string;
  value?: string;
}

interface GmailPart {
  mimeType?: string;
  body?: { data?: string };
  parts?: GmailPart[];
}

interface GmailMessageResponse {
  id?: string;
  threadId?: string;
  snippet?: string;
  labelIds?: string[];
  internalDate?: string;
  payload?: GmailPart & { headers?: GmailHeader[] };
}

function formatDate(raw: string, internalDate?: string): { date: string; timestamp: number } {
  const ts = internalDate ? Number(internalDate) : Date.parse(raw);
  if (!Number.isFinite(ts) || ts <= 0) return { date: raw, timestamp: 0 };
  const d = new Date(ts);
  const now = new Date();
  const sameDay = d.toDateString() === now.toDateString();
  try {
    return {
      date: sameDay
        ? d.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })
        : d.toLocaleDateString('en-IN', { month: 'short', day: 'numeric' }),
      timestamp: ts,
    };
  } catch {
    return { date: d.toISOString().slice(0, 10), timestamp: ts };
  }
}

function decodeBase64Url(data: string): string {
  try {
    const norm = data.replace(/-/g, '+').replace(/_/g, '/');
    const pad = norm.length % 4 === 0 ? '' : '='.repeat(4 - (norm.length % 4));
    const bin = atob(norm + pad);
    const bytes = Uint8Array.from(bin, c => c.charCodeAt(0));
    return new TextDecoder('utf-8').decode(bytes);
  } catch {
    return '';
  }
}

function stripHtml(html: string): string {
  return html
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/p>/gi, '\n\n')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .replace(/[ \t]{2,}/g, ' ')
    .trim();
}

function findBody(part?: GmailPart): { plain: string; html: string } {
  let plain = '';
  let html = '';
  if (!part) return { plain, html };
  if (part.mimeType === 'text/plain' && part.body?.data) {
    plain = decodeBase64Url(part.body.data);
  } else if (part.mimeType === 'text/html' && part.body?.data) {
    html = decodeBase64Url(part.body.data);
  }
  for (const child of part.parts ?? []) {
    const nested = findBody(child);
    if (!plain && nested.plain) plain = nested.plain;
    if (!html && nested.html) html = nested.html;
  }
  return { plain, html };
}

function parseFrom(raw: string): { name: string; email: string } {
  const emailMatch = raw.match(/<([^>]+)>/);
  const email = emailMatch ? emailMatch[1].trim() : raw.trim();
  const name = raw.replace(/<[^>]+>/g, '').replace(/"/g, '').trim() || email;
  return { name, email };
}

export async function fetchGmailMessages(query = 'in:inbox', maxResults = 20): Promise<MobileEmailItem[]> {
  const encodedQ = encodeURIComponent(query);
  const list = await googleFetchJson<GmailListResponse>(
    `https://gmail.googleapis.com/gmail/v1/users/me/messages?maxResults=${maxResults}&q=${encodedQ}`
  );
  const ids = (list.messages ?? []).map(m => m.id).filter((id): id is string => !!id);
  if (!ids.length) return [];

  const results: MobileEmailItem[] = [];
  const batchSize = 5;
  for (let i = 0; i < ids.length; i += batchSize) {
    const batch = ids.slice(i, i + batchSize);
    const details = await Promise.allSettled(
      batch.map(id =>
        googleFetchJson<GmailMessageResponse>(
          `https://gmail.googleapis.com/gmail/v1/users/me/messages/${id}?format=metadata&metadataHeaders=Subject&metadataHeaders=From&metadataHeaders=Date`
        )
      )
    );
    for (const item of details) {
      if (item.status !== 'fulfilled') continue;
      const msg = item.value;
      const msgId = msg.id;
      if (!msgId) continue;
      const headers = msg.payload?.headers ?? [];
      const header = (name: string) =>
        headers.find(h => h.name?.toLowerCase() === name.toLowerCase())?.value ?? '';
      const subject = header('Subject') || '(No Subject)';
      const parsedFrom = parseFrom(header('From') || 'Unknown');
      const { date, timestamp } = formatDate(header('Date'), msg.internalDate);
      const hay = `${subject} ${parsedFrom.name} ${parsedFrom.email}`.toLowerCase();
      const isImportant =
        hay.includes('srmap') ||
        hay.includes('cdc') ||
        hay.includes('exam') ||
        hay.includes('placement') ||
        hay.includes('hall ticket') ||
        hay.includes('urgent') ||
        hay.includes('otp');

      results.push({
        id: msgId,
        threadId: msg.threadId || msgId,
        from: parsedFrom.name,
        fromEmail: parsedFrom.email,
        subject,
        snippet: (msg.snippet ?? '').replace(/\s+/g, ' ').trim(),
        date,
        timestamp,
        unread: (msg.labelIds ?? []).includes('UNREAD'),
        isImportant,
      });
    }
  }

  return results.sort((a, b) => b.timestamp - a.timestamp);
}

export async function fetchGmailBody(messageId: string): Promise<string> {
  const msg = await googleFetchJson<GmailMessageResponse>(
    `https://gmail.googleapis.com/gmail/v1/users/me/messages/${messageId}?format=full`
  );
  const { plain, html } = findBody(msg.payload);
  if (plain.trim()) return plain.trim();
  if (html.trim()) return stripHtml(html);
  return msg.snippet || 'No readable body found for this email.';
}
