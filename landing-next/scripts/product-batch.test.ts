import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  COURSE_TYPE_OPTIONS,
  PROGRAM_AREA_OPTIONS,
  SECTOR_OPTIONS,
  cleanProgramAreas,
} from "../types/course";
import { getLandingAvailabilityStatus, getRegistrationState, isRegistrationClosed } from "../lib/landings/availability";
import { csvEscape } from "../lib/security/csv";

describe("program areas (מאיפה בקידום)", () => {
  it("offers the agreed list", () => {
    assert.equal(PROGRAM_AREA_OPTIONS.length, 14);
    for (const area of ["אזור דרום", "אזור מערב", "אזור מרכז", "אזור צפון", "אזור מזרח", 'מקב"ץ', "מענה", "מדיה", 'היל"ה', "חדשנות", "פיתוח מקצועי והדרכה"]) {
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

describe("registrants CSV is safe to open in a spreadsheet", () => {
  it("neutralises formulas written by registrants", () => {
    assert.equal(csvEscape("=HYPERLINK(\"http://x\")"), `"'=HYPERLINK(""http://x"")"`);
    assert.equal(csvEscape("@SUM(A1)"), `"'@SUM(A1)"`);
    assert.equal(csvEscape("-2+3"), `"'-2+3"`);
    assert.equal(csvEscape("+cmd|x"), `"'+cmd|x"`);
  });

  it("leaves normal text, phone numbers and dates alone", () => {
    assert.equal(csvEscape("דנה לוי"), "דנה לוי");
    assert.equal(csvEscape("050-123 4567"), "050-123 4567");
    assert.equal(csvEscape("+972501234567"), "+972501234567");
    assert.equal(csvEscape("2026-12-01"), "2026-12-01");
  });

  it("still quotes commas, quotes and new lines", () => {
    assert.equal(csvEscape("a,b"), '"a,b"');
    assert.equal(csvEscape('say "hi"'), '"say ""hi"""');
    assert.equal(csvEscape("שורה 1\nשורה 2"), '"שורה 1\nשורה 2"');
  });
});

describe("opening date passed vs end date passed", () => {
  const now = new Date("2026-12-10T09:00:00Z"); // 10 December in Israel

  it("is 'ended' when the end date has passed", () => {
    assert.equal(getRegistrationState({ startDate: "2026-09-01", endDate: "2026-11-30" }, now), "ended");
  });

  it("is 'closed' when the opening date has passed but the activity is not over", () => {
    assert.equal(getRegistrationState({ startDate: "2026-12-01", endDate: "2027-03-01" }, now), "closed");
    assert.equal(getRegistrationState({ startDate: "2026-12-01" }, now), "closed");
  });

  it("is 'open' before the opening date, and on it", () => {
    assert.equal(getRegistrationState({ startDate: "2027-01-05", endDate: "2027-03-01" }, now), "open");
    assert.equal(getRegistrationState({ startDate: "2026-12-10" }, now), "open");
    assert.equal(getRegistrationState({}, now), "open");
  });

  it("keeps a מענה open all year open even with an old opening date, until its end date", () => {
    assert.equal(getRegistrationState({ startDate: "2025-01-01", courseType: "year_round" }, now), "open");
    assert.equal(getRegistrationState({ startDate: "2025-01-01", endDate: "2026-01-01", courseType: "year_round" }, now), "ended");
  });

  it("gives the gallery tile the matching status", () => {
    // uses today's date, so build the dates relative to it
    const day = (offset: number) => new Date(Date.now() + offset * 86400000).toISOString().slice(0, 10);
    assert.equal(getLandingAvailabilityStatus({ startDate: day(-3), endDate: day(30) }), "registration_closed");
    assert.equal(getLandingAvailabilityStatus({ startDate: day(-30), endDate: day(-3) }), "ended");
    assert.equal(getLandingAvailabilityStatus({ startDate: day(5), endDate: day(30) }), "open");
    assert.equal(getLandingAvailabilityStatus({ startDate: day(-300), courseType: "year_round" }), "year_round");
  });
});
