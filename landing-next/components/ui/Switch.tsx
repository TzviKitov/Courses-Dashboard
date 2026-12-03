"use client";

interface SwitchProps {
  checked: boolean;
  onChange: (checked: boolean) => void;
  /** Accessible name (what the switch controls). */
  label: string;
  disabled?: boolean;
  /** Show "פעיל" / "כבוי" next to the switch (default true). */
  showState?: boolean;
}

/**
 * On/off switch. On is green with the thumb at the far side and the word "פעיל";
 * off is grey with the word "כבוי". Colours are fixed (not the course theme colour,
 * which is empty on the create pages and made the on state look like the off state).
 */
export function Switch({ checked, onChange, label, disabled = false, showState = true }: SwitchProps) {
  return (
    <span className="inline-flex items-center gap-2 shrink-0">
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-label={label}
        disabled={disabled}
        onClick={() => onChange(!checked)}
        className="relative h-7 w-12 rounded-full transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
        style={{
          background: checked ? "var(--color-success, #2E6B3A)" : "#9AA5AB",
          outlineColor: "var(--color-focus, #00739A)",
        }}
      >
        <span
          aria-hidden="true"
          className="absolute top-1 h-5 w-5 rounded-full bg-white shadow transition-all"
          style={{ insetInlineStart: checked ? "calc(100% - 1.5rem)" : "0.25rem" }}
        />
      </button>
      {showState && (
        <span
          className="text-xs font-semibold w-10"
          style={{ color: checked ? "var(--color-success, #2E6B3A)" : "var(--color-text-muted, #5F6B71)" }}
        >
          {checked ? "פעיל" : "כבוי"}
        </span>
      )}
    </span>
  );
}
