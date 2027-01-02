import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Modal,
  ScrollView,
  TouchableOpacity,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import {
  DocumentPreviewModal,
  getConnectedGoogleProfile,
  loadClassroomCache,
  loadGmailCache,
  type MobileAttachment,
  type MobileCourse,
  type MobileEmailItem,
} from '@/features/google';
import { readAllCachedIntranetFiles, type IntranetFileItem } from '@/features/pyq';
import type { Schedule } from '@/portal/types';
import { createStyles } from '@/shared/lib/scale';
import { Text, TextInput } from '@/shared/ui/Text';
import {
  ArrowLeft,
  CalendarClock,
  ChevronRight,
  Clock,
  FileText,
  FolderOpen,
  Mail,
  Search,
  Utensils,
  X,
} from '@/shared/ui/icons';
import { UI } from '@/shared/ui/theme';
import { usePreferences } from '@/storage/preferences';
import { runGlobalSearch, type SearchCategory, type SearchHit } from '../lib/globalSearch';

const CATEGORIES: { key: SearchCategory; label: string }[] = [
  { key: 'all', label: 'All' },
  { key: 'pyqs', label: 'PYQs' },
  { key: 'docs', label: 'Docs' },
  { key: 'tasks', label: 'Tasks' },
  { key: 'mail', label: 'Mail' },
  { key: 'classes', label: 'Classes' },
  { key: 'mess', label: 'Mess' },
];

function iconFor(category: SearchHit['category']) {
  if (category === 'docs') return { Icon: FileText, color: '#2563EB', bg: '#EFF6FF' };
  if (category === 'pyqs') return { Icon: FolderOpen, color: '#0F766E', bg: '#CCFBF1' };
  if (category === 'tasks') return { Icon: CalendarClock, color: '#D97706', bg: '#FEF3C7' };
  if (category === 'mail') return { Icon: Mail, color: '#7C3AED', bg: '#F3E8FF' };
  if (category === 'mess') return { Icon: Utensils, color: '#059669', bg: '#ECFDF5' };
  return { Icon: Clock, color: '#0891B2', bg: '#ECFEFF' };
}

export function GlobalSearchModal({
  visible,
  onClose,
  schedule,
}: {
  visible: boolean;
  onClose: () => void;
  schedule?: Schedule;
}) {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { theme } = usePreferences();
  const isDark = theme === 'dark';
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<SearchCategory>('all');
  const [previewDoc, setPreviewDoc] = useState<MobileAttachment | null>(null);
  const inputRef = useRef<any>(null);

  const [courses, setCourses] = useState<MobileCourse[]>([]);
  const [emails, setEmails] = useState<MobileEmailItem[]>([]);
  const [pyqFiles, setPyqFiles] = useState<IntranetFileItem[]>([]);

  useEffect(() => {
    if (!visible) return;
    const email = getConnectedGoogleProfile()?.email ?? '';
    const timer = setTimeout(() => {
      setCourses(loadClassroomCache(email)?.courses ?? []);
      setEmails(loadGmailCache(email)?.messages ?? []);
      setPyqFiles(readAllCachedIntranetFiles());
      inputRef.current?.focus?.();
    }, 60);
    return () => clearTimeout(timer);
  }, [visible]);

  const hits = useMemo(
    () => runGlobalSearch(query, { courses, emails, pyqFiles, schedule }, category),
    [query, courses, emails, pyqFiles, schedule, category]
  );

  const handleSelect = (hit: SearchHit) => {
    if (hit.attachment) {
      setPreviewDoc(hit.attachment);
      return;
    }
    onClose();
    if (hit.route) {
      router.navigate(hit.route);
    }
  };

  return (
    <>
      <Modal
        visible={visible}
        animationType="fade"
        statusBarTranslucent
        onRequestClose={onClose}
      >
        <View
          style={[
            styles.root,
            isDark && styles.rootDark,
            { paddingTop: Math.max(insets.top, 14), paddingBottom: Math.max(insets.bottom, 12) },
          ]}
        >
          <View style={styles.searchBarRow}>
            <TouchableOpacity
              style={styles.backBtn}
              onPress={onClose}
              accessibilityRole="button"
              accessibilityLabel="Close search"
            >
              <ArrowLeft size={20} color={isDark ? '#F8FAFC' : '#0F172A'} />
            </TouchableOpacity>
            <View style={[styles.inputBox, isDark && styles.inputBoxDark]}>
              <Search size={16} color={UI.muted} />
              <TextInput
                ref={inputRef}
                value={query}
                onChangeText={setQuery}
                placeholder="Search docs, mails, rooms, mess…"
                placeholderTextColor={UI.muted}
                style={[styles.input, isDark && styles.inputDark]}
                returnKeyType="search"
                autoCorrect={false}
                autoCapitalize="none"
              />
              {query.length > 0 ? (
                <TouchableOpacity onPress={() => setQuery('')} hitSlop={8} accessibilityLabel="Clear search">
                  <X size={16} color={UI.muted} />
                </TouchableOpacity>
              ) : null}
            </View>
          </View>

          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.chipRow}
            style={styles.chipScroll}
            keyboardShouldPersistTaps="handled"
          >
            {CATEGORIES.map(item => {
              const active = category === item.key;
              return (
                <TouchableOpacity
                  key={item.key}
                  style={[styles.chip, active && styles.chipActive]}
                  activeOpacity={0.8}
                  onPress={() => setCategory(item.key)}
                >
                  <Text style={[styles.chipText, active && styles.chipTextActive]}>{item.label}</Text>
                </TouchableOpacity>
              );
            })}
          </ScrollView>

          <ScrollView
            contentContainerStyle={styles.list}
            keyboardShouldPersistTaps="handled"
          >
            {!query.trim() ? (
              <View style={styles.hintBox}>
                <Search size={28} color="#94A3B8" />
                <Text style={styles.hintTitle}>Search everything offline</Text>
                <Text style={styles.hintSub}>
                  Try typing a subject (`DBMS`), room (`C-201`), topic (`Unit 3`), circular keyword (`exam`), or today’s mess dish (`Dosa`).
                </Text>
                <Text style={styles.hintMeta}>
                  Indexed: {courses.length} Classroom course{courses.length === 1 ? '' : 's'} · {emails.length} cached email{emails.length === 1 ? '' : 's'}
                </Text>
              </View>
            ) : !hits.length ? (
              <View style={styles.hintBox}>
                <Text style={styles.hintTitle}>No matches for “{query.trim()}”</Text>
                <Text style={styles.hintSub}>Try a shorter keyword or switch to All categories.</Text>
              </View>
            ) : (
              hits.map(hit => {
                const { Icon, color, bg } = iconFor(hit.category);
                return (
                  <TouchableOpacity
                    key={hit.id}
                    style={[styles.hitRow, isDark && styles.hitRowDark]}
                    activeOpacity={0.78}
                    onPress={() => handleSelect(hit)}
                  >
                    <View style={[styles.hitIcon, { backgroundColor: bg }]}>
                      <Icon size={16} color={color} />
                    </View>
                    <View style={styles.hitBody}>
                      <Text style={[styles.hitTitle, isDark && styles.hitTitleDark]} numberOfLines={1}>
                        {hit.title}
                      </Text>
                      <Text style={styles.hitSub} numberOfLines={1}>
                        {hit.subtitle}
                      </Text>
                    </View>
                    <View style={styles.badge}>
                      <Text style={styles.badgeText} numberOfLines={1}>{hit.badge}</Text>
                    </View>
                    <ChevronRight size={15} color="#94A3B8" />
                  </TouchableOpacity>
                );
              })
            )}
          </ScrollView>
        </View>
      </Modal>
      <DocumentPreviewModal attachment={previewDoc} onClose={() => setPreviewDoc(null)} />
    </>
  );
}

