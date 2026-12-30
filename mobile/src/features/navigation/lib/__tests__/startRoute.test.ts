import { startRoute } from '../startRoute';

const mockPreferences = { startPage: 'last', lastPage: 'marks', navigationChosen: false };

jest.mock('@/storage/preferences', () => ({ getPreferences: () => mockPreferences }));

describe('first page of the app', () => {
  it('goes straight to login when signed out, skipping landing and navigation picker', () => {
    mockPreferences.navigationChosen = false;
    expect(startRoute(false, 0)).toBe('/login');
    expect(startRoute(false, 1)).toBe('/login');
  });

  it('opens the preferred tab when signed in', () => {
    expect(startRoute(true, 0)).toBe('/marks');
    expect(startRoute(true, 1)).toBe('/marks');
  });
});