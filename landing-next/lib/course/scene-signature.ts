import type { DesignPreferences } from "@/types/course";

/**
 * The design choices that shape the generated picture itself (not the text drawn on it).
 * Changing the logos or the course details leaves this the same, so the saved scene can be reused
 * and only the text and logos are put on it again.
 */
export function sceneSignature(prefs: DesignPreferences): string {
  return JSON.stringify({
    source: prefs.source,
    styles: prefs.visual_styles,
    comp: prefs.compositions,
    color: prefs.color_mode,
    palettes: prefs.palette_ids ?? null,
    manual: prefs.manual_colors ?? null,
    bg: prefs.background_prompt?.mode,
    bgText: prefs.background_prompt?.text ?? "",
    bgInspiration: prefs.background_prompt?.inspiration_url ?? "",
    brief: prefs.free_brief ?? "",
  });
}

/** A saved text-free scene exists that matches the current design choices. */
export function canReuseScene(
  prefs: DesignPreferences,
  assets: { background_url?: string; scene_sig?: string }
): boolean {
  return (
    prefs.source === "generate" &&
    prefs.compositions?.[0] !== "free" &&
    Boolean(assets.background_url) &&
    assets.scene_sig === sceneSignature(prefs)
  );
}
