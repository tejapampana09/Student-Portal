import { useState } from 'react';
import { View } from 'react-native';
import { login } from '@/portal/auth/login';
import { toPortalError } from '@/portal/http/errors';
import { createStyles } from '@/shared/lib/scale';
import { Dialog } from '@/shared/ui/Dialog';
import { Text } from '@/shared/ui/Text';
import { Lock, User } from '@/shared/ui/icons';
import { toast } from '@/shared/ui/toast';
import { UI } from '@/shared/ui/theme';
import { getSavedAccounts, saveAccount, type SavedAccount } from '@/storage/vault';
import { AuthField } from './AuthField';
import { formatRegisterNumber } from '../lib/registerNumber';

interface AddAccountDialogProps {
  visible: boolean;
  onClose: () => void;
  onAdded?: (account: SavedAccount, accounts: SavedAccount[]) => void;
}

export function AddAccountDialog({ visible, onClose, onAdded }: AddAccountDialogProps) {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const resetAndClose = () => {
    if (busy) return;
    setError('');
    setPassword('');
    setUsername('');
    onClose();
  };

  const add = async () => {
    if (busy) return;
    if (!username || !password) {
      setError('Enter registration number and password.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      await login(username, password);
      const updated = saveAccount({ username, password });
      const added = { username, password };
      setUsername('');
      setPassword('');
      onAdded?.(added, updated);
      onClose();
      toast.success(`Added ${username} for multi-capture.`);
    } catch (failure) {
      const known = toPortalError(failure);
      setError(known.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog
      visible={visible}
      title="Add account"
      message={`Verify and save another SRM account on this device (${getSavedAccounts().length}/10 saved).`}
      onClose={resetAndClose}
      cancelLabel="Cancel"
      confirmLabel={busy ? 'Verifying…' : 'Verify & Add'}
      onConfirm={add}
    >
      <View style={styles.fields}>
        <AuthField
          label="Registration number"
          icon={User}
          placeholder="AP2411XXXXXXX"
          value={username}
          onChangeText={text => setUsername(formatRegisterNumber(text))}
          autoCapitalize="characters"
          returnKeyType="next"
        />
        <AuthField
          label="Password"
          icon={Lock}
          secret
          placeholder="Enter password"
          value={password}
          onChangeText={setPassword}
          autoCapitalize="none"
          returnKeyType="done"
          onSubmitEditing={add}
        />
        {error ? <Text style={styles.error}>{error}</Text> : null}
      </View>
    </Dialog>
  );
}

const styles = createStyles({
  fields: { marginTop: 14, gap: 10 },
  error: { fontSize: 12, fontWeight: '600', color: UI.bad, marginTop: 2 },
});
