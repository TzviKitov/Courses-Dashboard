import test from "node:test";
import assert from "node:assert/strict";
import { stageOrder, type Participant } from "../lib/followups/model";

const person = (id: string, extra: Partial<Participant> = {}): Participant => ({ id, full_name: id, ...extra });
const ids = (list: Participant[]) => list.map((p) => p.id).join("");

test("acceptance: accepted, then waiting, then not accepted", () => {
  const list = [person("n", { acceptance_status: "rejected" }), person("w"), person("y", { acceptance_status: "accepted" })];
  assert.equal(ids(stageOrder(list, "accept")), "ywn");
});

test("completion: finished, then not filled, then dropped", () => {
  const list = [person("n", { completion_status: "dropped" }), person("w"), person("y", { completion_status: "completed" })];
  assert.equal(ids(stageOrder(list, "finish")), "ywn");
});

test("follow-up: placed or continuing first; unknown counts as still open", () => {
  const list = [
    person("n", { placement_status: false }),
    person("u", { followup_outcomes: ["לא יודעים"] }),
    person("y", { followup_outcomes: ["לומד/ת"] }),
  ];
  assert.equal(ids(stageOrder(list, "follow")), "yun");
});
