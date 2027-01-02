import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  RefreshControl,
  TouchableOpacity,
  View,
} from 'react-native';
import { DocumentPreviewModal, type MobileAttachment } from '@/features/google';
import { useRecord } from '@/records/records';
import { createStyles } from '@/shared/lib/scale';
import { Text, TextInput } from '@/shared/ui/Text';
import {
  ChevronRight,
  CircleCheck,
  Folder,
  RefreshCw,
  Search,
  Sparkles,
  X,
} from '@/shared/ui/icons';
import { UI, useChromePadding } from '@/shared/ui/theme';
import { toast } from '@/shared/ui/toast';
import { usePreferences } from '@/storage/preferences';
import { SubjectFolderModal } from '../components/SubjectFolderModal';
import {
  getDownloadedPyqMap,
  loadPyqForPreview,
  removeOfflinePyq,
  savePyqToDownloads,
  type DownloadedPyqMap,
} from '../lib/pyqStorage';
import {
  collectAvailableYears,
  filterPyqFolders,
  groupPapersIntoFolders,
  isPyqCacheStale,
  loadPyqCache,
  shortDepartment,
  syncPyqCatalog,
  type PyqCache,
  type PyqPaper,
  type PyqScope,
  type PyqSemester,
  type PyqSubjectFolder,
} from '../lib/soraApi';

const SEMESTERS: ('All' | PyqSemester)[] = ['All', 'Odd', 'Even'];

function paperToAttachment(paper: PyqPaper): MobileAttachment {
  return {
    id: `sora:${paper.uuid}`,
    title: `${paper.code ? `${paper.code} · ` : ''}${paper.title} (${paper.examLabel})`,
    url: paper.uri,
    type: 'PDF',
    courseId: paper.code || paper.uuid,
    courseName: paper.title,
    topicName: paper.examLabel,
    uploadedAt: paper.issuedDate,
  };
}

function formatSyncAge(ts: number): string {
  if (!ts) return 'Not synced yet';
  const diffMin = Math.round((Date.now() - ts) / 60_000);
  if (diffMin < 1) return 'Just now';
  if (diffMin < 60) return `${diffMin}m ago`;
  const hrs = Math.round(diffMin / 60);
  if (hrs < 24) return `${hrs}h ago`;
  return `${Math.round(hrs / 24)}d ago`;
}

