import { cookies } from "next/headers";
import { createHash } from "node:crypto";
import { storage } from "./storage.ts";
import { live } from "./provider.ts";
export const hash = (s: string) => createHash("sha256").update(s).digest("hex");
export const password = process.env.OWNER_PASSWORD || "";
export const key = (token: string) =>
  hash(token + "|" + (live ? password : "demo"));
export async function owner() {
  const token = (await cookies()).get("sarvam")?.value;
  if (!token) return;
  const scope = await storage(
    false,
    (d) =>
      d
        .prepare("SELECT scope FROM sessions WHERE token=? AND expires>?")
        .get(key(token), Date.now())?.scope,
  );
  if (
    typeof scope === "string" &&
    (live
      ? scope === "live" && password.length >= 16
      : scope.startsWith("demo-"))
  )
    return scope;
}
export function safe(req: Request) {
  const origin = req.headers.get("origin");
  return (
    req.headers.get("content-type") === "application/json" &&
    origin &&
    origin === new URL(req.url).protocol + "//" + req.headers.get("host")
  );
}
export function json(body: unknown, status = 200) {
  return Response.json(body, {
    status,
    headers: { "Cache-Control": "private, no-store" },
  });
}
