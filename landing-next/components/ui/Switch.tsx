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
        className="relative shrink-0 rounded-full border-0 p-0 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
        style={{
          // fixed size: a flex parent must never squeeze it into a round blob
          width: 40,
          minWidth: 40,
          height: 22,
          minHeight: 22,
          background: checked ? "var(--color-success, #2E6B3A)" : "#C5CDD1",
          outlineColor: "var(--color-focus, #00739A)",
        }}
      >
        <span
          aria-hidden="true"
          className="absolute rounded-full bg-white transition-all"
          style={{
            top: 3,
            width: 16,
            height: 16,
            insetInlineStart: checked ? 21 : 3,
          }}
        />
      </button>
      {showState && (
        <span
          className="text-xs font-medium w-9"
          style={{ color: checked ? "var(--color-success, #2E6B3A)" : "var(--color-text-muted, #5F6B71)" }}
        >
          {checked ? "פעיל" : "כבוי"}
        </span>
      )}
    </span>
  );
}
