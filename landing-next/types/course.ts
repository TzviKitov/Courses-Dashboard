// Course data schema for the creation flow

export interface Logo {
  id: string;
  name: string;
  url: string;
  tags?: string[];
}

export interface Schedule {
  /** ISO date YYYY-MM-DD — program open/start date */
  start_date: string;
  /** ISO date YYYY-MM-DD — estimated end; empty = open for the year */
  end_date: string;
  /** ISO date YYYY-MM-DD — interviews / acceptance decision (secondary) */
  interview_date: string;
  days: string;
  /** Optional hours, e.g. "16:00-18:00" */
  time: string;
  /**
   * Legacy combined display string ("start - end").
   * Kept for banner/landing compatibility; derived when saving.
   */
  dates?: string;
}

export type CourseType = "one_time" | "training" | "year_round";

export type GenderSeparation = "men_only" | "women_only" | "everyone";

/** Community / audience sector shown on landings (extensible). */
export type Sector = "haredi" | "religious" | "east_jerusalem" | "general";

/** Primary audience category for create flow (extensible). */
export type AudienceCategory = "youth" | "young_adults" | "guides";

export interface CourseDetails {
  title: string;
  /** Short line under the title on the flyer (the description stays on the website). */
  subtitle?: string;
  description: string;
  duration: string;
  /** Display label derived from audience category, e.g. "נוער" */
  target_audience: string;
  audience_category: AudienceCategory | "";
  schedule: Schedule;
  location: string;
  instructor_name: string;
  organization: string;
  /** Where in the youth-promotion division the activity comes from (multi-select). */
  program_areas?: string[];
  role: string;
  contact_phone: string;
  contact_email: string;
  /** Show the contact details on the public (youth) site. Missing = shown. */
  show_contact_public?: boolean;
  course_type: CourseType | "";
  age_range: string;
  sector: Sector | "";
  gender_separation: GenderSeparation | "";
}

export type FlyerSource = "upload" | "generate";
export type BackgroundMode = "same_as_flyer" | "generate";
export type BackgroundPromptMode = "free_text" | "surprise" | "inspiration";
export type ColorMode = "surprise" | "manual" | "preset";
export type LandingFontMode = "same" | "custom";

export interface BackgroundPrompt {
  mode: BackgroundPromptMode;
  text?: string;
  inspiration_url?: string;
}

export interface DesignFontPrefs {
  banner_font_id: string;
  landing_font_mode: LandingFontMode;
  landing_font_id?: string;
}

export interface DesignPreferences {
  /** Own flyer upload vs AI generation */
  source: FlyerSource;
  /** Uploaded flyer public URL (tmp storage) when source=upload */
  uploaded_flyer_url?: string;
  uploaded_flyer_thumb_url?: string;
  /** How to obtain landing hero background when source=upload */
  background_mode: BackgroundMode;
  background_prompt: BackgroundPrompt;
  /** Multi-select visual styles */
  visual_styles: string[];
  fonts: DesignFontPrefs;
  /** Composition ids (currently single due to conflicts) */
  compositions: string[];
  color_mode: ColorMode;
  /** Free creation (composition "free"): what the person wants, in their own words. */
  free_brief?: string;
  manual_colors?: [string, string, string, string];
  palette_ids?: string[];
}

export interface ThemeColors {
  primary?: string;
  accent?: string;
  background?: string;
  text?: string;
  palette?: string[];
}

export interface Branding {
  logo: Logo | null; // Deprecated - use logos instead
  logos: Logo[]; // Up to 4 logos for banner integration
  theme: {
    theme_id: string;
    font_stack_id: string;
    palette_id: string;
    mode: "light" | "dark";
    colors?: ThemeColors;
    font_family?: string; // Hebrew font from Google Fonts
    overrides: {
      primary: string | null;
      accent: string | null;
    };
  };
}

export interface GeneratedAssets {
  /** Position of the landing background; `url` says which picture it was chosen for. */
  background_focus?: { url: string; x: number; y: number; zoom: number };
  banner_url?: string;
  banner_thumb_url?: string;
  background_url?: string;
  background_thumb_url?: string;
  /**
   * sessionId returned by api/banner. Used by api/create-landing to move
   * Storage files from tmp/{sessionId}/ -> courses/{landingId}/.
   */
  session_id?: string;
  /** The single AI correction round was used on the current banner. */
  revision_used?: boolean;
  /** Which design choices the saved scene (background image) was made with; see sceneSignature. */
  scene_sig?: string;
}

