import { Directory, File, Paths } from 'expo-file-system';
import { saveLocalToDownloadsOrShare, type DrivePreviewPayload } from '@/features/google';
import { readJson, writeJson } from '@/storage/files';
import { resolvePaperPdf, type PyqPaper } from './soraApi';

const MAX_DOWNLOAD_BYTES = 50 * 1024 * 1024;
const MAX_INLINE_PREVIEW_BYTES = 18 * 1024 * 1024;
const META_PATH = ['pyq'];
const META_NAME = 'downloads';

export interface DownloadedPyqEntry {
  uuid: string;
  fileName: string;
  localName: string;
  sizeBytes: number;
  savedAt: number;
  code: string;
  title: string;
  examLabel: string;
}

export type DownloadedPyqMap = Record<string, DownloadedPyqEntry>;

function pdfDir(): Directory {
  const dir = new Directory(Paths.document, 'student-portal', 'pyq-pdfs');
  dir.create({ intermediates: true, idempotent: true });
  return dir;
}

function safeFileName(raw: string): string {
  const cleaned = raw.trim().replace(/[^a-zA-Z0-9._-]/g, '_').replace(/_+/g, '_');
  const base = cleaned || 'question_paper.pdf';
  return base.toLowerCase().endsWith('.pdf') ? base : `${base}.pdf`;
}

function localFileNameFor(uuid: string): string {
  return `${uuid.replace(/[^a-zA-Z0-9-]/g, '')}.pdf`;
}

function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const sub = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode(...sub);
  }
  return btoa(binary);
}

function looksLikePdf(bytes: Uint8Array): boolean {
  if (bytes.byteLength < 1024) return false;
  // "%PDF" magic header.
  return bytes[0] === 0x25 && bytes[1] === 0x50 && bytes[2] === 0x44 && bytes[3] === 0x46;
}

export function formatPdfSize(bytes?: number): string {
  if (!bytes || bytes <= 0) return '';
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function getDownloadedPyqMap(): DownloadedPyqMap {
  const raw = readJson<DownloadedPyqMap>('document', META_PATH, META_NAME);
  if (!raw || typeof raw !== 'object') return {};
  const verified: DownloadedPyqMap = {};
  const dir = pdfDir();
  for (const [uuid, entry] of Object.entries(raw)) {
    if (!entry?.localName) continue;
    try {
      const f = new File(dir, entry.localName);
      if (f.exists) verified[uuid] = entry;
    } catch {
      // Skip unreadable entries.
    }
  }
  return verified;
}

async function saveDownloadedPyqMap(map: DownloadedPyqMap): Promise<void> {
  await writeJson('document', META_PATH, META_NAME, map);
}

export function getOfflinePdfFile(uuid: string): File | null {
  try {
    const file = new File(pdfDir(), localFileNameFor(uuid));
    return file.exists ? file : null;
  } catch {
    return null;
  }
}

export async function removeOfflinePyq(uuid: string): Promise<DownloadedPyqMap> {
  const file = getOfflinePdfFile(uuid);
  if (file) {
    try {
      file.delete();
    } catch {
      // Ignore deletion errors.
    }
  }
  const map = getDownloadedPyqMap();
  delete map[uuid];
  await saveDownloadedPyqMap(map);
  return map;
}

export async function ensurePyqPdfLocal(paper: PyqPaper): Promise<{
  uri: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  bytes: Uint8Array;
  fromCache: boolean;
}> {
  const existingFile = getOfflinePdfFile(paper.uuid);
  const metaMap = getDownloadedPyqMap();
  const meta = metaMap[paper.uuid];
  if (existingFile) {
    const bytes = await existingFile.bytes();
    if (looksLikePdf(bytes)) {
      return {
        uri: existingFile.uri,
        fileName: meta?.fileName || safeFileName(`${paper.code ? `${paper.code}_` : ''}${paper.title}_${paper.year || 'PYQ'}.pdf`),
        mimeType: 'application/pdf',
        sizeBytes: bytes.byteLength,
        bytes,
        fromCache: true,
      };
    }
  }

  const resolved = await resolvePaperPdf(paper);
  if (resolved.sizeBytes > MAX_DOWNLOAD_BYTES) {
    throw new Error('This PDF is over 50 MB. Open it on SORA instead.');
  }
  const res = await fetch(resolved.url);
  if (!res.ok) {
    throw new Error(`Could not download PDF (HTTP ${res.status}).`);
  }
  const buffer = await res.arrayBuffer();
  const bytes = new Uint8Array(buffer);
  if (bytes.byteLength > MAX_DOWNLOAD_BYTES) {
    throw new Error('This PDF is over 50 MB. Open it on SORA instead.');
  }
  if (!looksLikePdf(bytes)) {
    throw new Error('SORA returned an invalid PDF file. Please try again.');
  }

  const localName = localFileNameFor(paper.uuid);
  const displayName = safeFileName(
    resolved.pdfName || `${resolved.extractedCode ? `${resolved.extractedCode}_` : ''}${paper.title}_${paper.year || 'PYQ'}.pdf`
  );
  const target = new File(pdfDir(), localName);
  await target.write(bytes);

  const nextMap: DownloadedPyqMap = {
    ...metaMap,
    [paper.uuid]: {
      uuid: paper.uuid,
      fileName: displayName,
      localName,
      sizeBytes: bytes.byteLength,
      savedAt: Date.now(),
      code: resolved.extractedCode || paper.code,
      title: paper.title,
      examLabel: paper.examLabel,
    },
  };
  await saveDownloadedPyqMap(nextMap);

  return {
    uri: target.uri,
    fileName: displayName,
    mimeType: 'application/pdf',
    sizeBytes: bytes.byteLength,
    bytes,
    fromCache: false,
  };
}

export async function loadPyqForPreview(paper: PyqPaper): Promise<DrivePreviewPayload> {
  const local = await ensurePyqPdfLocal(paper);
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

export async function savePyqToDownloads(paper: PyqPaper): Promise<{
  fileName: string;
  location: string;
  savedDirectly: boolean;
}> {
  const local = await ensurePyqPdfLocal(paper);
  return saveLocalToDownloadsOrShare(local.uri, local.mimeType, local.fileName);
}
