import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  MAX_QUESTIONS,
  answersToText,
  cleanQuestions,
  composeNotes,
  validateAnswers,
  type CustomQuestion,
} from "../lib/landings/custom-questions";
import { buildRegistrationConfirmation } from "../lib/email/registrant-emails";

const questions: CustomQuestion[] = [
  { id: "q1", label: "מה הניסיון שלך?", type: "text", options: [], required: true },
  { id: "q2", label: "איזה יום נוח?", type: "single", options: ["ראשון", "שלישי"], required: true },
  { id: "q3", label: "מה מעניין אותך?", type: "multi", options: ["צילום", "עריכה", "קול"], required: false },
];

describe("custom registration questions: cleaning", () => {
  it("keeps good questions and drops unusable ones", () => {
    const out = cleanQuestions([
      { label: "טקסט", type: "text", required: true },
      { label: "", type: "text" },
      { label: "סוג לא מוכר", type: "date" },
      { label: "בחירה עם אפשרות אחת", type: "single", options: ["רק אחת"] },
      { label: "בחירה", type: "single", options: ["א", "ב", "א", " "] },
      "garbage",
    ]);
    assert.deepEqual(
      out.map((q) => [q.label, q.type, q.options, q.required]),
      [
        ["טקסט", "text", [], true],
        ["בחירה", "single", ["א", "ב"], false],
      ]
    );
  });

  it("gives every question a unique safe id and caps the list", () => {
    const many = Array.from({ length: MAX_QUESTIONS + 5 }, (_, i) => ({ id: "same", label: `ש${i}`, type: "text" }));
    const out = cleanQuestions(many);
    assert.equal(out.length, MAX_QUESTIONS);
    assert.equal(new Set(out.map((q) => q.id)).size, MAX_QUESTIONS);
    assert.ok(out.every((q) => /^[a-z0-9_-]+$/i.test(q.id)));
  });
});

describe("custom registration questions: answers", () => {
  it("accepts valid answers", () => {
    const r = validateAnswers(questions, { q1: " שנתיים ", q2: "שלישי", q3: ["קול", "צילום"] });
    assert.ok(r.ok);
    if (r.ok) assert.deepEqual(r.answers, { q1: "שנתיים", q2: "שלישי", q3: ["צילום", "קול"] });
  });

  it("requires the required ones and allows skipping the optional one", () => {
    assert.equal(validateAnswers(questions, { q2: "ראשון" }).ok, false);
    assert.equal(validateAnswers(questions, { q1: "כן" }).ok, false);
    assert.ok(validateAnswers(questions, { q1: "כן", q2: "ראשון" }).ok);
  });

  it("rejects a choice that is not on the list", () => {
    assert.equal(validateAnswers(questions, { q1: "כן", q2: "רביעי" }).ok, false);
    assert.equal(validateAnswers(questions, { q1: "כן", q2: "ראשון", q3: ["נגינה"] }).ok, false);
  });

  it("ignores answers to questions that do not exist", () => {
    const r = validateAnswers(questions, { q1: "כן", q2: "ראשון", hack: "x" });
    assert.ok(r.ok);
    if (r.ok) assert.equal("hack" in r.answers, false);
  });

  it("writes readable lines and keeps the registrant's own note first", () => {
    const r = validateAnswers(questions, { q1: "כן", q2: "ראשון", q3: ["צילום", "קול"] });
    assert.ok(r.ok);
    if (r.ok) {
      const text = answersToText(questions, r.answers);
      assert.equal(text, "מה הניסיון שלך?: כן\nאיזה יום נוח?: ראשון\nמה מעניין אותך?: צילום, קול");
      assert.equal(composeNotes("יום ג אחה״צ", text), `יום ג אחה״צ\n---\n${text}`);
      assert.equal(composeNotes("", text), text);
      assert.equal(composeNotes("רק הערה", ""), "רק הערה");
      assert.equal(composeNotes(null, ""), null);
    }
  });
});

describe("confirmation email to a registrant", () => {
  it("names the activity, shows the details and escapes everything", () => {
    const mail = buildRegistrationConfirmation({
      fullName: "דנה <b>",
      course: { title: "סדנת צילום & עריכה", location: "ירושלים", schedule: { dates: "01.02.2027", time: "19:00" } },
      landingId: "abc123",
      baseUrl: "https://example.org/",
    });
    assert.ok(mail.subject.includes("סדנת צילום & עריכה"));
    assert.ok(mail.html.includes("סדנת צילום &amp; עריכה"));
    assert.ok(!mail.html.includes("<b>"));
    assert.match(mail.html, /href="https:\/\/example\.org\/l\/abc123"/);
    assert.ok(mail.text.includes("ירושלים"));
  });
});
