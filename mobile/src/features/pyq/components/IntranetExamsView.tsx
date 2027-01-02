import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  RefreshControl,
  ScrollView,
  TouchableOpacity,
  View,
} from 'react-native';
import { DocumentPreviewModal, type MobileAttachment } from '@/features/google';
import { session } from '@/portal/client';
import { useRecord } from '@/records/records';
import { createStyles } from '@/shared/lib/scale';
import { useStore } from '@/shared/lib/store';
import { Text, TextInput } from '@/shared/ui/Text';
import {
  ArrowLeft,
  ChevronRight,
  CircleCheck,
  Download,
  Eye,
  EyeOff,
  FileText,
  Folder,
  Lock,
  LogOut,
  RefreshCw,
  Search,
  Sparkles,
  Trash2,
  X,
} from '@/shared/ui/icons';
import { UI, useChromePadding } from '@/shared/ui/theme';
import { toast } from '@/shared/ui/toast';
import { usePreferences } from '@/storage/preferences';
import {
  clearIntranetCache,
  clearIntranetSession,
  fetchIntranetFolder,
  getIntranetDownloadsMap,
  getStoredIntranetSession,
  loadIntranetPdfForPreview,
  loginIntranet,
  QUESTION_PAPERS_PID,
  readCachedIntranetListing,
  removeOfflineIntranetPdf,
  saveIntranetPdfToDownloads,
  tagCurrentSemesterFiles,
  type DownloadedIntranetMap,
  type IntranetFileItem,
  type IntranetFolderItem,
  type IntranetListing,
} from '../lib/intranetApi';

type Crumb = { pid: number; name: string };
type Scope = 'all' | 'mine' | 'offline';
type RowItem =
  | { kind: 'folder'; data: IntranetFolderItem }
  | { kind: 'file'; data: IntranetFileItem };

function fileToAttachment(file: IntranetFileItem): MobileAttachment {
  return {
    id: `intranet:${file.fileId}`,
    title: file.code ? `${file.code} · ${file.title}` : file.title,
    url: file.downloadUrl,
    type: 'PDF',
    courseId: file.code || file.fileId,
    courseName: 'SRMAP Intranet',
    topicName: file.examType,
    uploadedAt: file.dateLabel,
  };
}

