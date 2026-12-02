import { describe, expect, it } from "vitest";
import modelJson from "../model.json";
import {
  bandOf,
  bmiFrom,
  COEF,
  EMPTY_FORM,
  evaluate,
  EXAMPLES,
  FEATURES,
  fromQuery,
  LABFREE,
  parseForm,
  row,
  toForm,
  toQuery,
  TRIAGE_CUTS,
  type Inputs,
} from "./formula.ts";
import { advise, ITEM_IDS, type ItemId } from "./advice.ts";
import { DICTS, makeFormat } from "../i18n.ts";
import parity from "../../backend/tests/parity_cases.json";

const X = (o: Partial<Inputs> = {}): Inputs => ({ age: 40, sex: 0, weight: 62, height: 165, sbp: 115, dbp: 75, dm: 0, tc: 180, ...o }); // BMI 22.8
const ids = (x: Inputs) => advise(x).items.map((i) => i.id);
const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0);

describe("models", () => {
  it("with cholesterol: the exact formula 0.2 BMI + 0.02 TC + 0.05 SBP + 2 DM", () => {
    expect(COEF).toEqual({ bmi: 0.2, tc: 0.02, sbp: 0.05, dm: 2 });
    const r = evaluate(parseForm(EXAMPLES.high).inputs!);
    expect(r.mode).toBe("exact");
    expect(r.score).toBeCloseTo(0.2 * 30.1 + 0.02 * 246 + 0.05 * 152 + 2, 12);
    expect(sum(r.terms.map((t) => t.term))).toBeCloseTo(r.score, 12);
    expect(r.interval).toBeNull();
  });

  it("without cholesterol: the lab-free OLS from the thesis export, with a 90% range", () => {
    const x = parseForm(EXAMPLES.moderate).inputs!;
    const r = evaluate(x);
    const rw = row(x);
    expect(r.mode).toBe("labfree");
    expect(LABFREE.intercept).toBe(modelJson.labfree.intercept);
    expect(r.score).toBeCloseTo(LABFREE.intercept + sum(FEATURES.map((k) => LABFREE.coef[k] * rw[k])), 12);
    expect(r.interval![1] - r.interval![0]).toBeCloseTo(2 * LABFREE.q, 12);
    expect(r.intercept + sum(r.terms.map((t) => t.term))).toBeCloseTo(r.score, 12);
  });

  it("SHAP values add up exactly in both modes; weight and height form one 'body' group", () => {
    for (const x of [X(), X({ tc: null }), X({ tc: null, dm: 1, age: 70, weight: 100 }), X({ sbp: 170, dbp: 100, tc: 260 })]) {
      const r = evaluate(x);
      expect(r.base + sum(r.parts.map((p) => p.value))).toBeCloseTo(r.score, 10);
      expect(r.parts.map((p) => p.value)).toEqual([...r.parts.map((p) => p.value)].sort((a, b) => b - a));
    }
    expect(evaluate(X({ tc: null })).parts.map((p) => p.factor).sort()).toEqual(["age", "bmi", "body", "dbp", "dm", "sbp", "sex"]);
    expect(evaluate(X()).parts.map((p) => p.factor).sort()).toEqual(["bmi", "dm", "sbp", "tc"]);
  });

  it("asks for a cholesterol test only when the 90% range crosses the High-risk line", () => {
    const cut = TRIAGE_CUTS[0];
    expect(cut).toBe(modelJson.bands.topTertile[0]);
    for (const x of [X({ tc: null }), X({ tc: null, dm: 1 }), X({ tc: null, dm: 1, weight: 95, sbp: 160, dbp: 100 })]) {
      const r = evaluate(x);
      expect(r.refer).toBe(r.interval![0] < cut && cut < r.interval![1]);
    }
    expect(evaluate(X({ tc: null, dm: 1, sbp: 134, dbp: 86, weight: 74, height: 168, age: 48, sex: 1 })).refer).toBe(true);
  });

  it("groups use the dataset tertiles", () => {
    const [c1, c2] = modelJson.bands.tertiles;
    expect([bandOf(c1 - 0.001), bandOf(c1), bandOf(c2 - 0.001), bandOf(c2)]).toEqual([0, 1, 1, 2]);
  });
});

