import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Linking,
  Modal,
  ScrollView,
  TouchableOpacity,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { WebView } from 'react-native-webview';
import { useRecord } from '@/records/records';
import { createStyles } from '@/shared/lib/scale';
import { Text, TextInput } from '@/shared/ui/Text';
import {
  ArrowLeft,
  ChevronDown,
  ChevronUp,
  Download,
  ExternalLink,
  FileText,
  Search,
  Share2,
  Star,
  X,
} from '@/shared/ui/icons';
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
import { getPdfState, savePdfPage, togglePdfBookmark } from '../lib/pdfState';

interface DocumentPreviewModalProps {
  attachment: MobileAttachment | null;
  onClose: () => void;
  loadPayload?: (attachment: MobileAttachment) => Promise<DrivePreviewPayload>;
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

function buildPdfViewerHtml(
  base64: string,
  isDark: boolean,
  initialPage: number,
  registerNo: string
): string {
  const bg = isDark ? '#0B1220' : '#E2E8F0';
  const cardBg = isDark ? '#1E293B' : '#FFFFFF';
  const textCol = isDark ? '#E2E8F0' : '#334155';
  return `<!DOCTYPE html><html><head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=4.0" />
<style>
  html, body { margin: 0; padding: 0; background: ${bg}; color: ${textCol}; font-family: -apple-system, Roboto, sans-serif; }
  #status { position: sticky; top: 0; z-index: 10; background: ${cardBg}; color: ${textCol}; font-size: 12px; font-weight: 600; padding: 7px 12px; text-align: center; border-bottom: 1px solid rgba(148,163,184,0.25); }
  #pages { padding: 10px 8px 36px; display: flex; flex-direction: column; gap: 12px; align-items: center; }
  .page-wrap { position: relative; width: 100%; border-radius: 6px; overflow: hidden; box-shadow: 0 2px 10px rgba(15,23,42,0.12); background: #FFFFFF; border: 2px solid transparent; box-sizing: border-box; }
  .page-wrap.match-hit { border-color: #F59E0B; box-shadow: 0 0 0 2px rgba(245,158,11,0.35); }
  .page-wrap.active-hit { border-color: #2563EB; box-shadow: 0 0 0 3px rgba(37,99,235,0.35); }
  .page-tag { position: absolute; right: 6px; bottom: 6px; background: rgba(15,23,42,0.62); color: #FFFFFF; font-size: 10px; font-weight: 700; padding: 2px 6px; border-radius: 6px; pointer-events: none; }
  canvas { width: 100% !important; height: auto !important; display: block; background: #FFFFFF; }
</style>
<script src="https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js"></script>
</head><body>
<div id="status">Rendering PDF…</div>
<div id="pages"></div>
<script>
  (function () {
    const status = document.getElementById('status');
    const container = document.getElementById('pages');
    const pageTexts = {};
    const pageWraps = {};
    let totalPages = 0;
    let searchHits = [];
    let searchIdx = 0;
    const post = function(obj) {
      if (window.ReactNativeWebView) window.ReactNativeWebView.postMessage(JSON.stringify(obj));
    };
    const fail = function(msg) {
      status.textContent = msg;
      post({ type: 'error', message: msg });
    };
    const jumpTo = function(pageNum) {
      const el = pageWraps[pageNum];
      if (!el) return;
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
      post({ type: 'page', page: pageNum, total: totalPages });
    };
    const clearHighlights = function() {
      Object.values(pageWraps).forEach(function(el) {
        el.classList.remove('match-hit');
        el.classList.remove('active-hit');
      });
    };
    window.__portalJump = jumpTo;
    window.__portalSearch = function(query) {
      clearHighlights();
      searchHits = [];
      searchIdx = 0;
      const q = (query || '').trim().toLowerCase();
      if (!q) {
        post({ type: 'search', count: 0, index: 0, page: 0 });
        return;
      }
      for (let p = 1; p <= totalPages; p++) {
        const txt = pageTexts[p] || '';
        if (txt.indexOf(q) >= 0) {
          searchHits.push(p);
          if (pageWraps[p]) pageWraps[p].classList.add('match-hit');
        }
      }
      if (searchHits.length > 0) {
        const target = searchHits[0];
        if (pageWraps[target]) pageWraps[target].classList.add('active-hit');
        jumpTo(target);
        post({ type: 'search', count: searchHits.length, index: 1, page: target });
      } else {
        post({ type: 'search', count: 0, index: 0, page: 0 });
      }
    };
    window.__portalSearchStep = function(delta) {
      if (!searchHits.length) return;
      const prev = searchHits[searchIdx];
      if (pageWraps[prev]) pageWraps[prev].classList.remove('active-hit');
      searchIdx = (searchIdx + delta + searchHits.length) % searchHits.length;
      const next = searchHits[searchIdx];
      if (pageWraps[next]) pageWraps[next].classList.add('active-hit');
      jumpTo(next);
      post({ type: 'search', count: searchHits.length, index: searchIdx + 1, page: next });
    };
    try {
      if (!window.pdfjsLib) return fail('PDF viewer engine unavailable offline.');
      pdfjsLib.GlobalWorkerOptions.workerSrc = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';
      const raw = atob(${JSON.stringify(base64)});
      const bytes = new Uint8Array(raw.length);
      for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i);
      const rollNeedle = (${JSON.stringify(registerNo || '')} || '').trim().toLowerCase();
      const targetStart = Math.max(1, ${Number(initialPage) || 1});
      pdfjsLib.getDocument({ data: bytes }).promise.then(async function (pdf) {
        totalPages = pdf.numPages;
        status.textContent = totalPages + ' page' + (totalPages === 1 ? '' : 's') + ' · Pinch to zoom';
        post({ type: 'meta', total: totalPages });
        const observer = ('IntersectionObserver' in window)
          ? new IntersectionObserver(function(entries) {
              let best = null;
              entries.forEach(function(e) {
                if (e.isIntersecting && (!best || e.intersectionRatio > best.intersectionRatio)) best = e;
              });
              if (best) {
                const pNum = Number(best.target.getAttribute('data-page')) || 1;
                post({ type: 'page', page: pNum, total: totalPages });
              }
            }, { threshold: [0.25, 0.5, 0.75] })
          : null;
        const rollPages = [];
        for (let p = 1; p <= totalPages; p++) {
          const page = await pdf.getPage(p);
          const dpr = Math.max(window.devicePixelRatio || 2, 2.5);
          const baseVp = page.getViewport({ scale: 1 });
          const cssW = Math.max(window.innerWidth - 16, 320);
          // Match scanned A4 question-paper resolution (~1985px wide) so pinch-zoom stays razor sharp.
          const rawTargetPx = Math.max(Math.round(cssW * dpr), 1850);
          const targetPx = Math.min(rawTargetPx, 2100);
          let scale = targetPx / baseVp.width;
          if (baseVp.height * scale > 3200) scale = 3200 / baseVp.height;
          const vp = page.getViewport({ scale });
          const wrap = document.createElement('div');
          wrap.className = 'page-wrap';
          wrap.setAttribute('data-page', String(p));
          const canvas = document.createElement('canvas');
          canvas.width = Math.round(vp.width);
          canvas.height = Math.round(vp.height);
          canvas.style.aspectRatio = vp.width + ' / ' + vp.height;
          const tag = document.createElement('div');
          tag.className = 'page-tag';
          tag.textContent = 'p.' + p;
          wrap.appendChild(canvas);
          wrap.appendChild(tag);
          container.appendChild(wrap);
          pageWraps[p] = wrap;
          if (observer) observer.observe(wrap);
          const ctx = canvas.getContext('2d', { alpha: false });
          if (ctx) {
            ctx.fillStyle = '#FFFFFF';
            ctx.fillRect(0, 0, canvas.width, canvas.height);
            ctx.imageSmoothingEnabled = true;
            ctx.imageSmoothingQuality = 'high';
            await page.render({ canvasContext: ctx, viewport: vp, intent: 'display' }).promise;
          }
          try {
            const tc = await page.getTextContent();
            const joined = tc.items.map(function(it) { return it.str || ''; }).join(' ').toLowerCase();
            pageTexts[p] = joined;
            if (rollNeedle.length >= 5 && joined.replace(/\\s+/g, '').indexOf(rollNeedle.replace(/\\s+/g, '')) >= 0) {
              rollPages.push(p);
              wrap.classList.add('match-hit');
            }
          } catch (_e) {
            pageTexts[p] = '';
          }
          if (p === targetStart && targetStart > 1) {
            setTimeout(function() { jumpTo(targetStart); }, 80);
          }
        }
        status.textContent = totalPages + ' page' + (totalPages === 1 ? '' : 's') + ' · HD · Pinch to zoom';
        if (rollPages.length > 0) {
          post({ type: 'rollFound', pages: rollPages, needle: ${JSON.stringify(registerNo || '')} });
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

export function DocumentPreviewModal({ attachment, onClose, loadPayload }: DocumentPreviewModalProps) {
  const insets = useSafeAreaInsets();
  const { theme } = usePreferences();
  const profile = useRecord('profile');
  const isDark = theme === 'dark';
  const webViewRef = useRef<{ injectJavaScript: (script: string) => void } | null>(null);
  const loadPayloadRef = useRef(loadPayload);
  useEffect(() => {
    loadPayloadRef.current = loadPayload;
  });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [payload, setPayload] = useState<DrivePreviewPayload | null>(null);
  const [downloading, setDownloading] = useState(false);

  const [currentPage, setCurrentPage] = useState(1);
  const [totalPages, setTotalPages] = useState(0);
  const [initialPage, setInitialPage] = useState(1);
  const [bookmarks, setBookmarks] = useState<number[]>([]);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchText, setSearchText] = useState('');
  const [searchMeta, setSearchMeta] = useState<{ count: number; index: number }>({ count: 0, index: 0 });
  const [rollPages, setRollPages] = useState<number[]>([]);
  const reqIdRef = useRef(0);

  const docKey = attachment?.id || attachment?.url || '';
  const registerNo = profile.value?.registerNo ?? '';
  const hasCustomLoader = !!loadPayload;
  const isDriveDoc = hasCustomLoader || (attachment ? canNativeDownload(attachment) : false);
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
          setRollPages([]);
          setSearchOpen(false);
          setSearchText('');
          setSearchMeta({ count: 0, index: 0 });
        }
        return;
      }
      const saved = getPdfState(docKey);
      setInitialPage(saved.page);
      setCurrentPage(saved.page);
      setBookmarks(saved.bookmarks);
      setTotalPages(0);
      setRollPages([]);
      setSearchOpen(false);
      setSearchText('');
      setSearchMeta({ count: 0, index: 0 });
      setPayload(null);
      setError(null);
      setLoading(true);
      const loader = hasCustomLoader && loadPayloadRef.current
        ? loadPayloadRef.current(attachment)
        : fetchDriveFileForPreview(attachment);
      void loader
        .then(res => {
          if (reqIdRef.current === id) setPayload(res);
        })
        .catch(err => {
          if (reqIdRef.current === id) {
            setError(hasCustomLoader && err instanceof Error ? err.message : describeGoogleError(err));
          }
        })
        .finally(() => {
          if (reqIdRef.current === id) setLoading(false);
        });
    }, 0);
    return () => {
      clearTimeout(timer);
      reqIdRef.current += 1;
    };
  }, [attachment, docKey, isDriveDoc, hasCustomLoader]);

  const inlineHtml = useMemo(() => {
    if (!payload?.base64) return '';
    if (payload.kind === 'image') return buildImageHtml(payload.base64, payload.mimeType, isDark);
    if (payload.kind === 'pdf') return buildPdfViewerHtml(payload.base64, isDark, initialPage, registerNo);
    return '';
  }, [payload, isDark, initialPage, registerNo]);

  const isPdf = payload?.kind === 'pdf';
  const isBookmarked = bookmarks.includes(currentPage);

  const jumpToPage = (pageNum: number) => {
    webViewRef.current?.injectJavaScript(`window.__portalJump && window.__portalJump(${pageNum}); true;`);
  };

  const runPdfSearch = (query: string) => {
    setSearchText(query);
    webViewRef.current?.injectJavaScript(`window.__portalSearch && window.__portalSearch(${JSON.stringify(query)}); true;`);
  };

  const stepSearch = (delta: number) => {
    webViewRef.current?.injectJavaScript(`window.__portalSearchStep && window.__portalSearchStep(${delta}); true;`);
  };

  const handleToggleBookmark = () => {
    if (!docKey || !isPdf) return;
    const next = togglePdfBookmark(docKey, currentPage);
    setBookmarks(next);
    toast.info(next.includes(currentPage) ? `Bookmarked page ${currentPage}` : `Removed bookmark p.${currentPage}`);
  };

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
      } else if (hasCustomLoader && loadPayloadRef.current) {
        const loaded = await loadPayloadRef.current(attachment);
        const res = await saveLocalToDownloadsOrShare(loaded.uri, loaded.mimeType, loaded.fileName);
        if (res.savedDirectly) toast.success(`Saved to ${res.location}`);
      } else {
        const res = await downloadAndOpenDriveDocument(attachment);
        toast.success(res.savedDirectly ? `Saved to ${res.location}` : `Opened ${res.fileName}`);
      }
    } catch (err) {
      toast.error(hasCustomLoader && err instanceof Error ? err.message : describeGoogleError(err));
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
              {isPdf && totalPages > 0
                ? `Page ${currentPage}/${totalPages}${payload?.sizeBytes ? ` · ${formatBytes(payload.sizeBytes)}` : ''}`
                : attachment ? `${attachment.courseName}${payload?.sizeBytes ? ` · ${formatBytes(payload.sizeBytes)}` : ` · ${attachment.type}`}` : ''}
            </Text>
          </View>
          {isPdf ? (
            <>
              <TouchableOpacity
                style={[styles.iconBtn, searchOpen && styles.iconBtnTint]}
                onPress={() => {
                  const next = !searchOpen;
                  setSearchOpen(next);
                  if (!next) runPdfSearch('');
                }}
                accessibilityRole="button"
                accessibilityLabel="Search inside PDF"
              >
                <Search size={17} color={isDark ? '#60A5FA' : '#2563EB'} />
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.iconBtn}
                onPress={handleToggleBookmark}
                accessibilityRole="button"
                accessibilityLabel="Bookmark current page"
              >
                <Star
                  size={17}
                  color={isBookmarked ? '#D97706' : isDark ? '#CBD5E1' : '#475569'}
                  fill={isBookmarked ? '#F59E0B' : 'transparent'}
                />
              </TouchableOpacity>
            </>
          ) : null}
          {payload?.uri ? (
            <TouchableOpacity
              style={styles.iconBtn}
              disabled={downloading}
              onPress={() => void handleOpenNative()}
              accessibilityRole="button"
              accessibilityLabel="Open in PDF app or share"
            >
              <Share2 size={17} color={isDark ? '#60A5FA' : '#2563EB'} />
            </TouchableOpacity>
          ) : null}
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

        {isPdf && searchOpen ? (
          <View style={styles.searchRow}>
            <TextInput
              value={searchText}
              onChangeText={runPdfSearch}
              placeholder="Find text in PDF…"
              placeholderTextColor="#94A3B8"
              style={styles.searchInput}
              autoFocus
              returnKeyType="search"
              onSubmitEditing={() => stepSearch(1)}
            />
            {searchMeta.count > 0 ? (
              <Text style={styles.matchCount}>{searchMeta.index}/{searchMeta.count}</Text>
            ) : searchText.trim() ? (
              <Text style={styles.matchCount}>0</Text>
            ) : null}
            <TouchableOpacity onPress={() => stepSearch(-1)} hitSlop={6} disabled={!searchMeta.count}>
              <ChevronUp size={18} color={searchMeta.count ? '#2563EB' : '#CBD5E1'} />
            </TouchableOpacity>
            <TouchableOpacity onPress={() => stepSearch(1)} hitSlop={6} disabled={!searchMeta.count}>
              <ChevronDown size={18} color={searchMeta.count ? '#2563EB' : '#CBD5E1'} />
            </TouchableOpacity>
            <TouchableOpacity onPress={() => { setSearchOpen(false); runPdfSearch(''); }} hitSlop={6}>
              <X size={16} color="#64748B" />
            </TouchableOpacity>
          </View>
        ) : null}

        {isPdf && (rollPages.length > 0 || bookmarks.length > 0) ? (
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            style={styles.chipStrip}
            contentContainerStyle={styles.chipStripInner}
          >
            {rollPages.length > 0 ? (
              <TouchableOpacity
                style={styles.rollChip}
                onPress={() => jumpToPage(rollPages[0])}
              >
                <Text style={styles.rollChipText}>
                  Found {registerNo} on p.{rollPages.slice(0, 3).join(', ')} · Jump
                </Text>
              </TouchableOpacity>
            ) : null}
            {bookmarks.map(p => (
              <TouchableOpacity
                key={p}
                style={[styles.bmChip, p === currentPage && styles.bmChipActive]}
                onPress={() => jumpToPage(p)}
              >
                <Star size={11} color="#D97706" fill="#F59E0B" />
                <Text style={styles.bmChipText}>p.{p}</Text>
              </TouchableOpacity>
            ))}
          </ScrollView>
        ) : null}

        <View style={styles.webWrap}>
          {isDriveDoc ? (
            loading ? (
              <View style={styles.centerBox}>
                <ActivityIndicator size="large" color={UI.blue} />
                <Text style={styles.centerTitle}>{hasCustomLoader ? 'Loading PDF…' : 'Loading securely from Drive…'}</Text>
                <Text style={styles.centerSub}>{hasCustomLoader ? 'Saved offline after first open' : 'No extra sign-in required'}</Text>
              </View>
            ) : error ? (
              <View style={styles.centerBox}>
                <FileText size={32} color="#94A3B8" />
                <Text style={styles.centerTitle}>Could not preview inside app</Text>
                <Text style={styles.centerSub}>{error}</Text>
                <TouchableOpacity style={styles.primaryBtn} onPress={openExternal}>
                  <ExternalLink size={15} color="#FFFFFF" />
                  <Text style={styles.primaryBtnText}>{hasCustomLoader ? 'Open in Browser' : 'Open in Google Drive'}</Text>
                </TouchableOpacity>
              </View>
            ) : payload && inlineHtml ? (
              <WebView
                ref={webViewRef as never}
                key={`${payload.uri}-${isDark ? 'd' : 'l'}`}
                source={{ html: inlineHtml, baseUrl: 'https://cdnjs.cloudflare.com/' }}
                originWhitelist={['*']}
                javaScriptEnabled
                domStorageEnabled={false}
                setBuiltInZoomControls
                setDisplayZoomControls={false}
                onMessage={(ev: { nativeEvent: { data: string } }) => {
                  try {
                    const data = JSON.parse(ev.nativeEvent.data) as {
                      type?: string;
                      message?: string;
                      page?: number;
                      total?: number;
                      count?: number;
                      index?: number;
                      pages?: number[];
                    };
                    if (data.type === 'error' && data.message) setError(data.message);
                    if (data.type === 'meta' && data.total) setTotalPages(data.total);
                    if (data.type === 'page' && data.page) {
                      setCurrentPage(data.page);
                      if (data.total) setTotalPages(data.total);
                      if (docKey) savePdfPage(docKey, data.page);
                    }
                    if (data.type === 'search') {
                      setSearchMeta({ count: data.count ?? 0, index: data.index ?? 0 });
                    }
                    if (data.type === 'rollFound' && Array.isArray(data.pages) && data.pages.length) {
                      setRollPages(data.pages);
                      toast.success(`Found ${registerNo} on page ${data.pages[0]}!`);
                      jumpToPage(data.pages[0]);
                    }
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
  bar: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 8, paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: '#E2E8F0', backgroundColor: '#FFFFFF' },
  iconBtn: { width: 34, height: 34, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  iconBtnTint: { width: 34, height: 34, borderRadius: 10, backgroundColor: '#EFF6FF', alignItems: 'center', justifyContent: 'center' },
  titleWrap: { flex: 1, minWidth: 0, paddingHorizontal: 2 },
  title: { fontSize: 13, fontWeight: '700', color: '#0F172A' },
  sub: { fontSize: 10.5, color: '#64748B', fontWeight: '500' },
  searchRow: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 12, paddingVertical: 7, backgroundColor: '#F8FAFC', borderBottomWidth: 1, borderBottomColor: '#E2E8F0' },
  searchInput: { flex: 1, height: 34, borderRadius: 10, backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#CBD5E1', paddingHorizontal: 10, fontSize: 12.5, color: '#0F172A', paddingVertical: 0 },
  matchCount: { fontSize: 11.5, fontWeight: '700', color: '#2563EB', fontFamily: 'monospace' },
  chipStrip: { maxHeight: 40, flexGrow: 0, borderBottomWidth: 1, borderBottomColor: '#E2E8F0', backgroundColor: '#F8FAFC' },
  chipStripInner: { paddingHorizontal: 10, paddingVertical: 6, gap: 7, alignItems: 'center' },
  rollChip: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999, backgroundColor: '#FEF3C7', borderWidth: 1, borderColor: '#FDE68A' },
  rollChipText: { fontSize: 11, fontWeight: '700', color: '#92400E' },
  bmChip: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 9, paddingVertical: 4, borderRadius: 999, backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#E2E8F0' },
  bmChipActive: { borderColor: '#F59E0B', backgroundColor: '#FFFBEB' },
  bmChipText: { fontSize: 11, fontWeight: '700', color: '#334155' },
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
