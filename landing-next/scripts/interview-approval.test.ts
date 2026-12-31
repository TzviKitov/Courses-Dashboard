import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { buildIcs, buildPendingReminders } from "../lib/email/interview-invite";
import { cleanInterviewAnswers } from "../lib/landings/interview-answers";
import { interviewColumns } from "../lib/landings/interview-export";
import { registrationDetails, samePerson } from "../lib/landings/interview-person";
import { withInterviewLine } from "../lib/landings/interview-records";

describe("interview approval", () => {
  const base = { uid: "interview-1@abuyoyo", startsAt: "2027-01-12T14:40:00.000Z", endsAt: "2027-01-12T15:00:00.000Z", title: "ראיון, עם; נועה", now: new Date("2027-01-01T00:00:00Z") };

  it("builds a calendar file with exact times and escaped text", () => {
    const ics = buildIcs(base);
    assert.match(ics, /DTSTART:20270112T144000Z\r\n/);
    assert.match(ics, /DTEND:20270112T150000Z\r\n/);
    assert.match(ics, /METHOD:PUBLISH/);
    assert.ok(ics.replace(/\r\n /g, "").includes("SUMMARY:ראיון\\, עם\\; נועה"));
    for (const line of ics.split("\r\n")) assert.ok(Buffer.byteLength(line, "utf8") <= 75, line);
  });

  it("cancels under the same uid, and a later file replaces the earlier one", () => {
    const later = buildIcs({ ...base, cancelled: true, now: new Date("2027-01-02T00:00:00Z") });
    assert.match(later, /METHOD:CANCEL/);
    assert.match(later, /UID:interview-1@abuyoyo/);
    const seq = (s: string) => Number(/SEQUENCE:(\d+)/.exec(s)![1]);
    assert.ok(seq(later) > seq(buildIcs(base)));
  });

  it("sends one reminder per guide with all their activities", () => {
    const mails = buildPendingReminders(
      [
        { recipient: "a@x.co", landingId: "one", title: "היפ הופ", count: 2 },
        { recipient: "a@x.co", landingId: "two", title: "<b>", count: 1 },
        { recipient: "b@x.co", landingId: "one", title: "היפ הופ", count: 1 },
      ],
      "https://site"
    );
    assert.equal(mails.length, 2);
    assert.equal(mails[0].subject, "3 ראיונות מחכים לאישור שלך");
    assert.equal(mails[1].subject, "ראיון אחד מחכה לאישור שלך");
    assert.ok(mails[0].html.includes("https://site/dashboard/my/two/interviews"));
    assert.ok(!mails[0].html.includes("<b>"));
  });

  it("keeps the interview line of the notes current without losing answers", () => {
    assert.equal(withInterviewLine("ראיון: ישן\n---\nבית ספר: זיו", "ראיון: חדש"), "---\nראיון: חדש\nבית ספר: זיו");
    assert.equal(withInterviewLine(null, "ראיון: חדש"), "ראיון: חדש");
    assert.equal(withInterviewLine("שלום", "ראיון: חדש"), "שלום\nראיון: חדש");
  });

  it("keeps only short text answers", () => {
    const out = cleanInterviewAnswers({ q1: "כן", _notes: "x".repeat(3000), "bad key": "a", q2: 5, q3: "" });
    assert.deepEqual(Object.keys(out), ["q1", "_notes"]);
    assert.equal(out._notes.length, 2000);
  });

  it("puts time, state, answers and notes in the file, answers only for who may see them", () => {
    const data = {
      questions: [{ id: "q1", label: "למה?", type: "text" as const, options: [], required: false }],
      slots: new Map([["a", { startsAt: "2027-01-12T14:40:00.000Z", approved: true }]]),
      records: new Map([["b", { unavailable: true, note: "לומדת", answers: { q1: "כן", _notes: "נלהבת" } }]]),
    };
    const all = interviewColumns(data, true);
    assert.deepEqual(all.header, ["מועד ראיון", "מצב הראיון", "הערת זמינות", "ראיון: למה?", "הערות מהראיון"]);
    assert.equal(all.row("a")[1], "אושר");
    assert.deepEqual(all.row("b").slice(1), ["אף מועד לא מתאים", "לומדת", "כן", "נלהבת"]);
    assert.equal(all.row("c").length, all.header.length);
    assert.equal(interviewColumns(data, false).row("b").includes("נלהבת"), false);
    assert.deepEqual(interviewColumns({ questions: data.questions, slots: new Map(), records: new Map() }, true).header, []);
  });

  it("shows the registration answers, and matches an earlier registration only by phone and name", () => {
    const form = { customQuestions: [{ id: "q1", label: "בית ספר?", type: "text", options: [], required: false }] };
    const row = { id: "a", full_name: "עדן בדיקה", phone: "050-1111111", notes: "בית ספר?: זיו\nראיון: מחר", birth_year: 2011 };
    assert.deepEqual(registrationDetails(form, row).map((d) => d.value), ["2011", "זיו"]);
    assert.equal(samePerson(row, { ...row, id: "b", phone: "+972501111111" }), true);
    assert.equal(samePerson(row, { ...row, id: "c", full_name: "אח של עדן" }), false);
  });
});
