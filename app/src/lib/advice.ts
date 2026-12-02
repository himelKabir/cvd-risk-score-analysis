// Turns the inputs and the model's XAI contributions into a verdict and a few short suggestions.
// Each factor is checked against a published threshold; suggestions are ordered by urgency,
// then by how much the factor pushes the score up (its SHAP value). Without a cholesterol value, a
// "get a cholesterol test" item appears when the model's 90 % range crosses the High-risk line.
//
// The backend runs the same rules (backend/advice.py); this copy is the browser fallback.
// Both are checked against backend/tests/parity_cases.json.

import { bandOf, bmiOf, evaluate, score, type Band, type FactorId, type Inputs, type ModelOutput } from "./formula.ts";

/** 0 = healthy habits, 1 = change lifestyle, 2 = consult a doctor, 3 = see a doctor today. */
export type Level = 0 | 1 | 2 | 3;

export const ITEM_IDS = [
  "sbpSevere", "sbpHigh", "sbpRaised",
  "tcHigh", "tcBorderline", "tcTest",
  "dm",
  "bmiObeseHigh", "bmiObese", "bmiOver", "bmiUnder",
  "combined",
] as const;
export type ItemId = (typeof ITEM_IDS)[number];

export type Item = {
  id: ItemId;
  factor: FactorId | "score";
  level: Level;
  shap: number; // contribution to the score vs the study average
  target: number | null; // healthy target used for the "if you reach…" line
  gain: number | null; // score points saved by reaching the target
};

export type Advice = ModelOutput & {
  inputs: Inputs;
  band: Band;
  level: Level;
  items: Item[];
  healthy: FactorId[];
};

export const TARGET: Partial<Record<FactorId, number>> = { sbp: 120, tc: 180, bmi: 22.9 };

export const SOURCES: Record<FactorId | "score" | "triage", string> = {
  sbp: "ISH 2020",
  tc: "NCEP ATP III",
  dm: "ADA 2025",
  bmi: "WHO 2004 (Asian BMI)",
  score: "CAIR-CVD-2025 formula",
  triage: "Conformal triage (CAIR-CVD-2025)",
};

export function advise(x: Inputs): Advice {
  const out = evaluate(x);
  const exact = x.tc !== null;
  const s = out.score;
  const band = bandOf(s);
  const phi = Object.fromEntries(out.parts.map((p) => [p.factor, p.value])) as Record<string, number>;
  const bmi = bmiOf(x);
  const value: Partial<Record<FactorId, number | null>> = { bmi, tc: x.tc, sbp: x.sbp };
  const items: Item[] = [];

  /** Score points saved by reaching the healthy target (same model, everything else unchanged). */
  const gainFor = (factor: FactorId): [number | null, number | null] => {
    const target = TARGET[factor];
    const v = value[factor];
    if (target === undefined || v === null || v === undefined || v <= target) return [null, null];
    const y: Inputs = factor === "bmi" ? { ...x, weight: target * (x.height / 100) ** 2 } : { ...x, [factor]: target };
    const gain = s - score(y);
    return gain > 0 ? [target, gain] : [null, null];
  };
  const add = (id: ItemId, factor: FactorId, level: Level, shap: number) => {
    const [target, gain] = gainFor(factor);
    items.push({ id, factor, level, shap, target, gain });
  };

  // Blood pressure (ISH 2020): systolic and/or diastolic
  const bpShap = phi.sbp + (phi.dbp ?? 0);
  if (x.sbp >= 180 || x.dbp >= 110) add("sbpSevere", "sbp", 3, bpShap);
  else if (x.sbp >= 140 || x.dbp >= 90) add("sbpHigh", "sbp", 2, bpShap);
  else if (x.sbp >= 130 || x.dbp >= 85) add("sbpRaised", "sbp", 1, bpShap);

  // Total cholesterol (NCEP ATP III), or a test when it is unknown and the range crosses the High-risk line
  if (exact) {
    if (x.tc! >= 240) add("tcHigh", "tc", 2, phi.tc);
    else if (x.tc! >= 200) add("tcBorderline", "tc", 1, phi.tc);
  } else if (out.refer) {
    items.push({ id: "tcTest", factor: "tc", level: 1, shap: 0, target: null, gain: null });
  }

  // Diabetes needs regular medical follow-up (ADA)
  if (x.dm === 1) add("dm", "dm", 2, phi.dm);

  // BMI, Asian cut-offs (WHO 2004)
  if (bmi >= 32.5) add("bmiObeseHigh", "bmi", 2, phi.bmi);
  else if (bmi >= 27.5) add("bmiObese", "bmi", 1, phi.bmi);
  else if (bmi >= 23) add("bmiOver", "bmi", 1, phi.bmi);
  else if (bmi < 18.5) add("bmiUnder", "bmi", 1, phi.bmi);

  // A high combined score without any single doctor-level factor still deserves a check-up.
  if (band === 2 && !items.some((i) => i.level >= 2)) {
    items.push({ id: "combined", factor: "score", level: 2, shap: s - out.base, target: null, gain: null });
  }

  items.sort((a, b) => b.level - a.level || b.shap - a.shap);
  const flagged = new Set(items.map((i) => i.factor));
  const healthy = (["bmi", "tc", "sbp", "dm"] as FactorId[]).filter((f) => !flagged.has(f) && (f !== "tc" || exact));
  // a cholesterol test is not a verdict
  const level = items.reduce<Level>((m, i) => (i.id !== "tcTest" && i.level > m ? i.level : m), 0);

  return { ...out, inputs: x, band, level, items, healthy };
}
