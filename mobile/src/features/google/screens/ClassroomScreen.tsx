import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Linking,
  Modal,
  RefreshControl,
  ScrollView,
  TouchableOpacity,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as DocumentPicker from 'expo-document-picker';
import { useRecord } from '@/records/records';
import { createStyles } from '@/shared/lib/scale';
import { BottomSheet } from '@/shared/ui/BottomSheet';
import { Text } from '@/shared/ui/Text';
import {
  AlertTriangle,
  ArrowLeft,
  ChevronDown,
  ChevronRight,
  CircleCheck,
  Clock,
  Download,
  ExternalLink,
  FileText,
  Folder,
  GraduationCap,
  Link2,
  Megaphone,
  Paperclip,
  RefreshCw,
  RotateCcw,
  Unlink,
  Upload,
  Video,
} from '@/shared/ui/icons';
import { UI, useChromePadding } from '@/shared/ui/theme';
import { toast } from '@/shared/ui/toast';
import { usePreferences } from '@/storage/preferences';
import { DocumentPreviewModal } from '../components/DocumentPreviewModal';
import {
  collectCourseDocs,
  fetchClassroomCourseList,
  fetchClassroomDetailsForCourses,
  formatShortDue,
  getNextDueAssignment,
  groupCourseClassworkByTopic,
  groupCourseDocsByTopic,
  shortCourseLabel,
  uploadDocumentForAssignment,
  type ClassroomSyncIssue,
  type MobileAnnouncement,
  type MobileAssignment,
  type MobileAttachment,
  type MobileCourse,
  type UploadResult,
} from '../lib/classroomApi';
import { diffClassroomUpdates, notifyClassroomUpdates } from '../lib/classroomAlerts';
import { filterCurrentSemesterCourses } from '../lib/classroomFilter';
import { syncDueDateReminders } from '../lib/dueReminders';
import { canNativeDownload, downloadAndOpenDriveDocument } from '../lib/drivePreview';
import {
  CLASSROOM_SCOPES,
  connectGoogleWithScopes,
  describeGoogleError,
  disconnectGoogleAccount,
  getConnectedGoogleProfile,
  hasGoogleScopes,
  reconnectGoogleWithScopes,
  TOPICS_SCOPE,
} from '../lib/googleAuth';
import {
  clearGoogleCaches,
  formatSyncAge,
  loadClassroomCache,
  saveClassroomCache,
} from '../lib/googleCache';

type SectionTab = 'classes' | 'tasks' | 'docs';
type CourseDetailTab = 'classwork' | 'stream' | 'docs';

const COURSE_COLORS = ['#2563EB', '#7C3AED', '#059669', '#D97706', '#0891B2', '#DB2777'];
const CLASSROOM_AUTO_SYNC_TTL_MS = 10 * 60 * 1000;

function colorFor(seed: string): string {
  let hash = 0;
  for (let i = 0; i < seed.length; i += 1) hash = (hash * 31 + seed.charCodeAt(i)) | 0;
  return COURSE_COLORS[Math.abs(hash) % COURSE_COLORS.length];
}

