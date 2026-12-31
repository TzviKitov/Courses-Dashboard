"use client";

import { focusFor } from "@/lib/landing/focus";
import { hebrewError } from "@/lib/client/hebrew-error";
import { useState, useEffect } from "react";
import { StaffSuggestionList, useStaffSuggestions } from "@/components/dashboard/StaffSuggestions";
import { useRouter } from "next/navigation";
import type { CourseData, LandingFontMode } from "@/types/course";
import {
  AUDIENCE_CATEGORY_OPTIONS,
  COURSE_TYPE_OPTIONS,
  defaultCourseData,
  formatScheduleDates,
  GENDER_SEPARATION_OPTIONS,
  normalizeDesignPreferences,
  normalizeSchedule,
  SECTOR_OPTIONS,
} from "@/types/course";
import { BannerPreview } from "@/components/course";
import { CreateWizardProgress } from "@/components/course/CreateWizardProgress";
import { isNonGalleryAudience } from "@/lib/landings/visibility";
import { COURSE_CREATE_STEP_KEY } from "@/lib/course/create-wizard";
import { useToast } from "@/components/ui/Toast";
import { Switch } from "@/components/ui/Switch";
import { CustomQuestionsEditor } from "@/components/course/CustomQuestionsEditor";
import { InterviewTimes } from "@/components/dashboard/InterviewTimes";
import { cleanInterviewConfig, type InterviewConfig } from "@/lib/landings/interview-time";
import { unusableQuestionMessage, type CustomQuestion } from "@/lib/landings/custom-questions";
import {
  HEBREW_FONTS,
  getFontById,
  resolveFontFamily,
  buildAllGoogleFontUrls,
} from "@/constants/fonts";

const STORAGE_KEY = "courseData";

function buildMetadata(details: CourseData["course_details"], price: string) {
  const parsedPrice = price.trim() === "" ? null : Number(price);
  const audienceOption = AUDIENCE_CATEGORY_OPTIONS.find(
    (o) => o.value === details.audience_category
  );

  return {
    start_date: details.schedule.start_date || null,
    price: Number.isFinite(parsedPrice) ? parsedPrice : null,
    sector: details.sector || null,
    target_audience_tags: audienceOption ? [audienceOption.tag] : [],
    course_type: details.course_type || null,
    gender_separation: details.gender_separation || null,
  };
}

