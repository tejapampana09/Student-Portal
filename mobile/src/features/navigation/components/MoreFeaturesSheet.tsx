import { useMemo, useState } from 'react';
import { Modal, Pressable, ScrollView, TouchableOpacity, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { buildWrappedStats, WrappedStoryModal } from '@/features/wrapped';
import { useRecord } from '@/records/records';
import type { TabName } from '@/shared/config/tabs';
import { createStyles } from '@/shared/lib/scale';
import { Text } from '@/shared/ui/Text';
import {
  Award,
  Calendar,
  ChevronRight,
  Folder,
  FolderOpen,
  Mail,
  MessageSquareText,
  MoreHorizontal,
  Settings,
  Sparkles,
  TrendingUp,
  User,
  Utensils,
  X,
} from '@/shared/ui/icons';
import { UI } from '@/shared/ui/theme';
import { usePreferences } from '@/storage/preferences';

interface MoreFeaturesSheetProps {
  visible: boolean;
  active: TabName | null;
  onClose: () => void;
  onSelect: (tab: TabName) => void;
}

const EXAM_TABS = new Set<TabName>(['marks', 'past-internals', 'semester-results']);

const MENU_ITEMS: { name: TabName; label: string; Icon: typeof Award; isExams?: boolean }[] = [
  { name: 'timetable', label: 'Timetable', Icon: Calendar },
  { name: 'classroom', label: 'Google Classroom', Icon: Folder },
  { name: 'pyqs', label: 'Question Papers (PYQs)', Icon: FolderOpen },
  { name: 'gmail', label: 'Student Mail', Icon: Mail },
  { name: 'mess', label: 'Mess Menu', Icon: Utensils },
  { name: 'marks', label: 'Exams', Icon: Award, isExams: true },
  { name: 'cgpa', label: 'CGPA Calculator', Icon: TrendingUp },
  { name: 'feedback', label: 'Feedback', Icon: MessageSquareText },
];

export function MoreFeaturesSheet({ visible, active, onClose, onSelect }: MoreFeaturesSheetProps) {
  const insets = useSafeAreaInsets();
  const { theme } = usePreferences();
  const isDark = theme === 'dark';
  const attendance = useRecord('attendance');
  const marks = useRecord('marks');
  const results = useRecord('results');
  const profile = useRecord('profile');
  const [wrappedOpen, setWrappedOpen] = useState(false);

  const wrappedStats = useMemo(
    () => buildWrappedStats({
      attendance: attendance.value,
      marks: marks.value,
      results: results.value,
      profile: profile.value,
    }),
    [attendance.value, marks.value, results.value, profile.value]
  );

  const pick = (tab: TabName) => {
    onClose();
    onSelect(tab);
  };

  const openWrapped = () => {
    onClose();
    setTimeout(() => setWrappedOpen(true), 120);
  };

  return (
    <>
      <Modal visible={visible} transparent animationType="slide" statusBarTranslucent onRequestClose={onClose}>
        <View style={styles.root}>
          <Pressable style={styles.backdrop} onPress={onClose} accessibilityLabel="Close menu" />
          <View style={[styles.sheet, { paddingBottom: Math.max(insets.bottom, 16) }]}>
            <View style={styles.handle} />

            <View style={styles.header}>
              <View style={styles.headerLeft}>
                <View style={styles.moreIconBox}>
                  <MoreHorizontal size={18} color={isDark ? '#60A5FA' : '#2563EB'} />
                </View>
                <View style={styles.headerText}>
                  <Text style={styles.title}>More Features</Text>
                  <Text style={styles.subtitle}>Timetable, Exams, CGPA & Tools</Text>
                </View>
              </View>
              <TouchableOpacity style={styles.closeBtn} onPress={onClose} hitSlop={8} accessibilityRole="button" accessibilityLabel="Close">
                <X size={18} color={isDark ? '#F8FAFC' : UI.ink} />
              </TouchableOpacity>
            </View>

            <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.body}>
              <TouchableOpacity style={styles.wrappedRow} activeOpacity={0.84} onPress={openWrapped} accessibilityRole="button">
                <View style={styles.wrappedIconBox}>
                  <Sparkles size={17} color="#FDE68A" />
                </View>
                <View style={styles.wrappedRowText}>
                  <Text style={styles.wrappedRowTitle}>Semester Wrapped</Text>
                  <Text style={styles.wrappedRowSub}>Animated story recap · 1-tap share</Text>
                </View>
                <ChevronRight size={16} color="rgba(255,255,255,0.82)" />
              </TouchableOpacity>

              <View style={styles.groupCard}>
                {MENU_ITEMS.map(({ name, label, Icon, isExams }, idx) => {
                  const selected = isExams ? !!active && EXAM_TABS.has(active) : active === name;
                  const last = idx === MENU_ITEMS.length - 1;
                  return (
                    <TouchableOpacity
                      key={name}
                      style={[styles.toolRow, !last && styles.divider, selected && styles.activeRowTool]}
                      activeOpacity={0.75}
                      onPress={() => pick(name)}
                      accessibilityRole="button"
                    >
                      <Icon size={18} color={selected ? '#FFFFFF' : isExams ? (isDark ? '#60A5FA' : '#2563EB') : (isDark ? '#CBD5E1' : '#475569')} />
                      <Text style={[styles.rowTitleFlex, selected && styles.activeText]}>{label}</Text>
                      <ChevronRight size={16} color={selected ? '#FFFFFF' : '#94A3B8'} />
                    </TouchableOpacity>
                  );
                })}
              </View>

              <View style={styles.shortcuts}>
                <TouchableOpacity style={styles.shortcutCard} activeOpacity={0.78} onPress={() => pick('profile')} accessibilityRole="button">
                  <User size={18} color={isDark ? '#60A5FA' : '#2563EB'} />
                  <Text style={styles.shortcutText}>Student Profile</Text>
                </TouchableOpacity>
                <TouchableOpacity style={styles.shortcutCard} activeOpacity={0.78} onPress={() => pick('settings')} accessibilityRole="button">
                  <Settings size={18} color={isDark ? '#A5B4FC' : '#6366F1'} />
                  <Text style={styles.shortcutText}>Settings</Text>
                </TouchableOpacity>
              </View>
            </ScrollView>
          </View>
        </View>
      </Modal>
      <WrappedStoryModal visible={wrappedOpen} stats={wrappedStats} onClose={() => setWrappedOpen(false)} />
    </>
  );
}

