import { Directory, File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import type { MobileAttachment } from './classroomApi';
import {
  connectGoogleWithScopes,
  DRIVE_READ_SCOPE,
  getGoogleAccessToken,
  googleFetchJson,
  hasGoogleScopes,
} from './googleAuth';

const MAX_DOWNLOAD_BYTES = 50 * 1024 * 1024;

function isDriveId(value?: string): boolean {
  return !!value && /^[a-zA-Z0-9_-]{15,}$/.test(value);
}

export function extractDriveFileId(url: string, fallbackId?: string): string | null {
  const patterns = [
    /drive\.google\.com\/file\/d\/([a-zA-Z0-9_-]+)/i,
    /docs\.google\.com\/(?:document|spreadsheets|presentation|drawings)\/d\/([a-zA-Z0-9_-]+)/i,
    /[?&]id=([a-zA-Z0-9_-]+)/i,
  ];
  for (const re of patterns) {
    const m = url.match(re);
    if (m?.[1]) return m[1];
  }
  if (isDriveId(fallbackId) && /drive\.google\.com|docs\.google\.com/i.test(url)) {
    return fallbackId as string;
  }
  return null;
}

export function getPreviewUrl(attachment: MobileAttachment): string {
  const url = attachment.url;
  if (attachment.type === 'YouTube') {
    const ytMatch = url.match(/(?:youtube\.com\/watch\?v=|youtu\.be\/)([a-zA-Z0-9_-]{6,})/i);
    if (ytMatch?.[1]) {
      return `https://www.youtube.com/embed/${ytMatch[1]}?playsinline=1&rel=0`;
    }
    return url;
  }
  const docsMatch = url.match(/docs\.google\.com\/(document|spreadsheets|presentation)\/d\/([a-zA-Z0-9_-]+)/i);
  if (docsMatch?.[1] && docsMatch?.[2]) {
    return `https://docs.google.com/${docsMatch[1].toLowerCase()}/d/${docsMatch[2]}/preview`;
  }
  const driveId = extractDriveFileId(url, attachment.id);
  if (driveId) {
    return `https://drive.google.com/file/d/${driveId}/preview`;
  }
  return url;
}

export function canNativeDownload(attachment: MobileAttachment): boolean {
  return (attachment.type === 'PDF' || attachment.type === 'Drive') && !!extractDriveFileId(attachment.url, attachment.id);
}

function safeName(raw: string, fallbackExt = ''): string {
  const cleaned = raw.trim().replace(/[^a-zA-Z0-9._-]/g, '_');
  if (!cleaned) return `document${fallbackExt}`;
  if (fallbackExt && !cleaned.toLowerCase().endsWith(fallbackExt.toLowerCase())) {
    return `${cleaned}${fallbackExt}`;
  }
  return cleaned;
}

interface DriveMeta {
  id?: string;
  name?: string;
  mimeType?: string;
  size?: string;
}

export async function downloadAndOpenDriveDocument(attachment: MobileAttachment): Promise<{ fileName: string; uri: string }> {
  const fileId = extractDriveFileId(attachment.url, attachment.id);
  if (!fileId) {
    throw new Error('This attachment is a web link, not a Google Drive file.');
  }

  if (!hasGoogleScopes([DRIVE_READ_SCOPE])) {
    const granted = await connectGoogleWithScopes([DRIVE_READ_SCOPE]);
    if (!granted) {
      throw new Error('Drive read permission cancelled.');
    }
  }

  const loadMeta = () =>
    googleFetchJson<DriveMeta>(
      `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}?fields=id,name,mimeType,size&supportsAllDrives=true`
    );

  let meta: DriveMeta;
  try {
    meta = await loadMeta();
  } catch (err) {
    const status = (err as { status?: number })?.status;
    if (status === 403) {
      const granted = await connectGoogleWithScopes([DRIVE_READ_SCOPE]);
      if (!granted) throw err;
      meta = await loadMeta();
    } else {
      throw err;
    }
  }

  const sizeBytes = Number(meta.size || 0);
  if (sizeBytes > MAX_DOWNLOAD_BYTES) {
    throw new Error('File is over 50 MB. Tap Open in Drive to view or stream it.');
  }

  const rawMime = meta.mimeType || 'application/octet-stream';
  const isGoogleNative = rawMime.startsWith('application/vnd.google-apps.');
  const targetMime = isGoogleNative ? 'application/pdf' : rawMime;
  const downloadUrl = isGoogleNative
    ? `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}/export?mimeType=application%2Fpdf`
    : `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}?alt=media&supportsAllDrives=true`;

  let token = await getGoogleAccessToken();
  let res = await fetch(downloadUrl, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (res.status === 401) {
    token = await getGoogleAccessToken(token);
    res = await fetch(downloadUrl, {
      headers: { Authorization: `Bearer ${token}` },
    });
  }
  if (!res.ok) {
    let detail = '';
    try {
      const errBody = (await res.json()) as { error?: { message?: string } };
      if (errBody?.error?.message) detail = ` ${errBody.error.message}`;
    } catch {
      // Keep status fallback.
    }
    throw new Error(`Could not download document (${res.status}).${detail}`);
  }

  const buffer = await res.arrayBuffer();
  const ext = isGoogleNative ? '.pdf' : attachment.type === 'PDF' ? '.pdf' : '';
  const fileName = safeName(meta.name || attachment.title, ext);
  const dir = new Directory(Paths.cache, 'student-portal', 'classroom-docs');
  dir.create({ intermediates: true, idempotent: true });
  const file = new File(dir, fileName);
  await file.write(new Uint8Array(buffer));

  const canShare = await Sharing.isAvailableAsync();
  if (canShare) {
    await Sharing.shareAsync(file.uri, {
      mimeType: targetMime,
      dialogTitle: fileName,
    });
  }

  return { fileName, uri: file.uri };
}
