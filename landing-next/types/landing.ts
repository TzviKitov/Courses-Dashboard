// Landing page data schema
// This contract is shared between Flask backend and Next.js frontend

export type TargetAudienceTag =
  | "youth"
  | "young_adults"
  | "adults"
  | "seniors"
  | "parents"
  | "professionals"
  | "students"
  | "general";

export type Sector = "haredi" | "east_jerusalem" | "general";

export interface LandingPageData {
  id: string;

  // Course information
  course: {
    title: string;
    description: string;
    extendedDescription?: string;
    faqText?: string;
    syllabusText?: string;
    schedule: {
      startDate?: string;
      endDate?: string;
      interviewDate?: string;
      dates?: string;
      time?: string;
      days?: string;
    };
    location?: string;
    duration?: string;
    targetAudience?: string;
    audienceCategory?: string;
    ageRange?: string;
    sector?: Sector;
    genderSeparation?: "men_only" | "women_only" | "everyone";
    courseType?: "one_time" | "training" | "year_round";
    instructorName?: string;
    organization?: string;
    programAreas?: string[];
    role?: string;
    contactPhone?: string;
    contactEmail?: string;
    /** false = the contact details are for signed-in staff only. Missing = shown (older pages). */
    showContactPublicly?: boolean;
  };

  // Visual assets - URLs only (Supabase Storage). No base64.
  assets: {
    backgroundUrl?: string;
    bannerUrl?: string;
    backgroundThumbUrl?: string;
    backgroundFocus?: { x: number; y: number; zoom: number };
    bannerThumbUrl?: string;
    partnerLogos?: { id: string; name: string; url: string }[];
  };

  // Theme/colors (extracted from banner)
  theme?: {
    primary?: string;
    accent?: string;
    fontFamily?: string;
  };

  // Registration form configuration
  form: {
    requiresInterview: boolean;
    referralOptions: string[];
    /** The guide removed the email field from the registration form. */
    hideEmail?: boolean;
    paymentLink?: string;
    notifyRegistrants?: boolean;
    customQuestions?: import("@/lib/landings/custom-questions").CustomQuestion[];
  };

  // Structured metadata for dashboard filtering
  metadata?: {
    startDate?: string | null;
    price?: number | null;
    sector?: Sector | null;
    targetAudienceTags?: TargetAudienceTag[];
  };

  // Aggregates from DB
  likesCount?: number;

  // Metadata
  createdAt?: string;
}

// API response wrapper
export interface LandingApiResponse {
  success: boolean;
  data?: LandingPageData;
  error?: string;
}
