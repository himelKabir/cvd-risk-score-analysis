import { useI18n } from "../i18n.ts";
import { Icon } from "./ui.tsx";

/** First page: a heart quote and a "Start calculating" button that opens the calculator. */
export default function LandingPage({ onStart }: { onStart: () => void }) {
  const { t } = useI18n();
  const l = t.landing;

  return (
    <section className="relative isolate flex min-h-[100svh] items-center overflow-hidden bg-linear-to-br from-teal-700 via-cyan-800 to-indigo-900 pb-16 pt-28 text-white">
      <div aria-hidden="true" className="hero-dots absolute inset-0 -z-10 opacity-25" />
      <div aria-hidden="true" className="absolute -left-32 -top-40 -z-10 h-[28rem] w-[28rem] rounded-full bg-teal-400/40 blur-3xl" />
      <div aria-hidden="true" className="absolute -right-24 top-1/4 -z-10 h-[28rem] w-[28rem] rounded-full bg-indigo-500/40 blur-3xl" />
      <div aria-hidden="true" className="absolute -bottom-24 left-1/4 -z-10 h-64 w-[40rem] rounded-full bg-cyan-400/25 blur-3xl" />
      {/* heartbeat line behind the quote */}
      <svg aria-hidden="true" viewBox="0 0 1200 160" preserveAspectRatio="none" className="absolute inset-x-0 top-1/2 -z-10 h-40 w-full -translate-y-1/2 opacity-20">
        <path className="ecg-line" d="M0 80h430l18-34 22 0 20-38 34 150 28-104 18 26h630" fill="none" stroke="white" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
      </svg>

      <div className="mx-auto w-full max-w-4xl px-4 text-center">
        <span className="relative mx-auto grid h-20 w-20 place-items-center rounded-full bg-white/15 ring-1 ring-white/30 backdrop-blur">
          <span aria-hidden="true" className="absolute inset-0 animate-ping rounded-full bg-rose-400/25 motion-reduce:hidden" />
          <Icon name="heartFill" className="heartbeat h-10 w-10 fill-current text-rose-300" />
        </span>
        <p className="mt-6 text-xs font-bold uppercase tracking-[0.2em] text-cyan-200 sm:text-sm">{l.kicker}</p>

        <figure className="mt-6">
          <blockquote className="relative mx-auto max-w-3xl text-[1.9rem] font-extrabold leading-tight tracking-tight sm:text-5xl sm:leading-tight">
            <span aria-hidden="true" className="absolute -left-2 -top-8 select-none font-serif text-8xl leading-none text-white/15 sm:-left-10 sm:-top-10 sm:text-9xl">
              “
            </span>
            {l.quote}
          </blockquote>
          <figcaption className="mx-auto mt-5 max-w-2xl text-base text-cyan-50/85 sm:text-xl">{l.sub}</figcaption>
        </figure>

        <button
          type="button"
          onClick={onStart}
          className="group mt-10 inline-flex items-center gap-3 rounded-2xl bg-white px-7 py-4 text-lg font-bold text-slate-900 shadow-xl shadow-indigo-950/30 transition hover:-translate-y-0.5 hover:shadow-2xl focus:outline-none focus-visible:ring-4 focus-visible:ring-white/50"
        >
          <Icon name="heartFill" className="h-5 w-5 fill-current text-rose-500" />
          {l.start}
          <Icon name="right" className="h-5 w-5 transition group-hover:translate-x-1" />
        </button>
        <p className="mt-4 text-sm text-cyan-100/75">{l.note}</p>

        <div className="mx-auto mt-12 flex max-w-xl items-start gap-3 rounded-2xl bg-white/10 px-5 py-4 text-left ring-1 ring-white/20 backdrop-blur">
          <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-white/15">
            <Icon name="pulse" className="h-5 w-5 text-cyan-200" />
          </span>
          <p className="text-sm text-white/90 sm:text-base">
            {l.fact}
            <span className="mt-1 block text-xs text-cyan-200/80">— {l.factSource}</span>
          </p>
        </div>
      </div>
    </section>
  );
}
