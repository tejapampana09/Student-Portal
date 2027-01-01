import { getGoogleAccessToken, googleFetchJson } from './googleAuth';

export type AttachmentSource = 'Material' | 'Message' | 'Task' | 'Submitted';

export interface MobileAttachment {
  id: string;
  title: string;
  type: 'PDF' | 'Drive' | 'Link' | 'YouTube' | 'Form';
  url: string;
  courseId: string;
  courseName: string;
  uploadedAt: string;
  subtitle?: string;
  source?: AttachmentSource;
}

export interface MobileAnnouncement {
  id: string;
  courseId: string;
  courseName: string;
  text: string;
  url?: string;
  createdAt: string;
  attachments: MobileAttachment[];
}

export interface MobileAssignment {
  id: string;
  courseId: string;
  courseName: string;
  title: string;
  description?: string;
  dueLabel: string;
  dueMs: number | null;
  maxPoints?: number;
  url?: string;
  submissionId?: string;
  submissionState: 'ASSIGNED' | 'TURNED_IN' | 'RETURNED';
  grade?: number;
  isOverdue: boolean;
  attachments: MobileAttachment[];
  submittedAttachments: MobileAttachment[];
}

export interface ClassroomSyncIssue {
  courseId?: string;
  courseName?: string;
  endpoint: 'courses' | 'messages' | 'tasks' | 'docs' | 'submissions';
  status?: number;
  message: string;
}

export interface MobileCourse {
  id: string;
  name: string;
  section?: string;
  room?: string;
  descriptionHeading?: string;
  updateTime?: string;
  url?: string;
  announcements: MobileAnnouncement[];
  assignments: MobileAssignment[];
  materials: MobileAttachment[];
  syncIssues: ClassroomSyncIssue[];
  detailsLoaded: boolean;
}

export interface UploadResult {
  driveId: string;
  driveUrl: string;
  fileName: string;
  attachedToClassroom: boolean;
  turnedIn: boolean;
  message: string;
}

interface RawMaterial {
  driveFile?: { driveFile?: { id?: string; title?: string; alternateLink?: string } };
  link?: { url?: string; title?: string };
  youtubeVideo?: { id?: string; title?: string; alternateLink?: string };
  form?: { title?: string; formUrl?: string };
}

interface RawCourse {
  id?: string;
  name?: string;
  section?: string;
  room?: string;
  descriptionHeading?: string;
  alternateLink?: string;
  updateTime?: string;
}

function parseAttachments(
  raw: RawMaterial[] | undefined,
  courseId: string,
  courseName: string,
  uploadedAt: string,
  source: AttachmentSource
): MobileAttachment[] {
  const out: MobileAttachment[] = [];
  for (const item of raw ?? []) {
    if (item.driveFile?.driveFile) {
      const df = item.driveFile.driveFile;
      const title = df.title || 'Drive Document';
      const url = df.alternateLink || (df.id ? `https://drive.google.com/file/d/${df.id}/view` : '');
      if (!url) continue;
      const isPdf = title.toLowerCase().endsWith('.pdf') || url.toLowerCase().includes('.pdf');
      out.push({ id: df.id || `${source}-${title}`, title, type: isPdf ? 'PDF' : 'Drive', url, courseId, courseName, uploadedAt, source });
    } else if (item.link?.url) {
      out.push({
        id: item.link.url,
        title: item.link.title || item.link.url,
        type: 'Link',
        url: item.link.url,
        courseId,
        courseName,
        uploadedAt,
        source,
      });
    } else if (item.youtubeVideo?.id || item.youtubeVideo?.alternateLink) {
      const url = item.youtubeVideo.alternateLink || `https://youtube.com/watch?v=${item.youtubeVideo.id}`;
      out.push({
        id: item.youtubeVideo.id || url,
        title: item.youtubeVideo.title || 'Lecture Video',
        type: 'YouTube',
        url,
        courseId,
        courseName,
        uploadedAt,
        source,
      });
    } else if (item.form?.formUrl) {
      out.push({
        id: item.form.formUrl,
        title: item.form.title || 'Google Form',
        type: 'Form',
        url: item.form.formUrl,
        courseId,
        courseName,
        uploadedAt,
        source,
      });
    }
  }
  return out;
}

function formatDue(
  dueDate?: { year?: number; month?: number; day?: number },
  dueTime?: { hours?: number; minutes?: number }
): { label: string; ms: number | null } {
  if (!dueDate?.year || !dueDate.month || !dueDate.day) {
    return { label: 'No due date', ms: null };
  }
  // Google Classroom API returns due dates/times in UTC.
  const ms = Date.UTC(dueDate.year, dueDate.month - 1, dueDate.day, dueTime?.hours ?? 23, dueTime?.minutes ?? 59);
  const d = new Date(ms);
  try {
    return {
      label: d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }),
      ms,
    };
  } catch {
    return { label: d.toISOString().slice(0, 10), ms };
  }
}

