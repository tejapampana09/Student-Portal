import { useEffect, useState } from 'react';
import { ActivityIndicator, Linking, Modal, ScrollView, TouchableOpacity, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { createStyles } from '@/shared/lib/scale';
import { Text } from '@/shared/ui/Text';
import {
  ArrowLeft,
  CircleCheck,
  Download,
  ExternalLink,
  FileText,
  Folder,
  Trash2,
} from '@/shared/ui/icons';
import { UI } from '@/shared/ui/theme';
import { toast } from '@/shared/ui/toast';
import { usePreferences } from '@/storage/preferences';
import { formatPdfSize, type DownloadedPyqMap } from '../lib/pyqStorage';
import {
  parsePaperDetails,
  resolvePaperPdf,
  shortDepartment,
  type PyqPaper,
  type PyqSubjectFolder,
} from '../lib/soraApi';

interface SubjectFolderModalProps {
  folder: PyqSubjectFolder | null;
  downloadedMap: DownloadedPyqMap;
  busyId: string | null;
  onClose: () => void;
  onPreview: (paper: PyqPaper) => void;
  onDownload: (paper: PyqPaper) => void;
  onRemoveOffline: (paper: PyqPaper) => void;
  onCatalogPatched: () => void;
}

export function SubjectFolderModal({
  folder,
  downloadedMap,
  busyId,
  onClose,
  onPreview,
  onDownload,
  onRemoveOffline,
  onCatalogPatched,
}: SubjectFolderModalProps) {
  const insets = useSafeAreaInsets();
  const { theme } = usePreferences();
  const isDark = theme === 'dark';
  const [metaBusy, setMetaBusy] = useState(false);

  // Lazily fetch PDF filename, exam type (End Term / Mid Term), variant (Set I/II/RR), and missing code once per folder.
  useEffect(() => {
    if (!folder) return;
    const missing = folder.papers.filter(p => !p.pdfName);
    if (missing.length === 0) return;
    let alive = true;
    const timer = setTimeout(() => {
      if (!alive) return;
      setMetaBusy(true);
      void Promise.allSettled(missing.slice(0, 8).map(p => resolvePaperPdf(p))).then(results => {
        if (!alive) return;
        setMetaBusy(false);
        if (results.some(r => r.status === 'fulfilled')) onCatalogPatched();
      });
    }, 0);
    return () => {
      alive = false;
      clearTimeout(timer);
    };
  }, [folder, onCatalogPatched]);

  const openSora = (paper: PyqPaper) => {
    Linking.openURL(paper.uri).catch(() => toast.error('Could not open SORA page.'));
  };

  return (
    <Modal visible={!!folder} animationType="slide" statusBarTranslucent onRequestClose={onClose}>
      <View
        style={[
          styles.root,
          isDark && styles.rootDark,
          { paddingTop: Math.max(insets.top, 12), paddingBottom: Math.max(insets.bottom, 12) },
        ]}
      >
        <View style={[styles.header, isDark && styles.headerDark]}>
          <TouchableOpacity
            style={styles.backBtn}
            onPress={onClose}
            hitSlop={8}
            accessibilityRole="button"
            accessibilityLabel="Back to folders"
          >
            <ArrowLeft size={20} color={isDark ? '#F8FAFC' : UI.ink} />
          </TouchableOpacity>
          <View style={styles.headerText}>
            <View style={styles.codeRow}>
              {folder?.codes.map(c => (
                <View key={c} style={[styles.codePill, folder.matchedCurrentSem && styles.codePillMatched]}>
                  <Text style={[styles.codeText, folder.matchedCurrentSem && styles.codeTextMatched]}>
                    {c}
                  </Text>
                </View>
              ))}
              {folder?.matchedCurrentSem ? (
                <View style={styles.semPill}>
                  <Text style={styles.semPillText}>My Sem</Text>
                </View>
              ) : null}
            </View>
            <Text style={[styles.title, isDark && styles.textDark]} numberOfLines={2}>
              {folder?.title ?? ''}
            </Text>
            <Text style={[styles.subtitle, isDark && styles.mutedDark]} numberOfLines={1}>
              {[
                shortDepartment(folder?.department ?? ''),
                `${folder?.papers.length ?? 0} paper${folder?.papers.length === 1 ? '' : 's'}`,
                metaBusy ? 'Fetching exam labels…' : null,
              ].filter(Boolean).join(' · ')}
            </Text>
          </View>
        </View>

        <ScrollView contentContainerStyle={styles.body} showsVerticalScrollIndicator={false}>
          {folder?.papers.map(paper => {
            const offline = downloadedMap[paper.uuid];
            const sizeLabel = formatPdfSize(offline?.sizeBytes ?? paper.sizeBytes);
            const busy = busyId === paper.uuid;
            const { examType, variant } = parsePaperDetails(paper);
            const examTypeText = examType === 'Other' ? 'Checking exam…' : examType;
            return (
              <View key={paper.uuid} style={[styles.paperCard, isDark && styles.paperCardDark]}>
                <TouchableOpacity
                  style={styles.paperMain}
                  activeOpacity={0.78}
                  onPress={() => onPreview(paper)}
                  accessibilityRole="button"
                  accessibilityLabel={`Preview ${paper.title} ${examTypeText} ${paper.examLabel}`}
                >
                  <View style={[styles.pdfIconBox, offline && styles.pdfIconBoxOffline]}>
                    <FileText size={20} color={offline ? '#059669' : '#2563EB'} />
                  </View>
                  <View style={styles.paperText}>
                    <View style={styles.badgeRow}>
                      <View style={[styles.examTypeBadge, examType === 'Mid Term' ? styles.midBadge : styles.endBadge]}>
                        <Text style={[styles.examTypeText, examType === 'Mid Term' ? styles.midText : styles.endText]}>
                          {examTypeText}
                        </Text>
                      </View>
                      <View style={[styles.examBadge, paper.semester === 'Odd' ? styles.oddBadge : paper.semester === 'Even' ? styles.evenBadge : styles.otherBadge]}>
                        <Text style={[styles.examBadgeText, paper.semester === 'Odd' ? styles.oddText : paper.semester === 'Even' ? styles.evenText : styles.otherText]}>
                          {paper.examLabel}
                        </Text>
                      </View>
                      {variant ? (
                        <View style={styles.variantBadge}>
                          <Text style={styles.variantText}>{variant}</Text>
                        </View>
                      ) : null}
                      {offline ? (
                        <View style={styles.offlineBadge}>
                          <CircleCheck size={10} color="#059669" />
                          <Text style={styles.offlineText}>Offline</Text>
                        </View>
                      ) : null}
                    </View>
                    <Text style={[styles.paperTitle, isDark && styles.textDark]} numberOfLines={2}>
                      {paper.code ? `${paper.code} · ${paper.title}` : paper.title}
                    </Text>
                    <Text style={[styles.paperMeta, isDark && styles.mutedDark]} numberOfLines={2}>
                      {[paper.abstract || null, sizeLabel || null].filter(Boolean).join(' · ') || 'Tap Preview to open in HD'}
                    </Text>
                  </View>
                </TouchableOpacity>

                <View style={[styles.actionsRow, isDark && styles.actionsRowDark]}>
                  <TouchableOpacity
                    style={[styles.actionBtn, styles.previewBtn]}
                    activeOpacity={0.8}
                    onPress={() => onPreview(paper)}
                    disabled={busy}
                    accessibilityRole="button"
                  >
                    <FileText size={14} color="#FFFFFF" />
                    <Text style={styles.previewBtnText}>{offline ? 'Open offline (HD)' : 'Preview HD PDF'}</Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={[styles.iconAction, isDark && styles.iconActionDark]}
                    activeOpacity={0.78}
                    onPress={() => onDownload(paper)}
                    disabled={busy}
                    accessibilityRole="button"
                    accessibilityLabel="Download PDF to device"
                  >
                    {busy ? (
                      <ActivityIndicator size="small" color="#2563EB" />
                    ) : (
                      <Download size={16} color={isDark ? '#93C5FD' : '#2563EB'} />
                    )}
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={[styles.iconAction, isDark && styles.iconActionDark]}
                    activeOpacity={0.78}
                    onPress={() => openSora(paper)}
                    accessibilityRole="button"
                    accessibilityLabel="Open on SORA"
                  >
                    <ExternalLink size={15} color={isDark ? '#CBD5E1' : '#475569'} />
                  </TouchableOpacity>

                  {offline ? (
                    <TouchableOpacity
                      style={[styles.iconAction, styles.deleteAction]}
                      activeOpacity={0.78}
                      onPress={() => onRemoveOffline(paper)}
                      disabled={busy}
                      accessibilityRole="button"
                      accessibilityLabel="Remove offline copy"
                    >
                      <Trash2 size={15} color="#DC2626" />
                    </TouchableOpacity>
                  ) : null}
                </View>
              </View>
            );
          })}

          {folder && folder.papers.length === 0 ? (
            <View style={styles.empty}>
              <Folder size={28} color="#94A3B8" />
              <Text style={[styles.emptyText, isDark && styles.mutedDark]}>No papers match the selected filter.</Text>
            </View>
          ) : null}

          <Text style={[styles.repoNote, isDark && styles.mutedDark]}>
            Note: SRM AP SORA currently hosts End Term question papers (Set I / Set II / Re-Reg RR). Mid Term papers are labeled automatically whenever uploaded.
          </Text>
        </ScrollView>
      </View>
    </Modal>
  );
}

const styles = createStyles({
  root: { flex: 1, backgroundColor: '#F8FAFC' },
  rootDark: { backgroundColor: '#090D16' },
  header: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    paddingHorizontal: 14,
    paddingBottom: 14,
    borderBottomWidth: 1,
    borderBottomColor: '#E2E8F0',
    backgroundColor: '#FFFFFF',
  },
  headerDark: { backgroundColor: '#0F172A', borderBottomColor: '#1E293B' },
  backBtn: { width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center', marginTop: 2 },
  headerText: { flex: 1, minWidth: 0, gap: 4 },
  codeRow: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 6 },
  codePill: { paddingHorizontal: 8, paddingVertical: 2, borderRadius: 8, backgroundColor: '#F1F5F9' },
  codePillMatched: { backgroundColor: '#DBEAFE' },
  codeText: { fontSize: 11, fontWeight: '700', color: '#334155' },
  codeTextMatched: { color: '#1D4ED8' },
  semPill: { paddingHorizontal: 8, paddingVertical: 2, borderRadius: 8, backgroundColor: '#ECFDF5' },
  semPillText: { fontSize: 10, fontWeight: '700', color: '#047857' },
  title: { fontSize: 17, fontWeight: '700', color: '#0F172A', lineHeight: 22 },
  subtitle: { fontSize: 12, fontWeight: '500', color: '#64748B' },
  textDark: { color: '#F8FAFC' },
  mutedDark: { color: '#94A3B8' },
  body: { padding: 14, gap: 12, paddingBottom: 32 },
  paperCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    overflow: 'hidden',
  },
  paperCardDark: { backgroundColor: '#0F172A', borderColor: '#1E293B' },
  paperMain: { flexDirection: 'row', gap: 12, padding: 14, alignItems: 'flex-start' },
  pdfIconBox: {
    width: 42,
    height: 42,
    borderRadius: 13,
    backgroundColor: '#EFF6FF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  pdfIconBoxOffline: { backgroundColor: '#ECFDF5' },
  paperText: { flex: 1, minWidth: 0, gap: 5 },
  badgeRow: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 5 },
  examTypeBadge: { paddingHorizontal: 7, paddingVertical: 2, borderRadius: 7 },
  endBadge: { backgroundColor: '#DBEAFE' },
  midBadge: { backgroundColor: '#FCE7F3' },
  examTypeText: { fontSize: 10, fontWeight: '700' },
  endText: { color: '#1D4ED8' },
  midText: { color: '#BE185D' },
  examBadge: { paddingHorizontal: 7, paddingVertical: 2, borderRadius: 7 },
  oddBadge: { backgroundColor: '#EEF2FF' },
  evenBadge: { backgroundColor: '#FEF3C7' },
  otherBadge: { backgroundColor: '#F1F5F9' },
  examBadgeText: { fontSize: 10, fontWeight: '700' },
  oddText: { color: '#4338CA' },
  evenText: { color: '#B45309' },
  otherText: { color: '#475569' },
  variantBadge: { paddingHorizontal: 7, paddingVertical: 2, borderRadius: 7, backgroundColor: '#F3E8FF' },
  variantText: { fontSize: 10, fontWeight: '700', color: '#7E22CE' },
  offlineBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 7,
    backgroundColor: '#ECFDF5',
  },
  offlineText: { fontSize: 10, fontWeight: '700', color: '#059669' },
  paperTitle: { fontSize: 13.5, fontWeight: '600', color: '#0F172A', lineHeight: 19 },
  paperMeta: { fontSize: 11, fontWeight: '400', color: '#64748B', lineHeight: 16 },
  actionsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderTopWidth: 1,
    borderTopColor: '#F1F5F9',
    backgroundColor: '#F8FAFC',
  },
  actionsRowDark: { borderTopColor: '#1E293B', backgroundColor: '#0B1220' },
  actionBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    height: 36,
    borderRadius: 11,
  },
  previewBtn: { backgroundColor: '#2563EB' },
  previewBtnText: { fontSize: 12, fontWeight: '700', color: '#FFFFFF' },
  iconAction: {
    width: 36,
    height: 36,
    borderRadius: 11,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconActionDark: { backgroundColor: '#1E293B', borderColor: '#334155' },
  deleteAction: { borderColor: '#FECACA', backgroundColor: '#FEF2F2' },
  empty: { alignItems: 'center', justifyContent: 'center', paddingVertical: 48, gap: 8 },
  emptyText: { fontSize: 13, color: '#64748B' },
  repoNote: { fontSize: 11, color: '#64748B', textAlign: 'center', lineHeight: 16, paddingHorizontal: 12, marginTop: 4 },
});
