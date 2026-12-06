import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { buildRevisionText, ruleDirectives } from "../lib/banner/revision";
import { isMunicipalityLogo, municipalityFirst } from "../lib/logos/order";

describe("correction note is turned into explicit picture instructions", () => {
  it("'only boys' becomes a hard male-only instruction", () => {
    for (const note of ["רק בנים", "בנים בלבד", "שיהיו רק בנים בתמונה", "בלי בנות"]) {
      const d = ruleDirectives(note).join(" ");
      assert.match(d, /ONLY male/, note);
      assert.match(d, /NO girls or women/, note);
    }
  });
  it("'only girls' becomes female-only, including the negated form", () => {
    for (const note of ["רק בנות", "נערות בלבד", "בלי בנים"]) {
      assert.match(ruleDirectives(note).join(" "), /ONLY female/, note);
    }
  });
  it("both groups named means no exclusive rule", () => {
    assert.equal(ruleDirectives("בנים ובנות ביחד").filter((d) => /ONLY/.test(d)).length, 0);
  });
  it("no people, brighter and colour requests", () => {
    assert.match(ruleDirectives("בלי אנשים").join(" "), /NO people/);
    assert.match(ruleDirectives("תמונה בהירה יותר").join(" "), /brighter/);
    assert.match(ruleDirectives("יותר ירוק").join(" "), /green/);
  });
  it("works without a model: the user's words plus the rule", async () => {
    const text = await buildRevisionText("רק בנים", null);
    assert.match(text, /רק בנים/);
    assert.match(text, /ONLY male/);
  });
  it("an empty note gives nothing", async () => {
    assert.equal(await buildRevisionText("", null), "");
  });
});

describe("municipality logo goes first (far top-left)", () => {
  it("recognises the logo by name", () => {
    assert.ok(isMunicipalityLogo("עיריית ירושלים"));
    assert.ok(isMunicipalityLogo("Jerusalem Municipality"));
    assert.ok(!isMunicipalityLogo("טבע"));
    assert.ok(!isMunicipalityLogo(undefined));
  });
  it("moves it to the front and keeps the order of the others", () => {
    const out = municipalityFirst([{ name: "טבע" }, { name: "ג'וינט" }, { name: "עיריית ירושלים" }, { name: "ClearSky" }]).map((l) => l.name);
    assert.deepEqual(out, ["עיריית ירושלים", "טבע", "ג'וינט", "ClearSky"]);
  });
  it("leaves the list alone when the municipality is not chosen", () => {
    assert.deepEqual(municipalityFirst([{ name: "b" }, { name: "a" }]).map((l) => l.name), ["b", "a"]);
  });
});
