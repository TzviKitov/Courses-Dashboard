"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { useToast } from "@/components/ui/Toast";
import { Switch } from "@/components/ui/Switch";
import {
  COURSE_AUDIENCE_OPTIONS,
  COURSE_TYPE_OPTIONS,
  GENDER_SEPARATION_OPTIONS,
  SECTOR_OPTIONS,
} from "@/types/course";
import type { CustomQuestion } from "@/lib/landings/custom-questions";
import { CustomQuestionsEditor } from "@/components/course/CustomQuestionsEditor";
import { InterviewTimes } from "@/components/dashboard/InterviewTimes";
import { cleanInterviewConfig, type InterviewConfig } from "@/lib/landings/interview-time";
import { hebrewError } from "@/lib/client/hebrew-error";
import { unusableQuestionMessage } from "@/lib/landings/custom-questions";
import { getRegistrationState } from "@/lib/landings/availability";
import { ProgramAreaPicker } from "@/components/course/ProgramAreaPicker";

export interface EditCourseValues {
  title: string;
  subtitle: string;
  description: string;
  extendedDescription: string;
  faqText: string;
  syllabusText: string;
  location: string;
  duration: string;
  ageRange: string;
  instructorName: string;
  organization: string;
  programAreas: string[];
  role: string;
  contactPhone: string;
  contactEmail: string;
  showContactPublicly: boolean;
  startDate: string;
  endDate: string;
  interviewDate: string;
  time: string;
  days: string;
  price: string;
  paymentLink: string;
  requiresInterview: boolean;
  notifyRegistrants: boolean;
  sector: string;
  courseType: string;
  audienceCategory: string;
  genderSeparation: string;
  customQuestions: CustomQuestion[];
  hideEmail: boolean;
  hidden: boolean;
}

const inputClass =
  "w-full h-12 px-4 rounded-lg border border-gray-200 bg-white text-gray-900 focus:ring-2 focus:ring-course focus:border-transparent outline-none transition-all placeholder:text-gray-400";
const areaClass =
  "w-full p-4 rounded-lg border border-gray-200 bg-white text-gray-900 focus:ring-2 focus:ring-course focus:border-transparent outline-none transition-all placeholder:text-gray-400";

