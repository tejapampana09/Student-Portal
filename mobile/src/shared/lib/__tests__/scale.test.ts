import { scaleFor, scaleStyles } from '../scale';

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
});