export function IntranetExamsView({ headerTop }: { headerTop?: React.ReactNode }) {
  const chrome = useChromePadding();
  const { theme } = usePreferences();
  const isDark = theme === 'dark';
  const schedule = useRecord('schedule');
  const profile = useRecord('profile');
  const { account } = useStore(session.state);
  const subjects = useMemo(() => schedule.value?.subjects ?? [], [schedule.value?.subjects]);

  const [stored, setStored] = useState(() => getStoredIntranetSession());
  const [username, setUsername] = useState(
    () => getStoredIntranetSession()?.username || profile.value?.registerNo || account || ''
  );
  const [password, setPassword] = useState('');
  const [showPwd, setShowPwd] = useState(false);
  const [signingIn, setSigningIn] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const [crumbs, setCrumbs] = useState<Crumb[]>([{ pid: QUESTION_PAPERS_PID, name: 'Question Papers' }]);
  const currentPid = crumbs[crumbs.length - 1].pid;
  const [listing, setListing] = useState<IntranetListing | null>(() => readCachedIntranetListing(QUESTION_PAPERS_PID));
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [scope, setScope] = useState<Scope>('all');
  const [downloadedMap, setDownloadedMap] = useState<DownloadedIntranetMap>(() => getIntranetDownloadsMap());
  const [busyId, setBusyId] = useState<string | null>(null);
  const [previewFile, setPreviewFile] = useState<IntranetFileItem | null>(null);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const loadPid = useCallback(async (pid: number, quiet = false) => {
    const cached = readCachedIntranetListing(pid);
    if (cached && mountedRef.current) setListing(tagCurrentSemesterFiles(cached, subjects));
    else if (mountedRef.current) setListing(null);

    if (!quiet) setLoading(true);
    setError(null);
    try {
      const fresh = await fetchIntranetFolder(pid, subjects);
      if (!mountedRef.current) return;
      setListing(fresh);
      setStored(getStoredIntranetSession());
    } catch (err) {
      if (!mountedRef.current) return;
      const msg = err instanceof Error ? err.message : 'Could not load Intranet folder.';
      if (msg === 'AUTH_REQUIRED') {
        setStored(null);
        return;
      }
      setError(msg);
      if (!quiet) toast.error(msg);
    } finally {
      if (mountedRef.current) setLoading(false);
    }
  }, [subjects]);

  useEffect(() => {
    if (!stored) return;
    const timer = setTimeout(() => {
      void loadPid(currentPid, !!readCachedIntranetListing(currentPid));
    }, 0);
    return () => clearTimeout(timer);
  }, [stored, currentPid, loadPid]);

  const handleLogin = async () => {
    if (signingIn) return;
    setSigningIn(true);
    setAuthError(null);
    try {
      const next = await loginIntranet(username, password);
      if (!mountedRef.current) return;
      setStored(next);
      setPassword('');
      setCrumbs([{ pid: QUESTION_PAPERS_PID, name: 'Question Papers' }]);
      toast.success('Connected to SRMAP Intranet!');
    } catch (err) {
      if (!mountedRef.current) return;
      setAuthError(err instanceof Error ? err.message : 'Login failed.');
    } finally {
      if (mountedRef.current) setSigningIn(false);
    }
  };

  const handleLogout = () => {
    clearIntranetSession();
    clearIntranetCache();
    setStored(null);
    setListing(null);
    setCrumbs([{ pid: QUESTION_PAPERS_PID, name: 'Question Papers' }]);
    toast.info('Signed out of Intranet.');
  };

  const openFolder = (folder: IntranetFolderItem) => {
    setQuery('');
    setScope('all');
    setCrumbs(prev => [...prev, { pid: folder.pid, name: folder.name }]);
  };

  const jumpCrumb = (idx: number) => {
    setQuery('');
    setScope('all');
    setCrumbs(prev => prev.slice(0, idx + 1));
  };

  const goBack = () => {
    if (crumbs.length > 1) jumpCrumb(crumbs.length - 2);
  };

  const handleDownload = async (file: IntranetFileItem) => {
    setBusyId(file.fileId);
    try {
      const res = await saveIntranetPdfToDownloads(file);
      if (mountedRef.current) setDownloadedMap(getIntranetDownloadsMap());
      toast.success(res.savedDirectly ? `Saved offline & to ${res.location}` : `Saved offline · Shared ${res.fileName}`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Download failed.');
    } finally {
      if (mountedRef.current) setBusyId(null);
    }
  };

  const handleRemoveOffline = async (file: IntranetFileItem) => {
    const next = await removeOfflineIntranetPdf(file.fileId);
    if (mountedRef.current) {
      setDownloadedMap(next);
      toast.info('Removed offline PDF copy.');
    }
  };

  const handleLoadPreview = useCallback(async () => {
    if (!previewFile) throw new Error('No file selected.');
    const payload = await loadIntranetPdfForPreview(previewFile);
    if (mountedRef.current) setDownloadedMap(getIntranetDownloadsMap());
    return payload;
  }, [previewFile]);

  const taggedListing = useMemo(
    () => (listing ? tagCurrentSemesterFiles(listing, subjects) : null),
    [listing, subjects]
  );

  const rows = useMemo<RowItem[]>(() => {
    if (!taggedListing) return [];
    const q = query.trim().toLowerCase();
    const compactQ = q.replace(/[^a-z0-9]/g, '');

    const out: RowItem[] = [];
    if (scope === 'all') {
      for (const folder of taggedListing.folders) {
        if (!q || folder.name.toLowerCase().includes(q)) {
          out.push({ kind: 'folder', data: folder });
        }
      }
    }
    for (const file of taggedListing.files) {
      if (scope === 'mine' && !file.matchedCurrentSem) continue;
      if (scope === 'offline' && !downloadedMap[file.fileId]) continue;
      if (q) {
        const hay = `${file.title} ${file.code} ${file.examType} ${file.variant}`.toLowerCase();
        const codeCompact = file.code.toLowerCase().replace(/[^a-z0-9]/g, '');
        if (!hay.includes(q) && !(compactQ.length >= 2 && codeCompact.includes(compactQ))) continue;
      }
      out.push({ kind: 'file', data: file });
    }
    return out;
  }, [taggedListing, query, scope, downloadedMap]);

  const fileCounts = useMemo(() => {
    const files = taggedListing?.files ?? [];
    return {
      total: files.length,
      mine: files.filter(f => f.matchedCurrentSem).length,
      offline: files.filter(f => !!downloadedMap[f.fileId]).length,
    };
  }, [taggedListing, downloadedMap]);

  const previewAttachment = useMemo(
    () => (previewFile ? fileToAttachment(previewFile) : null),
    [previewFile]
  );

  if (!stored) {
    return (
      <ScrollView
        contentContainerStyle={[
          styles.loginScroll,
          { paddingTop: chrome.paddingTop, paddingBottom: chrome.paddingBottom + 24 },
        ]}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        {headerTop}
        <View style={[styles.loginCard, isDark && styles.cardDark]}>
          <View style={styles.loginIconBox}>
            <Lock size={22} color="#2563EB" />
          </View>
          <Text style={[styles.loginTitle, isDark && styles.textDark]}>Connect SRMAP Intranet</Text>
          <Text style={[styles.loginSub, isDark && styles.mutedDark]}>
            Access End Term, Mid Term & latest May 2026 papers directly from intranet.srmap.edu.in. Credentials stay encrypted on this device only.
          </Text>

          <View style={styles.field}>
            <Text style={[styles.fieldLabel, isDark && styles.mutedDark]}>Student ID</Text>
            <TextInput
              value={username}
              onChangeText={setUsername}
              placeholder="AP2411001XXXX"
              placeholderTextColor="#94A3B8"
              style={[styles.input, isDark && styles.inputDark]}
              autoCapitalize="characters"
              autoCorrect={false}
            />
          </View>

          <View style={styles.field}>
            <Text style={[styles.fieldLabel, isDark && styles.mutedDark]}>Intranet Password</Text>
            <View style={[styles.pwdRow, isDark && styles.inputDark]}>
              <TextInput
                value={password}
                onChangeText={setPassword}
                placeholder="Enter Intranet password"
                placeholderTextColor="#94A3B8"
                style={[styles.pwdInput, isDark && styles.textDark]}
                secureTextEntry={!showPwd}
                autoCapitalize="none"
                autoCorrect={false}
                onSubmitEditing={() => void handleLogin()}
              />
              <TouchableOpacity onPress={() => setShowPwd(v => !v)} hitSlop={8}>
                {showPwd ? <EyeOff size={17} color="#64748B" /> : <Eye size={17} color="#64748B" />}
              </TouchableOpacity>
            </View>
          </View>

          {authError ? <Text style={styles.authError}>{authError}</Text> : null}

          <TouchableOpacity
            style={[styles.signInBtn, signingIn && styles.btnDisabled]}
            activeOpacity={0.85}
            disabled={signingIn}
            onPress={() => void handleLogin()}
            accessibilityRole="button"
          >
            {signingIn ? (
              <ActivityIndicator size="small" color="#FFFFFF" />
            ) : (
              <Text style={styles.signInBtnText}>Sign In & Browse Papers</Text>
            )}
          </TouchableOpacity>

          <Text style={[styles.loginFootnote, isDark && styles.mutedDark]}>
            Best accessed on SRMAP campus Wi-Fi. Downloaded papers stay readable offline anytime.
          </Text>
        </View>
      </ScrollView>
    );
  }

  const listHeader = (
    <View style={styles.headerBlock}>
      {headerTop}
      <View style={styles.titleRow}>
        <View style={styles.titleLeft}>
          <Text style={[styles.pageTitle, isDark && styles.textDark]} numberOfLines={1}>
            {crumbs[crumbs.length - 1].name}
          </Text>
          <Text style={[styles.pageSub, isDark && styles.mutedDark]}>
            Intranet · {stored.username} · Mid & End Term
          </Text>
        </View>
        <View style={styles.headerActions}>
          <TouchableOpacity
            style={[styles.iconBtn, isDark && styles.iconBtnDark]}
            onPress={() => void loadPid(currentPid, false)}
            disabled={loading}
            accessibilityLabel="Refresh Intranet folder"
          >
            {loading ? (
              <ActivityIndicator size="small" color={UI.blue} />
            ) : (
              <RefreshCw size={16} color={isDark ? '#93C5FD' : UI.blue} />
            )}
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.iconBtn, styles.logoutBtn]}
            onPress={handleLogout}
            accessibilityLabel="Sign out of Intranet"
          >
            <LogOut size={16} color="#DC2626" />
          </TouchableOpacity>
        </View>
      </View>

      <View style={styles.crumbRow}>
        {crumbs.length > 1 ? (
          <TouchableOpacity style={[styles.backPill, isDark && styles.chipDark]} onPress={goBack} hitSlop={4}>
            <ArrowLeft size={13} color={isDark ? '#F8FAFC' : '#334155'} />
          </TouchableOpacity>
        ) : null}
        {crumbs.map((c, idx) => {
          const last = idx === crumbs.length - 1;
          return (
            <TouchableOpacity
              key={`${c.pid}:${idx}`}
              style={[styles.crumbPill, isDark && styles.chipDark, last && styles.crumbActive]}
              onPress={() => jumpCrumb(idx)}
              disabled={last}
            >
              <Text style={[styles.crumbText, isDark && styles.mutedDark, last && styles.crumbTextActive]}>
                {c.name}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>

      <View style={[styles.searchBox, isDark && styles.cardDark]}>
        <Search size={16} color={isDark ? '#94A3B8' : '#64748B'} />
        <TextInput
          value={query}
          onChangeText={setQuery}
          placeholder="Search folder, subject code (CSE 302)…"
          placeholderTextColor={isDark ? '#64748B' : '#94A3B8'}
          style={[styles.searchInput, isDark && styles.textDark]}
          autoCorrect={false}
          autoCapitalize="none"
        />
        {query ? (
          <TouchableOpacity onPress={() => setQuery('')} hitSlop={8}>
            <X size={16} color="#94A3B8" />
          </TouchableOpacity>
        ) : null}
      </View>

      {fileCounts.total > 0 ? (
        <View style={styles.wrapRow}>
          {([
            { key: 'all' as const, label: `All (${fileCounts.total})` },
            { key: 'mine' as const, label: `My Sem (${fileCounts.mine})` },
            { key: 'offline' as const, label: `Offline (${fileCounts.offline})` },
          ]).map(opt => {
            const active = scope === opt.key;
            return (
              <TouchableOpacity
                key={opt.key}
                style={[styles.chip, isDark && styles.chipDark, active && styles.chipActive]}
                onPress={() => setScope(opt.key)}
              >
                <Text style={[styles.chipText, isDark && styles.mutedDark, active && styles.chipTextActive]}>
                  {opt.label}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>
      ) : null}

      {error ? (
        <View style={[styles.errorBanner, isDark && styles.errorBannerDark]}>
          <Text style={styles.errorText}>{error}</Text>
          <TouchableOpacity onPress={() => void loadPid(currentPid, false)}>
            <Text style={styles.retryText}>Retry</Text>
          </TouchableOpacity>
        </View>
      ) : null}
    </View>
  );

  return (
    <>
      <FlatList
        data={rows}
        keyExtractor={item => (item.kind === 'folder' ? `d:${item.data.pid}` : `f:${item.data.fileId}`)}
        ListHeaderComponent={listHeader}
        renderItem={({ item }) => {
          if (item.kind === 'folder') {
            return (
              <TouchableOpacity
                style={[styles.folderCard, isDark && styles.cardDark]}
                activeOpacity={0.78}
                onPress={() => openFolder(item.data)}
                accessibilityRole="button"
              >
                <View style={[styles.folderIconBox, isDark && styles.folderIconDark]}>
                  <Folder size={20} color={isDark ? '#93C5FD' : '#2563EB'} />
                </View>
                <Text style={[styles.folderTitle, isDark && styles.textDark]} numberOfLines={2}>
                  {item.data.name}
                </Text>
                <ChevronRight size={17} color="#94A3B8" />
              </TouchableOpacity>
            );
          }

          const file = item.data;
          const offline = downloadedMap[file.fileId];
          const busy = busyId === file.fileId;
          return (
            <View style={[styles.fileCard, isDark && styles.cardDark, file.matchedCurrentSem && styles.fileCardMatched]}>
              <TouchableOpacity
                style={styles.fileMain}
                activeOpacity={0.78}
                onPress={() => setPreviewFile(file)}
                accessibilityRole="button"
              >
                <View style={[styles.pdfIconBox, offline && styles.pdfIconOffline]}>
                  <FileText size={20} color={offline ? '#059669' : '#2563EB'} />
                </View>
                <View style={styles.fileText}>
                  <View style={styles.badgeRow}>
                    {file.examType !== 'Other' ? (
                      <View style={[styles.badge, file.examType === 'Mid Term' ? styles.midBadge : styles.endBadge]}>
                        <Text style={[styles.badgeText, file.examType === 'Mid Term' ? styles.midText : styles.endText]}>
                          {file.examType}
                        </Text>
                      </View>
                    ) : null}
                    {file.code ? (
                      <View style={styles.codeBadge}>
                        <Text style={styles.codeBadgeText}>{file.code}</Text>
                      </View>
                    ) : null}
                    {file.variant ? (
                      <View style={styles.variantBadge}>
                        <Text style={styles.variantBadgeText}>{file.variant}</Text>
                      </View>
                    ) : null}
                    {file.matchedCurrentSem ? (
                      <View style={styles.mineBadge}>
                        <Sparkles size={10} color="#047857" />
                        <Text style={styles.mineBadgeText}>My Sem</Text>
                      </View>
                    ) : null}
                    {offline ? (
                      <View style={styles.offlineBadge}>
                        <CircleCheck size={10} color="#059669" />
                        <Text style={styles.offlineBadgeText}>Offline</Text>
                      </View>
                    ) : null}
                  </View>
                  <Text style={[styles.fileTitle, isDark && styles.textDark]} numberOfLines={3}>
                    {file.title}
                  </Text>
                  <Text style={[styles.fileMeta, isDark && styles.mutedDark]} numberOfLines={1}>
                    {[file.sizeLabel || null, file.dateLabel || null].filter(Boolean).join(' · ') || 'PDF Document'}
                  </Text>
                </View>
              </TouchableOpacity>
              <View style={[styles.actionsRow, isDark && styles.actionsRowDark]}>
                <TouchableOpacity
                  style={styles.previewBtn}
                  activeOpacity={0.8}
                  disabled={busy}
                  onPress={() => setPreviewFile(file)}
                >
                  <FileText size={14} color="#FFFFFF" />
                  <Text style={styles.previewBtnText}>{offline ? 'Open offline (HD)' : 'Preview HD PDF'}</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.smallActionBtn, isDark && styles.smallActionDark]}
                  disabled={busy}
                  onPress={() => void handleDownload(file)}
                  accessibilityLabel="Download to device"
                >
                  {busy ? (
                    <ActivityIndicator size="small" color={UI.blue} />
                  ) : (
                    <Download size={16} color={isDark ? '#93C5FD' : UI.blue} />
                  )}
                </TouchableOpacity>
                {offline ? (
                  <TouchableOpacity
                    style={[styles.smallActionBtn, styles.deleteBtn]}
                    disabled={busy}
                    onPress={() => void handleRemoveOffline(file)}
                    accessibilityLabel="Remove offline copy"
                  >
                    <Trash2 size={15} color="#DC2626" />
                  </TouchableOpacity>
                ) : null}
              </View>
            </View>
          );
        }}
        ItemSeparatorComponent={() => <View style={styles.separator} />}
        contentContainerStyle={[
          styles.content,
          { paddingTop: chrome.paddingTop, paddingBottom: chrome.paddingBottom + 16 },
        ]}
        ListEmptyComponent={
          <View style={styles.emptyBox}>
            {loading ? (
              <>
                <ActivityIndicator size="large" color={UI.blue} />
                <Text style={[styles.emptyTitle, isDark && styles.textDark]}>Loading from SRMAP Intranet…</Text>
              </>
            ) : (
              <>
                <Folder size={32} color="#94A3B8" />
                <Text style={[styles.emptyTitle, isDark && styles.textDark]}>
                  {error ? 'Could not reach Intranet' : 'No folders or papers here'}
                </Text>
                <Text style={[styles.emptySub, isDark && styles.mutedDark]}>
                  {error
                    ? 'Make sure you are on SRMAP campus Wi-Fi and pull down to retry.'
                    : 'Try clearing search/filters or pulling down to refresh.'}
                </Text>
              </>
            )}
          </View>
        }
        refreshControl={
          <RefreshControl
            refreshing={loading && !!listing}
            onRefresh={() => void loadPid(currentPid, false)}
            colors={[UI.blue]}
            progressViewOffset={chrome.paddingTop - 10}
          />
        }
        showsVerticalScrollIndicator={false}
      />

      <DocumentPreviewModal
        attachment={previewAttachment}
        onClose={() => setPreviewFile(null)}
        loadPayload={handleLoadPreview}
      />
    </>
  );
}

const styles = createStyles({
  content: { paddingHorizontal: 14 },
  loginScroll: { paddingHorizontal: 14, gap: 12 },
  loginCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 22,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    padding: 20,
    gap: 12,
    marginTop: 8,
  },
  cardDark: { backgroundColor: '#0F172A', borderColor: '#1E293B' },
  loginIconBox: {
    width: 46,
    height: 46,
    borderRadius: 15,
    backgroundColor: '#EFF6FF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  loginTitle: { fontSize: 19, fontWeight: '700', color: '#0F172A' },
  loginSub: { fontSize: 12.5, color: '#64748B', lineHeight: 18 },
  field: { gap: 5 },
  fieldLabel: { fontSize: 11.5, fontWeight: '600', color: '#475569' },
  input: {
    height: 44,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    backgroundColor: '#F8FAFC',
    paddingHorizontal: 12,
    fontSize: 14,
    color: '#0F172A',
  },
  inputDark: { backgroundColor: '#1E293B', borderColor: '#334155', color: '#F8FAFC' },
  pwdRow: {
    height: 44,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    backgroundColor: '#F8FAFC',
    paddingHorizontal: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  pwdInput: { flex: 1, fontSize: 14, color: '#0F172A', paddingVertical: 0 },
  authError: { fontSize: 12, color: '#DC2626', fontWeight: '500' },
  signInBtn: {
    height: 46,
    borderRadius: 14,
    backgroundColor: '#2563EB',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 4,
  },
  btnDisabled: { opacity: 0.65 },
  signInBtnText: { fontSize: 14, fontWeight: '700', color: '#FFFFFF' },
  loginFootnote: { fontSize: 11, color: '#64748B', textAlign: 'center', lineHeight: 16 },
  headerBlock: { gap: 10, marginBottom: 10 },
  titleRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  titleLeft: { flex: 1, minWidth: 0 },
  pageTitle: { fontSize: 21, fontWeight: '700', color: '#0F172A' },
  pageSub: { fontSize: 11.5, fontWeight: '500', color: '#64748B', marginTop: 1 },
  headerActions: { flexDirection: 'row', gap: 7 },
  iconBtn: {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: '#EFF6FF',
    borderWidth: 1,
    borderColor: '#BFDBFE',
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconBtnDark: { backgroundColor: '#1E293B', borderColor: '#334155' },
  logoutBtn: { backgroundColor: '#FEF2F2', borderColor: '#FECACA' },
  crumbRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, alignItems: 'center' },
  backPill: {
    width: 28,
    height: 28,
    borderRadius: 9,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    alignItems: 'center',
    justifyContent: 'center',
  },
  crumbPill: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 9,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  crumbActive: { backgroundColor: '#EFF6FF', borderColor: '#93C5FD' },
  crumbText: { fontSize: 11.5, fontWeight: '600', color: '#475569' },
  crumbTextActive: { color: '#1D4ED8' },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    height: 43,
    borderRadius: 13,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    paddingHorizontal: 12,
  },
  searchInput: { flex: 1, fontSize: 13.5, color: '#0F172A', paddingVertical: 0 },
  wrapRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 7 },
  chip: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  chipDark: { backgroundColor: '#0F172A', borderColor: '#1E293B' },
  chipActive: { backgroundColor: '#2563EB', borderColor: '#2563EB' },
  chipText: { fontSize: 11.5, fontWeight: '600', color: '#475569' },
  chipTextActive: { color: '#FFFFFF' },
  errorBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    backgroundColor: '#FEF2F2',
    borderWidth: 1,
    borderColor: '#FECACA',
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 9,
  },
  errorBannerDark: { backgroundColor: 'rgba(127,29,29,0.35)', borderColor: '#991B1B' },
  errorText: { flex: 1, fontSize: 11.5, color: '#DC2626', fontWeight: '500' },
  retryText: { fontSize: 12, fontWeight: '700', color: '#2563EB' },
  separator: { height: 9 },
  folderCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    padding: 13,
  },
  folderIconBox: {
    width: 42,
    height: 42,
    borderRadius: 13,
    backgroundColor: '#EFF6FF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  folderIconDark: { backgroundColor: '#1E293B' },
  folderTitle: { flex: 1, fontSize: 14.5, fontWeight: '600', color: '#0F172A' },
  fileCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    overflow: 'hidden',
  },
  fileCardMatched: { borderColor: '#93C5FD' },
  fileMain: { flexDirection: 'row', gap: 11, padding: 13, alignItems: 'flex-start' },
  pdfIconBox: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: '#EFF6FF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  pdfIconOffline: { backgroundColor: '#ECFDF5' },
  fileText: { flex: 1, minWidth: 0, gap: 4 },
  badgeRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 5, alignItems: 'center' },
  badge: { paddingHorizontal: 7, paddingVertical: 1.5, borderRadius: 6 },
  endBadge: { backgroundColor: '#DBEAFE' },
  midBadge: { backgroundColor: '#FCE7F3' },
  badgeText: { fontSize: 9.5, fontWeight: '700' },
  endText: { color: '#1D4ED8' },
  midText: { color: '#BE185D' },
  codeBadge: { paddingHorizontal: 7, paddingVertical: 1.5, borderRadius: 6, backgroundColor: '#F1F5F9' },
  codeBadgeText: { fontSize: 9.5, fontWeight: '700', color: '#334155' },
  variantBadge: { paddingHorizontal: 7, paddingVertical: 1.5, borderRadius: 6, backgroundColor: '#F3E8FF' },
  variantBadgeText: { fontSize: 9.5, fontWeight: '700', color: '#7E22CE' },
  mineBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    paddingHorizontal: 6,
    paddingVertical: 1.5,
    borderRadius: 6,
    backgroundColor: '#ECFDF5',
  },
  mineBadgeText: { fontSize: 9.5, fontWeight: '700', color: '#047857' },
  offlineBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    paddingHorizontal: 6,
    paddingVertical: 1.5,
    borderRadius: 6,
    backgroundColor: '#ECFDF5',
  },
  offlineBadgeText: { fontSize: 9.5, fontWeight: '700', color: '#059669' },
  fileTitle: { fontSize: 13, fontWeight: '600', color: '#0F172A', lineHeight: 18 },
  fileMeta: { fontSize: 11, color: '#64748B' },
  actionsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderTopWidth: 1,
    borderTopColor: '#F1F5F9',
    backgroundColor: '#F8FAFC',
  },
  actionsRowDark: { borderTopColor: '#1E293B', backgroundColor: '#0B1220' },
  previewBtn: {
    flex: 1,
    height: 36,
    borderRadius: 11,
    backgroundColor: '#2563EB',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  previewBtnText: { fontSize: 12, fontWeight: '700', color: '#FFFFFF' },
  smallActionBtn: {
    width: 36,
    height: 36,
    borderRadius: 11,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    alignItems: 'center',
    justifyContent: 'center',
  },
  smallActionDark: { backgroundColor: '#1E293B', borderColor: '#334155' },
  deleteBtn: { borderColor: '#FECACA', backgroundColor: '#FEF2F2' },
  emptyBox: { alignItems: 'center', justifyContent: 'center', paddingVertical: 56, paddingHorizontal: 24, gap: 10 },
  emptyTitle: { fontSize: 15, fontWeight: '700', color: '#0F172A', textAlign: 'center' },
  emptySub: { fontSize: 12, color: '#64748B', textAlign: 'center', lineHeight: 18 },
  textDark: { color: '#F8FAFC' },
  mutedDark: { color: '#94A3B8' },
});
