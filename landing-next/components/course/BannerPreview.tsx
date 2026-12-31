"use client";

import { FocusPicker } from "@/components/course/FocusPicker";
import { focusStyle, type ImageFocus } from "@/lib/landing/focus";
import { useState, useEffect } from "react";
import { OptimizedImage } from "@/components/ui/OptimizedImage";

interface BannerPreviewProps {
  bannerUrl?: string;
  backgroundUrl?: string;
  /** Which part of the background the landing page shows; with onFocusChange it can be dragged. */
  focus?: ImageFocus;
  onFocusChange?: (next: ImageFocus) => void;
  isLoading?: boolean;
  status?: string;
  progress?: number;
  startTime?: number | null;
  error?: string;
  onCancel?: () => void;
}

function DownloadLink({
  kind,
  url,
  label,
}: {
  kind: "banner" | "background";
  url: string;
  label: string;
}) {
  const qs = new URLSearchParams({ kind, url });
  return (
    <a
      href={`/api/download-asset?${qs.toString()}`}
      download
      className="mt-3 inline-flex items-center gap-2 px-4 h-10 rounded-lg border border-gray-200 text-sm font-semibold text-gray-900 hover:bg-gray-50"
    >
      <span className="material-symbols-outlined" aria-hidden="true">download</span>
      {label}
    </a>
  );
}

function ElapsedTimer({ startTime }: { startTime: number }) {
  const [elapsed, setElapsed] = useState(0);

  useEffect(() => {
    const interval = setInterval(() => {
      setElapsed(Math.floor((Date.now() - startTime) / 1000));
    }, 1000);
    return () => clearInterval(interval);
  }, [startTime]);

  const minutes = Math.floor(elapsed / 60);
  const seconds = elapsed % 60;
  const formatted = minutes > 0
    ? `${minutes}:${seconds.toString().padStart(2, "0")}`
    : `${seconds} שניות`;

  return (
    <span className="text-xs text-gray-400 tabular-nums">{formatted}</span>
  );
}

const STEPS = [
  { key: "logos", label: "טעינת לוגואים", minProgress: 0 },
  { key: "banner", label: "יצירת באנר", minProgress: 15 },
  { key: "background", label: "יצירת תמונת רקע", minProgress: 55 },
  { key: "colors", label: "חילוץ צבעים", minProgress: 92 },
] as const;

export function BannerPreview({
  bannerUrl,
  backgroundUrl,
  focus,
  onFocusChange,
  isLoading,
  status,
  progress = 0,
  startTime,
  error,
  onCancel,
}: BannerPreviewProps) {
  return (
    <div className="space-y-4">
      {/* Banner Preview */}
      <div className="bg-white rounded-2xl p-6 shadow-sm border border-gray-200">
        <h3 className="text-lg font-bold text-gray-900 mb-4">באנר המענה</h3>
        <div className="relative aspect-[16/9] rounded-xl overflow-hidden bg-gray-100 flex items-center justify-center">
          {isLoading ? (
            <div className="flex flex-col items-center gap-4 px-6 w-full">
              {/* Spinner */}
              <div className="w-10 h-10 border-4 border-course border-t-transparent rounded-full animate-spin" />

              {/* Status message */}
              <p className="text-sm text-gray-600 font-medium text-center">
                {status || "מייצר באנר..."}
              </p>

              {/* Progress bar */}
              <div className="w-full max-w-xs">
                <div className="h-2 bg-gray-200 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-course rounded-full transition-all duration-700 ease-out"
                    style={{ width: `${progress}%` }}
                  />
                </div>
                <div className="flex justify-between mt-1.5">
                  <span className="text-xs text-gray-400">{progress}%</span>
                  {startTime && <ElapsedTimer startTime={startTime} />}
                </div>
              </div>

              {/* Step indicators */}
              <div className="flex items-center gap-1.5 mt-1">
                {STEPS.map((step) => {
                  const isActive = progress >= step.minProgress && progress < (STEPS[STEPS.indexOf(step) + 1]?.minProgress ?? 100);
                  const isDone = progress >= (STEPS[STEPS.indexOf(step) + 1]?.minProgress ?? 100);
                  return (
                    <div key={step.key} className="flex items-center gap-1.5">
                      <div
                        className={`w-2.5 h-2.5 rounded-full transition-all duration-300 ${
                          isDone
                            ? "bg-green-500"
                            : isActive
                              ? "bg-course animate-pulse"
                              : "bg-gray-300"
                        }`}
                        title={step.label}
                      />
                      {STEPS.indexOf(step) < STEPS.length - 1 && (
                        <div
                          className={`w-4 h-0.5 transition-all duration-300 ${
                            isDone ? "bg-green-500" : "bg-gray-200"
                          }`}
                        />
                      )}
                    </div>
                  );
                })}
              </div>

              {onCancel && (
                <button
                  type="button"
                  onClick={onCancel}
                  className="mt-1 px-4 h-9 text-sm font-semibold text-red-600 bg-white border border-red-200 rounded-lg hover:bg-red-50 transition-colors"
                >
                  ביטול יצירה
                </button>
              )}
            </div>
          ) : bannerUrl ? (
            <OptimizedImage
              src={bannerUrl}
              alt="תצוגה מקדימה של באנר המענה"
              fill
              sizes="(max-width: 768px) 100vw, 640px"
              className="object-cover"
            />
          ) : error ? (
            <div className="flex flex-col items-center gap-3 px-6 text-center">
              <div className="w-12 h-12 rounded-full bg-red-100 flex items-center justify-center">
                <svg className="w-6 h-6 text-red-500" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v3.75m9-.75a9 9 0 1 1-18 0 9 9 0 0 1 18 0Zm-9 3.75h.008v.008H12v-.008Z" />
                </svg>
              </div>
              <p className="text-sm font-medium text-red-600">{error}</p>
            </div>
          ) : (
            <p className="text-sm text-gray-400">לא נוצר באנר עדיין</p>
          )}
        </div>
        {bannerUrl && !isLoading && (
          <DownloadLink
            kind="banner"
            url={bannerUrl}
            label="הורדת הפלאייר (PNG)"
          />
        )}
      </div>

      {/* Background Preview */}
      {(backgroundUrl || bannerUrl) && (
        <div className="bg-white rounded-2xl p-6 shadow-sm border border-gray-200">
          <h3 className="text-lg font-bold text-gray-900 mb-4">תמונת רקע לדף נחיתה</h3>
          {onFocusChange && backgroundUrl && !isLoading ? (
            <FocusPicker key={backgroundUrl} src={backgroundUrl} value={focus} onChange={onFocusChange} />
          ) : (
            <>
              <div className="relative aspect-[16/9] rounded-xl overflow-hidden bg-gray-100">
            <OptimizedImage
              src={backgroundUrl || bannerUrl || ""}
              alt="תצוגה מקדימה של רקע דף הנחיתה"
              fill
              sizes="(max-width: 768px) 100vw, 640px"
              className="object-cover"
              style={focusStyle(focus)}
            />
          </div>
          <p className="text-xs text-gray-400 mt-2">
            תמונה זו תשמש כרקע ה-Hero בדף הנחיתה
          </p>
            </>
          )}
          {backgroundUrl && !isLoading && (
            <DownloadLink
              kind="background"
              url={backgroundUrl}
              label="הורדת תמונת הרקע (PNG)"
            />
          )}
        </div>
      )}
    </div>
  );
}
