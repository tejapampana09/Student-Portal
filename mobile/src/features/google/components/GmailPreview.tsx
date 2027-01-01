import { useCallback, useState } from 'react';
import { TouchableOpacity, View } from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { createStyles } from '@/shared/lib/scale';
import { Text } from '@/shared/ui/Text';
import { ChevronRight, Mail } from '@/shared/ui/icons';
import { UI } from '@/shared/ui/theme';
import { fetchGmailMessagesDelta, type MobileEmailItem } from '../lib/gmailApi';
import { getConnectedGoogleProfile, GMAIL_SCOPES, hasGoogleScopes } from '../lib/googleAuth';
import { loadGmailCache, saveGmailCache } from '../lib/googleCache';

const AVATAR_PALETTE = ['#2563EB', '#7C3AED', '#059669', '#D97706', '#DC2626', '#0891B2'];
const PREVIEW_SYNC_TTL_MS = 5 * 60 * 1000;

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

export function GmailPreview() {
  const router = useRouter();
  const [connected, setConnected] = useState(false);
  const [emails, setEmails] = useState<MobileEmailItem[]>([]);

  const load = useCallback(async () => {
    const ok = hasGoogleScopes(GMAIL_SCOPES);
    setConnected(ok);
    if (!ok) {
      setEmails([]);
      return;
    }
    const email = getConnectedGoogleProfile()?.email ?? '';
    const cached = loadGmailCache(email);
    if (cached?.messages.length) {
      setEmails(cached.messages.slice(0, 3));
      if (Date.now() - cached.syncedAt < PREVIEW_SYNC_TTL_MS) {
        return;
      }
    }
    try {
      const { messages } = await fetchGmailMessagesDelta(cached?.messages ?? [], 'in:inbox', 30);
      setEmails(messages.slice(0, 3));
      if (email && messages.length) {
        await saveGmailCache(email, messages, Date.now());
      }
    } catch {
      // Keep cached preview emails intact on transient failure.
    }
  }, []);

  useFocusEffect(useCallback(() => {
    const id = setTimeout(() => {
      void load();
    }, 0);
    return () => clearTimeout(id);
  }, [load]));

  if (!connected) {
    return (
      <TouchableOpacity
        style={styles.connectRow}
        activeOpacity={0.8}
        onPress={() => router.navigate('/gmail')}
        accessibilityRole="button"
      >
        <View style={styles.connectIcon}>
          <Mail size={19} color={UI.blue} />
        </View>
        <View style={styles.grow}>
          <Text style={styles.connectTitle}>Student Mail</Text>
          <Text style={styles.caption}>Connect Gmail to see circulars on Home</Text>
        </View>
        <ChevronRight size={17} color={UI.subtle} />
      </TouchableOpacity>
    );
  }

  return (
    <View style={styles.panel}>
      <TouchableOpacity
        style={styles.heading}
        activeOpacity={0.75}
        onPress={() => router.navigate('/gmail')}
        accessibilityRole="button"
      >
        <Text style={styles.headingText}>Student Mail</Text>
        <Text style={styles.link}>View all</Text>
      </TouchableOpacity>

      {!emails.length ? (
        <Text style={styles.caption}>Open Student Mail to sync your inbox.</Text>
      ) : (
        emails.map((item, idx) => {
          const tint = avatarColor(item.from);
          return (
            <TouchableOpacity
              key={item.id}
              style={[styles.mailRow, idx > 0 && styles.divide]}
              activeOpacity={0.78}
              onPress={() => router.navigate('/gmail')}
              accessibilityRole="button"
            >
              <View style={[styles.avatar, { backgroundColor: `${tint}1F` }]}>
                <Text style={[styles.avatarText, { color: tint }]}>{initialsOf(item.from)}</Text>
              </View>
              <View style={styles.grow}>
                <View style={styles.topLine}>
                  <Text style={[styles.sender, item.unread && styles.bold]} numberOfLines={1}>
                    {item.from}
                  </Text>
                  <Text style={[styles.date, item.unread && styles.unreadDate]}>{item.date}</Text>
                </View>
                <View style={styles.subjectLine}>
                  {item.unread ? <View style={styles.dot} /> : null}
                  <Text style={[styles.subject, item.unread && styles.bold]} numberOfLines={1}>
                    {item.subject}
                  </Text>
                  {item.isImportant ? (
                    <View style={styles.badge}>
                      <Text style={styles.badgeText}>SRMAP</Text>
                    </View>
                  ) : null}
                </View>
              </View>
            </TouchableOpacity>
          );
        })
      )}
    </View>
  );
}

const styles = createStyles({
  panel: { backgroundColor: UI.surface, borderColor: UI.border, borderWidth: 1, borderRadius: 19, padding: 16, gap: 6 },
  heading: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 2 },
  headingText: { color: UI.ink, fontSize: 16, fontWeight: '700', letterSpacing: -0.4 },
  link: { fontWeight: '600', fontSize: 12, color: UI.blue },
  connectRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 5, paddingVertical: 5 },
  connectIcon: { width: 42, height: 42, borderRadius: 14, backgroundColor: UI.bgSoft, alignItems: 'center', justifyContent: 'center' },
  connectTitle: { fontSize: 13.5, lineHeight: 20, color: UI.ink, fontWeight: '600', letterSpacing: -0.25 },
  caption: { color: UI.muted, fontSize: 11.5, fontWeight: '500' },
  grow: { flex: 1, minWidth: 0 },
  mailRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 9 },
  divide: { borderTopWidth: 1, borderTopColor: UI.border },
  avatar: { width: 36, height: 36, borderRadius: 11, alignItems: 'center', justifyContent: 'center' },
  avatarText: { fontSize: 12, fontWeight: '800' },
  topLine: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  sender: { flex: 1, fontSize: 12, color: UI.muted, fontWeight: '500' },
  bold: { fontWeight: '700', color: UI.ink },
  date: { fontSize: 10.5, color: UI.subtle, fontWeight: '500' },
  unreadDate: { color: UI.blue, fontWeight: '700' },
  subjectLine: { flexDirection: 'row', alignItems: 'center', gap: 5, marginTop: 1 },
  dot: { width: 6, height: 6, borderRadius: 3, backgroundColor: UI.blue },
  subject: { flex: 1, fontSize: 12.5, color: UI.ink, fontWeight: '500' },
  badge: { paddingHorizontal: 6, paddingVertical: 1, borderRadius: 5, backgroundColor: '#FEF3C7' },
  badgeText: { fontSize: 9, fontWeight: '800', color: '#B45309' },
});
