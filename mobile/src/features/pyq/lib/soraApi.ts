import type { Subject } from '@/portal/types';
import { readJson, writeJson } from '@/storage/files';

export const SORA_BASE = 'https://sora.srmap.edu.in';
export const PYQ_COMMUNITY_ID = 'a94bb181-f5f8-4687-b958-b87f9320bf07';

const PAGE_SIZE = 100;
const MAX_PAGES = 20;
const CACHE_AREA = 'document' as const;
const CACHE_PATH = ['pyq'];
const CACHE_NAME = 'catalog';
const STALE_AFTER_MS = 6 * 60 * 60 * 1000;

export type PyqSemester = 'Odd' | 'Even' | 'Other';
export type PyqExamType = 'End Term' | 'Mid Term' | 'Other';
export type PyqScope = 'all' | 'mine' | 'offline';

export interface PyqPaper {
  uuid: string;
  handle: string;
  title: string;
  code: string;
  department: string;
  abstract: string;
  issuedDate: string;
  year: string;
  semester: PyqSemester;
  examLabel: string;
  accessionedAt: string;
  uri: string;
  bitstreamUuid?: string;
  pdfName?: string;
  sizeBytes?: number;
}

export interface PyqSubjectFolder {
  key: string;
  code: string;
  codes: string[];
  title: string;
  department: string;
  papers: PyqPaper[];
  years: string[];
  semesters: PyqSemester[];
  matchedCurrentSem: boolean;
  matchLabel?: string;
  downloadedCount: number;
  latestDate: string;
  acronym: string;
}

export interface PyqCache {
  syncedAt: number;
  totalElements: number;
  topUuid: string;
  topAccessionedAt: string;
  papers: PyqPaper[];
}

export interface PyqSyncResult {
  cache: PyqCache;
  addedCount: number;
  skipped: boolean;
}

interface SoraMetaEntry {
  value?: string;
}

interface SoraRawItem {
  uuid?: string;
  handle?: string;
  name?: string;
  metadata?: Record<string, SoraMetaEntry[] | undefined>;
}

interface SoraSearchResponse {
  _embedded?: {
    searchResult?: {
      page?: {
        totalElements?: number;
        totalPages?: number;
      };
      _embedded?: {
        objects?: {
          _embedded?: {
            indexableObject?: SoraRawItem;
          };
        }[];
      };
    };
  };
}

interface SoraBitstream {
  uuid?: string;
  name?: string;
  sizeBytes?: number;
}

interface SoraBundle {
  name?: string;
  _embedded?: {
    bitstreams?: {
      _embedded?: {
        bitstreams?: SoraBitstream[];
      };
    };
  };
}

interface SoraItemDetailResponse {
  _embedded?: {
    bundles?: {
      _embedded?: {
        bundles?: SoraBundle[];
      };
    };
  };
}

const KEEP_UPPER = new Set([
  'AI', 'ML', 'DL', 'NLP', 'DBMS', 'RDBMS', 'OS', 'CN', 'COA', 'DAA', 'DSA',
  'VLSI', 'FPGA', 'CMOS', 'DSP', 'CAD', 'CAM', 'PCB', 'IOT', 'SQL', 'HTML',
  'CSS', 'PHP', 'XML', 'API', 'GPU', 'CPU', 'EV', 'HVAC', 'GIS', 'FEM',
  'CFD', 'MEMS', 'RF', 'IC', 'DC', 'AC', 'II', 'III', 'IV', 'V', 'VI',
  'VII', 'VIII', 'I', 'UI', 'UX', 'SRM', 'AP', 'CSE', 'ECE', 'EEE', 'ME',
  'CE', 'IT', 'BBA', 'MBA', 'BTECH', 'MTECH',
]);

const SMALL_WORDS = new Set(['and', 'of', 'the', 'for', 'in', 'to', 'on', 'at', 'with', 'by', 'a', 'an']);

const MONTH_NAMES = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

function metaFirst(item: SoraRawItem, key: string): string {
  const arr = item.metadata?.[key];
  const val = arr?.[0]?.value;
  return typeof val === 'string' ? val.trim() : '';
}

export function normalizeCode(raw?: string | null): string {
  if (!raw) return '';
  return raw.toUpperCase().replace(/[^A-Z0-9]/g, '');
}

