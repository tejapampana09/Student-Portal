process.env.EXPO_PUBLIC_OWNER_HASH = 'owner-hash';

const mockState = { account: null as string | null };

jest.mock('js-sha256', () => ({ sha256: (value: string) => value === 'OWNER' ? 'owner-hash' : value }));
jest.mock('@/portal/client', () => ({ session: { state: { get: () => mockState } } }));

const { isOwner, requireOwner } = jest.requireActual<typeof import('../owner')>('../owner');

describe('analytics owner', () => {
  it('accepts only the owner registration number', () => {
    expect(isOwner('OWNER')).toBe(true);
    expect(isOwner(' owner ')).toBe(true);
    expect(isOwner('OTHER')).toBe(false);
    expect(isOwner(null)).toBe(false);
  });

  it('refuses every other account before asking Google', () => {
    mockState.account = 'OTHER';
    expect(requireOwner).toThrow('not available');
    mockState.account = null;
    expect(requireOwner).toThrow('not available');
    mockState.account = 'OWNER';
    expect(requireOwner).not.toThrow();
  });
});