import { useState } from 'react';
import { ActivityIndicator, RefreshControl, ScrollView, TouchableOpacity, View } from 'react-native';
import type { Profile } from '@/portal/types';
import { describeAge } from '@/shared/lib/dates';
import { reload, useRecord } from '@/records/records';
import { createStyles } from '@/shared/lib/scale';
import { RecordNote } from '@/shared/ui/RecordNote';
import { Text } from '@/shared/ui/Text';
import { ZoomableAvatar } from '@/shared/ui/ZoomableAvatar';
import { BookOpen, ChevronDown, ChevronUp, RotateCw } from '@/shared/ui/icons';
import { UI, useChromePadding } from '@/shared/ui/theme';

const FIELDS: { key: keyof Profile; label: string }[] = [
  { key: 'specialization', label: 'Specialization' },
  { key: 'department', label: 'Department' },
  { key: 'dob', label: 'Date of birth' },
  { key: 'gender', label: 'Gender' },
  { key: 'institution', label: 'Institution' }
];

export function ProfileScreen() {
  const chrome = useChromePadding();
  const { value: profile, savedAt, loading, error } = useRecord('profile');
  const { value: photo } = useRecord('photo');
  const schedule = useRecord('schedule');
  const [openCode, setOpenCode] = useState<string | null>(null);

  const refreshing = (loading && !!profile) || (schedule.loading && !!schedule.value);
  const refresh = () => void reload('profile', 'photo', 'schedule');

  const displayName = profile?.studentName || 'Student';
  const initials = displayName.split(/\s+/).slice(0, 2).map(w => w.charAt(0)).join('').toUpperCase() || 'ST';
  const metaLine = [profile?.program, profile?.section, profile?.semester ? `Sem ${profile.semester}` : ''].filter(Boolean).join(' · ');
  const subjects = schedule.value?.subjects ?? [];

  return (
    <ScrollView
      contentContainerStyle={[styles.content, chrome]}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} colors={[UI.blue]} progressViewOffset={chrome.paddingTop - 10} />}
    >
      <View style={styles.headerRow}>
        <View style={styles.headerBlock}>
          <Text style={styles.title}>Student Profile</Text>
          <Text style={styles.subtitle}>{savedAt ? `Updated ${describeAge(savedAt)}` : 'Personal details & registered courses'}</Text>
        </View>
        <TouchableOpacity style={styles.reloadBtn} onPress={refresh} disabled={loading || schedule.loading} hitSlop={8} accessibilityRole="button" accessibilityLabel="Reload profile">
          {loading || schedule.loading ? <ActivityIndicator size="small" color={UI.blue} /> : <RotateCw size={15} color="#0F172A" />}
        </TouchableOpacity>
      </View>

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

      <View style={styles.sectionHead}>
        <View style={styles.sectionTitleWrap}>
          <BookOpen size={16} color="#2563EB" />
          <Text style={styles.sectionTitle}>Registered Subjects</Text>
        </View>
        <Text style={styles.sectionCount}>{subjects.length} courses</Text>
      </View>

      <RecordNote
        empty={!subjects.length}
        loading={schedule.loading}
        error={schedule.error}
        emptyText="No registered subjects were found."
        onRetry={() => void reload('schedule')}
      />

      {subjects.length ? (
        <View style={styles.card}>
          {subjects.map((item, index) => {
            const key = `${item.code}-${index}`;
            const expanded = openCode === key;
            const last = index === subjects.length - 1;
            const Chevron = expanded ? ChevronUp : ChevronDown;
            return (
              <View key={key} style={!last && styles.divider}>
                <TouchableOpacity
                  style={styles.subjectRow}
                  activeOpacity={0.75}
                  onPress={() => setOpenCode(expanded ? null : key)}
                  accessibilityRole="button"
                  accessibilityState={{ expanded }}
                >
                  <View style={styles.subjectNames}>
                    <Text style={styles.subjectCode}>{item.code}</Text>
                    <Text style={styles.subjectName}>{item.name}</Text>
                  </View>
                  <View style={styles.creditBadge}>
                    <Text style={styles.creditText}>{item.credit ? `${item.credit} cr` : '—'}</Text>
                  </View>
                  <Chevron size={16} color="#64748B" />
                </TouchableOpacity>
                {expanded ? (
                  <View style={styles.details}>
                    <Text style={styles.detailMeta}>
                      {[item.ltp ? `LTP ${item.ltp}` : '', item.semester ? `Sem ${item.semester}` : ''].filter(Boolean).join(' · ') || 'No additional course metadata'}
                    </Text>
                    {item.faculty ? <Text style={styles.faculty}>{item.faculty}</Text> : null}
                    {item.classrooms ? (
                      <View style={styles.roomBadge}>
                        <Text style={styles.roomText}>{item.classrooms}</Text>
                      </View>
                    ) : null}
                  </View>
                ) : null}
              </View>
            );
          })}
        </View>
      ) : null}
    </ScrollView>
  );
}

