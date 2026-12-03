// The public gallery opens straight at the site's main address, with no
// redirect to /dashboard (a path that reads like an admin panel to URL filters).
// /dashboard keeps working for existing links and filters.
export { default } from "./dashboard/page";
import { tr } from "@/lib/i18n";
import { getLang } from "@/lib/i18n/server";

export async function generateMetadata() {
  const lang = await getLang();
  return {
    // The layout title template does not apply to the root segment itself.
    title: `${tr(lang, "gallery.title")} | ${tr(lang, "site.name")} | ${tr(lang, "site.owner")}`,
    description: tr(lang, "gallery.metaDescription"),
  };
}

export const dynamic = "force-dynamic";
