import { owner, json, safe } from "../../../lib/auth";
import { live } from "../../../lib/provider";
import { syncInbound } from "../../../lib/inbound";
export const maxDuration = 240;
async function sync() {
  if (!live) return json({ added: 0 });
  try {
    return json({ added: await syncInbound() });
  } catch (error) {
    console.error(
      "Inbound sync failed",
      error instanceof Error ? error.name : "Unknown",
    );
    return json({ error: "Incoming calls could not sync. Try again." }, 502);
  }
}
export async function POST(req: Request) {
  if (!safe(req) || !(await owner())) return json({}, 403);
  return sync();
}
export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.get("authorization") !== "Bearer " + secret)
    return json({}, 401);
  return sync();
}
