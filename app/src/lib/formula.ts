// The thesis models, as a browser fallback for the backend (backend/scoring.py runs the same models from
// models_bundle.joblib). src/model.json is the notebook's export of the same lab-free OLS (checked by the tests).
//
// * Cholesterol measured -> exact score:  0.2 × BMI + 0.02 × Total Cholesterol + 0.05 × Systolic BP + 2 × Diabetes
// * Cholesterol unknown  -> lab-free OLS estimate from age, sex, weight, height, BMI, SBP, DBP and diabetes,
//                           with a 90 % split-conformal range (score ± q) and a cholesterol-test decision.
//
// No React and no language strings in this file.

import modelJson from "../model.json";
import baselineJson from "../formulaBaseline.json";

/** The formula's four factors (used for the advice and the factor colours). */
export type FactorId = "bmi" | "tc" | "sbp" | "dm";
export const FACTORS: FactorId[] = ["bmi", "tc", "sbp", "dm"];
export const COEF: Record<FactorId, number> = modelJson.formula.coef;
/** Development-set means: the "average person" baseline for the exact formula's SHAP values. */
export const FORMULA_MEAN: Record<FactorId, number> = baselineJson.mean;

/** The lab-free model's features. */
export type FeatureKey = "age" | "sex" | "weight" | "height_cm" | "bmi" | "sbp" | "dbp" | "dm";
export const FEATURES: FeatureKey[] = ["age", "sex", "weight", "height_cm", "bmi", "sbp", "dbp", "dm"];
type FeatureMeta = { key: string; coef: number; mean: number; min: number; max: number };
const META = Object.fromEntries((modelJson.labfree.features as FeatureMeta[]).map((f) => [f.key, f])) as Record<FeatureKey, FeatureMeta>;
export const LABFREE = {
  name: "OLS (lab-free)",
  intercept: modelJson.labfree.intercept,
  coef: Object.fromEntries(FEATURES.map((k) => [k, META[k].coef])) as Record<FeatureKey, number>,
  mean: Object.fromEntries(FEATURES.map((k) => [k, META[k].mean])) as Record<FeatureKey, number>,
  range: Object.fromEntries(FEATURES.map((k) => [k, [META[k].min, META[k].max]])) as Record<FeatureKey, [number, number]>,
  q: modelJson.conformal.q,
  nTrain: modelJson.meta.nTrain,
};

/** Risk groups: tertiles of the development-set score. */
export const CUTS: number[] = modelJson.bands.tertiles;
/** Cholesterol-test decision: can High risk (top tertile) be ruled out without a test? */
export const TRIAGE_CUTS: number[] = modelJson.bands.topTertile;

export type Band = 0 | 1 | 2; // Low, Moderate, High
export const bandOf = (s: number): Band => CUTS.filter((c) => s >= c).length as Band;

export type Inputs = {
  age: number;
  sex: 0 | 1; // 1 = male
  weight: number; // kg
  height: number; // cm
  sbp: number;
  dbp: number;
  dm: 0 | 1;
  tc: number | null; // mg/dL; null = not measured
};

/** BMI rounded to one decimal, half up (same as the backend). */
export const bmiFrom = (weightKg: number, heightCm: number) => Math.floor((weightKg / (heightCm / 100) ** 2) * 10 + 0.5) / 10;
export const bmiOf = (x: Inputs) => bmiFrom(x.weight, x.height);

/** SHAP groups: weight and height are summed into "body". */
export type XaiFactor = "age" | "sex" | "body" | "bmi" | "sbp" | "dbp" | "dm" | "tc";
const GROUP: Record<FeatureKey, XaiFactor> = { age: "age", sex: "sex", weight: "body", height_cm: "body", bmi: "bmi", sbp: "sbp", dbp: "dbp", dm: "dm" };

export type TermKey = FeatureKey | "tc";
export type Term = { key: TermKey; coef: number; value: number; term: number };
export type Contribution = { factor: XaiFactor; value: number };

export type ModelOutput = {
  mode: "exact" | "labfree";
  model: string;
  score: number;
  interval: [number, number] | null;
  refer: boolean | null; // lab-free only: is a cholesterol test needed to decide?
  intercept: number;
  terms: Term[];
  base: number;
  parts: Contribution[]; // exact SHAP values, largest push first; base + sum = score
};

