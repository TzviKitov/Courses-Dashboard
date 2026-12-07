import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, it } from "node:test";
import { DICTIONARY, localizeAudienceText, localizeOptions, showSupportBanner, tr } from "../lib/i18n";
import {
  ARABIC_DEFAULT_PARAMS,
  galleryParamsForLang,
  keepEmptyQueryExplicit,
  shouldApplyArabicDefaults,
} from "../lib/i18n/gallery-defaults";
import { isTranslatedPath, langFromRequest, parseLang } from "../lib/i18n/lang";
import { buildReviewDoc } from "../lib/i18n/review-doc";
import { parseDashboardFilters, filtersToListParams } from "../lib/dashboard/filter-params";
import { AVAILABILITY_STATUS_LABEL } from "../lib/landings/availability";
import {
  AVAILABILITY_FILTER_OPTIONS,
  COURSE_TYPE_OPTIONS,
  GENDER_SEPARATION_OPTIONS,
  SECTOR_OPTIONS,
  TARGET_AUDIENCE_LABELS,
} from "../types/course";
import {
  SITE_DESCRIPTION,
  SITE_NAME,
  SITE_OWNER,
  SITE_OWNER_ADDRESS,
} from "../constants/site";

const HEBREW_LETTER = /[֐-׿]/;
const ARABIC_LETTER = /[؀-ۿ]/;
const PLACEHOLDER = /\{(\w+)\}/g;

const entries = Object.entries(DICTIONARY) as [string, { he: string; ar: string }][];

function placeholders(text: string): string[] {
  return [...text.matchAll(PLACEHOLDER)].map((m) => m[1]).sort();
}

describe("dictionary", () => {
  it("has a non-empty Hebrew and Arabic text for every key", () => {
    assert.ok(entries.length > 100);
    for (const [key, value] of entries) {
      assert.ok(value.he.trim(), `${key}: empty he`);
      assert.ok(value.ar.trim(), `${key}: empty ar`);
    }
  });

  it("writes Arabic in Arabic script only (no Hebrew letters)", () => {
    for (const [key, value] of entries) {
      assert.ok(!HEBREW_LETTER.test(value.ar), `${key}: Hebrew letters in ar`);
      // a text made only of placeholders (a date pattern) has no letters of its own
      const own = value.ar.replace(PLACEHOLDER, "").trim();
      if (own) assert.ok(ARABIC_LETTER.test(own), `${key}: no Arabic letters in ar`);
    }
  });

  it("keeps the same {placeholders} in both languages", () => {
    for (const [key, value] of entries) {
      assert.deepEqual(placeholders(value.ar), placeholders(value.he), `${key}: placeholders differ`);
    }
  });

  it("uses «خدمة» for «מענה» and the Arabic brand name", () => {
    assert.equal(DICTIONARY["site.name"].ar, "أبويويو");
    assert.ok(DICTIONARY["courseType.year_round"].ar.includes("خدمة"));
    assert.ok(!entries.some(([, v]) => v.ar.includes("مساندة")));
  });

  it("matches the Hebrew texts that existed before (nothing changes for Hebrew)", () => {
    assert.equal(DICTIONARY["site.name"].he, SITE_NAME);
    assert.equal(DICTIONARY["site.description"].he, SITE_DESCRIPTION);
    assert.equal(DICTIONARY["site.owner"].he, SITE_OWNER);
    assert.equal(DICTIONARY["site.ownerAddress"].he, SITE_OWNER_ADDRESS);
    for (const o of COURSE_TYPE_OPTIONS) {
      assert.equal(tr("he", `courseType.${o.value}`), o.label);
    }
    for (const o of GENDER_SEPARATION_OPTIONS) {
      assert.equal(tr("he", `gender.${o.value}`), o.label);
    }
    for (const o of SECTOR_OPTIONS) {
      assert.equal(tr("he", `sector.${o.value}`), o.label);
    }
    for (const o of AVAILABILITY_FILTER_OPTIONS) {
      assert.equal(tr("he", `availability.${o.value}`), o.label);
    }
    for (const [tag, label] of Object.entries(TARGET_AUDIENCE_LABELS)) {
      assert.equal(tr("he", `audience.${tag}` as "audience.youth"), label);
    }
    for (const [status, label] of Object.entries(AVAILABILITY_STATUS_LABEL)) {
      assert.equal(tr("he", `status.${status}` as "status.open"), label);
    }
  });

  it("has an Arabic label for every stored value", () => {
    for (const group of [
      localizeOptions("ar", "courseType", COURSE_TYPE_OPTIONS),
      localizeOptions("ar", "gender", GENDER_SEPARATION_OPTIONS),
      localizeOptions("ar", "sector", SECTOR_OPTIONS),
      localizeOptions("ar", "availability", AVAILABILITY_FILTER_OPTIONS),
    ]) {
      for (const option of group) assert.ok(ARABIC_LETTER.test(option.label), option.label);
    }
  });

  it("keeps stored values and Hebrew labels when localizing for Hebrew", () => {
    assert.deepEqual(localizeOptions("he", "sector", SECTOR_OPTIONS), SECTOR_OPTIONS);
    const ar = localizeOptions("ar", "sector", SECTOR_OPTIONS);
    assert.deepEqual(ar.map((o) => o.value), SECTOR_OPTIONS.map((o) => o.value));
  });

  it("fills placeholders", () => {
    assert.equal(tr("he", "filters.showCount", { n: 12 }), "הצגת 12 קורסים");
    assert.equal(tr("ar", "filters.showCount", { n: "200+" }), "عرض 200+ دورة");
    assert.equal(tr("he", "tile.dateFormat", { day: 5, month: "מרץ", year: 2027 }), "5 במרץ 2027");
  });

  it("shows known audience names in Arabic and leaves hand-written text alone", () => {
    assert.equal(localizeAudienceText("he", "נוער", TARGET_AUDIENCE_LABELS), "נוער");
    assert.equal(localizeAudienceText("ar", "נוער", TARGET_AUDIENCE_LABELS), tr("ar", "audience.youth"));
    assert.equal(
      localizeAudienceText("ar", "נוער, צעירים", TARGET_AUDIENCE_LABELS),
      `${tr("ar", "audience.youth")}، ${tr("ar", "audience.young_adults")}`
    );
    assert.equal(localizeAudienceText("ar", "בנות כיתה ט", TARGET_AUDIENCE_LABELS), "בנות כיתה ט");
  });

  it("matches docs/arabic-ui-review.md (run `npm run i18n:review` after editing the dictionary)", () => {
    const here = dirname(fileURLToPath(import.meta.url));
    const onDisk = readFileSync(join(here, "../../docs/arabic-ui-review.md"), "utf8");
    assert.equal(onDisk.replace(/\r\n/g, "\n"), buildReviewDoc());
  });
});

