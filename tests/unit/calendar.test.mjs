import assert from "node:assert/strict";
import { resolve } from "node:path";
import { test } from "node:test";
import { createJiti } from "jiti";

const jiti = createJiti(import.meta.url, { alias: { "@": resolve("src") } });
const { generateICS } = await jiti.import("../../src/shared/utils/calendar.ts");

function exportAt(t, timestamp) {
  t.mock.method(Date, "now", () => Date.parse(timestamp));
  return generateICS([
    { day: "Monday", subjects: ["CSE 101(ALH 203)"] },
    { day: "Friday", subjects: ["-", "-", "-", "-", "MAT 201"] },
  ]);
}

test("winter break exports the next teaching term with an inclusive IST end date", t => {
  const ics = exportAt(t, "2027-01-02T10:00:00+05:30");
  assert.match(ics, /DTSTART;TZID=Asia\/Kolkata:20270104T090000/);
  assert.match(ics, /DTSTART;TZID=Asia\/Kolkata:20270108T130000/);
  assert.equal(ics.match(/RRULE:FREQ=WEEKLY;UNTIL=20270430T182959Z/g)?.length, 2);
  assert.match(ics, /TRIGGER:-PT10M/);
  assert.match(ics, /DTSTART;VALUE=DATE:20270126/);
});

test("the last teaching day still belongs to the current term in India", t => {
  const ics = exportAt(t, "2026-11-29T20:00:00Z");
  assert.match(ics, /DTSTART;TZID=Asia\/Kolkata:20261130T090000/);
  assert.match(ics, /RRULE:FREQ=WEEKLY;UNTIL=20261130T182959Z/);
  assert.doesNotMatch(ics, /DTSTART;TZID=Asia\/Kolkata:20261204/);
});

test("a midweek summer start skips earlier weekdays and ends before exams", t => {
  const ics = exportAt(t, "2027-06-01T12:00:00+05:30");
  assert.match(ics, /DTSTART;TZID=Asia\/Kolkata:20270607T090000/);
  assert.match(ics, /DTSTART;TZID=Asia\/Kolkata:20270604T130000/);
  assert.match(ics, /RRULE:FREQ=WEEKLY;UNTIL=20270801T182959Z/);
});

test("an out-of-date calendar still produces a bounded series across New Year", t => {
  const ics = exportAt(t, "2028-12-31T22:00:00Z");
  assert.match(ics, /DTSTART;TZID=Asia\/Kolkata:20290101T090000/);
  assert.equal(ics.match(/RRULE:FREQ=WEEKLY;UNTIL=2029\d{4}T182959Z/g)?.length, 2);
  assert.doesNotMatch(ics, /Invalid DateTime/);
});