export interface LandingConfig {
  /** Send the registrant a confirmation email after registering (default off). */
  notify_registrants?: boolean;
  /** Remove the email field from the registration form. */
  hide_email?: boolean;
  /** Extra registration questions. */
  custom_questions?: import("@/lib/landings/custom-questions").CustomQuestion[];
  extended_description: string;
  requires_interview: boolean;
  /** Typed in the creation screen, saved to the activity right after it is created. */
  interview_times?: import("@/lib/landings/interview-time").InterviewConfig;
  interview_questions?: import("@/lib/landings/custom-questions").CustomQuestion[];
  finish_questions?: import("@/lib/landings/custom-questions").CustomQuestion[];
  follow_questions?: import("@/lib/landings/custom-questions").CustomQuestion[];
  referral_options: string[];
  /** Free-text FAQ shown on the landing page (optional). */
  faq_text?: string;
  /** Free-text syllabus / program steps (optional). */
  syllabus_text?: string;
  /** When true, banner logos are also shown as partner logos on the landing. */
  show_partner_logos?: boolean;
  /** External payment URL for a CTA on the landing (optional). */
  payment_link?: string;
  /** When true the course is not listed in the gallery (link only). */
  hidden?: boolean;
  /** Email of an existing guide to add as co-guide on creation (optional). */
  co_guide_email?: string;
}

/** Structured filter metadata for dashboard discoverability. */
export type TargetAudienceTag =
  | "youth"
  | "young_adults"
  | "adults"
  | "seniors"
  | "parents"
  | "professionals"
  | "students"
  | "general";

export interface DashboardMetadata {
  /** ISO date (YYYY-MM-DD), derived from schedule.start_date. */
  start_date: string | null;
  /** Price in NIS. null = unknown/free. */
  price: number | null;
  sector: Sector | null;
  target_audience_tags: TargetAudienceTag[];
  course_type?: CourseType | null;
  gender_separation?: GenderSeparation | null;
}

/** "מאיפה בקידום?" choices. Stored as these labels. */
export const PROGRAM_AREA_OPTIONS: string[] = [
  "אזור דרום",
  "אזור מערב",
  "אזור מרכז",
  "אזור צפון",
  "אזור מזרח",
  "תחום דתי לאומי",
  "תחום התמכרויות",
  "תחום עבודה קבוצתית (עירוני)",
  'מקב"ץ',
  "מענה",
  "מדיה",
  "השכלה",
  "חדשנות",
  "פיתוח מקצועי והדרכה",
];

export function cleanProgramAreas(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return PROGRAM_AREA_OPTIONS.filter((o) => value.includes(o));
}

export const COURSE_TYPE_OPTIONS: { value: CourseType; label: string }[] = [
  { value: "one_time", label: "אירועים (חד פעמי)" },
  { value: "training", label: "הכשרה/קבוצה" },
  { value: "year_round", label: "מענה (פתוח כל השנה)" },
];

export const AUDIENCE_CATEGORY_OPTIONS: {
  value: AudienceCategory;
  label: string;
  tag: TargetAudienceTag;
}[] = [
  { value: "youth", label: "נוער", tag: "youth" },
  { value: "young_adults", label: "צעירים", tag: "young_adults" },
];

/**
 * Audience choices in the create form. Includes "guides" (מדריכים), which is
 * never offered as a gallery filter and never listed in the gallery.
 */
export const COURSE_AUDIENCE_OPTIONS: {
  value: AudienceCategory;
  label: string;
}[] = [
  ...AUDIENCE_CATEGORY_OPTIONS,
  { value: "guides", label: "מדריכים" },
];

export const GENDER_SEPARATION_OPTIONS: {
  value: GenderSeparation;
  label: string;
}[] = [
  { value: "men_only", label: "רק גברים" },
  { value: "women_only", label: "רק נשים" },
  { value: "everyone", label: "כולם" },
];

/** Audiences that exist today. Used for filters and pickers. */
export const TARGET_AUDIENCE_OPTIONS: { value: TargetAudienceTag; label: string }[] = [
  { value: "youth", label: "נוער" },
  { value: "young_adults", label: "צעירים" },
];

/** Display names for every tag, including old ones that may still sit on old courses. */
export const TARGET_AUDIENCE_LABELS: Record<string, string> = {
  youth: "נוער",
  young_adults: "צעירים",
  adults: "מבוגרים",
  seniors: "גיל הזהב",
  parents: "הורים",
  professionals: "אנשי מקצוע",
  students: "סטודנטים",
  general: "כללי",
};

export const SECTOR_OPTIONS: { value: Sector; label: string }[] = [
  { value: "haredi", label: "חרדים" },
  { value: "religious", label: "דתי" },
  { value: "east_jerusalem", label: "מזרח העיר" },
  { value: "general", label: "כללי" },
];

/** Gallery activity filter. Date controls belong to open_from and active_range. */
export type AvailabilityFilter =
  | "open"
  | "year_round"
  | "ended"
  | "open_from"
  | "active_range";

export const AVAILABILITY_FILTER_OPTIONS: {
  value: AvailabilityFilter;
  label: string;
}[] = [
  { value: "open", label: "פתוחים כעת" },
  { value: "year_round", label: "מענה (פתוח כל השנה)" },
  { value: "ended", label: "הסתיימו" },
  { value: "open_from", label: "פתוחים מ-" },
  { value: "active_range", label: "פעילים בטווח זמן" },
];

/** Build legacy `schedule.dates` display string from structured dates. */
export function formatScheduleDates(start: string, end: string): string {
  const s = start.trim();
  const e = end.trim();
  if (s && e) return `${s} - ${e}`;
  return s || e || "";
}

