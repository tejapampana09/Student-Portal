import { useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Linking,
  Modal,
  TouchableOpacity,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { WebView } from 'react-native-webview';
import { createStyles } from '@/shared/lib/scale';
import { Text } from '@/shared/ui/Text';
import { ArrowLeft, Download, ExternalLink, X } from '@/shared/ui/icons';
import { UI } from '@/shared/ui/theme';
import { toast } from '@/shared/ui/toast';
import { usePreferences } from '@/storage/preferences';
import type { MobileAttachment } from '../lib/classroomApi';
import {
  canNativeDownload,
  downloadAndOpenDriveDocument,
  getPreviewUrl,
} from '../lib/drivePreview';
import { describeGoogleError } from '../lib/googleAuth';

interface DocumentPreviewModalProps {
  attachment: MobileAttachment | null;
  onClose: () => void;
}

export function DocumentPreviewModal({ attachment, onClose }: DocumentPreviewModalProps) {
  const insets = useSafeAreaInsets();
  const { theme } = usePreferences();
  const isDark = theme === 'dark';
  const [webLoading, setWebLoading] = useState(true);
  const [downloading, setDownloading] = useState(false);
  const [showTip, setShowTip] = useState(true);

  const previewUrl = useMemo(
    () => (attachment ? getPreviewUrl(attachment) : ''),
    [attachment]
  );
  const downloadable = attachment ? canNativeDownload(attachment) : false;

  const openExternal = () => {
    if (!attachment?.url) return;
    Linking.openURL(attachment.url).catch(() => toast.error('Could not open document externally.'));
  };

  const handleDownload = async () => {
    if (!attachment || downloading) return;
    setDownloading(true);
    try {
      const { fileName } = await downloadAndOpenDriveDocument(attachment);
      toast.success(`Opened ${fileName}`);
    } catch (err) {
      toast.error(describeGoogleError(err));
    } finally {
      setDownloading(false);
    }
  };

  return (
    <Modal
      visible={!!attachment}
      animationType="slide"
      statusBarTranslucent
      onRequestClose={onClose}
    >
      <View
        style={[
          styles.root,
          { paddingTop: Math.max(insets.top, 12), paddingBottom: Math.max(insets.bottom, 8) },
        ]}
      >
        <View style={styles.bar}>
          <TouchableOpacity
            style={styles.iconBtn}
            onPress={onClose}
            accessibilityRole="button"
            accessibilityLabel="Close preview"
          >
            <ArrowLeft size={19} color={isDark ? '#F8FAFC' : '#0F172A'} />
          </TouchableOpacity>
          <View style={styles.titleWrap}>
            <Text style={styles.title} numberOfLines={1}>{attachment?.title || 'Document'}</Text>
            <Text style={styles.sub} numberOfLines={1}>
              {attachment ? `${attachment.courseName} · ${attachment.type}` : ''}
            </Text>
          </View>
          {downloadable ? (
            <TouchableOpacity
              style={styles.iconBtnTint}
              disabled={downloading}
              onPress={() => void handleDownload()}
              accessibilityRole="button"
              accessibilityLabel="Download and open natively"
            >
              {downloading ? (
                <ActivityIndicator size="small" color={UI.blue} />
              ) : (
                <Download size={17} color={isDark ? '#60A5FA' : '#2563EB'} />
              )}
            </TouchableOpacity>
          ) : null}
          <TouchableOpacity
            style={styles.iconBtn}
            onPress={openExternal}
            accessibilityRole="button"
            accessibilityLabel="Open externally"
          >
            <ExternalLink size={17} color={isDark ? '#60A5FA' : '#2563EB'} />
          </TouchableOpacity>
        </View>

        <View style={styles.webWrap}>
          {previewUrl ? (
            <WebView
              key={previewUrl}
              source={{ uri: previewUrl }}
              javaScriptEnabled
              domStorageEnabled
              sharedCookiesEnabled
              thirdPartyCookiesEnabled
              allowsFullscreenVideo
              setBuiltInZoomControls
              setDisplayZoomControls={false}
              onLoadStart={() => setWebLoading(true)}
              onLoadEnd={() => setWebLoading(false)}
              style={styles.webView}
            />
          ) : null}
          {webLoading ? (
            <View pointerEvents="none" style={styles.loadingOverlay}>
              <ActivityIndicator size="small" color={UI.blue} />
              <Text style={styles.loadingText}>Loading preview…</Text>
            </View>
          ) : null}
        </View>

        {downloadable && showTip ? (
          <View style={styles.tipBar}>
            <Text style={styles.tipText}>
              Private SRM doc asks login? Sign in once here, or tap Download to open in PDF viewer.
            </Text>
            <TouchableOpacity onPress={() => setShowTip(false)} hitSlop={8}>
              <X size={14} color="#64748B" />
            </TouchableOpacity>
          </View>
        ) : null}
      </View>
    </Modal>
  );
}

const styles = createStyles({
  root: { flex: 1, backgroundColor: '#FFFFFF' },
  bar: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 10, paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: '#E2E8F0', backgroundColor: '#FFFFFF' },
  iconBtn: { width: 36, height: 36, borderRadius: 11, alignItems: 'center', justifyContent: 'center' },
  iconBtnTint: { width: 36, height: 36, borderRadius: 11, backgroundColor: '#EFF6FF', alignItems: 'center', justifyContent: 'center' },
  titleWrap: { flex: 1, minWidth: 0 },
  title: { fontSize: 13.5, fontWeight: '700', color: '#0F172A' },
  sub: { fontSize: 10.5, color: '#64748B', fontWeight: '500' },
  webWrap: { flex: 1, backgroundColor: '#F8FAFC' },
  webView: { flex: 1, backgroundColor: 'transparent' },
  loadingOverlay: { position: 'absolute', top: 14, alignSelf: 'center', flexDirection: 'row', alignItems: 'center', gap: 7, backgroundColor: '#FFFFFF', paddingHorizontal: 12, paddingVertical: 7, borderRadius: 999, borderWidth: 1, borderColor: '#E2E8F0' },
  loadingText: { fontSize: 11.5, color: '#475569', fontWeight: '600' },
  tipBar: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 14, paddingVertical: 9, backgroundColor: '#F8FAFC', borderTopWidth: 1, borderTopColor: '#E2E8F0' },
  tipText: { flex: 1, fontSize: 11, color: '#475569', lineHeight: 15 },
});
