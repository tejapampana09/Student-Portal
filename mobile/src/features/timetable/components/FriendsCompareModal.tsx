import { useMemo, useState } from 'react';
import { Modal, ScrollView, TouchableOpacity, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { CameraView, useCameraPermissions } from 'expo-camera';
import QRCode from 'qrcode';
import Svg, { Rect } from 'react-native-svg';
import type { TimetableDay } from '@/portal/types';
import { copyTextToClipboard, readClipboardText } from '@/shared/lib/quickTools';
import { createStyles } from '@/shared/lib/scale';
import { Text, TextInput } from '@/shared/ui/Text';
import {
  ArrowLeft,
  ClipboardPaste,
  Copy,
  QrCode,
  ScanQrCode,
  Trash2,
  Users,
} from '@/shared/ui/icons';
import { toast } from '@/shared/ui/toast';
import { UI } from '@/shared/ui/theme';
import { usePreferences } from '@/storage/preferences';
import {
  computeCommonFreeSlots,
  decodeTimetableShare,
  encodeTimetableShare,
  loadSavedFriends,
  removeFriendSchedule,
  saveFriendSchedule,
  type FriendSchedule,
} from '../lib/friendsCompare';

function QrMatrixSvg({ value, size = 196 }: { value: string; size?: number }) {
  const matrix = useMemo(() => {
    try {
      const qr = QRCode.create(value, { errorCorrectionLevel: 'M' });
      const count = qr.modules.size;
      const data = qr.modules.data;
      const cells: { x: number; y: number }[] = [];
      for (let r = 0; r < count; r += 1) {
        for (let c = 0; c < count; c += 1) {
          if (data[r * count + c]) cells.push({ x: c, y: r });
        }
      }
      return { count, cells };
    } catch {
      return null;
    }
  }, [value]);

  if (!matrix) return null;
  const quiet = 2;
  const viewSize = matrix.count + quiet * 2;
  return (
    <Svg width={size} height={size} viewBox={`0 0 ${viewSize} ${viewSize}`}>
      <Rect x={0} y={0} width={viewSize} height={viewSize} fill="#FFFFFF" />
      {matrix.cells.map(cell => (
        <Rect
          key={`${cell.x}-${cell.y}`}
          x={cell.x + quiet}
          y={cell.y + quiet}
          width={1}
          height={1}
          fill="#0F172A"
        />
      ))}
    </Svg>
  );
}

export function FriendsCompareModal({
  visible,
  onClose,
  myName,
  myTimetable,
}: {
  visible: boolean;
  onClose: () => void;
  myName: string;
  myTimetable: TimetableDay[];
}) {
  const insets = useSafeAreaInsets();
  const { theme } = usePreferences();
  const isDark = theme === 'dark';
  const [tab, setTab] = useState<'compare' | 'share' | 'scan'>('compare');
  const [friends, setFriends] = useState<FriendSchedule[]>(loadSavedFriends);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [pasteText, setPasteText] = useState('');
  const [scannedOnce, setScannedOnce] = useState(false);
  const [permission, requestPermission] = useCameraPermissions();

  const shareCode = useMemo(
    () => encodeTimetableShare(myName || 'Me', myTimetable),
    [myName, myTimetable]
  );

  const activeFriends = useMemo(
    () => (selectedIds.length ? friends.filter(f => selectedIds.includes(f.id)) : friends),
    [friends, selectedIds]
  );

  const commonFree = useMemo(
    () => (activeFriends.length ? computeCommonFreeSlots(myTimetable, activeFriends) : []),
    [myTimetable, activeFriends]
  );

  const handleImport = async (raw: string) => {
    const decoded = decodeTimetableShare(raw);
    if (!decoded) {
      toast.error('Invalid friend timetable QR or code.');
      return false;
    }
    const next = await saveFriendSchedule(decoded.name, decoded.busy);
    setFriends(next);
    setPasteText('');
    setTab('compare');
    toast.success(`Added ${decoded.name}'s free slots!`);
    return true;
  };

  const handleRemove = async (id: string) => {
    const next = await removeFriendSchedule(id);
    setFriends(next);
    setSelectedIds(prev => prev.filter(x => x !== id));
  };

  const handlePasteClipboard = async () => {
    const clip = await readClipboardText();
    if (!clip) {
      toast.info('Clipboard is empty.');
      return;
    }
    setPasteText(clip);
    if (decodeTimetableShare(clip)) {
      await handleImport(clip);
    }
  };

  const toggleFriend = (id: string) => {
    setSelectedIds(prev => (prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]));
  };

  return (
    <Modal visible={visible} animationType="slide" statusBarTranslucent onRequestClose={onClose}>
      <View
        style={[
          styles.root,
          isDark && styles.rootDark,
          { paddingTop: Math.max(insets.top, 12), paddingBottom: Math.max(insets.bottom, 12) },
        ]}
      >
        <View style={[styles.bar, isDark && styles.barDark]}>
          <TouchableOpacity style={styles.backBtn} onPress={onClose} accessibilityLabel="Close friends compare">
            <ArrowLeft size={20} color={isDark ? '#F8FAFC' : '#0F172A'} />
          </TouchableOpacity>
          <View style={styles.barTitleWrap}>
            <Text style={[styles.barTitle, isDark && styles.textLight]}>Friends Free Slots</Text>
            <Text style={styles.barSub}>Privacy-safe QR · zero server</Text>
          </View>
        </View>

        <View style={styles.tabRow}>
          {([
            { key: 'compare', label: 'Compare', Icon: Users },
            { key: 'share', label: 'My QR', Icon: QrCode },
            { key: 'scan', label: 'Scan / Paste', Icon: ScanQrCode },
          ] as const).map(({ key, label, Icon }) => {
            const active = tab === key;
            return (
              <TouchableOpacity
                key={key}
                style={[styles.tabPill, active && styles.tabPillActive]}
                onPress={() => {
                  setTab(key);
                  setScannedOnce(false);
                }}
              >
                <Icon size={14} color={active ? '#FFFFFF' : '#475569'} />
                <Text style={[styles.tabText, active && styles.tabTextActive]}>{label}</Text>
              </TouchableOpacity>
            );
          })}
        </View>

        {tab === 'share' ? (
          <ScrollView contentContainerStyle={styles.centerContent}>
            <View style={styles.qrCard}>
              <QrMatrixSvg value={shareCode} size={210} />
              <Text style={styles.qrTitle}>Let a friend scan this</Text>
              <Text style={styles.qrSub}>Shares busy/free slots only — never your roll no., subjects, or grades.</Text>
              <Text style={styles.codeBox} selectable>{shareCode}</Text>
              <TouchableOpacity
                style={styles.primaryBtn}
                onPress={() => {
                  copyTextToClipboard(shareCode);
                  toast.success('Timetable code copied!');
                }}
              >
                <Copy size={15} color="#FFFFFF" />
                <Text style={styles.primaryBtnText}>Copy Share Code</Text>
              </TouchableOpacity>
            </View>
          </ScrollView>
        ) : tab === 'scan' ? (
          <ScrollView contentContainerStyle={styles.bodyContent} keyboardShouldPersistTaps="handled">
            <View style={styles.scannerCard}>
              {permission?.granted ? (
                <CameraView
                  style={styles.camera}
                  facing="back"
                  barcodeScannerSettings={{ barcodeTypes: ['qr'] }}
                  onBarcodeScanned={({ data }) => {
                    if (scannedOnce || !data) return;
                    setScannedOnce(true);
                    void handleImport(data).then(ok => {
                      if (!ok) setTimeout(() => setScannedOnce(false), 1200);
                    });
                  }}
                />
              ) : (
                <View style={styles.permBox}>
                  <ScanQrCode size={32} color={UI.blue} />
                  <Text style={styles.permTitle}>Scan a friend’s QR code</Text>
                  <Text style={styles.permSub}>Or paste their `SP1:…` share code below.</Text>
                  <TouchableOpacity style={styles.primaryBtn} onPress={() => void requestPermission()}>
                    <Text style={styles.primaryBtnText}>Allow Camera</Text>
                  </TouchableOpacity>
                </View>
              )}
            </View>

            <View style={styles.pasteCard}>
              <Text style={styles.sectionLabel}>OR PASTE CODE</Text>
              <TextInput
                value={pasteText}
                onChangeText={setPasteText}
                placeholder="SP1:Ravi:FF01A2B3C4"
                placeholderTextColor="#94A3B8"
                style={styles.input}
                autoCapitalize="none"
                autoCorrect={false}
              />
              <View style={styles.pasteActions}>
                <TouchableOpacity style={styles.secondaryBtn} onPress={() => void handlePasteClipboard()}>
                  <ClipboardPaste size={14} color={UI.blue} />
                  <Text style={styles.secondaryBtnText}>Paste</Text>
                </TouchableOpacity>
                <TouchableOpacity style={[styles.primaryBtn, { flex: 1 }]} onPress={() => void handleImport(pasteText)}>
                  <Text style={styles.primaryBtnText}>Add Friend</Text>
                </TouchableOpacity>
              </View>
            </View>
          </ScrollView>
        ) : (
          <ScrollView contentContainerStyle={styles.bodyContent}>
            {!friends.length ? (
              <View style={styles.emptyCard}>
                <Users size={30} color="#94A3B8" />
                <Text style={styles.qrTitle}>No friends added yet</Text>
                <Text style={styles.qrSub}>Tap “My QR” to share yours or “Scan / Paste” to add a friend’s timetable.</Text>
                <TouchableOpacity style={styles.primaryBtn} onPress={() => setTab('scan')}>
                  <ScanQrCode size={15} color="#FFFFFF" />
                  <Text style={styles.primaryBtnText}>Add Friend QR</Text>
                </TouchableOpacity>
              </View>
            ) : (
              <>
                <View style={styles.friendWrap}>
                  {friends.map(f => {
                    const active = !selectedIds.length || selectedIds.includes(f.id);
                    return (
                      <View key={f.id} style={[styles.friendChip, active && styles.friendChipActive]}>
                        <TouchableOpacity onPress={() => toggleFriend(f.id)}>
                          <Text style={[styles.friendName, active && styles.friendNameActive]}>{f.name}</Text>
                        </TouchableOpacity>
                        <TouchableOpacity onPress={() => void handleRemove(f.id)} hitSlop={8}>
                          <Trash2 size={13} color={active ? '#DBEAFE' : '#94A3B8'} />
                        </TouchableOpacity>
                      </View>
                    );
                  })}
                </View>

                <Text style={styles.sectionLabel}>
                  COMMON FREE SLOTS ({commonFree.length})
                </Text>

                {!commonFree.length ? (
                  <View style={styles.emptyCard}>
                    <Text style={styles.qrSub}>No overlapping free hours found with the selected friends.</Text>
                  </View>
                ) : (
                  <View style={styles.freeCard}>
                    {commonFree.map((item, idx) => (
                      <View
                        key={`${item.day}-${item.slotIndex}`}
                        style={[styles.freeRow, idx > 0 && styles.divider]}
                      >
                        <Text style={styles.freeDay}>{item.day.slice(0, 3)}</Text>
                        <Text style={styles.freeSlot}>{item.slot}</Text>
                        <View style={[styles.freeBadge, item.isLunchWindow && styles.lunchBadge]}>
                          <Text style={[styles.freeBadgeText, item.isLunchWindow && styles.lunchText]}>
                            {item.isLunchWindow ? 'Lunch window' : 'Free together'}
                          </Text>
                        </View>
                      </View>
                    ))}
                  </View>
                )}
              </>
            )}
          </ScrollView>
        )}
      </View>
    </Modal>
  );
}