describe("support banner", () => {
  it("is hidden in Arabic and unchanged in Hebrew", () => {
    assert.equal(showSupportBanner("ar"), false);
    assert.equal(showSupportBanner("he"), true);
    assert.ok(!entries.some(([key]) => key.startsWith("support.")));
  });
});

describe("translated pages", () => {
  it("covers the gallery and landing pages only", () => {
    for (const p of ["/", "/dashboard", "/l/abc"]) assert.equal(isTranslatedPath(p), true, p);
    for (const p of ["/privacy", "/dashboard/my", "/dashboard/admin", "/create", "/auth/login", "/terms"]) {
      assert.equal(isTranslatedPath(p), false, p);
    }
  });
});

describe("default language", () => {
  const req = (headers: Record<string, string>) => new Request("http://x.test/", { headers });

  it("is Hebrew without a cookie, even with an Arabic Accept-Language", () => {
    assert.equal(langFromRequest(req({})), "he");
    assert.equal(langFromRequest(req({ "accept-language": "ar-JO,ar;q=0.9,he;q=0.5" })), "he");
    assert.equal(langFromRequest(req({ cookie: "other=1", "accept-language": "ar" })), "he");
  });

  it("is Hebrew for an unexpected cookie value, Arabic only for av-lang=ar", () => {
    assert.equal(langFromRequest(req({ cookie: "av-lang=fr" })), "he");
    assert.equal(langFromRequest(req({ cookie: "av-lang=AR" })), "he");
    assert.equal(langFromRequest(req({ cookie: "av-lang=" })), "he");
    assert.equal(langFromRequest(req({ cookie: "a=1; av-lang=ar; b=2" })), "ar");
  });

  it("never reads Accept-Language anywhere in the language code", () => {
    const here = dirname(fileURLToPath(import.meta.url));
    const files = [
      "../lib/i18n/lang.ts",
      "../lib/i18n/server.ts",
      "../lib/i18n/provider.tsx",
      "../app/layout.tsx",
      "../app/api/lang/route.ts",
      "../proxy.ts",
    ];
    for (const file of files) {
      const text = readFileSync(join(here, file), "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
      assert.ok(!/accept-language|navigator\.language|geolocation/i.test(text), file);
    }
  });
});

describe("language cookie", () => {
  it("accepts only he and ar", () => {
    assert.equal(parseLang("ar"), "ar");
    assert.equal(parseLang("he"), "he");
  });

  it("falls back to Hebrew for anything unexpected", () => {
    for (const bad of [undefined, null, "", "AR", " ar", "ar ", "en", "ar-JO", "arabic", 1, {}, ["ar"], true]) {
      assert.equal(parseLang(bad), "he", String(bad));
    }
  });
});

describe("Arabic gallery default", () => {
  it("applies only in Arabic and only with no query parameters at all", () => {
    assert.equal(shouldApplyArabicDefaults("ar", {}), true);
    assert.equal(shouldApplyArabicDefaults("ar", new URLSearchParams()), true);
    assert.equal(shouldApplyArabicDefaults("he", {}), false);
    assert.equal(shouldApplyArabicDefaults("he", new URLSearchParams()), false);
  });

  it("is off as soon as any parameter is present, even an unknown or empty one", () => {
    assert.equal(shouldApplyArabicDefaults("ar", { q: "x" }), false);
    assert.equal(shouldApplyArabicDefaults("ar", { sector: "general" }), false);
    assert.equal(shouldApplyArabicDefaults("ar", { all: "1" }), false);
    assert.equal(shouldApplyArabicDefaults("ar", { utm_source: "x" }), false);
    assert.equal(shouldApplyArabicDefaults("ar", { availability: "" }), false);
    assert.equal(shouldApplyArabicDefaults("ar", new URLSearchParams("all=1")), false);
  });

  it("reads east Jerusalem courses that are open for registration", () => {
    const filters = parseDashboardFilters(galleryParamsForLang("ar", {}));
    assert.equal(filters.sector, "east_jerusalem");
    assert.equal(filtersToListParams(filters).availability, "open");
    assert.equal(ARABIC_DEFAULT_PARAMS.sector, "east_jerusalem");
  });

  it("changes nothing in Hebrew or when the visitor filtered", () => {
    const hebrew = parseDashboardFilters(galleryParamsForLang("he", {}));
    assert.equal(hebrew.sector, undefined);
    const own = { q: "ציור" };
    assert.equal(galleryParamsForLang("ar", own), own);
    assert.equal(galleryParamsForLang("he", own), own);
  });

  it("accepts ?all=1 and ignores it as a filter", () => {
    const params = { all: "1" };
    const filters = parseDashboardFilters(galleryParamsForLang("ar", params));
    assert.equal(filters.sector, undefined);
    assert.equal(filters.availability, undefined);
    assert.equal(filters.q, undefined);
    assert.deepEqual(filtersToListParams(filters), filtersToListParams(parseDashboardFilters({})));
    assert.deepEqual(
      parseDashboardFilters(new URLSearchParams("all=1")),
      parseDashboardFilters({})
    );
  });

  it("keeps an empty query explicit in Arabic only", () => {
    assert.equal(keepEmptyQueryExplicit("ar", "/dashboard"), "/dashboard?all=1");
    assert.equal(keepEmptyQueryExplicit("ar", "/dashboard?q=x"), "/dashboard?q=x");
    assert.equal(keepEmptyQueryExplicit("he", "/dashboard"), "/dashboard");
  });
});

describe("the /ar address", () => {
  it("maps public pages to /ar and back", async () => {
    const { stripArPrefix, toArPath, isArPath, langFromRequest: fromReq } = await import("../lib/i18n/lang");
    assert.equal(toArPath("/"), "/ar");
    assert.equal(toArPath("/dashboard"), "/ar");
    assert.equal(toArPath("/l/abc"), "/ar/l/abc");
    assert.equal(toArPath("/privacy"), "/privacy");
    assert.equal(toArPath("/ar/l/abc"), "/ar/l/abc");
    assert.equal(stripArPrefix("/ar"), "/");
    assert.equal(stripArPrefix("/ar/l/abc"), "/l/abc");
    assert.equal(stripArPrefix("/array"), "/array");
    assert.equal(isArPath("/ar"), true);
    assert.equal(isArPath("/array"), false);
    // the header the proxy sets makes the first request Arabic, with no cookie yet
    assert.equal(fromReq(new Request("https://x.test/", { headers: { "x-av-lang": "ar" } })), "ar");
    assert.equal(fromReq(new Request("https://x.test/", { headers: { "x-av-lang": "he" } })), "he");
  });
});

describe("the bare address opens in Hebrew", () => {
  it("resets only for a typed, bookmarked or cross-site arrival on the public entry pages", async () => {
    const { isFreshEntry } = await import("../lib/i18n/lang");
    assert.equal(isFreshEntry("/", "none"), true);
    assert.equal(isFreshEntry("/", "cross-site"), true);
    assert.equal(isFreshEntry("/dashboard", "none"), true);
    assert.equal(isFreshEntry("/", "same-origin"), false);
    assert.equal(isFreshEntry("/", "same-site"), false);
    assert.equal(isFreshEntry("/", null), false);
    assert.equal(isFreshEntry("/l/abc", "none"), false);
    assert.equal(isFreshEntry("/ar", "none"), false);
  });
  it("a Hebrew header from the proxy wins over the cookie", async () => {
    const { langFromRequest: fromReq } = await import("../lib/i18n/lang");
    assert.equal(fromReq(new Request("https://x.test/", { headers: { "x-av-lang": "he", cookie: "av-lang=ar" } })), "he");
  });
});