const styles = createStyles({
  root: { flex: 1, backgroundColor: '#F8FAFC' },
  rootDark: { backgroundColor: '#090D16' },
  searchBarRow: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 14, paddingBottom: 10 },
  backBtn: { width: 38, height: 38, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  inputBox: { flex: 1, height: 42, borderRadius: 14, backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#E2E8F0', flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 12 },
  inputBoxDark: { backgroundColor: '#111827', borderColor: '#1F2937' },
  input: { flex: 1, fontSize: 13.5, color: '#0F172A', paddingVertical: 0 },
  inputDark: { color: '#F8FAFC' },
  chipScroll: { maxHeight: 42, flexGrow: 0 },
  chipRow: { paddingHorizontal: 14, gap: 8, alignItems: 'center', paddingBottom: 8 },
  chip: { paddingHorizontal: 13, paddingVertical: 6, borderRadius: 999, backgroundColor: '#E2E8F0' },
  chipActive: { backgroundColor: '#2563EB' },
  chipText: { fontSize: 12, fontWeight: '600', color: '#334155' },
  chipTextActive: { color: '#FFFFFF' },
  list: { paddingHorizontal: 14, paddingTop: 6, paddingBottom: 24, gap: 8 },
  hintBox: { alignItems: 'center', justifyContent: 'center', paddingHorizontal: 24, paddingTop: 56, gap: 8 },
  hintTitle: { fontSize: 15, fontWeight: '700', color: '#0F172A', textAlign: 'center' },
  hintSub: { fontSize: 12.5, color: '#64748B', textAlign: 'center', lineHeight: 19 },
  hintMeta: { fontSize: 11.5, color: '#94A3B8', fontWeight: '600', marginTop: 4 },
  hitRow: { flexDirection: 'row', alignItems: 'center', gap: 11, backgroundColor: '#FFFFFF', borderRadius: 15, borderWidth: 1, borderColor: '#E2E8F0', paddingHorizontal: 12, paddingVertical: 11 },
  hitRowDark: { backgroundColor: '#111827', borderColor: '#1F2937' },
  hitIcon: { width: 34, height: 34, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  hitBody: { flex: 1, minWidth: 0, gap: 1 },
  hitTitle: { fontSize: 13.5, fontWeight: '600', color: '#0F172A' },
  hitTitleDark: { color: '#F8FAFC' },
  hitSub: { fontSize: 11.5, color: '#64748B' },
  badge: { paddingHorizontal: 7, paddingVertical: 2, borderRadius: 999, backgroundColor: '#EFF6FF', maxWidth: 80 },
  badgeText: { fontSize: 10, fontWeight: '700', color: '#2563EB' },
});
