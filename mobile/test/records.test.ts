import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  checked,
  expired,
  forecast,
  synchronize,
  campusNow,
  remindersFor,
  needed,
  scheduleFor,
  earlier,
  type Reader,
} from '../src/academics';
import { sample } from '../src/sample';
import { parseHourly, readDate } from '../src/portal/pages/hourly';
import { parseMarks } from '../src/portal/pages/marks';
import { parseResults } from '../src/portal/pages/results';
import { parseToday } from '../src/portal/pages/today';
import { gpaFromTotals, resultTotals, subjectTotals, parseSemesterNumber } from '../src/gpa';
const tr = (...values: string[]) => '<tr>' + values.map((v) => '<td>' + v + '</td>').join('') + '</tr>';
const html: Record<string, string> = {
  '1': '<table>' + tr('Register No.', ':', 'DEMO') + tr('Semester', ':', 'IV') + '</table>',
  '2': '<table class="table-striped">' + tr('IV', 'CSE 240', 'Algorithms', '4') + '</table>',
  '3':
    '<table id="tblSubjectWiseAttendance">' +
    tr('CSE 240', 'Algorithms', '40', '30', '10', '2', '75', '5', '80') +
    '</table>',
  '10':
    '<table>' +
    tr('Monday', 'CSE 240(A-101)', '') +
    tr('CSE 240', 'Algorithms', '3-0-2', 'Professor', 'A-101') +
    '</table>',
  '6': 'CGPA : 8.71<table>' + tr('III', '1', 'CSE 240', 'Algorithms', '4', 'A+', '9', '', '') + '</table>',
  '33': '<div class="row"><div>01-Jan-2026</div><div>Thursday</div><div>2</div><div>Algorithms</div><div>P</div></div>',
};
const read: Reader = async (id) => html[id];
const instant = new Date('2026-12-28T03:10:00Z');
test('academic overview uses SRM reports and reads venue, credit, marks and session owner', async () => {
  const { next, failed } = await synchronize(read, null, [], instant);
  assert.deepEqual(failed, []);
  assert.equal(next.profile.registerNo, 'DEMO');
  assert.equal(next.schedule.subjects[0].credit, '4');
  assert.equal(scheduleFor(next.schedule, 'Monday')[0].room, 'A-101');
  assert.equal(next.attendance[0].od_ml_taken, '2');
  assert.equal(parseResults(html[6]).rows[0].grade, 'A+');
  assert.equal(parseToday(html[33])[0].hour, '2');
});
test('an interrupted refresh retains old data and the time of its last success', async () => {
  const a = (await synchronize(read, null, [], instant)).next;
  const { next, failed } = await synchronize(async (id) => (id === '3' ? 'invalid' : read(id)), a, [
    'attendance',
    'today',
  ]);
  assert.deepEqual(failed, ['attendance']);
  assert.equal(next.updated.attendance, instant.getTime());
  assert.equal(next.attendance.length, 1);
  assert.deepEqual(needed(a, ['attendance', 'schedule'], instant.getTime() + 125000), ['attendance']);
});
test('an expired page never overwrites a local record', async () => {
  assert.throws(() => checked('<title>SRM AP Student Login</title>'), expired);
  await assert.rejects(
    synchronize(async (id) => (id === '10' ? 'Session expired' : read(id)), null, []),
    expired,
  );
});
test('different registration cannot be mixed with the cached account', async () => {
  await assert.rejects(synchronize(read, sample(), ['results']), expired);
});
test('attendance history keeps only the most recent snapshot on the same IST day', async () => {
  const a = (await synchronize(read, null, [], instant)).next;
  const b = await synchronize(read, a, ['attendance'], instant);
  assert.equal(b.next.history.length, 1);
  const c = await synchronize(read, a, ['attendance'], new Date('2026-12-28T18:30:00Z'));
  assert.equal(c.next.history.length, 2);
  assert.equal(c.next.history[0].date, '2026-12-29');
});
test('75% threshold and existing duty credit stay stable for future classes', () => {
  const row = sample().attendance[1];
  assert.equal(forecast(row).canSkip, 0);
  assert.equal(forecast(row, 0, 1).attendMore, 3);
  assert.equal(forecast(row, 3, 1).percent, 75);
  assert.equal(
    forecast({ ...row, classes_conducted: '40', attendance_percentage: '80' }, 0, 2).counted,
    32,
  );
});
test('hourly statuses handle blanks, class names and colspans', () => {
  const r = parseHourly(
    '<table class="att-table"><tr><th>Attendance Date</th><th>1</th><th>2</th></tr><tr><td>1-Dec-2026</td><td class="OD" colspan="2"></td></tr>' +
      tr('02-12-2026', 'Present', '-') +
      '</table>',
  );
  assert.deepEqual(r.days[0].periods, ['P', null]);
  assert.deepEqual(r.days[1].periods, ['OD', 'OD']);
  assert.equal(readDate('31-02-2026'), null);
});
test('actual marks and past semester results come from separate reports', async () => {
  const r = parseMarks(
    '<table class="table table-striped table-bordered">' +
      tr('CSE 204', 'Algorithms', '40', '50') +
      '</table>',
  );
  assert.equal(r[0].marks_obtained, '40');
  assert.equal(
    (
      await earlier(
        async () => '<table>' + tr('II', 'MAT 101', 'Calculus', 'Mid', '15', '20') + '</table>',
        '2',
      )
    )[0].component_type,
    'Mid',
  );
  await assert.rejects(earlier(read, '2&ids=1'));
});
test('uses credits, supports Roman semesters and excludes the current term', () => {
  const prev = resultTotals(
    [
      { semester: 'I', credit: '20', grade_points: '8' },
      { semester: 'II', credit: '24', grade_points: '5' },
    ],
    parseSemesterNumber('II Semester'),
  );
  const now = subjectTotals([{ credits: 24, grade: 'A+' }]);
  assert.equal(
    gpaFromTotals({ credits: prev.credits + now.credits, gradePoints: prev.gradePoints + now.gradePoints }),
    '8.55',
  );
});
test('class reminders use IST, skip free periods and are limited to one week', () => {
  const r = remindersFor(sample().schedule, instant);
  assert.equal(r[0].at.toISOString(), '2026-12-28T03:20:00.000Z');
  assert.equal(r.length, 30);
  assert.equal(campusNow(new Date('2026-12-31T18:31:00Z')).date, '2027-01-01');
});
