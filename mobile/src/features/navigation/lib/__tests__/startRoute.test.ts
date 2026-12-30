import { startRoute } from '../startRoute';

const mockPreferences = { startPage: 'last', lastPage: 'marks', navigationChosen: false };

jest.mock('@/storage/preferences', () => ({ getPreferences: () => mockPreferences }));

describe('first page of the app', () => {
  it('asks for the navigation until it was chosen once', () => {
    mockPreferences.navigationChosen = false;
    expect(startRoute(false, 0)).toBe('/landing');
    expect(startRoute(false, 1)).toBe('/navigation');
    expect(startRoute(true, 1)).toBe('/navigation');
  });

  it('opens as usual afterwards', () => {
    mockPreferences.navigationChosen = true;
    expect(startRoute(false, 0)).toBe('/landing');
    expect(startRoute(false, 1)).toBe('/login');
    expect(startRoute(true, 1)).toBe('/marks');
  });
});