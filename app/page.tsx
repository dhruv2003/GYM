"use client";
import { useEffect, useRef, useState } from "react";
import {
  AudioLines,
  Phone,
  ArrowUpRight,
  RefreshCw,
  Download,
  Pause,
  Play,
  CheckCircle2,
  LogOut,
  ChevronRight,
  MessagesSquare,
  Handshake,
  FlaskConical,
  LockKeyhole,
  PhoneOff,
  ArrowDownLeft,
  UserRound,
} from "lucide-react";
import { type Call, clock, normalize, pending } from "../lib/model";
const date = (c: Call) =>
  new Date(c.created)
    .toLocaleString("en-IN", {
      timeZone: "Asia/Kolkata",
      day: "numeric",
      month: "short",
      hour: "numeric",
      minute: "2-digit",
      hour12: true,
    })
    .replace(",", " ·");
const display = (n: string) => n.replace(/^\+91(\d{5})(\d{5})$/, "+91 $1 $2");
function Status({ c }: { c: Call }) {
  return (
    <span className="badge" data-state={c.status}>
      <i />
      {c.status}
    </span>
  );
}
function Player({ c }: { c: Call }) {
  const ref = useRef<HTMLAudioElement>(null);
  const [playing, play] = useState(false),
    [time, seek] = useState(0),
    [duration, setDuration] = useState(c.duration || 0),
    [error, fail] = useState(false);
  const url = "/api/calls/" + c.id + "/audio";
  if (error)
    return (
      <p className="empty">Recording unavailable. Refresh to check again.</p>
    );
  return (
    <div className="player flex items-center gap-4">
      <audio
        ref={ref}
        src={url}
        preload="none"
        onError={() => fail(true)}
        onPlay={() => play(true)}
        onPause={() => play(false)}
        onTimeUpdate={(e) => seek(e.currentTarget.currentTime)}
        onDurationChange={(e) => {
          if (Number.isFinite(e.currentTarget.duration))
            setDuration(e.currentTarget.duration);
        }}
      />
      <button
        className="play"
        aria-label={playing ? "Pause" : "Play recording"}
        onClick={() => {
          const a = ref.current!;
          if (playing) a.pause();
          else a.play().catch(() => fail(true));
        }}
      >
        {playing ? <Pause fill="currentColor" /> : <Play fill="currentColor" />}
      </button>
      <div className="flex-1 min-w-0">
        <div className="wave">
          {Array.from({ length: 96 }, (_, i) => (
            <i
              key={i}
              style={{
                height:
                  4 +
                  Math.abs(Math.sin(i * 0.22) * Math.cos(i * 0.83)) * 30 +
                  (i % 4) * 2,
                background: i / 96 < time / duration ? "#9effd2" : undefined,
              }}
            />
          ))}
          <input
            type="range"
            aria-label="Seek recording"
            min={0}
            max={duration || 1}
            value={time}
            step=".1"
            onChange={(e) => {
              const a = ref.current!;
              if (!a.readyState) a.load();
              a.currentTime = +e.target.value;
              seek(+e.target.value);
            }}
          />
        </div>
        <div className="flex justify-between text-xs tabular-nums">
          <span>{clock(time)}</span>
          {duration > 0 && <span>{clock(duration)}</span>}
        </div>
      </div>
      <a aria-label="Download recording" download href={url + "?download"}>
        <Download />
      </a>
    </div>
  );
}
function Details({
  c,
  refresh,
  busy,
  revision,
}: {
  c: Call;
  refresh: () => void;
  busy: boolean;
  revision: number;
}) {
  const o = c.outcome,
    missing = "Not confirmed",
    complete = c.status === "Completed";
  return (
    <article className="card details" aria-label="Call details">
      <div className="flex justify-between items-center">
        <h2>Call details</h2>
        <button className="secondary" disabled={busy} onClick={refresh}>
          <RefreshCw className={busy ? "animate-spin" : ""} /> Refresh
        </button>
      </div>
      <div key={c.id} className="enter">
        <div className="flex items-center gap-3 flex-wrap">
          <h3>{display(c.phone)}</h3>
          <Status c={c} />
        </div>
        <p className="meta">
          {c.incoming ? "Incoming" : "Outgoing"} · {date(c)} IST{" "}
          {c.duration != null && " · " + clock(c.duration)}
        </p>
        {c.reason && <p className="my-4 break-words">{c.reason}</p>}
        {complete ? (
          <>
            {c.interaction ? (
              <>
                <Player key={revision} c={c} />
                {!c.audio && (
                  <p className="meta">
                    Recording not confirmed yet. Press play to check.
                  </p>
                )}
              </>
            ) : (
              <p className="empty">Recording not ready yet.</p>
            )}
            <section className="summary">
              <h4>
                <Handshake />
                Negotiation outcome
              </h4>
              {c.summary && <p className="mb-4">{c.summary}</p>}
              <dl>
                <div>
                  <dt>Final quoted price</dt>
                  <dd>{o?.price || missing}</dd>
                </div>
                <div>
                  <dt>Fees</dt>
                  <dd>{o?.fees || missing}</dd>
                </div>
                <div>
                  <dt>Offer</dt>
                  <dd>
                    {o?.confirmed ? (
                      <span className="confirmed">
                        <CheckCircle2 />
                        Confirmed
                      </span>
                    ) : (
                      missing
                    )}
                  </dd>
                </div>
                <div className="plan">
                  <dt>Installments</dt>
                  <dd>
                    {o?.plan.length
                      ? o.plan.map((s, i) => <span key={i}>{s}</span>)
                      : missing}
                  </dd>
                </div>
              </dl>
            </section>
            <section>
              <h4>
                <MessagesSquare />
                Transcript
              </h4>
              {c.turns?.map((t, i) => (
                <div key={i} className="turn">
                  <span
                    className={
                      t.speaker === "Agent" ? "avatar agent" : "avatar"
                    }
                  >
                    {t.speaker === "Agent" ? <AudioLines /> : <UserRound />}
                  </span>
                  <div>
                    <b>
                      {c.incoming && t.speaker === "Recipient"
                        ? "Caller"
                        : t.speaker}
                    </b>
                    <small>{t.time}</small>
                    <p>{t.text}</p>
                  </div>
                </div>
              )) || <p className="empty">Transcript not ready yet.</p>}
            </section>
          </>
        ) : (
          <p className="empty">
            {pending(c)
              ? "Waiting for the call result…"
              : c.status === "No answer"
                ? "The recipient didn’t answer. No recording."
                : c.status === "Busy"
                  ? "The line was busy. No recording."
                  : "No recording or transcript available."}
          </p>
        )}
      </div>
    </article>
  );
}
async function post(path: string, body: object) {
  const res = await fetch("/api/" + path, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const data = await res.json();
  if (!res.ok) throw Error(data.error || "Request failed.");
  return data;
}
export default function Home() {
  const [calls, setCalls] = useState<Call[]>([]),
    [selected, select] = useState(""),
    [agent, setAgent] = useState(""),
    [live, setLive] = useState(false),
    [login, setLogin] = useState(false);
  const [phone, input] = useState("+91 "),
    [notice, tell] = useState(""),
    [busy, setBusy] = useState(false),
    [revision, bump] = useState(0);
  const dialog = useRef<HTMLDialogElement>(null),
    lock = useRef(false),
    started = useRef(false);
  const current = calls.find((c) => c.id === selected) || calls[0];
  const number = normalize(phone);
  async function load(initial = false) {
    const res = await fetch("/api/calls", { cache: "no-store" });
    const data = await res.json();
    setLive(data.live);
    if (!data.calls) {
      setCalls([]);
      setAgent("");
      if (!data.live && initial) {
        await post("session", {});
        await load();
        return;
      }
      setLogin(true);
      return;
    }
    setLogin(false);
    setAgent(data.agent);
    setCalls(data.calls);
    select((previous) => previous || data.calls[0]?.id || "");
  }
  useEffect(() => {
    if (!started.current) {
      started.current = true;
      load(true).catch(() =>
        tell("Unable to open session. Reload to try again."),
      );
    }
  }, []);
  const syncingRef = useRef(false);
  const [syncing, setSyncing] = useState(false);
  const [syncNote, setSyncNote] = useState("");
  async function syncIncoming(manual = false) {
    if (syncingRef.current || lock.current) return;
    syncingRef.current = true;
    setSyncing(true);
    try {
      const { added } = await post("inbound", {});
      if (!lock.current) await load();
      setSyncNote(
        added
          ? added + " new incoming " + (added === 1 ? "call" : "calls")
          : manual
            ? "Incoming calls up to date"
            : "",
      );
    } catch {
      setSyncNote("Couldn’t sync incoming calls. Try again.");
    } finally {
      syncingRef.current = false;
      setSyncing(false);
    }
  }
  useEffect(() => {
    if (!live || !agent) return;
    const check = () => {
      if (!document.hidden) void syncIncoming();
    };
    check();
    const timer = setInterval(check, 60000);
    document.addEventListener("visibilitychange", check);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", check);
    };
  }, [agent, live]);
  const watching = calls.find(
    (c) => pending(c) && Date.now() - c.created < 360000,
  )?.id;
  useEffect(() => {
    if (!watching) return;
    let count = 0;
    const timer = setInterval(() => {
      load().catch(() => tell("Refresh interrupted."));
      if (++count === 8) clearInterval(timer);
    }, 1500);
    const slower = setInterval(() => {
      if (++count > 45) clearInterval(slower);
      else load().catch(() => {});
    }, 10000);
    return () => {
      clearInterval(timer);
      clearInterval(slower);
    };
  }, [watching]);
  async function run(fn: () => Promise<void>) {
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    tell("");
    try {
      await fn();
    } catch (e) {
      tell(
        e instanceof TypeError
          ? "Connection lost. Check history before trying again."
          : (e as Error).message,
      );
    } finally {
      setBusy(false);
      lock.current = false;
    }
  }
  function submit() {
    dialog.current?.close();
    run(async () => {
      const id = crypto.randomUUID();
      const result = await post("calls", { phone: number, id });
      select(id);
      input("+91 ");
      tell(result.status === "Requested" ? "Call requested" : result.status);
      await load();
    });
  }
  return (
    <>
      <header>
        <div className="wrap flex justify-between items-center">
          <h1>
            <span className="logo">
              <AudioLines />
            </span>
            Sarvam Calls
          </h1>
          {agent && (
            <div className="flex gap-3 items-center">
              {live ? (
                <>
                  <span className="mode">
                    <LockKeyhole />
                    Live Mode
                  </span>
                  <button
                    aria-label="Sign out"
                    onClick={async () => {
                      await post("session", { logout: true });
                      location.reload();
                    }}
                  >
                    <LogOut />
                  </button>
                </>
              ) : (
                <span className="mode">
                  <FlaskConical />
                  Demo Mode
                </span>
              )}
            </div>
          )}
        </div>
      </header>
      {!agent ? (
        <div className="card mx-auto max-w-sm mt-16">
          {login ? (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const password = new FormData(e.currentTarget).get("password");
                run(async () => {
                  await post("session", { password });
                  await load();
                });
              }}
            >
              <h2>Owner sign in</h2>
              <input
                aria-label="Password"
                name="password"
                type="password"
                required
              />
              <button className="primary">Sign in</button>
            </form>
          ) : (
            "Opening dashboard…"
          )}
          <p role="alert">{notice}</p>
        </div>
      ) : (
        <main className="wrap grid items-start">
          <div className="left">
            <section className="card new">
              <h2>New call</h2>
              <div className="identity">
                <span className="avatar agent">
                  <AudioLines />
                </span>
                <div>
                  <b>Gym Negotiation</b>
                  <p>{agent}</p>
                </div>
              </div>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!number)
                    return tell(
                      "Enter a 10-digit Indian mobile or an international number with +.",
                    );
                  tell("");
                  dialog.current?.showModal();
                }}
              >
                <label htmlFor="phone">Phone number</label>
                <input
                  id="phone"
                  type="tel"
                  autoComplete="off"
                  maxLength={40}
                  value={phone}
                  onChange={(e) => {
                    input(e.target.value.replace(/^\+91 *\+/, "+"));
                    tell("");
                  }}
                  onPaste={(e) => {
                    const n = e.clipboardData.getData("text");
                    if (normalize(n)) {
                      e.preventDefault();
                      input(normalize(n));
                    }
                  }}
                  placeholder="+91 98765 43210"
                />
                <button
                  className="primary"
                  disabled={
                    busy ||
                    calls.some(
                      (c) =>
                        !c.incoming &&
                        pending(c) &&
                        c.phone === number &&
                        Date.now() - c.created < 360000,
                    )
                  }
                >
                  <Phone />
                  Call now
                </button>
              </form>
              <p role="status" className="notice">
                {notice}
                {notice === "Call requested" &&
                  current &&
                  !pending(current) &&
                  " · " + current.status}
              </p>
              {!live && (
                <p className="hint">
                  Sample calls only. No real calls will be placed.
                </p>
              )}
            </section>
            <section className="card history">
              <div className="flex items-center justify-between">
                <h2>Call history</h2>
                {live && (
                  <button
                    className="secondary"
                    disabled={syncing || busy}
                    onClick={() => syncIncoming(true)}
                  >
                    <RefreshCw className={syncing ? "animate-spin" : ""} />
                    Sync incoming
                  </button>
                )}
              </div>
              <p role="status" className="sync-note">
                {syncNote}
              </p>
              {calls.length ? (
                calls.map((c) => (
                  <button
                    key={c.id}
                    className="row"
                    aria-pressed={c.id === current.id}
                    onClick={() => {
                      select(c.id);
                      tell("");
                      if (matchMedia("(max-width: 800px)").matches)
                        document.querySelector("article")?.scrollIntoView();
                    }}
                  >
                    <span className="arrow">
                      {c.incoming ? (
                        <ArrowDownLeft />
                      ) : c.status === "Completed" || pending(c) ? (
                        <ArrowUpRight />
                      ) : (
                        <PhoneOff />
                      )}
                    </span>
                    <span>
                      <b>{display(c.phone)}</b>
                      <small>
                        {c.incoming ? "Incoming" : "Outgoing"} · {date(c)} IST
                      </small>
                    </span>
                    <span className="text-right ml-auto">
                      <Status c={c} />
                      <small>
                        {c.duration != null ? clock(c.duration) : "—"}
                      </small>
                    </span>
                    <ChevronRight />
                  </button>
                ))
              ) : (
                <p>No calls yet.</p>
              )}
            </section>
          </div>
          {current ? (
            <Details
              c={current}
              revision={revision}
              busy={busy}
              refresh={() =>
                run(async () => {
                  await post("calls", { id: current.id, refresh: true });
                  await load();
                  bump((n) => n + 1);
                  tell("Call refreshed");
                })
              }
            />
          ) : (
            <article className="card">
              <h2>Call details</h2>Your first call will appear here.
            </article>
          )}
        </main>
      )}
      <dialog ref={dialog} aria-labelledby="confirm">
        <h2 id="confirm">{live ? "Place a live call?" : "Simulate a call?"}</h2>
        <p>Gym Negotiation · {live ? "Live Mode" : "Demo Mode"}</p>
        <h3>{number}</h3>
        <div className="flex gap-4">
          <button className="secondary" onClick={() => dialog.current?.close()}>
            Cancel
          </button>
          <button className="primary" disabled={busy} onClick={submit}>
            Confirm call
          </button>
        </div>
      </dialog>
    </>
  );
}
