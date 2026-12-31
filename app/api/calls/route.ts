import { storage } from "../../../lib/storage";
import { after } from "next/server";
import { owner, json, safe } from "../../../lib/auth";
import { agent, live, configured, dial, refresh } from "../../../lib/provider";
import { allowed, normalize, pending, type Call } from "../../../lib/model";
import { history, find, reserve, save } from "../../../lib/store";
import { sample } from "../../../lib/demo";
export const maxDuration = 300;
export async function GET() {
  const scope = await owner();
  return scope
    ? json({
        calls: await storage(false, (d) => history(scope, d)),
        live,
        agent,
      })
    : json({ live, authenticated: false });
}
async function update(scope: string, c: Call) {
  if (live && !c.attempt && !c.incoming) return;
  if (!live && (!pending(c) || Date.now() - c.created < 2600)) return;
  const next = live ? await refresh(c) : sample(c);
  if (JSON.stringify(next) !== JSON.stringify(c))
    await storage(true, (d) => save(scope, next, c, d));
  return next;
}
async function poll(scope: string, id: string) {
  const until = Date.now() + 245000;
  for (const seconds of live ? [3, 6, 12, 20, 30, 45, 50, 50] : [3]) {
    if (Date.now() + seconds * 1000 > until) break;
    await new Promise((resolve) => setTimeout(resolve, seconds * 1000));
    const c = await storage(false, (d) => find(scope, id, d));
    if (!c || !pending(c)) break;
    try {
      const next = await update(scope, c);
      if (next && !pending(next)) break;
    } catch {
      continue;
    }
  }
}
export async function POST(req: Request) {
  const scope = await owner();
  if (!scope || !safe(req)) return json({ error: "Sign in again." }, 403);
  const body = await req.json().catch(() => null);
  if (typeof body?.id !== "string" || !/^[\da-f-]{36}$/i.test(body.id))
    return json({ error: "Invalid request." }, 400);
  if (body.refresh) {
    const c = await storage(false, (d) => find(scope, body.id, d));
    if (!c) return json({}, 404);
    try {
      await update(scope, c);
    } catch {
      return json({ error: "Could not refresh Sarvam Analytics." }, 502);
    }
    return json({});
  }
  const phone = normalize(body.phone);
  if (!phone) return json({ error: "Enter a valid mobile number." }, 400);
  if (live && !allowed(phone))
    return json({ error: "Only configured test numbers are allowed." }, 403);
  if (live && !configured())
    return json({ error: "Complete the server settings in .env.local." }, 503);
  const c = { phone, id: body.id, created: Date.now(), status: "Requested" };
  const error = await storage(true, (d) => reserve(scope, c, d));
  if (error) return json({ error }, 409);
  const result = live ? await dial(c) : c;
  if (live) await storage(true, (d) => save(scope, result, c, d));
  if (pending(result)) after(() => poll(scope, c.id));
  return json({ status: result.status });
}
