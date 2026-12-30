import { Modal, Pressable, ScrollView, TouchableOpacity, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { TabName } from '@/shared/config/tabs';
import { createStyles } from '@/shared/lib/scale';
import { Text } from '@/shared/ui/Text';
import {
  Award,
  BookOpen,
  CalendarDays,
  ChevronRight,
  Clock,
  History,
  MessageSquareText,
  MoreHorizontal,
  Settings,
  TrendingUp,
  User,
  X,
} from '@/shared/ui/icons';
import { UI } from '@/shared/ui/theme';

interface MoreFeaturesSheetProps {
  visible: boolean;
  active: TabName | null;
  onClose: () => void;
  onSelect: (tab: TabName) => void;
}

const EXAM_ITEMS: { name: TabName; label: string }[] = [
  { name: 'marks', label: 'Internals' },
  { name: 'past-internals', label: 'Past Internals' },
  { name: 'semester-results', label: 'Semester Results' },
];

const TOOL_ITEMS: { name: TabName; label: string; Icon: typeof TrendingUp }[] = [
  { name: 'cgpa', label: 'CGPA Calculator', Icon: TrendingUp },
  { name: 'calendar', label: 'Academic Calendar', Icon: CalendarDays },
  { name: 'hourly', label: 'Hourly Attendance', Icon: Clock },
  { name: 'history', label: 'Attendance History', Icon: History },
  { name: 'subjects', label: 'Registered Subjects', Icon: BookOpen },
  { name: 'feedback', label: 'Feedback', Icon: MessageSquareText },
];

export function MoreFeaturesSheet({ visible, active, onClose, onSelect }: MoreFeaturesSheetProps) {
  const insets = useSafeAreaInsets();

  const pick = (tab: TabName) => {
    onClose();
    onSelect(tab);
  };

  return (
    <Modal visible={visible} transparent animationType="slide" statusBarTranslucent onRequestClose={onClose}>
      <View style={styles.root}>
        <Pressable style={styles.backdrop} onPress={onClose} accessibilityLabel="Close menu" />
        <View style={[styles.sheet, { paddingBottom: Math.max(insets.bottom, 16) }]}>
          <View style={styles.handle} />

          <View style={styles.header}>
            <View style={styles.headerLeft}>
              <View style={styles.moreIconBox}>
                <MoreHorizontal size={18} color="#2563EB" />
              </View>
              <View style={styles.headerText}>
                <Text style={styles.title}>More Features</Text>
                <Text style={styles.subtitle}>Exams, CGPA, Calendar, Tools</Text>
              </View>
            </View>
            <TouchableOpacity style={styles.closeBtn} onPress={onClose} hitSlop={8} accessibilityRole="button" accessibilityLabel="Close">
              <X size={18} color={UI.ink} />
            </TouchableOpacity>
          </View>

          <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.body}>
            <View style={styles.groupCard}>
              <View style={[styles.examsBlock, styles.divider]}>
                <View style={styles.examsHead}>
                  <Award size={18} color="#2563EB" />
                  <Text style={styles.rowTitle}>Exams</Text>
                </View>
                <View style={styles.subList}>
                  {EXAM_ITEMS.map(item => {
                    const selected = active === item.name;
                    return (
                      <TouchableOpacity
                        key={item.name}
                        style={[styles.subRow, selected && styles.activeRow]}
                        activeOpacity={0.75}
                        onPress={() => pick(item.name)}
                        accessibilityRole="button"
                      >
                        <Text style={[styles.subLabel, selected && styles.activeText]}>{item.label}</Text>
                        <ChevronRight size={15} color={selected ? '#FFFFFF' : '#94A3B8'} />
                      </TouchableOpacity>
                    );
                  })}
                </View>
              </View>

              {TOOL_ITEMS.map(({ name, label, Icon }, idx) => {
                const selected = active === name;
                const last = idx === TOOL_ITEMS.length - 1;
                return (
                  <TouchableOpacity
                    key={name}
                    style={[styles.toolRow, !last && styles.divider, selected && styles.activeRowTool]}
                    activeOpacity={0.75}
                    onPress={() => pick(name)}
                    accessibilityRole="button"
                  >
                    <Icon size={18} color={selected ? '#FFFFFF' : '#475569'} />
                    <Text style={[styles.rowTitleFlex, selected && styles.activeText]}>{label}</Text>
                    <ChevronRight size={16} color={selected ? '#FFFFFF' : '#94A3B8'} />
                  </TouchableOpacity>
                );
              })}
            </View>

            <View style={styles.shortcuts}>
              <TouchableOpacity style={styles.shortcutCard} activeOpacity={0.78} onPress={() => pick('profile')} accessibilityRole="button">
                <User size={18} color="#2563EB" />
                <Text style={styles.shortcutText}>Student Profile</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.shortcutCard} activeOpacity={0.78} onPress={() => pick('settings')} accessibilityRole="button">
                <Settings size={18} color="#6366F1" />
                <Text style={styles.shortcutText}>Settings</Text>
              </TouchableOpacity>
            </View>
          </ScrollView>
        </View>
      </View>
    </Modal>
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
  groupCard: { backgroundColor: '#FFFFFF', borderRadius: 20, borderWidth: 1, borderColor: '#E2E8F0', overflow: 'hidden' },
  divider: { borderBottomWidth: 1, borderBottomColor: '#F1F5F9' },
  examsBlock: { paddingHorizontal: 16, paddingTop: 14, paddingBottom: 10 },
  examsHead: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 6 },
  subList: { paddingLeft: 26, gap: 2 },
  subRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 10, paddingHorizontal: 10, borderRadius: 12 },
  subLabel: { fontSize: 13, fontWeight: '500', color: '#64748B' },
  toolRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingVertical: 14 },
  rowTitle: { fontSize: 14, fontWeight: '600', color: '#0F172A' },
  rowTitleFlex: { flex: 1, fontSize: 14, fontWeight: '600', color: '#0F172A' },
  activeRow: { backgroundColor: '#2563EB' },
  activeRowTool: { backgroundColor: '#2563EB' },
  activeText: { color: '#FFFFFF', fontWeight: '700' },
  shortcuts: { flexDirection: 'row', gap: 10 },
  shortcutCard: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 9, backgroundColor: '#FFFFFF', borderRadius: 18, borderWidth: 1, borderColor: '#E2E8F0', paddingVertical: 14, paddingHorizontal: 14 },
  shortcutText: { fontSize: 13, fontWeight: '600', color: '#0F172A' },
});
