import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { buildReviewDoc } from "../lib/i18n/review-doc";

// Writes docs/arabic-ui-review.md (repo root /docs) from the dictionary. Local file only.
const here = dirname(fileURLToPath(import.meta.url));
const target = join(here, "../../docs/arabic-ui-review.md");
mkdirSync(dirname(target), { recursive: true });
writeFileSync(target, buildReviewDoc(), "utf8");
console.log(`wrote ${target}`);
