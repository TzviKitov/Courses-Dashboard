import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  COURSE_TYPE_OPTIONS,
  PROGRAM_AREA_OPTIONS,
  SECTOR_OPTIONS,
  cleanProgramAreas,
} from "../types/course";
import { isRegistrationClosed } from "../lib/landings/availability";

describe("program areas (מאיפה בקידום)", () => {
  it("offers the agreed list", () => {
    assert.equal(PROGRAM_AREA_OPTIONS.length, 11);
    for (const area of ["אזור דרום", "אזור מערב", "אזור מרכז", "אזור צפון", "אזור מזרח", 'מקב"ץ', "מענה", "מדיה"]) {
      assert.ok(PROGRAM_AREA_OPTIONS.includes(area), area);
    }
  });

  it("keeps only known values, in list order, without duplicates", () => {
    assert.deepEqual(cleanProgramAreas(["מדיה", "אזור דרום", "לא קיים", "אזור דרום"]), ["אזור דרום", "מדיה"]);
    assert.deepEqual(cleanProgramAreas("אזור דרום"), []);
    assert.deepEqual(cleanProgramAreas(undefined), []);
  });
});

describe("labels", () => {
  it("has the religious sector", () => {
    assert.ok(SECTOR_OPTIONS.some((o) => o.value === "religious" && o.label === "דתי"));
  });

  it("names the year-round type 'מענה' and keeps its stored value", () => {
    const t = COURSE_TYPE_OPTIONS.find((o) => o.value === "year_round");
    assert.ok(t && t.label.startsWith("מענה"));
  });
});

describe("registration closes after the end date", () => {
  const now = new Date("2026-12-10T09:00:00Z"); // 10 December in Israel

  it("is closed when the end date has passed", () => {
    assert.equal(isRegistrationClosed("2026-12-09", now), true);
    assert.equal(isRegistrationClosed("2025-01-01", now), true);
  });

  it("is open on the end date itself and before it", () => {
    assert.equal(isRegistrationClosed("2026-12-10", now), false);
    assert.equal(isRegistrationClosed("2027-01-01", now), false);
  });

  it("stays open with no end date (a מענה open all year)", () => {
    assert.equal(isRegistrationClosed(undefined, now), false);
    assert.equal(isRegistrationClosed(null, now), false);
    assert.equal(isRegistrationClosed("", now), false);
  });
});