function shortDate(iso: string): string {
  const ts = Date.parse(iso);
  if (!Number.isFinite(ts)) return '';
  const diffMin = Math.round((Date.now() - ts) / 60000);
  if (diffMin < 60) return `${Math.max(1, diffMin)}m ago`;
  const diffHr = Math.round(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  try {
    return new Date(ts).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
  } catch {
    return '';
  }
}

function openUrl(url?: string): void {
  if (!url) return;
  Linking.openURL(url).catch(() => toast.error('Could not open that link.'));
}

function AttachmentIcon({ type, color }: { type: MobileAttachment['type']; color: string }) {
  if (type === 'YouTube') return <Video size={14} color={color} />;
  if (type === 'Link' || type === 'Form') return <Link2 size={14} color={color} />;
  return <FileText size={14} color={color} />;
}

function summarizeIssues(issues: ClassroomSyncIssue[]): string {
  if (!issues.length) return '';
  const endpoints = Array.from(new Set(issues.map(i => i.endpoint))).join(', ');
  const statuses = Array.from(new Set(issues.map(i => i.status).filter((s): s is number => typeof s === 'number')));
  const firstMsg = issues[0].message;
  const statusTag = statuses.length ? `HTTP ${statuses.join('/')}` : 'Error';
  return `${statusTag} on ${endpoints}: ${firstMsg}`;
}

export function ClassroomScreen() {
  const chrome = useChromePadding();
  const insets = useSafeAreaInsets();
  const { theme } = usePreferences();
  const isDark = theme === 'dark';
  const schedule = useRecord('schedule');
  const attendance = useRecord('attendance');

  const initialEmail = getConnectedGoogleProfile()?.email ?? '';
  const initialCache = loadClassroomCache(initialEmail);

  const [emailAddr, setEmailAddr] = useState(initialEmail);
  const [connected, setConnected] = useState(() => hasGoogleScopes(CLASSROOM_SCOPES));
  const [connecting, setConnecting] = useState(false);
  const [loading, setLoading] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [uploadingId, setUploadingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [allCourses, setAllCourses] = useState<MobileCourse[]>(() => initialCache?.courses ?? []);
  const [lastSyncedAt, setLastSyncedAt] = useState<number>(() => initialCache?.syncedAt ?? 0);
  const [currentOnly, setCurrentOnly] = useState(true);
  const [tab, setTab] = useState<SectionTab>('classes');
  const [docsCourseFilter, setDocsCourseFilter] = useState<string>('all');
  const [collapsedCourses, setCollapsedCourses] = useState<Record<string, boolean>>({});
  const [selectedCourseId, setSelectedCourseId] = useState<string | null>(null);
  const [courseTab, setCourseTab] = useState<CourseDetailTab>('classwork');
  const [previewAttachment, setPreviewAttachment] = useState<MobileAttachment | null>(null);
  const [downloadingDoc, setDownloadingDoc] = useState<string | null>(null);
  const [uploadResult, setUploadResult] = useState<{ result: UploadResult; assignmentUrl?: string } | null>(null);
  const subjectsRef = useRef(schedule.value?.subjects);
  const attendanceRef = useRef(attendance.value);

  useEffect(() => {
    subjectsRef.current = schedule.value?.subjects;
    attendanceRef.current = attendance.value;
  }, [schedule.value?.subjects, attendance.value]);

  const loadClassroom = useCallback(async (isRefresh = false, includeAll = false, forceTopics = false) => {
    const activeEmail = getConnectedGoogleProfile()?.email ?? '';
    const cached = loadClassroomCache(activeEmail);
    if (!isRefresh && !includeAll && cached?.courses.length && Date.now() - cached.syncedAt < CLASSROOM_AUTO_SYNC_TTL_MS) {
      setAllCourses(cached.courses);
      setLastSyncedAt(cached.syncedAt);
      return;
    }

    setLoading(true);
    setError(null);
    try {
      const list = await fetchClassroomCourseList();
      const cachedById = new Map((cached?.courses ?? []).map(c => [c.id, c]));
      setAllCourses(prev => {
        const map = new Map(prev.map(c => [c.id, c]));
        return list.map(c => map.get(c.id) ?? cachedById.get(c.id) ?? c);
      });

      const { currentCourses: priority } = filterCurrentSemesterCourses(
        list,
        subjectsRef.current,
        attendanceRef.current
      );
      const prioritySet = new Set(priority.map(c => c.id));
      const firstBatch = (priority.length ? priority : list.slice(0, 6)).map(c => {
        const prev = cachedById.get(c.id);
        return prev && prev.topics.length && !forceTopics ? { ...c, topics: prev.topics } : c;
      });
      const firstDetailed = await fetchClassroomDetailsForCourses(firstBatch, 2, forceTopics);
      const detailedMap = new Map(firstDetailed.map(c => [c.id, c]));

      let mergedCourses = list.map(c => detailedMap.get(c.id) ?? cachedById.get(c.id) ?? c);
      setAllCourses(prev => {
        const prevMap = new Map(prev.map(c => [c.id, c]));
        mergedCourses = list.map(c => detailedMap.get(c.id) ?? prevMap.get(c.id) ?? cachedById.get(c.id) ?? c);
        return mergedCourses;
      });

      const hadBaseline = !!cached && cached.seenIds.length > 0;
      const { alerts, nextSeenIds } = diffClassroomUpdates(hadBaseline, firstDetailed, cached?.seenIds ?? []);
      const syncedAt = Date.now();
      setLastSyncedAt(syncedAt);
      let latestSeenIds = nextSeenIds;

      if (includeAll) {
        const remaining = list
          .filter(c => !prioritySet.has(c.id) && !detailedMap.has(c.id))
          .map(c => {
            const prev = cachedById.get(c.id);
            return prev && prev.topics.length && !forceTopics ? { ...c, topics: prev.topics } : c;
          });
        if (remaining.length) {
          setLoadingMore(true);
          try {
            const restDetailed = await fetchClassroomDetailsForCourses(remaining, 2, forceTopics);
            const restMap = new Map(restDetailed.map(c => [c.id, c]));
            mergedCourses = mergedCourses.map(c => restMap.get(c.id) ?? c);
            setAllCourses(prev => prev.map(c => restMap.get(c.id) ?? c));
            // Seed IDs for non-priority courses silently without firing false alerts on first load.
            latestSeenIds = diffClassroomUpdates(false, restDetailed, latestSeenIds).nextSeenIds;
          } finally {
            setLoadingMore(false);
          }
        }
      }

      if (activeEmail) {
        await saveClassroomCache(activeEmail, mergedCourses, latestSeenIds, syncedAt);
      }
      void syncDueDateReminders(mergedCourses, subjectsRef.current, attendanceRef.current).catch(() => {});
      if (alerts.length) {
        void notifyClassroomUpdates(alerts);
      }

      const failedCount = firstDetailed.reduce((acc, c) => acc + c.syncIssues.length, 0);
      if (isRefresh) {
        if (failedCount > 0) toast.error('Some Classroom feeds could not load — check banner.');
        else if (alerts.length > 0) toast.success(`${alerts.length} new Classroom update${alerts.length === 1 ? '' : 's'}!`);
        else toast.success(`Synced ${firstDetailed.length} Classroom course${firstDetailed.length === 1 ? '' : 's'}`);
      }
    } catch (err) {
      const msg = describeGoogleError(err);
      setError(msg);
      if (isRefresh) toast.error(msg);
    } finally {
      setLoading(false);
    }
  }, []);

  const ensureCourseDetails = useCallback(async (targets: MobileCourse[]) => {
    const unloaded = targets.filter(c => !c.detailsLoaded);
    if (!unloaded.length || loadingMore) return;
    setLoadingMore(true);
    try {
      const fetched = await fetchClassroomDetailsForCourses(unloaded, 2);
      const map = new Map(fetched.map(c => [c.id, c]));
      setAllCourses(prev => prev.map(c => map.get(c.id) ?? c));
      const activeEmail = getConnectedGoogleProfile()?.email ?? '';
      if (activeEmail) {
        const cached = loadClassroomCache(activeEmail);
        const baseCourses = cached?.courses.length ? cached.courses : targets;
        const baseIds = new Set(baseCourses.map(c => c.id));
        const merged = [
          ...baseCourses.map(c => map.get(c.id) ?? c),
          ...fetched.filter(c => !baseIds.has(c.id)),
        ];
        const updatedSeen = diffClassroomUpdates(false, fetched, cached?.seenIds ?? []).nextSeenIds;
        await saveClassroomCache(activeEmail, merged, updatedSeen, cached?.syncedAt || Date.now());
      }
    } catch (err) {
      toast.error(describeGoogleError(err));
    } finally {
      setLoadingMore(false);
    }
  }, [loadingMore]);

  useEffect(() => {
    if (!connected) return;
    const id = setTimeout(() => {
      void loadClassroom(false, false);
    }, 0);
    return () => clearTimeout(id);
  }, [connected, loadClassroom]);

  const { currentCourses, usedPortalSubjects } = useMemo(
    () => filterCurrentSemesterCourses(allCourses, schedule.value?.subjects, attendance.value),
    [allCourses, schedule.value?.subjects, attendance.value]
  );

  const visibleCourses = currentOnly ? currentCourses : allCourses;
  const selectedCourse = useMemo(
    () => (selectedCourseId ? allCourses.find(c => c.id === selectedCourseId) ?? null : null),
    [allCourses, selectedCourseId]
  );

  const visibleIssues = useMemo(
    () => visibleCourses.flatMap(c => c.syncIssues),
    [visibleCourses]
  );

  const needsTopicsScope = useMemo(
    () => visibleCourses.some(c => c.topicsForbidden),
    [visibleCourses]
  );

  const announcementsCount = useMemo(
    () => visibleCourses.reduce((sum, c) => sum + c.announcements.length, 0),
    [visibleCourses]
  );

  const assignments = useMemo<MobileAssignment[]>(
    () => visibleCourses
      .flatMap(c => c.assignments)
      .sort((a, b) => {
        const aDone = a.submissionState !== 'ASSIGNED';
        const bDone = b.submissionState !== 'ASSIGNED';
        if (aDone !== bDone) return aDone ? 1 : -1;
        if (a.dueMs === null && b.dueMs === null) return 0;
        if (a.dueMs === null) return 1;
        if (b.dueMs === null) return -1;
        return a.dueMs - b.dueMs;
      }),
    [visibleCourses]
  );

  const docsCount = useMemo(
    () => visibleCourses.reduce((sum, c) => sum + collectCourseDocs(c).length, 0),
    [visibleCourses]
  );

  const stats = useMemo(() => ({
    pending: assignments.filter(a => a.submissionState === 'ASSIGNED').length,
    overdue: assignments.filter(a => a.isOverdue).length,
    messages: announcementsCount,
    docs: docsCount,
  }), [assignments, announcementsCount, docsCount]);

  const filteredDocsCourses = useMemo(
    () => (docsCourseFilter === 'all' ? visibleCourses : visibleCourses.filter(c => c.id === docsCourseFilter)),
    [visibleCourses, docsCourseFilter]
  );

  const handleToggleScope = (onlyCurrent: boolean) => {
    setCurrentOnly(onlyCurrent);
    setDocsCourseFilter('all');
    if (!onlyCurrent) {
      void ensureCourseDetails(allCourses);
    }
  };

  const handleOpenCourse = (course: MobileCourse, initialTab: CourseDetailTab = 'classwork') => {
    setCourseTab(initialTab);
    setSelectedCourseId(course.id);
    if (!course.detailsLoaded) {
      void ensureCourseDetails([course]);
    }
  };

  const handleConnect = async () => {
    setConnecting(true);
    setError(null);
    try {
      const profile = await connectGoogleWithScopes([...CLASSROOM_SCOPES, TOPICS_SCOPE]);
      if (!profile) return;
      setEmailAddr(profile.email);
      const cached = loadClassroomCache(profile.email);
      if (cached) {
        setAllCourses(cached.courses);
        setLastSyncedAt(cached.syncedAt);
      }
      setConnected(true);
      toast.success(`Classroom connected (${profile.email})`);
    } catch (err) {
      const msg = describeGoogleError(err);
      setError(msg);
      toast.error(msg);
    } finally {
      setConnecting(false);
    }
  };

  const handleReconnect = async () => {
    setConnecting(true);
    setError(null);
    try {
      const profile = await reconnectGoogleWithScopes([...CLASSROOM_SCOPES, TOPICS_SCOPE]);
      if (!profile) return;
      setEmailAddr(profile.email);
      setConnected(true);
      toast.success('Permissions refreshed!');
      void loadClassroom(true, !currentOnly, true);
    } catch (err) {
      const msg = describeGoogleError(err);
      setError(msg);
      toast.error(msg);
    } finally {
      setConnecting(false);
    }
  };

  const handleEnableTopics = async () => {
    setConnecting(true);
    try {
      const profile = await connectGoogleWithScopes([TOPICS_SCOPE]);
      if (!profile) return;
      toast.success('Exact Classroom sections enabled!');
      void loadClassroom(true, !currentOnly, true);
    } catch (err) {
      toast.error(describeGoogleError(err));
    } finally {
      setConnecting(false);
    }
  };

  const handleDisconnect = async () => {
    try {
      if (emailAddr) clearGoogleCaches(emailAddr);
      await disconnectGoogleAccount();
      setConnected(false);
      setEmailAddr('');
      setAllCourses([]);
      setLastSyncedAt(0);
      setSelectedCourseId(null);
      toast.info('Google Classroom disconnected.');
    } catch (err) {
      toast.error(describeGoogleError(err));
    }
  };

  const handlePickAndUpload = async (assignment?: MobileAssignment) => {
    const busyKey = assignment ? assignment.id : '__drive__';
    if (uploadingId) return;
    try {
      const picked = await DocumentPicker.getDocumentAsync({
        type: '*/*',
        copyToCacheDirectory: true,
        multiple: false,
      });
      if (picked.canceled || !picked.assets?.length) return;
      const asset = picked.assets[0];
      setUploadingId(busyKey);
      const result = await uploadDocumentForAssignment({
        uri: asset.uri,
        fileName: asset.name || 'document.pdf',
        mimeType: asset.mimeType || 'application/octet-stream',
        assignment,
        turnIn: false,
      });
      setUploadResult({ result, assignmentUrl: assignment?.url });
      if (result.attachedToClassroom) {
        toast.success(result.message);
        void loadClassroom(false, !currentOnly);
      } else {
        toast.info('Saved to Google Drive!');
      }
    } catch (err) {
      toast.error(describeGoogleError(err));
    } finally {
      setUploadingId(null);
    }
  };

  const handleDownloadDoc = async (mat: MobileAttachment) => {
    if (downloadingDoc) return;
    setDownloadingDoc(mat.id);
    try {
      const { fileName, location, savedDirectly } = await downloadAndOpenDriveDocument(mat);
      toast.success(savedDirectly ? `Saved to ${location}` : `Opened ${fileName}`);
    } catch (err) {
      toast.error(describeGoogleError(err));
    } finally {
      setDownloadingDoc(null);
    }
  };

  const renderAssignmentCard = (item: MobileAssignment, showCourseTag = true) => {
    const accent = colorFor(item.courseName);
    const done = item.submissionState !== 'ASSIGNED';
    const isBusy = uploadingId === item.id;
    return (
      <View key={item.id} style={styles.card}>
        <View style={styles.cardTopRow}>
          {showCourseTag ? (
            <View style={[styles.courseTag, { backgroundColor: `${accent}18` }]}>
              <Text style={[styles.courseTagText, { color: accent }]} numberOfLines={1}>
                {shortCourseLabel(item.courseName)}
              </Text>
            </View>
          ) : (
            <Text style={styles.timeText}>{item.topicName || item.postedLabel}</Text>
          )}
          <View
            style={[
              styles.statusPill,
              done ? styles.statusDone : item.isOverdue ? styles.statusOverdue : styles.statusPending,
            ]}
          >
            <Text
              style={[
                styles.statusPillText,
                done ? styles.doneText : item.isOverdue ? styles.overdueText : styles.pendingText,
              ]}
            >
              {item.grade !== undefined
                ? `${item.grade}${item.maxPoints ? `/${item.maxPoints}` : ''} pts`
                : done
                  ? 'Handed in'
                  : item.isOverdue
                    ? 'Missing'
                    : 'Assigned'}
            </Text>
          </View>
        </View>

        <Text style={styles.cardTitle}>{item.title}</Text>
        <Text style={[styles.dueText, item.isOverdue && styles.overdueText]}>
          {item.dueLabel}{item.maxPoints ? ` · ${item.maxPoints} pts` : ''}{item.postedLabel && item.dueLabel === 'No due date' ? ` · ${item.postedLabel}` : ''}
        </Text>
        {item.description ? (
          <Text style={styles.cardBody} numberOfLines={4}>{item.description}</Text>
        ) : null}

        {item.attachments.length ? (
          <View style={styles.attachWrap}>
            {item.attachments.map(att => (
              <TouchableOpacity
                key={att.id}
                style={styles.attachChip}
                activeOpacity={0.78}
                onPress={() => setPreviewAttachment(att)}
              >
                <AttachmentIcon type={att.type} color={isDark ? '#60A5FA' : '#2563EB'} />
                <Text style={styles.attachText} numberOfLines={1}>{att.title}</Text>
              </TouchableOpacity>
            ))}
          </View>
        ) : null}

        {item.submittedAttachments.length ? (
          <View style={styles.submittedBox}>
            <Text style={styles.submittedLabel}>Your uploaded docs</Text>
            <View style={styles.attachWrap}>
              {item.submittedAttachments.map(att => (
                <TouchableOpacity
                  key={att.id}
                  style={[styles.attachChip, styles.submittedChip]}
                  activeOpacity={0.78}
                  onPress={() => setPreviewAttachment(att)}
                >
                  <AttachmentIcon type={att.type} color="#059669" />
                  <Text style={styles.attachText} numberOfLines={1}>{att.title}</Text>
                </TouchableOpacity>
              ))}
            </View>
          </View>
        ) : null}

        <View style={styles.cardActions}>
          <TouchableOpacity
            style={styles.uploadBtn}
            activeOpacity={0.82}
            disabled={isBusy}
            onPress={() => void handlePickAndUpload(item)}
            accessibilityRole="button"
          >
            {isBusy ? (
              <ActivityIndicator size="small" color="#FFFFFF" />
            ) : (
              <>
                <Upload size={14} color="#FFFFFF" />
                <Text style={styles.uploadBtnText}>Upload Doc</Text>
              </>
            )}
          </TouchableOpacity>
          {item.url ? (
            <TouchableOpacity style={styles.outlineBtn} activeOpacity={0.8} onPress={() => openUrl(item.url)}>
              <ExternalLink size={14} color={isDark ? '#E2E8F0' : '#0F172A'} />
              <Text style={styles.outlineBtnText}>Open</Text>
            </TouchableOpacity>
          ) : null}
        </View>
      </View>
    );
  };

  const renderAnnouncementCard = (ann: MobileAnnouncement) => (
    <View key={ann.id} style={styles.card}>
      <View style={styles.cardTopRow}>
        <View style={styles.msgBadge}>
          <Megaphone size={11} color="#2563EB" />
          <Text style={styles.msgBadgeText}>Announcement</Text>
        </View>
        <Text style={styles.timeText}>{shortDate(ann.createdAt)}</Text>
      </View>
      <Text style={styles.cardBody} selectable>{ann.text}</Text>
      {ann.attachments.length ? (
        <View style={styles.attachWrap}>
          {ann.attachments.map(att => (
            <TouchableOpacity
              key={att.id}
              style={styles.attachChip}
              activeOpacity={0.78}
              onPress={() => setPreviewAttachment(att)}
            >
              <AttachmentIcon type={att.type} color={isDark ? '#60A5FA' : '#2563EB'} />
              <Text style={styles.attachText} numberOfLines={1}>{att.title}</Text>
            </TouchableOpacity>
          ))}
        </View>
      ) : null}
      {ann.url ? (
        <TouchableOpacity style={styles.inlineLink} onPress={() => openUrl(ann.url)}>
          <Text style={styles.inlineLinkText}>View in Classroom</Text>
          <ExternalLink size={13} color={UI.blue} />
        </TouchableOpacity>
      ) : null}
    </View>
  );

  const renderMaterialRow = (mat: MobileAttachment) => {
    const isPdf = mat.type === 'PDF';
    const isYt = mat.type === 'YouTube';
    const tint = mat.source === 'Submitted' ? '#059669' : isPdf ? '#DC2626' : isYt ? '#EA580C' : '#2563EB';
    const downloadable = canNativeDownload(mat);
    const busy = downloadingDoc === mat.id;
    return (
      <TouchableOpacity
        key={`${mat.courseId}-${mat.source}-${mat.id}-${mat.url}`}
        style={styles.docRow}
        activeOpacity={0.8}
        onPress={() => setPreviewAttachment(mat)}
      >
        <View style={[styles.docIcon, { backgroundColor: `${tint}18` }]}>
          <AttachmentIcon type={mat.type} color={tint} />
        </View>
        <View style={styles.docMeta}>
          <Text style={styles.docTitle} numberOfLines={2}>{mat.title}</Text>
          <View style={styles.docSubRow}>
            <Text style={styles.docSub} numberOfLines={1}>
              {mat.postedLabel || mat.type}
              {mat.subtitle ? ` · ${mat.subtitle}` : ''}
            </Text>
            {mat.source ? (
              <View style={[styles.srcBadge, mat.source === 'Submitted' && styles.srcBadgeDone]}>
                <Text style={[styles.srcBadgeText, mat.source === 'Submitted' && styles.doneText]}>
                  {mat.source}
                </Text>
              </View>
            ) : null}
          </View>
        </View>
        {downloadable ? (
          <TouchableOpacity
            style={styles.docDownloadBtn}
            disabled={busy}
            hitSlop={6}
            onPress={() => void handleDownloadDoc(mat)}
            accessibilityRole="button"
            accessibilityLabel={`Download ${mat.title}`}
          >
            {busy ? (
              <ActivityIndicator size="small" color={UI.blue} />
            ) : (
              <Download size={15} color={isDark ? '#60A5FA' : '#2563EB'} />
            )}
          </TouchableOpacity>
        ) : (
          <ExternalLink size={15} color="#94A3B8" />
        )}
      </TouchableOpacity>
    );
  };

  const renderCourseDocsGrouped = (course: MobileCourse, collapsible: boolean) => {
    const sections = groupCourseDocsByTopic(course);
    const total = sections.reduce((sum, s) => sum + s.items.length, 0);
    const accent = colorFor(course.name);
    const collapsed = collapsible && !!collapsedCourses[course.id];

    return (
      <View key={course.id} style={styles.subjectDocCard}>
        <TouchableOpacity
          style={styles.subjectDocHead}
          activeOpacity={0.8}
          disabled={!collapsible}
          onPress={() => setCollapsedCourses(prev => ({ ...prev, [course.id]: !prev[course.id] }))}
        >
          <View style={[styles.subjectDot, { backgroundColor: accent }]} />
          <View style={styles.subjectDocHeadText}>
            <Text style={styles.subjectDocTitle} numberOfLines={2}>{course.name}</Text>
            <Text style={styles.subjectDocMeta}>
              {total} file{total === 1 ? '' : 's'} · {sections.length} section{sections.length === 1 ? '' : 's'}
            </Text>
          </View>
          {collapsible ? (
            collapsed ? <ChevronRight size={17} color="#64748B" /> : <ChevronDown size={17} color="#64748B" />
          ) : null}
        </TouchableOpacity>

        {!collapsed ? (
          sections.length ? (
            <View style={styles.topicList}>
              {sections.map(section => (
                <View key={section.key} style={styles.topicSection}>
                  <View style={styles.topicHeader}>
                    <Text style={styles.topicTitle}>{section.title}</Text>
                    <Text style={styles.topicCount}>{section.items.length}</Text>
                  </View>
                  <View style={styles.topicItems}>
                    {section.items.map(renderMaterialRow)}
                  </View>
                </View>
              ))}
            </View>
          ) : (
            <Text style={styles.emptyTopicText}>
              {course.detailsLoaded ? 'No documents uploaded for this subject yet.' : 'Tap this subject in Classes to load docs.'}
            </Text>
          )
        ) : null}
      </View>
    );
  };

  return (
    <>
      <ScrollView
        contentContainerStyle={[styles.content, chrome]}
        refreshControl={
          <RefreshControl
            refreshing={loading && allCourses.length > 0}
            onRefresh={() => void loadClassroom(true, !currentOnly, true)}
            colors={[UI.blue]}
            progressViewOffset={chrome.paddingTop - 10}
          />
        }
      >
        <View style={styles.headerRow}>
          <View style={styles.headerText}>
            <Text style={styles.title}>Classroom</Text>
            <Text style={styles.subtitle} numberOfLines={1}>
              {connected && emailAddr
                ? `${emailAddr}${lastSyncedAt ? ` · Synced ${formatSyncAge(lastSyncedAt)}` : ''}`
                : 'Subjects, tasks & topic-wise docs'}
            </Text>
          </View>
          {connected ? (
            <View style={styles.headerActions}>
              <TouchableOpacity
                style={styles.iconBtn}
                onPress={() => void handlePickAndUpload()}
                disabled={!!uploadingId}
                accessibilityRole="button"
                accessibilityLabel="Upload document to Google Drive"
              >
                {uploadingId === '__drive__' ? (
                  <ActivityIndicator size="small" color={UI.blue} />
                ) : (
                  <Upload size={16} color={isDark ? '#60A5FA' : '#2563EB'} />
                )}
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.iconBtn}
                onPress={() => void loadClassroom(true, !currentOnly, false)}
                disabled={loading}
                accessibilityRole="button"
                accessibilityLabel="Sync Classroom"
              >
                <RefreshCw size={16} color={isDark ? '#60A5FA' : '#2563EB'} />
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.iconBtnDanger}
                onPress={() => void handleDisconnect()}
                accessibilityRole="button"
                accessibilityLabel="Disconnect Google"
              >
                <Unlink size={16} color="#DC2626" />
              </TouchableOpacity>
            </View>
          ) : null}
        </View>

        {!connected ? (
          <View style={styles.emptyCard}>
            <View style={styles.emptyIcon}>
              <GraduationCap size={28} color="#2563EB" />
            </View>
            <Text style={styles.emptyTitle}>Connect Google Classroom</Text>
            <Text style={styles.emptyBody}>
              Auto-filters to your current semester subjects only — browse teacher streams, assignment due dates, Lab Exercises / Materials / Syllabus docs, and preview PDFs with no extra login.
            </Text>
            <TouchableOpacity
              style={[styles.primaryBtn, connecting && { opacity: 0.7 }]}
              activeOpacity={0.82}
              onPress={() => void handleConnect()}
              disabled={connecting}
              accessibilityRole="button"
            >
              {connecting ? (
                <ActivityIndicator color="#FFFFFF" size="small" />
              ) : (
                <>
                  <GraduationCap size={17} color="#FFFFFF" />
                  <Text style={styles.primaryBtnText}>Connect Google Classroom</Text>
                </>
              )}
            </TouchableOpacity>
            {error ? <Text style={styles.errorNote}>{error}</Text> : null}
          </View>
        ) : (
          <>
            <View style={styles.semBar}>
              <TouchableOpacity
                style={[styles.semPill, currentOnly && styles.semPillActive]}
                activeOpacity={0.8}
                onPress={() => handleToggleScope(true)}
              >
                <Text style={[styles.semPillText, currentOnly && styles.semPillTextActive]}>
                  Current Sem ({currentCourses.length})
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.semPill, !currentOnly && styles.semPillActive]}
                activeOpacity={0.8}
                onPress={() => handleToggleScope(false)}
              >
                <Text style={[styles.semPillText, !currentOnly && styles.semPillTextActive]}>
                  All Active ({allCourses.length}){loadingMore ? ' …' : ''}
                </Text>
              </TouchableOpacity>
            </View>

            <View style={styles.statsRow}>
              <View style={styles.statBox}>
                <Text style={styles.statNum}>{stats.pending}</Text>
                <Text style={styles.statLbl}>Pending</Text>
              </View>
              <View style={[styles.statBox, stats.overdue > 0 && styles.statWarn]}>
                <Text style={[styles.statNum, stats.overdue > 0 && styles.overdueText]}>{stats.overdue}</Text>
                <Text style={styles.statLbl}>Overdue</Text>
              </View>
              <View style={styles.statBox}>
                <Text style={styles.statNum}>{stats.messages}</Text>
                <Text style={styles.statLbl}>Stream</Text>
              </View>
              <View style={styles.statBox}>
                <Text style={styles.statNum}>{stats.docs}</Text>
                <Text style={styles.statLbl}>Docs</Text>
              </View>
            </View>

            <View style={styles.tabTray}>
              {([
                { key: 'classes', label: 'Classes' },
                { key: 'tasks', label: 'Tasks' },
                { key: 'docs', label: 'Docs' },
              ] as const).map(item => {
                const active = tab === item.key;
                return (
                  <TouchableOpacity
                    key={item.key}
                    style={[styles.tabPill, active && styles.tabPillActive]}
                    activeOpacity={0.82}
                    onPress={() => setTab(item.key)}
                    accessibilityRole="tab"
                    accessibilityState={{ selected: active }}
                  >
                    <Text style={[styles.tabPillText, active && styles.tabPillTextActive]}>
                      {item.label}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            {error ? (
              <View style={styles.errorBanner}>
                <Text style={styles.errorBannerText}>{error}</Text>
              </View>
            ) : null}

            {visibleIssues.length > 0 ? (
              <View style={styles.warnBanner}>
                <View style={styles.warnTop}>
                  <AlertTriangle size={16} color="#B45309" />
                  <Text style={styles.warnTitle}>Some Classroom items could not load</Text>
                </View>
                <Text style={styles.warnText}>{summarizeIssues(visibleIssues)}</Text>
                <TouchableOpacity
                  style={styles.reconnectBtn}
                  activeOpacity={0.82}
                  disabled={connecting}
                  onPress={() => void handleReconnect()}
                >
                  <RotateCcw size={13} color="#FFFFFF" />
                  <Text style={styles.reconnectBtnText}>
                    {connecting ? 'Reconnecting…' : 'Reconnect & Allow All Scopes'}
                  </Text>
                </TouchableOpacity>
              </View>
            ) : null}

            {loading && !allCourses.length ? (
              <View style={styles.loadingCard}>
                <ActivityIndicator color={UI.blue} />
                <Text style={styles.loadingText}>Syncing Classroom courses…</Text>
              </View>
            ) : currentOnly && !currentCourses.length && allCourses.length > 0 ? (
              <View style={styles.blankCard}>
                <Folder size={26} color="#94A3B8" />
                <Text style={styles.blankTitle}>No courses matched current semester</Text>
                <Text style={styles.blankText}>
                  {usedPortalSubjects
                    ? 'Classroom names did not match your SRM subject codes.'
                    : 'Open Timetable or Attendance first so we can match this semester.'}
                </Text>
                <TouchableOpacity style={styles.outlineBtn} onPress={() => handleToggleScope(false)}>
                  <Text style={styles.outlineBtnText}>Show all {allCourses.length} active courses</Text>
                </TouchableOpacity>
              </View>
            ) : tab === 'classes' ? (
              !visibleCourses.length ? (
                <View style={styles.blankCard}>
                  <GraduationCap size={26} color="#94A3B8" />
                  <Text style={styles.blankText}>No active Classroom courses found.</Text>
                </View>
              ) : (
                <View style={styles.stack}>
                  {visibleCourses.map(course => {
                    const accent = colorFor(course.name);
                    const pendingCount = course.assignments.filter(a => a.submissionState === 'ASSIGNED').length;
                    const docCount = collectCourseDocs(course).length;
                    const nextDue = getNextDueAssignment(course);
                    const dueShort = nextDue ? formatShortDue(nextDue.dueMs) : '';
                    return (
                      <TouchableOpacity
                        key={course.id}
                        style={styles.courseCard}
                        activeOpacity={0.82}
                        onPress={() => handleOpenCourse(course, 'classwork')}
                      >
                        <View style={[styles.courseAccent, { backgroundColor: accent }]} />
                        <View style={styles.courseBody}>
                          <Text style={styles.courseName} numberOfLines={2}>{course.name}</Text>
                          {course.section || course.room ? (
                            <Text style={styles.courseMeta} numberOfLines={1}>
                              {[course.section, course.room].filter(Boolean).join(' · ')}
                            </Text>
                          ) : null}

                          {course.detailsLoaded ? (
                            nextDue ? (
                              <View
                                style={[
                                  styles.dueStrip,
                                  nextDue.isOverdue ? styles.dueStripOverdue : styles.dueStripUpcoming,
                                ]}
                              >
                                <Clock size={11} color={nextDue.isOverdue ? '#DC2626' : '#2563EB'} />
                                <Text
                                  style={[
                                    styles.dueStripText,
                                    nextDue.isOverdue ? styles.overdueText : styles.pendingText,
                                  ]}
                                  numberOfLines={1}
                                >
                                  {dueShort ? `${dueShort} · ` : 'Pending · '}
                                  {nextDue.title}
                                </Text>
                              </View>
                            ) : course.syncIssues.length > 0 ? (
                              <Text style={styles.warnInline} numberOfLines={1}>
                                Tap Reconnect above to load posts
                              </Text>
                            ) : null
                          ) : (
                            <Text style={styles.courseMeta}>Tap to sync posts…</Text>
                          )}

                          <View style={styles.courseStats}>
                            <View style={styles.miniPill}>
                              <Megaphone size={11} color="#64748B" />
                              <Text style={styles.miniPillText}>{course.announcements.length}</Text>
                            </View>
                            <View style={[styles.miniPill, pendingCount > 0 && styles.miniPillWarn]}>
                              <Paperclip size={11} color={pendingCount > 0 ? '#2563EB' : '#64748B'} />
                              <Text style={[styles.miniPillText, pendingCount > 0 && { color: '#2563EB' }]}>
                                {pendingCount} due
                              </Text>
                            </View>
                            <View style={styles.miniPill}>
                              <FileText size={11} color="#64748B" />
                              <Text style={styles.miniPillText}>{docCount}</Text>
                            </View>
                          </View>
                        </View>
                        <ChevronRight size={17} color="#94A3B8" />
                      </TouchableOpacity>
                    );
                  })}
                </View>
              )
            ) : tab === 'tasks' ? (
              !assignments.length ? (
                <View style={styles.blankCard}>
                  <CircleCheck size={26} color={visibleIssues.length ? '#F59E0B' : '#10B981'} />
                  <Text style={styles.blankText}>
                    {visibleIssues.length
                      ? 'Could not load assignments. Check the permission banner above.'
                      : loading || loadingMore
                        ? 'Loading assignments…'
                        : 'No assignments found. All clear!'}
                  </Text>
                </View>
              ) : (
                <View style={styles.stack}>{assignments.map(item => renderAssignmentCard(item, true))}</View>
              )
            ) : (
              <View style={styles.stack}>
                <TouchableOpacity
                  style={styles.uploadBanner}
                  activeOpacity={0.82}
                  disabled={!!uploadingId}
                  onPress={() => void handlePickAndUpload()}
                >
                  <View style={styles.uploadBannerIcon}>
                    <Upload size={18} color="#2563EB" />
                  </View>
                  <View style={styles.uploadBannerText}>
                    <Text style={styles.uploadBannerTitle}>Upload document to Drive</Text>
                    <Text style={styles.uploadBannerSub}>Pick PDF, PPT, DOC, or photo for assignments</Text>
                  </View>
                  <ChevronRight size={16} color="#94A3B8" />
                </TouchableOpacity>

                {needsTopicsScope ? (
                  <TouchableOpacity
                    style={styles.topicsHint}
                    disabled={connecting}
                    onPress={() => void handleEnableTopics()}
                  >
                    <Folder size={15} color="#2563EB" />
                    <Text style={styles.topicsHintText}>
                      Tap to enable exact Classroom sections (Lab Exercises, Materials, Syllabus)
                    </Text>
                    <ChevronRight size={15} color="#2563EB" />
                  </TouchableOpacity>
                ) : null}

                {visibleCourses.length > 1 ? (
                  <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filterChipRow}>
                    <TouchableOpacity
                      style={[styles.filterChip, docsCourseFilter === 'all' && styles.filterChipActive]}
                      onPress={() => setDocsCourseFilter('all')}
                    >
                      <Text style={[styles.filterChipText, docsCourseFilter === 'all' && styles.filterChipTextActive]}>
                        All ({visibleCourses.length})
                      </Text>
                    </TouchableOpacity>
                    {visibleCourses.map(c => {
                      const active = docsCourseFilter === c.id;
                      return (
                        <TouchableOpacity
                          key={c.id}
                          style={[styles.filterChip, active && styles.filterChipActive]}
                          onPress={() => setDocsCourseFilter(c.id)}
                        >
                          <Text style={[styles.filterChipText, active && styles.filterChipTextActive]}>
                            {shortCourseLabel(c.name)}
                          </Text>
                        </TouchableOpacity>
                      );
                    })}
                  </ScrollView>
                ) : null}

                {filteredDocsCourses.map(course =>
                  renderCourseDocsGrouped(course, docsCourseFilter === 'all' && filteredDocsCourses.length > 1)
                )}
              </View>
            )}
          </>
        )}
      </ScrollView>

      {/* Full-screen Subject Detail Modal so Classwork, Stream, and Docs scroll smoothly */}
      <Modal
        visible={!!selectedCourse}
        animationType="slide"
        statusBarTranslucent
        onRequestClose={() => setSelectedCourseId(null)}
      >
        <View
          style={[
            styles.courseModalRoot,
            { paddingTop: Math.max(insets.top, 12), paddingBottom: Math.max(insets.bottom, 8) },
          ]}
        >
          <View style={styles.courseModalBar}>
            <TouchableOpacity
              style={styles.modalIconBtn}
              onPress={() => setSelectedCourseId(null)}
              accessibilityRole="button"
              accessibilityLabel="Back to Classroom"
            >
              <ArrowLeft size={19} color={isDark ? '#F8FAFC' : '#0F172A'} />
            </TouchableOpacity>
            <View style={styles.courseModalTitleWrap}>
              <Text style={styles.courseModalTitle} numberOfLines={1}>
                {selectedCourse?.name || 'Course'}
              </Text>
              {selectedCourse?.section || selectedCourse?.room ? (
                <Text style={styles.courseModalMeta} numberOfLines={1}>
                  {[selectedCourse.section, selectedCourse.room].filter(Boolean).join(' · ')}
                </Text>
              ) : null}
            </View>
            {selectedCourse?.url ? (
              <TouchableOpacity
                style={styles.modalIconBtn}
                onPress={() => openUrl(selectedCourse.url)}
                accessibilityRole="button"
                accessibilityLabel="Open course in Google Classroom"
              >
                <ExternalLink size={17} color={isDark ? '#60A5FA' : '#2563EB'} />
              </TouchableOpacity>
            ) : null}
          </View>

          {selectedCourse ? (
            <>
              <View style={styles.modalTabTray}>
                {([
                  { key: 'classwork', label: `Classwork (${selectedCourse.assignments.length + selectedCourse.materialPosts.length})` },
                  { key: 'stream', label: `Stream (${selectedCourse.announcements.length})` },
                  { key: 'docs', label: `Docs (${collectCourseDocs(selectedCourse).length})` },
                ] as const).map(item => {
                  const active = courseTab === item.key;
                  return (
                    <TouchableOpacity
                      key={item.key}
                      style={[styles.modalTabPill, active && styles.tabPillActive]}
                      onPress={() => setCourseTab(item.key)}
                    >
                      <Text style={[styles.tabPillText, active && styles.tabPillTextActive]} numberOfLines={1}>
                        {item.label}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>

              <ScrollView
                style={styles.courseModalScroll}
                contentContainerStyle={styles.courseModalBody}
                showsVerticalScrollIndicator
              >
                {!selectedCourse.detailsLoaded ? (
                  <View style={styles.loadingCard}>
                    <ActivityIndicator color={UI.blue} />
                    <Text style={styles.loadingText}>Loading course posts…</Text>
                  </View>
                ) : null}

                {selectedCourse.syncIssues.length ? (
                  <View style={styles.warnBanner}>
                    <View style={styles.warnTop}>
                      <AlertTriangle size={15} color="#B45309" />
                      <Text style={styles.warnTitle}>Google Classroom API Error</Text>
                    </View>
                    <Text style={styles.warnText}>{summarizeIssues(selectedCourse.syncIssues)}</Text>
                    <TouchableOpacity
                      style={styles.reconnectBtn}
                      disabled={connecting}
                      onPress={() => {
                        setSelectedCourseId(null);
                        void handleReconnect();
                      }}
                    >
                      <RotateCcw size={13} color="#FFFFFF" />
                      <Text style={styles.reconnectBtnText}>Reconnect & Allow All Scopes</Text>
                    </TouchableOpacity>
                  </View>
                ) : null}

                {courseTab === 'classwork' ? (
                  groupCourseClassworkByTopic(selectedCourse).length ? (
                    groupCourseClassworkByTopic(selectedCourse).map(section => (
                      <View key={section.key} style={styles.topicSection}>
                        <View style={styles.topicHeader}>
                          <Text style={styles.topicTitle}>{section.title}</Text>
                          <Text style={styles.topicCount}>{section.items.length}</Text>
                        </View>
                        <View style={styles.stack}>
                          {section.items.map(entry =>
                            entry.kind === 'assignment' ? (
                              renderAssignmentCard(entry.assignment, false)
                            ) : (
                              <View key={entry.id} style={styles.card}>
                                <View style={styles.cardTopRow}>
                                  <View style={styles.materialTag}>
                                    <Folder size={11} color="#059669" />
                                    <Text style={styles.materialTagText}>Material</Text>
                                  </View>
                                  <Text style={styles.timeText}>{entry.material.postedLabel}</Text>
                                </View>
                                <Text style={styles.cardTitle}>{entry.material.title}</Text>
                                {entry.material.description ? (
                                  <Text style={styles.cardBody} numberOfLines={3}>{entry.material.description}</Text>
                                ) : null}
                                {entry.material.attachments.length ? (
                                  <View style={styles.attachWrap}>
                                    {entry.material.attachments.map(att => (
                                      <TouchableOpacity
                                        key={att.id}
                                        style={styles.attachChip}
                                        activeOpacity={0.78}
                                        onPress={() => setPreviewAttachment(att)}
                                      >
                                        <AttachmentIcon type={att.type} color={isDark ? '#60A5FA' : '#2563EB'} />
                                        <Text style={styles.attachText} numberOfLines={1}>{att.title}</Text>
                                      </TouchableOpacity>
                                    ))}
                                  </View>
                                ) : null}
                              </View>
                            )
                          )}
                        </View>
                      </View>
                    ))
                  ) : (
                    <Text style={styles.blankText}>No assignments or materials posted yet.</Text>
                  )
                ) : courseTab === 'stream' ? (
                  selectedCourse.announcements.length ? (
                    <View style={styles.stack}>
                      {selectedCourse.announcements.map(renderAnnouncementCard)}
                    </View>
                  ) : (
                    <Text style={styles.blankText}>No announcements in this course stream yet.</Text>
                  )
                ) : (
                  renderCourseDocsGrouped(selectedCourse, false)
                )}
              </ScrollView>
            </>
          ) : null}
        </View>
      </Modal>

      <BottomSheet visible={!!uploadResult} onClose={() => setUploadResult(null)}>
        {uploadResult ? (
          <View style={styles.sheetBody}>
            <View style={styles.uploadDoneIcon}>
              <CircleCheck size={28} color="#059669" />
            </View>
            <Text style={styles.sheetTitle}>{uploadResult.result.fileName}</Text>
            <Text style={styles.cardBody}>{uploadResult.result.message}</Text>
            <View style={styles.cardActions}>
              <TouchableOpacity
                style={styles.uploadBtn}
                onPress={() => openUrl(uploadResult.result.driveUrl)}
              >
                <ExternalLink size={14} color="#FFFFFF" />
                <Text style={styles.uploadBtnText}>Open Drive</Text>
              </TouchableOpacity>
              {uploadResult.assignmentUrl ? (
                <TouchableOpacity
                  style={styles.outlineBtn}
                  onPress={() => openUrl(uploadResult.assignmentUrl)}
                >
                  <Text style={styles.outlineBtnText}>Open Assignment</Text>
                </TouchableOpacity>
              ) : null}
            </View>
          </View>
        ) : null}
      </BottomSheet>

      <DocumentPreviewModal
        attachment={previewAttachment}
        onClose={() => setPreviewAttachment(null)}
      />
    </>
  );
}

const styles = createStyles({
  content: { paddingHorizontal: 16, gap: 13 },
  headerRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  headerText: { flex: 1, minWidth: 0, gap: 2 },
  title: { fontSize: 22, fontWeight: '700', color: '#0F172A', letterSpacing: -0.3 },
  subtitle: { fontSize: 12, color: '#64748B', fontWeight: '400' },
  headerActions: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  iconBtn: { width: 36, height: 36, borderRadius: 12, backgroundColor: '#EFF6FF', borderWidth: 1, borderColor: '#DBEAFE', alignItems: 'center', justifyContent: 'center' },
  iconBtnDanger: { width: 36, height: 36, borderRadius: 12, backgroundColor: '#FEF2F2', borderWidth: 1, borderColor: '#FECACA', alignItems: 'center', justifyContent: 'center' },
  emptyCard: { backgroundColor: '#FFFFFF', borderRadius: 22, borderWidth: 1, borderColor: '#E2E8F0', padding: 24, alignItems: 'center', gap: 12, marginTop: 10 },
  emptyIcon: { width: 58, height: 58, borderRadius: 18, backgroundColor: '#EFF6FF', alignItems: 'center', justifyContent: 'center' },
  emptyTitle: { fontSize: 18, fontWeight: '700', color: '#0F172A', textAlign: 'center' },
  emptyBody: { fontSize: 13, color: '#64748B', textAlign: 'center', lineHeight: 19 },
  primaryBtn: { marginTop: 4, height: 48, paddingHorizontal: 22, borderRadius: 15, backgroundColor: '#2563EB', flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, width: '100%' },
  primaryBtnText: { color: '#FFFFFF', fontSize: 14, fontWeight: '700' },
  errorNote: { fontSize: 11.5, color: '#DC2626', textAlign: 'center', lineHeight: 17 },
  semBar: { flexDirection: 'row', gap: 8 },
  semPill: { flex: 1, paddingVertical: 8, borderRadius: 12, backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#E2E8F0', alignItems: 'center' },
  semPillActive: { backgroundColor: '#2563EB', borderColor: '#2563EB' },
  semPillText: { fontSize: 12, fontWeight: '600', color: '#475569' },
  semPillTextActive: { color: '#FFFFFF', fontWeight: '700' },
  statsRow: { flexDirection: 'row', gap: 8 },
  statBox: { flex: 1, backgroundColor: '#FFFFFF', borderRadius: 15, borderWidth: 1, borderColor: '#E2E8F0', paddingVertical: 11, alignItems: 'center', gap: 1 },
  statWarn: { borderColor: '#FECACA', backgroundColor: '#FEF2F2' },
  statNum: { fontSize: 18, fontWeight: '800', color: '#0F172A' },
  statLbl: { fontSize: 10.5, fontWeight: '600', color: '#64748B' },
  tabTray: { flexDirection: 'row', backgroundColor: 'rgba(15,23,42,0.06)', borderRadius: 15, padding: 4, gap: 4 },
  tabPill: { flex: 1, paddingVertical: 8.5, borderRadius: 11, alignItems: 'center' },
  tabPillActive: { backgroundColor: '#FFFFFF', shadowColor: '#0F172A', shadowOpacity: 0.08, shadowRadius: 6, shadowOffset: { width: 0, height: 2 }, elevation: 2 },
  tabPillText: { fontSize: 12, fontWeight: '600', color: '#64748B' },
  tabPillTextActive: { color: '#0F172A', fontWeight: '700' },
  errorBanner: { padding: 12, borderRadius: 14, backgroundColor: '#FEE2E2', borderWidth: 1, borderColor: '#FECACA' },
  errorBannerText: { fontSize: 12, fontWeight: '600', color: '#DC2626', lineHeight: 17 },
  warnBanner: { padding: 12, borderRadius: 14, backgroundColor: '#FEF3C7', borderWidth: 1, borderColor: '#FDE68A', gap: 7 },
  warnTop: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  warnTitle: { fontSize: 12.5, fontWeight: '700', color: '#92400E', flex: 1 },
  warnText: { fontSize: 11.5, color: '#78350F', lineHeight: 16 },
  warnInline: { fontSize: 11, color: '#B45309', fontWeight: '600' },
  reconnectBtn: { alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 12, paddingVertical: 7, borderRadius: 10, backgroundColor: '#D97706' },
  reconnectBtnText: { color: '#FFFFFF', fontSize: 11.5, fontWeight: '700' },
  loadingCard: { paddingVertical: 28, alignItems: 'center', gap: 8 },
  loadingText: { fontSize: 12.5, color: '#64748B', fontWeight: '500' },
  blankCard: { backgroundColor: '#FFFFFF', borderRadius: 18, borderWidth: 1, borderColor: '#E2E8F0', padding: 26, alignItems: 'center', gap: 8 },
  blankTitle: { fontSize: 14.5, fontWeight: '700', color: '#0F172A', textAlign: 'center' },
  blankText: { fontSize: 12.5, color: '#64748B', textAlign: 'center', lineHeight: 18 },
  stack: { gap: 10 },
  courseCard: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: '#FFFFFF', borderRadius: 18, borderWidth: 1, borderColor: '#E2E8F0', paddingRight: 14, overflow: 'hidden' },
  courseAccent: { width: 5, alignSelf: 'stretch' },
  courseBody: { flex: 1, minWidth: 0, paddingVertical: 14, gap: 5 },
  courseName: { fontSize: 14.5, fontWeight: '700', color: '#0F172A', lineHeight: 20 },
  courseMeta: { fontSize: 11.5, color: '#64748B', fontWeight: '500' },
  dueStrip: { flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 8, paddingVertical: 4, borderRadius: 8, alignSelf: 'flex-start', maxWidth: '100%' },
  dueStripUpcoming: { backgroundColor: '#EFF6FF' },
  dueStripOverdue: { backgroundColor: '#FEE2E2' },
  dueStripText: { fontSize: 11, fontWeight: '600', flexShrink: 1 },
  courseStats: { flexDirection: 'row', gap: 6, flexWrap: 'wrap', marginTop: 1 },
  miniPill: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 8, paddingVertical: 3, borderRadius: 999, backgroundColor: '#F1F5F9' },
  miniPillWarn: { backgroundColor: '#EFF6FF' },
  miniPillText: { fontSize: 10.5, fontWeight: '600', color: '#475569' },
  card: { backgroundColor: '#FFFFFF', borderRadius: 18, borderWidth: 1, borderColor: '#E2E8F0', padding: 14, gap: 8 },
  cardTopRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  courseTag: { paddingHorizontal: 9, paddingVertical: 3, borderRadius: 8, maxWidth: '68%' },
  courseTagText: { fontSize: 10.5, fontWeight: '700' },
  msgBadge: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 8, paddingVertical: 3, borderRadius: 8, backgroundColor: '#EFF6FF' },
  msgBadgeText: { fontSize: 10.5, fontWeight: '700', color: '#2563EB' },
  materialTag: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 8, paddingVertical: 3, borderRadius: 8, backgroundColor: '#ECFDF5' },
  materialTagText: { fontSize: 10.5, fontWeight: '700', color: '#059669' },
  timeText: { fontSize: 11, color: '#64748B', fontWeight: '500' },
  statusPill: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 999 },
  statusDone: { backgroundColor: '#DCFCE7' },
  statusOverdue: { backgroundColor: '#FEE2E2' },
  statusPending: { backgroundColor: '#EFF6FF' },
  statusPillText: { fontSize: 10.5, fontWeight: '700' },
  doneText: { color: '#059669' },
  overdueText: { color: '#DC2626' },
  pendingText: { color: '#2563EB' },
  cardTitle: { fontSize: 14.5, fontWeight: '700', color: '#0F172A', lineHeight: 20 },
  dueText: { fontSize: 11.5, fontWeight: '600', color: '#64748B' },
  cardBody: { fontSize: 13, color: '#334155', lineHeight: 19 },
  attachWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 7 },
  attachChip: { flexDirection: 'row', alignItems: 'center', gap: 5, maxWidth: '100%', paddingHorizontal: 10, paddingVertical: 6, borderRadius: 10, backgroundColor: '#F8FAFC', borderWidth: 1, borderColor: '#E2E8F0' },
  submittedBox: { gap: 5, paddingTop: 4, borderTopWidth: 1, borderTopColor: '#F1F5F9' },
  submittedLabel: { fontSize: 10.5, fontWeight: '700', color: '#059669' },
  submittedChip: { borderColor: '#BBF7D0', backgroundColor: '#F0FDF4' },
  attachText: { fontSize: 11.5, fontWeight: '600', color: '#0F172A', flexShrink: 1 },
  cardActions: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 2 },
  uploadBtn: { flex: 1, height: 38, borderRadius: 11, backgroundColor: '#2563EB', flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, paddingHorizontal: 12 },
  uploadBtnText: { fontSize: 12.5, fontWeight: '700', color: '#FFFFFF' },
  outlineBtn: { height: 38, paddingHorizontal: 14, borderRadius: 11, backgroundColor: '#F8FAFC', borderWidth: 1, borderColor: '#CBD5E1', flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 5 },
  outlineBtnText: { fontSize: 12.5, fontWeight: '600', color: '#0F172A' },
  inlineLink: { flexDirection: 'row', alignItems: 'center', gap: 5, alignSelf: 'flex-start' },
  inlineLinkText: { fontSize: 12, fontWeight: '600', color: '#2563EB' },
  uploadBanner: { flexDirection: 'row', alignItems: 'center', gap: 11, backgroundColor: '#EFF6FF', borderRadius: 17, borderWidth: 1, borderColor: '#BFDBFE', padding: 13 },
  uploadBannerIcon: { width: 38, height: 38, borderRadius: 12, backgroundColor: '#DBEAFE', alignItems: 'center', justifyContent: 'center' },
  uploadBannerText: { flex: 1, minWidth: 0 },
  uploadBannerTitle: { fontSize: 13.5, fontWeight: '700', color: '#0F172A' },
  uploadBannerSub: { fontSize: 11, color: '#475569', marginTop: 1 },
  topicsHint: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: '#EFF6FF', borderRadius: 13, borderWidth: 1, borderColor: '#DBEAFE', paddingHorizontal: 12, paddingVertical: 10 },
  topicsHintText: { flex: 1, fontSize: 11.5, fontWeight: '600', color: '#1E40AF', lineHeight: 16 },
  filterChipRow: { gap: 8, paddingVertical: 2 },
  filterChip: { paddingHorizontal: 13, paddingVertical: 7, borderRadius: 999, backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#E2E8F0' },
  filterChipActive: { backgroundColor: '#2563EB', borderColor: '#2563EB' },
  filterChipText: { fontSize: 11.5, fontWeight: '600', color: '#475569' },
  filterChipTextActive: { color: '#FFFFFF', fontWeight: '700' },
  subjectDocCard: { backgroundColor: '#FFFFFF', borderRadius: 20, borderWidth: 1, borderColor: '#E2E8F0', overflow: 'hidden' },
  subjectDocHead: { flexDirection: 'row', alignItems: 'center', gap: 11, paddingHorizontal: 14, paddingVertical: 14, backgroundColor: '#F8FAFC' },
  subjectDot: { width: 9, height: 34, borderRadius: 5 },
  subjectDocHeadText: { flex: 1, minWidth: 0, gap: 2 },
  subjectDocTitle: { fontSize: 14, fontWeight: '700', color: '#0F172A', lineHeight: 19 },
  subjectDocMeta: { fontSize: 11, color: '#64748B', fontWeight: '600' },
  topicList: { padding: 12, gap: 14 },
  topicSection: { gap: 8 },
  topicHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 4, paddingBottom: 4, borderBottomWidth: 1, borderBottomColor: '#E2E8F0' },
  topicTitle: { fontSize: 13.5, fontWeight: '700', color: '#0F172A' },
  topicCount: { fontSize: 11, fontWeight: '700', color: '#64748B', backgroundColor: '#F1F5F9', paddingHorizontal: 7, paddingVertical: 2, borderRadius: 999 },
  topicItems: { gap: 7 },
  emptyTopicText: { fontSize: 12, color: '#64748B', padding: 14 },
  docRow: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: '#F8FAFC', borderRadius: 14, borderWidth: 1, borderColor: '#E2E8F0', padding: 11 },
  docDownloadBtn: { width: 34, height: 34, borderRadius: 10, backgroundColor: '#EFF6FF', alignItems: 'center', justifyContent: 'center' },
  docIcon: { width: 36, height: 36, borderRadius: 11, alignItems: 'center', justifyContent: 'center' },
  docMeta: { flex: 1, minWidth: 0, gap: 2 },
  docTitle: { fontSize: 12.5, fontWeight: '700', color: '#0F172A', lineHeight: 17 },
  docSubRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  docSub: { fontSize: 10.5, color: '#64748B', fontWeight: '500', flex: 1 },
  srcBadge: { paddingHorizontal: 6, paddingVertical: 1, borderRadius: 5, backgroundColor: '#EFF6FF' },
  srcBadgeDone: { backgroundColor: '#DCFCE7' },
  srcBadgeText: { fontSize: 9.5, fontWeight: '700', color: '#2563EB' },
  courseModalRoot: { flex: 1, backgroundColor: '#F8FAFC' },
  courseModalBar: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 10, paddingVertical: 8, backgroundColor: '#FFFFFF', borderBottomWidth: 1, borderBottomColor: '#E2E8F0' },
  modalIconBtn: { width: 38, height: 38, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  courseModalTitleWrap: { flex: 1, minWidth: 0 },
  courseModalTitle: { fontSize: 14.5, fontWeight: '700', color: '#0F172A' },
  courseModalMeta: { fontSize: 11, color: '#64748B', fontWeight: '500' },
  modalTabTray: { flexDirection: 'row', margin: 12, backgroundColor: 'rgba(15,23,42,0.06)', borderRadius: 14, padding: 4, gap: 4 },
  modalTabPill: { flex: 1, paddingVertical: 8, borderRadius: 10, alignItems: 'center' },
  courseModalScroll: { flex: 1 },
  courseModalBody: { paddingHorizontal: 14, paddingBottom: 28, gap: 12 },
  sheetBody: { padding: 20, gap: 12 },
  sheetTitle: { fontSize: 17, fontWeight: '700', color: '#0F172A', lineHeight: 23 },
  uploadDoneIcon: { width: 52, height: 52, borderRadius: 26, backgroundColor: '#DCFCE7', alignItems: 'center', justifyContent: 'center', alignSelf: 'center' },
});
