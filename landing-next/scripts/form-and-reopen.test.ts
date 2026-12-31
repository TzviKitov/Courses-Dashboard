import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  answersToText,
  composeNotes,
  splitAnswers,
  unusableQuestionMessage,
  type CustomQuestion,
} from "../lib/landings/custom-questions";
import { draftFromLanding } from "../lib/landings/reopen";
import { canReuseScene } from "../lib/course/scene-signature";
import { applyCourseEdits } from "../lib/landings/edit-course";

const questions: CustomQuestion[] = [
  { id: "a", label: "בית ספר", type: "text", options: [], required: false },
  { id: "b", label: "ימים", type: "multi", options: ["א", "ב"], required: false },
];

describe("answers in columns", () => {
  it("splits saved notes back into one value per question", () => {
    const text = answersToText(questions, { a: "תיכון\nהרטוב", b: ["א", "ב"] });
    const notes = composeNotes("הערה שלי", `ראיון: יום ג\n${text}`);
    const { byId, rest } = splitAnswers(questions, notes);
    assert.deepEqual(byId, { a: "תיכון הרטוב", b: "א, ב" });
    assert.equal(rest, "הערה שלי\nראיון: יום ג");
  });

  it("keeps answers to a removed or renamed question", () => {
    const { byId, rest } = splitAnswers([questions[0]], "בית ספר: א\nשאלה ישנה: ב");
    assert.equal(byId.a, "א");
    assert.equal(rest, "שאלה ישנה: ב");
    assert.deepEqual(splitAnswers(questions, null), { byId: {}, rest: "" });
  });

  it("refuses two questions with the same wording", () => {
    const q = { label: "שם", type: "text" };
    assert.match(unusableQuestionMessage([q, q]) ?? "", /מופיעה פעמיים/);
  });
});

describe("removing the email field", () => {
  it("is saved and can be undone", () => {
    const existing = { course: { title: "א" }, form: {}, isPublic: true, price: null, startDate: null, endDate: null };
    const hidden = applyCourseEdits(existing, { hideEmail: true });
    assert.ok(hidden.ok && hidden.value.form.hideEmail === true);
    const back = applyCourseEdits({ ...existing, form: { hideEmail: true } }, { hideEmail: false });
    assert.ok(back.ok && !("hideEmail" in back.value.form));
  });
});

describe("open an activity again", () => {
  const row = {
    id: "old12345",
    course: {
      title: "היפ-הופ",
      location: "ארנונה",
      audienceCategory: "youth",
      schedule: { startDate: "2026-09-01", endDate: "2026-12-01", time: "17:00-19:00", dates: "x" },
    },
    assets: {
      bannerFullUrl: "https://x/courses/old/banner.webp",
      backgroundFullUrl: "https://x/courses/old/hero.webp",
      bannerLogos: [{ id: "l1", name: "לוגו", url: "https://x/l.png" }],
    },
    theme: { primary: "#111111", accent: "#222222", fontFamily: "Rubik" },
    form: { hideEmail: true, customQuestions: [questions[0]], paymentLink: "https://pay" },
    price: 50,
    is_public: true,
  };

  it("copies the content and leaves out the old round", () => {
    const d = draftFromLanding(row);
    assert.equal(d.reopened_from, "old12345");
    assert.equal(d.course_details.title, "היפ-הופ");
    assert.equal(d.course_details.schedule.time, "17:00-19:00");
    assert.equal(d.course_details.schedule.start_date, "");
    assert.equal(d.course_details.schedule.end_date, "");
    assert.equal(d.branding.logos?.length, 1);
    assert.equal(d.landing_config?.hide_email, true);
    assert.equal(d.landing_config?.custom_questions?.length, 1);
    assert.equal(d.landing_config?.payment_link, "https://pay");
    assert.equal(d.landing_config?.hidden, false);
    assert.equal(d.metadata?.price, 50);
  });

  it("drops the old banner and keeps the picture, ready to be drawn on again", () => {
    const d = draftFromLanding(row);
    assert.ok(!d.generated_assets.banner_url);
    assert.equal(d.generated_assets.background_url, row.assets.backgroundFullUrl);
    assert.ok(canReuseScene(d.design_preferences, d.generated_assets));
  });

  it("does not carry a flyer that has the old date written on it", () => {
    const same = "https://x/flyer.webp";
    const d = draftFromLanding({ ...row, assets: { bannerFullUrl: same, backgroundFullUrl: same } });
    assert.deepEqual(d.generated_assets, {});
  });
});
