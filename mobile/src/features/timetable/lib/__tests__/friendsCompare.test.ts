import { computeCommonFreeSlots, decodeTimetableShare, encodeTimetableShare } from '../friendsCompare';
import type { TimetableDay } from '@/portal/types';

describe('Friends Free QR timetable compare', () => {
  const mine: TimetableDay[] = [
    { day: 'Monday', subjects: ['CSE 101(A-101)', '', '', '', 'CSE 102(B-102)'] },
  ];
  const friend: TimetableDay[] = [
    { day: 'Monday', subjects: ['CSE 101(A-101)', 'CSE 202(C-201)', '', '', ''] },
  ];

  it('encodes into a compact SP1 share code and decodes identically', () => {
    const code = encodeTimetableShare('Teja', mine);
    expect(code.startsWith('SP1:Teja:')).toBe(true);
    expect(code.length).toBeLessThan(26);

    const decoded = decodeTimetableShare(code);
    expect(decoded?.name).toBe('Teja');
    expect(decoded?.busy[0][0]).toBe(true);
    expect(decoded?.busy[0][1]).toBe(false);
    expect(decoded?.busy[0][4]).toBe(true);
  });

  it('finds overlapping free hours and tags lunch window', () => {
    const friendDecoded = decodeTimetableShare(encodeTimetableShare('Ravi', friend))!;
    const common = computeCommonFreeSlots(mine, [{ id: 'r1', name: 'Ravi', busy: friendDecoded.busy, addedAt: 0 }]);
    const mon = common.filter(s => s.day === 'Monday');
    expect(mon.some(s => s.slotIndex === 0)).toBe(false); // both busy
    expect(mon.some(s => s.slotIndex === 1)).toBe(false); // Ravi busy
    expect(mon.some(s => s.slotIndex === 2)).toBe(true); // both free 11:00
    expect(mon.find(s => s.slotIndex === 3)?.isLunchWindow).toBe(true);
  });
});
