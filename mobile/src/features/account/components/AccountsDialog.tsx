import { useState } from 'react';
import { ScrollView, TouchableOpacity, View } from 'react-native';
import { session } from '@/portal/client';
import { createStyles } from '@/shared/lib/scale';
import { useStore } from '@/shared/lib/store';
import { Dialog } from '@/shared/ui/Dialog';
import { Text } from '@/shared/ui/Text';
import { Check, Plus, Trash2, User } from '@/shared/ui/icons';
import { UI } from '@/shared/ui/theme';
import { getSavedAccounts, removeAccount, sameAccount, type SavedAccount } from '@/storage/vault';

export function AccountsDialog({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  return (
    <Dialog visible={visible} title="Switch account" message="Pick a saved account." onClose={onClose}>
      {visible ? <AccountList onClose={onClose} /> : null}
    </Dialog>
  );
}

function AccountList({ onClose }: { onClose: () => void }) {
  const { account } = useStore(session.state);
  const [accounts, setAccounts] = useState<SavedAccount[]>(getSavedAccounts);

  const choose = (item: SavedAccount) => {
    onClose();
    if (!account || !sameAccount(item.username, account)) session.switchTo({ username: item.username, password: item.password });
  };

  return (
    <ScrollView style={styles.list} contentContainerStyle={styles.content}>
      {accounts.map(item => {
        const current = !!account && sameAccount(item.username, account);
        return (
          <View key={item.username} style={styles.row}>
            <TouchableOpacity style={styles.choose} onPress={() => choose(item)} accessibilityRole="button">
              <View style={[styles.avatar, current && styles.avatarCurrent]}><User size={14} color={current ? '#FFF' : UI.muted} /></View>
              <View style={styles.names}>
                <Text style={styles.register}>{item.username}</Text>
                {item.studentName ? <Text style={styles.name}>{item.studentName}</Text> : null}
              </View>
              {current ? <Check size={16} color={UI.good} /> : null}
            </TouchableOpacity>
            {current ? null : <TouchableOpacity onPress={() => setAccounts(removeAccount(item.username))} hitSlop={8} accessibilityLabel={`Remove ${item.username}`}><Trash2 size={16} color={UI.bad} /></TouchableOpacity>}
          </View>
        );
      })}
      <TouchableOpacity style={styles.add} onPress={() => { onClose(); session.signOut(); }} accessibilityRole="button">
        <Plus size={16} color={UI.blue} />
        <Text style={styles.addText}>Add new account</Text>
      </TouchableOpacity>
    </ScrollView>
  );
}

const styles = createStyles({
  list: { marginTop: 14, flexGrow: 0 },
  content: { gap: 8 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: UI.surfaceAlt, borderRadius: 14, padding: 12, borderWidth: 1, borderColor: UI.border },
  choose: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10 },
  avatar: { width: 32, height: 32, borderRadius: 16, backgroundColor: UI.bgTint, justifyContent: 'center', alignItems: 'center' },
  avatarCurrent: { backgroundColor: UI.avatar },
  names: { flex: 1 },
  register: { fontSize: 13, fontWeight: '800', color: UI.ink },
  name: { fontSize: 11, color: UI.muted },
  add: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, backgroundColor: UI.bgSoft, paddingVertical: 12, borderRadius: 14, borderWidth: 1, borderColor: UI.border },
  addText: { fontSize: 13, fontWeight: '800', color: UI.blue }
});