const styles = createStyles({
  root: { flex: 1, justifyContent: 'flex-end' },
  backdrop: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, backgroundColor: 'rgba(9,13,22,0.52)' },
  sheet: { backgroundColor: '#F8FAFC', borderTopLeftRadius: 28, borderTopRightRadius: 28, maxHeight: '84%', borderTopWidth: 1, borderTopColor: '#E2E8F0', shadowColor: '#000', shadowOpacity: 0.18, shadowRadius: 24, shadowOffset: { width: 0, height: -8 }, elevation: 16 },
  handle: { width: 42, height: 4, borderRadius: 2, backgroundColor: '#CBD5E1', alignSelf: 'center', marginTop: 10 },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 20, paddingVertical: 14, borderBottomWidth: 1, borderBottomColor: '#E2E8F0' },
  headerLeft: { flexDirection: 'row', alignItems: 'center', gap: 12, flex: 1 },
  moreIconBox: { width: 38, height: 38, borderRadius: 12, backgroundColor: '#EFF6FF', alignItems: 'center', justifyContent: 'center' },
  headerText: { flex: 1 },
  title: { fontSize: 17, fontWeight: '700', color: '#0F172A' },
  subtitle: { fontSize: 11, fontWeight: '400', color: '#64748B', marginTop: 1 },
  closeBtn: { width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center' },
  body: { paddingHorizontal: 16, paddingTop: 14, paddingBottom: 8, gap: 12 },
  wrappedRow: { flexDirection: 'row', alignItems: 'center', gap: 12, borderRadius: 18, paddingHorizontal: 14, paddingVertical: 13, backgroundColor: '#1E1B4B', borderWidth: 1, borderColor: 'rgba(129,140,248,0.45)' },
  wrappedIconBox: { width: 36, height: 36, borderRadius: 12, backgroundColor: 'rgba(253,230,138,0.16)', alignItems: 'center', justifyContent: 'center' },
  wrappedRowText: { flex: 1, minWidth: 0 },
  wrappedRowTitle: { fontSize: 14, fontWeight: '700', color: '#FFFFFF' },
  wrappedRowSub: { fontSize: 11, fontWeight: '500', color: 'rgba(226,232,240,0.82)', marginTop: 1 },
  groupCard: { backgroundColor: '#FFFFFF', borderRadius: 20, borderWidth: 1, borderColor: '#E2E8F0', overflow: 'hidden' },
  divider: { borderBottomWidth: 1, borderBottomColor: '#F1F5F9' },
  toolRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingVertical: 14 },
  rowTitleFlex: { flex: 1, fontSize: 14, fontWeight: '600', color: '#0F172A' },
  activeRowTool: { backgroundColor: '#2563EB' },
  activeText: { color: '#FFFFFF', fontWeight: '700' },
  shortcuts: { flexDirection: 'row', gap: 10 },
  shortcutCard: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 9, backgroundColor: '#FFFFFF', borderRadius: 18, borderWidth: 1, borderColor: '#E2E8F0', paddingVertical: 14, paddingHorizontal: 14 },
  shortcutText: { fontSize: 13, fontWeight: '600', color: '#0F172A' },
});