const byValue = (a: Contribution, b: Contribution) => b.value - a.value;

export function row(x: Inputs): Record<FeatureKey, number> {
  return { age: x.age, sex: x.sex, weight: x.weight, height_cm: x.height, bmi: bmiOf(x), sbp: x.sbp, dbp: x.dbp, dm: x.dm };
}

function exact(x: Inputs & { tc: number }): ModelOutput {
  const v: Record<FactorId, number> = { bmi: bmiOf(x), tc: x.tc, sbp: x.sbp, dm: x.dm };
  const terms = FACTORS.map((f) => ({ key: f as TermKey, coef: COEF[f], value: v[f], term: COEF[f] * v[f] }));
  const base = FACTORS.reduce((s, f) => s + COEF[f] * FORMULA_MEAN[f], 0);
  const parts = FACTORS.map((f) => ({ factor: f as XaiFactor, value: COEF[f] * (v[f] - FORMULA_MEAN[f]) })).sort(byValue);
  return { mode: "exact", model: "Recovered formula", score: terms.reduce((s, t) => s + t.term, 0), interval: null, refer: null, intercept: 0, terms, base, parts };
}

function labfree(x: Inputs): ModelOutput {
  const r = row(x);
  const { coef, mean, intercept, q } = LABFREE;
  const terms = FEATURES.map((k) => ({ key: k as TermKey, coef: coef[k], value: r[k], term: coef[k] * r[k] }));
  const score = intercept + terms.reduce((s, t) => s + t.term, 0);
  const base = intercept + FEATURES.reduce((s, k) => s + coef[k] * mean[k], 0);
  const grouped = new Map<XaiFactor, number>();
  for (const k of FEATURES) grouped.set(GROUP[k], (grouped.get(GROUP[k]) ?? 0) + coef[k] * (r[k] - mean[k]));
  const parts = [...grouped].map(([factor, value]) => ({ factor, value })).sort(byValue);
  const [lo, hi] = [score - q, score + q];
  return { mode: "labfree", model: LABFREE.name, score, interval: [lo, hi], refer: TRIAGE_CUTS.some((c) => lo < c && c < hi), intercept, terms, base, parts };
}

export function evaluate(x: Inputs): ModelOutput {
  return x.tc !== null ? exact(x as Inputs & { tc: number }) : labfree(x);
}

export const score = (x: Inputs) => evaluate(x).score;

// ---------------------------------------------------------------------------------------------
// Form
// ---------------------------------------------------------------------------------------------

export type Field = "age" | "sex" | "weight" | "height" | "bmi" | "sbp" | "dbp" | "dm" | "tc";
export type NumKey = "age" | "weight" | "height" | "bmi" | "sbp" | "dbp" | "tc";
export const LIMITS: Record<NumKey, [number, number]> = {
  age: [18, 100],
  weight: [20, 300],
  height: [100, 230],
  bmi: [10, 70],
  sbp: [70, 260],
  dbp: [40, 160],
  tc: [70, 500],
};

/** The lab-free model's training range for each form field. */
export const TRAINING_RANGE: Partial<Record<NumKey, [number, number]>> = {
  age: LABFREE.range.age,
  weight: LABFREE.range.weight,
  height: LABFREE.range.height_cm,
  bmi: LABFREE.range.bmi,
  sbp: LABFREE.range.sbp,
  dbp: LABFREE.range.dbp,
};

export type FormState = {
  age: string;
  sex: "male" | "female" | "";
  weight: string;
  height: string;
  sbp: string;
  dbp: string;
  dm: "yes" | "no" | "";
  tc: string; // optional
};

export const EMPTY_FORM: FormState = { age: "", sex: "", weight: "", height: "", sbp: "", dbp: "", dm: "", tc: "" };

export const EXAMPLES: Record<"healthy" | "moderate" | "high", FormState> = {
  healthy: { age: "35", sex: "female", weight: "60", height: "165", sbp: "114", dbp: "74", dm: "no", tc: "180" },
  moderate: { age: "48", sex: "male", weight: "74", height: "168", sbp: "134", dbp: "86", dm: "no", tc: "" }, // no cholesterol: lab-free estimate
  high: { age: "60", sex: "male", weight: "80", height: "163", sbp: "152", dbp: "95", dm: "yes", tc: "246" },
};

