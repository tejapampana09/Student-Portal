import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Linking,
  RefreshControl,
  ScrollView,
  TouchableOpacity,
  View,
} from 'react-native';
import { createStyles } from '@/shared/lib/scale';
import { BottomSheet } from '@/shared/ui/BottomSheet';
import { Text, TextInput } from '@/shared/ui/Text';
import {
  ExternalLink,
  Inbox,
  Mail,
  RefreshCw,
  Search,
  Unlink,
  X,
} from '@/shared/ui/icons';
import { UI, useChromePadding } from '@/shared/ui/theme';
import { toast } from '@/shared/ui/toast';
import { usePreferences } from '@/storage/preferences';
import { fetchGmailBody, fetchGmailMessages, type MobileEmailItem } from '../lib/gmailApi';
import {
  connectGoogleWithScopes,
  describeGoogleError,
  disconnectGoogleAccount,
  getConnectedGoogleProfile,
  GMAIL_SCOPES,
  hasGoogleScopes,
} from '../lib/googleAuth';

type MailFilter = 'all' | 'important' | 'unread';

const AVATAR_PALETTE = ['#2563EB', '#7C3AED', '#059669', '#D97706', '#DC2626', '#0891B2'];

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

export function GmailScreen() {
  const chrome = useChromePadding();
  const { theme } = usePreferences();
  const isDark = theme === 'dark';

  const [emailAddr, setEmailAddr] = useState(() => getConnectedGoogleProfile()?.email ?? '');
  const [connected, setConnected] = useState(() => hasGoogleScopes(GMAIL_SCOPES));
  const [connecting, setConnecting] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [messages, setMessages] = useState<MobileEmailItem[]>([]);
  const [filter, setFilter] = useState<MailFilter>('all');
  const [search, setSearch] = useState('');
  const [selected, setSelected] = useState<MobileEmailItem | null>(null);
  const [bodyLoading, setBodyLoading] = useState(false);
  const [bodyText, setBodyText] = useState('');

  const loadInbox = useCallback(async (isRefresh = false) => {
    setLoading(true);
    setError(null);
    try {
      const items = await fetchGmailMessages('in:inbox', 25);
      setMessages(items);
      if (isRefresh) toast.success(`Synced ${items.length} emails`);
    } catch (err) {
      const msg = describeGoogleError(err);
      setError(msg);
      if (isRefresh) toast.error(msg);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!connected) return;
    const id = setTimeout(() => {
      void loadInbox(false);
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
      await disconnectGoogleAccount();
      setConnected(false);
      setEmailAddr('');
      setMessages([]);
      setSelected(null);
      toast.info('Google account disconnected.');
    } catch (err) {
      toast.error(describeGoogleError(err));
    }
  };

  const openEmail = async (item: MobileEmailItem) => {
    setSelected(item);
    setBodyText('');
    setBodyLoading(true);
    try {
      const full = await fetchGmailBody(item.id);
      setBodyText(full);
    } catch {
      setBodyText(item.snippet || 'Could not load full email body.');
    } finally {
      setBodyLoading(false);
    }
  };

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
            onRefresh={() => void loadInbox(true)}
            colors={[UI.blue]}
            progressViewOffset={chrome.paddingTop - 10}
          />
        }
      >
        <View style={styles.headerRow}>
          <View style={styles.headerText}>
            <Text style={styles.title}>Student Mail</Text>
            <Text style={styles.subtitle} numberOfLines={1}>
              {connected && emailAddr ? emailAddr : 'Circulars, exams & placement alerts'}
            </Text>
          </View>
          {connected ? (
            <View style={styles.headerActions}>
              <TouchableOpacity
                style={styles.iconBtn}
                onPress={() => void loadInbox(true)}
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
              Read official SRMAP circulars, exam notices, and placement mails right inside Student Portal.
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

      <BottomSheet visible={!!selected} onClose={() => setSelected(null)}>
        {selected ? (
          <ScrollView contentContainerStyle={styles.sheetBody} showsVerticalScrollIndicator={false}>
            <View style={styles.sheetHead}>
              <Text style={styles.sheetSubject}>{selected.subject}</Text>
              <Text style={styles.sheetSender}>{selected.from} · {selected.fromEmail}</Text>
              <Text style={styles.sheetDate}>{selected.date}</Text>
            </View>
            <View style={styles.sheetRule} />
            {bodyLoading ? (
              <View style={styles.loadingCard}>
                <ActivityIndicator color={UI.blue} />
                <Text style={styles.loadingText}>Loading message…</Text>
              </View>
            ) : (
              <Text style={styles.sheetContent} selectable>{bodyText}</Text>
            )}
            <TouchableOpacity style={styles.openBtn} activeOpacity={0.82} onPress={() => openInGmail(selected)}>
              <ExternalLink size={16} color="#FFFFFF" />
              <Text style={styles.openBtnText}>Open in Gmail</Text>
            </TouchableOpacity>
          </ScrollView>
        ) : null}
      </BottomSheet>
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
  sheetBody: { padding: 20, gap: 12, maxHeight: 540 },
  sheetHead: { gap: 3 },
  sheetSubject: { fontSize: 17, fontWeight: '700', color: '#0F172A', lineHeight: 23 },
  sheetSender: { fontSize: 12.5, fontWeight: '600', color: '#2563EB' },
  sheetDate: { fontSize: 11.5, color: '#64748B' },
  sheetRule: { height: 1, backgroundColor: '#E2E8F0' },
  sheetContent: { fontSize: 13.5, color: '#1E293B', lineHeight: 21 },
  openBtn: { marginTop: 6, height: 46, borderRadius: 14, backgroundColor: '#2563EB', flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  openBtnText: { color: '#FFFFFF', fontSize: 13.5, fontWeight: '700' },
});
