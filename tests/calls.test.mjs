import { test } from "node:test";
import assert from "node:assert/strict";
import { normalize } from "../lib/model.ts";
import { database, reserve, history } from "../lib/store.ts";
import { match, evidence, dial } from "../lib/provider.ts";
const c = {
  phone: "+919999999999",
  created: Date.now(),
  id: "one",
  status: "Requested",
  attempt: "A",
};
test("Indian and international numbers", () => {
  for (const input of [
    null,
    {},
    123,
    "1234567890",
    "+910000000000",
    "++1234567890",
    "+1234567890123456",
    "+00000000",
    "99999x99999",
    "9999",
  ])
    assert.equal(normalize(input), "");
  assert.equal(normalize("99999 99999"), c.phone);
  assert.equal(normalize("+1 415 555 0134"), "+14155550134");
});
test("SQLite rejects duplicate IDs and concurrent calls to same number", () => {
  const db = database(":memory:");
  assert.equal(reserve("live", c, db), undefined);
  assert.match(
    reserve("live", { ...c, created: c.created + 999999 }, db),
    /Already/,
  );
  assert.match(reserve("live", { ...c, id: "two" }, db), /just submitted/);
  assert.equal(history("live", db).length, 1);
  db.close();
});
test("attempt lookup is exact and audio can appear later", () => {
  const item = {
    attempt_id: "A",
    interaction_id: "20261231/abc",
    connectivity_status: "connected",
    end_datetime: "2026-12-31T12:00:00",
  };
  assert.equal(match(c, [{ ...item, attempt_id: "B" }]).interaction, undefined);
  const result = match(c, [item]);
  assert.equal(result.status, "Completed");
  assert.equal(result.interaction, item.interaction_id);
  assert.equal(result.audio, false);
  assert.equal(match(result, [{ ...item, audio_url: "private" }]).audio, true);
  assert.equal(
    match(c, [{ attempt_id: "A", failure_reason: "NO_ANSWER" }]).status,
    "No answer",
  );
  assert.equal(
    match(c, [{ attempt_id: "A", failure_reason: "USER_BUSY" }]).status,
    "Busy",
  );
});
test("a price mention never implies agreement", () => {
  const turns = [
    { speaker: "Recipient", text: "Maybe ₹7500?" },
    { speaker: "Agent", text: "Offer confirmed" },
  ];
  assert.equal(evidence({ ...c, turns }).confirmed, false);
  turns.push({
    speaker: "Recipient",
    text: "Final quote is ₹12,000. All fees included.",
  });
  assert.equal(evidence({ ...c, turns }).price, "₹12,000");
  assert.equal(evidence({ ...c, turns }).confirmed, false);
});
test("demo cannot reach provider", async (t) => {
  const mock = t.mock.method(globalThis, "fetch", () => {
    throw Error();
  });
  await dial(c);
  assert.equal(mock.mock.callCount(), 0);
});

import { allowed } from "../lib/model.ts";
test("allowlist matches only complete normalized numbers", () => {
  const list = "+919000000001, +919000000002";
  assert.ok(allowed(normalize("9000000001"), list));
  assert.ok(allowed(normalize("+919000000002"), list));
  assert.equal(allowed("+919000000003", list), false);
  assert.equal(allowed("+91900000000", list), false);
  assert.equal(allowed("", ""), false);
});

test("a callback does not consume the outbound limit or prevent a new request", async () => {
  const { save } = await import("../lib/store.ts");
  const db = database(":memory:");
  for (let i = 0; i < 4; i++)
    save("live", { ...c, id: "in" + i, incoming: true }, undefined, db);
  assert.equal(reserve("live", c, db), undefined);
  db.close();
});
