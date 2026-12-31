import { readFile } from "fs/promises";
import { join } from "path";
import { getSupabaseAdmin, isSupabaseDbEnabled } from "@/lib/supabase/server";
import type { LandingRow } from "@/lib/supabase/types";
import type { LandingPageData } from "@/types/landing";

function rowToLandingData(row: LandingRow): LandingPageData {
  return {
    id: row.id,
    course: row.course,
    assets: {
      bannerUrl: row.assets.bannerFullUrl,
      backgroundUrl: row.assets.backgroundFullUrl,
      backgroundFocus: row.assets.backgroundFocus,
      bannerThumbUrl: row.assets.bannerThumbUrl,
      backgroundThumbUrl: row.assets.backgroundThumbUrl,
      ...(row.assets.partnerLogos?.length
        ? { partnerLogos: row.assets.partnerLogos }
        : {}),
    },
    theme: row.theme,
    form: row.form,
    createdAt: row.created_at,
  };
}

/** Load a single landing page by id (no HTTP roundtrip). */
export async function getLandingById(id: string): Promise<LandingPageData | null> {
  if (isSupabaseDbEnabled()) {
    try {
      const admin = getSupabaseAdmin();
      const { data, error } = await admin
        .from("landings")
        .select("*")
        .eq("id", id)
        .single();

      if (error) {
        console.warn(`Supabase landing fetch failed for ${id}:`, error.message);
      } else if (data) {
        return rowToLandingData(data as LandingRow);
      }
    } catch (error) {
      console.error(`Supabase error fetching landing ${id}:`, error);
    }
  }

  try {
    const filePath = join(process.cwd(), "data", "landings", `${id}.json`);
    const fileContent = await readFile(filePath, "utf-8");
    const landing = JSON.parse(fileContent) as LandingPageData & {
      assets?: { bannerFullUrl?: string; backgroundFullUrl?: string };
    };
    if (landing.assets && !landing.assets.bannerUrl && landing.assets.bannerFullUrl) {
      landing.assets.bannerUrl = landing.assets.bannerFullUrl;
    }
    if (
      landing.assets &&
      !landing.assets.backgroundUrl &&
      landing.assets.backgroundFullUrl
    ) {
      landing.assets.backgroundUrl = landing.assets.backgroundFullUrl;
    }
    return landing;
  } catch {
    return null;
  }
}