export function formatShortDue(dueMs: number | null): string {
  if (!dueMs) return '';
  const diffMs = dueMs - Date.now();
  const d = new Date(dueMs);
  let datePart = '';
  try {
    datePart = d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
  } catch {
    datePart = d.toISOString().slice(5, 10);
  }
  if (diffMs < 0) return `Overdue (${datePart})`;
  const diffHours = Math.round(diffMs / 3600000);
  if (diffHours < 24) return diffHours <= 1 ? 'Due in <1h' : `Due in ${diffHours}h`;
  const diffDays = Math.ceil(diffMs / 86400000);
  if (diffDays === 1) return `Due tomorrow`;
  return `Due ${datePart}`;
}

export function getNextDueAssignment(course: MobileCourse): MobileAssignment | null {
  const pending = course.assignments.filter(a => a.submissionState === 'ASSIGNED');
  if (!pending.length) return null;
  const withDue = pending.filter(a => a.dueMs !== null).sort((a, b) => (a.dueMs as number) - (b.dueMs as number));
  if (withDue.length) return withDue[0];
  return pending[0];
}

export function collectCourseDocs(course: MobileCourse): MobileAttachment[] {
  const seen = new Set<string>();
  const all: MobileAttachment[] = [];
  const pushUnique = (item: MobileAttachment) => {
    const key = `${item.url}|${item.title}`.toLowerCase();
    if (seen.has(key)) return;
    seen.add(key);
    all.push(item);
  };
  for (const m of course.materials) pushUnique({ ...m, source: m.source ?? 'Material' });
  for (const a of course.announcements) {
    for (const att of a.attachments) pushUnique({ ...att, source: att.source ?? 'Message' });
  }
  for (const cw of course.assignments) {
    for (const att of cw.attachments) pushUnique({ ...att, source: att.source ?? 'Task' });
    for (const att of cw.submittedAttachments) pushUnique({ ...att, source: att.source ?? 'Submitted' });
  }
  return all.sort((a, b) => (Date.parse(b.uploadedAt) || 0) - (Date.parse(a.uploadedAt) || 0));
}

function toIssue(
  courseId: string,
  courseName: string,
  endpoint: ClassroomSyncIssue['endpoint'],
  reason: unknown
): ClassroomSyncIssue {
  const status = (reason as { status?: number })?.status;
  const message = reason instanceof Error && reason.message ? reason.message : 'Request failed.';
  return { courseId, courseName, endpoint, status, message };
}

async function fetchPaged<T>(baseUrl: string, key: string, maxPages = 2): Promise<T[]> {
  const collected: T[] = [];
  let pageToken = '';
  for (let page = 0; page < maxPages; page += 1) {
    const sep = baseUrl.includes('?') ? '&' : '?';
    const url = pageToken ? `${baseUrl}${sep}pageToken=${encodeURIComponent(pageToken)}` : baseUrl;
    const res = await googleFetchJson<Record<string, unknown>>(url);
    const items = res[key];
    if (Array.isArray(items)) {
      collected.push(...(items as T[]));
    }
    const next = typeof res.nextPageToken === 'string' ? res.nextPageToken : '';
    if (!next) break;
    pageToken = next;
  }
  return collected;
}

export async function fetchClassroomCourseList(): Promise<MobileCourse[]> {
  const rawCourses = await fetchPaged<RawCourse>(
    'https://classroom.googleapis.com/v1/courses?courseStates=ACTIVE&pageSize=50',
    'courses',
    2
  );
  return rawCourses
    .filter((c): c is RawCourse & { id: string; name: string } => !!c.id && !!c.name)
    .map(c => ({
      id: c.id,
      name: c.name,
      section: c.section,
      room: c.room,
      descriptionHeading: c.descriptionHeading,
      updateTime: c.updateTime,
      url: c.alternateLink,
      announcements: [],
      assignments: [],
      materials: [],
      syncIssues: [],
      detailsLoaded: false,
    }));
}

