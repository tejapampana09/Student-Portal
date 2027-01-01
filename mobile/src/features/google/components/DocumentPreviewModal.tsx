import { useEffect, useMemo, useRef, useState } from 'react';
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
import { ArrowLeft, Download, ExternalLink, FileText } from '@/shared/ui/icons';
import { UI } from '@/shared/ui/theme';
import { toast } from '@/shared/ui/toast';
import { usePreferences } from '@/storage/preferences';
import type { MobileAttachment } from '../lib/classroomApi';
import {
  canNativeDownload,
  downloadAndOpenDriveDocument,
  fetchDriveFileForPreview,
  getPreviewUrl,
  saveLocalToDownloadsOrShare,
  shareLocalDocument,
  type DrivePreviewPayload,
} from '../lib/drivePreview';
import { describeGoogleError } from '../lib/googleAuth';

interface DocumentPreviewModalProps {
  attachment: MobileAttachment | null;
  onClose: () => void;
}

function formatBytes(bytes: number): string {
  if (!bytes || bytes <= 0) return '';
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function buildImageHtml(base64: string, mimeType: string, isDark: boolean): string {
  const bg = isDark ? '#0B1220' : '#0F172A';
  return `<!DOCTYPE html><html><head>
<meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=5.0" />
<style>
  html, body { margin: 0; padding: 0; background: ${bg}; min-height: 100vh; display: flex; align-items: center; justify-content: center; }
  img { max-width: 100%; height: auto; display: block; }
</style></head><body><img src="data:${mimeType};base64,${base64}" /></body></html>`;
}

function buildPdfViewerHtml(base64: string, isDark: boolean): string {
  const bg = isDark ? '#0B1220' : '#E2E8F0';
  const cardBg = isDark ? '#1E293B' : '#FFFFFF';
  const textCol = isDark ? '#E2E8F0' : '#334155';
  // Inject authenticated PDF bytes straight into pdf.js so private SRM files open with zero Google WebView login.
  return `<!DOCTYPE html><html><head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=4.0" />
<style>
  html, body { margin: 0; padding: 0; background: ${bg}; color: ${textCol}; font-family: -apple-system, Roboto, sans-serif; }
  #status { position: sticky; top: 0; z-index: 10; background: ${cardBg}; color: ${textCol}; font-size: 12px; font-weight: 600; padding: 8px 14px; text-align: center; border-bottom: 1px solid rgba(148,163,184,0.25); }
  #pages { padding: 10px 8px 28px; display: flex; flex-direction: column; gap: 10px; align-items: center; }
  canvas { width: 100% !important; height: auto !important; background: #FFFFFF; border-radius: 6px; box-shadow: 0 2px 10px rgba(15,23,42,0.12); }
</style>
<script src="https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js"></script>
</head><body>
<div id="status">Rendering PDF…</div>
<div id="pages"></div>
<script>
  (function () {
    const status = document.getElementById('status');
    const container = document.getElementById('pages');
    function fail(msg) {
      status.textContent = msg;
      if (window.ReactNativeWebView) window.ReactNativeWebView.postMessage(JSON.stringify({ type: 'error', message: msg }));
    }
    try {
      if (!window.pdfjsLib) return fail('PDF viewer engine unavailable offline.');
      pdfjsLib.GlobalWorkerOptions.workerSrc = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';
      const raw = atob(${JSON.stringify(base64)});
      const bytes = new Uint8Array(raw.length);
      for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i);
      pdfjsLib.getDocument({ data: bytes }).promise.then(async function (pdf) {
        const total = pdf.numPages;
        status.textContent = total + ' page' + (total === 1 ? '' : 's') + ' · Pinch to zoom';
        for (let p = 1; p <= total; p++) {
          const page = await pdf.getPage(p);
          const dpr = Math.min(window.devicePixelRatio || 1, 2);
          const baseVp = page.getViewport({ scale: 1 });
          const targetW = Math.max(window.innerWidth - 16, 300);
          const scale = (targetW / baseVp.width) * dpr;
          const vp = page.getViewport({ scale });
          const canvas = document.createElement('canvas');
          canvas.width = vp.width;
          canvas.height = vp.height;
          container.appendChild(canvas);
          await page.render({ canvasContext: canvas.getContext('2d'), viewport: vp }).promise;
        }
      }).catch(function (e) {
        fail('Could not render PDF: ' + (e && e.message ? e.message : 'unknown error'));
      });
    } catch (e) {
      fail('PDF error: ' + (e && e.message ? e.message : 'unknown error'));
    }
  })();
</script>
</body></html>`;
}

export function DocumentPreviewModal({ attachment, onClose }: DocumentPreviewModalProps) {
  const insets = useSafeAreaInsets();
  const { theme } = usePreferences();
  const isDark = theme === 'dark';
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [payload, setPayload] = useState<DrivePreviewPayload | null>(null);
  const [downloading, setDownloading] = useState(false);
  const reqIdRef = useRef(0);

  const isDriveDoc = attachment ? canNativeDownload(attachment) : false;
  const externalPreviewUrl = useMemo(
    () => (attachment ? getPreviewUrl(attachment) : ''),
    [attachment]
  );

  useEffect(() => {
    const id = ++reqIdRef.current;
    const timer = setTimeout(() => {
      if (!attachment || !isDriveDoc) {
        if (reqIdRef.current === id) {
          setPayload(null);
          setError(null);
          setLoading(false);
        }
        return;
      }
      setPayload(null);
      setError(null);
      setLoading(true);
      void fetchDriveFileForPreview(attachment)
        .then(res => {
          if (reqIdRef.current === id) setPayload(res);
        })
        .catch(err => {
          if (reqIdRef.current === id) setError(describeGoogleError(err));
        })
        .finally(() => {
          if (reqIdRef.current === id) setLoading(false);
        });
    }, 0);
    return () => {
      clearTimeout(timer);
      reqIdRef.current += 1;
    };
  }, [attachment, isDriveDoc]);

  const inlineHtml = useMemo(() => {
    if (!payload?.base64) return '';
    if (payload.kind === 'image') return buildImageHtml(payload.base64, payload.mimeType, isDark);
    if (payload.kind === 'pdf') return buildPdfViewerHtml(payload.base64, isDark);
    return '';
  }, [payload, isDark]);

  const openExternal = () => {
    if (!attachment?.url) return;
    Linking.openURL(attachment.url).catch(() => toast.error('Could not open document externally.'));
  };

  const handleSaveToDownloads = async () => {
    if (!attachment || downloading) return;
    setDownloading(true);
    try {
      if (payload?.uri) {
        const res = await saveLocalToDownloadsOrShare(payload.uri, payload.mimeType, payload.fileName);
        if (res.savedDirectly) toast.success(`Saved to ${res.location}`);
      } else {
        const res = await downloadAndOpenDriveDocument(attachment);
        toast.success(res.savedDirectly ? `Saved to ${res.location}` : `Opened ${res.fileName}`);
      }
    } catch (err) {
      toast.error(describeGoogleError(err));
    } finally {
      setDownloading(false);
    }
  };

  const handleOpenNative = async () => {
    if (!payload?.uri || downloading) return;
    setDownloading(true);
    try {
      await shareLocalDocument(payload.uri, payload.mimeType, payload.fileName);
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
            <Text style={styles.title} numberOfLines={1}>{payload?.fileName || attachment?.title || 'Document'}</Text>
            <Text style={styles.sub} numberOfLines={1}>
              {attachment ? `${attachment.courseName}${payload?.sizeBytes ? ` · ${formatBytes(payload.sizeBytes)}` : ` · ${attachment.type}`}` : ''}
            </Text>
          </View>
          {isDriveDoc ? (
            <TouchableOpacity
              style={styles.iconBtnTint}
              disabled={downloading || loading}
              onPress={() => void handleSaveToDownloads()}
              accessibilityRole="button"
              accessibilityLabel="Save to Downloads folder"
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
          {isDriveDoc ? (
            loading ? (
              <View style={styles.centerBox}>
                <ActivityIndicator size="large" color={UI.blue} />
                <Text style={styles.centerTitle}>Loading securely from Drive…</Text>
                <Text style={styles.centerSub}>No extra sign-in required</Text>
              </View>
            ) : error ? (
              <View style={styles.centerBox}>
                <FileText size={32} color="#94A3B8" />
                <Text style={styles.centerTitle}>Could not preview inside app</Text>
                <Text style={styles.centerSub}>{error}</Text>
                <TouchableOpacity style={styles.primaryBtn} onPress={openExternal}>
                  <ExternalLink size={15} color="#FFFFFF" />
                  <Text style={styles.primaryBtnText}>Open in Google Drive</Text>
                </TouchableOpacity>
              </View>
            ) : payload && inlineHtml ? (
              <WebView
                key={`${payload.uri}-${isDark ? 'd' : 'l'}`}
                source={{ html: inlineHtml, baseUrl: 'https://cdnjs.cloudflare.com/' }}
                originWhitelist={['*']}
                javaScriptEnabled
                domStorageEnabled={false}
                setBuiltInZoomControls
                setDisplayZoomControls={false}
                onMessage={ev => {
                  try {
                    const data = JSON.parse(ev.nativeEvent.data) as { type?: string; message?: string };
                    if (data.type === 'error' && data.message) setError(data.message);
                  } catch {
                    // Ignore non-JSON messages.
                  }
                }}
                style={styles.webView}
              />
            ) : payload?.kind === 'other' ? (
              <View style={styles.centerBox}>
                <FileText size={34} color={UI.blue} />
                <Text style={styles.centerTitle}>{payload.fileName}</Text>
                <Text style={styles.centerSub}>
                  {formatBytes(payload.sizeBytes) ? `${formatBytes(payload.sizeBytes)} · ` : ''}Save directly to Downloads/Student Portal or open in your phone’s viewer (PPT / Word / Video).
                </Text>
                <TouchableOpacity style={styles.primaryBtn} disabled={downloading} onPress={() => void handleSaveToDownloads()}>
                  <Download size={15} color="#FFFFFF" />
                  <Text style={styles.primaryBtnText}>Save to Downloads</Text>
                </TouchableOpacity>
                <TouchableOpacity style={styles.secondaryBtn} disabled={downloading} onPress={() => void handleOpenNative()}>
                  <ExternalLink size={15} color={UI.blue} />
                  <Text style={styles.secondaryBtnText}>Open in Native Viewer</Text>
                </TouchableOpacity>
              </View>
            ) : null
          ) : externalPreviewUrl ? (
            <WebView
              key={externalPreviewUrl}
              source={{ uri: externalPreviewUrl }}
              javaScriptEnabled
              domStorageEnabled
              sharedCookiesEnabled
              thirdPartyCookiesEnabled
              allowsFullscreenVideo
              setBuiltInZoomControls
              setDisplayZoomControls={false}
              style={styles.webView}
            />
          ) : null}
        </View>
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
  centerBox: { flex: 1, paddingHorizontal: 28, alignItems: 'center', justifyContent: 'center', gap: 10 },
  centerTitle: { fontSize: 15.5, fontWeight: '700', color: '#0F172A', textAlign: 'center' },
  centerSub: { fontSize: 12.5, color: '#64748B', textAlign: 'center', lineHeight: 18 },
  primaryBtn: { marginTop: 6, height: 44, paddingHorizontal: 20, borderRadius: 13, backgroundColor: '#2563EB', flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  primaryBtnText: { fontSize: 13, fontWeight: '700', color: '#FFFFFF' },
  secondaryBtn: { height: 42, paddingHorizontal: 18, borderRadius: 13, backgroundColor: '#EFF6FF', borderWidth: 1, borderColor: '#BFDBFE', flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  secondaryBtnText: { fontSize: 12.5, fontWeight: '600', color: '#2563EB' },
});