export function formatCodeDisplay(raw?: string | null): string {
  if (!raw) return '';
  const cleaned = raw.trim().replace(/\s+/g, ' ').toUpperCase();
  const m = cleaned.match(/^([A-Z]{2,5})[- ]?(\d{3}[A-Z]?)$/);
  return m ? `${m[1]} ${m[2]}` : cleaned;
}

export function normalizeTitle(raw?: string | null): string {
  if (!raw) return '';
  return raw
    .toLowerCase()
    .replace(/&/g, ' ')
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter(w => w && !SMALL_WORDS.has(w))
    .join(' ');
}

export function makeAcronym(title: string): string {
  return title
    .replace(/&/g, ' ')
    .replace(/[^a-zA-Z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter(w => w && !SMALL_WORDS.has(w.toLowerCase()))
    .map(w => w[0].toLowerCase())
    .join('');
}

export function prettyTitle(raw: string): string {
  const trimmed = raw.trim().replace(/\s+/g, ' ');
  if (!trimmed) return 'Untitled Paper';
  return trimmed
    .split(' ')
    .map((word, idx) => {
      const bare = word.replace(/[^A-Za-z0-9]/g, '');
      const upper = bare.toUpperCase();
      if (KEEP_UPPER.has(upper)) return word.toUpperCase();
      if (/^[A-Z]{2,5}\d{3}/.test(bare)) return word.toUpperCase();
      // Preserve intentional internal camel/mixed acronyms like IoT, eCommerce, B.Tech, Ph.D.
      if (/[a-z][A-Z]/.test(word) || /\.[A-Za-z]/.test(word)) return word;
      const lower = word.toLowerCase();
      if (idx > 0 && SMALL_WORDS.has(bare.toLowerCase())) return lower;
      return lower.charAt(0).toUpperCase() + lower.slice(1);
    })
    .join(' ');
}

export function parsePaperDetails(paper: Pick<PyqPaper, 'title' | 'abstract' | 'pdfName'>): {
  examType: PyqExamType;
  variant: string;
} {
  const combined = `${paper.title} ${paper.abstract} ${paper.pdfName ?? ''}`;
  const lower = combined.toLowerCase();

  let examType: PyqExamType = 'Other';
  if (/\bmid[\s-]*(?:term|sem|semester|exam)\b/.test(lower)) {
    examType = 'Mid Term';
  } else if (/\bend[\s-]*(?:term|sem|semester|exam)\b/.test(lower)) {
    examType = 'End Term';
  } else if (paper.pdfName) {
    // SORA's End Term repository files without an explicit "Mid" marker are End Term papers.
    examType = 'End Term';
  }

  let variant = '';
  const f = paper.pdfName ?? '';
  if (/(?:^|[^A-Za-z0-9])QP[-\s]?II(?=$|[^A-Za-z0-9])/i.test(f)) variant = 'Set II';
  else if (/(?:^|[^A-Za-z0-9])QP[-\s]?I(?=$|[^A-Za-z0-9])/i.test(f)) variant = 'Set I';
  else if (/[-_\s]RR[-_\s]/i.test(f) || /(?:^|[^A-Za-z0-9])re[\s-]*reg/i.test(lower)) variant = 'Re-Reg (RR)';
  else if (/(?:^|[^A-Za-z0-9])Ph\.?D(?=$|[^A-Za-z0-9])/i.test(f)) variant = 'Ph.D';
  else if (/(?:^|[^A-Za-z0-9])M\.?Tech(?=$|[^A-Za-z0-9])/i.test(f)) variant = 'M.Tech';
  else if (/(?:^|[^A-Za-z0-9])B\.?Sc(?=$|[^A-Za-z0-9])/i.test(f)) variant = 'B.Sc';

  return { examType, variant };
}

export function extractCodeFromText(text?: string | null): string {
  if (!text) return '';
  const m = text.match(/(?:^|[^A-Za-z0-9])([A-Za-z]{2,5})\s*[-_ ]?\s*(\d{3}[A-Za-z]?)(?=$|[^A-Za-z0-9])/);
  if (!m) return '';
  const prefix = m[1].toUpperCase();
  // Avoid matching common exam words or years like DEC 2025 / SEM 101.
  if (['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC', 'SEM', 'END', 'MID', 'REV', 'SET'].includes(prefix)) {
    return '';
  }
  return `${prefix} ${m[2].toUpperCase()}`;
}

export function parseExamInfo(issuedDate: string, abstractText: string): {
  year: string;
  semester: PyqSemester;
  examLabel: string;
} {
  const dateMatch = issuedDate.match(/^(\d{4})(?:-(\d{2}))?/);
  let year = dateMatch?.[1] ?? '';
  const monthNum = dateMatch?.[2] ? Number(dateMatch[2]) : 0;
  const absLower = abstractText.toLowerCase();

  if (!year) {
    const absYear = abstractText.match(/\b(20\d{2})\b/);
    year = absYear?.[1] ?? '';
  }

  let semester: PyqSemester = 'Other';
  if (/\bodd\s*sem/.test(absLower) || /\b(oct|nov|dec|jan)\b/.test(absLower)) {
    semester = 'Odd';
  } else if (/\beven\s*sem/.test(absLower) || /\b(apr|may|jun|feb|mar)\b/.test(absLower)) {
    semester = 'Even';
  } else if (monthNum >= 10 || monthNum === 1) {
    semester = 'Odd';
  } else if (monthNum >= 3 && monthNum <= 7) {
    semester = 'Even';
  }

  const monthLabel = monthNum >= 1 && monthNum <= 12 ? MONTH_NAMES[monthNum - 1] : '';
  const parts: string[] = [];
  if (semester !== 'Other') parts.push(`${semester} Sem`);
  if (monthLabel && year) parts.push(`${monthLabel} ${year}`);
  else if (year) parts.push(year);

  return {
    year,
    semester,
    examLabel: parts.join(' · ') || 'Previous Paper',
  };
}

export function parseSoraItem(raw: SoraRawItem): PyqPaper | null {
  const uuid = raw.uuid?.trim();
  if (!uuid) return null;
  const rawTitle = metaFirst(raw, 'dc.title') || raw.name?.trim() || 'Untitled Paper';
  const rawCode = metaFirst(raw, 'dc.identifier.other');
  const code = formatCodeDisplay(rawCode);
  const department = metaFirst(raw, 'dc.contributor.author');
  const abstract = metaFirst(raw, 'dc.description.abstract');
  const issuedDate = metaFirst(raw, 'dc.date.issued');
  const accessionedAt = metaFirst(raw, 'dc.date.accessioned');
  const handle = raw.handle?.trim() ?? '';
  const uri = metaFirst(raw, 'dc.identifier.uri') || (handle ? `${SORA_BASE}/handle/${handle}` : `${SORA_BASE}/items/${uuid}`);
  const exam = parseExamInfo(issuedDate, abstract);

  return {
    uuid,
    handle,
    title: prettyTitle(rawTitle),
    code,
    department,
    abstract,
    issuedDate,
    year: exam.year,
    semester: exam.semester,
    examLabel: exam.examLabel,
    accessionedAt,
    uri,
  };
}

export function shortDepartment(dept: string): string {
  if (!dept) return '';
  return dept
    .replace(/^Department of\s+/i, '')
    .replace(/^Dept\.? of\s+/i, '')
    .replace(/\s*[-–]\s*SEAS$/i, '')
    .replace(/\s*[-–]\s*PSB$/i, '')
    .replace(/\s*[-–]\s*ESLA$/i, '')
    .trim();
}

export function buildPdfContentUrl(bitstreamUuid: string): string {
  return `${SORA_BASE}/server/api/core/bitstreams/${encodeURIComponent(bitstreamUuid)}/content`;
}

export function loadPyqCache(): PyqCache | null {
  const cached = readJson<PyqCache>(CACHE_AREA, CACHE_PATH, CACHE_NAME);
  if (!cached || !Array.isArray(cached.papers)) return null;
  return cached;
}

export function isPyqCacheStale(cache: PyqCache | null): boolean {
  if (!cache || cache.papers.length === 0) return true;
  return Date.now() - cache.syncedAt > STALE_AFTER_MS;
}

function savePyqCache(cache: PyqCache): Promise<void> {
  return writeJson(CACHE_AREA, CACHE_PATH, CACHE_NAME, cache);
}

export function patchCachedPaper(
  uuid: string,
  patch: Partial<Pick<PyqPaper, 'bitstreamUuid' | 'pdfName' | 'sizeBytes' | 'code'>>
): PyqCache | null {
  const cache = loadPyqCache();
  if (!cache) return null;
  let changed = false;
  const papers = cache.papers.map(p => {
    if (p.uuid !== uuid) return p;
    changed = true;
    return { ...p, ...patch };
  });
  if (!changed) return cache;
  const updated: PyqCache = { ...cache, papers };
  void savePyqCache(updated);
  return updated;
}

async function fetchSearchPage(page: number): Promise<{
  totalElements: number;
  totalPages: number;
  papers: PyqPaper[];
}> {
  const url = `${SORA_BASE}/server/api/discover/search/objects?scope=${PYQ_COMMUNITY_ID}&dsoType=item&size=${PAGE_SIZE}&page=${page}&sort=dc.date.accessioned,DESC`;
  const res = await fetch(url, { headers: { Accept: 'application/json' } });
  if (!res.ok) {
    throw new Error(`SORA returned HTTP ${res.status}. Please retry shortly.`);
  }
  const data = (await res.json()) as SoraSearchResponse;
  const result = data._embedded?.searchResult;
  const objects = result?._embedded?.objects ?? [];
  const papers: PyqPaper[] = [];
  for (const obj of objects) {
    const raw = obj._embedded?.indexableObject;
    if (!raw) continue;
    const parsed = parseSoraItem(raw);
    if (parsed) papers.push(parsed);
  }
  return {
    totalElements: result?.page?.totalElements ?? papers.length,
    totalPages: Math.min(result?.page?.totalPages ?? 1, MAX_PAGES),
    papers,
  };
}

export async function syncPyqCatalog(force = false): Promise<PyqSyncResult> {
  const existing = loadPyqCache();
  const existingById = new Map((existing?.papers ?? []).map(p => [p.uuid, p]));

  const first = await fetchSearchPage(0);
  const topPaper = first.papers[0];
  const topUuid = topPaper?.uuid ?? '';
  const topAccessionedAt = topPaper?.accessionedAt ?? '';

  if (
    !force &&
    existing &&
    existing.papers.length > 0 &&
    existing.totalElements === first.totalElements &&
    existing.topUuid === topUuid &&
    existing.topAccessionedAt === topAccessionedAt
  ) {
    const refreshed: PyqCache = { ...existing, syncedAt: Date.now() };
    await savePyqCache(refreshed);
    return { cache: refreshed, addedCount: 0, skipped: true };
  }

  const all: PyqPaper[] = [...first.papers];
  const remaining: number[] = [];
  for (let p = 1; p < first.totalPages; p += 1) remaining.push(p);

  // Fetch two pages at a time to stay polite to the university repository.
  for (let i = 0; i < remaining.length; i += 2) {
    const batch = remaining.slice(i, i + 2);
    const results = await Promise.all(batch.map(p => fetchSearchPage(p)));
    for (const r of results) all.push(...r.papers);
  }

  const seen = new Set<string>();
  let addedCount = 0;
  const merged: PyqPaper[] = [];
  for (const paper of all) {
    if (seen.has(paper.uuid)) continue;
    seen.add(paper.uuid);
    const prev = existingById.get(paper.uuid);
    if (!prev) {
      addedCount += 1;
      merged.push(paper);
    } else {
      merged.push({
        ...paper,
        code: paper.code || prev.code,
        bitstreamUuid: prev.bitstreamUuid,
        pdfName: prev.pdfName,
        sizeBytes: prev.sizeBytes,
      });
    }
  }

  const cache: PyqCache = {
    syncedAt: Date.now(),
    totalElements: first.totalElements,
    topUuid,
    topAccessionedAt,
    papers: merged,
  };
  await savePyqCache(cache);
  return { cache, addedCount, skipped: false };
}

export async function resolvePaperPdf(paper: PyqPaper): Promise<{
  bitstreamUuid: string;
  pdfName: string;
  sizeBytes: number;
  url: string;
  extractedCode: string;
}> {
  if (paper.bitstreamUuid && paper.pdfName) {
    return {
      bitstreamUuid: paper.bitstreamUuid,
      pdfName: paper.pdfName,
      sizeBytes: paper.sizeBytes ?? 0,
      url: buildPdfContentUrl(paper.bitstreamUuid),
      extractedCode: paper.code,
    };
  }

  const res = await fetch(`${SORA_BASE}/server/api/core/items/${encodeURIComponent(paper.uuid)}?embed=bundles/bitstreams`, {
    headers: { Accept: 'application/json' },
  });
  if (!res.ok) {
    throw new Error(`Could not fetch PDF link from SORA (HTTP ${res.status}).`);
  }
  const detail = (await res.json()) as SoraItemDetailResponse;
  const bundles = detail._embedded?.bundles?._embedded?.bundles ?? [];
  const original = bundles.find(b => (b.name ?? '').toUpperCase() === 'ORIGINAL') ?? bundles[0];
  const bitstreams = original?._embedded?.bitstreams?._embedded?.bitstreams ?? [];
  const pdf = bitstreams.find(b => (b.name ?? '').toLowerCase().endsWith('.pdf')) ?? bitstreams[0];
  if (!pdf?.uuid) {
    throw new Error('No PDF attachment found for this paper on SORA.');
  }
  const pdfName = pdf.name?.trim() || `${paper.code || 'PYQ'}_${paper.title}.pdf`;
  const sizeBytes = Number(pdf.sizeBytes ?? 0);
  const extractedCode = paper.code || extractCodeFromText(pdfName);

  patchCachedPaper(paper.uuid, {
    bitstreamUuid: pdf.uuid,
    pdfName,
    sizeBytes,
    ...(extractedCode && !paper.code ? { code: extractedCode } : {}),
  });

  return {
    bitstreamUuid: pdf.uuid,
    pdfName,
    sizeBytes,
    url: buildPdfContentUrl(pdf.uuid),
    extractedCode,
  };
}

function matchCurrentSubject(
  folderCodesNorm: Set<string>,
  folderTitleNorm: string,
  subjects: Subject[]
): { subject: Subject; byCode: boolean } | undefined {
  if (folderCodesNorm.size > 0) {
    const byCode = subjects.find(s => {
      const norm = normalizeCode(s.code);
      return !!norm && folderCodesNorm.has(norm);
    });
    if (byCode) return { subject: byCode, byCode: true };
  }
  if (folderTitleNorm.length >= 4) {
    const exact = subjects.find(s => normalizeTitle(s.name) === folderTitleNorm);
    if (exact) return { subject: exact, byCode: false };
  }
  return undefined;
}

export function groupPapersIntoFolders(
  papers: PyqPaper[],
  currentSubjects: Subject[] = [],
  offlineUuids: ReadonlySet<string> = new Set()
): PyqSubjectFolder[] {
  // Group all variants of the same subject title (e.g. CSE 302, CSC 302 & uncoded OS) into ONE clean folder.
  const buckets = new Map<string, PyqPaper[]>();
  for (const p of papers) {
    const tNorm = normalizeTitle(p.title);
    const key = tNorm ? `title:${tNorm}` : (p.code ? `code:${normalizeCode(p.code)}` : `item:${p.uuid}`);
    let list = buckets.get(key);
    if (!list) {
      list = [];
      buckets.set(key, list);
    }
    list.push(p);
  }

  const folders: PyqSubjectFolder[] = [];
  for (const [key, list] of buckets.entries()) {
    const sorted = [...list].sort((a, b) =>
      (b.issuedDate || b.year).localeCompare(a.issuedDate || a.year) ||
      (b.accessionedAt || '').localeCompare(a.accessionedAt || '')
    );
    const rawTitle = sorted.find(p => p.title && p.title !== 'Untitled Paper')?.title ?? sorted[0].title;
    const title = prettyTitle(rawTitle);
    const folderTitleNorm = normalizeTitle(title);

    const codeSet = new Map<string, string>();
    for (const p of sorted) {
      const norm = normalizeCode(p.code);
      if (norm && !codeSet.has(norm)) codeSet.set(norm, formatCodeDisplay(p.code));
    }
    const folderCodesNorm = new Set(codeSet.keys());
    const match = matchCurrentSubject(folderCodesNorm, folderTitleNorm, currentSubjects);
    const matchedCodeNorm = match ? normalizeCode(match.subject.code) : '';
    const codes = Array.from(codeSet.entries())
      .sort(([a], [b]) => (a === matchedCodeNorm ? -1 : b === matchedCodeNorm ? 1 : a.localeCompare(b)))
      .map(([, display]) => display);

    const code = codes[0] ?? '';
    const department = sorted.find(p => !!p.department)?.department ?? '';
    const years = Array.from(new Set(sorted.map(p => p.year).filter(Boolean))).sort((a, b) => b.localeCompare(a));
    const semesters = Array.from(new Set(sorted.map(p => p.semester)));
    const downloadedCount = sorted.filter(p => offlineUuids.has(p.uuid)).length;
    const latestDate = sorted[0]?.issuedDate || sorted[0]?.year || '';

    folders.push({
      key,
      code,
      codes,
      title,
      department,
      papers: sorted,
      years,
      semesters,
      matchedCurrentSem: !!match,
      matchLabel: match ? match.subject.code : undefined,
      downloadedCount,
      latestDate,
      acronym: makeAcronym(title),
    });
  }

  return folders.sort((a, b) => {
    if (a.matchedCurrentSem !== b.matchedCurrentSem) return a.matchedCurrentSem ? -1 : 1;
    if (a.matchedCurrentSem && b.matchedCurrentSem) {
      const aExact = Boolean(a.matchLabel) && a.codes.some(c => normalizeCode(c) === normalizeCode(a.matchLabel));
      const bExact = Boolean(b.matchLabel) && b.codes.some(c => normalizeCode(c) === normalizeCode(b.matchLabel));
      if (aExact !== bExact) return aExact ? -1 : 1;
    }
    return a.title.localeCompare(b.title);
  });
}

export function collectAvailableYears(papers: PyqPaper[]): string[] {
  return Array.from(new Set(papers.map(p => p.year).filter(Boolean))).sort((a, b) => b.localeCompare(a));
}

export function filterPyqFolders(
  folders: PyqSubjectFolder[],
  opts: {
    query?: string;
    year?: string;
    semester?: 'All' | PyqSemester;
    scope?: PyqScope;
    offlineUuids?: ReadonlySet<string>;
  }
): PyqSubjectFolder[] {
  const rawQuery = (opts.query ?? '').trim().toLowerCase();
  const compactQuery = rawQuery.replace(/[^a-z0-9]/g, '');
  const year = opts.year && opts.year !== 'All' ? opts.year : '';
  const semester = opts.semester && opts.semester !== 'All' ? opts.semester : '';
  const scope = opts.scope ?? 'all';
  const offline = opts.offlineUuids ?? new Set<string>();

  const out: PyqSubjectFolder[] = [];
  for (const folder of folders) {
    if (scope === 'mine' && !folder.matchedCurrentSem) continue;
    if (scope === 'offline' && folder.downloadedCount === 0) continue;

    if (rawQuery) {
      const titleLower = folder.title.toLowerCase();
      const deptLower = folder.department.toLowerCase();
      const matchesCode =
        compactQuery.length >= 2 &&
        folder.codes.some(c => normalizeCode(c).toLowerCase().includes(compactQuery));
      const matchesFolder =
        titleLower.includes(rawQuery) ||
        deptLower.includes(rawQuery) ||
        matchesCode ||
        (compactQuery.length >= 2 && folder.acronym.startsWith(compactQuery)) ||
        folder.papers.some(p =>
          p.title.toLowerCase().includes(rawQuery) ||
          p.examLabel.toLowerCase().includes(rawQuery) ||
          (p.pdfName ?? '').toLowerCase().includes(rawQuery) ||
          (compactQuery.length >= 2 && normalizeCode(p.code).toLowerCase().includes(compactQuery))
        );
      if (!matchesFolder) continue;
    }

    const filteredPapers = folder.papers.filter(p => {
      if (scope === 'offline' && !offline.has(p.uuid)) return false;
      if (year && p.year !== year) return false;
      if (semester && p.semester !== semester) return false;
      return true;
    });
    if (filteredPapers.length === 0) continue;

    out.push({
      ...folder,
      papers: filteredPapers,
      downloadedCount: filteredPapers.filter(p => offline.has(p.uuid)).length,
    });
  }
  return out;
}