/** Migrate older localStorage shapes into the current CourseDetails schedule. */
export function normalizeSchedule(raw: Partial<Schedule> | undefined): Schedule {
  const start =
    raw?.start_date ||
    (typeof raw?.dates === "string" ? raw.dates.split(" - ")[0]?.trim() : "") ||
    "";
  const end =
    raw?.end_date ||
    (typeof raw?.dates === "string" ? raw.dates.split(" - ")[1]?.trim() : "") ||
    "";
  return {
    start_date: start,
    end_date: end,
    interview_date: raw?.interview_date || "",
    days: raw?.days || "",
    time: raw?.time || "",
    dates: formatScheduleDates(start, end) || raw?.dates || "",
  };
}

export interface CourseData {
  course_details: CourseDetails;
  design_preferences: DesignPreferences;
  branding: Branding;
  generated_assets: GeneratedAssets;
  landing_config?: LandingConfig;
  metadata?: DashboardMetadata;
}

// Default values for creating a new course
export const defaultCourseData: CourseData = {
  course_details: {
    title: "",
    description: "",
    duration: "",
    target_audience: "",
    audience_category: "",
    schedule: {
      start_date: "",
      end_date: "",
      interview_date: "",
      days: "",
      time: "",
      dates: "",
    },
    location: "",
    instructor_name: "",
    organization: "",
    role: "",
    contact_phone: "",
    contact_email: "",
    show_contact_public: true,
    course_type: "",
    age_range: "",
    sector: "",
    gender_separation: "",
  },
  design_preferences: {
    source: "generate",
    background_mode: "generate",
    background_prompt: { mode: "surprise", text: "" },
    visual_styles: ["realistic"],
    fonts: {
      banner_font_id: "heebo",
      landing_font_mode: "same",
      landing_font_id: "heebo",
    },
    compositions: ["pyramid"],
    color_mode: "surprise",
    manual_colors: ["#007BFF", "#17A2B8", "#E3F2FD", "#212529"],
    palette_ids: ["tech_innovation"],
  },
  branding: {
    logo: null, // Deprecated
    logos: [],
    theme: {
      theme_id: "courseflow_light_mint",
      font_stack_id: "inter_noto",
      palette_id: "mint",
      mode: "light",
      font_family: "Heebo",
      overrides: {
        primary: null,
        accent: null,
      },
    },
  },
  generated_assets: {},
};

/** Normalize legacy design_preferences shapes into the style-guide schema. */
export function normalizeDesignPreferences(
  raw: Partial<DesignPreferences> | Record<string, unknown> | undefined
): DesignPreferences {
  const base = defaultCourseData.design_preferences;
  if (!raw || typeof raw !== "object") return { ...base, fonts: { ...base.fonts } };

  const r = raw as Partial<DesignPreferences> & Record<string, unknown>;

  // Already on new schema
  if (r.source === "upload" || r.source === "generate" || Array.isArray(r.visual_styles)) {
    return {
      ...base,
      ...r,
      source: (r.source as FlyerSource) || base.source,
      background_mode: (r.background_mode as BackgroundMode) || base.background_mode,
      background_prompt: {
        ...base.background_prompt,
        ...(r.background_prompt || {}),
      },
      visual_styles:
        Array.isArray(r.visual_styles) && r.visual_styles.length
          ? r.visual_styles
          : base.visual_styles,
      fonts: {
        ...base.fonts,
        ...(r.fonts || {}),
      },
      compositions:
        Array.isArray(r.compositions) && r.compositions.length
          ? r.compositions
          : base.compositions,
      color_mode: (r.color_mode as ColorMode) || base.color_mode,
      manual_colors: r.manual_colors || base.manual_colors,
      palette_ids: r.palette_ids || base.palette_ids,
      uploaded_flyer_url: r.uploaded_flyer_url,
      uploaded_flyer_thumb_url: r.uploaded_flyer_thumb_url,
    };
  }

  // Legacy → best-effort map
  const legacyVisual = String(r.visual_style || "");
  const visualMap: Record<string, string> = {
    photorealistic: "realistic",
    three_d_render: "clay_3d",
    vector_flat: "corporate_formal",
    abstract_tech: "futuristic",
    hand_drawn: "animation",
  };
  const legacyComp = String(r.composition_rule || "");
  const compMap: Record<string, string> = {
    text_center: "hero_center",
    text_side_negative_space: "pyramid",
    knolling: "modular_grid",
    rule_of_thirds: "pyramid",
    bento_grid: "modular_grid",
  };

  return {
    ...base,
    visual_styles: [visualMap[legacyVisual] || "realistic"],
    compositions: [compMap[legacyComp] || "pyramid"],
  };
}

/** Effective landing font family name for CSS / create-landing. */
export function resolveLandingFontFamily(
  prefs: DesignPreferences,
  brandingFont?: string
): string {
  const mode = prefs.fonts?.landing_font_mode || "same";
  const id =
    mode === "custom"
      ? prefs.fonts?.landing_font_id || prefs.fonts?.banner_font_id
      : prefs.fonts?.banner_font_id;
  if (id) {
    // Lazy import avoided — callers use getFontById; return id for branding to resolve
    return id;
  }
  return brandingFont || "heebo";
}
