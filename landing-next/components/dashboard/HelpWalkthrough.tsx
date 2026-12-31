"use client";

import { useEffect, useState } from "react";
import type { HelpVideo } from "@/lib/help/guides";

const STEP_MS = 7000;

/** Captioned, auto-playing walkthrough. Pure CSS mock screens, no video file. */
export function HelpWalkthrough({ video }: { video: HelpVideo }) {
  const [i, setI] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [tick, setTick] = useState(0);
  const n = video.steps.length;
  const step = video.steps[i];

  useEffect(() => {
    if (!playing) return;
    const t = setTimeout(() => {
      if (i >= n - 1) {
        setPlaying(false);
      } else {
        setI(i + 1);
        setTick((x) => x + 1);
      }
    }, STEP_MS);
    return () => clearTimeout(t);
  }, [playing, i, n]);

  const go = (to: number) => {
    setI(Math.min(n - 1, Math.max(0, to)));
    setTick((x) => x + 1);
  };

  const playLabel = playing ? "השהיה" : i >= n - 1 ? "מההתחלה" : "הפעלה";

  return (
    <section
      aria-label={video.title}
      className="rounded-xl border overflow-hidden"
      style={{ borderColor: "var(--brand-border)", background: "var(--brand-surface)" }}
    >
      <div className="p-4 sm:p-6 grid gap-5 md:grid-cols-2 items-center">
        <div
          key={`${i}-${tick}`}
          className="rounded-lg border overflow-hidden"
          style={{ borderColor: "var(--brand-border)", background: "#fff", color: "#222" }}
          aria-hidden="true"
        >
          <div className="px-3 py-1.5 text-xs border-b" style={{ background: "#f3f3f3", color: "#666" }}>
            {step.where}
          </div>
          <div className="p-4 space-y-2">
            {step.rows.map((r, k) => (
              <div
                key={r}
                className="help-row rounded-md border px-3 py-2 text-sm"
                style={{ borderColor: "#e5e5e5", animationDelay: `${k * 0.25}s` }}
              >
                {r}
              </div>
            ))}
            <div
              className="help-focus inline-block rounded-md px-3 py-2 text-sm font-semibold"
              style={{ background: "#E8894A", color: "#fff" }}
            >
              {step.focus}
            </div>
          </div>
        </div>
        <div>
          <p className="text-xs mb-1" style={{ color: "var(--brand-text-muted)" }}>
            שלב {i + 1} מתוך {n}
          </p>
          <h2 className="text-xl font-bold mb-2">{step.title}</h2>
          <p className="leading-relaxed" aria-live="polite">
            {step.text}
          </p>
        </div>
      </div>
      <div className="px-4 pb-4 sm:px-6 flex items-center gap-3 flex-wrap">
        <button
          type="button"
          className="px-3 py-1.5 rounded-md border text-sm"
          onClick={() => {
            if (!playing && i >= n - 1) go(0);
            setPlaying((p) => !p);
          }}
        >
          {playLabel}
        </button>
        <button type="button" className="px-3 py-1.5 rounded-md border text-sm" onClick={() => go(i - 1)} disabled={i === 0}>
          הקודם
        </button>
        <button type="button" className="px-3 py-1.5 rounded-md border text-sm" onClick={() => go(i + 1)} disabled={i === n - 1}>
          הבא
        </button>
        <div className="flex-1 min-w-[120px] flex gap-1">
          {video.steps.map((s, k) => (
            <button
              key={s.title}
              type="button"
              aria-label={`שלב ${k + 1}: ${s.title}`}
              aria-current={k === i ? "step" : undefined}
              onClick={() => go(k)}
              className="h-2 flex-1 rounded-full"
              style={{ background: k <= i ? "#E8894A" : "var(--brand-border)" }}
            />
          ))}
        </div>
      </div>
      <style>{`
        .help-row{animation:helpIn .5s both}
        .help-focus{animation:helpPulse 1.6s .8s infinite}
        @keyframes helpIn{from{opacity:0;transform:translateY(6px)}to{opacity:1;transform:none}}
        @keyframes helpPulse{50%{box-shadow:0 0 0 6px rgba(232,137,74,.35)}}
        @media (prefers-reduced-motion:reduce){.help-row,.help-focus{animation:none}}
      `}</style>
    </section>
  );
}
