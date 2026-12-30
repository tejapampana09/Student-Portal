import { mapDarkStyles, scaleFor, scaleStyles } from '../scale';

describe('scale', () => {
  it('keeps the design size on normal and large screens', () => {
    expect(scaleFor(412, 915)).toBe(1);
    expect(scaleFor(800, 1280)).toBe(1);
  });

  it('shrinks on zoomed screens but not without limit', () => {
    expect(scaleFor(338, 750)).toBeCloseTo(0.9, 2);
    expect(scaleFor(240, 600)).toBe(0.84);
    expect(scaleFor(0, 0)).toBe(1);
  });

  it('only changes sizes', () => {
    const styles = { box: { flex: 1, width: 100, height: '50%', padding: 10, borderWidth: 1, borderRadius: 20, zIndex: 50, opacity: 0.5, fontWeight: '800', color: '#FFF' } };
    expect(scaleStyles(styles, 0.9).box).toEqual({ flex: 1, width: 90, height: '50%', padding: 9, borderWidth: 1, borderRadius: 18, zIndex: 50, opacity: 0.5, fontWeight: '800', color: '#FFF' });
  });

  it('maps light surfaces and dark ink cleanly for dark mode without inverting white text or primary buttons', () => {
    const mapped = mapDarkStyles({
      page: { backgroundColor: '#F8FAFC' },
      card: { backgroundColor: '#FFFFFF', borderColor: '#E2E8F0' },
      title: { color: '#0F172A' },
      primaryBtn: { backgroundColor: '#2563EB', color: '#FFFFFF' },
    });
    expect(mapped.page.backgroundColor).toBe('#090D16');
    expect(mapped.card).toEqual({ backgroundColor: '#111827', borderColor: '#1E293B' });
    expect(mapped.title.color).toBe('#F8FAFC');
    expect(mapped.primaryBtn).toEqual({ backgroundColor: '#2563EB', color: '#FFFFFF' });
  });
});