export default function LandingConfigPage() {
  const router = useRouter();
  const { toast } = useToast();
  const [courseData, setCourseData] = useState<CourseData | null>(null);
  const [extendedDescription, setExtendedDescription] = useState("");
  const [faqText, setFaqText] = useState("");
  const [syllabusText, setSyllabusText] = useState("");
  const [showPartnerLogos, setShowPartnerLogos] = useState(false);
  const [paymentLink, setPaymentLink] = useState("");
  const [hidden, setHidden] = useState(false);
  const [coGuideEmail, setCoGuideEmail] = useState("");
  const [coGuideFocus, setCoGuideFocus] = useState(false);
  const coGuideSuggestions = useStaffSuggestions(coGuideEmail, coGuideFocus, courseData?.course_details.program_areas);
  const [notifyRegistrants, setNotifyRegistrants] = useState(false);
  const [myContactEmail, setMyContactEmail] = useState("");
  const [customQuestions, setCustomQuestions] = useState<CustomQuestion[]>([]);
  const [requiresInterview, setRequiresInterview] = useState(false);
  const [interviewTimes, setInterviewTimes] = useState<InterviewConfig>({ slotMinutes: 20, windows: [] });
  const [interviewQuestions, setInterviewQuestions] = useState<CustomQuestion[]>([]);
  const [stageQuestions, setStageQuestions] = useState<Record<"finish" | "follow", CustomQuestion[]>>({ finish: [], follow: [] });
  const [hideEmail, setHideEmail] = useState(false);
  const [landingFontMode, setLandingFontMode] = useState<LandingFontMode>("same");
  const [landingFontId, setLandingFontId] = useState("heebo");
  const [price, setPrice] = useState<string>("");
  const [isCreating, setIsCreating] = useState(false);

  useEffect(() => {
    for (const url of buildAllGoogleFontUrls()) {
      if (document.querySelector(`link[href="${url}"]`)) continue;
      const link = document.createElement("link");
      link.rel = "stylesheet";
      link.href = url;
      document.head.appendChild(link);
    }
  }, []);

  // The guide's own contact email, so we do not suggest adding them as their own co-guide.
  useEffect(() => {
    fetch("/api/me/details", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => setMyContactEmail(String(j?.details?.contactEmail ?? "")))
      .catch(() => {});
  }, []);

  // Load from localStorage on mount
  useEffect(() => {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (!saved) {
      toast("לא נמצאו נתוני מענה. חזור לשלב 1.", "error");
      router.push("/create");
      return;
    }

    try {
      const parsed = JSON.parse(saved);
      const design_preferences = normalizeDesignPreferences(
        parsed.design_preferences
      );
      const data: CourseData = {
        ...defaultCourseData,
        ...parsed,
        course_details: {
          ...defaultCourseData.course_details,
          ...parsed.course_details,
          schedule: normalizeSchedule(parsed.course_details?.schedule),
        },
        design_preferences,
      };
      setCourseData(data);

      // Load landing config if exists
      if (data.landing_config) {
        setExtendedDescription(data.landing_config.extended_description || "");
        setRequiresInterview(data.landing_config.requires_interview || false);
        setInterviewTimes(data.landing_config.interview_times ?? { slotMinutes: 20, windows: [] });
        setInterviewQuestions(data.landing_config.interview_questions ?? []);
        setStageQuestions({ finish: data.landing_config.finish_questions ?? [], follow: data.landing_config.follow_questions ?? [] });
        setFaqText(data.landing_config.faq_text || "");
        setSyllabusText(data.landing_config.syllabus_text || "");
        setShowPartnerLogos(Boolean(data.landing_config.show_partner_logos));
        setPaymentLink(data.landing_config.payment_link || "");
        setHidden(Boolean(data.landing_config.hidden));
        setCoGuideEmail(data.landing_config.co_guide_email || "");
        setNotifyRegistrants(Boolean(data.landing_config.notify_registrants));
        // The draft as typed: a half-written question stays visible and is checked before saving.
        setCustomQuestions(data.landing_config.custom_questions ?? []);
        setHideEmail(Boolean(data.landing_config.hide_email));
      }

      const mode = design_preferences.fonts.landing_font_mode || "same";
      setLandingFontMode(mode);
      setLandingFontId(
        mode === "custom"
          ? design_preferences.fonts.landing_font_id ||
              design_preferences.fonts.banner_font_id
          : design_preferences.fonts.banner_font_id
      );

      // Load dashboard metadata if exists
      if (data.metadata && typeof data.metadata.price === "number") {
        setPrice(String(data.metadata.price));
      }
    } catch (e) {
      console.error("Failed to parse saved course data:", e);
      router.push("/create");
    }
  }, [router, toast]);

  const resolveEffectiveFontFamily = (
    mode: LandingFontMode,
    customId: string,
    bannerId: string
  ) => {
    const id = mode === "custom" ? customId : bannerId;
    return resolveFontFamily(id);
  };

  const buildLandingConfig = (overrides?: {
    extended_description?: string;
    requires_interview?: boolean;
    faq_text?: string;
    syllabus_text?: string;
    show_partner_logos?: boolean;
    payment_link?: string;
    hidden?: boolean;
    co_guide_email?: string;
    notify_registrants?: boolean;
    custom_questions?: CustomQuestion[];
    hide_email?: boolean;
    interview_times?: InterviewConfig;
    interview_questions?: CustomQuestion[];
    finish_questions?: CustomQuestion[];
    follow_questions?: CustomQuestion[];
  }) => ({
    extended_description: overrides?.extended_description ?? extendedDescription,
    requires_interview: overrides?.requires_interview ?? requiresInterview,
    referral_options: ["חבר/ה", "פייסבוק", "גוגל", "אחר"],
    faq_text: overrides?.faq_text ?? faqText,
    syllabus_text: overrides?.syllabus_text ?? syllabusText,
    show_partner_logos: overrides?.show_partner_logos ?? showPartnerLogos,
    payment_link: (overrides?.payment_link ?? paymentLink).trim(),
    hidden: overrides?.hidden ?? hidden,
    co_guide_email: (overrides?.co_guide_email ?? coGuideEmail).trim(),
    notify_registrants: overrides?.notify_registrants ?? notifyRegistrants,
    custom_questions: overrides?.custom_questions ?? customQuestions,
    hide_email: overrides?.hide_email ?? hideEmail,
    interview_times: overrides?.interview_times ?? interviewTimes,
    interview_questions: overrides?.interview_questions ?? interviewQuestions,
    finish_questions: overrides?.finish_questions ?? stageQuestions.finish,
    follow_questions: overrides?.follow_questions ?? stageQuestions.follow,
  });

  const persistFontAndConfig = (overrides?: {
    extended_description?: string;
    requires_interview?: boolean;
    faq_text?: string;
    syllabus_text?: string;
    show_partner_logos?: boolean;
    payment_link?: string;
    hidden?: boolean;
    co_guide_email?: string;
    notify_registrants?: boolean;
    custom_questions?: CustomQuestion[];
    hide_email?: boolean;
    interview_times?: InterviewConfig;
    interview_questions?: CustomQuestion[];
    finish_questions?: CustomQuestion[];
    follow_questions?: CustomQuestion[];
    landing_font_mode?: LandingFontMode;
    landing_font_id?: string;
    background_focus?: { url: string; x: number; y: number; zoom: number };
  }) => {
    if (!courseData) return;

    const mode = overrides?.landing_font_mode ?? landingFontMode;
    const customId = overrides?.landing_font_id ?? landingFontId;
    const bannerId =
      courseData.design_preferences.fonts.banner_font_id || "heebo";
    const fontFamily = resolveEffectiveFontFamily(mode, customId, bannerId);

    const updated: CourseData = {
      ...courseData,
      ...(overrides?.background_focus
        ? { generated_assets: { ...courseData.generated_assets, background_focus: overrides.background_focus } }
        : {}),
      design_preferences: {
        ...courseData.design_preferences,
        fonts: {
          ...courseData.design_preferences.fonts,
          landing_font_mode: mode,
          landing_font_id: mode === "custom" ? customId : bannerId,
        },
      },
      branding: {
        ...courseData.branding,
        theme: {
          ...courseData.branding.theme,
          font_family: fontFamily,
        },
      },
      landing_config: buildLandingConfig(overrides),
      metadata: buildMetadata(courseData.course_details, price),
    };

    localStorage.setItem(STORAGE_KEY, JSON.stringify(updated));
    setCourseData(updated);
  };

  const updateLandingConfig = (overrides?: {
    extended_description?: string;
    requires_interview?: boolean;
    faq_text?: string;
    syllabus_text?: string;
    show_partner_logos?: boolean;
    payment_link?: string;
    hidden?: boolean;
    co_guide_email?: string;
    notify_registrants?: boolean;
    custom_questions?: CustomQuestion[];
    hide_email?: boolean;
    interview_times?: InterviewConfig;
    interview_questions?: CustomQuestion[];
    finish_questions?: CustomQuestion[];
    follow_questions?: CustomQuestion[];
  }) => {
    persistFontAndConfig(overrides);
  };

  const saveActivityExtras = async (landingId: string): Promise<boolean> => {
    const put = (path: string, body: unknown) =>
      fetch(`/api/landings/${encodeURIComponent(landingId)}/${path}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      }).then(
        (r) => r.ok,
        () => false
      );
    const saves: Promise<boolean>[] = [];
    const times = cleanInterviewConfig(interviewTimes);
    if (requiresInterview && times.windows.length) saves.push(put("interview", { enabled: true, config: times }));
    if (requiresInterview && interviewQuestions.length) saves.push(put("interview/questions", { questions: interviewQuestions }));
    for (const stage of ["finish", "follow"] as const) {
      if (stageQuestions[stage].length) saves.push(put("followup/questions", { stage, questions: stageQuestions[stage], known: [] }));
    }
    return (await Promise.all(saves)).every(Boolean);
  };

  const createLandingPage = async () => {
    if (!courseData) return;

    const questionProblem =
      unusableQuestionMessage(customQuestions) ||
      (requiresInterview ? unusableQuestionMessage(interviewQuestions) : null) ||
      unusableQuestionMessage(stageQuestions.finish) ||
      unusableQuestionMessage(stageQuestions.follow);
    if (questionProblem) {
      toast(questionProblem, "error");
      return;
    }
    if (
      !courseData.generated_assets.banner_url &&
      !confirm("אין עדיין תמונה לבאנר.\nבטוחים שרוצים לשמור את הדף בלי תמונה?")
    ) {
      return;
    }

    persistFontAndConfig();
    setIsCreating(true);

    try {
      const bannerId =
        courseData.design_preferences.fonts.banner_font_id || "heebo";
      const fontFamily = resolveEffectiveFontFamily(
        landingFontMode,
        landingFontId,
        bannerId
      );

      const schedule = {
        ...courseData.course_details.schedule,
        dates: formatScheduleDates(
          courseData.course_details.schedule.start_date,
          courseData.course_details.schedule.end_date
        ),
      };

      const response = await fetch("/api/create-landing", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          courseData: {
            ...courseData,
            course_details: {
              ...courseData.course_details,
              schedule,
            },
            design_preferences: {
              ...courseData.design_preferences,
              fonts: {
                ...courseData.design_preferences.fonts,
                landing_font_mode: landingFontMode,
                landing_font_id:
                  landingFontMode === "custom" ? landingFontId : bannerId,
              },
            },
            branding: {
              ...courseData.branding,
              theme: {
                ...courseData.branding.theme,
                font_family: fontFamily,
              },
            },
            landing_config: buildLandingConfig(),
            generated_assets: courseData.generated_assets,
            metadata: buildMetadata(courseData.course_details, price),
          },
        }),
      });

      const result = await response.json().catch(() => ({ success: false }));

      if (!result.success) {
        throw new Error(result.error || "Failed to create landing page");
      }

      // Save landing page ID and navigate with full page load (avoids stale Router Cache).
      localStorage.setItem("landingPageId", result.landingId);
      // The course (banner, flyer, details) now lives on the server. Clear the draft so
      // the next "new course" starts empty instead of reusing the previous one.
      localStorage.removeItem(STORAGE_KEY);
      sessionStorage.removeItem(COURSE_CREATE_STEP_KEY);
      // the times and questions belong to the activity, so they are saved once it exists
      if (!(await saveActivityExtras(String(result.landingId)))) {
        toast("המענה נוצר, אבל מועדי הראיון או חלק מהשאלות לא נשמרו. אפשר להשלים בעריכת המענה.", "error");
        await new Promise((resolve) => setTimeout(resolve, 3500));
      }
      if (result.coGuideNote) {
        toast(String(result.coGuideNote), result.coGuideWarning ? "error" : "success");
        await new Promise((resolve) => setTimeout(resolve, 2200));
      }
      window.location.assign(`/l/${result.landingId}`);
    } catch (error) {
      console.error("Error creating landing page:", error);
      toast(
        hebrewError(error, "לא הצלחנו ליצור את הדף. הפרטים שמורים, נסו שוב."),
        "error"
      );
      setIsCreating(false);
    }
  };

  if (!courseData) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="w-8 h-8 border-4 border-course border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  const details = courseData.course_details;
  const assets = courseData.generated_assets;
  const selectedLogos = courseData.branding?.logos || [];
  const hasLogos = selectedLogos.length > 0;
  const forcedHidden = isNonGalleryAudience(details.audience_category);
  const sectorLabel =
    SECTOR_OPTIONS.find((o) => o.value === details.sector)?.label || "-";
  const courseTypeLabel =
    COURSE_TYPE_OPTIONS.find((o) => o.value === details.course_type)?.label ||
    "-";
  const genderLabel =
    GENDER_SEPARATION_OPTIONS.find(
      (o) => o.value === details.gender_separation
    )?.label || "-";
  const datesLabel =
    formatScheduleDates(details.schedule.start_date, details.schedule.end_date) ||
    "-";

  return (
    <main className="flex-1 w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <CreateWizardProgress step={4} />

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
          {/* Left: Settings */}
          <div className="space-y-6">
            {/* Course Summary Card */}
            <div className="bg-white rounded-2xl p-6 shadow-sm border border-gray-200">
              <h2 className="text-xl font-bold text-gray-900 mb-4">
                סיכום המענה
              </h2>

              <div className="space-y-4">
                <div>
                  <h3 className="text-lg font-bold text-gray-900">
                    {details.title || "שם המענה"}
                  </h3>
                  <p className="text-sm text-gray-500 mt-1">
                    {details.description}
                  </p>
                </div>

                <div className="grid grid-cols-2 gap-4 pt-4 border-t border-gray-100">
                  <div>
                    <p className="text-xs text-gray-400">תאריכים</p>
                    <p className="text-sm font-medium text-gray-900">
                      {datesLabel}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-gray-400">שעות</p>
                    <p className="text-sm font-medium text-gray-900">
                      {details.schedule.time || "-"}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-gray-400">ימים</p>
                    <p className="text-sm font-medium text-gray-900">
                      {details.schedule.days || "-"}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-gray-400">מיקום</p>
                    <p className="text-sm font-medium text-gray-900">
                      {details.location || "-"}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-gray-400">משך</p>
                    <p className="text-sm font-medium text-gray-900">
                      {details.duration || "-"}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-gray-400">קהל יעד</p>
                    <p className="text-sm font-medium text-gray-900">
                      {details.target_audience || "-"}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-gray-400">סוג מענה</p>
                    <p className="text-sm font-medium text-gray-900">
                      {courseTypeLabel}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-gray-400">מגזר</p>
                    <p className="text-sm font-medium text-gray-900">
                      {sectorLabel}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-gray-400">הפרדה מגדרית</p>
                    <p className="text-sm font-medium text-gray-900">
                      {genderLabel}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-gray-400">איש קשר</p>
                    <p className="text-sm font-medium text-gray-900">
                      {details.contact_phone || "-"}
                    </p>
                  </div>
                </div>
              </div>
            </div>

            {/* Landing Page Settings */}
            <div className="bg-white rounded-2xl p-6 shadow-sm border border-gray-200">
              <h2 className="text-xl font-bold text-gray-900 mb-4">
                הגדרות דף נחיתה
              </h2>

              <div className="space-y-6">
                {/* Extended Description */}
                <div>
                  <label htmlFor="extended-description" className="block text-sm font-semibold text-gray-900 mb-2">
                    מידע נוסף על המענה
                  </label>
                  <p className="text-xs text-gray-500 mb-2">
                    שורה שמסתיימת בנקודתיים היא כותרת, ושורות שמתחילות ב־• יופיעו כמשבצות
                  </p>
                  <textarea id="extended-description"
                    value={extendedDescription}
                    onChange={(e) => setExtendedDescription(e.target.value)}
                    onBlur={() => updateLandingConfig()}
                    rows={6}
                    className="w-full p-4 rounded-lg border border-gray-200 bg-white text-gray-900 focus:ring-2 focus:ring-course focus:border-transparent outline-none transition-all resize-none placeholder:text-gray-400"
                    placeholder={`למשל:

מה נלמד במענה:
• יסודות HTML ו-CSS
• JavaScript מתחילים
• בניית אתר אמיתי

דרישות קדם: אין! מתאים למתחילים מוחלטים`}
                  />
                </div>

                {/* FAQ */}
                <div>
                  <label htmlFor="faq" className="block text-sm font-semibold text-gray-900 mb-2">
                    שאלות נפוצות
                    <span className="text-gray-400 font-normal mr-1">(אופציונלי)</span>
                  </label>
                  <p className="text-xs text-gray-500 mb-2">
                    כל שאלה בשורה עם תשובה מתחתיה. בדף הן ייפתחו כרשימה
                  </p>
                  <textarea id="faq"
                    value={faqText}
                    onChange={(e) => setFaqText(e.target.value)}
                    onBlur={() => updateLandingConfig()}
                    rows={5}
                    className="w-full p-4 rounded-lg border border-gray-200 bg-white text-gray-900 focus:ring-2 focus:ring-course focus:border-transparent outline-none transition-all resize-none placeholder:text-gray-400"
                    placeholder={`שאלה: האם צריך ניסיון קודם?
תשובה: לא, המענה מתאים למתחילים.

שאלה: מתי מתחילים?
תשובה: במחזור הקרוב.`}
                  />
                </div>

                {/* Syllabus */}
                <div>
                  <label htmlFor="syllabus" className="block text-sm font-semibold text-gray-900 mb-2">
                    סילבוס / שלבי התכנית
                    <span className="text-gray-400 font-normal mr-1">(אופציונלי)</span>
                  </label>
                  <p className="text-xs text-gray-500 mb-2">
                    כל שלב בשורה. שורות מתחת לשלב יופיעו כהסבר
                  </p>
                  <textarea id="syllabus"
                    value={syllabusText}
                    onChange={(e) => setSyllabusText(e.target.value)}
                    onBlur={() => updateLandingConfig()}
                    rows={5}
                    className="w-full p-4 rounded-lg border border-gray-200 bg-white text-gray-900 focus:ring-2 focus:ring-course focus:border-transparent outline-none transition-all resize-none placeholder:text-gray-400"
                    placeholder={`שלב 1: היכרות וכיוון
מפגש פתיחה והיכרות עם הכלים

שלב 2: תרגול מעשי
שלב 3: פרויקט סיום`}
                  />
                </div>

                {/* Partner logos toggle */}
                <div
                  className={`flex items-center justify-between gap-4 ${
                    !hasLogos ? "opacity-60" : ""
                  }`}
                >
                  <div>
                    <p className="text-sm font-semibold text-gray-900">
                      האם לפרסם גם בדף הנחיתה לוגואים של שותפים?
                    </p>
                    <p className="text-xs text-gray-500 mt-1">
                      {hasLogos
                        ? `יוצגו ${selectedLogos.length} הלוגואים שנבחרו ליצירת הבאנר`
                        : "אין לוגואים שנבחרו בשלב 1"}
                    </p>
                  </div>
                  <Switch
                    label="הצגת לוגואים בדף הנחיתה"
                    checked={showPartnerLogos && hasLogos}
                    disabled={!hasLogos}
                    onChange={(checked) => {
                      setShowPartnerLogos(checked);
                      updateLandingConfig({ show_partner_logos: checked });
                    }}
                  />
                </div>

                {/* Payment link */}
                <div>
                  <label htmlFor="payment-link" className="block text-sm font-semibold text-gray-900 mb-2">
                    לינק תשלום
                    <span className="text-gray-400 font-normal mr-1">(אופציונלי)</span>
                  </label>
                  <p className="text-xs text-gray-500 mb-2">
                    אם יוזן, יופיע כפתור תשלום בדף הנחיתה
                  </p>
                  <input id="payment-link"
                    type="url"
                    value={paymentLink}
                    onChange={(e) => setPaymentLink(e.target.value)}
                    onBlur={() => updateLandingConfig()}
                    placeholder="https://"
                    dir="ltr"
                    className="w-full h-12 px-4 rounded-lg border border-gray-200 bg-white text-gray-900 focus:ring-2 focus:ring-course focus:border-transparent outline-none transition-all placeholder:text-gray-400"
                  />
                </div>

                {/* Interview Toggle */}
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-sm font-semibold text-gray-900">
                      נדרש ראיון קבלה
                    </p>
                    <p className="text-xs text-gray-500 mt-1">
                      הנרשמים יבחרו מועד פנוי מתוך הזמנים שתפתחו כאן
                    </p>
                  </div>
                  <Switch
                    label="נדרש ראיון קבלה"
                    checked={requiresInterview}
                    onChange={(checked) => {
                      setRequiresInterview(checked);
                      persistFontAndConfig({ requires_interview: checked });
                    }}
                  />
                </div>

                {requiresInterview && (
                  <div className="space-y-4 rounded-xl border border-gray-200 p-4">
                    <div>
                      <p className="text-sm font-semibold text-gray-900 mb-2">מתי אתם פנויים לראיין?</p>
                      <InterviewTimes
                        value={interviewTimes}
                        onChange={(next) => {
                          setInterviewTimes(next);
                          persistFontAndConfig({ interview_times: next });
                        }}
                      />
                    </div>
                    <div>
                      <p className="text-sm font-semibold text-gray-900">מה תשאלו בראיון?</p>
                      <p className="text-xs text-gray-500 mb-3">לא חובה. אותן שאלות לכל המועמדים.</p>
                      <CustomQuestionsEditor
                        value={interviewQuestions}
                        onChange={(next) => {
                          setInterviewQuestions(next);
                          persistFontAndConfig({ interview_questions: next });
                        }}
                        questionsOnly
                      />
                    </div>
                  </div>
                )}

                {(
                  [
                    ["finish", "שאלות לסיום", "מה תרצו לתעד על כל משתתף בסוף המענה. לא חובה."],
                    ["follow", "שאלות להשמה / מעקב", "מה תרצו לדעת על כל משתתף כמה חודשים אחרי. לא חובה."],
                  ] as const
                ).map(([stage, label, hint]) => (
                  <div key={stage}>
                    <p className="text-sm font-semibold text-gray-900">{label}</p>
                    <p className="text-xs text-gray-500 mb-3">{hint}</p>
                    <CustomQuestionsEditor
                      value={stageQuestions[stage]}
                      onChange={(next) => {
                        setStageQuestions((cur) => ({ ...cur, [stage]: next }));
                        persistFontAndConfig(stage === "finish" ? { finish_questions: next } : { follow_questions: next });
                      }}
                      questionsOnly
                    />
                  </div>
                ))}

                {/* Co-guide */}
                <div>
                  <label htmlFor="co-guide-email" className="block text-sm font-semibold text-gray-900 mb-2">
                    מדריך שותף
                    <span className="text-gray-400 font-normal mr-1">(אופציונלי)</span>
                  </label>
                  <p className="text-xs text-gray-500 mb-2">
                    מייל של המדריך. תישלח בקשה למנהל, ואחרי האישור המדריך יקבל הזמנה למייל ויוכל לנהל את המענה.
                  </p>
                  <div className="relative">
                    <input id="co-guide-email"
                      type="email"
                      value={coGuideEmail}
                      onChange={(e) => setCoGuideEmail(e.target.value)}
                      onFocus={() => setCoGuideFocus(true)}
                      onClick={() => setCoGuideFocus(true)}
                      onBlur={() => {
                        setCoGuideFocus(false);
                        updateLandingConfig();
                      }}
                      placeholder="בחרו מדריך או כתבו מייל"
                      dir="ltr"
                      autoComplete="off"
                      className="w-full h-12 px-4 rounded-lg border border-gray-200 bg-white text-gray-900 focus:ring-2 focus:ring-course focus:border-transparent outline-none transition-all placeholder:text-gray-400"
                    />
                    {coGuideFocus && (
                      <StaffSuggestionList
                        items={coGuideSuggestions}
                        onPick={(p) => {
                          setCoGuideEmail(p.email);
                          setCoGuideFocus(false);
                          persistFontAndConfig({ co_guide_email: p.email });
                        }}
                      />
                    )}
                  </div>
                </div>

                {/* Suggest adding the contact person (typed in step 1) as a co-guide */}
                <div className="space-y-2">
                  {courseData?.course_details.contact_email &&
                    courseData.course_details.contact_email.trim().toLowerCase() !== myContactEmail.toLowerCase() &&
                    coGuideEmail.trim().toLowerCase() !== courseData.course_details.contact_email.trim().toLowerCase() && (
                      <button
                        type="button"
                        className="av-btn av-btn-secondary"
                        onClick={() => {
                          const email = courseData.course_details.contact_email.trim();
                          setCoGuideEmail(email);
                          persistFontAndConfig({ co_guide_email: email });
                        }}
                      >
                        להוסיף את {courseData.course_details.contact_email.trim()} כמדריך שותף
                      </button>
                    )}
                </div>

                {/* Show in gallery switch (on by default) */}
                <div className="flex items-center justify-between gap-4">
                  <div>
                    <p className="text-sm font-semibold text-gray-900">
                      הצגה בגלריה
                    </p>
                    <p className="text-xs text-gray-500 mt-1">
                      {forcedHidden
                        ? "מענה למדריכים אף פעם לא מופיע בגלריה."
                        : hidden
                          ? "כבוי: המענה לא יופיע בגלריה. מי שיש לו את הקישור יכול להיכנס ולהירשם."
                          : "דלוק: המענה יופיע בגלריה. אפשר לכבות אם רוצים מענה שמגיעים אליו רק בקישור."}
                    </p>
                  </div>
                  <Switch
                    label="הצגה בגלריה"
                    checked={!hidden && !forcedHidden}
                    disabled={forcedHidden}
                    onChange={(checked) => {
                      const nextHidden = !checked;
                      setHidden(nextHidden);
                      persistFontAndConfig({ hidden: nextHidden });
                    }}
                  />
                </div>

                {/* Message to registrants */}
                <div className="flex items-center justify-between gap-4">
                  <div>
                    <label className="block text-sm font-semibold text-gray-900">
                      שליחת הודעת אישור לנרשמים
                    </label>
                    <p className="text-xs text-gray-500 mt-1">
                      {notifyRegistrants
                        ? "פעיל: מי שנרשם עם חשבון שיש לו מייל (Google או מייל) יקבל מייל אישור עם פרטי הפעילות. מי שנרשם ב-SMS בלבד לא יקבל."
                        : "כבוי: לא נשלחת שום הודעה לנרשמים. אפשר להפעיל כשרוצים."}
                    </p>
                  </div>
                  <Switch
                    label="שליחת הודעת אישור לנרשמים"
                    checked={notifyRegistrants}
                    onChange={(checked) => {
                      setNotifyRegistrants(checked);
                      persistFontAndConfig({ notify_registrants: checked });
                    }}
                  />
                </div>

                {/* Extra registration questions */}
                <div>
                  <label className="block text-sm font-semibold text-gray-900 mb-1">
                    טופס ההרשמה
                  </label>
                  <p className="text-xs text-gray-500 mb-3">
                    ארבעה שדות קבועים. אפשר להוסיף שאלות ולקבוע לכל אחת אם היא חובה. כל שאלה תקבל עמודה משלה בנרשמים ובאקסל.
                  </p>
                  <CustomQuestionsEditor
                    value={customQuestions}
                    onChange={(next) => {
                      setCustomQuestions(next);
                      persistFontAndConfig({ custom_questions: next });
                    }}
                    hideEmail={hideEmail}
                    onHideEmailChange={(next) => {
                      setHideEmail(next);
                      persistFontAndConfig({ hide_email: next });
                    }}
                  />
                </div>

                {/* Font: same as banner or custom */}
                <div className="space-y-3">
                  <label className="block text-sm font-semibold text-gray-900">
                    פונט עברי לדף הנחיתה
                  </label>
                  {(() => {
                    const bannerFont =
                      getFontById(
                        courseData.design_preferences.fonts.banner_font_id
                      ) || getFontById("heebo")!;
                    return (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setLandingFontMode("same");
                            setLandingFontId(bannerFont.id);
                            persistFontAndConfig({
                              landing_font_mode: "same",
                              landing_font_id: bannerFont.id,
                            });
                          }}
                          className={`rounded-xl border p-3 text-right hover-nudge ${
                            landingFontMode === "same"
                              ? "border-course bg-course/5 ring-1 ring-course/40"
                              : "border-gray-200"
                          }`}
                        >
                          <span className="block text-sm font-semibold text-gray-900">
                            להמשיך עם פונט הבאנר
                          </span>
                          <span
                            className="mt-1 block text-xs text-gray-500"
                            style={{ fontFamily: bannerFont.previewFamily }}
                          >
                            {bannerFont.displayName} ({bannerFont.labelHe})
                          </span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setLandingFontMode("custom");
                            persistFontAndConfig({
                              landing_font_mode: "custom",
                              landing_font_id: landingFontId || bannerFont.id,
                            });
                          }}
                          className={`rounded-xl border p-3 text-right hover-nudge ${
                            landingFontMode === "custom"
                              ? "border-course bg-course/5 ring-1 ring-course/40"
                              : "border-gray-200"
                          }`}
                        >
                          <span className="block text-sm font-semibold text-gray-900">
                            לבחור פונט אחר לדף
                          </span>
                          <span className="mt-1 block text-xs text-gray-500">
                            בחירה מחדש כמו בשלב העיצוב
                          </span>
                        </button>
                      </div>
                    );
                  })()}

                  {landingFontMode === "custom" && (
                    <select
                      value={landingFontId}
                      onChange={(e) => {
                        const next = e.target.value;
                        setLandingFontId(next);
                        persistFontAndConfig({
                          landing_font_mode: "custom",
                          landing_font_id: next,
                        });
                      }}
                      className="w-full h-12 px-4 rounded-lg border border-gray-200 bg-white text-gray-900 focus:ring-2 focus:ring-course focus:border-transparent outline-none"
                    >
                      {HEBREW_FONTS.map((font) => (
                        <option key={font.id} value={font.id}>
                          {font.label}
                        </option>
                      ))}
                    </select>
                  )}
                  <p className="text-xs text-gray-500">
                    הפונט יוחל על כל הטקסט בדף הנחיתה
                  </p>
                </div>
              </div>
            </div>

            {/* Dashboard Metadata - for filtering in the gallery */}
            <div className="bg-white rounded-2xl p-6 shadow-sm border border-gray-200">
              <h2 className="text-xl font-bold text-gray-900 mb-1">
                סינון בדשבורד
              </h2>
              <p className="text-sm text-gray-500 mb-4">
                מגזר וקהל יעד נשמרים משלב 1. כאן אפשר להוסיף מחיר לסינון בגלריה.
              </p>

              <div className="space-y-6">
                <label className="flex flex-col gap-2 max-w-sm">
                  <span className="text-sm font-semibold text-gray-900">
                    מחיר (ש&quot;ח)
                  </span>
                  <input
                    type="number"
                    min={0}
                    step={10}
                    value={price}
                    onChange={(e) => setPrice(e.target.value)}
                    onBlur={() => updateLandingConfig()}
                    placeholder="השאר ריק אם חינם / לא רלוונטי"
                    className="w-full h-12 px-4 rounded-lg border border-gray-200 bg-white text-gray-900 focus:ring-2 focus:ring-course focus:border-transparent outline-none transition-all"
                  />
                </label>
              </div>
            </div>

            {/* Action Buttons */}
            <div className="flex flex-col sm:flex-row items-center justify-between gap-4">
              <button
                type="button"
                onClick={() => {
                  sessionStorage.setItem(COURSE_CREATE_STEP_KEY, "2");
                  router.push("/create");
                }}
                className="w-full sm:w-auto px-6 h-12 rounded-lg border border-gray-200 text-gray-500 font-medium cursor-pointer flex items-center gap-2 hover-nudge"
              >
                <span className="material-symbols-outlined rtl:rotate-180">
                  arrow_back
                </span>
                חזור לעיצוב
              </button>
              <button
                type="button"
                disabled={isCreating}
                onClick={createLandingPage}
                className="av-btn av-btn-primary w-full sm:w-auto"
              >
                <span>{isCreating ? "יוצר דף נחיתה..." : "צור דף נחיתה"}</span>
                <span className="material-symbols-outlined">rocket_launch</span>
              </button>
            </div>
          </div>

          {/* Right: Preview */}
          <div>
            <BannerPreview
              bannerUrl={assets?.banner_url}
              backgroundUrl={assets?.background_url}
              focus={focusFor(assets)}
              onFocusChange={(next) => persistFontAndConfig({ background_focus: { url: assets?.background_url ?? "", ...next } })}
            />
          </div>
        </div>
    </main>
  );
}
