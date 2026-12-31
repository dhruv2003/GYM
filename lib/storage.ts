import { get, put, BlobPreconditionFailedError } from "@vercel/blob";
import { mkdtemp, readFile, writeFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { database, db } from "./store.ts";
import type { DatabaseSync } from "node:sqlite";

// Retry only database work, never provider requests.
export async function storage<T>(
  write: boolean,
  operation: (d: DatabaseSync) => T,
): Promise<T> {
  if (!process.env.VERCEL) return operation(db());
  if (!process.env.BLOB_READ_WRITE_TOKEN)
    throw Error("Private storage is required");
  const name = "dashboard.sqlite";
  for (let attempt = 0; attempt < 5; attempt++) {
    const snapshot = await get(name, { access: "private", useCache: false });
    if (snapshot && snapshot.statusCode !== 200)
      throw Error("Cannot read call history");
    const dir = await mkdtemp(join(tmpdir(), "calls-"));
    try {
      const file = join(dir, "dashboard.sqlite");
      if (snapshot)
        await writeFile(
          file,
          new Uint8Array(await new Response(snapshot.stream).arrayBuffer()),
          { mode: 0o600 },
        );
      const d = database(file);
      let result: T;
      try {
        result = operation(d);
      } finally {
        d.close();
      }
      if (write) {
        if (snapshot && !snapshot.blob.etag) throw Error("Missing storage version");
        try {
          await put(name, await readFile(file), {
            access: "private",
            addRandomSuffix: false,
            allowOverwrite: !!snapshot,
            // Compressed downloads return the same storage tag with a weak prefix.
            ifMatch: snapshot?.blob.etag.replace(/^W\//, ""),
            contentType: "application/octet-stream",
          });
        } catch (e) {
          if (
            e instanceof BlobPreconditionFailedError ||
            (!snapshot &&
              e instanceof Error &&
              /already exists/i.test(e.message))
          )
            continue;
          throw e;
        }
      }
      return result;
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  }
  throw Error("Concurrent dashboard updates. Check history.");
}
