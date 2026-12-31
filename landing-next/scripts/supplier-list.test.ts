import { test } from "node:test";
import assert from "node:assert/strict";
import { cleanSuppliers } from "../lib/followups/model";
import { summarizeSuppliers } from "../lib/followups/supplier-list";

test("a supplier rating is 1 to 5 or absent", () => {
  assert.equal(cleanSuppliers([{ name: "א", rating: 4 }])[0].rating, 4);
  assert.equal("rating" in cleanSuppliers([{ name: "א", rating: 9 }])[0], false);
});

test("the same supplier from two activities is one row, best rated first", () => {
  const source = (landingId: string, areas: string[], sector: string, suppliers: unknown) => ({
    landingId, title: landingId, guide: "", areas, sector, suppliers: cleanSuppliers(suppliers),
  });
  const rows = summarizeSuppliers([
    source("a", ["אזור צפון"], "חרדים", [{ name: "אקרו ירושלים", rating: 5 }, { name: "בלי דירוג" }]),
    source("b", ["אזור דרום"], "כללי", [{ name: " אקרו  ירושלים ", rating: 4 }, { name: "חלש", rating: 2 }]),
  ]);
  assert.deepEqual(rows.map((r) => [r.name, r.rating, r.ratings]), [["אקרו ירושלים", 4.5, 2], ["חלש", 2, 1], ["בלי דירוג", null, 0]]);
  assert.deepEqual(rows[0].areas, ["אזור צפון", "אזור דרום"]);
  assert.deepEqual(rows[0].sectors, ["חרדים", "כללי"]);
});
