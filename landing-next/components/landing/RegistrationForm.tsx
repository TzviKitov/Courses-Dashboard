"use client";

import { hebrewError } from "@/lib/client/hebrew-error";
import { useId, useRef, useState } from "react";
import { useToast } from "@/components/ui/Toast";
import { normalizeReferral } from "@/lib/landing/referral";
import { useT } from "@/lib/i18n/provider";
import { InterviewPicker } from "./InterviewPicker";
import type { LandingPageData } from "@/types/landing";

interface RegistrationFormProps {
  landingId: string;
  form: LandingPageData["form"];
}


export function RegistrationForm({ landingId, form }: RegistrationFormProps) {
  const { t } = useT();
  const uid = useId(); // the form is rendered twice (sidebar and phone sheet)
  const { toast } = useToast();
  const [formState, setFormState] = useState<"idle" | "submitting" | "success">(
    "idle"
  );
  const [fullName, setFullName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [referral, setReferral] = useState("");
  const [interviewSlotId, setInterviewSlotId] = useState("");
  const [slotCount, setSlotCount] = useState(0);
  const [unavailable, setUnavailable] = useState(false);
  const [interviewNote, setInterviewNote] = useState("");
  const [pickerKey, setPickerKey] = useState(0);
  const [answers, setAnswers] = useState<Record<string, string | string[]>>({});
  const questions = form.customQuestions ?? [];
  const [birthYear, setBirthYear] = useState("");
  const [parentName, setParentName] = useState("");
  const [parentPhone, setParentPhone] = useState("");
  const [parentConsent, setParentConsent] = useState(false);
  const [marketingOptIn, setMarketingOptIn] = useState(false);
  const [showValidation, setShowValidation] = useState(false);
  // A fast double tap must not register twice (the button only greys out after a re-render).
  const sending = useRef(false);

  // options a guide wrote are shown as written; only the built-in suggestions are translated
  const referralOptions =
    form.referralOptions?.length > 0
      ? form.referralOptions
      : [
          t("reg.referralFriend"),
          t("reg.referralFacebook"),
          t("reg.referralInstagram"),
          t("reg.referralGoogle"),
          t("reg.referralLinkedin"),
          t("reg.referralOther"),
        ];
  const isMissing = (value: string) => showValidation && !value.trim();

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setShowValidation(true);

    // With an interview calendar the person must pick a slot (no calendar, nothing to pick).
    const interviewRequired = form.requiresInterview && slotCount > 0 && !interviewSlotId && !unavailable;

    const yearNum = Number(birthYear);
    const yearNow = new Date().getFullYear();
    const ageOk =
      Number.isInteger(yearNum) && yearNum >= yearNow - 100 && yearNum <= yearNow - 3;
    const age = ageOk ? yearNow - yearNum : null;
    const minor = age !== null && age < 18;

    const answerMissing = questions.some((q) => {
      if (!q.required) return false;
      const a = answers[q.id];
      return Array.isArray(a) ? a.length === 0 : !String(a ?? "").trim();
    });

    // Filled but wrong: say which field, not "missing fields".
    if (phone.trim() && phone.replace(/\D/g, "").length < 9) {
      toast(t("reg.badPhone"), "error");
      return;
    }
    if (email.trim() && !/^\S+@\S+\.\S+$/.test(email.trim())) {
      toast(t("reg.badEmail"), "error");
      return;
    }
    if (birthYear.trim() && !ageOk) {
      toast(t("reg.badYear"), "error");
      return;
    }

    if (
      answerMissing ||
      !fullName.trim() ||
      !phone.trim() ||
      interviewRequired ||
      !ageOk
    ) {
      toast(t("reg.toastMissing"), "error");
      return;
    }

    if (minor && (!parentName.trim() || !parentPhone.trim() || !parentConsent)) {
      toast(t("reg.toastMinor"), "error");
      return;
    }

    if (sending.current) return;
    sending.current = true;
    setFormState("submitting");

    const data = {
      landingId,
      fullName: fullName.trim(),
      phone: phone.trim(),
      email: email.trim(),
      referral: normalizeReferral(referral) ?? "",
      notes: "",
      interviewSlotId: interviewSlotId || undefined,
      interviewUnavailable: unavailable || undefined,
      interviewNote: unavailable ? interviewNote.trim() || undefined : undefined,
      birthYear: Number(birthYear),
      parentName: parentName.trim() || undefined,
      parentPhone: parentPhone.trim() || undefined,
      parentConsent,
      marketingOptIn,
      answers,
    };

    try {
      const response = await fetch("/api/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data),
      });

      const result = await response.json();

      if (result.success) {
        setFormState("success");
      } else {
        if (result.code === "SLOT_TAKEN") {
          setInterviewSlotId("");
          setPickerKey((k) => k + 1); // reload the calendar so the taken time shows as taken
        }
        throw new Error(result.code === "SLOT_TAKEN" ? t("reg.interviewTaken") : result.error || "Registration failed");
      }
    } catch (error) {
      console.error("Registration error:", error);
      toast(
        hebrewError(error, t("reg.toastFailed")),
        "error"
      );
      setFormState("idle");
      sending.current = false;
    }
  };

  if (formState === "success") {
    return (
      <div className="text-center py-8" role="status">
        <svg className="av-check" viewBox="0 0 72 72" fill="none" aria-hidden="true">
          <circle className="av-check-ring" cx="36" cy="36" r="30" />
          <path className="av-check-tick" d="M23 37l9 9 17-19" />
        </svg>
        <h3 className="text-xl font-bold text-gray-900 mb-2">{t("reg.successTitle")}</h3>
        <p className="text-gray-600">{t(interviewSlotId ? "reg.successSlot" : unavailable ? "reg.successNoSlot" : "reg.successText")}</p>
      </div>
    );
  }

  const inputClass = (invalid: boolean, extra = "") =>
    [
      "w-full rounded-xl border bg-[var(--color-surface)] px-4 text-[var(--color-text)] outline-none transition-colors",
      "focus:border-course focus:ring-2 focus:ring-[color-mix(in_srgb,var(--primary)_28%,transparent)]",
      invalid ? "border-red-500 field-invalid" : "border-gray-300",
      extra,
    ]
      .filter(Boolean)
      .join(" ");

  const labelClass = "mb-1.5 block text-sm font-semibold text-[var(--color-text)]";

  return (
    <form onSubmit={handleSubmit} className="space-y-5" noValidate id="register">
      <input type="hidden" name="course_id" value={landingId} />

      <div>
        <label htmlFor={`${uid}-full-name`} className={labelClass}>
          {t("reg.fullName")} <span className="text-red-500">*</span>
        </label>
        <input id={`${uid}-full-name`}
          type="text"
          name="full_name"
          value={fullName}
          onChange={(e) => setFullName(e.target.value)}
          required
          className={inputClass(isMissing(fullName), "h-12 px-4")}
          placeholder={t("reg.fullNamePlaceholder")}
        />
      </div>

      <div>
        <label htmlFor={`${uid}-phone`} className={labelClass}>
          {t("reg.phone")} <span className="text-red-500">*</span>
        </label>
        <input id={`${uid}-phone`}
          type="tel"
          name="phone"
          value={phone}
          onChange={(e) => setPhone(e.target.value)}
          required
          className={inputClass(isMissing(phone), "h-12 px-4")}
          placeholder="050-1234567"
          dir="ltr"
        />
      </div>

      {!form.hideEmail && (
      <div>
        <label htmlFor={`${uid}-email`} className={labelClass}>
          {t("reg.email")}{" "}
          <span className="font-normal text-[var(--color-text-muted)]">{t("reg.optional")}</span>
        </label>
        <input id={`${uid}-email`}
          type="email"
          name="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          className={inputClass(false, "h-12")}
          placeholder="email@example.com"
          dir="ltr"
        />
      </div>
      )}

      <div>
        <label htmlFor={`${uid}-referral`} className={labelClass}>
          {t("reg.referral")}
        </label>
        <input id={`${uid}-referral`}
          type="text"
          name="referral"
          maxLength={200}
          list={`${uid}-referrals`}
          value={referral}
          onChange={(e) => setReferral(e.target.value)}
          className={inputClass(false, "h-12 px-4 bg-white")}
          placeholder={t("reg.referralPlaceholder")}
          autoComplete="off"
        />
        <datalist id={`${uid}-referrals`}>
          {referralOptions.map((option) => (
            <option key={option} value={option} />
          ))}
        </datalist>
      </div>

      {form.requiresInterview && (
        <InterviewPicker
          key={pickerKey}
          landingId={landingId}
          value={interviewSlotId}
          onChange={setInterviewSlotId}
          onSlotCount={setSlotCount}
          invalid={showValidation && slotCount > 0 && !interviewSlotId && !unavailable}
          unavailable={unavailable}
          onUnavailableChange={setUnavailable}
          note={interviewNote}
          onNoteChange={setInterviewNote}
        />
      )}

      {questions.map((q) => {
        const a = answers[q.id];
        const missing =
          showValidation &&
          q.required &&
          (Array.isArray(a) ? a.length === 0 : !String(a ?? "").trim());
        return (
          <fieldset key={q.id} className="space-y-2">
            <legend className={labelClass}>
              {q.label} {q.required && <span className="text-red-500">*</span>}
            </legend>
            {q.type === "text" && (
              <textarea
                rows={2}
                maxLength={500}
                value={typeof a === "string" ? a : ""}
                onChange={(e) => setAnswers((prev) => ({ ...prev, [q.id]: e.target.value }))}
                className={inputClass(missing, "p-3 resize-none")}
              />
            )}
            {q.type === "single" &&
              q.options.map((o) => (
                <label key={o} className="flex items-center gap-2 text-sm text-[var(--color-text)]">
                  <input
                    type="radio"
                    name={`q-${q.id}`}
                    checked={a === o}
                    onChange={() => setAnswers((prev) => ({ ...prev, [q.id]: o }))}
                    className="h-4 w-4"
                  />
                  {o}
                </label>
              ))}
            {q.type === "multi" &&
              q.options.map((o) => {
                const list = Array.isArray(a) ? a : [];
                return (
                  <label key={o} className="flex items-center gap-2 text-sm text-[var(--color-text)]">
                    <input
                      type="checkbox"
                      checked={list.includes(o)}
                      onChange={(e) =>
                        setAnswers((prev) => ({
                          ...prev,
                          [q.id]: e.target.checked ? [...list, o] : list.filter((x) => x !== o),
                        }))
                      }
                      className="h-4 w-4"
                    />
                    {o}
                  </label>
                );
              })}
            {missing && <p className="text-xs text-red-600">{t("reg.requiredQuestion")}</p>}
          </fieldset>
        );
      })}

      <div>
        <label htmlFor={`${uid}-birth-year`} className={labelClass}>
          {t("reg.birthYear")} <span className="text-red-500">*</span>
        </label>
        <input id={`${uid}-birth-year`}
          type="number"
          inputMode="numeric"
          min={new Date().getFullYear() - 100}
          max={new Date().getFullYear() - 3}
          value={birthYear}
          onChange={(e) => setBirthYear(e.target.value)}
          required
          className={inputClass(showValidation && !birthYear.trim(), "h-12 px-4")}
          placeholder="2009"
          dir="ltr"
        />
      </div>

      {Number(birthYear) > 0 &&
        new Date().getFullYear() - Number(birthYear) < 18 && (
          <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 space-y-3">
            <p className="text-sm font-semibold text-amber-900">{t("reg.parentTitle")}</p>
            <input
              value={parentName}
              onChange={(e) => setParentName(e.target.value)}
              placeholder={t("reg.parentName")}
              className="w-full h-11 px-3 rounded-lg border border-amber-300"
            />
            <input
              value={parentPhone}
              onChange={(e) => setParentPhone(e.target.value)}
              placeholder={t("reg.parentPhone")}
              className="w-full h-11 px-3 rounded-lg border border-amber-300"
              dir="ltr"
            />
            <label className="flex items-start gap-2 text-xs text-amber-950">
              <input
                type="checkbox"
                checked={parentConsent}
                onChange={(e) => setParentConsent(e.target.checked)}
                className="mt-0.5"
              />
              <span>
                {t("reg.parentConsent")}
                <a href="/privacy" className="underline" target="_blank" rel="noreferrer">
                  {t("reg.privacyPolicy")}
                </a>
                .
              </span>
            </label>
          </div>
        )}

      <label className="flex items-start gap-2 text-sm text-gray-700">
        <input
          type="checkbox"
          checked={marketingOptIn}
          onChange={(e) => setMarketingOptIn(e.target.checked)}
          className="mt-1"
        />
        <span>
          {t("reg.marketing")}
        </span>
      </label>

      <p className="text-xs text-gray-500">
        {t("reg.legalBefore")}
        <a href="/privacy" className="underline" target="_blank" rel="noreferrer">
          {t("reg.privacyPolicy")}
        </a>
        {t("reg.legalAnd")}
        <a href="/terms" className="underline" target="_blank" rel="noreferrer">
          {t("reg.termsOfUse")}
        </a>
        {t("reg.legalMiddle")}
        <a href="/rights" className="underline" target="_blank" rel="noreferrer">
          {t("reg.thisForm")}
        </a>
        .
      </p>

      <button
        type="submit"
        disabled={formState === "submitting"}
        className="av-submit mt-2 w-full min-h-14 rounded-xl bg-course text-lg font-extrabold text-[var(--primary-contrast)] hover-nudge disabled:cursor-not-allowed disabled:opacity-70"
        aria-busy={formState === "submitting"}
      >
        {formState === "submitting" ? (
          <>
            <span className="av-spinner" aria-hidden="true" />
            {t("reg.sending")}
          </>
        ) : (
          t("reg.submit")
        )}
      </button>

      <p className="text-xs text-gray-400 text-center mt-4">
        {t("reg.marketingNote")}
      </p>
    </form>
  );
}
