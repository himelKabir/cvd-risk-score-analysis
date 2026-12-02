import { useEffect, useMemo, useState } from "react";
import { DICTS, I18nContext, makeFormat, useI18n, type Lang } from "./i18n.ts";
import { EMPTY_FORM, EXAMPLES, fromQuery, toForm, toQuery, type FormState, type Inputs } from "./lib/formula.ts";
import { checkServer, useServerStatus } from "./lib/api.ts";
import CalculatorPage from "./components/CalculatorPage.tsx";
import LandingPage from "./components/LandingPage.tsx";
import SuggestionsPage from "./components/SuggestionsPage.tsx";

// Three pages with hash routes, so they work on any static host:
//   #/                     landing page (quote + "Start calculating")
//   #/calculator           calculator
//   #/suggestions?age=..   suggestions (inputs in the address, so it also opens in a new tab)
type Route = { page: "home" } | { page: "calc" } | { page: "suggestions"; inputs: Inputs | null };

const params = new URLSearchParams(window.location.search);

function readRoute(): Route {
  const h = window.location.hash;
  if (h.startsWith("#/suggestions")) return { page: "suggestions", inputs: fromQuery(new URLSearchParams(h.split("?")[1] ?? "")) };
  if (h.startsWith("#/calculator")) return { page: "calc" };
  if (params.has("example") && (h === "" || h === "#/")) return { page: "calc" }; // demo links open the calculator
  return { page: "home" };
}

/** ?lang=bn|en overrides the remembered language. */
function readLang(): Lang {
  const q = params.get("lang");
  if (q === "bn" || q === "en") return q;
  try {
    return localStorage.getItem("lang") === "bn" ? "bn" : "en";
  } catch {
    return "en";
  }
}

/** Start from the suggestions-page inputs, or ?example=healthy|moderate|high, or empty. */
function initialForm(route: Route): FormState {
  if (route.page === "suggestions" && route.inputs) return toForm(route.inputs);
  const ex = params.get("example");
  if (ex === "healthy" || ex === "moderate" || ex === "high") return { ...EXAMPLES[ex] };
  return EMPTY_FORM;
}

/** One line in the footer: is the score coming from the backend model or from the browser? */
function ServerStatus() {
  const { t, fmt } = useI18n();
  const st = useServerStatus();
  if (st.state === "checking") return null;
  const online = st.state === "online";
  return (
    <p className="flex items-start gap-2 text-xs text-slate-500">
      <span className={`mt-[0.3rem] h-2 w-2 shrink-0 rounded-full ${online ? "bg-emerald-500" : "bg-slate-300"}`} aria-hidden="true" />
      {online ? t.server.online(fmt.n(st.info.nTrain)) : t.server.offline}
    </p>
  );
}

export default function App() {
  const [lang, setLang] = useState<Lang>(readLang);
  const [route, setRoute] = useState<Route>(readRoute);
  const [form, setForm] = useState<FormState>(() => initialForm(readRoute()));
  const i18n = useMemo(() => ({ lang, t: DICTS[lang], fmt: makeFormat(lang) }), [lang]);
  const { t } = i18n;

  useEffect(() => {
    void checkServer();
  }, []);

  useEffect(() => {
    const onHash = () => {
      setRoute(readRoute());
      window.scrollTo({ top: 0 });
    };
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, []);

  useEffect(() => {
    document.documentElement.lang = lang;
    document.title = DICTS[lang].app.docTitle;
    try {
      localStorage.setItem("lang", lang);
    } catch {
      /* storage unavailable: the language just isn't remembered */
    }
  }, [lang]);

  return (
    <I18nContext.Provider value={i18n}>
      <div className="relative flex min-h-screen flex-col overflow-x-clip">
        {/* The header floats over each page's coloured hero band (components/ui.tsx, Hero). */}
        <header className="absolute inset-x-0 top-0 z-10">
          <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-4 sm:py-5">
            <a href="#/" className="flex min-w-0 items-center gap-3">
              <span className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-white/15 text-white shadow-lg shadow-indigo-950/20 ring-1 ring-white/30 backdrop-blur">
                <svg viewBox="0 0 32 32" className="h-7 w-7" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M4 17h6l2-6 4 12 3-8 2 2h7" />
                </svg>
              </span>
              <span className="min-w-0">
                <span className="block truncate text-lg font-bold tracking-tight text-white sm:text-xl">{t.app.title}</span>
                <span className="hidden truncate text-sm text-cyan-100/80 sm:block">{t.app.subtitle}</span>
              </span>
            </a>
            <div className="flex shrink-0 gap-1 rounded-xl bg-white/10 p-1 text-sm font-semibold ring-1 ring-white/20 backdrop-blur" role="group" aria-label="Language">
              {(
                [
                  ["en", "EN"],
                  ["bn", "বাংলা"],
                ] as const
              ).map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setLang(id)}
                  aria-pressed={lang === id}
                  className={`rounded-lg px-3 py-1.5 transition ${lang === id ? "bg-white text-slate-900 shadow-sm" : "text-white/85 hover:bg-white/10 hover:text-white"}`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
        </header>

        <main className={`flex-1 ${route.page === "home" ? "" : "pb-12"}`}>
          {route.page === "home" ? (
            <LandingPage onStart={() => (window.location.hash = "/calculator")} />
          ) : route.page === "calc" ? (
            <CalculatorPage form={form} setForm={setForm} onSuggest={(x) => (window.location.hash = `/suggestions?${toQuery(x)}`)} />
          ) : (
            <SuggestionsPage inputs={route.inputs} onBack={() => (window.location.hash = "/calculator")} />
          )}
        </main>

        <footer className="border-t border-slate-200 bg-white/80 backdrop-blur">
          <div className="mx-auto max-w-6xl space-y-1.5 px-4 py-5">
            <ServerStatus />
            <p className="text-xs leading-relaxed text-slate-500">{t.footer}</p>
          </div>
        </footer>
      </div>
    </I18nContext.Provider>
  );
}
