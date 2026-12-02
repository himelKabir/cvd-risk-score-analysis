import type { Dispatch, SetStateAction } from "react";
import { useI18n } from "../i18n.ts";
import { useResult, useServerStatus, type Result } from "../lib/api.ts";
import {
  CUTS,
  EMPTY_FORM,
  EXAMPLES,
  FACTORS,
  LIMITS,
  parseForm,
  TRAINING_RANGE,
  TRIAGE_CUTS,
  type FactorId,
  type FormState,
  type Inputs,
  type NumKey,
  type Term,
  type TermKey,
} from "../lib/formula.ts";
import Gauge from "./Gauge.tsx";
import { BAND_COLOR, BAND_STYLE, Body, Card, CardHeader, Choice, FACTOR_STYLE, FieldLabel, Hero, Icon, NumField, type IconName } from "./ui.tsx";

type Props = {
  form: FormState;
  setForm: Dispatch<SetStateAction<FormState>>;
  onSuggest: (x: Inputs) => void;
};

/** Small pill: is the score coming from the backend model or from the browser? */
function SourcePill() {
  const { t } = useI18n();
  const st = useServerStatus();
  if (st.state === "checking") return null;
  const online = st.state === "online";
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold ring-1 ring-inset ${
        online ? "bg-emerald-50 text-emerald-700 ring-emerald-200" : "bg-slate-50 text-slate-500 ring-slate-200"
      }`}
    >
      <span className={`h-1.5 w-1.5 rounded-full ${online ? "animate-pulse bg-emerald-500" : "bg-slate-400"}`} aria-hidden="true" />
      {online ? t.server.pillOnline : t.server.pillOffline}
    </span>
  );
}

/** Each term's share of the exact score, as one stacked bar (2px gaps between segments). */
function ContributionBar({ terms }: { terms: Term[] | null }) {
  const { t, fmt } = useI18n();
  const shown = (terms ?? []).filter((x) => x.term > 0);
  const sum = shown.reduce((a, x) => a + x.term, 0);
  if (sum <= 0) return <div className="mt-3 h-3 rounded-full bg-slate-200/80" />;
  return (
    <div className="mt-3 flex h-3 gap-[2px] overflow-hidden rounded-full" role="img" aria-label={shown.map((x) => `${t.terms[x.key]} ${fmt.n((x.term / sum) * 100)}%`).join(", ")}>
      {shown.map((x) => (
        <div
          key={x.key}
          title={`${t.terms[x.key]}: ${fmt.n(x.term, 2)} (${fmt.n((x.term / sum) * 100)}%)`}
          className="h-full transition-[flex-grow] duration-500"
          style={{ flexGrow: x.term, flexBasis: 0, background: FACTOR_STYLE[x.key as FactorId].color }}
        />
      ))}
    </div>
  );
}

/** Cholesterol-test decision for a lab-free estimate (conformal triage against the High-risk line). */
function TriageNote({ r }: { r: Result }) {
  const { t } = useI18n();
  const [lo] = r.interval!;
  const kind = r.refer ? "test" : lo >= TRIAGE_CUTS[0] ? "high" : "no";
  const st = {
    test: { box: "bg-amber-50 text-amber-900 ring-amber-200", icon: "flask" as IconName, text: t.score.triageTest },
    high: { box: "bg-red-50 text-red-800 ring-red-200", icon: "alert" as IconName, text: t.score.triageHigh },
    no: { box: "bg-emerald-50 text-emerald-800 ring-emerald-200", icon: "check" as IconName, text: t.score.triageNo },
  }[kind];
  return (
    <p className={`mx-auto mt-3 flex max-w-md items-start gap-2 rounded-xl px-3 py-2 text-left text-sm font-medium ring-1 ring-inset ${st.box}`}>
      <Icon name={st.icon} className="mt-0.5 h-4 w-4 shrink-0" />
      {st.text}
    </p>
  );
}

const DOT: Partial<Record<TermKey, string>> = {
  bmi: FACTOR_STYLE.bmi.color,
  tc: FACTOR_STYLE.tc.color,
  sbp: FACTOR_STYLE.sbp.color,
  dbp: FACTOR_STYLE.sbp.color,
  dm: FACTOR_STYLE.dm.color,
};

export default function CalculatorPage({ form, setForm, onSuggest }: Props) {
  const { t, fmt } = useI18n();
  const c = t.calc;
  const parsed = parseForm(form);
  const x = parsed.inputs;
  const result = useResult(x, 150); // the backend model's answer (browser fallback until it arrives)
  const s = result?.score ?? null;
  const band = result?.band ?? null;
  const labfree = result?.mode === "labfree";
  const noTc = form.tc.trim() === "";

  const set = <K extends keyof FormState>(k: K, v: FormState[K]) => setForm((prev) => ({ ...prev, [k]: v }));
  const num = (v: number) => fmt.loc(String(+v.toFixed(1)));
  const err = (k: Exclude<NumKey, "bmi">) => (parsed.invalid.includes(k) ? t.errors.range(num(LIMITS[k][0]), num(LIMITS[k][1])) : undefined);
  // Outside the training range only matters for the lab-free model, i.e. when cholesterol is blank.
  const warn = (k: NumKey) => (noTc && parsed.outside.includes(k) ? t.errors.outside(num(TRAINING_RANGE[k]![0]), num(TRAINING_RANGE[k]![1])) : undefined);
  const bmiMsg = parsed.invalid.includes("bmi") ? { text: t.errors.bmiRange, cls: "font-medium text-rose-600" } : warn("bmi") ? { text: warn("bmi")!, cls: "font-medium text-amber-700" } : null;

  const signed = (v: number, d: number) => (v < 0 ? `−${fmt.n(-v, d)}` : fmt.n(v, d));
  // Four decimals: the formula shows as 0.2, 0.02, 0.05, 2; the lab-free OLS as 0.2093, −0.0037, …
  const coefText = (v: number) => {
    const r = Math.round(v * 1e4) / 1e4;
    return r < 0 ? `−${fmt.loc(String(-r))}` : fmt.loc(String(r));
  };
  const valueText = (tm: Term) => fmt.n(tm.value, tm.value % 1 ? 1 : 0);
  const terms: Term[] | null = result?.terms ?? null;
  const rowsFallback: Term[] = FACTORS.map((f) => ({ key: f, coef: 0, value: 0, term: 0 }));

  const pills: [IconName, string][] = [
    ["chip", c.pills[0]],
    ["sparkles", c.pills[1]],
    ["shield", c.pills[2]],
  ];
  const examples = [
    ["healthy", c.exHealthy, BAND_COLOR[0]],
    ["moderate", c.exModerate, BAND_COLOR[1]],
    ["high", c.exHigh, BAND_COLOR[2]],
  ] as const;

  return (
    <>
      <Hero>
        <div className="max-w-3xl">
          <h1 className="text-[1.75rem] font-extrabold leading-tight tracking-tight sm:text-4xl">{c.heroTitle}</h1>
          <p className="mt-2 text-base text-cyan-50/85 sm:text-lg">{c.heroText}</p>
          <ul className="mt-5 flex flex-wrap gap-2">
            {pills.map(([icon, text]) => (
              <li key={text} className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1.5 text-xs font-semibold ring-1 ring-white/20 backdrop-blur sm:text-sm">
                <Icon name={icon} className="h-4 w-4 text-cyan-200" />
                {text}
              </li>
            ))}
          </ul>
        </div>
      </Hero>

      <Body>
        <div className="grid gap-6 lg:grid-cols-2 lg:items-stretch">
          {/* ---------------- Inputs ---------------- */}
          <Card>
            <CardHeader
              icon="clipboard"
              tone="teal"
              title={c.title}
              subtitle={c.subtitle}
              right={
                <button
                  type="button"
                  onClick={() => setForm(EMPTY_FORM)}
                  className="inline-flex items-center gap-1.5 rounded-xl px-2.5 py-1.5 text-sm font-medium text-slate-500 transition hover:bg-slate-100 hover:text-slate-800"
                >
                  <Icon name="refresh" className="h-4 w-4" />
                  {c.reset}
                </button>
              }
            />

            <div className="mt-5 flex flex-wrap items-center gap-2 text-sm">
              <span className="text-slate-500">{c.examples}:</span>
              {examples.map(([id, label, color]) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setForm({ ...EXAMPLES[id] })}
                  className="inline-flex items-center gap-1.5 rounded-full bg-white px-3 py-1 font-medium text-slate-700 shadow-sm ring-1 ring-slate-200 transition hover:-translate-y-px hover:text-slate-900 hover:ring-slate-300"
                >
                  <span className="h-2 w-2 rounded-full" style={{ background: color }} aria-hidden="true" />
                  {label}
                </button>
              ))}
            </div>

            <div className="mt-6 space-y-5">
              <div className="grid gap-4 sm:grid-cols-2">
                <NumField id="f-age" icon="calendar" label={c.age} unit={c.years} value={form.age} onChange={(v) => set("age", v)} error={err("age")} warn={warn("age")} />
                <Choice
                  label={c.sex}
                  icon="user"
                  value={form.sex}
                  onChange={(v) => set("sex", v)}
                  options={[
                    ["male", c.male],
                    ["female", c.female],
                  ]}
                />
              </div>

              <div className={`rounded-2xl p-4 ring-1 ${FACTOR_STYLE.bmi.soft}`}>
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                  <div className="min-w-[5.5rem] flex-1">
                    <FieldLabel factor="bmi" label={c.bmi} />
                  </div>
                  <span className="inline-flex shrink-0 items-baseline gap-2 rounded-xl bg-white px-3 py-1 text-sm text-slate-600 shadow-sm ring-1 ring-violet-100">
                    {c.calculated}:
                    <strong className="text-lg tabular-nums text-violet-700">{parsed.bmi !== null ? fmt.n(parsed.bmi, 1) : "—"}</strong>
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <NumField id="f-weight" plain label={c.weight} unit="kg" value={form.weight} onChange={(v) => set("weight", v)} error={err("weight")} warn={warn("weight")} />
                  <NumField id="f-height" plain label={c.height} unit="cm" value={form.height} onChange={(v) => set("height", v)} error={err("height")} warn={warn("height")} />
                </div>
                {bmiMsg && <p className={`mt-1.5 text-xs ${bmiMsg.cls}`}>{bmiMsg.text}</p>}
              </div>

              <div className={`rounded-2xl p-4 ring-1 ${FACTOR_STYLE.sbp.soft}`}>
                <FieldLabel factor="sbp" label={c.bp} />
                <div className="mt-3 grid grid-cols-2 gap-3">
                  <NumField id="f-sbp" plain label={c.sbp} unit="mmHg" value={form.sbp} onChange={(v) => set("sbp", v)} error={err("sbp")} warn={warn("sbp")} />
                  <NumField id="f-dbp" plain label={c.dbp} unit="mmHg" value={form.dbp} onChange={(v) => set("dbp", v)} error={err("dbp")} warn={warn("dbp")} />
                </div>
                <p className={`mt-1.5 text-xs ${parsed.bpOrder ? "font-medium text-rose-600" : "text-slate-500"}`}>{parsed.bpOrder ? t.errors.bpOrder : c.bpHint}</p>
              </div>

              <Choice
                factor="dm"
                label={c.dm}
                value={form.dm}
                onChange={(v) => set("dm", v)}
                options={[
                  ["yes", c.yes],
                  ["no", c.no],
                ]}
              />

              <NumField id="f-tc" factor="tc" label={c.tc} badge={c.optional} hint={c.tcHint} unit="mg/dL" value={form.tc} onChange={(v) => set("tc", v)} error={err("tc")} />
            </div>
          </Card>

          {/* ---------------- Score ---------------- */}
          <Card className="flex flex-col">
            <CardHeader icon="gauge" tone="indigo" title={t.score.title} right={<SourcePill />} />

            <div className="mt-5">
              <Gauge value={s} range={labfree ? result!.interval : null} />
            </div>

            <div className="mt-2 text-center" aria-live="polite">
              {result && band !== null ? (
                <>
                  <span className={`inline-flex items-center gap-2 rounded-full px-4 py-1.5 text-base font-bold ${BAND_STYLE[band]}`}>
                    <span className="h-2.5 w-2.5 rounded-full" style={{ background: BAND_COLOR[band] }} aria-hidden="true" />
                    {t.score.bands[band]}
                  </span>
                  <p className="mt-2 text-xs font-medium text-slate-600">
                    {labfree ? `${t.score.estimate} · ${t.score.range(fmt.n(result.interval![0], 2), fmt.n(result.interval![1], 2))}` : t.score.exact}
                  </p>
                  <p className="mt-0.5 text-xs text-slate-500">{t.score.bandSub}</p>
                  {labfree && <TriageNote r={result} />}
                </>
              ) : (
                <p className="text-sm text-slate-500">{t.score.empty}</p>
              )}
            </div>

            <div className="mt-4 flex flex-wrap justify-center gap-x-4 gap-y-1 text-xs text-slate-500">
              {[0, 1, 2].map((i) => (
                <span key={i} className="flex items-center gap-1.5 whitespace-nowrap">
                  <span className="h-2.5 w-2.5 rounded-full" style={{ background: BAND_COLOR[i] }} />
                  <span className="font-medium text-slate-600">{t.score.bandsShort[i]}</span>
                  <span className="tabular-nums text-slate-400">
                    {i === 0 ? `< ${fmt.n(CUTS[0], 1)}` : i === 1 ? `${fmt.n(CUTS[0], 1)}–${fmt.n(CUTS[1], 1)}` : `≥ ${fmt.n(CUTS[1], 1)}`}
                  </span>
                </span>
              ))}
            </div>

            <div className="mt-6 rounded-2xl bg-slate-50 p-4 ring-1 ring-slate-100">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500">{labfree ? t.score.formulaEst : t.score.formula}</h3>
                {result && <span className="rounded-full bg-white px-2 py-0.5 text-[11px] font-semibold text-slate-500 ring-1 ring-slate-200">{result.model}</span>}
              </div>
              {!labfree && <ContributionBar terms={terms} />}
              <table className="mt-3 w-full text-sm">
                <tbody>
                  {(terms ?? rowsFallback).map((tm) => (
                    <tr key={tm.key} className="border-b border-slate-200/70">
                      <td className="py-1.5 text-slate-700">
                        <span className="flex items-center gap-2">
                          <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: DOT[tm.key] ?? "#cbd5e1" }} aria-hidden="true" />
                          {t.terms[tm.key]}
                        </span>
                      </td>
                      <td className="whitespace-nowrap py-1.5 pl-2 text-right tabular-nums text-slate-500">{terms ? `${coefText(tm.coef)} × ${valueText(tm)}` : "—"}</td>
                      <td className="w-16 whitespace-nowrap py-1.5 pl-2 text-right font-semibold tabular-nums text-slate-800">{terms ? signed(tm.term, 2) : "—"}</td>
                    </tr>
                  ))}
                  {labfree && (
                    <tr className="border-b border-slate-200/70">
                      <td className="py-1.5 text-slate-700" colSpan={2}>
                        <span className="flex items-center gap-2">
                          <span className="h-2.5 w-2.5 shrink-0 rounded-full bg-slate-300" aria-hidden="true" />
                          {t.score.constant}
                        </span>
                      </td>
                      <td className="w-16 py-1.5 text-right font-semibold tabular-nums text-slate-800">{signed(result!.intercept, 2)}</td>
                    </tr>
                  )}
                  <tr>
                    <td className="pt-2.5 font-bold text-slate-900" colSpan={2}>
                      {t.score.total}
                    </td>
                    <td className="pt-2.5 text-right text-base font-extrabold tabular-nums text-slate-900">{s !== null ? fmt.n(s, 2) : "—"}</td>
                  </tr>
                </tbody>
              </table>
            </div>

            <div className="mt-auto pt-6">
              <button
                type="button"
                disabled={!x}
                onClick={() => x && onSuggest(x)}
                className="group flex w-full items-center justify-center gap-2 rounded-2xl bg-linear-to-r from-teal-600 via-cyan-600 to-indigo-600 px-5 py-4 text-lg font-semibold text-white shadow-lg shadow-cyan-700/25 transition hover:-translate-y-0.5 hover:shadow-xl hover:shadow-cyan-700/30 focus:outline-none focus-visible:ring-4 focus-visible:ring-cyan-500/30 disabled:translate-y-0 disabled:cursor-not-allowed disabled:bg-none disabled:bg-slate-200 disabled:text-slate-400 disabled:shadow-none"
              >
                <Icon name="sparkles" className="h-5 w-5" />
                {t.score.button}
                <Icon name="right" className="h-5 w-5 transition group-hover:translate-x-0.5 group-disabled:translate-x-0" />
              </button>
              {!x && <p className="mt-2 text-center text-xs text-slate-400">{t.score.buttonHint}</p>}
            </div>
          </Card>
        </div>
      </Body>
    </>
  );
}
