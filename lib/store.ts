import { DatabaseSync } from "node:sqlite";
import { mkdirSync } from "node:fs";
import { type Call, pending } from "./model.ts";

export function database(path: string) {
  const db = new DatabaseSync(path);
  db.exec(`PRAGMA busy_timeout=3000;
 CREATE TABLE IF NOT EXISTS calls(scope TEXT,id TEXT,created INTEGER,body TEXT,PRIMARY KEY(scope,id));
 CREATE TABLE IF NOT EXISTS sessions(token TEXT PRIMARY KEY,scope TEXT,expires INTEGER);
 CREATE TABLE IF NOT EXISTS failures(at INTEGER);`);
  return db;
}
let local: DatabaseSync;
export function db() {
  if (!local) {
    mkdirSync("data", { recursive: true, mode: 0o700 });
    local = database("data/calls.sqlite");
  }
  return local;
}
export function history(scope: string, d = db()): Call[] {
  return d
    .prepare(
      "SELECT body FROM calls WHERE scope=? ORDER BY created DESC LIMIT 50",
    )
    .all(scope)
    .map((r) => JSON.parse(String(r.body)));
}
export function find(scope: string, id: string, d = db()): Call | undefined {
  const row = d
    .prepare("SELECT body FROM calls WHERE scope=? AND id=?")
    .get(scope, id);
  if (row) return JSON.parse(String(row.body));
}
export function save(scope: string, c: Call, old?: Call, d = db()) {
  if (old)
    d.prepare("UPDATE calls SET body=? WHERE scope=? AND id=? AND body=?").run(
      JSON.stringify(c),
      scope,
      c.id,
      JSON.stringify(old),
    );
  else
    d.prepare("INSERT OR IGNORE INTO calls VALUES(?,?,?,?)").run(
      scope,
      c.id,
      c.created,
      JSON.stringify(c),
    );
}
export function reserve(scope: string, c: Call, d = db()) {
  d.exec("BEGIN IMMEDIATE");
  try {
    const recent = d
      .prepare("SELECT body FROM calls WHERE scope=? AND created>=?")
      .all(scope, c.created - 900000)
      .map((row) => JSON.parse(String(row.body)) as Call)
      .filter((r) => !r.incoming);
    if (
      d.prepare("SELECT 1 FROM calls WHERE scope=? AND id=?").get(scope, c.id)
    )
      return "Already submitted. Check call history.";
    if (
      recent.some(
        (r) =>
          r.phone === c.phone &&
          c.created - r.created <
            (scope === "live"
              ? pending(r) || r.status === "Unknown"
                ? 900000
                : 60000
              : 3500),
      )
    )
      return "A call to this number was just submitted. Check history.";
    if (
      recent.filter((r) => c.created - r.created < 60000).length >=
      (scope === "live" ? 3 : 12)
    )
      return "Call limit reached. Wait a minute.";
    d.prepare("INSERT INTO calls VALUES(?,?,?,?)").run(
      scope,
      c.id,
      c.created,
      JSON.stringify(c),
    );
  } finally {
    d.exec("COMMIT");
  }
}
