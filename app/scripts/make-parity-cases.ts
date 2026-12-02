// Writes backend/tests/parity_cases.json: what the browser (src/lib/advice.ts, src/lib/formula.ts) gives for a
// reproducible sample of inputs on both sides of every threshold, with and without cholesterol. The backend
// tests (pytest) and the frontend tests (vitest) both check against this file, so the server and the browser
// fallback always agree.
//
//   npx vite-node scripts/make-parity-cases.ts
//
// Run it again only when the rules, the models or the SHAP baselines change on purpose.

import { writeFileSync } from "node:fs";
import { advise } from "../src/lib/advice.ts";
import { EXAMPLES, parseForm, type Inputs } from "../src/lib/formula.ts";

const r6 = (v: number) => Math.round(v * 1e6) / 1e6;

// mulberry32: small seeded random generator, so the sample is the same every time
let seed = 2026;
const rand = () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
const pick = <T,>(xs: readonly T[]): T => xs[Math.floor(rand() * xs.length)];

const grid = {
  age: [25, 30, 46, 60, 79, 85],
  sex: [0, 1] as const,
  // weight, height -> BMI 17.3, 22.8, 23.2, 27.3, 27.7, 32.2, 32.9, 22.0, 26.2, 30.1, 35.9
  body: [[50, 170], [66, 170], [67, 170], [79, 170], [80, 170], [93, 170], [95, 170], [60, 165], [74, 168], [80, 163], [110, 175]],
  sbp: [100, 114, 125, 129, 130, 134, 139, 140, 152, 179, 180, 190],
  dbp: [60, 70, 80, 84, 85, 89, 90, 95, 109, 110],
  dm: [0, 1] as const,
  tc: [null, null, null, null, 150, 180, 199, 200, 239, 240, 280],
};

const people: Inputs[] = [
  ...(["healthy", "moderate", "high"] as const).map((k) => parseForm(EXAMPLES[k]).inputs!),
  // High group without any single doctor-level factor -> "combined"
  { age: 50, sex: 1, weight: 93, height: 170, sbp: 139, dbp: 80, dm: 0, tc: 239 },
  { age: 50, sex: 0, weight: 93, height: 170, sbp: 138, dbp: 84, dm: 0, tc: 235 },
];
const seen = new Set<string>();
while (people.length < 900) {
  const [weight, height] = pick(grid.body);
  const x: Inputs = { age: pick(grid.age), sex: pick(grid.sex), weight, height, sbp: pick(grid.sbp), dbp: pick(grid.dbp), dm: pick(grid.dm), tc: pick(grid.tc) };
  const key = JSON.stringify(x);
  if (x.dbp >= x.sbp || seen.has(key)) continue;
  seen.add(key);
  people.push(x);
}

const cases = people.map((x) => {
  const a = advise(x);
  return JSON.stringify({
    x,
    mode: a.mode,
    score: r6(a.score),
    band: a.band,
    interval: a.interval && a.interval.map(r6),
    refer: a.refer,
    base: r6(a.base),
    parts: a.parts.map((p) => [p.factor, r6(p.value)]),
    level: a.level,
    items: a.items.map((i) => [i.id, r6(i.shap), i.gain === null ? null : r6(i.gain)]),
    healthy: a.healthy,
  });
});

const out = new URL("../backend/tests/parity_cases.json", import.meta.url);
writeFileSync(
  out,
  `{\n"about": "Browser models and rules (src/lib) on ${cases.length} inputs. parts = [factor, SHAP]; items = [id, SHAP, gain]. Made by scripts/make-parity-cases.ts.",\n"cases": [\n${cases.join(",\n")}\n]\n}\n`,
);
console.log(`Wrote ${cases.length} cases to ${out.pathname}`);
