// Gets the score, explanation and suggestions from the backend (backend/main.py, POST /api/predict), which runs
// the thesis models in models_bundle.joblib. If the server can't be reached, the same models run in the browser.

import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { advise, ITEM_IDS, type Advice, type Item, type Level } from "./advice.ts";
import { FACTORS, toQuery, type Band, type Contribution, type Inputs, type Term, type XaiFactor } from "./formula.ts";

export type Result = Advice & { source: "server" | "browser" };

/** VITE_API_URL (e.g. https://my-space.hf.space/api) when the API is on another host; otherwise same origin. */
const BASE = (import.meta.env.VITE_API_URL || "api").replace(/\/+$/, "");
const TIMEOUT_MS = 4000;
const RETRY_AFTER_MS = 15000; // after a failure, use the browser for a while instead of retrying on every keystroke

// ---------------------------------------------------------------------------------------------
// Server status (shown in the footer)
// ---------------------------------------------------------------------------------------------

export type ServerInfo = { name: string; nTrain: number };
export type Status = { state: "checking" } | { state: "online"; info: ServerInfo } | { state: "offline" };

let status: Status = { state: "checking" };
let retryAt = 0;
const listeners = new Set<() => void>();

function setStatus(next: Status) {
  const same = next.state === status.state && (next.state !== "online" || (status.state === "online" && status.info.nTrain === next.info.nTrain));
  if (same) return;
  status = next;
  listeners.forEach((l) => l());
}

function markOffline() {
  retryAt = Date.now() + RETRY_AFTER_MS;
  setStatus({ state: "offline" });
}

export function useServerStatus(): Status {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => {
        listeners.delete(l);
      };
    },
    () => status,
  );
}

// ---------------------------------------------------------------------------------------------
// Requests
// ---------------------------------------------------------------------------------------------

async function call(path: string, init: RequestInit = {}, outer?: AbortSignal): Promise<unknown> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), TIMEOUT_MS);
  const onAbort = () => ctrl.abort();
  outer?.addEventListener("abort", onAbort);
  try {
    const res = await fetch(`${BASE}/${path}`, { ...init, signal: ctrl.signal });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.json();
  } finally {
    clearTimeout(timer);
    outer?.removeEventListener("abort", onAbort);
  }
}

type Raw = Record<string, unknown>;
const XAI: XaiFactor[] = ["age", "sex", "body", "bmi", "sbp", "dbp", "dm", "tc"];
const isObj = (v: unknown): v is Raw => typeof v === "object" && v !== null;
const isNum = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);
const isLevel = (v: unknown): v is Level => v === 0 || v === 1 || v === 2 || v === 3;
const isNumOrNull = (v: unknown) => v === null || isNum(v);
const isTerm = (t: unknown) => isObj(t) && typeof t.key === "string" && isNum(t.coef) && isNum(t.value) && isNum(t.term);

/** Checks the server's JSON and turns it into the same shape the pages already use. Throws if anything is off. */
export function toResult(x: Inputs, p: unknown): Result {
  const ok =
    isObj(p) &&
    (p.mode === "exact" || p.mode === "labfree") &&
    isObj(p.model) &&
    typeof p.model.name === "string" &&
    isNum(p.score) &&
    (p.band === 0 || p.band === 1 || p.band === 2) &&
    (p.interval === null || (Array.isArray(p.interval) && p.interval.length === 2 && p.interval.every(isNum))) &&
    (p.refer === null || typeof p.refer === "boolean") &&
    isNum(p.intercept) &&
    Array.isArray(p.terms) &&
    p.terms.every(isTerm) &&
    isNum(p.base) &&
    isLevel(p.level) &&
    Array.isArray(p.parts) &&
    p.parts.length > 0 &&
    p.parts.every((q) => isObj(q) && XAI.includes(q.factor as XaiFactor) && isNum(q.value)) &&
    Array.isArray(p.items) &&
    p.items.every(
      (i) =>
        isObj(i) &&
        ITEM_IDS.includes(i.id as Item["id"]) &&
        (FACTORS.includes(i.factor as never) || i.factor === "score") &&
        isLevel(i.level) &&
        isNum(i.shap) &&
        isNumOrNull(i.target) &&
        isNumOrNull(i.gain),
    ) &&
    Array.isArray(p.healthy) &&
    p.healthy.every((f) => FACTORS.includes(f as never));
  if (!ok) throw new Error("Unexpected response from the server");
  return {
    inputs: x,
    mode: p.mode as Advice["mode"],
    model: (p.model as Raw).name as string,
    score: p.score as number,
    interval: p.interval as [number, number] | null,
    refer: p.refer as boolean | null,
    intercept: p.intercept as number,
    terms: p.terms as Term[],
    base: p.base as number,
    parts: p.parts as Contribution[],
    band: p.band as Band,
    level: p.level as Level,
    items: p.items as Item[],
    healthy: p.healthy as Advice["healthy"],
    source: "server",
  };
}

/** The server's answer, or null when it can't be reached (then the caller uses the browser). */
export async function predictOnServer(x: Inputs, signal?: AbortSignal): Promise<Result | null> {
  if (Date.now() < retryAt) return null;
  try {
    const p = await call("predict", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(x) }, signal);
    const r = toResult(x, p);
    const n = (p as Raw).trained_on;
    setStatus({ state: "online", info: { name: r.model, nTrain: isNum(n) ? n : 0 } });
    return r;
  } catch (e) {
    if (signal?.aborted) throw e; // superseded by newer input; not a server problem
    markOffline();
    return null;
  }
}

/** Asks the server whether it is up (once, when the app opens). */
export async function checkServer(): Promise<void> {
  try {
    const h = await call("health");
    if (!isObj(h) || h.status !== "ok") throw new Error("not ok");
    setStatus({ state: "online", info: { name: String(h.model ?? ""), nTrain: isNum(h.n_train) ? h.n_train : 0 } });
  } catch {
    markOffline();
  }
}

export function localResult(x: Inputs): Result {
  return { ...advise(x), source: "browser" };
}

/**
 * The result for these inputs: the server's answer once it arrives, the browser's until then
 * (both run the same models). Requests are debounced while the user is typing.
 */
export function useResult(x: Inputs | null, debounceMs = 0): Result | null {
  const key = x ? toQuery(x) : "";
  const [server, setServer] = useState<{ key: string; result: Result } | null>(null);
  const local = useMemo(() => (x ? localResult(x) : null), [key]); // key identifies x

  useEffect(() => {
    if (!x) return;
    const ctrl = new AbortController();
    const timer = setTimeout(() => {
      predictOnServer(x, ctrl.signal).then(
        (r) => r && setServer({ key, result: r }),
        () => {},
      );
    }, debounceMs);
    return () => {
      clearTimeout(timer);
      ctrl.abort();
    };
  }, [key, debounceMs]); // key identifies x

  return server?.key === key ? server.result : local;
}
