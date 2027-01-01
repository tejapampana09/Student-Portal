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

export interface MobileEmailAttachment {
  id: string;
  filename: string;
  mimeType: string;
  size: number;
  attachmentId?: string;
  inlineData?: string;
  contentId?: string;
  isInline: boolean;
}

export interface MobileInlineImage {
  contentId?: string;
  filename: string;
  mimeType: string;
  dataUri: string;
}

export interface MobileEmailDetail {
  html: string;
  plain: string;
  inlineImages: MobileInlineImage[];
  attachments: MobileEmailAttachment[];
}

interface GmailListResponse {
  messages?: { id?: string; threadId?: string }[];
}

interface GmailHeader {
  name?: string;
  value?: string;
}

interface GmailPart {
  partId?: string;
  filename?: string;
  mimeType?: string;
  headers?: GmailHeader[];
  body?: { size?: number; data?: string; attachmentId?: string };
  parts?: GmailPart[];
}

interface GmailMessageResponse {
  id?: string;
  threadId?: string;
  snippet?: string;
  labelIds?: string[];
  internalDate?: string;
  payload?: GmailPart;
}

interface GmailAttachmentResponse {
  size?: number;
  data?: string;
}

const MAX_INLINE_IMAGES = 6;
const MAX_INLINE_IMAGE_BYTES = 4 * 1024 * 1024;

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

function normalizeBase64(data: string): string {
  const norm = data.replace(/-/g, '+').replace(/_/g, '/').replace(/\s+/g, '');
  const pad = norm.length % 4 === 0 ? '' : '='.repeat(4 - (norm.length % 4));
  return norm + pad;
}

function decodeBase64Url(data: string): string {
  try {
    const bin = atob(normalizeBase64(data));
    const bytes = Uint8Array.from(bin, c => c.charCodeAt(0));
    return new TextDecoder('utf-8').decode(bytes);
  } catch {
    return '';
  }
}

function getHeader(headers: GmailHeader[] | undefined, name: string): string {
  return headers?.find(h => h.name?.toLowerCase() === name.toLowerCase())?.value ?? '';
}

function cleanCid(raw: string): string {
  return raw.trim().replace(/^<|>$/g, '').toLowerCase();
}

