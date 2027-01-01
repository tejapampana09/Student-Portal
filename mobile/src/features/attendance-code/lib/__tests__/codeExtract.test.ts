import { extractAttendanceCode } from '../codeExtract';

describe('Attendance code extractor', () => {
  it('matches SRMAP [A-Z][0-9]{3,6} codes accurately', () => {
    expect(extractAttendanceCode('A4829', false)).toBe('A4829');
    expect(extractAttendanceCode('code: c10245', true)).toBe('C10245');
    expect(extractAttendanceCode('Att code is k7381', true)).toBe('K7381');
    expect(extractAttendanceCode('m9921', true)).toBe('M9921');
  });

  it('avoids false positives in strict notification mode', () => {
    expect(extractAttendanceCode('Meet at Room C201', true)).toBeNull();
    expect(extractAttendanceCode('Call 9876543210 now', true)).toBeNull();
    expect(extractAttendanceCode('Roll AP24110010012', true)).toBeNull();
    expect(extractAttendanceCode('Room C201 please', false)).toBeNull();
  });
});
