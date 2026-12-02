import { useI18n } from "../i18n.ts";
import { SOURCES, type Advice, type Item } from "../lib/advice.ts";
import { useResult } from "../lib/api.ts";
import { bmiOf, type Inputs, type XaiFactor } from "../lib/formula.ts";
import { BAND_COLOR, BAND_STYLE, Body, Card, CardHeader, FactorTile, Hero, Icon, LEVEL_STYLE, Rich } from "./ui.tsx";

function useValueText() {
  const { t, fmt } = useI18n();
  const n = (v: number) => fmt.n(v, v % 1 ? 1 : 0);
  return (f: XaiFactor, x: Inputs, bp = false) => {
    switch (f) {
      case "age":
        return `${n(x.age)} ${t.calc.years}`;
      case "sex":
        return x.sex === 1 ? t.calc.male : t.calc.female;
      case "body":
        return `${n(x.weight)} kg · ${n(x.height)} cm`;
      case "bmi":
        return fmt.n(bmiOf(x), 1);
      case "sbp":
        return bp ? `${n(x.sbp)}/${n(x.dbp)} mmHg` : `${n(x.sbp)} mmHg`;
      case "dbp":
        return `${n(x.dbp)} mmHg`;
      case "dm":
        return x.dm === 1 ? t.calc.yes : t.calc.no;
      case "tc":
        return x.tc === null ? "—" : `${n(x.tc)} mg/dL`;
    }
  };
}

function Verdict({ a }: { a: Advice }) {
  const { t } = useI18n();
  const st = LEVEL_STYLE[a.level];
  const reasons = a.items.filter((i) => i.level === a.level && i.id !== "tcTest");
  return (
    <section className={`relative overflow-hidden rounded-3xl bg-linear-to-br p-6 shadow-xl shadow-slate-900/[0.06] ring-1 sm:p-8 ${st.card}`}>
      <div className="flex flex-col gap-5 sm:flex-row sm:items-start">
        <span className={`grid h-16 w-16 shrink-0 place-items-center rounded-2xl bg-linear-to-br text-white shadow-lg ${st.icon}`}>
          <Icon name={st.iconName} className="h-8 w-8" />
        </span>
        <div className="min-w-0">
          <div className="text-xs font-bold uppercase tracking-widest text-slate-500">{t.sugg.kicker}</div>
          <h2 className={`mt-1 text-2xl font-extrabold tracking-tight sm:text-3xl ${st.title}`}>{t.levels[a.level].title}</h2>
          <p className="mt-2 text-base text-slate-700 sm:text-lg">
            <Rich text={t.levels[a.level].text} />
          </p>
          {reasons.length > 0 && (
            <div className="mt-4 flex flex-wrap items-center gap-2 text-sm">
              <span className="text-slate-500">{t.sugg.mainly}:</span>
              {reasons.map((r) => (
                <span key={r.id} className={`rounded-full px-3 py-1 font-semibold ${st.chip}`}>
                  {t.items[r.id].title}
                </span>
              ))}
            </div>
          )}
          {a.level >= 2 && (
            <p
              className={`mt-5 inline-flex items-start gap-2 rounded-xl px-3.5 py-2.5 text-sm ${
                a.level === 3 ? "bg-red-600 font-semibold text-white shadow-lg shadow-red-600/25" : "bg-white/80 text-slate-700 ring-1 ring-slate-200"
              }`}
            >
              <Icon name="alert" className={`mt-px h-4 w-4 shrink-0 ${a.level === 3 ? "text-white" : "text-red-600"}`} />
              {t.sugg.emergency}
            </p>
          )}
        </div>
      </div>
    </section>
  );
}