describe("form", () => {
  it("calculates BMI from weight and height; cholesterol is optional", () => {
    expect(bmiFrom(74, 168)).toBe(26.2);
    const r = parseForm(EXAMPLES.moderate);
    expect(r.bmi).toBe(26.2);
    expect(r.inputs).toEqual({ age: 48, sex: 1, weight: 74, height: 168, sbp: 134, dbp: 86, dm: 0, tc: null });
  });

  it("reports missing, out-of-range and inconsistent values", () => {
    const r = parseForm({ ...EMPTY_FORM, age: "5", weight: "abc" });
    expect(r.inputs).toBeNull();
    expect(r.invalid).toEqual(expect.arrayContaining(["age", "weight"]));
    expect(r.missing).toEqual(expect.arrayContaining(["height", "sbp", "dbp", "sex", "dm"]));
    expect(r.missing).not.toContain("tc");
    expect(parseForm({ ...EXAMPLES.moderate, dbp: "140" }).bpOrder).toBe(true);
    expect(parseForm({ ...EXAMPLES.moderate, dbp: "140" }).inputs).toBeNull();
    expect(parseForm({ ...EXAMPLES.moderate, tc: "900" }).inputs).toBeNull();
  });

  it("flags values outside the model's training range without rejecting them", () => {
    const r = parseForm({ ...EXAMPLES.moderate, age: "20" });
    expect(r.outside).toEqual(["age"]);
    expect(r.inputs).not.toBeNull();
  });

  it("round-trips through the suggestions URL, with and without cholesterol", () => {
    for (const k of ["moderate", "high"] as const) {
      const x = parseForm(EXAMPLES[k]).inputs!;
      expect(fromQuery(new URLSearchParams(toQuery(x)))).toEqual(x);
      expect(parseForm(toForm(x)).inputs).toEqual(x);
    }
    expect(fromQuery(new URLSearchParams("age=40&sex=1"))).toBeNull();
  });
});

