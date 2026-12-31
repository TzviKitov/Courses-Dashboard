import assert from "node:assert/strict";
import { test } from "node:test";
import { END_DATE_ERROR, END_TIME_ERROR, scheduleError } from "../lib/landings/schedule-check";

test("an activity cannot end before it starts", () => {
  assert.equal(scheduleError("2027-02-10", "2027-02-01"), END_DATE_ERROR);
  assert.equal(scheduleError("2027-02-10", "2027-02-10", "17:00-16:00"), END_TIME_ERROR);
  assert.equal(scheduleError("2027-02-10", "2027-02-10", "17:00-17:00"), END_TIME_ERROR);
});

test("normal and partial schedules pass", () => {
  assert.equal(scheduleError("2027-02-10", "2027-02-10", "16:00-17:00"), null);
  assert.equal(scheduleError("2027-02-10", "", "16:00"), null);
  assert.equal(scheduleError("", "2027-02-01", "-17:00"), null);
  assert.equal(scheduleError("2027-02-10", "2027-03-01", "22:00-00:00"), null);
});