function Todo({ a }: { a: Advice }) {
  const { t, fmt } = useI18n();
  const valueText = useValueText();
  const chip = (i: Item): string | null => {
    if (i.factor === "score") return fmt.n(a.score, 2);
    if (i.factor === "dm" || i.id === "tcTest") return null;
    return `${i.factor === "bmi" ? `${t.factors.bmi} ` : ""}${valueText(i.factor, a.inputs, true)}`;
  };
  const target = (i: Item) => (i.factor === "bmi" ? `${t.factors.bmi} ${fmt.n(i.target!, 1)}` : i.factor === "sbp" ? `${fmt.n(i.target!)} mmHg` : `${fmt.n(i.target!)} mg/dL`);
  const sources = [...new Set(a.items.map((i) => (i.id === "tcTest" ? SOURCES.triage : SOURCES[i.factor])))];

  return (
    <Card>
      <CardHeader icon="list" tone="emerald" title={t.sugg.todoTitle} />
      {a.items.length > 0 && (
        <ul className="mt-5 space-y-3">
          {a.items.map((i) => {
            const v = chip(i);
            return (
              <li key={i.id} className="rounded-2xl bg-white p-4 ring-1 ring-slate-200 transition hover:shadow-md hover:shadow-slate-900/5 hover:ring-slate-300">
                <div className="flex gap-3">
                  {i.factor === "score" ? (
                    <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-indigo-100 text-indigo-700">
                      <Icon name="gauge" className="h-5 w-5" />
                    </span>
                  ) : (
                    <FactorTile factor={i.factor} />
                  )}
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                      <h3 className="font-semibold text-slate-900">{t.items[i.id].title}</h3>
                      {v && <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs font-semibold tabular-nums text-slate-700">{v}</span>}
                      <span
                        className={`ml-auto rounded-full px-2 py-0.5 text-[11px] font-bold uppercase tracking-wide ring-1 ring-inset ${
                          i.id === "tcTest" ? "bg-sky-50 text-sky-700 ring-sky-200" : LEVEL_STYLE[i.level].tag
                        }`}
                      >
                        {i.id === "tcTest" ? t.sugg.testTag : t.levelTag[i.level]}
                      </span>
                    </div>
                    <p className="mt-1 text-sm leading-relaxed text-slate-600">
                      <Rich text={t.items[i.id].action} />
                    </p>
                    {(i.gain !== null || (i.shap > 0.005 && i.factor !== "score")) && (
                      <div className="mt-2.5 flex flex-wrap items-center gap-x-3 gap-y-1.5">
                        {i.gain !== null && i.target !== null && (
                          <span className="inline-flex items-center gap-1 rounded-lg bg-blue-50 px-2 py-1 text-xs font-semibold text-blue-800 ring-1 ring-inset ring-blue-100">
                            <Icon name="down" className="h-3.5 w-3.5" />
                            {t.sugg.gain(target(i), fmt.n(i.gain, 2))}
                          </span>
                        )}
                        {i.shap > 0.005 && i.factor !== "score" && (
                          <span className="text-xs tabular-nums text-slate-400">{t.sugg.adds(`+${fmt.n(i.shap, 2)}`)}</span>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      )}
      {a.healthy.length > 0 && (
        <div className="mt-5">
          <div className="flex items-center gap-1.5 text-sm font-semibold text-emerald-700">
            <Icon name="check" className="h-4 w-4" />
            {t.sugg.healthy}
          </div>
          <div className="mt-2 grid grid-cols-[repeat(auto-fill,minmax(11rem,1fr))] gap-2">
            {a.healthy.map((f) => (
              <div key={f} className="flex items-center gap-2.5 rounded-xl bg-emerald-50/70 p-2.5 ring-1 ring-inset ring-emerald-100">
                <FactorTile factor={f} size="sm" />
                <div className="min-w-0">
                  <div className="text-sm font-medium text-slate-800">{t.healthyLabels[f]}</div>
                  {f !== "dm" && <div className="text-xs tabular-nums text-slate-500">{valueText(f, a.inputs, true)}</div>}
                </div>
                <Icon name="check" className="ml-auto h-4 w-4 shrink-0 text-emerald-600" />
              </div>
            ))}
          </div>
        </div>
      )}
      {sources.length > 0 && (
        <p className="mt-4 text-xs text-slate-400">
          {t.sugg.basedOn}: {sources.join(" · ")}
        </p>
      )}
    </Card>
  );
}

function Xai({ a }: { a: Advice }) {
  const { t, fmt } = useI18n();
  const valueText = useValueText();
  const max = Math.max(0.5, ...a.parts.map((p) => Math.abs(p.value)));
  const biggest = a.parts[0].value > 0.005 ? a.parts[0].factor : null;

  return (
    <Card>
      <CardHeader icon="sparkles" tone="indigo" title={t.sugg.xaiTitle} subtitle={t.sugg.xaiSub(fmt.n(a.base, 2))} />

      <div className="mt-6 space-y-5">
        {a.parts.map((p) => {
          const up = p.value >= 0;
          const w = (Math.abs(p.value) / max) * 50;
          const signed = `${up ? "+" : "−"}${fmt.n(Math.abs(p.value), 2)}`;
          return (
            <div key={p.factor}>
              <div className="flex items-baseline justify-between gap-2 text-sm">
                <span className="text-slate-700">
                  <span className="font-semibold text-slate-900">{t.factors[p.factor]}</span>{" "}
                  <span className="text-slate-400">· {valueText(p.factor, a.inputs)}</span>
                  {biggest === p.factor && (
                    <span className="ml-2 inline-block whitespace-nowrap rounded-full bg-orange-100 px-2 py-0.5 text-xs font-semibold text-orange-800">{t.sugg.biggest}</span>
                  )}
                </span>
                <span className="font-bold tabular-nums text-slate-900">{signed}</span>
              </div>
              <div className="relative mt-2 h-3 rounded-full bg-slate-100" title={`${t.factors[p.factor]}: ${signed}`}>
                <div className="absolute -inset-y-1 left-1/2 w-px bg-slate-300" />
                <div
                  className={`absolute inset-y-0 transition-all duration-500 ${
                    up ? "rounded-r-full bg-linear-to-r from-orange-400 to-orange-600" : "rounded-l-full bg-linear-to-l from-blue-400 to-blue-600"
                  }`}
                  style={{ left: up ? "50%" : `${50 - w}%`, width: `${Math.max(w, 0.8)}%` }}
                />
              </div>
            </div>
          );
        })}
      </div>

      <div className="mt-6 grid grid-cols-[1fr_auto_1fr] items-center gap-3 rounded-2xl bg-slate-50 p-3 ring-1 ring-slate-100">
        <div className="rounded-xl bg-white px-3 py-2 text-center shadow-sm ring-1 ring-slate-200/70">
          <div className="text-xs text-slate-500">{t.sugg.average}</div>
          <div className="text-xl font-bold tabular-nums text-slate-700">{fmt.n(a.base, 2)}</div>
        </div>
        <Icon name="right" className="h-5 w-5 text-slate-400" />
        <div className="rounded-xl bg-white px-3 py-2 text-center" style={{ boxShadow: `0 0 0 2px ${BAND_COLOR[a.band]}, 0 1px 2px rgb(15 23 42 / 0.08)` }}>
          <div className="text-xs text-slate-500">{t.sugg.yours}</div>
          <div className="text-xl font-extrabold tabular-nums text-slate-900">{fmt.n(a.score, 2)}</div>
          {a.interval && <div className="text-[11px] tabular-nums text-slate-500">{t.score.range(fmt.n(a.interval[0], 2), fmt.n(a.interval[1], 2))}</div>}
        </div>
      </div>

      <div className="mt-4 flex gap-4 text-xs text-slate-500">
        <span className="flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full bg-orange-500" /> {t.sugg.raises}
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full bg-blue-600" /> {t.sugg.lowers}
        </span>
      </div>
    </Card>
  );
}

export default function SuggestionsPage({ inputs, onBack }: { inputs: Inputs | null; onBack: () => void }) {
  const { t, fmt } = useI18n();
  const a = useResult(inputs); // the backend model's answer (browser fallback until it arrives)

  const back = (
    <button
      type="button"
      onClick={onBack}
      className="inline-flex items-center gap-2 rounded-xl bg-white/10 px-3 py-2 text-sm font-semibold text-white ring-1 ring-white/20 backdrop-blur transition hover:bg-white/20"
    >
      <Icon name="left" className="h-4 w-4" />
      {t.sugg.back}
    </button>
  );

  if (!a) {
    return (
      <>
        <Hero>{back}</Hero>
        <Body>
          <Card>
            <p className="text-slate-700">{t.sugg.invalid}</p>
          </Card>
        </Body>
      </>
    );
  }

  return (
    <>
      <Hero>
        <div className="flex flex-wrap items-center justify-between gap-3">
          {back}
          <span className="inline-flex items-center gap-2 rounded-xl bg-white/10 py-1.5 pl-3 pr-1.5 text-sm ring-1 ring-white/20 backdrop-blur">
            {t.score.total} <strong className="text-lg tabular-nums">{a.mode === "labfree" ? "≈ " : ""}{fmt.n(a.score, 2)}</strong>
            <span className={`rounded-lg px-2.5 py-1 text-xs font-bold ${BAND_STYLE[a.band]}`}>{t.score.bands[a.band]}</span>
          </span>
        </div>
        <h1 className="mt-6 text-[1.75rem] font-extrabold leading-tight tracking-tight sm:text-4xl">{t.sugg.heroTitle}</h1>
        <p className="mt-2 text-base text-cyan-50/85 sm:text-lg">{t.sugg.heroText}</p>
      </Hero>

      <Body className="space-y-6">
        <Verdict a={a} />
        <div className="grid gap-6 lg:grid-cols-2 lg:items-start">
          <Todo a={a} />
          <Xai a={a} />
        </div>
      </Body>
    </>
  );
}
