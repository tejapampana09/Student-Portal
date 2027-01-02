import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Modal, TouchableOpacity, View } from 'react-native';
import {
  downloadAndInstallApk,
  installLocalApk,
  subscribeApkProgress,
  type ApkProgressEvent,
} from '@/shared/lib/quickTools';
import { createStyles } from '@/shared/lib/scale';
import { Text } from '@/shared/ui/Text';
import { Download, Sparkles, X } from '@/shared/ui/icons';
import { toast } from '@/shared/ui/toast';
import {
  checkForAppUpdate,
  getInstalledVersionCode,
  snoozeUpdate,
  type RemoteAppUpdate,
} from '../lib/checkUpdate';

function formatMb(bytes: number): string {
  if (!bytes || bytes <= 0) return '0 MB';
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

interface UpdatePromptModalProps {
  update: RemoteAppUpdate | null;
  onClose: () => void;
  onSnooze?: () => void;
}

export function UpdatePromptModal(props: UpdatePromptModalProps) {
  if (!props.update) return null;
  return <UpdateDialog key={props.update.sha256} {...props} update={props.update} />;
}

function UpdateDialog({ update, onClose, onSnooze }: UpdatePromptModalProps & { update: RemoteAppUpdate }) {
  const busy = useRef(false);
  const [downloading, setDownloading] = useState(false);
  const [progress, setProgress] = useState<ApkProgressEvent | null>(null);
  const [downloaded, setDownloaded] = useState(false);
  const [needsPermission, setNeedsPermission] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const unsub = subscribeApkProgress(ev => {
      setProgress(ev);
    });
    return unsub;
  }, []);

  const handleUpdateNow = async () => {
    if (busy.current) return;
    busy.current = true;
    setError(null);
    setDownloading(true);
    setProgress(null);
    try {
      const status = downloaded
        ? await installLocalApk(update.sha256)
        : await downloadAndInstallApk(update.apkUrl, update.sha256);
      setDownloaded(true);
      setNeedsPermission(status === 'NEEDS_PERMISSION');
      if (status === 'NEEDS_PERMISSION') {
        toast.info('Allow "Install unknown apps" for Student Portal, then tap Install Now.');
      } else {
        toast.success('Opening Android installer…');
      }
    } catch (err) {
      setDownloaded(false);
      setNeedsPermission(false);
      setError(err instanceof Error ? err.message : 'Could not verify the update. Please retry.');
    } finally {
      busy.current = false;
      setDownloading(false);
    }
  };

  const handleLater = () => {
    if (busy.current) return;
    if (onSnooze) onSnooze();
    onClose();
  };

  const pct = progress?.percent && progress.percent > 0 ? Math.min(100, Math.round(progress.percent)) : 0;
  const verifying = downloaded || (progress?.percent ?? 0) >= 100;
  const busyLabel = verifying ? 'Verifying APK…' : 'Downloading APK…';
  const installedCode = getInstalledVersionCode();

  return (
    <Modal visible transparent animationType="fade" statusBarTranslucent onRequestClose={handleLater}>
      <View style={styles.backdrop}>
        <View style={styles.card}>
          <View style={styles.topRow}>
            <View style={styles.badgeIcon}>
              <Sparkles size={20} color="#2563EB" />
            </View>
            {!downloading ? (
              <TouchableOpacity style={styles.closeBtn} onPress={handleLater} hitSlop={8}>
                <X size={18} color="#64748B" />
              </TouchableOpacity>
            ) : null}
          </View>

          <Text style={styles.title}>New Update Available</Text>
          <View style={styles.versionPill}>
            <Text style={styles.versionText}>
              Build {installedCode} → Build {update.versionCode} ({update.versionName})
            </Text>
          </View>

          {update.changelog.length ? (
            <View style={styles.changelog}>
              {update.changelog.slice(0, 6).map((line, i) => (
                <Text key={i} style={styles.changeItem}>• {line}</Text>
              ))}
            </View>
          ) : null}

          {downloading && !verifying ? (
            <View style={styles.progressBox}>
              <View style={styles.progressTrack}>
                <View style={[styles.progressFill, { width: `${Math.max(4, pct)}%` }]} />
              </View>
              <Text style={styles.progressText}>
                Downloading inside app… {pct > 0 ? `${pct}%` : ''}{progress?.total ? ` · ${formatMb(progress.received)} / ${formatMb(progress.total)}` : ''}
              </Text>
            </View>
          ) : null}

          {needsPermission ? (
            <Text style={styles.permNote}>
              Enable “Install unknown apps” once in Android Settings, then tap Install Now.
            </Text>
          ) : null}

          {error ? <Text style={styles.errNote}>{error}</Text> : null}

          <TouchableOpacity
            style={[styles.primaryBtn, downloading && { opacity: 0.78 }]}
            activeOpacity={0.84}
            disabled={downloading}
            onPress={() => void handleUpdateNow()}
          >
            {downloading ? (
              <ActivityIndicator size="small" color="#FFFFFF" />
            ) : (
              <Download size={16} color="#FFFFFF" />
            )}
            <Text style={styles.primaryText}>
              {downloading ? busyLabel : downloaded ? 'Install Now' : 'Update Now'}
            </Text>
          </TouchableOpacity>

          <View style={styles.bottomActions}>
            <TouchableOpacity style={styles.laterBtn} disabled={downloading} onPress={handleLater}>
              <Text style={styles.laterText}>Later</Text>
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </Modal>
  );
}

