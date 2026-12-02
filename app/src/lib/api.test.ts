import { afterEach, describe, expect, it, vi } from "vitest";
import { localResult, predictOnServer, toResult } from "./api.ts";
import type { Inputs } from "./formula.ts";

const X: Inputs = { age: 48, sex: 1, weight: 74, height: 168, sbp: 134, dbp: 86, dm: 0, tc: null };

/** What POST /api/predict returns (same fields as the browser result, plus model and training info). */
const serverAnswer = (x: Inputs = X) => {
  const { source: _source, model, ...rest } = localResult(x);
  return { ...rest, model: { key: "ols", name: model }, extrapolated: [], trained_on: 639 };
};

describe("api client", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("accepts a well-formed server answer, with and without cholesterol", () => {
    for (const x of [X, { ...X, tc: 246 }]) {
      const r = toResult(x, serverAnswer(x));
      expect(r.source).toBe("server");
      expect(r.mode).toBe(x.tc === null ? "labfree" : "exact");
      expect(r.items.map((i) => i.id)).toEqual(localResult(x).items.map((i) => i.id));
    }
  });

  it("rejects answers the pages could not show", () => {
    const bad = [
      { ...serverAnswer(), score: "17.5" },
      { ...serverAnswer(), mode: "other" },
      { ...serverAnswer(), band: 5 },
      { ...serverAnswer(), interval: [1] },
      { ...serverAnswer(), parts: [] },
      { ...serverAnswer(), parts: [{ factor: "smoking", value: 1 }] },
      { ...serverAnswer(), items: [{ id: "unknown", factor: "sbp", level: 2, shap: 1, target: null, gain: null }] },
      { ...serverAnswer(), terms: [{ key: "bmi" }] },
      null,
    ];
    for (const b of bad) expect(() => toResult(X, b)).toThrow();
  });

  it("uses the server when it answers, falls back when it doesn't, then waits before retrying", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify(serverAnswer()), { status: 200 })));
    expect((await predictOnServer(X))?.source).toBe("server");

    vi.stubGlobal("fetch", vi.fn(async () => new Response("{}", { status: 502 })));
    expect(await predictOnServer(X)).toBeNull();

    const fetchSpy = vi.fn();
    vi.stubGlobal("fetch", fetchSpy);
    expect(await predictOnServer(X)).toBeNull();
    expect(fetchSpy).not.toHaveBeenCalled();
  });
});
