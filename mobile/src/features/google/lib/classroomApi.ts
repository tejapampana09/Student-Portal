import { getGoogleAccessToken, googleFetchJson } from './googleAuth';

export interface MobileAttachment {
  id: string;
  title: string;
  type: 'PDF' | 'Drive' | 'Link' | 'YouTube' | 'Form';
  url: string;
  courseId: string;
  courseName: string;
  uploadedAt: string;
  subtitle?: string;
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
}

export interface ClassroomSnapshot {
  courses: MobileCourse[];
  fetchedAt: number;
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

function parseAttachments(raw: RawMaterial[] | undefined, courseId: string, courseName: string, uploadedAt: string): MobileAttachment[] {
  const out: MobileAttachment[] = [];
  for (const item of raw ?? []) {
    if (item.driveFile?.driveFile) {
      const df = item.driveFile.driveFile;
      const title = df.title || 'Drive Document';
      const url = df.alternateLink || (df.id ? `https://drive.google.com/file/d/${df.id}/view` : '');
      if (!url) continue;
      const isPdf = title.toLowerCase().endsWith('.pdf') || url.toLowerCase().includes('.pdf');
      out.push({ id: df.id || title, title, type: isPdf ? 'PDF' : 'Drive', url, courseId, courseName, uploadedAt });
    } else if (item.link?.url) {
      out.push({
        id: item.link.url,
        title: item.link.title || item.link.url,
        type: 'Link',
        url: item.link.url,
        courseId,
        courseName,
        uploadedAt,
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

export async function fetchClassroomSnapshot(): Promise<ClassroomSnapshot> {
  const coursesRes = await googleFetchJson<{
    courses?: {
      id?: string;
      name?: string;
      section?: string;
      room?: string;
      descriptionHeading?: string;
      alternateLink?: string;
      updateTime?: string;
    }[];
  }>('https://classroom.googleapis.com/v1/courses?courseStates=ACTIVE&pageSize=30');

  const rawCourses = (coursesRes.courses ?? []).filter(c => c.id && c.name);
  const courses: MobileCourse[] = [];
  const batchSize = 4;

  for (let i = 0; i < rawCourses.length; i += batchSize) {
    const batch = rawCourses.slice(i, i + batchSize);
    const settled = await Promise.allSettled(
      batch.map(async c => {
        const courseId = c.id as string;
        const courseName = c.name as string;
        const [annRes, cwRes, matRes, subRes] = await Promise.allSettled([
          googleFetchJson<{ announcements?: { id?: string; text?: string; alternateLink?: string; creationTime?: string; materials?: RawMaterial[] }[] }>(
            `https://classroom.googleapis.com/v1/courses/${courseId}/announcements?announcementStates=PUBLISHED&pageSize=15`
          ),
          googleFetchJson<{
            courseWork?: {
              id?: string;
              title?: string;
              description?: string;
              alternateLink?: string;
              creationTime?: string;
              maxPoints?: number;
              dueDate?: { year?: number; month?: number; day?: number };
              dueTime?: { hours?: number; minutes?: number };
              materials?: RawMaterial[];
            }[];
          }>(`https://classroom.googleapis.com/v1/courses/${courseId}/courseWork?courseWorkStates=PUBLISHED&pageSize=25`),
          googleFetchJson<{
            courseWorkMaterial?: {
              id?: string;
              title?: string;
              description?: string;
              creationTime?: string;
              materials?: RawMaterial[];
            }[];
          }>(`https://classroom.googleapis.com/v1/courses/${courseId}/courseWorkMaterials?courseWorkMaterialStates=PUBLISHED&pageSize=25`),
          googleFetchJson<{
            studentSubmissions?: {
              id?: string;
              courseWorkId?: string;
              state?: string;
              assignedGrade?: number;
            }[];
          }>(`https://classroom.googleapis.com/v1/courses/${courseId}/courseWork/-/studentSubmissions?userId=me`),
        ]);

        const subMap = new Map<string, { id?: string; state: 'ASSIGNED' | 'TURNED_IN' | 'RETURNED'; grade?: number }>();
        if (subRes.status === 'fulfilled') {
          for (const s of subRes.value.studentSubmissions ?? []) {
            if (!s.courseWorkId) continue;
            const state = s.state === 'TURNED_IN' ? 'TURNED_IN' : s.state === 'RETURNED' ? 'RETURNED' : 'ASSIGNED';
            subMap.set(s.courseWorkId, { id: s.id, state, grade: s.assignedGrade });
          }
        }

        const announcements: MobileAnnouncement[] = [];
        if (annRes.status === 'fulfilled') {
          for (const a of annRes.value.announcements ?? []) {
            if (!a.id || !a.text) continue;
            const createdAt = a.creationTime || new Date().toISOString();
            announcements.push({
              id: a.id,
              courseId,
              courseName,
              text: a.text.trim(),
              url: a.alternateLink,
              createdAt,
              attachments: parseAttachments(a.materials, courseId, courseName, createdAt),
            });
          }
        }

        const assignments: MobileAssignment[] = [];
        const nowMs = Date.now();
        if (cwRes.status === 'fulfilled') {
          for (const cw of cwRes.value.courseWork ?? []) {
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
              attachments: parseAttachments(cw.materials, courseId, courseName, cw.creationTime || new Date().toISOString()),
            });
          }
        }

        const materials: MobileAttachment[] = [];
        if (matRes.status === 'fulfilled') {
          for (const m of matRes.value.courseWorkMaterial ?? []) {
            const created = m.creationTime || new Date().toISOString();
            const parsed = parseAttachments(m.materials, courseId, courseName, created);
            for (const att of parsed) {
              materials.push({
                ...att,
                subtitle: m.title && m.title !== att.title ? m.title : m.description || undefined,
              });
            }
          }
        }

        return {
          id: courseId,
          name: courseName,
          section: c.section,
          room: c.room,
          descriptionHeading: c.descriptionHeading,
          updateTime: c.updateTime,
          url: c.alternateLink,
          announcements,
          assignments,
          materials,
        } satisfies MobileCourse;
      })
    );

    for (const item of settled) {
      if (item.status === 'fulfilled') courses.push(item.value);
    }
  }

  return { courses, fetchedAt: Date.now() };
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
