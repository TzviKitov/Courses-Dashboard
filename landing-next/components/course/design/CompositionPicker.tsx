"use client";

import type { ReactNode } from "react";
import { COMPOSITIONS, type CompositionId } from "@/constants/design-guide";

/**
 * Composition chooser: for each layout a schematic drawing (where things go) and an
 * example of the banner it produces (how it should look). The drawings use no real
 * content, only the layout and the look.
 */

const LINE = "#9AA5AB";
const INK = "#2B3A42";

function Tile({ caption, children }: { caption: string; children: ReactNode }) {
  return (
    <figure className="m-0">
      <div className="rounded-lg overflow-hidden border border-gray-200 bg-white">{children}</div>
      <figcaption className="mt-1 text-[11px] text-gray-500">{caption}</figcaption>
    </figure>
  );
}

/** Schematic: outlines only. */
function Sketch({ id }: { id: CompositionId }) {
  return (
    <svg viewBox="0 0 160 90" className="block w-full h-auto" role="img" aria-label="שרטוט סכמתי">
      <rect width="160" height="90" fill="#FFFFFF" />
      {id === "pyramid" && (
        <>
          <rect x="1" y="1" width="158" height="88" rx="4" fill="#F1F4F5" stroke={LINE} strokeWidth="1.2" />
          <path d="M1 62 C30 52 52 58 80 60 C108 54 134 50 159 60 L159 85 Q159 89 155 89 L5 89 Q1 89 1 85 Z" fill="#E1E7E9" />
          <circle cx="62" cy="48" r="6" fill="#C9D2D6" />
          <path d="M52 76 C52 60 72 60 72 76 Z" fill="#C9D2D6" />
          <circle cx="98" cy="50" r="6" fill="#C9D2D6" />
          <path d="M88 78 C88 62 108 62 108 78 Z" fill="#C9D2D6" />
          <rect x="6" y="5" width="22" height="8" rx="2" fill="none" stroke={LINE} strokeWidth="1" strokeDasharray="2 1.5" />
          <rect x="40" y="6" width="80" height="24" rx="5" fill={INK} opacity="0.18" stroke={INK} strokeWidth="1.2" />
          <rect x="56" y="11" width="48" height="6" rx="2" fill={INK} />
          <rect x="64" y="21" width="32" height="3" rx="1.5" fill="#6C7A82" />
          <rect x="44" y="76" width="72" height="9" rx="4.5" fill={INK} opacity="0.18" stroke={INK} strokeWidth="1.2" />
          <rect x="58" y="79.5" width="44" height="2.5" rx="1.2" fill={INK} />
        </>
      )}
      {id === "hero_center" && (
        <>
          <circle cx="80" cy="30" r="14" fill="#E4E8EA" />
          <path d="M48 90 C50 58 64 50 80 50 C96 50 110 58 112 90 Z" fill="#E4E8EA" />
          <rect x="34" y="34" width="92" height="22" rx="3" fill="#FFFFFF" stroke={INK} strokeWidth="1.5" />
          <rect x="44" y="39" width="72" height="6" rx="2" fill={INK} />
          <rect x="54" y="48" width="52" height="3" rx="1.5" fill={LINE} />
        </>
      )}
      {id === "modular_grid" && (
        <>
          <rect x="1" y="1" width="158" height="88" rx="4" fill="#F1F4F5" stroke={LINE} strokeWidth="1.2" />
          <rect x="6" y="5" width="22" height="8" rx="2" fill="none" stroke={LINE} strokeWidth="1" strokeDasharray="2 1.5" />
          <rect x="40" y="6" width="80" height="24" rx="5" fill={INK} opacity="0.18" stroke={INK} strokeWidth="1.2" />
          <rect x="52" y="11" width="56" height="6" rx="2" fill={INK} />
          <rect x="60" y="21" width="40" height="3" rx="1.5" fill="#6C7A82" />
          {[0, 1].map((r) =>
            [0, 1, 2].map((c) => (
              <g key={`${r}${c}`}>
                <rect x={26 + c * 38} y={35 + r * 20} width="34" height="17" rx="1.5" fill="#E1E7E9" stroke={LINE} strokeWidth="1" />
                <circle cx={43 + c * 38} cy={41 + r * 20} r="3" fill="#C9D2D6" />
                <path d={`M${37 + c * 38} ${51 + r * 20} C${37 + c * 38} ${44 + r * 20} ${49 + c * 38} ${44 + r * 20} ${49 + c * 38} ${51 + r * 20} Z`} fill="#C9D2D6" />
              </g>
            ))
          )}
          <rect x="44" y="76" width="72" height="9" rx="4.5" fill={INK} opacity="0.18" stroke={INK} strokeWidth="1.2" />
          <rect x="58" y="79.5" width="44" height="2.5" rx="1.2" fill={INK} />
        </>
      )}
    </svg>
  );
}

