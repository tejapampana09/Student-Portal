import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Linking,
  Modal,
  RefreshControl,
  ScrollView,
  TouchableOpacity,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Directory, File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { WebView } from 'react-native-webview';
import { useRecord } from '@/records/records';
import { saveFileToDownloads } from '@/shared/lib/quickTools';
import { createStyles } from '@/shared/lib/scale';
import { Text, TextInput } from '@/shared/ui/Text';
import {
  ArrowLeft,
  Download,
  ExternalLink,
  FileText,
  ImageIcon,
  Inbox,
  Mail,
  Paperclip,
  RefreshCw,
  Search,
  Unlink,
  X,
} from '@/shared/ui/icons';
import { UI, useChromePadding } from '@/shared/ui/theme';
import { toast } from '@/shared/ui/toast';
import { usePreferences } from '@/storage/preferences';
import {
  buildEmailHtmlDocument,
  fetchAttachmentBase64,
  fetchGmailMessageDetail,
  fetchGmailMessages,
  fetchGmailMessagesDelta,
  formatFileSize,
  type MobileEmailAttachment,
  type MobileEmailDetail,
  type MobileEmailItem,
} from '../lib/gmailApi';
import {
  connectGoogleWithScopes,
  describeGoogleError,
  disconnectGoogleAccount,
  getConnectedGoogleProfile,
  GMAIL_SCOPES,
  hasGoogleScopes,
} from '../lib/googleAuth';
import {
  clearGoogleCaches,
  formatSyncAge,
  loadGmailBodyCache,
  loadGmailCache,
  saveGmailBodyCache,
  saveGmailCache,
} from '../lib/googleCache';

type MailFilter = 'all' | 'important' | 'unread';

const AVATAR_PALETTE = ['#2563EB', '#7C3AED', '#059669', '#D97706', '#DC2626', '#0891B2'];
const EMAIL_BASE_URL = 'https://mail.google.com/';
const MAIL_AUTO_SYNC_TTL_MS = 5 * 60 * 1000;

function avatarColor(seed: string): string {
  let hash = 0;
  for (let i = 0; i < seed.length; i += 1) hash = (hash * 31 + seed.charCodeAt(i)) | 0;
  return AVATAR_PALETTE[Math.abs(hash) % AVATAR_PALETTE.length];
}

function initialsOf(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return 'M';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

function safeFileName(name: string): string {
  const cleaned = name.replace(/[^a-zA-Z0-9._-]/g, '_');
  return cleaned.length > 0 ? cleaned : 'attachment';
}

function base64ToBytes(b64: string): Uint8Array {
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i += 1) {
    out[i] = bin.charCodeAt(i);
  }
  return out;
}

