"use client";

import { useRef, useState } from "react";
import { CENTER, MAX_ZOOM, dragFocus, focusStyle, type ImageFocus } from "@/lib/landing/focus";
import { toMediaPath } from "@/lib/ui/media-path";
import { safeImgSrc } from "@/lib/ui/safe-img-src";

/** Drag the picture of the landing page to choose what is seen, on a computer and on a phone. */
export function FocusPicker({ src, value, onChange }: { src: string; value?: ImageFocus; onChange: (next: ImageFocus) => void }) {
  const focus = value ?? CENTER;
  const [size, setSize] = useState({ width: 0, height: 0 });
  const drag = useRef<{ x: number; y: number; from: ImageFocus } | null>(null);
  const url = safeImgSrc(toMediaPath(src));

  const measure = (img: HTMLImageElement | null) => {
    if (img?.complete && img.naturalWidth && img.naturalWidth !== size.width) {
      setSize({ width: img.naturalWidth, height: img.naturalHeight });
    }
  };

  const frame = (label: string, shape: string, width: string) => (
    <div className={width}>
      <p className="text-xs text-gray-500 mb-1">{label}</p>
      <div
        role="application"
        tabIndex={0}
        aria-label={`מיקום התמונה, ${label}. גררו, או השתמשו בחצים`}
        className={`relative ${shape} overflow-hidden rounded-lg bg-gray-100 cursor-grab active:cursor-grabbing select-none`}
        style={{ touchAction: "none" }}
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          drag.current = { x: e.clientX, y: e.clientY, from: focus };
        }}
        onPointerMove={(e) => {
          const start = drag.current;
          if (!start) return;
          const box = e.currentTarget.getBoundingClientRect();
          onChange(dragFocus(start.from, e.clientX - start.x, e.clientY - start.y, box, size));
        }}
        onPointerUp={() => (drag.current = null)}
        onPointerCancel={() => (drag.current = null)}
        onKeyDown={(e) => {
          const step = { ArrowLeft: [-5, 0], ArrowRight: [5, 0], ArrowUp: [0, -5], ArrowDown: [0, 5] }[e.key];
          if (!step) return;
          e.preventDefault();
          onChange({ ...focus, x: Math.min(100, Math.max(0, focus.x + step[0])), y: Math.min(100, Math.max(0, focus.y + step[1])) });
        }}
      >
        {/* eslint-disable-next-line @next/next/no-img-element -- its natural size is needed for dragging */}
        <img
          src={url}
          alt=""
          draggable={false}
          ref={measure}
          onLoad={(e) => measure(e.currentTarget)}
          className="absolute inset-0 h-full w-full object-cover pointer-events-none"
          style={focusStyle(focus)}
        />
      </div>
    </div>
  );

  return (
    <div className="space-y-3">
      <div className="flex items-start gap-3">
        {frame("כך זה במחשב", "aspect-[3/1]", "flex-1 min-w-0")}
        {frame("בטלפון", "aspect-square", "w-24 shrink-0")}
      </div>
      <p className="text-sm text-gray-600">גררו את התמונה כדי לבחור מה רואים.</p>
      <div className="flex items-center gap-3">
        <label className="flex flex-1 items-center gap-2 text-sm text-gray-600">
          הגדלה
          <input
            type="range"
            min={1}
            max={MAX_ZOOM}
            step={0.05}
            value={focus.zoom}
            onChange={(e) => onChange({ ...focus, zoom: Number(e.target.value) })}
            className="flex-1 h-11"
          />
        </label>
        <button type="button" onClick={() => onChange(CENTER)} className="min-h-11 text-sm font-semibold underline">
          איפוס
        </button>
      </div>
    </div>
  );
}