/** "" -> null, unparsable -> NaN. Accepts a comma as the decimal separator. */
export function parseNumber(s: string): number | null {
  const t = s.trim().replace(",", ".");
  if (t === "") return null;
  const v = Number(t);
  return Number.isFinite(v) ? v : NaN;
}

export type ParseResult = {
  inputs: Inputs | null;
  bmi: number | null; // calculated from weight and height
  missing: Field[];
  invalid: Field[]; // filled in but out of range
  bpOrder: boolean; // diastolic is not lower than systolic
  outside: NumKey[]; // outside the lab-free model's training range (matters only without cholesterol)
};

export function parseForm(f: FormState): ParseResult {
  const missing: Field[] = [];
  const invalid: Field[] = [];
  const read = (k: Exclude<NumKey, "bmi">, s: string, optional = false): number | null => {
    const v = parseNumber(s);
    if (v === null) {
      if (!optional) missing.push(k);
      return null;
    }
    const [lo, hi] = LIMITS[k];
    if (Number.isNaN(v) || v < lo || v > hi) {
      invalid.push(k);
      return null;
    }
    return v;
  };

  const age = read("age", f.age);
  const weight = read("weight", f.weight);
  const height = read("height", f.height);
  const sbp = read("sbp", f.sbp);
  const dbp = read("dbp", f.dbp);
  const tc = read("tc", f.tc, true);
  if (f.sex === "") missing.push("sex");
  if (f.dm === "") missing.push("dm");

  let bmi = weight !== null && height !== null ? bmiFrom(weight, height) : null;
  if (bmi !== null && (bmi < LIMITS.bmi[0] || bmi > LIMITS.bmi[1])) {
    invalid.push("bmi");
    bmi = null;
  }
  const bpOrder = sbp !== null && dbp !== null && dbp >= sbp;

  const values: Partial<Record<NumKey, number | null>> = { age, weight, height, bmi, sbp, dbp };
  const outside = (Object.keys(TRAINING_RANGE) as NumKey[]).filter((k) => {
    const v = values[k];
    const [lo, hi] = TRAINING_RANGE[k]!;
    return v !== null && v !== undefined && (v < lo || v > hi);
  });

  const ok = age !== null && weight !== null && height !== null && bmi !== null && sbp !== null && dbp !== null && !bpOrder && f.sex !== "" && f.dm !== "" && !invalid.includes("tc");
  return {
    inputs: ok ? { age: age!, sex: f.sex === "male" ? 1 : 0, weight: weight!, height: height!, sbp: sbp!, dbp: dbp!, dm: f.dm === "yes" ? 1 : 0, tc } : null,
    bmi,
    missing,
    invalid,
    bpOrder,
    outside,
  };
}

// ---------------------------------------------------------------------------------------------
// URL (the suggestions page reads its inputs from the address, so it also works in a new tab)
// ---------------------------------------------------------------------------------------------

export function toQuery(x: Inputs): string {
  const p: Record<string, string> = {
    age: String(x.age), sex: String(x.sex), weight: String(x.weight), height: String(x.height),
    sbp: String(x.sbp), dbp: String(x.dbp), dm: String(x.dm),
  };
  if (x.tc !== null) p.tc = String(x.tc);
  return new URLSearchParams(p).toString();
}

const flag = <T extends string>(v: string | null, one: T, zero: T): T | "" => (v === "1" ? one : v === "0" ? zero : "");

export function fromQuery(q: URLSearchParams): Inputs | null {
  return parseForm({
    age: q.get("age") ?? "",
    sex: flag(q.get("sex"), "male", "female"),
    weight: q.get("weight") ?? "",
    height: q.get("height") ?? "",
    sbp: q.get("sbp") ?? "",
    dbp: q.get("dbp") ?? "",
    dm: flag(q.get("dm"), "yes", "no"),
    tc: q.get("tc") ?? "",
  }).inputs;
}

export const toForm = (x: Inputs): FormState => ({
  age: String(x.age),
  sex: x.sex === 1 ? "male" : "female",
  weight: String(x.weight),
  height: String(x.height),
  sbp: String(x.sbp),
  dbp: String(x.dbp),
  dm: x.dm === 1 ? "yes" : "no",
  tc: x.tc === null ? "" : String(x.tc),
});