const styles = createStyles({
  root: { flex: 1, backgroundColor: '#F8FAFC' },
  rootDark: { backgroundColor: '#090D16' },
  bar: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 14, paddingBottom: 10, borderBottomWidth: 1, borderBottomColor: '#E2E8F0', backgroundColor: '#FFFFFF' },
  barDark: { backgroundColor: '#0F172A', borderBottomColor: '#1E293B' },
  backBtn: { width: 38, height: 38, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  barTitleWrap: { flex: 1 },
  barTitle: { fontSize: 16, fontWeight: '700', color: '#0F172A' },
  barSub: { fontSize: 11, color: '#64748B' },
  textLight: { color: '#F8FAFC' },
  tabRow: { flexDirection: 'row', gap: 8, paddingHorizontal: 16, paddingVertical: 12 },
  tabPill: { flex: 1, height: 38, borderRadius: 12, backgroundColor: '#E2E8F0', flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 },
  tabPillActive: { backgroundColor: '#2563EB' },
  tabText: { fontSize: 12, fontWeight: '700', color: '#475569' },
  tabTextActive: { color: '#FFFFFF' },
  centerContent: { padding: 18, alignItems: 'center' },
  bodyContent: { paddingHorizontal: 16, paddingBottom: 24, gap: 12 },
  qrCard: { width: '100%', backgroundColor: '#FFFFFF', borderRadius: 22, borderWidth: 1, borderColor: '#E2E8F0', padding: 20, alignItems: 'center', gap: 10 },
  qrTitle: { fontSize: 16, fontWeight: '700', color: '#0F172A', textAlign: 'center' },
  qrSub: { fontSize: 12, color: '#64748B', textAlign: 'center', lineHeight: 17 },
  codeBox: { fontFamily: 'monospace', fontSize: 13, fontWeight: '700', color: '#1E293B', backgroundColor: '#F1F5F9', paddingHorizontal: 14, paddingVertical: 8, borderRadius: 10 },
  primaryBtn: { height: 42, paddingHorizontal: 18, borderRadius: 12, backgroundColor: '#2563EB', flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 7 },
  primaryBtnText: { fontSize: 13, fontWeight: '700', color: '#FFFFFF' },
  secondaryBtn: { height: 42, paddingHorizontal: 14, borderRadius: 12, backgroundColor: '#EFF6FF', borderWidth: 1, borderColor: '#BFDBFE', flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 },
  secondaryBtnText: { fontSize: 12.5, fontWeight: '700', color: '#2563EB' },
  scannerCard: { borderRadius: 20, overflow: 'hidden', borderWidth: 1, borderColor: '#E2E8F0', backgroundColor: '#FFFFFF', minHeight: 240 },
  camera: { width: '100%', height: 260 },
  permBox: { padding: 26, alignItems: 'center', justifyContent: 'center', gap: 8, minHeight: 240 },
  permTitle: { fontSize: 15, fontWeight: '700', color: '#0F172A' },
  permSub: { fontSize: 12, color: '#64748B', textAlign: 'center' },
  pasteCard: { backgroundColor: '#FFFFFF', borderRadius: 18, borderWidth: 1, borderColor: '#E2E8F0', padding: 14, gap: 10 },
  sectionLabel: { fontSize: 11, fontWeight: '700', color: '#64748B', letterSpacing: 0.7 },
  input: { height: 44, borderRadius: 12, borderWidth: 1, borderColor: '#CBD5E1', paddingHorizontal: 12, fontFamily: 'monospace', fontSize: 13, color: '#0F172A', backgroundColor: '#F8FAFC' },
  pasteActions: { flexDirection: 'row', gap: 10 },
  emptyCard: { backgroundColor: '#FFFFFF', borderRadius: 18, borderWidth: 1, borderColor: '#E2E8F0', padding: 24, alignItems: 'center', gap: 10 },
  friendWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  friendChip: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 12, paddingVertical: 8, borderRadius: 999, backgroundColor: '#E2E8F0' },
  friendChipActive: { backgroundColor: '#2563EB' },
  friendName: { fontSize: 12.5, fontWeight: '700', color: '#334155' },
  friendNameActive: { color: '#FFFFFF' },
  freeCard: { backgroundColor: '#FFFFFF', borderRadius: 18, borderWidth: 1, borderColor: '#E2E8F0', paddingHorizontal: 14 },
  freeRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 13 },
  divider: { borderTopWidth: 1, borderTopColor: '#F1F5F9' },
  freeDay: { width: 38, fontSize: 12.5, fontWeight: '700', color: '#0F172A' },
  freeSlot: { flex: 1, fontSize: 13, fontFamily: 'monospace', fontWeight: '600', color: '#334155' },
  freeBadge: { paddingHorizontal: 9, paddingVertical: 3, borderRadius: 999, backgroundColor: '#ECFDF5' },
  lunchBadge: { backgroundColor: '#FEF3C7' },
  freeBadgeText: { fontSize: 10.5, fontWeight: '700', color: '#047857' },
  lunchText: { color: '#B45309' },
});