export function EditCourseForm({
  landingId,
  initial,
  initialInterviewQuestions = [],
  initialStageQuestions = { finish: [], follow: [] },
  initialInterview = { slotMinutes: 20, windows: [] },
  hiddenLocked,
}: {
  landingId: string;
  initial: EditCourseValues;
  initialInterviewQuestions?: CustomQuestion[];
  /** The guides' own questions everyone gets at completion and follow-up. */
  initialStageQuestions?: Record<"finish" | "follow", CustomQuestion[]>;
  initialInterview?: InterviewConfig;
  /** Courses for guides are always hidden. */
  hiddenLocked: boolean;
}) {
  const router = useRouter();
  const { toast } = useToast();
  const [v, setV] = useState<EditCourseValues>(initial);
  const [interviewQuestions, setInterviewQuestions] = useState(initialInterviewQuestions);
  const [stageQuestions, setStageQuestions] = useState(initialStageQuestions);
  const [interview, setInterview] = useState(initialInterview);
  const [isPending, startTransition] = useTransition();

  const regState = getRegistrationState({
    startDate: v.startDate,
    endDate: v.endDate,
    courseType: v.courseType,
  });

  const set = <K extends keyof EditCourseValues>(key: K, value: EditCourseValues[K]) =>
    setV((prev) => ({ ...prev, [key]: value }));

  const field = (
    key: keyof EditCourseValues,
    label: string,
    opts: { type?: string; ltr?: boolean; required?: boolean } = {}
  ) => (
    <label className="flex flex-col gap-2">
      <span className="text-sm font-semibold text-gray-900">{label}</span>
      <input
        type={opts.type ?? "text"}
        value={String(v[key])}
        onChange={(e) => set(key, e.target.value as never)}
        dir={opts.ltr ? "ltr" : undefined}
        required={opts.required}
        className={inputClass}
      />
    </label>
  );

  const choice = (
    key: "sector" | "courseType" | "audienceCategory" | "genderSeparation",
    label: string,
    options: { value: string; label: string }[],
    emptyLabel?: string
  ) => (
    <label className="flex flex-col gap-2">
      <span className="text-sm font-semibold text-gray-900">{label}</span>
      <select
        value={v[key]}
        onChange={(e) => set(key, e.target.value as never)}
        className={inputClass}
      >
        {emptyLabel !== undefined && <option value="">{emptyLabel}</option>}
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    </label>
  );

  const area = (
    key: keyof EditCourseValues,
    label: string,
    rows: number,
    hint?: string
  ) => (
    <label className="flex flex-col gap-2">
      <span className="text-sm font-semibold text-gray-900">{label}</span>
      {hint && <span className="text-xs text-gray-500">{hint}</span>}
      <textarea
        rows={rows}
        value={String(v[key])}
        onChange={(e) => set(key, e.target.value as never)}
        className={areaClass}
      />
    </label>
  );

  const save = (e: React.FormEvent) => {
    e.preventDefault();
    const questionProblem = unusableQuestionMessage(v.customQuestions) ||
      unusableQuestionMessage(interviewQuestions) ||
      unusableQuestionMessage(stageQuestions.finish) ||
      unusableQuestionMessage(stageQuestions.follow);
    if (questionProblem) {
      toast(questionProblem, "error");
      return;
    }
    startTransition(async () => {
      try {
        const r = await fetch(`/api/landings/${landingId}/details`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            ...v,
            price: v.price.trim() === "" ? null : Number(v.price),
          }),
        });
        const data = await r.json().catch(() => ({}));
        if (!r.ok || !data.success) throw new Error(data.error || "השמירה נכשלה");
        // only complete days are sent; the calendar rebuilds the free times from them
        const times = cleanInterviewConfig(interview);
        if (v.requiresInterview && JSON.stringify(times) !== JSON.stringify(cleanInterviewConfig(initialInterview))) {
          const q = await fetch(`/api/landings/${landingId}/interview`, {
            method: "PUT",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ enabled: true, config: times }),
          });
          if (!q.ok) throw new Error("פרטי המענה נשמרו, אבל מועדי הראיון לא. נסו לשמור שוב.");
        }
        if (JSON.stringify(interviewQuestions) !== JSON.stringify(initialInterviewQuestions)) {
          const q = await fetch(`/api/landings/${landingId}/interview/questions`, {
            method: "PUT",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ questions: interviewQuestions }),
          });
          if (!q.ok) throw new Error("פרטי המענה נשמרו, אבל שאלות הראיון לא. נסו לשמור שוב.");
        }
        for (const stage of ["finish", "follow"] as const) {
          if (JSON.stringify(stageQuestions[stage]) === JSON.stringify(initialStageQuestions[stage])) continue;
          const q = await fetch(`/api/landings/${landingId}/followup/questions`, {
            method: "PUT",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ stage, questions: stageQuestions[stage], known: initialStageQuestions[stage].map((x) => x.id) }),
          });
          if (!q.ok) throw new Error("פרטי המענה נשמרו, אבל שאלות הסיום והמעקב לא. נסו לשמור שוב.");
        }
        toast("השינויים נשמרו", "success");
        router.push(`/dashboard/my/${landingId}`);
        router.refresh();
      } catch (err) {
        toast(hebrewError(err, "השמירה נכשלה. נסו שוב."), "error");
      }
    });
  };

  const toggle = (
    key: "requiresInterview",
    label: string,
    hint: string
  ) => (
    <div className="flex items-start justify-between gap-3">
      <span>
        <span className="block text-sm font-semibold text-gray-900">{label}</span>
        <span className="block text-xs text-gray-500">{hint}</span>
      </span>
      <Switch label={label} checked={v[key]} onChange={(checked) => set(key, checked)} />
    </div>
  );

  return (
    <form onSubmit={save} className="space-y-6 max-w-3xl">
      <section className="rounded-2xl border border-gray-200 bg-white p-5 space-y-4">
        <h2 className="text-base font-bold text-gray-900">פרטי המענה</h2>
        {field("title", "שם המענה", { required: true })}
        {field("subtitle", "כותרת משנה לפלאייר (לא מופיעה בדף, משפיעה על הבאנר הבא)")}
        {area("description", "תיאור קצר (מופיע בדף הנחיתה)", 3)}
        {area(
          "extendedDescription",
          "מידע נוסף על המענה",
          6,
          "שורה שמסתיימת בנקודתיים היא כותרת, ושורות שמתחילות ב־• יופיעו כמשבצות"
        )}
        {area("faqText", "שאלות נפוצות", 5)}
        {area("syllabusText", "סילבוס / שלבי התכנית", 5)}
      </section>

      <section className="rounded-2xl border border-gray-200 bg-white p-5 space-y-4">
        <h2 className="text-base font-bold text-gray-900">סוג, קהל ומגזר</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {choice("courseType", "סוג", COURSE_TYPE_OPTIONS, "לא נבחר")}
          {choice("audienceCategory", "קהל יעד", COURSE_AUDIENCE_OPTIONS)}
          {choice("sector", "מגזר", SECTOR_OPTIONS, "לא נבחר")}
          {choice("genderSeparation", "הפרדה מגדרית", GENDER_SEPARATION_OPTIONS, "לא נבחר")}
        </div>
      </section>

      <section className="rounded-2xl border border-gray-200 bg-white p-5 space-y-4">
        <h2 className="text-base font-bold text-gray-900">מתי ואיפה</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {field("startDate", "תאריך פתיחה", { type: "date", ltr: true })}
          {field("endDate", "תאריך סיום", { type: "date", ltr: true })}
          {regState === "ended" && (
            <p role="status" className="sm:col-span-2 text-xs rounded-lg bg-amber-50 border border-amber-200 text-amber-900 p-2">
              תאריך הסיום עבר: הפעילות מסומנת כהסתיימה והדף לא מציג טופס הרשמה. להחזרה להרשמה, העבירו את תאריך הסיום קדימה (או רוקנו אותו למענה שפתוח כל השנה).
            </p>
          )}
          {regState === "closed" && (
            <p role="status" className="sm:col-span-2 text-xs rounded-lg bg-amber-50 border border-amber-200 text-amber-900 p-2">
              תאריך הפתיחה עבר: הדף מסומן &quot;ההרשמה נסגרה&quot;. אפשר להוסיף נרשמים ידנית בעמוד &quot;נרשמים&quot;, או להעביר את תאריך הפתיחה קדימה.
            </p>
          )}
          {field("interviewDate", "תאריך ראיונות", { type: "date", ltr: true })}
          {field("time", "שעות")}
          {field("days", "ימים")}
          {field("duration", "משך")}
          {field("location", "מיקום")}
          {field("ageRange", "טווח גילאים")}
        </div>
      </section>

      <section className="rounded-2xl border border-gray-200 bg-white p-5 space-y-4">
        <h2 className="text-base font-bold text-gray-900">איש קשר ותשלום</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {field("instructorName", "שם המדריך")}
          {field("role", "תפקיד")}
          {field("organization", "שם הארגון (אם יש)")}
          {field("contactPhone", "טלפון", { type: "tel", ltr: true })}
          {field("contactEmail", "מייל", { type: "email", ltr: true })}
          <div className="sm:col-span-2 flex items-start justify-between gap-3">
            <span>
              <span className="block text-sm font-semibold text-gray-900">הצגת פרטי איש הקשר באתר לנוער</span>
              <span className="block text-xs text-gray-500">
                {v.showContactPublicly
                  ? "דלוק: הטלפון של איש הקשר מופיע בדף המענה לכולם."
                  : "כבוי: הפרטים לא מוצגים לנוער. רכזים ומדריכים מחוברים רואים אותם, עם סימון שהם לצוות בלבד."}
                {" "}
                אפשר לכתוב כאן גם את הפרטים של רכז או רכזת אחרים.
              </span>
            </span>
            <Switch
              label="הצגת פרטי איש הקשר באתר לנוער"
              checked={v.showContactPublicly}
              onChange={(checked) => set("showContactPublicly", checked)}
            />
          </div>
          {field("price", "מחיר (ש״ח)", { type: "number", ltr: true })}
          <ProgramAreaPicker value={v.programAreas} onChange={(next) => set("programAreas", next)} />
        </div>
        {field("paymentLink", "לינק תשלום", { type: "url", ltr: true })}
      </section>

      <section className="rounded-2xl border border-gray-200 bg-white p-5 space-y-4">
        <h2 className="text-base font-bold text-gray-900">הרשמה ופרסום</h2>
        {toggle(
          "requiresInterview",
          "נדרש ראיון קבלה",
          "הנרשמים יבחרו מועד פנוי מתוך הזמנים שתפתחו כאן"
        )}
        {v.requiresInterview && (
          <div id="interview-questions" className="scroll-mt-24 space-y-4 rounded-xl border border-gray-200 p-4">
            <div>
              <span className="block text-sm font-semibold text-gray-900 mb-2">מתי אתם פנויים לראיין?</span>
              <InterviewTimes value={interview} onChange={setInterview} />
              <span className="block text-xs text-gray-500 mt-2">מועדים שכבר נתפסו לא נמחקים, גם אם מסירים את היום.</span>
            </div>
            <div>
            <span className="block text-sm font-semibold text-gray-900">מה תשאלו בראיון?</span>
            <span className="block text-xs text-gray-500 mb-3">אותן שאלות לכל המועמדים. רק המדריכים רואים אותן, ובכל כרטיס יש גם הערות חופשיות.</span>
            <CustomQuestionsEditor value={interviewQuestions} onChange={setInterviewQuestions} questionsOnly />
            </div>
          </div>
        )}
        {(
          [
            ["finish", "שאלות לסיום", "מה תרצו לתעד על כל משתתף בסוף המענה."],
            ["follow", "שאלות להשמה / מעקב", "מה תרצו לדעת על כל משתתף כמה חודשים אחרי."],
          ] as const
        ).map(([stage, title, hint]) => (
          <div key={stage} id={`${stage}-questions`} className="scroll-mt-24">
            <span className="block text-sm font-semibold text-gray-900">{title}</span>
            <span className="block text-xs text-gray-500 mb-3">{hint} אפשר להוסיף גם אחר כך, מתוך הכרטיס.</span>
            <CustomQuestionsEditor value={stageQuestions[stage]} onChange={(next) => setStageQuestions((cur) => ({ ...cur, [stage]: next }))} questionsOnly />
          </div>
        ))}
        <div className="flex items-start justify-between gap-3">
          <span>
            <span className="block text-sm font-semibold text-gray-900">שליחת הודעת אישור לנרשמים</span>
            <span className="block text-xs text-gray-500">
              {v.notifyRegistrants
                ? "פעיל: מי שנרשם עם חשבון שיש לו מייל (Google או מייל) יקבל מייל אישור עם פרטי הפעילות. מי שנרשם ב-SMS בלבד לא יקבל."
                : "כבוי: לא נשלחת שום הודעה לנרשמים."}
            </span>
          </span>
          <Switch
            label="שליחת הודעת אישור לנרשמים"
            checked={v.notifyRegistrants}
            onChange={(checked) => set("notifyRegistrants", checked)}
          />
        </div>
        <div>
          <span className="block text-sm font-semibold text-gray-900">טופס ההרשמה</span>
          <span className="block text-xs text-gray-500 mb-3">
            ארבעה שדות קבועים, ואפשר להוסיף שאלות. שינוי חל על הרשמות חדשות. אם משנים נוסח של שאלה, תשובות ישנות עוברות לעמודת ההערות.
          </span>
          <CustomQuestionsEditor
            value={v.customQuestions}
            onChange={(next) => set("customQuestions", next)}
            hideEmail={v.hideEmail}
            onHideEmailChange={(next) => set("hideEmail", next)}
          />
        </div>
        <div className="flex items-start justify-between gap-3">
          <span>
            <span className="block text-sm font-semibold text-gray-900">הצגה בגלריה</span>
            <span className="block text-xs text-gray-500">
              {hiddenLocked
                ? "מענה למדריכים אף פעם לא מופיע בגלריה."
                : "כשזה כבוי המענה לא מופיע בגלריה, ומי שיש לו את הקישור יכול להיכנס ולהירשם."}
            </span>
          </span>
          <Switch
            label="הצגה בגלריה"
            checked={!v.hidden && !hiddenLocked}
            disabled={hiddenLocked}
            onChange={(checked) => set("hidden", !checked)}
          />
        </div>
      </section>

      <p className="text-xs text-gray-500">
        רוצים לשנות את הבאנר, הרקע, הצבעים או הגופן?{" "}
        <a href={`/dashboard/my/${landingId}/design`} className="underline font-semibold">
          לעריכת העיצוב
        </a>
        . שינויים שלא נשמרו כאן יאבדו, אז שמרו קודם.
      </p>

      <div className="flex gap-3">
        <button type="submit" disabled={isPending} className="av-btn av-btn-primary disabled:opacity-50">
          {isPending ? "שומר..." : "שמור שינויים"}
        </button>
        <button
          type="button"
          onClick={() => router.push(`/dashboard/my/${landingId}`)}
          className="px-6 h-12 rounded-lg border border-gray-200 text-gray-500 font-medium"
        >
          ביטול
        </button>
      </div>
    </form>
  );
}