/** Example of the finished banner: how the text, picture and details are laid out and how it looks. */
function Example({ id }: { id: CompositionId }) {
  return (
    <svg viewBox="0 0 160 90" className="block w-full h-auto" role="img" aria-label="דוגמה לתוצאה">
      <defs>
        <linearGradient id={`sky-${id}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#3B4F72" />
          <stop offset="0.55" stopColor="#D58F62" />
          <stop offset="1" stopColor="#2A3B2F" />
        </linearGradient>
        <linearGradient id={`soft-${id}`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#B9D3D6" />
          <stop offset="1" stopColor="#E8D5C4" />
        </linearGradient>
        <filter id={`blur-${id}`}>
          <feGaussianBlur stdDeviation="4" />
        </filter>
      </defs>

      {id === "pyramid" && (
        <>
          <rect width="160" height="90" fill={`url(#sky-pyramid)`} />
          <path d="M0 70 C30 56 54 62 80 66 C108 60 134 56 160 68 L160 90 L0 90 Z" fill="#1E2C24" />
          <circle cx="64" cy="55" r="5" fill="#C98F6B" />
          <path d="M56 78 C56 64 72 64 72 78 Z" fill="#6A8C6E" />
          <circle cx="98" cy="57" r="5" fill="#C98F6B" />
          <path d="M90 78 C90 66 106 66 106 78 Z" fill="#33485F" />
          <rect x="6" y="5" width="26" height="9" rx="3" fill="#FFF8E6" opacity="0.85" />
          <rect x="38" y="9" width="84" height="26" rx="6" fill="#08121E" opacity="0.5" />
          <text x="80" y="22" textAnchor="middle" fontSize="11" fontWeight="700" fill="#FFF" direction="rtl">שם הקורס</text>
          <text x="80" y="31" textAnchor="middle" fontSize="6" fill="#FFF" opacity="0.9" direction="rtl">כותרת משנה קצרה</text>
          <rect x="44" y="79" width="72" height="8" rx="4" fill="#08121E" opacity="0.8" />
          <text x="80" y="85" textAnchor="middle" fontSize="5.5" fontWeight="700" fill="#FFF" direction="rtl">02.01.2027 • 4 מפגשים</text>
        </>
      )}

      {id === "hero_center" && (
        <>
          <rect width="160" height="90" fill={`url(#soft-hero_center)`} />
          <g filter="url(#blur-hero_center)" opacity="0.85">
            <circle cx="80" cy="30" r="15" fill="#8895A0" />
            <path d="M44 90 C48 56 64 50 80 50 C96 50 112 56 116 90 Z" fill="#8895A0" />
          </g>
          <rect x="30" y="28" width="100" height="34" rx="7" fill="#08121E" opacity="0.5" />
          <text x="80" y="46" textAnchor="middle" fontSize="15" fontWeight="800" fill="#FFF" direction="rtl">שם הקורס</text>
          <text x="80" y="57" textAnchor="middle" fontSize="6.5" fill="#FFF" opacity="0.92" direction="rtl">משפט קצר וחד</text>
          <rect x="6" y="5" width="26" height="9" rx="3" fill="#FFF8E6" opacity="0.85" />
          <rect x="44" y="79" width="72" height="8" rx="4" fill="#08121E" opacity="0.8" />
          <text x="80" y="85" textAnchor="middle" fontSize="5.5" fontWeight="700" fill="#FFF" direction="rtl">02.01.2027 • 4 מפגשים</text>
        </>
      )}

      {id === "modular_grid" && (
        <>
          <rect width="160" height="90" fill="#A9B3A0" />
          <rect x="6" y="5" width="26" height="9" rx="3" fill="#FFF8E6" opacity="0.9" />
          <rect x="38" y="7" width="84" height="26" rx="6" fill="#08121E" opacity="0.5" />
          <text x="80" y="20" textAnchor="middle" fontSize="10" fontWeight="800" fill="#FFF" direction="rtl">שם הקורס</text>
          <text x="80" y="29" textAnchor="middle" fontSize="6" fill="#FFF" opacity="0.92" direction="rtl">כותרת משנה ארוכה יותר</text>
          {[0, 1].map((r) =>
            [0, 1, 2].map((c) => (
              <g key={`${r}${c}`}>
                <rect x={26 + c * 38} y={37 + r * 21} width="34" height="19" rx="1.5" fill={["#C98F6B", "#6A8C6E", "#8AA0B8", "#D8B07A", "#7A8FA6", "#B8856A"][r * 3 + c]} />
                <circle cx={43 + c * 38} cy={43 + r * 21} r="3.2" fill="#F1D2B8" />
                <path d={`M${36 + c * 38} ${56 + r * 21} C${36 + c * 38} ${47 + r * 21} ${50 + c * 38} ${47 + r * 21} ${50 + c * 38} ${56 + r * 21} Z`} fill="#33485F" opacity="0.85" />
              </g>
            ))
          )}
          <rect x="44" y="79" width="72" height="8" rx="4" fill="#08121E" opacity="0.8" />
          <text x="80" y="85" textAnchor="middle" fontSize="5.5" fontWeight="700" fill="#FFF" direction="rtl">02.01.2027 • 4 מפגשים</text>
        </>
      )}
    </svg>
  );
}

