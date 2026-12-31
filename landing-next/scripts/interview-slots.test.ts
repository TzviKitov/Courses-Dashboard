import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { cleanInterviewConfig, formatSlot, generateSlots, israelToDate } from "../lib/landings/interview-slots";

describe("interview slots", () => {
  it("converts Israel time to the exact instant in winter and summer", () => {
    assert.equal(israelToDate("2027-01-05", "16:00").toISOString(), "2027-01-05T14:00:00.000Z"); // UTC+2
    assert.equal(israelToDate("2027-07-05", "16:00").toISOString(), "2027-07-05T13:00:00.000Z"); // UTC+3
  });

  it("cuts a window into slots that end by the window's end", () => {
    const slots = generateSlots({ slotMinutes: 20, windows: [{ date: "2027-01-05", from: "16:00", to: "17:00" }] });
    assert.equal(slots.length, 3);
    assert.equal(slots[0].startsAt, "2027-01-05T14:00:00.000Z");
    assert.equal(slots[2].endsAt, "2027-01-05T15:00:00.000Z");
    // 50 minutes with 20-minute slots: two fit, the third would run over
    assert.equal(generateSlots({ slotMinutes: 20, windows: [{ date: "2027-01-05", from: "16:00", to: "16:50" }] }).length, 2);
  });

  it("cleans the config: bad rows dropped, sorted, no duplicates, sensible length", () => {
    const c = cleanInterviewConfig({
      slotMinutes: 17,
      windows: [
        { date: "2027-01-06", from: "10:00", to: "12:00" },
        { date: "2027-01-05", from: "16:00", to: "17:00" },
        { date: "2027-01-05", from: "16:00", to: "17:00" },
        { date: "bad", from: "10:00", to: "12:00" },
        { date: "2027-01-07", from: "12:00", to: "10:00" },
        { date: "2027-01-08", from: "25:00", to: "26:00" },
      ],
    });
    assert.equal(c.slotMinutes, 20);
    assert.deepEqual(c.windows.map((w) => w.date), ["2027-01-05", "2027-01-06"]);
    assert.deepEqual(cleanInterviewConfig(null), { slotMinutes: 20, windows: [] });
  });

  it("shows a slot in Israel time", () => {
    const text = formatSlot("2027-01-05T14:20:00.000Z");
    assert.match(text, /5\.1\.2027/);
    assert.match(text, /16:20/);
  });
});