export function GmailScreen() {
  const chrome = useChromePadding();
  const insets = useSafeAreaInsets();
  const { theme } = usePreferences();
  const profile = useRecord('profile');
  const isDark = theme === 'dark';

  const initialEmail = getConnectedGoogleProfile()?.email ?? '';
  const initialCache = loadGmailCache(initialEmail);

  const [emailAddr, setEmailAddr] = useState(initialEmail);
  const [connected, setConnected] = useState(() => hasGoogleScopes(GMAIL_SCOPES));
  const [connecting, setConnecting] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [messages, setMessages] = useState<MobileEmailItem[]>(() => initialCache?.messages ?? []);
  const [lastSyncedAt, setLastSyncedAt] = useState<number>(() => initialCache?.syncedAt ?? 0);
  const [filter, setFilter] = useState<MailFilter>('all');
  const [search, setSearch] = useState('');
  const [selected, setSelected] = useState<MobileEmailItem | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detail, setDetail] = useState<MobileEmailDetail | null>(null);
  const [downloadingId, setDownloadingId] = useState<string | null>(null);

  const loadInbox = useCallback(async (forceFull = false, isUserRefresh = false) => {
    const activeEmail = getConnectedGoogleProfile()?.email ?? '';
    const cached = loadGmailCache(activeEmail);
    if (!forceFull && !isUserRefresh && cached?.messages.length && Date.now() - cached.syncedAt < MAIL_AUTO_SYNC_TTL_MS) {
      setMessages(cached.messages);
      setLastSyncedAt(cached.syncedAt);
      return;
    }

    setLoading(true);
    setError(null);
    try {
      let nextItems: MobileEmailItem[];
      let addedCount = 0;
      if (!forceFull && cached?.messages.length) {
        const delta = await fetchGmailMessagesDelta(cached.messages, 'in:inbox', 30);
        nextItems = delta.messages;
        addedCount = delta.addedCount;
      } else {
        nextItems = await fetchGmailMessages('in:inbox', 30);
      }
      const now = Date.now();
      setMessages(nextItems);
      setLastSyncedAt(now);
      if (activeEmail) {
        await saveGmailCache(activeEmail, nextItems, now);
      }
      if (isUserRefresh) {
        toast.success(
          !forceFull && cached?.messages.length
            ? addedCount > 0 ? `${addedCount} new email${addedCount === 1 ? '' : 's'} synced` : 'Inbox is up to date'
            : `Synced ${nextItems.length} emails`
        );
      }
    } catch (err) {
      const msg = describeGoogleError(err);
      setError(msg);
      if (isUserRefresh) toast.error(msg);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!connected) return;
    const id = setTimeout(() => {
      void loadInbox(false, false);
    }, 0);
    return () => clearTimeout(id);
  }, [connected, loadInbox]);

  const handleConnect = async () => {
    setConnecting(true);
    setError(null);
    try {
      const profile = await connectGoogleWithScopes(GMAIL_SCOPES);
      if (!profile) return;
      setEmailAddr(profile.email);
      const cached = loadGmailCache(profile.email);
      if (cached) {
        setMessages(cached.messages);
        setLastSyncedAt(cached.syncedAt);
      }
      setConnected(true);
      toast.success(`Connected ${profile.email}`);
    } catch (err) {
      const msg = describeGoogleError(err);
      setError(msg);
      toast.error(msg);
    } finally {
      setConnecting(false);
    }
  };

  const handleDisconnect = async () => {
    try {
      if (emailAddr) clearGoogleCaches(emailAddr);
      await disconnectGoogleAccount();
      setConnected(false);
      setEmailAddr('');
      setMessages([]);
      setLastSyncedAt(0);
      setSelected(null);
      setDetail(null);
      toast.info('Google account disconnected.');
    } catch (err) {
      toast.error(describeGoogleError(err));
    }
  };

  const openEmail = async (item: MobileEmailItem) => {
    setSelected(item);
    const activeEmail = emailAddr || getConnectedGoogleProfile()?.email || '';
    const cachedBody = loadGmailBodyCache(activeEmail, item.id);
    if (cachedBody) {
      setDetail(cachedBody);
      setDetailLoading(false);
      return;
    }
    setDetail(null);
    setDetailLoading(true);
    try {
      const full = await fetchGmailMessageDetail(item.id);
      setDetail(full);
      if (activeEmail) {
        await saveGmailBodyCache(activeEmail, item.id, full);
      }
    } catch {
      setDetail({
        html: '',
        plain: item.snippet || 'Could not load full email body.',
        inlineImages: [],
        attachments: [],
      });
    } finally {
      setDetailLoading(false);
    }
  };

  const openAttachment = async (att: MobileEmailAttachment) => {
    if (!selected || downloadingId) return;
    setDownloadingId(att.id);
    try {
      const b64 = await fetchAttachmentBase64(selected.id, att);
      const dir = new Directory(Paths.cache, 'student-portal', 'mail-attachments');
      dir.create({ intermediates: true, idempotent: true });
      const file = new File(dir, safeFileName(att.filename));
      await file.write(base64ToBytes(b64));
      const saved = await saveFileToDownloads(file.uri, att.filename, att.mimeType || 'application/octet-stream');
      if (saved) {
        toast.success(`Saved to ${saved.location}`);
        return;
      }
      const canShare = await Sharing.isAvailableAsync();
      if (!canShare) {
        toast.info(`Saved ${att.filename} to cache`);
        return;
      }
      await Sharing.shareAsync(file.uri, {
        mimeType: att.mimeType || undefined,
        dialogTitle: att.filename,
      });
    } catch (err) {
      toast.error(describeGoogleError(err));
    } finally {
      setDownloadingId(null);
    }
  };

  const emailHtml = useMemo(() => {
    if (!detail) return '';
    return buildEmailHtmlDocument(detail, isDark, profile.value?.registerNo ?? '');
  }, [detail, isDark, profile.value?.registerNo]);

  const handleWebViewRequest = useCallback((req: { url?: string }) => {
    const url = req.url || '';
    if (!url || url === 'about:blank' || url.startsWith('data:') || url === EMAIL_BASE_URL) {
      return true;
    }
    if (/^(https?:|mailto:|tel:)/i.test(url)) {
      Linking.openURL(url).catch(() => toast.error('Could not open link.'));
      return false;
    }
    return false;
  }, []);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return messages.filter(item => {
      if (filter === 'important' && !item.isImportant) return false;
      if (filter === 'unread' && !item.unread) return false;
      if (!q) return true;
      return (
        item.subject.toLowerCase().includes(q) ||
        item.from.toLowerCase().includes(q) ||
        item.snippet.toLowerCase().includes(q)
      );
    });
  }, [messages, filter, search]);

  const counts = useMemo(() => ({
    all: messages.length,
    important: messages.filter(m => m.isImportant).length,
    unread: messages.filter(m => m.unread).length,
  }), [messages]);

  const openInGmail = (item?: MobileEmailItem) => {
    const url = item
      ? `https://mail.google.com/mail/u/0/#search/${encodeURIComponent(item.subject)}`
      : 'https://mail.google.com';
    Linking.openURL(url).catch(() => toast.error('Could not open Gmail.'));
  };

  return (
    <>
      <ScrollView
        contentContainerStyle={[styles.content, chrome]}
        keyboardShouldPersistTaps="handled"
        refreshControl={
          <RefreshControl
            refreshing={loading && messages.length > 0}
            onRefresh={() => void loadInbox(true, true)}
            colors={[UI.blue]}
            progressViewOffset={chrome.paddingTop - 10}
          />
        }
      >
        <View style={styles.headerRow}>
          <View style={styles.headerText}>
            <Text style={styles.title}>Student Mail</Text>
            <Text style={styles.subtitle} numberOfLines={1}>
              {connected && emailAddr
                ? `${emailAddr}${lastSyncedAt ? ` · Synced ${formatSyncAge(lastSyncedAt)}` : ''}`
                : 'Circulars, exams & placement alerts'}
            </Text>
          </View>
          {connected ? (
            <View style={styles.headerActions}>
              <TouchableOpacity
                style={styles.iconBtn}
                onPress={() => void loadInbox(false, true)}
                disabled={loading}
                accessibilityRole="button"
                accessibilityLabel="Sync mail"
              >
                <RefreshCw size={16} color={isDark ? '#60A5FA' : '#2563EB'} />
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.iconBtnDanger}
                onPress={() => void handleDisconnect()}
                accessibilityRole="button"
                accessibilityLabel="Disconnect Google"
              >
                <Unlink size={16} color="#DC2626" />
              </TouchableOpacity>
            </View>
          ) : null}
        </View>

        {!connected ? (
          <View style={styles.emptyCard}>
            <View style={styles.emptyIcon}>
              <Mail size={28} color="#2563EB" />
            </View>
            <Text style={styles.emptyTitle}>Connect Student Gmail</Text>
            <Text style={styles.emptyBody}>
              Read official SRMAP circulars, inline posters, exam notices, and placement mails right inside Student Portal.
            </Text>
            <TouchableOpacity
              style={[styles.primaryBtn, connecting && { opacity: 0.7 }]}
              activeOpacity={0.82}
              onPress={() => void handleConnect()}
              disabled={connecting}
              accessibilityRole="button"
            >
              {connecting ? (
                <ActivityIndicator color="#FFFFFF" size="small" />
              ) : (
                <>
                  <Mail size={16} color="#FFFFFF" />
                  <Text style={styles.primaryBtnText}>Connect Google Mail</Text>
                </>
              )}
            </TouchableOpacity>
            {error ? <Text style={styles.errorNote}>{error}</Text> : null}
          </View>
        ) : (
          <>
            <View style={styles.searchBox}>
              <Search size={16} color="#94A3B8" />
              <TextInput
                style={styles.searchInput}
                value={search}
                onChangeText={setSearch}
                placeholder="Search circulars, CDC, exams…"
                placeholderTextColor="#94A3B8"
                autoCorrect={false}
              />
              {search ? (
                <TouchableOpacity onPress={() => setSearch('')} hitSlop={8}>
                  <X size={15} color="#94A3B8" />
                </TouchableOpacity>
              ) : null}
            </View>

            <View style={styles.chipRow}>
              {([
                { key: 'all', label: `All (${counts.all})` },
                { key: 'important', label: `Important (${counts.important})` },
                { key: 'unread', label: `Unread (${counts.unread})` },
              ] as const).map(tab => {
                const active = filter === tab.key;
                return (
                  <TouchableOpacity
                    key={tab.key}
                    style={[styles.chip, active && styles.chipActive]}
                    activeOpacity={0.8}
                    onPress={() => setFilter(tab.key)}
                    accessibilityRole="tab"
                    accessibilityState={{ selected: active }}
                  >
                    <Text style={[styles.chipText, active && styles.chipTextActive]}>{tab.label}</Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            {error ? (
              <View style={styles.errorBanner}>
                <Text style={styles.errorBannerText}>{error}</Text>
              </View>
            ) : null}

            {loading && !messages.length ? (
              <View style={styles.loadingCard}>
                <ActivityIndicator color={UI.blue} />
                <Text style={styles.loadingText}>Loading inbox…</Text>
              </View>
            ) : !filtered.length ? (
              <View style={styles.blankCard}>
                <Inbox size={26} color="#94A3B8" />
                <Text style={styles.blankText}>No matching emails found.</Text>
              </View>
            ) : (
              <View style={styles.listCard}>
                {filtered.map((item, idx) => {
                  const bg = avatarColor(item.from);
                  return (
                    <TouchableOpacity
                      key={item.id}
                      style={[styles.mailRow, idx > 0 && styles.divider]}
                      activeOpacity={0.78}
                      onPress={() => void openEmail(item)}
                    >
                      <View style={[styles.avatar, { backgroundColor: `${bg}1F` }]}>
                        <Text style={[styles.avatarText, { color: bg }]}>{initialsOf(item.from)}</Text>
                      </View>
                      <View style={styles.mailBody}>
                        <View style={styles.mailTop}>
                          <Text style={[styles.sender, item.unread && styles.boldText]} numberOfLines={1}>
                            {item.from}
                          </Text>
                          <Text style={[styles.dateText, item.unread && styles.unreadDate]}>
                            {item.date}
                          </Text>
                        </View>
                        <View style={styles.subjectRow}>
                          {item.unread ? <View style={styles.unreadDot} /> : null}
                          <Text style={[styles.subject, item.unread && styles.boldText]} numberOfLines={1}>
                            {item.subject}
                          </Text>
                        </View>
                        <View style={styles.metaRow}>
                          <Text style={styles.snippet} numberOfLines={1}>
                            {item.snippet || 'No preview'}
                          </Text>
                          {item.isImportant ? (
                            <View style={styles.impBadge}>
                              <Text style={styles.impText}>SRMAP</Text>
                            </View>
                          ) : null}
                        </View>
                      </View>
                    </TouchableOpacity>
                  );
                })}
              </View>
            )}
          </>
        )}
      </ScrollView>

      <Modal
        visible={!!selected}
        animationType="slide"
        statusBarTranslucent
        onRequestClose={() => setSelected(null)}
      >
        <View style={[styles.readerRoot, { paddingTop: Math.max(insets.top, 12), paddingBottom: Math.max(insets.bottom, 10) }]}>
          <View style={styles.readerBar}>
            <TouchableOpacity
              style={styles.readerIconBtn}
              onPress={() => setSelected(null)}
              accessibilityRole="button"
              accessibilityLabel="Back to inbox"
            >
              <ArrowLeft size={19} color={isDark ? '#F8FAFC' : '#0F172A'} />
            </TouchableOpacity>
            <Text style={styles.readerBarTitle} numberOfLines={1}>Message</Text>
            <TouchableOpacity
              style={styles.readerIconBtn}
              onPress={() => selected && openInGmail(selected)}
              accessibilityRole="button"
              accessibilityLabel="Open in Gmail"
            >
              <ExternalLink size={17} color={isDark ? '#60A5FA' : '#2563EB'} />
            </TouchableOpacity>
          </View>

          {selected ? (
            <>
              <View style={styles.readerMeta}>
                <Text style={styles.readerSubject}>{selected.subject}</Text>
                <View style={styles.readerSenderRow}>
                  <View style={[styles.readerAvatar, { backgroundColor: `${avatarColor(selected.from)}1F` }]}>
                    <Text style={[styles.avatarText, { color: avatarColor(selected.from) }]}>
                      {initialsOf(selected.from)}
                    </Text>
                  </View>
                  <View style={styles.readerSenderInfo}>
                    <Text style={styles.readerSenderName} numberOfLines={1}>{selected.from}</Text>
                    <Text style={styles.readerSenderEmail} numberOfLines={1}>{selected.fromEmail}</Text>
                  </View>
                  <Text style={styles.readerDate}>{selected.date}</Text>
                </View>
              </View>

              {detail?.attachments.length ? (
                <View style={styles.attachTray}>
                  <View style={styles.attachHeader}>
                    <Paperclip size={13} color={isDark ? '#94A3B8' : '#475569'} />
                    <Text style={styles.attachHeaderText}>
                      {detail.attachments.length} attachment{detail.attachments.length > 1 ? 's' : ''}
                    </Text>
                  </View>
                  <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.attachScroll}>
                    {detail.attachments.map(att => {
                      const isImg = att.mimeType.startsWith('image/');
                      const busy = downloadingId === att.id;
                      return (
                        <TouchableOpacity
                          key={att.id}
                          style={styles.attachCard}
                          activeOpacity={0.8}
                          disabled={busy}
                          onPress={() => void openAttachment(att)}
                        >
                          <View style={[styles.attachCardIcon, { backgroundColor: isImg ? '#EEF2FF' : '#EFF6FF' }]}>
                            {busy ? (
                              <ActivityIndicator size="small" color={UI.blue} />
                            ) : isImg ? (
                              <ImageIcon size={15} color="#4F46E5" />
                            ) : (
                              <FileText size={15} color="#2563EB" />
                            )}
                          </View>
                          <View style={styles.attachCardText}>
                            <Text style={styles.attachCardName} numberOfLines={1}>{att.filename}</Text>
                            <Text style={styles.attachCardSize}>{formatFileSize(att.size) || 'Tap to open'}</Text>
                          </View>
                          <Download size={14} color="#64748B" />
                        </TouchableOpacity>
                      );
                    })}
                  </ScrollView>
                </View>
              ) : null}

              <View style={styles.readerWebWrap}>
                {detailLoading || !detail ? (
                  <View style={styles.readerLoading}>
                    <ActivityIndicator color={UI.blue} />
                    <Text style={styles.loadingText}>Loading formatted email & images…</Text>
                  </View>
                ) : (
                  <WebView
                    source={{ html: emailHtml, baseUrl: EMAIL_BASE_URL }}
                    originWhitelist={['*']}
                    javaScriptEnabled={false}
                    domStorageEnabled={false}
                    showsVerticalScrollIndicator
                    onShouldStartLoadWithRequest={handleWebViewRequest}
                    style={styles.webView}
                    mixedContentMode="never"
                    setBuiltInZoomControls
                    setDisplayZoomControls={false}
                  />
                )}
              </View>

              <View style={styles.readerFooter}>
                <TouchableOpacity style={styles.openBtn} activeOpacity={0.82} onPress={() => openInGmail(selected)}>
                  <ExternalLink size={16} color="#FFFFFF" />
                  <Text style={styles.openBtnText}>Open in Gmail App / Web</Text>
                </TouchableOpacity>
              </View>
            </>
          ) : null}
        </View>
      </Modal>
    </>
  );
}

const styles = createStyles({
  content: { paddingHorizontal: 16, gap: 14 },
  headerRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  headerText: { flex: 1, minWidth: 0, gap: 2 },
  title: { fontSize: 22, fontWeight: '700', color: '#0F172A', letterSpacing: -0.3 },
  subtitle: { fontSize: 12, color: '#64748B', fontWeight: '400' },
  headerActions: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  iconBtn: { width: 36, height: 36, borderRadius: 12, backgroundColor: '#EFF6FF', borderWidth: 1, borderColor: '#DBEAFE', alignItems: 'center', justifyContent: 'center' },
  iconBtnDanger: { width: 36, height: 36, borderRadius: 12, backgroundColor: '#FEF2F2', borderWidth: 1, borderColor: '#FECACA', alignItems: 'center', justifyContent: 'center' },
  emptyCard: { backgroundColor: '#FFFFFF', borderRadius: 22, borderWidth: 1, borderColor: '#E2E8F0', padding: 24, alignItems: 'center', gap: 12, marginTop: 10 },
  emptyIcon: { width: 58, height: 58, borderRadius: 18, backgroundColor: '#EFF6FF', alignItems: 'center', justifyContent: 'center' },
  emptyTitle: { fontSize: 18, fontWeight: '700', color: '#0F172A', textAlign: 'center' },
  emptyBody: { fontSize: 13, color: '#64748B', textAlign: 'center', lineHeight: 19 },
  primaryBtn: { marginTop: 4, height: 48, paddingHorizontal: 22, borderRadius: 15, backgroundColor: '#2563EB', flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, width: '100%' },
  primaryBtnText: { color: '#FFFFFF', fontSize: 14, fontWeight: '700' },
  errorNote: { fontSize: 11.5, color: '#DC2626', textAlign: 'center', lineHeight: 17 },
  searchBox: { flexDirection: 'row', alignItems: 'center', gap: 9, backgroundColor: '#FFFFFF', borderRadius: 15, borderWidth: 1, borderColor: '#E2E8F0', paddingHorizontal: 13, height: 44 },
  searchInput: { flex: 1, fontSize: 13.5, color: '#0F172A', paddingVertical: 0 },
  chipRow: { flexDirection: 'row', gap: 8, flexWrap: 'wrap' },
  chip: { paddingHorizontal: 13, paddingVertical: 7, borderRadius: 999, backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#E2E8F0' },
  chipActive: { backgroundColor: '#2563EB', borderColor: '#2563EB' },
  chipText: { fontSize: 12, fontWeight: '600', color: '#475569' },
  chipTextActive: { color: '#FFFFFF' },
  errorBanner: { padding: 12, borderRadius: 14, backgroundColor: '#FEE2E2', borderWidth: 1, borderColor: '#FECACA' },
  errorBannerText: { fontSize: 12, fontWeight: '600', color: '#DC2626', lineHeight: 17 },
  loadingCard: { paddingVertical: 32, alignItems: 'center', gap: 8 },
  loadingText: { fontSize: 12.5, color: '#64748B', fontWeight: '500' },
  blankCard: { backgroundColor: '#FFFFFF', borderRadius: 18, borderWidth: 1, borderColor: '#E2E8F0', paddingVertical: 36, alignItems: 'center', gap: 8 },
  blankText: { fontSize: 13, color: '#64748B', fontWeight: '500' },
  listCard: { backgroundColor: '#FFFFFF', borderRadius: 20, borderWidth: 1, borderColor: '#E2E8F0', overflow: 'hidden' },
  divider: { borderTopWidth: 1, borderTopColor: '#F1F5F9' },
  mailRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 11, paddingHorizontal: 14, paddingVertical: 13 },
  avatar: { width: 40, height: 40, borderRadius: 13, alignItems: 'center', justifyContent: 'center', marginTop: 2 },
  avatarText: { fontSize: 13, fontWeight: '800' },
  mailBody: { flex: 1, minWidth: 0, gap: 2 },
  mailTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  sender: { flex: 1, fontSize: 13, fontWeight: '500', color: '#334155' },
  boldText: { fontWeight: '700', color: '#0F172A' },
  dateText: { fontSize: 11, color: '#94A3B8', fontWeight: '500' },
  unreadDate: { color: '#2563EB', fontWeight: '700' },
  subjectRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  unreadDot: { width: 7, height: 7, borderRadius: 4, backgroundColor: '#2563EB' },
  subject: { flex: 1, fontSize: 13.5, fontWeight: '500', color: '#1E293B' },
  metaRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  snippet: { flex: 1, fontSize: 12, color: '#64748B' },
  impBadge: { paddingHorizontal: 7, paddingVertical: 2, borderRadius: 6, backgroundColor: '#FEF3C7' },
  impText: { fontSize: 9.5, fontWeight: '800', color: '#B45309' },
  readerRoot: { flex: 1, backgroundColor: '#F8FAFC' },
  readerBar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 12, paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: '#E2E8F0', backgroundColor: '#FFFFFF' },
  readerIconBtn: { width: 38, height: 38, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  readerBarTitle: { fontSize: 15, fontWeight: '700', color: '#0F172A' },
  readerMeta: { paddingHorizontal: 16, paddingVertical: 14, backgroundColor: '#FFFFFF', borderBottomWidth: 1, borderBottomColor: '#E2E8F0', gap: 10 },
  readerSubject: { fontSize: 17.5, fontWeight: '700', color: '#0F172A', lineHeight: 24 },
  readerSenderRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  readerAvatar: { width: 36, height: 36, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  readerSenderInfo: { flex: 1, minWidth: 0 },
  readerSenderName: { fontSize: 13, fontWeight: '700', color: '#0F172A' },
  readerSenderEmail: { fontSize: 11.5, color: '#64748B' },
  readerDate: { fontSize: 11.5, color: '#64748B', fontWeight: '500' },
  attachTray: { backgroundColor: '#FFFFFF', borderBottomWidth: 1, borderBottomColor: '#E2E8F0', paddingVertical: 10, gap: 6 },
  attachHeader: { flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 16 },
  attachHeaderText: { fontSize: 11.5, fontWeight: '600', color: '#475569' },
  attachScroll: { paddingHorizontal: 16, gap: 8 },
  attachCard: { flexDirection: 'row', alignItems: 'center', gap: 9, paddingHorizontal: 11, paddingVertical: 8, borderRadius: 12, backgroundColor: '#F8FAFC', borderWidth: 1, borderColor: '#E2E8F0', minWidth: 148, maxWidth: 255 },
  attachCardIcon: { width: 32, height: 32, borderRadius: 9, alignItems: 'center', justifyContent: 'center', flexShrink: 0 },
  attachCardText: { flexShrink: 1, maxWidth: 170, gap: 1 },
  attachCardName: { fontSize: 12, fontWeight: '700', color: '#0F172A' },
  attachCardSize: { fontSize: 10, color: '#64748B', fontWeight: '500' },
  readerWebWrap: { flex: 1, backgroundColor: '#FFFFFF' },
  readerLoading: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 10 },
  webView: { flex: 1, backgroundColor: 'transparent' },
  readerFooter: { paddingHorizontal: 16, paddingTop: 10, backgroundColor: '#FFFFFF', borderTopWidth: 1, borderTopColor: '#E2E8F0' },
  openBtn: { height: 46, borderRadius: 14, backgroundColor: '#2563EB', flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  openBtnText: { color: '#FFFFFF', fontSize: 13.5, fontWeight: '700' },
});
