import { act } from 'react';
import { createRoot } from 'test-renderer';
import { PortalError } from '@/portal/http/errors';
import { readClipboardText } from '@/shared/lib/quickTools';
import { prewarmAttendanceSessions, submitAttendanceCode, submitAttendanceCodeForAccount, type CodeOutcome } from '@/portal/submissions/attendanceCode';
import { getSavedAccounts } from '@/storage/vault';
import { AttendanceCodeScreen } from '../screens/AttendanceCodeScreen';

jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 32, left: 0, right: 0, bottom: 16 }),
}));
jest.mock('expo-router', () => ({
  useFocusEffect: (cb: () => () => void) => jest.requireActual('react').useEffect(cb, [cb]),
  useLocalSearchParams: () => ({}),
}));
jest.mock('@/shared/ui/icons', () => {
  const Icon = () => null;
  return { ClipboardPaste: Icon, Fingerprint: Icon, Plus: Icon, Users: Icon, X: Icon };
});
jest.mock('@/shared/ui/Text', () => {
  const native = jest.requireActual('react-native');
  return { Text: native.Text, TextInput: native.View };
});
jest.mock('@/shared/ui/RecordNote', () => ({ RecordNote: () => null }));
jest.mock('@/shared/ui/toast', () => ({ toast: { success: jest.fn(), info: jest.fn(), error: jest.fn() } }));
jest.mock('@/features/account', () => ({ AddAccountDialog: () => null }));
jest.mock('@/portal/client', () => ({ session: { state: {} } }));
jest.mock('@/shared/lib/store', () => ({ useStore: () => ({ account: 'SELF' }) }));
jest.mock('@/shared/lib/analytics', () => ({ track: jest.fn() }));
jest.mock('@/shared/lib/quickTools', () => ({ readClipboardText: jest.fn(async () => '') }));
jest.mock('@/records/records', () => ({ useRecord: () => ({ value: [], refresh: jest.fn() }), load: jest.fn() }));
jest.mock('@/storage/vault', () => ({ getSavedAccounts: jest.fn(), sameAccount: (a: string, b: string) => a === b }));
jest.mock('@/portal/submissions/attendanceCode', () => ({
  prewarmAttendanceSessions: jest.fn(),
  submitAttendanceCode: jest.fn(),
  submitAttendanceCodeForAccount: jest.fn(),
}));

const success: CodeOutcome = { status: 'captured', message: 'Recorded successfully.' };
const self = { username: 'SELF', password: '' };
const other = { username: 'TEST', password: '' };
jest.setTimeout(30_000);

describe('Capture interactions', () => {
  let root: ReturnType<typeof createRoot>;
  const input = () => root.container.queryAll(n => !!n.props.onChangeText)[0].props;
  const visible = () => root.container.queryAll(n => n.children.some(child => typeof child === 'string'))
    .flatMap(n => n.children.filter(child => typeof child === 'string')).join(' ');
  const open = async (accounts = [self]) => {
    jest.mocked(getSavedAccounts).mockReturnValue(accounts);
    await act(async () => root.render(<AttendanceCodeScreen />));
  };
  const type = async (value: string) => act(async () => { input().onChangeText(value); });

  beforeEach(() => {
    jest.clearAllMocks();
    jest.useFakeTimers();
    root = createRoot();
    jest.mocked(submitAttendanceCode).mockResolvedValue(success);
  });
  afterEach(async () => {
    await act(async () => root.unmount());
    jest.useRealTimers();
  });

  it('reads the clipboard and prepares sessions once per focus, not once per character', async () => {
    await open();
    for (const text of ['A', 'A1', 'A12', 'A123', 'A1234', 'A12345', 'A123456']) await type(text);
    expect(prewarmAttendanceSessions).toHaveBeenCalledTimes(1);
    expect(readClipboardText).toHaveBeenCalledTimes(1);
    expect(submitAttendanceCode).not.toHaveBeenCalled();
  });

  it('keeps the confirmation visible when a successful submit clears the input', async () => {
    await open();
    await type('A1234');
    await act(async () => { await input().onSubmitEditing(); });
    expect(input().value).toBe('');
    expect(visible()).toContain(success.message);
    await act(async () => { jest.advanceTimersByTime(6000); });
    expect(visible()).not.toContain(success.message);
  });

  it('shows completed accounts immediately and retains the input on partial failure', async () => {
    await open([self, other]);
    await type('A1234');
    let resolve!: (outcome: CodeOutcome) => void;
    jest.mocked(submitAttendanceCodeForAccount).mockReturnValueOnce(new Promise(done => { resolve = done; }));
    let submission!: Promise<void>;
    await act(async () => { submission = input().onSubmitEditing(); });
    expect(visible()).toContain(success.message);
    await act(async () => { jest.advanceTimersByTime(9_000); });
    expect(visible()).toContain(success.message);
    await act(async () => {
      resolve({ status: 'refused', message: 'Time is over' });
      await submission;
    });
    expect(input().value).toBe('A1234');
    expect(visible()).toContain('Time is over');
  });

  it('retains the draft and warns the user when a request has no confirmation', async () => {
    await open();
    await type('A1234');
    jest.mocked(submitAttendanceCode).mockRejectedValueOnce(new PortalError('timeout'));
    await act(async () => { await input().onSubmitEditing(); });
    expect(input().value).toBe('A1234');
    expect(visible()).toContain('No confirmation');
    expect(submitAttendanceCode).toHaveBeenCalledTimes(1);
  });

  it('never silently submits for the active account after all accounts are unchecked', async () => {
    await open([self, other]);
    const boxes = root.container.queryAll(n => n.props.accessibilityRole === 'checkbox' && !!n.props.onClick);
    expect(boxes).toHaveLength(2);
    await act(async () => {
      for (const box of boxes) box.props.onClick({ currentTarget: box, target: box });
    });
    await type('A1234');
    await act(async () => { await input().onSubmitEditing(); });
    expect(visible()).toContain('Select at least one account');
    expect(submitAttendanceCode).not.toHaveBeenCalled();
    expect(submitAttendanceCodeForAccount).not.toHaveBeenCalled();
  });

  it('ignores a second submit in the same frame', async () => {
    await open();
    await type('A1234');
    const submit = input().onSubmitEditing;
    await act(async () => { await Promise.all([submit(), submit()]); });
    expect(submitAttendanceCode).toHaveBeenCalledTimes(1);
  });
});