describe("advice", () => {
  it("examples give keep-up / lifestyle / doctor", () => {
    expect(advise(parseForm(EXAMPLES.healthy).inputs!).level).toBe(0);
    expect(advise(parseForm(EXAMPLES.moderate).inputs!).level).toBe(1);
    expect(advise(parseForm(EXAMPLES.high).inputs!).level).toBe(2);
  });

  it("blood pressure thresholds use systolic and diastolic (ISH 2020)", () => {
    expect(ids(X({ sbp: 129, dbp: 84 }))).toEqual([]);
    expect(ids(X({ sbp: 130 }))).toContain("sbpRaised");
    expect(ids(X({ dbp: 85 }))).toContain("sbpRaised");
    expect(ids(X({ sbp: 140 }))).toContain("sbpHigh");
    expect(ids(X({ dbp: 90 }))).toContain("sbpHigh");
    expect(ids(X({ sbp: 180 }))).toContain("sbpSevere");
    expect(advise(X({ dbp: 110, sbp: 150 })).level).toBe(3);
  });

  it("cholesterol thresholds apply only when it is measured", () => {
    expect(ids(X({ tc: 199 }))).toEqual([]);
    expect(ids(X({ tc: 200 }))).toContain("tcBorderline");
    expect(ids(X({ tc: 240 }))).toContain("tcHigh");
    expect(advise(X({ tc: null })).healthy).not.toContain("tc");
    expect(advise(X()).healthy.sort()).toEqual(["bmi", "dm", "sbp", "tc"]);
  });

  it("a cholesterol test is suggested when the range crosses the line, but it is not a verdict", () => {
    const x = X({ tc: null, dm: 0, sbp: 129, dbp: 80, weight: 80, height: 165 }); // BMI 29.4
    const a = advise(x);
    expect(a.refer).toBe(true);
    expect(a.items.map((i) => i.id)).toContain("tcTest");
    expect(a.level).toBe(1); // from BMI, not from the test
    expect(ids(X({ tc: null }))).not.toContain("tcTest"); // healthy profile: High risk ruled out
  });

  it("diabetes and BMI thresholds", () => {
    expect(ids(X({ dm: 1 }))).toContain("dm");
    expect(ids(X({ weight: 50, height: 166 }))).toContain("bmiUnder"); // 18.1
    expect(ids(X({ weight: 63.3, height: 165 }))).toContain("bmiOver"); // 23.3 (from 23)
    expect(ids(X({ weight: 75, height: 165 }))).toContain("bmiObese"); // 27.5
    expect(ids(X({ weight: 89, height: 165 }))).toContain("bmiObeseHigh"); // 32.7
  });

  it("a high combined score with only lifestyle-level factors still means consult", () => {
    const a = advise({ age: 50, sex: 1, weight: 93, height: 170, sbp: 139, dbp: 80, dm: 0, tc: 239 });
    expect(a.band).toBe(2);
    expect(a.items.map((i) => i.id)).toContain("combined");
    expect(a.level).toBe(2);
  });

  it("orders by urgency, then by XAI contribution, and computes the gain of reaching a target", () => {
    const a = advise(X({ sbp: 150, dbp: 95, tc: 250, dm: 1, weight: 85 }));
    const order = a.items.map((i) => [i.level, i.shap] as const);
    for (let k = 1; k < order.length; k++) expect(order[k - 1][0] > order[k][0] || (order[k - 1][0] === order[k][0] && order[k - 1][1] >= order[k][1])).toBe(true);
    const bp = a.items.find((i) => i.factor === "sbp")!;
    expect(bp.target).toBe(120);
    expect(bp.gain).toBeCloseTo(0.05 * 30, 10); // exact formula
    const est = advise(X({ sbp: 150, dbp: 95, tc: null })).items.find((i) => i.factor === "sbp")!;
    expect(est.gain).toBeCloseTo(LABFREE.coef.sbp * 30, 10); // lab-free model
  });
});

describe("text", () => {
  for (const lang of ["en", "bn"] as const) {
    it(`every suggestion and level has ${lang} text with balanced ** markers`, () => {
      const t = DICTS[lang];
      for (const id of ITEM_IDS) {
        for (const s of [t.items[id].title, t.items[id].action]) {
          expect(s.length).toBeGreaterThan(0);
          expect((s.match(/\*\*/g) ?? []).length % 2).toBe(0);
        }
      }
      for (const l of [0, 1, 2, 3] as const) expect((t.levels[l].text.match(/\*\*/g) ?? []).length % 2).toBe(0);
    });
  }

  it("every suggestion id can be produced", () => {
    const seen = new Set<ItemId>(parity.cases.flatMap((c) => c.items.map((i) => i[0] as ItemId)));
    expect([...seen].sort()).toEqual([...ITEM_IDS].sort());
  });

  it("formats Bangla digits", () => {
    expect(makeFormat("bn").n(20.54, 2)).toBe("২০.৫৪");
  });
});

describe("parity with the backend", () => {
  it("the browser still gives the cases the server is tested against (backend/tests/parity_cases.json)", () => {
    expect(parity.cases.length).toBeGreaterThanOrEqual(900);
    for (const c of parity.cases) {
      const a = advise(c.x as Inputs);
      expect(a.mode).toBe(c.mode);
      expect(a.score).toBeCloseTo(c.score, 5);
      expect(a.base).toBeCloseTo(c.base, 5);
      expect([a.band, a.level, a.refer]).toEqual([c.band, c.level, c.refer]);
      expect(a.parts.map((p) => p.factor)).toEqual(c.parts.map((p) => p[0]));
      expect(a.items.map((i) => i.id)).toEqual(c.items.map((i) => i[0]));
      expect(a.healthy).toEqual(c.healthy);
    }
  });
});
