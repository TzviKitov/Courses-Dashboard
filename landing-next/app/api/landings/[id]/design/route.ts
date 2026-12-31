import { cleanFocus } from "@/lib/landing/focus";
import { userCanManageLanding } from "@/lib/auth/admin";
import { getSupabaseAdmin, isSupabaseConfigured, isSupabaseDbEnabled } from "@/lib/supabase/server";
import { getCurrentUser } from "@/lib/supabase/ssr";
import { getStoragePublicUrl, moveStoragePrefix, rewriteStorageUrl } from "@/lib/supabase/storage";

/**
 * PATCH /api/landings/[id]/design
 * Replace a course's banner, hero background, theme colours and font after creation.
 * The images were generated into tmp/{sessionId}/ by /api/banner; they are moved into a
 * fresh courses/{id}/r{stamp}/ folder (new URLs, so cached old images never show again).
 */
type Body = {
  focus?: unknown;
  sessionId?: string;
  banner?: string;
  bannerThumb?: string;
  background?: string;
  backgroundThumb?: string;
  colors?: { primary?: string; accent?: string };
  fontFamily?: string;
  /** Images to remove (the page falls back to its plain background / no banner). */
  remove?: unknown;
  /** The logos that are now on the banner. */
  logos?: { id?: unknown; name?: unknown; url?: unknown }[];
};

const HEX = /^#[0-9a-fA-F]{6}$/;

export async function PATCH(
  req: Request,
  ctx: { params: Promise<{ id: string }> }
) {
  const { id } = await ctx.params;

  if (!isSupabaseDbEnabled() || !isSupabaseConfigured()) {
    return Response.json({ success: false, error: "נדרש Supabase" }, { status: 503 });
  }
  const user = await getCurrentUser();
  if (!user) {
    return Response.json({ success: false, error: "Unauthorized" }, { status: 401 });
  }

  const admin = getSupabaseAdmin();
  const { data: existing } = await admin
    .from("landings")
    .select("owner_id, assets, theme")
    .eq("id", id)
    .maybeSingle();
  if (!existing) {
    return Response.json({ success: false, error: "Not found" }, { status: 404 });
  }
  if (!(await userCanManageLanding(user, id, existing.owner_id))) {
    return Response.json({ success: false, error: "Forbidden" }, { status: 403 });
  }

  let body: Body;
  try {
    body = (await req.json()) as Body;
  } catch {
    return Response.json({ success: false, error: "Invalid JSON" }, { status: 400 });
  }

  const remove = (Array.isArray(body.remove) ? body.remove : []).filter(
    (r): r is "banner" | "background" => r === "banner" || r === "background"
  );
  const hasImages = Boolean(body.banner || body.background);
  if (!hasImages && remove.length === 0 && !body.colors && !body.fontFamily && !Array.isArray(body.logos) && body.focus === undefined) {
    return Response.json({ success: false, error: "אין שינויים לשמירה" }, { status: 400 });
  }

  const prevAssets = (existing.assets ?? {}) as Record<string, unknown>;
  const assets: Record<string, unknown> = { ...prevAssets };

  if (hasImages) {
    const sessionId = typeof body.sessionId === "string" ? body.sessionId : "";
    if (!/^[a-z0-9]{6,40}$/i.test(sessionId)) {
      return Response.json({ success: false, error: "חסר מזהה תמונות" }, { status: 400 });
    }
    const fromPrefix = `tmp/${sessionId}`;
    // Only images that really live in this session's storage folder are accepted: an
    // arbitrary URL must never end up as the course image.
    const allowedBase = `${getStoragePublicUrl(fromPrefix)}/`;
    const urls = [body.banner, body.bannerThumb, body.background, body.backgroundThumb];
    for (const u of urls) {
      if (u !== undefined && (typeof u !== "string" || !u.startsWith(allowedBase) || u.includes(".."))) {
        return Response.json({ success: false, error: "כתובת תמונה לא תקינה" }, { status: 400 });
      }
    }

    const toPrefix = `courses/${id}/r${Date.now().toString(36)}`;
    const moved = await moveStoragePrefix(fromPrefix, toPrefix);
    if (moved.errors.length > 0) {
      console.warn("Design move had errors:", moved.errors);
      if (moved.moved.length === 0) {
        return Response.json({ success: false, error: "שמירת התמונות נכשלה" }, { status: 500 });
      }
    }

    if (body.banner) {
      assets.bannerFullUrl = rewriteStorageUrl(body.banner, fromPrefix, toPrefix);
      assets.bannerThumbUrl = rewriteStorageUrl(body.bannerThumb ?? body.banner, fromPrefix, toPrefix);
    }
    if (body.background) {
      assets.backgroundFullUrl = rewriteStorageUrl(body.background, fromPrefix, toPrefix);
      assets.backgroundThumbUrl = rewriteStorageUrl(body.backgroundThumb ?? body.background, fromPrefix, toPrefix);
    }
  }

  // A removed image is cleared unless a new one was sent for the same place in this request.
  if (remove.includes("banner") && !body.banner) {
    delete assets.bannerFullUrl;
    delete assets.bannerThumbUrl;
  }
  if (remove.includes("background") && !body.background) {
    delete assets.backgroundFullUrl;
    delete assets.backgroundThumbUrl;
  }

  // the chosen position belongs to the picture it was chosen on
  if (body.background || remove.includes("background")) delete assets.backgroundFocus;
  if (body.focus !== undefined && assets.backgroundFullUrl) {
    const focus = cleanFocus(body.focus);
    if (focus) assets.backgroundFocus = focus;
    else delete assets.backgroundFocus;
  }

  const theme: Record<string, unknown> = { ...((existing.theme ?? {}) as Record<string, unknown>) };
  if (body.colors?.primary && HEX.test(body.colors.primary)) theme.primary = body.colors.primary;
  if (body.colors?.accent && HEX.test(body.colors.accent)) theme.accent = body.colors.accent;
  if (typeof body.fontFamily === "string" && /^[\p{L}\p{N} _-]{1,60}$/u.test(body.fontFamily)) {
    theme.fontFamily = body.fontFamily;
  }

  if (Array.isArray(body.logos)) {
    const logos = body.logos
      .filter((l) => typeof l?.id === "string" && typeof l?.name === "string" && typeof l?.url === "string")
      .slice(0, 15)
      .map((l) => ({ id: String(l.id), name: String(l.name), url: String(l.url) }));
    if (logos.length > 0) assets.bannerLogos = logos;
    else delete assets.bannerLogos;
  }

  const { error } = await admin.from("landings").update({ assets, theme }).eq("id", id);
  if (error) {
    return Response.json({ success: false, error: error.message }, { status: 500 });
  }
  return Response.json({ success: true, assets });
}
