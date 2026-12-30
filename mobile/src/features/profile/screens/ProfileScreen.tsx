import { useState } from 'react';
import { RefreshControl, ScrollView, Switch, TouchableOpacity, View } from 'react-native';
import { AccountsDialog, PasswordDialog } from '@/features/account';
import { session } from '@/portal/client';
import { toPortalError } from '@/portal/http/errors';
import type { Profile } from '@/portal/types';
import { reload, useRecord } from '@/records/records';
import { createStyles } from '@/shared/lib/scale';
import { useStore } from '@/shared/lib/store';
import { Dialog } from '@/shared/ui/Dialog';
import { RecordNote } from '@/shared/ui/RecordNote';
import { Text } from '@/shared/ui/Text';
import { ZoomableAvatar } from '@/shared/ui/ZoomableAvatar';
import { ZipPageTitle } from '@/shared/ui/ZipUI';
import { Bell, ChevronRight, LogOut, RefreshCw, User } from '@/shared/ui/icons';
import { toast } from '@/shared/ui/toast';
import { UI, useChromePadding } from '@/shared/ui/theme';
import { cancelClassReminders, getRemindersEnabled, saveRemindersEnabled, syncClassReminders } from '../lib/reminders';

const FIELDS: { key: keyof Profile; label: string }[] = [
  { key: 'specialization', label: 'Specialization' },
  { key: 'department', label: 'Department' },
  { key: 'dob', label: 'Date of birth' },
  { key: 'gender', label: 'Gender' },
  { key: 'institution', label: 'Institution' }
];

export function ProfileScreen() {
  const chrome = useChromePadding();
  const { account } = useStore(session.state);
  const { value: profile, savedAt, loading, error } = useRecord('profile');
  const { value: photo } = useRecord('photo');
  const { value: schedule } = useRecord('schedule');
  const [confirmLogout, setConfirmLogout] = useState(false);
  const [accountsOpen, setAccountsOpen] = useState(false);
  const [passwordOpen, setPasswordOpen] = useState(false);
  const [renewing, setRenewing] = useState(false);
  const [reminders, setReminders] = useState(() => getRemindersEnabled(account));
  const [togglingReminders, setTogglingReminders] = useState(false);
  const refresh = () => void reload('profile', 'photo');

  const toggleReminders = async (next: boolean) => {
    if (!account || togglingReminders) return;
    setTogglingReminders(true);
    try {
      if (next) {
        const count = await syncClassReminders(schedule, true);
        saveRemindersEnabled(account, true);
        setReminders(true);
        toast.success(`Scheduled ${count} class reminder${count === 1 ? '' : 's'} for the next 7 days.`);
      } else {
        await cancelClassReminders();
        saveRemindersEnabled(account, false);
        setReminders(false);
        toast.info('Class reminders turned off.');
      }
    } catch (failure) {
      toast.error(failure instanceof Error ? failure.message : 'Could not update class reminders.');
    } finally {
      setTogglingReminders(false);
    }
  };

  const relogin = async () => {
    setRenewing(true);
    try {
      await session.renew();
      toast.success('You are signed in again.');
    } catch (failure) {
      const known = toPortalError(failure);
      if (known.kind === 'credentials') setPasswordOpen(true);
      else if (known.kind !== 'cancelled') toast.error(known.message);
    } finally {
      setRenewing(false);
    }
  };

  const displayName = profile?.studentName || 'Student';
  const initials = displayName.split(/\s+/).slice(0, 2).map(w => w.charAt(0)).join('').toUpperCase() || 'ST';
  const metaLine = [profile?.program, profile?.section, profile?.semester ? `Sem ${profile.semester}` : ''].filter(Boolean).join(' · ');

  return (
    <ScrollView contentContainerStyle={[styles.content, chrome]} refreshControl={<RefreshControl refreshing={loading && !!profile} onRefresh={refresh} colors={[UI.blue]} progressViewOffset={chrome.paddingTop - 10} />}>
      <ZipPageTitle title="Profile" savedAt={savedAt} loading={loading} onReload={refresh} />
      <RecordNote empty={!profile} loading={loading} error={error} emptyText="Your profile is not available." onRetry={refresh} />

      {profile ? (
        <>
          <View style={styles.identity}>
            {photo ? (
              <ZoomableAvatar source={{ uri: photo }} style={styles.photo} caption={profile.studentName} />
            ) : (
              <View style={styles.avatar}>
                <Text style={styles.avatarText}>{initials}</Text>
              </View>
            )}
            <Text style={styles.name}>{displayName}</Text>
            <Text style={styles.regNo}>{profile.registerNo}</Text>
            {metaLine ? <Text style={styles.meta}>{metaLine}</Text> : null}
          </View>

          <View style={styles.card}>
            {FIELDS.filter(({ key }) => profile[key]).map(({ key, label }, i, arr) => (
              <View key={key} style={[styles.row, i < arr.length - 1 && styles.divider]}>
                <Text style={styles.label}>{label}</Text>
                <Text style={styles.value} numberOfLines={2}>{profile[key]}</Text>
              </View>
            ))}
          </View>
        </>
      ) : null}

      <Text style={styles.sectionTitle}>On this device</Text>
      <View style={styles.card}>
        <View style={[styles.actionRow, styles.divider]}>
          <Bell size={18} color={UI.blue} />
          <View style={styles.actionTextWrap}>
            <Text style={styles.reminderTitle}>Class reminders</Text>
            <Text style={styles.actionSub}>10 min before class · Next 7 days</Text>
          </View>
          <Switch
            value={reminders}
            onValueChange={value => void toggleReminders(value)}
            disabled={togglingReminders}
            trackColor={{ false: '#D5DEEE', true: '#195BE2' }}
            thumbColor="#FFFFFF"
            accessibilityLabel="Class reminders"
          />
        </View>
        <TouchableOpacity style={[styles.actionRow, styles.divider]} onPress={relogin} disabled={renewing} accessibilityRole="button">
          <RefreshCw size={18} color={UI.blue} />
          <Text style={styles.actionText}>{renewing ? 'Connecting…' : 'Reconnect session'}</Text>
          <ChevronRight size={17} color={UI.subtle} />
        </TouchableOpacity>
        <TouchableOpacity style={styles.actionRow} onPress={() => setAccountsOpen(true)} accessibilityRole="button">
          <User size={18} color={UI.blue} />
          <Text style={styles.actionText}>Switch account</Text>
          <ChevronRight size={17} color={UI.subtle} />
        </TouchableOpacity>
      </View>

      <TouchableOpacity style={styles.signOut} onPress={() => setConfirmLogout(true)} accessibilityRole="button">
        <LogOut size={18} color="#AC273C" />
        <Text style={styles.signOutText}>Sign out</Text>
      </TouchableOpacity>

      <AccountsDialog visible={accountsOpen} onClose={() => setAccountsOpen(false)} />
      <PasswordDialog account={account ?? ''} visible={passwordOpen} onClose={() => setPasswordOpen(false)} />
      <Dialog
        visible={confirmLogout}
        title="Sign out?"
        message="Your account stays in the saved accounts list on this device."
        onClose={() => setConfirmLogout(false)}
        cancelLabel="Cancel"
        confirmLabel="Sign out"
        onConfirm={() => {
          setConfirmLogout(false);
          void cancelClassReminders().catch(() => {});
          session.signOut();
        }}
      />
    </ScrollView>
  );
}