const TITLES: Record<string, string> = {
  pyramid: "1. פירמידה",
  hero_center: "2. גיבור (Hero)",
  modular_grid: "3. גריד מודולרי",
};

/** One-line fit: what the composition is best for. */
const BEST_FOR: Record<string, string> = {
  pyramid: "ברירת מחדל, מומלץ לרוב הפלאיירים",
  hero_center: "מומלץ לפרסומים ברשתות חברתיות",
  modular_grid: "מומלץ כשיש הרבה טקסט",
};

export function CompositionPicker({
  value,
  onSelect,
}: {
  value?: string;
  onSelect: (id: CompositionId) => void;
}) {
  return (
    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3" role="radiogroup" aria-label="קומפוזיציה">
      {COMPOSITIONS.map((comp) => {
        const selected = value === comp.id;
        return (
          <div
            key={comp.id}
            role="radio"
            aria-checked={selected}
            tabIndex={0}
            onClick={() => onSelect(comp.id as CompositionId)}
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                onSelect(comp.id as CompositionId);
              }
            }}
            className={`rounded-xl border p-3 text-right hover-nudge cursor-pointer space-y-2 ${
              selected ? "border-course bg-course/5 ring-1 ring-course/40" : "border-gray-200"
            }`}
          >
            <div>
              <span className="block text-sm font-bold text-gray-900">{TITLES[comp.id] ?? comp.label}</span>
              <span className="block text-xs text-gray-600">{BEST_FOR[comp.id] ?? comp.whenToChoose}</span>
            </div>
            <Tile caption="שרטוט סכמתי">
              <Sketch id={comp.id as CompositionId} />
            </Tile>
            <Tile caption="דוגמה לתוצאה">
              <Example id={comp.id as CompositionId} />
            </Tile>
          </div>
        );
      })}
    </div>
  );
}