export function UpdatePromptHost({ active }: { active: boolean }) {
  const [update, setUpdate] = useState<RemoteAppUpdate | null>(null);

  const check = useCallback(async () => {
    const found = await checkForAppUpdate().catch(() => null);
    if (found) setUpdate(found);
  }, []);

  useEffect(() => {
    if (!active) return;
    const id = setTimeout(() => {
      void check();
    }, 1800);
    return () => clearTimeout(id);
  }, [active, check]);

  return (
    <UpdatePromptModal
      update={update}
      onClose={() => setUpdate(null)}
      onSnooze={() => {
        if (update) void snoozeUpdate(update.versionCode);
      }}
    />
  );
}

const styles = createStyles({
  backdrop: { flex: 1, backgroundColor: 'rgba(9,13,22,0.62)', justifyContent: 'center', paddingHorizontal: 22 },
  card: { backgroundColor: '#FFFFFF', borderRadius: 24, padding: 20, gap: 11, borderWidth: 1, borderColor: '#E2E8F0', shadowColor: '#000', shadowOpacity: 0.22, shadowRadius: 22, shadowOffset: { width: 0, height: 10 }, elevation: 18 },
  topRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  badgeIcon: { width: 44, height: 44, borderRadius: 14, backgroundColor: '#EFF6FF', alignItems: 'center', justifyContent: 'center' },
  closeBtn: { width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  title: { fontSize: 19, fontWeight: '700', color: '#0F172A', letterSpacing: -0.3 },
  versionPill: { alignSelf: 'flex-start', paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999, backgroundColor: '#EFF6FF' },
  versionText: { fontSize: 11.5, fontWeight: '700', color: '#2563EB' },
  changelog: { gap: 5, backgroundColor: '#F8FAFC', borderRadius: 14, padding: 12, borderWidth: 1, borderColor: '#E2E8F0' },
  changeItem: { fontSize: 12.5, color: '#334155', lineHeight: 18 },
  progressBox: { gap: 6 },
  progressTrack: { height: 7, borderRadius: 4, backgroundColor: '#E2E8F0', overflow: 'hidden' },
  progressFill: { height: '100%', borderRadius: 4, backgroundColor: '#2563EB' },
  progressText: { fontSize: 11.5, fontWeight: '600', color: '#2563EB' },
  permNote: { fontSize: 11.5, color: '#B45309', lineHeight: 16, fontWeight: '600' },
  errNote: { fontSize: 11.5, color: '#DC2626', lineHeight: 16, fontWeight: '600' },
  primaryBtn: { marginTop: 4, height: 48, borderRadius: 14, backgroundColor: '#2563EB', flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  primaryText: { fontSize: 14, fontWeight: '700', color: '#FFFFFF' },
  bottomActions: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 18 },
  laterBtn: { paddingVertical: 6, paddingHorizontal: 14 },
  laterText: { fontSize: 13, fontWeight: '600', color: '#64748B' },
});
