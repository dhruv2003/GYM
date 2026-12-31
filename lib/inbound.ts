import { createHash } from "node:crypto";
import { inboundAttempts, inboundCall, details, evidence } from "./provider.ts";
import { storage } from "./storage.ts";
import { find, save } from "./store.ts";
import type { Call } from "./model.ts";

// Sarvam uses NO_JOB_ID across inbound calls. The interaction identifies a conversation.
export function inboundId(interaction: string) {
  const hex = createHash("sha256")
    .update("inbound:" + interaction)
    .digest("hex");
  return [
    hex.slice(0, 8),
    hex.slice(8, 12),
    hex.slice(12, 16),
    hex.slice(16, 20),
    hex.slice(20, 32),
  ].join("-");
}

export async function syncInbound() {
  const rows = await inboundAttempts();
  if (!rows.size) return 0;
  const candidates = await storage(false, (d) =>
    Array.from(rows, ([interaction, row]) => {
      const id = inboundId(interaction);
      const old = find("live", id, d);
      return { old, next: inboundCall(row, id, old) };
    }),
  );
  const changes: { old?: Call; next: Call }[] = [];
  let budget = 12;
  for (const { old, next } of candidates) {
    if (!next) continue;
    if (next.status === "Completed" && !next.turns?.length && budget-- > 0)
      await details(next);
    else if (next.turns?.length) next.outcome = evidence(next);
    if (JSON.stringify(next) !== JSON.stringify(old))
      changes.push({ old, next });
  }
  if (!changes.length) return 0;
  return storage(true, (d) => {
    let added = 0;
    for (const { old, next } of changes) {
      if (!old && !find("live", next.id, d)) added++;
      save("live", next, old, d);
    }
    return added;
  });
}