export function PyqScreen() {
  const chrome = useChromePadding();
  const { theme } = usePreferences();
  const isDark = theme === 'dark';
  const schedule = useRecord('schedule');

  const [cache, setCache] = useState<PyqCache | null>(() => loadPyqCache());
  const [downloadedMap, setDownloadedMap] = useState<DownloadedPyqMap>(() => getDownloadedPyqMap());
  const [syncing, setSyncing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [scope, setScope] = useState<PyqScope>('all');
  const [year, setYear] = useState('All');
  const [semester, setSemester] = useState<'All' | PyqSemester>('All');
  const [openFolderKey, setOpenFolderKey] = useState<string | null>(null);
  const [previewPaper, setPreviewPaper] = useState<PyqPaper | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const refreshCatalog = useCallback(async (force: boolean) => {
    setSyncing(true);
    setError(null);
    try {
      const res = await syncPyqCatalog(force);
      if (!mountedRef.current) return;
      setCache(res.cache);
      if (force) {
        if (res.addedCount > 0) {
          toast.success(`Added ${res.addedCount} new paper${res.addedCount === 1 ? '' : 's'} from SORA!`);
        } else {
          toast.info(`Up to date · ${res.cache.papers.length} papers`);
        }
      } else if (res.addedCount > 0 && res.cache.papers.length > res.addedCount) {
        toast.info(`${res.addedCount} new question paper${res.addedCount === 1 ? '' : 's'} added on SORA`);
      }
    } catch (err) {
      if (!mountedRef.current) return;
      const msg = err instanceof Error ? err.message : 'Could not reach SORA repository.';
      setError(msg);
      if (force) toast.error(msg);
    } finally {
      if (mountedRef.current) setSyncing(false);
    }
  }, []);

  useEffect(() => {
    if (isPyqCacheStale(cache)) {
      const timer = setTimeout(() => {
        void refreshCatalog(false);
      }, 0);
      return () => clearTimeout(timer);
    }
    return undefined;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const offlineUuids = useMemo(() => new Set(Object.keys(downloadedMap)), [downloadedMap]);
  const papers = useMemo(() => cache?.papers ?? [], [cache]);
  const years = useMemo(() => ['All', ...collectAvailableYears(papers)], [papers]);

  const allFolders = useMemo(
    () => groupPapersIntoFolders(papers, schedule.value?.subjects ?? [], offlineUuids),
    [papers, schedule.value?.subjects, offlineUuids]
  );

  const matchedCount = useMemo(
    () => allFolders.filter(f => f.matchedCurrentSem).length,
    [allFolders]
  );

  const offlineFolderCount = useMemo(
    () => allFolders.filter(f => f.downloadedCount > 0).length,
    [allFolders]
  );

  const visibleFolders = useMemo(
    () => filterPyqFolders(allFolders, { query, year, semester, scope, offlineUuids }),
    [allFolders, query, year, semester, scope, offlineUuids]
  );

  const openFolder = useMemo(
    () => (openFolderKey ? visibleFolders.find(f => f.key === openFolderKey) ?? allFolders.find(f => f.key === openFolderKey) ?? null : null),
    [openFolderKey, visibleFolders, allFolders]
  );

  const previewAttachment = useMemo(
    () => (previewPaper ? paperToAttachment(previewPaper) : null),
    [previewPaper]
  );

  const handleLoadPreview = useCallback(async () => {
    if (!previewPaper) throw new Error('No paper selected.');
    const payload = await loadPyqForPreview(previewPaper);
    if (mountedRef.current) {
      setDownloadedMap(getDownloadedPyqMap());
      setCache(loadPyqCache());
    }
    return payload;
  }, [previewPaper]);

  const handleDownload = useCallback(async (paper: PyqPaper) => {
    setBusyId(paper.uuid);
    try {
      const res = await savePyqToDownloads(paper);
      if (mountedRef.current) {
        setDownloadedMap(getDownloadedPyqMap());
        setCache(loadPyqCache());
      }
      toast.success(res.savedDirectly ? `Saved offline & to ${res.location}` : `Saved offline · Shared ${res.fileName}`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Download failed.');
    } finally {
      if (mountedRef.current) setBusyId(null);
    }
  }, []);

  const handleRemoveOffline = useCallback(async (paper: PyqPaper) => {
    const updated = await removeOfflinePyq(paper.uuid);
    if (mountedRef.current) {
      setDownloadedMap(updated);
      toast.info('Removed offline PDF copy.');
    }
  }, []);

  const handleCatalogPatched = useCallback(() => {
    if (mountedRef.current) setCache(loadPyqCache());
  }, []);

  const renderFolder = useCallback(({ item }: { item: PyqSubjectFolder }) => {
    const yearsLabel = item.years.length > 2
      ? `${item.years[item.years.length - 1]}–${item.years[0]}`
      : item.years.join(', ');
    const semLabel = item.semesters.filter(s => s !== 'Other').join(' / ');
    return (
      <TouchableOpacity
        style={[
          styles.folderCard,
          isDark && styles.folderCardDark,
          item.matchedCurrentSem && (isDark ? styles.folderCardMatchedDark : styles.folderCardMatched),
        ]}
        activeOpacity={0.78}
        onPress={() => setOpenFolderKey(item.key)}
        accessibilityRole="button"
        accessibilityLabel={`${item.title}, ${item.papers.length} papers`}
      >
        <View style={[styles.folderIconBox, item.matchedCurrentSem ? styles.folderIconMatched : isDark ? styles.folderIconDark : styles.folderIconDefault]}>
          <Folder size={20} color={item.matchedCurrentSem ? '#2563EB' : isDark ? '#93C5FD' : '#475569'} />
          {item.downloadedCount > 0 ? <View style={styles.offlineDot} /> : null}
        </View>
        <View style={styles.folderBody}>
          <View style={styles.folderTopRow}>
            {item.codes.length > 0 ? (
              item.codes.slice(0, 3).map(code => (
                <View key={code} style={[styles.codeTag, item.matchedCurrentSem && styles.codeTagMatched]}>
                  <Text style={[styles.codeTagText, item.matchedCurrentSem && styles.codeTagTextMatched]}>{code}</Text>
                </View>
              ))
            ) : (
              <View style={styles.codeTag}>
                <Text style={styles.codeTagText}>Uncoded</Text>
              </View>
            )}
            {item.codes.length > 3 ? (
              <Text style={styles.moreCodesText}>+{item.codes.length - 3}</Text>
            ) : null}
            {item.matchedCurrentSem ? (
              <View style={styles.mineBadge}>
                <Sparkles size={10} color="#047857" />
                <Text style={styles.mineBadgeText}>My Sem</Text>
              </View>
            ) : null}
            {item.downloadedCount > 0 ? (
              <View style={styles.offlineChip}>
                <CircleCheck size={10} color="#059669" />
                <Text style={styles.offlineChipText}>{item.downloadedCount}</Text>
              </View>
            ) : null}
          </View>
          <Text style={[styles.folderTitle, isDark && styles.textDark]} numberOfLines={2}>
            {item.title}
          </Text>
          <Text style={[styles.folderMeta, isDark && styles.mutedDark]} numberOfLines={1}>
            {[
              shortDepartment(item.department),
              yearsLabel || null,
              semLabel || null,
            ].filter(Boolean).join(' · ') || 'End Term Paper'}
          </Text>
        </View>
        <View style={styles.folderRight}>
          <View style={[styles.countBadge, isDark && styles.countBadgeDark]}>
            <Text style={[styles.countText, isDark && styles.textDark]}>{item.papers.length}</Text>
          </View>
          <ChevronRight size={16} color="#94A3B8" />
        </View>
      </TouchableOpacity>
    );
  }, [isDark]);

  const listHeader = (
    <View style={styles.headerBlock}>
      <View style={styles.titleRow}>
        <View style={styles.titleLeft}>
          <Text style={[styles.pageTitle, isDark && styles.textDark]}>Question Papers</Text>
          <Text style={[styles.pageSub, isDark && styles.mutedDark]}>
            SRM AP SORA · End Term · {formatSyncAge(cache?.syncedAt ?? 0)}
          </Text>
        </View>
        <TouchableOpacity
          style={[styles.refreshBtn, isDark && styles.refreshBtnDark]}
          onPress={() => void refreshCatalog(true)}
          disabled={syncing}
          accessibilityRole="button"
          accessibilityLabel="Refresh question papers"
        >
          {syncing ? (
            <ActivityIndicator size="small" color={UI.blue} />
          ) : (
            <RefreshCw size={17} color={isDark ? '#93C5FD' : UI.blue} />
          )}
        </TouchableOpacity>
      </View>

      <View style={styles.statsRow}>
        <View style={[styles.statPill, isDark && styles.statPillDark]}>
          <Text style={[styles.statNum, isDark && styles.textDark]}>{papers.length}</Text>
          <Text style={[styles.statLabel, isDark && styles.mutedDark]}>Papers</Text>
        </View>
        <View style={[styles.statPill, isDark && styles.statPillDark]}>
          <Text style={[styles.statNum, isDark && styles.textDark]}>{allFolders.length}</Text>
          <Text style={[styles.statLabel, isDark && styles.mutedDark]}>Folders</Text>
        </View>
        <View style={[styles.statPill, isDark && styles.statPillDark]}>
          <Text style={[styles.statNum, { color: '#059669' }]}>{matchedCount}</Text>
          <Text style={[styles.statLabel, isDark && styles.mutedDark]}>My Sem</Text>
        </View>
        <View style={[styles.statPill, isDark && styles.statPillDark]}>
          <Text style={[styles.statNum, { color: '#2563EB' }]}>{offlineUuids.size}</Text>
          <Text style={[styles.statLabel, isDark && styles.mutedDark]}>Offline</Text>
        </View>
      </View>

      <View style={[styles.searchBox, isDark && styles.searchBoxDark]}>
        <Search size={16} color={isDark ? '#94A3B8' : '#64748B'} />
        <TextInput
          value={query}
          onChangeText={setQuery}
          placeholder="Search code (CSE 302), DAA, title…"
          placeholderTextColor={isDark ? '#64748B' : '#94A3B8'}
          style={[styles.searchInput, isDark && styles.textDark]}
          autoCorrect={false}
          autoCapitalize="none"
          returnKeyType="search"
        />
        {query ? (
          <TouchableOpacity onPress={() => setQuery('')} hitSlop={8} accessibilityLabel="Clear search">
            <X size={16} color="#94A3B8" />
          </TouchableOpacity>
        ) : null}
      </View>

      <View style={styles.wrapRow}>
        {([
          { key: 'all' as const, label: `All (${allFolders.length})` },
          { key: 'mine' as const, label: `My Sem (${matchedCount})` },
          { key: 'offline' as const, label: `Offline (${offlineFolderCount})` },
        ]).map(opt => {
          const active = scope === opt.key;
          return (
            <TouchableOpacity
              key={opt.key}
              style={[styles.chip, isDark && styles.chipDark, active && styles.chipActive]}
              onPress={() => setScope(opt.key)}
              activeOpacity={0.78}
            >
              <Text style={[styles.chipText, isDark && styles.mutedDark, active && styles.chipTextActive]}>
                {opt.label}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>

      <View style={styles.wrapRow}>
        {years.map(y => {
          const active = year === y;
          return (
            <TouchableOpacity
              key={`y:${y}`}
              style={[styles.smallChip, isDark && styles.chipDark, active && styles.smallChipActive]}
              onPress={() => setYear(y)}
              activeOpacity={0.78}
            >
              <Text style={[styles.smallChipText, isDark && styles.mutedDark, active && styles.smallChipTextActive]}>
                {y === 'All' ? 'All years' : y}
              </Text>
            </TouchableOpacity>
          );
        })}
        {SEMESTERS.map(sem => {
          const active = semester === sem;
          return (
            <TouchableOpacity
              key={`s:${sem}`}
              style={[styles.smallChip, isDark && styles.chipDark, active && styles.smallChipActive]}
              onPress={() => setSemester(sem)}
              activeOpacity={0.78}
            >
              <Text style={[styles.smallChipText, isDark && styles.mutedDark, active && styles.smallChipTextActive]}>
                {sem === 'All' ? 'All sem' : `${sem} sem`}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>

      {error ? (
        <View style={[styles.errorBanner, isDark && styles.errorBannerDark]}>
          <Text style={styles.errorText}>
            {papers.length > 0 ? `Offline cache shown · ${error}` : error}
          </Text>
          <TouchableOpacity onPress={() => void refreshCatalog(true)}>
            <Text style={styles.retryText}>Retry</Text>
          </TouchableOpacity>
        </View>
      ) : null}

      <View style={styles.sectionHeader}>
        <Text style={[styles.sectionTitle, isDark && styles.mutedDark]}>
          {scope === 'mine' ? 'CURRENT SEMESTER FOLDERS' : scope === 'offline' ? 'OFFLINE SAVED FOLDERS' : 'SUBJECT FOLDERS'}
        </Text>
        <Text style={[styles.sectionCount, isDark && styles.mutedDark]}>
          {visibleFolders.length} shown
        </Text>
      </View>
    </View>
  );

  return (
    <>
      <FlatList
        data={visibleFolders}
        keyExtractor={item => item.key}
        renderItem={renderFolder}
        ListHeaderComponent={listHeader}
        ListEmptyComponent={
          <View style={styles.emptyBox}>
            {syncing && papers.length === 0 ? (
              <>
                <ActivityIndicator size="large" color={UI.blue} />
                <Text style={[styles.emptyTitle, isDark && styles.textDark]}>Loading SRM AP SORA papers…</Text>
                <Text style={[styles.emptySub, isDark && styles.mutedDark]}>Organizing each subject into its own folder</Text>
              </>
            ) : (
              <>
                <Folder size={34} color="#94A3B8" />
                <Text style={[styles.emptyTitle, isDark && styles.textDark]}>
                  {scope === 'mine' && matchedCount === 0
                    ? 'No current semester matches yet'
                    : scope === 'offline'
                      ? 'No offline papers saved yet'
                      : 'No matching subject folders'}
                </Text>
                <Text style={[styles.emptySub, isDark && styles.mutedDark]}>
                  {scope === 'mine'
                    ? 'Load your timetable once or search your subject code in All.'
                    : scope === 'offline'
                      ? 'Open any subject folder and tap Download to read offline.'
                      : 'Try searching a shorter code (e.g. CSE 201) or clearing filters.'}
                </Text>
              </>
            )}
          </View>
        }
        contentContainerStyle={[
          styles.content,
          { paddingTop: chrome.paddingTop, paddingBottom: chrome.paddingBottom + 16 },
        ]}
        ItemSeparatorComponent={() => <View style={styles.separator} />}
        initialNumToRender={16}
        windowSize={9}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={syncing && papers.length > 0}
            onRefresh={() => void refreshCatalog(true)}
            colors={[UI.blue]}
            progressViewOffset={chrome.paddingTop - 10}
          />
        }
      />

      <SubjectFolderModal
        folder={openFolder}
        downloadedMap={downloadedMap}
        busyId={busyId}
        onClose={() => setOpenFolderKey(null)}
        onPreview={paper => setPreviewPaper(paper)}
        onDownload={paper => void handleDownload(paper)}
        onRemoveOffline={paper => void handleRemoveOffline(paper)}
        onCatalogPatched={handleCatalogPatched}
      />

      <DocumentPreviewModal
        attachment={previewAttachment}
        onClose={() => setPreviewPaper(null)}
        loadPayload={handleLoadPreview}
      />
    </>
  );
}

const styles = createStyles({
  content: { paddingHorizontal: 14 },
  headerBlock: { gap: 11, marginBottom: 10 },
  titleRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  titleLeft: { flex: 1, minWidth: 0 },
  pageTitle: { fontSize: 22, fontWeight: '700', color: '#0F172A' },
  pageSub: { fontSize: 11.5, fontWeight: '500', color: '#64748B', marginTop: 1 },
  refreshBtn: {
    width: 40,
    height: 40,
    borderRadius: 14,
    backgroundColor: '#EFF6FF',
    borderWidth: 1,
    borderColor: '#BFDBFE',
    alignItems: 'center',
    justifyContent: 'center',
  },
  refreshBtnDark: { backgroundColor: '#1E293B', borderColor: '#334155' },
  statsRow: { flexDirection: 'row', gap: 8 },
  statPill: {
    flex: 1,
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    paddingVertical: 9,
    alignItems: 'center',
  },
  statPillDark: { backgroundColor: '#0F172A', borderColor: '#1E293B' },
  statNum: { fontSize: 15, fontWeight: '700', color: '#0F172A' },
  statLabel: { fontSize: 10, fontWeight: '600', color: '#64748B', marginTop: 1 },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    height: 44,
    borderRadius: 14,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    paddingHorizontal: 12,
  },
  searchBoxDark: { backgroundColor: '#0F172A', borderColor: '#1E293B' },
  searchInput: { flex: 1, fontSize: 13.5, color: '#0F172A', paddingVertical: 0 },
  wrapRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 7, alignItems: 'center' },
  moreCodesText: { fontSize: 10, fontWeight: '700', color: '#64748B' },
  chip: {
    paddingHorizontal: 13,
    paddingVertical: 7,
    borderRadius: 999,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  chipDark: { backgroundColor: '#0F172A', borderColor: '#1E293B' },
  chipActive: { backgroundColor: '#2563EB', borderColor: '#2563EB' },
  chipText: { fontSize: 12, fontWeight: '600', color: '#475569' },
  chipTextActive: { color: '#FFFFFF' },
  smallChip: {
    paddingHorizontal: 11,
    paddingVertical: 5,
    borderRadius: 10,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  smallChipActive: { backgroundColor: '#EFF6FF', borderColor: '#60A5FA' },
  smallChipText: { fontSize: 11, fontWeight: '600', color: '#64748B' },
  smallChipTextActive: { color: '#1D4ED8' },
  chipDivider: { width: 1, height: 18, backgroundColor: '#CBD5E1', marginHorizontal: 2 },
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
  errorText: { flex: 1, fontSize: 11.5, fontWeight: '500', color: '#DC2626' },
  retryText: { fontSize: 12, fontWeight: '700', color: '#2563EB' },
  sectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 2,
    paddingHorizontal: 2,
  },
  sectionTitle: { fontSize: 11, fontWeight: '700', color: '#64748B', letterSpacing: 0.6 },
  sectionCount: { fontSize: 11, fontWeight: '600', color: '#64748B' },
  separator: { height: 9 },
  folderCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    padding: 13,
  },
  folderCardDark: { backgroundColor: '#0F172A', borderColor: '#1E293B' },
  folderCardMatched: { borderColor: '#93C5FD', backgroundColor: '#F8FBFF' },
  folderCardMatchedDark: { borderColor: '#1D4ED8', backgroundColor: '#0F1D3A' },
  folderIconBox: {
    width: 44,
    height: 44,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  folderIconDefault: { backgroundColor: '#F1F5F9' },
  folderIconDark: { backgroundColor: '#1E293B' },
  folderIconMatched: { backgroundColor: '#DBEAFE' },
  offlineDot: {
    position: 'absolute',
    right: 6,
    top: 6,
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: '#10B981',
    borderWidth: 1.5,
    borderColor: '#FFFFFF',
  },
  folderBody: { flex: 1, minWidth: 0, gap: 3 },
  folderTopRow: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 5 },
  codeTag: { paddingHorizontal: 7, paddingVertical: 1.5, borderRadius: 6, backgroundColor: '#F1F5F9' },
  codeTagMatched: { backgroundColor: '#DBEAFE' },
  codeTagText: { fontSize: 10, fontWeight: '700', color: '#334155' },
  codeTagTextMatched: { color: '#1D4ED8' },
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
  offlineChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    paddingHorizontal: 6,
    paddingVertical: 1.5,
    borderRadius: 6,
    backgroundColor: '#ECFDF5',
  },
  offlineChipText: { fontSize: 9.5, fontWeight: '700', color: '#059669' },
  folderTitle: { fontSize: 14, fontWeight: '600', color: '#0F172A', lineHeight: 19 },
  folderMeta: { fontSize: 11, fontWeight: '400', color: '#64748B' },
  folderRight: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  countBadge: {
    minWidth: 26,
    height: 24,
    borderRadius: 8,
    paddingHorizontal: 7,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  countBadgeDark: { backgroundColor: '#1E293B' },
  countText: { fontSize: 12, fontWeight: '700', color: '#0F172A' },
  emptyBox: { alignItems: 'center', justifyContent: 'center', paddingVertical: 56, paddingHorizontal: 24, gap: 10 },
  emptyTitle: { fontSize: 15, fontWeight: '700', color: '#0F172A', textAlign: 'center' },
  emptySub: { fontSize: 12, color: '#64748B', textAlign: 'center', lineHeight: 18 },
  textDark: { color: '#F8FAFC' },
  mutedDark: { color: '#94A3B8' },
});
