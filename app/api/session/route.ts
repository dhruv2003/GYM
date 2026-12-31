import { cookies } from "next/headers";
import { timingSafeEqual } from "node:crypto";
import { safe, json, key, password, hash, owner } from "../../../lib/auth";
import { live } from "../../../lib/provider";
import { storage } from "../../../lib/storage";
import { save } from "../../../lib/store";
import { seeds } from "../../../lib/demo";
export async function POST(req: Request) {
  if (!safe(req)) return json({}, 403);
  const body = await req.json().catch(() => null);
  const jar = await cookies();
  if (body?.logout) {
    await storage(true, (d) =>
      d
        .prepare("DELETE FROM sessions WHERE token=?")
        .run(key(jar.get("sarvam")?.value || "")),
    );
    jar.delete("sarvam");
    return json({});
  }
  if (await owner()) return json({});
  const token = crypto.randomUUID(),
    scope = live ? "live" : "demo-" + crypto.randomUUID();
  const rejection = await storage(true, (d) => {
    d.prepare("DELETE FROM sessions WHERE expires<?").run(Date.now());
    if (live) {
      if (password.length < 16)
        return json(
          { error: "Set OWNER_PASSWORD to at least 16 characters." },
          503,
        );
      d.prepare("DELETE FROM failures WHERE at<?").run(Date.now() - 300000);
      if (Number(d.prepare("SELECT count(*) AS n FROM failures").get()?.n) >= 8)
        return json({ error: "Try again in five minutes." }, 429);
      if (
        !timingSafeEqual(
          Buffer.from(hash(String(body?.password))),
          Buffer.from(hash(password)),
        )
      ) {
        d.prepare("INSERT INTO failures VALUES(?)").run(Date.now());
        return json({ error: "Incorrect password." }, 401);
      }
    }
    d.prepare("INSERT INTO sessions VALUES(?,?,?)").run(
      key(token),
      scope,
      Date.now() + 43200000,
    );
    if (!live) seeds().forEach((c) => save(scope, c, undefined, d));
  });
  if (rejection) return rejection;
  jar.set("sarvam", token, {
    httpOnly: true,
    sameSite: "strict",
    secure: req.url.startsWith("https:"),
    path: "/",
    maxAge: 43200,
  });
  return json({});
}
