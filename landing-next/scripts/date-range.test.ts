import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { scheduleDatesLabel, shortDate } from "../lib/landings/date-range";

describe("course date range", () => {
  it("shows a saved ISO range the Israeli way, start first", () => {
    assert.equal(scheduleDatesLabel({ schedule: { dates: "2027-01-03 - 2027-01-24" } }), "3.1.2027 עד 24.1.2027");
  });
  it("uses start and end dates when present", () => {
    assert.equal(scheduleDatesLabel({ schedule: { startDate: "2027-01-03", endDate: "2027-01-24" } }), "3.1.2027 עד 24.1.2027");
    assert.equal(scheduleDatesLabel({ schedule: { startDate: "2027-01-03", endDate: "2027-01-03" } }), "3.1.2027");
    assert.equal(scheduleDatesLabel({ schedule: { startDate: "2027-01-03" } }), "3.1.2027");
  });
  it("Arabic uses its own word", () => {
    assert.equal(scheduleDatesLabel({ schedule: { startDate: "2027-01-03", endDate: "2027-01-24" } }, "ar"), "3.1.2027 إلى 24.1.2027");
  });
  it("leaves free text as typed", () => {
    assert.equal(scheduleDatesLabel({ schedule: { dates: "כל יום שלישי בחורף" } }), "כל יום שלישי בחורף");
    assert.equal(scheduleDatesLabel({ schedule: {} }), undefined);
    assert.equal(shortDate("soon"), "soon");
  });
});
