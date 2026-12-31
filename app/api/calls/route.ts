import { after } from "next/server";
import { owner, json, safe } from "../../../lib/auth";
import { agent, live, configured, dial, refresh } from "../../../lib/provider";
import { allowed, normalize, pending, type Call } from "../../../lib/model";
import { history, find, reserve, save } from "../../../lib/store";
import { sample } from "../../../lib/demo";
export const maxDuration = 600;
export async function GET() {
  const scope = await owner();
  return scope
    ? json({ calls: history(scope), live, agent })
    : json({ live, authenticated: false });
}
async function update(scope: string, c: Call) {
  if (live && !c.attempt) return;
  if (!live && (!pending(c) || Date.now() - c.created < 2600)) return;
  save(scope, live ? await refresh(c) : sample(c), c);
}
async function poll(scope: string, id: string) {
  for (const seconds of live ? [3, 6, 12, 20, 30, 45, 60, 60, 60] : [3]) {
    await new Promise((resolve) => setTimeout(resolve, seconds * 1000));
    const c = find(scope, id);
    if (!c || !pending(c)) break;
    try {
      await update(scope, c);
    } catch {
      continue;
    }
    if (!pending(find(scope, id)!)) break;
  }
}
export async function POST(req: Request) {
  const scope = await owner();
  if (!scope || !safe(req)) return json({ error: "Sign in again." }, 403);
  const body = await req.json().catch(() => null);
  if (typeof body?.id !== "string" || !/^[\da-f-]{36}$/i.test(body.id))
    return json({ error: "Invalid request." }, 400);
  if (body.refresh) {
    const c = find(scope, body.id);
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
  const error = reserve(scope, c);
  if (error) return json({ error }, 409);
  const result = live ? await dial(c) : c;
  if (live) save(scope, result, c);
  if (pending(result)) after(() => poll(scope, c.id));
  return json({ status: result.status });
}