async function fetchSingleCourseDetails(base: MobileCourse): Promise<MobileCourse> {
  const courseId = base.id;
  const courseName = base.name;
  const syncIssues: ClassroomSyncIssue[] = [];

  const [annRes, cwRes, matRes, subRes] = await Promise.allSettled([
    fetchPaged<{ id?: string; text?: string; alternateLink?: string; creationTime?: string; materials?: RawMaterial[] }>(
      `https://classroom.googleapis.com/v1/courses/${courseId}/announcements?pageSize=30`,
      'announcements',
      2
    ),
    fetchPaged<{
      id?: string;
      title?: string;
      description?: string;
      alternateLink?: string;
      creationTime?: string;
      maxPoints?: number;
      dueDate?: { year?: number; month?: number; day?: number };
      dueTime?: { hours?: number; minutes?: number };
      materials?: RawMaterial[];
    }>(
      `https://classroom.googleapis.com/v1/courses/${courseId}/courseWork?pageSize=50`,
      'courseWork',
      2
    ),
    fetchPaged<{
      id?: string;
      title?: string;
      description?: string;
      creationTime?: string;
      materials?: RawMaterial[];
    }>(
      `https://classroom.googleapis.com/v1/courses/${courseId}/courseWorkMaterials?pageSize=50`,
      'courseWorkMaterial',
      2
    ),
    fetchPaged<{
      id?: string;
      courseWorkId?: string;
      state?: string;
      assignedGrade?: number;
      updateTime?: string;
      assignmentSubmission?: { attachments?: RawMaterial[] };
    }>(
      `https://classroom.googleapis.com/v1/courses/${courseId}/courseWork/-/studentSubmissions?userId=me&pageSize=100`,
      'studentSubmissions',
      2
    ),
  ]);

  const subMap = new Map<
    string,
    { id?: string; state: 'ASSIGNED' | 'TURNED_IN' | 'RETURNED'; grade?: number; attachments: MobileAttachment[] }
  >();
  if (subRes.status === 'fulfilled') {
    for (const s of subRes.value) {
      if (!s.courseWorkId) continue;
      const state = s.state === 'TURNED_IN' ? 'TURNED_IN' : s.state === 'RETURNED' ? 'RETURNED' : 'ASSIGNED';
      const submittedAttachments = parseAttachments(
        s.assignmentSubmission?.attachments,
        courseId,
        courseName,
        s.updateTime || new Date().toISOString(),
        'Submitted'
      );
      subMap.set(s.courseWorkId, { id: s.id, state, grade: s.assignedGrade, attachments: submittedAttachments });
    }
  } else {
    syncIssues.push(toIssue(courseId, courseName, 'submissions', subRes.reason));
  }

  const announcements: MobileAnnouncement[] = [];
  if (annRes.status === 'fulfilled') {
    for (const a of annRes.value) {
      if (!a.id) continue;
      const createdAt = a.creationTime || new Date().toISOString();
      const attachments = parseAttachments(a.materials, courseId, courseName, createdAt, 'Message');
      const text = (a.text ?? '').trim();
      if (!text && !attachments.length) continue;
      announcements.push({
        id: a.id,
        courseId,
        courseName,
        text: text || 'Shared an attachment',
        url: a.alternateLink,
        createdAt,
        attachments,
      });
    }
  } else {
    syncIssues.push(toIssue(courseId, courseName, 'messages', annRes.reason));
  }

  const assignments: MobileAssignment[] = [];
  const nowMs = Date.now();
  if (cwRes.status === 'fulfilled') {
    for (const cw of cwRes.value) {
      if (!cw.id || !cw.title) continue;
      const due = formatDue(cw.dueDate, cw.dueTime);
      const sub = subMap.get(cw.id);
      const state = sub?.state ?? 'ASSIGNED';
      const submitted = state === 'TURNED_IN' || state === 'RETURNED';
      assignments.push({
        id: cw.id,
        courseId,
        courseName,
        title: cw.title,
        description: cw.description?.trim(),
        dueLabel: due.label,
        dueMs: due.ms,
        maxPoints: cw.maxPoints,
        url: cw.alternateLink,
        submissionId: sub?.id,
        submissionState: state,
        grade: sub?.grade,
        isOverdue: !!due.ms && due.ms < nowMs && !submitted,
        attachments: parseAttachments(cw.materials, courseId, courseName, cw.creationTime || new Date().toISOString(), 'Task'),
        submittedAttachments: sub?.attachments ?? [],
      });
    }
  } else {
    syncIssues.push(toIssue(courseId, courseName, 'tasks', cwRes.reason));
  }

  const materials: MobileAttachment[] = [];
  if (matRes.status === 'fulfilled') {
    for (const m of matRes.value) {
      const created = m.creationTime || new Date().toISOString();
      const parsed = parseAttachments(m.materials, courseId, courseName, created, 'Material');
      for (const att of parsed) {
        materials.push({
          ...att,
          subtitle: m.title && m.title !== att.title ? m.title : m.description || undefined,
        });
      }
    }
  } else {
    syncIssues.push(toIssue(courseId, courseName, 'docs', matRes.reason));
  }

  return {
    ...base,
    announcements,
    assignments,
    materials,
    syncIssues,
    detailsLoaded: true,
  };
}

