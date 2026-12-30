import { View, FlatList, TouchableOpacity, Linking } from 'react-native';
import { createStyles } from '@/shared/lib/scale';
import { Text } from '@/shared/ui/Text';
import { ZoomableAvatar } from '@/shared/ui/ZoomableAvatar';
import { ZipPageTitle } from '@/shared/ui/ZipUI';
import { UI, useChromePadding } from '@/shared/ui/theme';
import { TEAM } from '../data/team';

export function AboutScreen() {
  const chrome = useChromePadding();
  return (
    <FlatList
      data={TEAM}
      keyExtractor={(item) => item.id.toString()}
      contentContainerStyle={[styles.content, chrome]}
      ListHeaderComponent={
        <ZipPageTitle title="About" subtitle="Student Portal for SRM University AP" />
      }
      renderItem={({ item }) => (
        <View style={styles.aboutCard}>
          <ZoomableAvatar source={item.avatarImage} style={styles.aboutAvatar} caption={item.name} />
          <View style={styles.aboutInfo}>
            <Text style={styles.aboutName}>{item.name}</Text>
            <Text style={styles.aboutRole}>{item.role}</Text>
            <Text style={styles.aboutBio}>{item.bio}</Text>
            <View style={styles.socialRow}>
              <TouchableOpacity
                onPress={() => Linking.openURL(item.social.github)}
                style={styles.socialIcon}
              >
                <Text style={styles.socialIconText}>GitHub</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      )}
    />
  );
}

const styles = createStyles({
  content: { paddingHorizontal: 18, paddingTop: 10, paddingBottom: 28, gap: 14 },
  aboutCard: { backgroundColor: UI.surface, padding: 16, borderRadius: 19, borderWidth: 1, borderColor: UI.border, flexDirection: 'row', alignItems: 'center', shadowColor: '#193E73', shadowOpacity: 0.04, shadowRadius: 10, shadowOffset: { width: 0, height: 3 }, elevation: 1 },
  aboutAvatar: { width: 64, height: 64, borderRadius: 16, marginRight: 14 },
  aboutInfo: { flex: 1 },
  aboutName: { fontSize: 16, fontWeight: '800', color: UI.ink },
  aboutRole: { fontSize: 12, color: UI.blue, fontWeight: '700', marginBottom: 4 },
  aboutBio: { fontSize: 12, color: UI.muted, marginBottom: 10 },
  socialRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  socialIcon: { backgroundColor: UI.bgSoft, paddingHorizontal: 12, paddingVertical: 6, borderRadius: 10 },
  socialIconText: { fontSize: 11, fontWeight: '700', color: UI.blue }
});