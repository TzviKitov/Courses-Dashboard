import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  MAX_BULK_ROWS,
  csvCell,
  markExisting,
  parseGuideList,
  revalidateRows,
  toCsv,
} from "../lib/admin/bulk-guides";

describe("bulk guides: parsing a pasted list", () => {
  it("reads comma, tab and semicolon separated lines and 'Name <email>'", () => {
    const { rows } = parseGuideList(
      ["דנה לוי, dana@example.com", "יוסי כהן\tyossi@example.org", "מיכל ברק;michal@example.com", "Avi Cohen <AVI@Example.com>"].join("\n")
    );
    assert.deepEqual(
      rows.map((r) => [r.name, r.email, r.problem]),
      [
        ["דנה לוי", "dana@example.com", undefined],
        ["יוסי כהן", "yossi@example.org", undefined],
        ["מיכל ברק", "michal@example.com", undefined],
        ["Avi Cohen", "avi@example.com", undefined],
      ]
    );
  });

  it("accepts the email first, and a quoted name with a comma", () => {
    const { rows } = parseGuideList('dana@example.com,דנה לוי\n"Levi, Dana",d2@example.com');
    assert.equal(rows[0].name, "דנה לוי");
    assert.equal(rows[1].name, "Levi, Dana");
    assert.equal(rows[1].email, "d2@example.com");
  });

  it("skips a spreadsheet header row, Hebrew or English", () => {
    assert.equal(parseGuideList("שם מלא,מייל\nדנה, d@example.com").rows.length, 1);
    assert.equal(parseGuideList("Name\tEmail\nDana\td@example.com").rows.length, 1);
  });

  it("removes invisible marks that Excel and Word paste in", () => {
    const { rows } = parseGuideList("﻿דנה‏ לוי,‎dana@example.com​");
    assert.equal(rows[0].email, "dana@example.com");
    assert.equal(rows[0].name, "דנה לוי");
    assert.equal(rows[0].problem, undefined);
  });

  it("flags invalid emails, duplicates (case-insensitive) and missing names, keeping the line numbers", () => {
    const { rows } = parseGuideList(
      ["דנה, dana@example.com", "אבי, avi@example", "DANA2, DANA@example.com", "dana@example.com", "גיל, gil@example.com", ""].join("\n")
    );
    assert.deepEqual(
      rows.map((r) => [r.line, r.problem]),
      [
        [1, undefined],
        [2, "invalid_email"],
        [3, "duplicate"],
        [4, "duplicate"],
        [5, undefined],
      ]
    );
    const noName = parseGuideList("solo@example.com").rows[0];
    assert.equal(noName.problem, "missing_name");
  });

  it("reads a name on one line and the email on the next (a list copied from a chat)", () => {
    const pasted = [
      "דנה לוי ",
      "dana_l@example.org",
      "יוסי כהן",
      "Yossi770@example.com",
      "",
      "מיכל ברק",
      "",
      "Michal_b@example.org",
      "אבי שמש ",
      "Avi@example.org",
    ].join("\n");
    const { rows } = parseGuideList(pasted);
    assert.deepEqual(
      rows.map((r) => [r.name, r.email, r.problem]),
      [
        ["דנה לוי", "dana_l@example.org", undefined],
        ["יוסי כהן", "yossi770@example.com", undefined],
        ["מיכל ברק", "michal_b@example.org", undefined],
        ["אבי שמש", "avi@example.org", undefined],
      ]
    );
    assert.equal(rows[0].line, 1);
  });

  it("does not glue a name to the next row's name, and leaves a lone name as an invalid row", () => {
    const { rows } = parseGuideList("דנה לוי\nיוסי כהן, yossi@example.org\nגיל");
    assert.deepEqual(
      rows.map((r) => [r.name, r.problem]),
      [
        ["", "invalid_email"],
        ["יוסי כהן", undefined],
        ["", "invalid_email"],
      ]
    );
  });

  it("keeps a line with no @ visible as an invalid row", () => {
    const { rows } = parseGuideList("דנה לוי");
    assert.equal(rows.length, 1);
    assert.equal(rows[0].problem, "invalid_email");
  });

  it("caps the list and says it was cut", () => {
    const text = Array.from({ length: MAX_BULK_ROWS + 5 }, (_, i) => `n${i}, u${i}@example.com`).join("\n");
    const out = parseGuideList(text);
    assert.equal(out.rows.length, MAX_BULK_ROWS);
    assert.equal(out.truncated, true);
  });
});

describe("bulk guides: the server checks every row again", () => {
  it("re-validates rows sent by the browser, whatever they claim", () => {
    const { rows, error } = revalidateRows([
      { line: 1, name: "דנה", email: " Dana@Example.com " },
      { line: 2, name: "", email: "x@example.com", problem: undefined },
      { line: 3, name: "אבי", email: "not-an-email" },
      { line: 4, name: "דנה שוב", email: "dana@example.com" },
      "garbage",
    ]);
    assert.equal(error, undefined);
    assert.deepEqual(
      rows.map((r) => r.problem),
      [undefined, "missing_name", "invalid_email", "duplicate", "invalid_email"]
    );
    assert.equal(rows[0].email, "dana@example.com");
  });

  it("rejects a non-list, an empty list and a list over the cap", () => {
    assert.ok(revalidateRows("x").error);
    assert.ok(revalidateRows([]).error);
    assert.ok(revalidateRows(Array.from({ length: MAX_BULK_ROWS + 1 }, () => ({}))).error);
  });
});

describe("bulk guides: CSV export", () => {
  it("quotes cells and neutralises spreadsheet formulas", () => {
    assert.equal(csvCell('a "b"'), '"a ""b"""');
    assert.equal(csvCell("=HYPERLINK(1)"), `"'=HYPERLINK(1)"`);
    assert.equal(csvCell("+1"), `"'+1"`);
    assert.equal(csvCell("@x"), `"'@x"`);
  });

  it("starts with a BOM so Excel reads Hebrew", () => {
    assert.ok(toCsv([["שם", "מייל"]]).startsWith("﻿"));
  });
});

describe("bulk guides: nobody is added twice", () => {
  const existing = new Map([
    ["dana@example.com", { neverSignedIn: false }],
    ["yossi@example.org", { neverSignedIn: true }],
  ]);

  it("marks rows whose email already has an account, whatever the case, and who never signed in", () => {
    const { rows } = parseGuideList("דנה, DANA@example.com\nיוסי, yossi@example.org\nמיכל, michal@example.com");
    const marked = markExisting(rows, existing);
    assert.deepEqual(
      marked.map((r) => [r.email, r.exists, r.neverSignedIn]),
      [
        ["dana@example.com", true, false],
        ["yossi@example.org", true, true],
        ["michal@example.com", false, false],
      ]
    );
  });

  it("leaves rows with a problem alone", () => {
    const marked = markExisting(parseGuideList("דנה, dana@example").rows, existing);
    assert.equal(marked[0].exists, false);
    assert.equal(marked[0].problem, "invalid_email");
  });

  it("the same list pasted again marks everyone who was added the first time", () => {
    const list = "דנה, dana@example.com\nמיכל, michal@example.com";
    const first = markExisting(parseGuideList(list).rows, existing);
    assert.deepEqual(first.map((r) => r.exists), [true, false]);
    const after = new Map(existing).set("michal@example.com", { neverSignedIn: true });
    const second = markExisting(parseGuideList(list).rows, after);
    assert.deepEqual(second.map((r) => r.exists), [true, true]);
  });
});