function collectParts(part?: GmailPart): {
  plain: string;
  html: string;
  inlineCandidates: MobileEmailAttachment[];
  attachments: MobileEmailAttachment[];
} {
  let plain = '';
  let html = '';
  const inlineCandidates: MobileEmailAttachment[] = [];
  const attachments: MobileEmailAttachment[] = [];
  let seq = 0;

  const walk = (node?: GmailPart) => {
    if (!node) return;
    const mime = (node.mimeType ?? '').toLowerCase();
    const filename = (node.filename ?? '').trim();
    const contentId = cleanCid(getHeader(node.headers, 'Content-ID'));
    const disposition = getHeader(node.headers, 'Content-Disposition').toLowerCase();
    const isImage = mime.startsWith('image/');
    const isInline =
      disposition.includes('inline') ||
      (!!contentId && isImage) ||
      (isImage && !disposition.includes('attachment'));

    if (mime === 'text/plain' && node.body?.data && !filename) {
      if (!plain) plain = decodeBase64Url(node.body.data);
    } else if (mime === 'text/html' && node.body?.data && !filename) {
      if (!html) html = decodeBase64Url(node.body.data);
    } else if ((filename || contentId || (isImage && (node.body?.attachmentId || node.body?.data))) && !mime.startsWith('multipart/')) {
      seq += 1;
      const item: MobileEmailAttachment = {
        id: node.partId || `${seq}-${filename || contentId || mime}`,
        filename: filename || (isImage ? `image-${seq}.${mime.split('/')[1]?.replace(/[^a-z0-9]/g, '') || 'jpg'}` : `attachment-${seq}`),
        mimeType: mime || 'application/octet-stream',
        size: node.body?.size ?? 0,
        attachmentId: node.body?.attachmentId,
        inlineData: node.body?.data ? normalizeBase64(node.body.data) : undefined,
        contentId: contentId || undefined,
        isInline,
      };
      if (isImage && isInline) {
        inlineCandidates.push(item);
      } else {
        attachments.push(item);
        if (isImage && contentId) inlineCandidates.push(item);
      }
    }

    for (const child of node.parts ?? []) {
      walk(child);
    }
  };

  walk(part);
  return { plain, html, inlineCandidates, attachments };
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function sanitizeEmailHtml(rawHtml: string): string {
  return rawHtml
    .replace(/<script[\s\S]*?<\/script>/gi, '')
    .replace(/<iframe[\s\S]*?<\/iframe>/gi, '')
    .replace(/<object[\s\S]*?<\/object>/gi, '')
    .replace(/<embed[^>]*>/gi, '')
    .replace(/<form[\s\S]*?<\/form>/gi, '')
    .replace(/\son[a-z]+\s*=\s*"[^"]*"/gi, '')
    .replace(/\son[a-z]+\s*=\s*'[^']*'/gi, '')
    .replace(/\son[a-z]+\s*=\s*[^\s>]+/gi, '')
    .replace(/href\s*=\s*("|')javascript:[^"']*\1/gi, 'href="#"');
}

export function formatPlainTextAsHtml(plain: string, hasInlineImages: boolean): string {
  let cleaned = plain.replace(/\r\n/g, '\n');
  if (hasInlineImages) {
    cleaned = cleaned.replace(/\[image:[^\]]*\]\s*/gi, '');
  }
  // Remove ugly Gmail plain-text duplicate phone/mailto angle brackets like "+91-9110555614 <+91%2091105%2055614>".
  cleaned = cleaned.replace(/<(?:\+?\d[\d%\s-]{6,})>/g, '');
  cleaned = cleaned.replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim();

  let html = escapeHtml(cleaned);
  // Convert *bold* markers commonly generated by Gmail's text/plain serializer.
  html = html.replace(/\*([^*\n]{1,80})\*/g, '<strong>$1</strong>');
  // Linkify URLs and emails cleanly.
  html = html.replace(
    /(https?:\/\/[^\s<]+)/gi,
    url => `<a href="${url}">${url}</a>`
  );
  html = html.replace(
    /\b([A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,})\b/g,
    '<a href="mailto:$1">$1</a>'
  );
  return `<div class="plain-body">${html.replace(/\n/g, '<br/>')}</div>`;
}

export function injectInlineImages(
  html: string,
  inlineImages: MobileInlineImage[]
): { html: string; unusedImages: MobileInlineImage[] } {
  const used = new Set<number>();
  const replaced = html.replace(
    /(src\s*=\s*["'])cid:([^"']+)(["'])/gi,
    (match, prefix: string, rawCid: string, suffix: string) => {
      const key = cleanCid(rawCid);
      const idx = inlineImages.findIndex((img, i) => {
        if (used.has(i)) return false;
        if (!img.contentId) return false;
        return img.contentId === key || img.contentId.includes(key) || key.includes(img.contentId);
      });
      if (idx === -1) return match;
      used.add(idx);
      return `${prefix}${inlineImages[idx].dataUri}${suffix}`;
    }
  );
  const unusedImages = inlineImages.filter((_, i) => !used.has(i));
  return { html: replaced, unusedImages };
}

export function buildEmailHtmlDocument(
  detail: MobileEmailDetail,
  isDark: boolean,
  highlightText = ''
): string {
  const hasHtml = !!detail.html.trim();
  const baseBody = hasHtml
    ? sanitizeEmailHtml(detail.html)
    : formatPlainTextAsHtml(detail.plain, detail.inlineImages.length > 0);

  const { html: withCids, unusedImages } = injectInlineImages(baseBody, detail.inlineImages);

  const galleryHtml = unusedImages.length
    ? `<div class="inline-gallery">${unusedImages
        .map(
          img =>
            `<figure class="inline-fig"><img src="${img.dataUri}" alt="${escapeHtml(img.filename)}" /></figure>`
        )
        .join('')}</div>`
    : '';

  const bg = isDark ? '#0B1220' : '#FFFFFF';
  const fg = isDark ? '#E2E8F0' : '#1E293B';
  const link = isDark ? '#60A5FA' : '#2563EB';
  const border = isDark ? '#1E293B' : '#E2E8F0';
  // Many HTML university circulars specify dark inline text on transparent cells; keep HTML email surface light so formatting stays legible.
  const surfaceBg = hasHtml ? '#FFFFFF' : bg;
  const surfaceFg = hasHtml ? '#1E293B' : fg;
  const surfaceLink = hasHtml ? '#2563EB' : link;
  const needle = highlightText.trim();
  const highlightScript = needle.length >= 5
    ? `<script>(function(){try{var q=${JSON.stringify(needle)}.toLowerCase();var w=document.createTreeWalker(document.querySelector('.email-shell'),NodeFilter.SHOW_TEXT,null);var nodes=[];var n;while((n=w.nextNode())){if(n.nodeValue&&n.nodeValue.toLowerCase().indexOf(q)>=0)nodes.push(n);}var first=null;var count=0;nodes.forEach(function(node){var text=node.nodeValue;var lower=text.toLowerCase();var idx=0;var frag=document.createDocumentFragment();var found;while((found=lower.indexOf(q,idx))>=0){if(found>idx)frag.appendChild(document.createTextNode(text.slice(idx,found)));var m=document.createElement('mark');m.className='roll-mark';m.textContent=text.slice(found,found+q.length);frag.appendChild(m);if(!first)first=m;count++;idx=found+q.length;}if(idx<text.length)frag.appendChild(document.createTextNode(text.slice(idx)));node.parentNode.replaceChild(frag,node);});if(count>0&&first){var banner=document.createElement('div');banner.className='roll-banner';banner.textContent='Found '+${JSON.stringify(needle)}+' ('+count+' match'+(count===1?'':'es')+') — jumped to first';document.body.insertBefore(banner,document.body.firstChild);setTimeout(function(){first.scrollIntoView({behavior:'smooth',block:'center'});},150);}}catch(e){}})();</script>`
    : '';

  return `<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=3.0" />
<style>
  html, body {
    margin: 0;
    padding: 0;
    background: ${bg};
    color: ${fg};
    font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
    font-size: 14.5px;
    line-height: 1.62;
    word-wrap: break-word;
    overflow-wrap: break-word;
    -webkit-text-size-adjust: 100%;
  }
  .email-shell {
    margin: 0;
    padding: ${hasHtml ? '14px' : '16px 18px 28px'};
    background: ${surfaceBg};
    color: ${surfaceFg};
    border-radius: ${hasHtml ? '14px' : '0'};
    overflow-x: auto;
  }
  .email-shell a { color: ${surfaceLink}; text-decoration: underline; word-break: break-word; }
  .email-shell img { max-width: 100% !important; height: auto !important; border-radius: 8px; }
  .email-shell table { max-width: 100% !important; border-collapse: collapse; }
  .email-shell blockquote {
    margin: 10px 0;
    padding-left: 12px;
    border-left: 3px solid ${border};
    opacity: 0.85;
  }
  .plain-body strong { font-weight: 700; }
  .roll-mark { background: #FDE047; color: #0F172A; font-weight: 700; padding: 1px 3px; border-radius: 4px; }
  .roll-banner { background: #FEF3C7; color: #92400E; font-size: 12px; font-weight: 700; padding: 8px 12px; border-bottom: 1px solid #FDE68A; position: sticky; top: 0; z-index: 9; }
  .inline-gallery {
    margin-top: 14px;
    display: flex;
    flex-direction: column;
    gap: 12px;
  }
  .inline-fig {
    margin: 0;
    padding: 0;
    border-radius: 12px;
    overflow: hidden;
    border: 1px solid ${border};
    background: #FFFFFF;
  }
  .inline-fig img {
    display: block;
    width: 100%;
    height: auto;
  }
</style>
</head>
<body>
  <div class="email-shell">
    ${withCids}
    ${galleryHtml}
  </div>
  ${highlightScript}
</body>
</html>`;
}

function parseFrom(raw: string): { name: string; email: string } {
  const emailMatch = raw.match(/<([^>]+)>/);
  const email = emailMatch ? emailMatch[1].trim() : raw.trim();
  const name = raw.replace(/<[^>]+>/g, '').replace(/"/g, '').trim() || email;
  return { name, email };
}

export async function fetchGmailMessages(query = 'in:inbox', maxResults = 25): Promise<MobileEmailItem[]> {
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
      const subject = getHeader(headers, 'Subject') || '(No Subject)';
      const parsedFrom = parseFrom(getHeader(headers, 'From') || 'Unknown');
      const { date, timestamp } = formatDate(getHeader(headers, 'Date'), msg.internalDate);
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

export async function fetchGmailMessagesDelta(
  existing: MobileEmailItem[],
  query = 'in:inbox',
  maxResults = 30
): Promise<{ messages: MobileEmailItem[]; addedCount: number }> {
  const encodedQ = encodeURIComponent(query);
  const list = await googleFetchJson<GmailListResponse>(
    `https://gmail.googleapis.com/gmail/v1/users/me/messages?maxResults=${maxResults}&q=${encodedQ}`
  );
  const ids = (list.messages ?? []).map(m => m.id).filter((id): id is string => !!id);
  if (!ids.length) return { messages: existing, addedCount: 0 };

  const cachedById = new Map(existing.map(m => [m.id, m]));
  const missingIds = ids.filter(id => !cachedById.has(id));
  const fetched: MobileEmailItem[] = [];

  const batchSize = 5;
  for (let i = 0; i < missingIds.length; i += batchSize) {
    const batch = missingIds.slice(i, i + batchSize);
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
      const subject = getHeader(headers, 'Subject') || '(No Subject)';
      const parsedFrom = parseFrom(getHeader(headers, 'From') || 'Unknown');
      const { date, timestamp } = formatDate(getHeader(headers, 'Date'), msg.internalDate);
      const hay = `${subject} ${parsedFrom.name} ${parsedFrom.email}`.toLowerCase();
      const isImportant =
        hay.includes('srmap') ||
        hay.includes('cdc') ||
        hay.includes('exam') ||
        hay.includes('placement') ||
        hay.includes('hall ticket') ||
        hay.includes('urgent') ||
        hay.includes('otp');
      fetched.push({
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

  for (const item of fetched) cachedById.set(item.id, item);
  const merged = ids
    .map(id => cachedById.get(id))
    .filter((item): item is MobileEmailItem => !!item)
    .sort((a, b) => b.timestamp - a.timestamp);

  return { messages: merged, addedCount: fetched.length };
}

export async function fetchAttachmentBase64(messageId: string, attachment: MobileEmailAttachment): Promise<string> {
  if (attachment.inlineData) return attachment.inlineData;
  if (!attachment.attachmentId) throw new Error('Attachment data is unavailable.');
  const res = await googleFetchJson<GmailAttachmentResponse>(
    `https://gmail.googleapis.com/gmail/v1/users/me/messages/${messageId}/attachments/${encodeURIComponent(attachment.attachmentId)}`
  );
  if (!res.data) throw new Error('Attachment payload was empty.');
  return normalizeBase64(res.data);
}

export async function fetchGmailMessageDetail(messageId: string): Promise<MobileEmailDetail> {
  const msg = await googleFetchJson<GmailMessageResponse>(
    `https://gmail.googleapis.com/gmail/v1/users/me/messages/${messageId}?format=full`
  );
  const { plain, html, inlineCandidates, attachments } = collectParts(msg.payload);

  const fetchable = inlineCandidates
    .filter(item => item.size <= MAX_INLINE_IMAGE_BYTES)
    .slice(0, MAX_INLINE_IMAGES);

  const resolved = await Promise.allSettled(
    fetchable.map(async item => {
      const b64 = await fetchAttachmentBase64(messageId, item);
      return {
        contentId: item.contentId,
        filename: item.filename,
        mimeType: item.mimeType,
        dataUri: `data:${item.mimeType};base64,${b64}`,
      } satisfies MobileInlineImage;
    })
  );

  const inlineImages: MobileInlineImage[] = [];
  for (const r of resolved) {
    if (r.status === 'fulfilled') inlineImages.push(r.value);
  }

  return {
    html,
    plain: plain || msg.snippet || '',
    inlineImages,
    attachments,
  };
}

export function formatFileSize(bytes: number): string {
  if (!bytes || bytes <= 0) return '';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}
