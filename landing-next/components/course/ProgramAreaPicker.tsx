"use client";

import { PROGRAM_AREA_OPTIONS } from "@/types/course";

/** "מאיפה בקידום?": choose one or more areas. Used when creating and when editing a course. */
export function ProgramAreaPicker({
  value,
  onChange,
  required = false,
}: {
  value: string[];
  onChange: (next: string[]) => void;
  required?: boolean;
}) {
  return (
    <fieldset className="flex flex-col gap-2 sm:col-span-2">
      <legend className="text-sm font-semibold text-gray-900">
        מאיפה בקידום? {required && <span className="text-red-500">*</span>}
        <span className="text-gray-500 font-normal"> (אפשר לבחור כמה)</span>
      </legend>
      <div className="flex flex-wrap gap-2 pt-1">
        {PROGRAM_AREA_OPTIONS.map((area) => {
          const selected = value.includes(area);
          return (
            <button
              key={area}
              type="button"
              aria-pressed={selected}
              onClick={() => onChange(selected ? value.filter((a) => a !== area) : [...value, area])}
              className={`px-3 h-10 rounded-full border text-sm font-medium transition-colors ${
                selected
                  ? "border-course bg-course/10 text-gray-900 ring-1 ring-course/40"
                  : "border-gray-200 text-gray-600 hover:bg-gray-50"
              }`}
            >
              {selected ? "✓ " : ""}
              {area}
            </button>
          );
        })}
      </div>
    </fieldset>
  );
}