const styles = createStyles({
  content: { paddingHorizontal: 16, gap: 13 },
  headerRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  headerBlock: { flex: 1, minWidth: 0, gap: 2 },
  title: { fontSize: 22, fontWeight: '700', color: '#0F172A', letterSpacing: -0.5, lineHeight: 28 },
  subtitle: { fontSize: 12, color: '#64748B', fontWeight: '400' },
  reloadBtn: { width: 38, height: 38, borderRadius: 12, backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#E2E8F0', alignItems: 'center', justifyContent: 'center' },
  identity: { backgroundColor: '#FFFFFF', borderRadius: 20, borderWidth: 1, borderColor: '#E2E8F0', paddingVertical: 22, paddingHorizontal: 18, alignItems: 'center', gap: 3 },
  photo: { width: 70, height: 70, borderRadius: 35, marginBottom: 8 },
  avatar: { width: 70, height: 70, borderRadius: 35, backgroundColor: '#0F172A', alignItems: 'center', justifyContent: 'center', marginBottom: 8 },
  avatarText: { color: '#FFFFFF', fontSize: 22, fontWeight: '700', letterSpacing: 0.5 },
  name: { fontSize: 18, fontWeight: '700', color: '#0F172A', textAlign: 'center', letterSpacing: -0.3 },
  regNo: { fontSize: 13, fontFamily: 'monospace', fontWeight: '600', color: '#2563EB' },
  meta: { fontSize: 12, fontWeight: '400', color: '#64748B', marginTop: 2, textAlign: 'center' },
  card: { backgroundColor: '#FFFFFF', borderRadius: 18, borderWidth: 1, borderColor: '#E2E8F0', paddingHorizontal: 16 },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 14, paddingVertical: 13 },
  divider: { borderBottomWidth: 1, borderBottomColor: '#F1F5F9' },
  label: { fontSize: 12.5, fontWeight: '500', color: '#64748B' },
  value: { flex: 1, textAlign: 'right', fontSize: 12.5, fontWeight: '600', color: '#0F172A' },
  sectionHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 4 },
  sectionTitleWrap: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  sectionTitle: { fontSize: 16, fontWeight: '700', color: '#0F172A', letterSpacing: -0.2 },
  sectionCount: { fontSize: 11.5, fontWeight: '500', color: '#64748B' },
  subjectRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 13 },
  subjectNames: { flex: 1, minWidth: 0 },
  subjectCode: { fontSize: 10, fontFamily: 'monospace', color: '#64748B', letterSpacing: 0.4, textTransform: 'uppercase' },
  subjectName: { fontSize: 13.5, fontWeight: '600', color: '#0F172A', marginTop: 1, lineHeight: 18 },
  creditBadge: { paddingHorizontal: 8, paddingVertical: 4, borderRadius: 8, backgroundColor: '#EFF6FF' },
  creditText: { fontSize: 11, fontWeight: '700', color: '#2563EB' },
  details: { paddingBottom: 13, gap: 5 },
  detailMeta: { fontSize: 11.5, color: '#64748B', fontWeight: '500' },
  faculty: { fontSize: 12, color: '#0F172A', fontWeight: '600' },
  roomBadge: { alignSelf: 'flex-start', backgroundColor: '#F1F5F9', paddingHorizontal: 8, paddingVertical: 3, borderRadius: 7, marginTop: 2 },
  roomText: { fontSize: 11, fontWeight: '600', color: '#334155' },
});