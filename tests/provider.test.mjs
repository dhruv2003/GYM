import test from "node:test";
import assert from "node:assert/strict";
Object.assign(process.env, {
  CALL_MODE: "live",
  SARVAM_API_KEY: "fake",
  SARVAM_ORG_ID: "org",
  SARVAM_WORKSPACE_ID: "ws",
  SARVAM_AGENT_ID: "gym",
  SARVAM_APP_VERSION: "1",
  SARVAM_CONNECTION_ID: "connection",
  SARVAM_CALLER_NUMBER: "+918000000000",
});
const { dial, refresh, recording } = await import("../lib/provider.ts");
const call = {
  phone: "+919999999999",
  created: Date.now(),
  status: "Requested",
  id: "id",
};
test("timeout never retries", async (t) => {
  const mock = t.mock.method(globalThis, "fetch", async () => {
    throw Error("timeout");
  });
  assert.equal((await dial(call)).status, "Unknown");
  assert.equal(mock.mock.callCount(), 1);
});
test("outbound to attempts to transcripts and lazy WAV", async (t) => {
  const interaction_id = "20261231/example";
  const responses = [
    { attempt_id: "A" },
    {
      items: [
        {
          attempt_id: "A",
          interaction_id,
          connectivity_status: "connected",
          end_datetime: "2026-12-31T12:00:00",
        },
      ],
    },
    { interaction_id, messages: [{ role: "user", content: "नमस्ते" }] },
  ];
  const mock = t.mock.method(globalThis, "fetch", async () =>
    responses.length
      ? Response.json(responses.shift())
      : new Response(null, { status: 404 }),
  );
  const submitted = await dial(call);
  assert.equal(submitted.attempt, "A");
  const result = await refresh(submitted);
  const calls = mock.mock.calls.map((m) => m.arguments);
  assert.equal(calls.length, 3);
  assert.equal(
    JSON.parse(calls[0][1].body).user_config.user_phone_number,
    call.phone,
  );
  assert.equal(calls[0][1].headers["X-API-Key"], "fake");
  assert.deepEqual(
    JSON.parse(new URL(calls[1][0]).searchParams.get("filter_conditions")),
    [{ field: "attempt_id", operator: "equals", value: "A" }],
  );
  assert.ok(calls[2][0].endsWith("/transcripts/20261231%2Fexample"));
  assert.equal(result.turns[0].text, "नमस्ते");
  assert.equal((await recording(result.interaction)).status, 404);
  assert.ok(
    mock.mock.calls[3].arguments[0].endsWith("/recordings/20261231%2Fexample"),
  );
});
