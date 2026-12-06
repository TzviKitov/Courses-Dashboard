"use client";

import { useState } from "react";
import { MAX_REVISION_NOTE } from "@/lib/banner/prompts";

interface BannerRevisionProps {
  /** The one correction round was already spent on this banner. */
  used: boolean;
  /** A banner exists to correct. */
  hasBanner: boolean;
  /** A generation is running. */
  busy: boolean;
  onSubmit: (note: string) => void;
}

/** Common requests as one-tap chips: each one is understood exactly (see lib/banner/revision). */
const QUICK_FIXES = ["רק בנים", "רק בנות", "בלי אנשים", "בהיר יותר", "יותר צבעוני", "פחות עמוס"];

/**
 * One correction round for the AI banner: the user describes what to change and the
 * image is generated again with that note on top of the same design. Only once per
 * banner; a normal new generation gives a fresh round.
 */
export function BannerRevision({ used, hasBanner, busy, onSubmit }: BannerRevisionProps) {
  const [note, setNote] = useState("");
  if (!hasBanner) return null;

  const trimmed = note.trim();
  return (
    <div className="bg-white rounded-2xl p-6 shadow-sm border border-gray-200 space-y-3">
      <h3 className="text-lg font-bold text-gray-900">תיקון אחד עם AI</h3>
      {used ? (
        <p className="text-sm text-gray-500">
          סבב התיקון נוצל. כדי לתקן שוב, צרו באנר חדש מההתחלה.
        </p>
      ) : (
        <>
          <p className="text-sm text-gray-500">
            מה לשנות בתמונה? יש סבב תיקון אחד, אז כדאי לכתוב הכול בבת אחת.
          </p>
          <div className="flex flex-wrap gap-2" aria-label="תיקונים נפוצים">
            {QUICK_FIXES.map((fix) => {
              const on = note.includes(fix);
              return (
                <button
                  key={fix}
                  type="button"
                  disabled={busy}
                  aria-pressed={on}
                  onClick={() =>
                    setNote((cur) =>
                      cur.includes(fix)
                        ? cur.replace(fix, "").replace(/^[,\s]+|[,\s]+$/g, "").replace(/,\s*,/g, ",")
                        : (cur.trim() ? cur.trim() + ", " : "") + fix
                    )
                  }
                  className={`av-chip px-3 py-1.5 text-sm rounded-full border ${on ? "border-gray-900 bg-gray-900 text-white" : "border-gray-200 bg-white text-gray-700"}`}
                >
                  {fix}
                </button>
              );
            })}
          </div>
          <textarea
            rows={3}
            value={note}
            maxLength={MAX_REVISION_NOTE}
            onChange={(e) => setNote(e.target.value)}
            disabled={busy}
            placeholder="או כתבו במילים שלכם, למשל: יותר ירוק, אנשים ברקע בלבד"
            className="w-full p-3 rounded-lg border border-gray-200 bg-white text-gray-900 focus:ring-2 focus:ring-course outline-none text-sm"
          />
          <div className="flex items-center justify-between gap-3">
            <span className="text-xs text-gray-400 tabular-nums">
              {note.length}/{MAX_REVISION_NOTE}
            </span>
            <button
              type="button"
              disabled={busy || trimmed.length < 3}
              onClick={() => onSubmit(trimmed)}
              className="av-btn av-btn-primary disabled:opacity-50"
            >
              תקן עם AI
            </button>
          </div>
        </>
      )}
    </div>
  );
}