export async function fetchClassroomDetailsForCourses(
  courses: MobileCourse[],
  concurrency = 2
): Promise<MobileCourse[]> {
  const results: MobileCourse[] = [];
  for (let i = 0; i < courses.length; i += concurrency) {
    const batch = courses.slice(i, i + concurrency);
    const settled = await Promise.all(batch.map(fetchSingleCourseDetails));
    results.push(...settled);
    if (i + concurrency < courses.length) {
      await new Promise(resolve => setTimeout(resolve, 120));
    }
  }
  return results;
}

async function uploadBlobToDrive(uri: string, fileName: string, mimeType: string): Promise<{ id: string; webViewLink: string }> {
  let token = await getGoogleAccessToken();
  const contentType = mimeType || 'application/octet-stream';

  // Step 1: initiate resumable upload so large PDFs never inflate JS memory via base64.
  const initUpload = (bearer: string) =>
    fetch('https://www.googleapis.com/upload/drive/v3/files?uploadType=resumable&fields=id,webViewLink', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${bearer}`,
        'Content-Type': 'application/json; charset=UTF-8',
        'X-Upload-Content-Type': contentType,
      },
      body: JSON.stringify({ name: fileName, mimeType: contentType }),
    });

  let initRes = await initUpload(token);
  if (initRes.status === 401) {
    token = await getGoogleAccessToken(token);
    initRes = await initUpload(token);
  }

  if (!initRes.ok) {
    let detail = '';
    try {
      const errBody = (await initRes.json()) as { error?: { message?: string } };
      if (errBody?.error?.message) detail = ` ${errBody.error.message}`;
    } catch {
      // Keep HTTP status fallback.
    }
    throw new Error(`Could not start Google Drive upload (${initRes.status}).${detail}`);
  }

  const uploadUrl = initRes.headers.get('location') || initRes.headers.get('Location');
  if (!uploadUrl) {
    throw new Error('Google Drive did not return an upload URL.');
  }

  const fileBlob = await (await fetch(uri)).blob();
  const putRes = await fetch(uploadUrl, {
    method: 'PUT',
    headers: { 'Content-Type': contentType },
    body: fileBlob,
  });

  if (!putRes.ok) {
    throw new Error(`Drive upload failed (${putRes.status}).`);
  }

  const uploaded = (await putRes.json()) as { id?: string; webViewLink?: string };
  if (!uploaded.id) throw new Error('Uploaded file ID missing from Google Drive.');
  return {
    id: uploaded.id,
    webViewLink: uploaded.webViewLink || `https://drive.google.com/file/d/${uploaded.id}/view`,
  };
}

export async function uploadDocumentForAssignment({
  uri,
  fileName,
  mimeType,
  assignment,
  turnIn = false,
}: {
  uri: string;
  fileName: string;
  mimeType: string;
  assignment?: MobileAssignment;
  turnIn?: boolean;
}): Promise<UploadResult> {
  const drive = await uploadBlobToDrive(uri, fileName, mimeType);

  if (!assignment?.submissionId) {
    return {
      driveId: drive.id,
      driveUrl: drive.webViewLink,
      fileName,
      attachedToClassroom: false,
      turnedIn: false,
      message: 'Uploaded to your Google Drive!',
    };
  }

  try {
    await googleFetchJson(
      `https://classroom.googleapis.com/v1/courses/${assignment.courseId}/courseWork/${assignment.id}/studentSubmissions/${assignment.submissionId}:modifyAttachments`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          addAttachments: [{ driveFile: { id: drive.id } }],
        }),
      }
    );

    let didTurnIn = false;
    if (turnIn) {
      await googleFetchJson(
        `https://classroom.googleapis.com/v1/courses/${assignment.courseId}/courseWork/${assignment.id}/studentSubmissions/${assignment.submissionId}:turnIn`,
        { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' }
      );
      didTurnIn = true;
    }

    return {
      driveId: drive.id,
      driveUrl: drive.webViewLink,
      fileName,
      attachedToClassroom: true,
      turnedIn: didTurnIn,
      message: didTurnIn ? 'Uploaded & turned in!' : 'Uploaded & attached to assignment!',
    };
  } catch (error) {
    const status = (error as { status?: number })?.status;
    if (status === 403) {
      // Real Google Classroom API policy: third-party apps cannot modify submissions on teacher-created coursework.
      return {
        driveId: drive.id,
        driveUrl: drive.webViewLink,
        fileName,
        attachedToClassroom: false,
        turnedIn: false,
        message: 'Saved to Google Drive! Google limits direct attach on teacher-created assignments — tap Open Assignment to submit.',
      };
    }
    return {
      driveId: drive.id,
      driveUrl: drive.webViewLink,
      fileName,
      attachedToClassroom: false,
      turnedIn: false,
      message: 'Saved to Google Drive, but could not attach automatically.',
    };
  }
}
