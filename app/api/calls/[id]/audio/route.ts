import { storage } from "../../../../../lib/storage";
import { owner, json } from "../../../../../lib/auth";
import { find } from "../../../../../lib/store";
import { live, recording } from "../../../../../lib/provider";
import { readFile } from "node:fs/promises";
export async function GET(
  req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const scope = await owner();
  if (!scope) return json({}, 401);
  const { id } = await params;
  const c = await storage(false, (d) => find(scope, id, d));
  if (!c?.interaction || c.status !== "Completed") return json({}, 404);
  const headers = new Headers({
    "Cache-Control": "private, no-store",
    "Content-Type": "audio/wav",
    "X-Content-Type-Options": "nosniff",
    "Content-Disposition": new URL(req.url).searchParams.has("download")
      ? 'attachment; filename="gym-call.wav"'
      : "inline",
  });
  if (!live) {
    const bytes = await readFile(process.cwd() + "/sample.wav");
    const range = /^bytes=(\d+)-(\d*)$/.exec(req.headers.get("range") || "");
    const start = Number(range?.[1] || 0),
      end = Math.min(Number(range?.[2] || bytes.length - 1), bytes.length - 1);
    if (start > end) return json({}, 416);
    headers.set("accept-ranges", "bytes");
    headers.set("content-length", String(end - start + 1));
    if (range)
      headers.set(
        "content-range",
        "bytes " + start + "-" + end + "/" + bytes.length,
      );
    return new Response(bytes.subarray(start, end + 1), {
      headers,
      status: range ? 206 : 200,
    });
  }
  try {
    const res = await recording(
      c.interaction,
      req.headers.get("range") || undefined,
    );
    if (!res.ok) return json({}, res.status === 404 ? 404 : 502);
    for (const name of ["accept-ranges", "content-range", "content-length"])
      if (res.headers.has(name)) headers.set(name, res.headers.get(name)!);
    return new Response(res.body, { status: res.status, headers });
  } catch {
    return json({}, 502);
  }
}
