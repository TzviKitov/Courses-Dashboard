"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { BannerPreview } from "@/components/course/BannerPreview";
import { BannerRevision } from "@/components/course/BannerRevision";
import { DesignGuidePanel } from "@/components/course/design/DesignGuidePanel";
import { LogoPicker } from "@/components/course/LogoPicker";
import { useToast } from "@/components/ui/Toast";
import { buildAllGoogleFontUrls, getFontById } from "@/constants/fonts";
import { requestBanner, type BannerResult } from "@/lib/course/banner-stream";
import { OptimizedImage } from "@/components/ui/OptimizedImage";
import {
  defaultCourseData,
  normalizeDesignPreferences,
  type DesignPreferences,
  type Logo,
} from "@/types/course";

export interface DesignEditorCourse {
  title: string;
  subtitle: string;
  description: string;
  duration: string;
  location: string;
  dates: string;
  days: string;
  time: string;
  bannerUrl: string;
  backgroundUrl: string;
}

/** Edit an existing course's design: new style choices, a fresh banner and one AI correction. */
export function DesignEditor({
  landingId,
  initial,
}: {
  landingId: string;
  initial: DesignEditorCourse;
}) {
  const router = useRouter();
  const { toast } = useToast();
  const [prefs, setPrefs] = useState<DesignPreferences>(() =>
    normalizeDesignPreferences(defaultCourseData.design_preferences)
  );
  const [logos, setLogos] = useState<Logo[]>([]);
  const [uploadSession, setUploadSession] = useState<string | undefined>();
  /** The newly generated images (not saved yet). */
  const [draft, setDraft] = useState<BannerResult | null>(null);
  const [revisionUsed, setRevisionUsed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [saving, setSaving] = useState(false);
  const [status, setStatus] = useState("");
  const [progress, setProgress] = useState(0);
  const [startTime, setStartTime] = useState<number | null>(null);
  const [error, setError] = useState("");
  const abortRef = useRef<AbortController | null>(null);

  type Slot = "banner" | "background";
  type Picked = { url: string; thumb: string } | null;
  /** Manual changes to the two images: a new upload, or null for "removed". Not saved yet. */
  const [manual, setManual] = useState<Partial<Record<Slot, Picked>>>({});
  const [manualSession, setManualSession] = useState<string | undefined>();
  const [uploadingSlot, setUploadingSlot] = useState<Slot | null>(null);
  const fileRefs = { banner: useRef<HTMLInputElement>(null), background: useRef<HTMLInputElement>(null) };

  /** What each place shows now: a manual change, else the new generation, else the saved image. */
  const shown = (slot: Slot): string => {
    const m = manual[slot];
    if (m !== undefined) return m ? m.url : "";
    if (draft) return slot === "banner" ? draft.banner : draft.background;
    return slot === "banner" ? initial.bannerUrl : initial.backgroundUrl;
  };

  const uploadSlot = async (slot: Slot, file: File | null) => {
    if (!file) return;
    setError("");
    setUploadingSlot(slot);
    try {
      const form = new FormData();
      form.append("file", file);
      // The upload API names the file after its kind, so the two places use two kinds and
      // never overwrite each other (and never the generated "banner" / "hero" files).
      form.append("kind", slot === "banner" ? "flyer" : "inspiration");
      const session = draft?.sessionId ?? manualSession;
      if (session) form.append("sessionId", session);
      const res = await fetch("/api/upload-design-image", { method: "POST", body: form });
      const data = await res.json();
      if (!data.ok) throw new Error(data.error || "ההעלאה נכשלה");
      if (!draft) setManualSession(data.sessionId);
      setManual((prev) => ({ ...prev, [slot]: { url: data.url, thumb: data.thumbUrl } }));
    } catch (e) {
      setError(e instanceof Error ? e.message : "ההעלאה נכשלה");
    } finally {
      setUploadingSlot(null);
    }
  };

  const hasChanges = Boolean(draft) || Object.keys(manual).length > 0;

  useEffect(() => {
    for (const url of buildAllGoogleFontUrls()) {
      if (document.querySelector(`link[href="${url}"]`)) continue;
      const link = document.createElement("link");
      link.rel = "stylesheet";
      link.href = url;
      document.head.appendChild(link);
    }
  }, []);

  const changePrefs = (next: DesignPreferences) => {
    setPrefs(next);
    setDraft(null);
    setRevisionUsed(false);
  };

  const sameAsFlyer =
    prefs.source === "upload" && prefs.background_mode === "same_as_flyer";

  const generate = async (note?: string) => {
    setError("");
    if (sameAsFlyer) {
      const flyer = prefs.uploaded_flyer_url;
      if (!flyer || !uploadSession) {
        setError("יש להעלות פלאייר קודם");
        return;
      }
      const thumb = prefs.uploaded_flyer_thumb_url || flyer;
      setDraft({
        banner: flyer,
        bannerThumb: thumb,
        background: flyer,
        backgroundThumb: thumb,
        sessionId: uploadSession,
      });
      return;
    }

    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    setBusy(true);
    setStatus("שולח בקשה ליצירת באנר...");
    setProgress(0);
    setStartTime(Date.now());
    setDraft(null);
    setManual({});
    setManualSession(undefined);
    try {
      const result = await requestBanner(
        {
          course: {
            title_he: initial.title,
            subtitle_he: initial.subtitle.trim(),
            duration: initial.duration,
            schedule: { dates: initial.dates, days: initial.days, time: initial.time },
            location: initial.location,
          },
          design: prefs,
          revision: note ? { note } : undefined,
          branding: { logos, colors: { primary: null, accent: null } },
          sessionId: prefs.source === "upload" ? uploadSession : undefined,
        },
        {
          signal: controller.signal,
          onProgress: (m, p) => {
            setStatus(m);
            if (p) setProgress(p);
          },
        }
      );
      setDraft(result);
      setRevisionUsed(Boolean(note));
      setProgress(100);
    } catch (e) {
      if (controller.signal.aborted) return;
      setError(e instanceof Error ? e.message : "יצירת הבאנר נכשלה");
    } finally {
      if (abortRef.current === controller) abortRef.current = null;
      setBusy(false);
      setStartTime(null);
      setStatus("");
    }
  };

  const save = async () => {
    if (!hasChanges) return;
    setSaving(true);
    try {
      const bannerFont = getFontById(prefs.fonts.banner_font_id);
      const landingFont =
        prefs.fonts.landing_font_mode === "custom" && prefs.fonts.landing_font_id
          ? getFontById(prefs.fonts.landing_font_id)
          : bannerFont;
      const pick = (slot: Slot): Picked | undefined => {
        const m = manual[slot];
        if (m !== undefined) return m;
        if (!draft) return undefined;
        return slot === "banner"
          ? { url: draft.banner, thumb: draft.bannerThumb }
          : { url: draft.background, thumb: draft.backgroundThumb };
      };
      const banner = pick("banner");
      const background = pick("background");
      const remove: Slot[] = [];
      if (banner === null) remove.push("banner");
      if (background === null) remove.push("background");
      const r = await fetch(`/api/landings/${landingId}/design`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sessionId: draft?.sessionId ?? manualSession,
          banner: banner?.url,
          bannerThumb: banner?.thumb,
          background: background?.url,
          backgroundThumb: background?.thumb,
          remove,
          colors: draft?.colors,
          fontFamily: draft ? landingFont?.name : undefined,
        }),
      });
      const data = await r.json().catch(() => ({}));
      if (!r.ok || !data.success) throw new Error(data.error || "השמירה נכשלה");
      toast("העיצוב נשמר", "success");
      router.push(`/dashboard/my/${landingId}`);
      router.refresh();
    } catch (e) {
      toast(e instanceof Error ? e.message : "השמירה נכשלה", "error");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="flex flex-col lg:flex-row gap-6 items-start">
      <div className="w-full lg:w-2/3 space-y-6">
        <section className="rounded-2xl border border-gray-200 bg-white p-5 space-y-6">
          <div>
            <h2 className="text-base font-bold text-gray-900 mb-1">התמונות של המענה</h2>
            <p className="text-sm text-gray-500 mb-3">
              אפשר להסיר תמונה עם ה-X ולהעלות אחרת במקומה, או ליצור חדשות מטה. כלום לא משתנה עד שתשמרו.
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {(
                [
                  { slot: "banner" as Slot, title: "הבאנר (הפלאייר)" },
                  { slot: "background" as Slot, title: "תמונת הרקע של דף הנחיתה" },
                ]
              ).map(({ slot, title }) => (
                <div key={slot} className="rounded-xl border border-gray-200 p-3 space-y-2">
                  <p className="text-sm font-semibold text-gray-900">{title}</p>
                  <div className="relative aspect-[16/9] rounded-lg overflow-hidden bg-gray-100 flex items-center justify-center">
                    {shown(slot) ? (
                      <>
                        <OptimizedImage src={shown(slot)} alt={title} fill sizes="320px" className="object-cover" />
                        <button
                          type="button"
                          aria-label={`הסרת ${title}`}
                          title="הסרת התמונה"
                          onClick={() => setManual((prev) => ({ ...prev, [slot]: null }))}
                          className="absolute top-1.5 left-1.5 z-10 flex h-7 w-7 items-center justify-center rounded-full bg-black/60 text-white hover:bg-black/80"
                        >
                          <span className="material-symbols-rounded" aria-hidden style={{ fontSize: 18 }}>close</span>
                        </button>
                      </>
                    ) : (
                      <span className="text-xs text-gray-400">אין תמונה</span>
                    )}
                  </div>
                  <button
                    type="button"
                    disabled={uploadingSlot !== null}
                    onClick={() => fileRefs[slot].current?.click()}
                    className="h-10 px-4 rounded-lg border border-gray-200 bg-white text-sm font-semibold text-gray-900 disabled:opacity-50"
                  >
                    {uploadingSlot === slot ? "מעלה..." : shown(slot) ? "החלפה בתמונה אחרת" : "העלאת תמונה"}
                  </button>
                  <input
                    ref={fileRefs[slot]}
                    type="file"
                    accept="image/jpeg,image/png,image/webp,image/gif"
                    className="hidden"
                    onChange={(e) => {
                      void uploadSlot(slot, e.target.files?.[0] ?? null);
                      e.target.value = "";
                    }}
                  />
                </div>
              ))}
            </div>
          </div>
          <p className="text-sm text-gray-500">
            או בחרו עיצוב חדש וצרו באנר ורקע מחדש. התמונות הנוכחיות נשארות עד שתשמרו.
          </p>
          <LogoPicker selectedLogos={logos} onSelect={setLogos} />
          <DesignGuidePanel
            textLength={initial.title.length + initial.subtitle.length}
            prefs={prefs}
            sessionId={uploadSession}
            onChange={changePrefs}
            onSessionId={setUploadSession}
          />
          <div className="pt-4 border-t border-gray-100 flex items-center justify-between gap-3">
            <p className="text-sm font-semibold text-gray-900">
              {sameAsFlyer ? "החלת התמונה" : "יצירת באנר ורקע"}
            </p>
            {busy ? (
              <button
                type="button"
                onClick={() => abortRef.current?.abort()}
                className="px-5 h-11 bg-white text-red-600 text-sm font-bold rounded-lg border border-red-200"
              >
                ביטול
              </button>
            ) : (
              <button type="button" onClick={() => void generate()} className="av-btn av-btn-primary">
                {sameAsFlyer ? "החל תמונה" : "צור"}
              </button>
            )}
          </div>
        </section>

        <div className="flex gap-3">
          <button
            type="button"
            disabled={!hasChanges || saving || busy}
            onClick={() => void save()}
            className="av-btn av-btn-primary disabled:opacity-50"
          >
            {saving ? "שומר..." : "שמירת השינויים"}
          </button>
          <button
            type="button"
            onClick={() => router.push(`/dashboard/my/${landingId}`)}
            className="px-6 h-12 rounded-lg border border-gray-200 text-gray-500 font-medium"
          >
            ביטול
          </button>
        </div>
      </div>

      <div className="w-full lg:w-1/3 lg:sticky lg:top-8 space-y-4">
        <BannerPreview
          bannerUrl={shown("banner")}
          backgroundUrl={shown("background")}
          isLoading={busy}
          status={status}
          progress={progress}
          startTime={startTime}
          error={error}
          onCancel={() => abortRef.current?.abort()}
        />
        <BannerRevision
          used={revisionUsed}
          hasBanner={Boolean(draft) && prefs.source === "generate"}
          busy={busy}
          onSubmit={(note) => void generate(note)}
        />
      </div>
    </div>
  );
}
