import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  COURSE_TYPE_OPTIONS,
  PROGRAM_AREA_OPTIONS,
  SECTOR_OPTIONS,
  cleanProgramAreas,
} from "../types/course";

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