const styles = createStyles({
  content: { paddingHorizontal: 18, paddingTop: 10, paddingBottom: 32, gap: 14 },
  identity: { backgroundColor: UI.surface, borderRadius: 22, borderWidth: 1, borderColor: UI.border, paddingVertical: 24, paddingHorizontal: 18, alignItems: 'center', gap: 4, shadowColor: '#193E73', shadowOpacity: 0.04, shadowRadius: 10, shadowOffset: { width: 0, height: 3 }, elevation: 1 },
  photo: { width: 70, height: 70, borderRadius: 35, marginBottom: 8 },
  avatar: { width: 70, height: 70, borderRadius: 35, backgroundColor: UI.avatar, alignItems: 'center', justifyContent: 'center', marginBottom: 8 },
  avatarText: { color: '#FFFFFF', fontSize: 22, fontWeight: '800', letterSpacing: 0.5 },
  name: { fontSize: 19, fontWeight: '800', color: UI.ink, textAlign: 'center', letterSpacing: -0.3 },
  regNo: { fontSize: 14, fontWeight: '600', color: UI.muted },
  meta: { fontSize: 12, fontWeight: '500', color: UI.subtle, marginTop: 2, textAlign: 'center' },
  sectionTitle: { fontSize: 18, fontWeight: '800', color: UI.ink, letterSpacing: -0.4, marginTop: 4 },
  card: { backgroundColor: UI.surface, borderRadius: 19, borderWidth: 1, borderColor: UI.border, paddingHorizontal: 16, shadowColor: '#193E73', shadowOpacity: 0.04, shadowRadius: 10, shadowOffset: { width: 0, height: 3 }, elevation: 1 },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 14, paddingVertical: 14 },
  actionRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 14 },
  actionTextWrap: { flex: 1 },
  reminderTitle: { fontSize: 14, fontWeight: '600', color: UI.ink },
  actionText: { flex: 1, fontSize: 14, fontWeight: '600', color: UI.ink },
  actionSub: { fontSize: 11, fontWeight: '500', color: UI.muted, marginTop: 2 },
  divider: { borderBottomWidth: 1, borderBottomColor: UI.border },
  label: { fontSize: 13, fontWeight: '600', color: UI.muted },
  value: { flex: 1, textAlign: 'right', fontSize: 13, fontWeight: '700', color: UI.ink },
  signOut: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, paddingVertical: 14, borderRadius: 16, backgroundColor: UI.badBg, marginTop: 4 },
  signOutText: { fontSize: 14, fontWeight: '700', color: '#AC273C' }
});