import { clock, type Call } from "./model.ts";
const env = process.env;
export const live = env.CALL_MODE === "live";
export const agent =
  env.SARVAM_AGENT_ID || (live ? "Agent not configured" : "Demo agent");
const org = encodeURIComponent(env.SARVAM_ORG_ID || ""),
  workspace = encodeURIComponent(env.SARVAM_WORKSPACE_ID || "");
const version = Number(env.SARVAM_APP_VERSION);
const base = "https://apps.sarvam.ai/api/";
const analytics =
  base +
  "analytics/v1/" +
  org +
  "/" +
  workspace +
  "/" +
  encodeURIComponent(agent);
export function configured() {
  return !!(
    org &&
    workspace &&
    env.SARVAM_AGENT_ID &&
    env.SARVAM_API_KEY &&
    env.SARVAM_CONNECTION_ID &&
    /^\+[1-9]\d{6,14}$/.test(env.SARVAM_CALLER_NUMBER || "") &&
    Number.isSafeInteger(version) &&
    version > 0
  );
}
function request(url: string, body?: object, range?: string) {
  if (!live || !configured()) throw Error("Missing live configuration");
  return fetch(url, {
    method: body ? "POST" : "GET",
    cache: "no-store",
    redirect: "error",
    signal: AbortSignal.timeout(
      range || url.includes("/recordings/") ? 90000 : 12000,
    ),
    headers: {
      "X-API-Key": env.SARVAM_API_KEY!,
      ...(range ? { Range: range } : {}),
      ...(body ? { "Content-Type": "application/json" } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
}
export async function dial(c: Call): Promise<Call> {
  try {
    const res = await request(
      base +
        "outbounds/v1/orgs/" +
        org +
        "/workspaces/" +
        workspace +
        "/outbounds",
      {
        app_config: {
          app_id: agent,
          app_version: version,
          connection_config: {
            connection_id: env.SARVAM_CONNECTION_ID,
            agent_phone_number: env.SARVAM_CALLER_NUMBER,
          },
        },
        user_config: { user_phone_number: c.phone },
      },
    );
    if ([400, 401, 403, 404, 422, 429].includes(res.status))
      return {
        ...c,
        status: "Failed",
        reason: "Sarvam rejected the request (HTTP " + res.status + ").",
      };
    const data = await res.json();
    if (res.ok && typeof data.attempt_id === "string" && data.attempt_id)
      return { ...c, attempt: data.attempt_id };
  } catch {}
  return {
    ...c,
    status: "Unknown",
    reason:
      "Request outcome unknown. Check Sarvam Monitor before calling again. No automatic retry.",
  };
}
type Fields = Record<string, unknown>;
function value(v: unknown) {
  return typeof v === "number"
    ? String(v)
    : typeof v === "string"
      ? v.trim()
      : "";
}
function yes(v: unknown) {
  return /^(true|yes|confirmed)$/i.test(String(v));
}
function outcome(v: Fields) {
  const list = Array.isArray(v.installments)
    ? v.installments
    : [1, 2].map((i) => ({
        amount: v["installment_" + i + "_amount"],
        due_date: v["installment_" + i + "_due_date"],
      }));
  return {
    price: value(v.final_quoted_price),
    fees: yes(v.includes_fees)
      ? "Included"
      : /^(no|false)$/i.test(String(v.includes_fees))
        ? "Excluded"
        : "",
    confirmed: yes(v.offer_confirmed),
    plan: list
      .filter((i) => value(i?.amount) || value(i?.due_date))
      .map(
        (i) =>
          (value(i.amount) || "Not confirmed") +
          " · Due " +
          (value(i.due_date) || "Not confirmed"),
      ),
  };
}
export function match(c: Call, items: Fields[]): Call {
  const a = items.find((i) =>
    c.incoming
      ? isInbound(i) && !!c.interaction && i.interaction_id === c.interaction
      : c.attempt && i.attempt_id === c.attempt,
  );
  if (!a) return c;
  const interaction = /^\d{8}\/.+/.test(value(a.interaction_id))
    ? value(a.interaction_id)
    : c.interaction;
  const reason = value(a.failure_reason).replace(
    /^(NO_FAILURE_REASON|UNKNOWN)$/i,
    "",
  );
  const state = value(a.connectivity_status)
    .toLowerCase()
    .replace(/[- ]/g, "_");
  const info = state + " " + reason.toLowerCase();
  const status = /busy/.test(info)
    ? "Busy"
    : /no[_ -]?(answer|response|pickup)|unanswered|not[_ -]?picked/.test(info)
      ? "No answer"
      : state === "completed" ||
          (state === "connected" &&
            (a.end_datetime || (a.ended_by && a.ended_by !== "UNKNOWN")))
        ? "Completed"
        : /^(failed|not_connected|disconnected|unconnected|rejected|cancelled)$/.test(
              state,
            ) || reason
          ? "Failed"
          : state === "ringing"
            ? "Ringing"
            : ["connected", "in_progress"].includes(state)
              ? "In progress"
              : c.status;
  return {
    ...c,
    summary: value((a.agent_variables as Fields)?.call_summary) || c.summary,
    status,
    interaction,
    reason: reason || undefined,
    duration:
      typeof a.duration_in_seconds === "number"
        ? Math.round(a.duration_in_seconds)
        : c.duration,
    audio: !!interaction && (!!a.audio_url || !!c.audio),
    outcome: a.agent_variables
      ? outcome(a.agent_variables as Fields)
      : c.outcome,
  };
}
export async function refresh(c: Call) {
  const query = new URLSearchParams({
    start_datetime: new Date(c.created - 300000).toISOString(),
    end_datetime: new Date(
      Math.max(Date.now(), c.created + 1000),
    ).toISOString(),
    filter_conditions: JSON.stringify([
      {
        field: c.incoming ? "interaction_id" : "attempt_id",
        operator: "equals",
        value: c.incoming ? c.interaction : c.attempt,
      },
    ]),
  });
  const result = await request(analytics + "/attempts?" + query);
  if (!result.ok) throw Error("Analytics " + result.status);
  const next = match(c, (await result.json()).items);
  return details(next);
}
export async function details(next: Call) {
  if (next.interaction && next.status === "Completed") {
    try {
      const res = await request(
        analytics + "/transcripts/" + encodeURIComponent(next.interaction),
      );
      if (res.ok) {
        const t = await res.json();
        if (
          t.interaction_id === next.interaction &&
          Array.isArray(t.messages)
        ) {
          const turns = t.messages.flatMap((m: Fields) => {
            const time = m.timestamp ?? m.start_time ?? m.start_time_in_seconds;
            return ["assistant", "user"].includes(String(m.role)) &&
              typeof m.content === "string"
              ? [
                  {
                    speaker: m.role === "assistant" ? "Agent" : "Recipient",
                    text: m.content,
                    time: typeof time === "number" ? clock(time) : value(time),
                  },
                ]
              : [];
          });
          if (turns.length) next.turns = turns;
        }
      }
    } catch {
      /* Preserve the terminal result when transcription lags. */
    }
  }
  next.outcome = evidence(next);
  return next;
}
export function recording(id: string, range?: string) {
  return request(
    analytics + "/recordings/" + encodeURIComponent(id),
    undefined,
    range,
  );
}

// Only explicit declarations from the recipient can supplement structured fields.
export function evidence(c: Call) {
  const out = c.outcome ?? outcome({});
  const replies =
    c.turns
      ?.filter((t) => t.speaker === "Recipient")
      .map((t) => t.text.trim()) || [];
  const prices = new Set<string>(),
    plan = new Set<string>(),
    fees = new Set<string>();
  let confirmed = false;
  for (const reply of replies) {
    for (const line of reply.split(/[।.!\n]+/).map((s) => s.trim())) {
      if (/\?|maybe|might|not |if |नहीं|शायद|अगर/i.test(line)) continue;
      const price = line.match(
        /^(?:our |the |हमारा )?(?:final (?:price|quote)|फाइनल (?:प्राइस|रेट))\s*(?:is|है|:)?\s*(?:₹|rs|inr)?\s*([\d,]+)(?: रुपये| rupees| है)?$/i,
      );
      if (price) prices.add("₹" + price[1]);
      if (/^(?:all fees (?:are )?included|सभी फीस शामिल हैं)$/i.test(line))
        fees.add("Included");
      if (/^(?:fees (?:are )?extra|फीस अलग है)$/i.test(line))
        fees.add("Excluded");
      if (
        /^(?:the offer is confirmed|offer confirmed|ऑफर कन्फर्म है)$/i.test(line)
      )
        confirmed = true;
      const due = line.match(
        /^(?:installment \d+[: ]+)?(₹[\d,]+) (?:due |on |due on )?(\d{1,2} [a-zA-Z\u0900-\u097F]+(?: \d{4})?)(?: को)?$/i,
      );
      if (due) plan.add(due[1] + " · " + due[2]);
    }
  }
  return {
    ...out,
    price: out.price || (prices.size === 1 ? [...prices][0] : ""),
    fees: out.fees || (fees.size === 1 ? [...fees][0] : ""),
    plan: out.plan.length ? out.plan : [...plan],
    confirmed:
      out.confirmed ||
      (confirmed &&
        prices.size <= 1 &&
        !replies.some((t) => /not confirmed|cancel|नहीं|रद्द/i.test(t))),
  };
}

function isInbound(a: Fields) {
  return (
    a.channel_direction === "inbound" &&
    !Number(a.is_debug_call || 0) &&
    !!env.SARVAM_CALLER_NUMBER &&
    a.bot_contact_identifier === env.SARVAM_CALLER_NUMBER &&
    /^\d{8}\/.+/.test(value(a.interaction_id))
  );
}

export async function inboundAttempts() {
  const end = Date.now();
  const found = new Map<string, Fields>();
  for (let offset = 0; offset < 5000; offset += 500) {
    const query = new URLSearchParams({
      start_datetime: new Date(end - 7 * 86400000).toISOString(),
      end_datetime: new Date(end).toISOString(),
      filter_conditions: JSON.stringify([
        { field: "channel_direction", operator: "equals", value: "inbound" },
      ]),
      limit: "500",
      offset: String(offset),
      sort_by: "attempted_at",
      sort_order: "desc",
    });
    const res = await request(analytics + "/attempts?" + query);
    if (!res.ok) throw Error("Inbound analytics " + res.status);
    const page = await res.json();
    for (const row of page.items)
      if (isInbound(row)) found.set(row.interaction_id, row);
    if (page.items.length < 500 || offset + 500 >= page.total) break;
  }
  return found;
}

export function inboundCall(
  row: Fields,
  id: string,
  old?: Call,
): Call | undefined {
  if (!isInbound(row)) return;
  const stamp = value(row.attempted_at) || value(row.start_datetime);
  const created = Date.parse(
    /(Z|[+-]\d\d:\d\d)$/i.test(stamp) ? stamp : stamp + "Z",
  );
  if (!Number.isFinite(created)) return;
  return match(
    {
      ...old,
      id,
      created,
      incoming: true,
      phone:
        value(row.user_contact) ||
        value(row.user_contact_masked) ||
        "Unknown caller",
      interaction: value(row.interaction_id),
      status: old?.status || "Requested",
    },
    [row],
  );
}
