import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { isLastRegistrationDay } from "../lib/landings/availability";
import { unusableQuestionMessage } from "../lib/landings/custom-questions";
import { hebrewError } from "../lib/client/hebrew-error";

describe("small traps", () => {
  const now = new Date("2026-12-22T06:00:00Z");

  it("warns only on the last registration day", () => {
    assert.equal(isLastRegistrationDay({ startDate: "2026-12-22" }, now), true);
    assert.equal(isLastRegistrationDay({ startDate: "2026-12-23" }, now), false);
    assert.equal(isLastRegistrationDay({ startDate: "2026-12-21" }, now), false);
    assert.equal(isLastRegistrationDay({ startDate: "2026-12-22", courseType: "year_round" }, now), false);
    assert.equal(isLastRegistrationDay({ startDate: null }, now), false);
  });

  it("says which question would be lost instead of dropping it silently", () => {
    assert.equal(unusableQuestionMessage([]), null);
    assert.equal(unusableQuestionMessage([{ label: "שם", type: "text" }]), null);
    assert.equal(unusableQuestionMessage([{ label: "צבע", type: "single", options: ["א", "ב"] }]), null);
    assert.match(unusableQuestionMessage([{ label: "צבע", type: "single", options: ["א", " "] }]) ?? "", /צבע/);
    assert.match(unusableQuestionMessage([{ label: "צבע", type: "multi", options: ["א", "א"] }]) ?? "", /שתי תשובות/);
    assert.match(unusableQuestionMessage([{ label: "  ", type: "text" }]) ?? "", /מספר 1/);
  });

  it("never shows a technical English message", () => {
    assert.equal(hebrewError(new Error("GEMINI_API_KEY is missing"), "נכשל"), "נכשל");
    assert.equal(hebrewError(new TypeError("Failed to fetch"), "נכשל"), "נכשל");
    assert.equal(hebrewError(new Error("המועד כבר נתפס"), "נכשל"), "המועד כבר נתפס");
    assert.equal(hebrewError(undefined, "נכשל"), "נכשל");
  });
});
