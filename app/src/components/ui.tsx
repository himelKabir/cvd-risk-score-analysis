import type { ReactNode } from "react";
import type { Level } from "../lib/advice.ts";
import type { FactorId } from "../lib/formula.ts";

// ---------------------------------------------------------------------------------------------
// Colour roles
//   Factors (identity):  violet BMI · pink cholesterol · cyan blood pressure · blue diabetes
//                        (adjacent pairs validated for colour-blind separation and 3:1 contrast)
//   Risk group (status): emerald Low · amber Moderate · red High, always shown with a text label
//   SHAP (direction):    orange raises the score · blue lowers it
// ---------------------------------------------------------------------------------------------

export type IconName = keyof typeof ICON_PATHS;

export const FACTOR_STYLE: Record<FactorId, { color: string; tile: string; soft: string; icon: IconName }> = {
  bmi: { color: "#7c3aed", tile: "bg-violet-100 text-violet-700", soft: "bg-violet-50 ring-violet-100", icon: "scale" },
  tc: { color: "#db2777", tile: "bg-pink-100 text-pink-700", soft: "bg-pink-50 ring-pink-100", icon: "drop" },
  sbp: { color: "#0891b2", tile: "bg-cyan-100 text-cyan-700", soft: "bg-cyan-50 ring-cyan-100", icon: "heart" },
  dm: { color: "#1d4ed8", tile: "bg-blue-100 text-blue-700", soft: "bg-blue-50 ring-blue-100", icon: "meter" },
};

/** Low / Moderate / High. */
export const BAND_COLOR = ["#10b981", "#f59e0b", "#ef4444"] as const;
export const BAND_SOFT = ["#d1fae5", "#fef3c7", "#fee2e2"] as const;
export const BAND_STYLE = [
  "bg-emerald-50 text-emerald-700 ring-1 ring-inset ring-emerald-200",
  "bg-amber-50 text-amber-800 ring-1 ring-inset ring-amber-200",
  "bg-red-50 text-red-700 ring-1 ring-inset ring-red-200",
] as const;

export const LEVEL_STYLE: Record<
  Level,
  { card: string; title: string; icon: string; chip: string; tag: string; iconName: IconName }
> = {
  0: {
    card: "from-emerald-50 via-white to-white ring-emerald-200/70",
    title: "text-emerald-800",
    icon: "from-emerald-400 to-emerald-600 shadow-emerald-600/30",
    chip: "bg-emerald-100 text-emerald-800",
    tag: "bg-emerald-50 text-emerald-700 ring-emerald-200",
    iconName: "check",
  },
  1: {
    card: "from-amber-50 via-white to-white ring-amber-200/70",
    title: "text-amber-800",
    icon: "from-amber-400 to-orange-500 shadow-orange-500/30",
    chip: "bg-amber-100 text-amber-900",
    tag: "bg-amber-50 text-amber-800 ring-amber-200",
    iconName: "leaf",
  },
  2: {
    card: "from-orange-50 via-white to-white ring-orange-200/70",
    title: "text-orange-800",
    icon: "from-orange-500 to-red-500 shadow-red-500/30",
    chip: "bg-orange-100 text-orange-900",
    tag: "bg-orange-50 text-orange-800 ring-orange-200",
    iconName: "doctor",
  },
  3: {
    card: "from-red-50 via-white to-white ring-red-200/70",
    title: "text-red-800",
    icon: "from-red-500 to-rose-700 shadow-rose-700/30",
    chip: "bg-red-100 text-red-800",
    tag: "bg-red-50 text-red-700 ring-red-200",
    iconName: "alert",
  },
};

// ---------------------------------------------------------------------------------------------
// Building blocks
// ---------------------------------------------------------------------------------------------

/**
 * Full-width gradient band at the top of a page (the header floats over it). The page body that follows
 * uses <Body>, which pulls the cards up so they overlap the band by a fixed amount.
 */
export function Hero({ children }: { children: ReactNode }) {
  return (
    <div className="relative isolate overflow-hidden bg-linear-to-br from-teal-700 via-cyan-800 to-indigo-900 pb-32 pt-24 text-white sm:pt-28">
      <div aria-hidden="true" className="hero-dots absolute inset-0 -z-10 opacity-25" />
      <div aria-hidden="true" className="absolute -left-32 -top-40 -z-10 h-96 w-96 rounded-full bg-teal-400/40 blur-3xl" />
      <div aria-hidden="true" className="absolute -right-24 top-0 -z-10 h-96 w-96 rounded-full bg-indigo-500/40 blur-3xl" />
      <div aria-hidden="true" className="absolute -bottom-16 left-1/3 -z-10 h-48 w-[36rem] rounded-full bg-cyan-400/25 blur-3xl" />
      <div className="mx-auto max-w-6xl px-4">{children}</div>
    </div>
  );
}

export function Body({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <div className={`relative mx-auto -mt-24 max-w-6xl px-4 ${className}`}>{children}</div>;
}

export function Card({ children, className = "" }: { children: ReactNode; className?: string }) {
  return (
    <section className={`rounded-3xl bg-white p-5 shadow-xl shadow-slate-900/[0.06] ring-1 ring-slate-900/[0.06] sm:p-7 ${className}`}>
      {children}
    </section>
  );
}

const TONES = {
  teal: "bg-linear-to-br from-teal-500 to-cyan-600 shadow-cyan-600/25",
  indigo: "bg-linear-to-br from-indigo-500 to-violet-600 shadow-indigo-600/25",
  rose: "bg-linear-to-br from-rose-500 to-pink-600 shadow-pink-600/25",
  emerald: "bg-linear-to-br from-emerald-500 to-teal-600 shadow-teal-600/25",
} as const;

export function CardHeader({
  icon,
  tone,
  title,
  subtitle,
  right,
}: {
  icon: IconName;
  tone: keyof typeof TONES;
  title: string;
  subtitle?: ReactNode;
  right?: ReactNode;
}) {
  return (
    <div className="flex items-start gap-3.5">
      <span className={`grid h-11 w-11 shrink-0 place-items-center rounded-2xl text-white shadow-lg ${TONES[tone]}`}>
        <Icon name={icon} className="h-[22px] w-[22px]" />
      </span>
      <div className="min-w-0 flex-1">
        <h2 className="text-lg font-bold tracking-tight text-slate-900 sm:text-xl">{title}</h2>
        {subtitle && <p className="mt-0.5 text-sm text-slate-500">{subtitle}</p>}
      </div>
      {right && <div className="shrink-0">{right}</div>}
    </div>
  );
}

export function FactorTile({ factor, size = "md" }: { factor: FactorId; size?: "sm" | "md" }) {
  const st = FACTOR_STYLE[factor];
  return <Tile icon={st.icon} className={st.tile} size={size} />;
}

/** Small rounded icon square; neutral unless a colour class is given. */
export function Tile({ icon, className = "bg-slate-100 text-slate-600", size = "md" }: { icon: IconName; className?: string; size?: "sm" | "md" }) {
  const box = size === "sm" ? "h-8 w-8 rounded-lg" : "h-9 w-9 rounded-xl";
  return (
    <span className={`grid shrink-0 place-items-center ${box} ${className}`}>
      <Icon name={icon} className={size === "sm" ? "h-4 w-4" : "h-5 w-5"} />
    </span>
  );
}

/** Label row for a field or a group of fields: icon tile, label and an optional badge on the right. */
export function FieldLabel({ htmlFor, factor, icon, label, badge }: { htmlFor?: string; factor?: FactorId; icon?: IconName; label: string; badge?: string }) {
  const content = (
    <>
      {factor ? <FactorTile factor={factor} size="sm" /> : icon ? <Tile icon={icon} size="sm" /> : null}
      <span className="min-w-0 flex-1">{label}</span>
      {badge && <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wide text-slate-500">{badge}</span>}
    </>
  );
  const cls = "flex items-center gap-2.5 text-sm font-semibold text-slate-800";
  return htmlFor ? (
    <label htmlFor={htmlFor} className={cls}>
      {content}
    </label>
  ) : (
    <div className={cls}>{content}</div>
  );
}

/** Renders **key phrases** in bold. */
export function Rich({ text }: { text: string }) {
  const parts = text.split(/\*\*(.+?)\*\*/g);
  return <>{parts.map((p, i) => (i % 2 === 1 ? <strong key={i} className="font-semibold text-slate-900">{p}</strong> : p))}</>;
}

export function NumField({
  id,
  label,
  hint,
  unit,
  value,
  onChange,
  error,
  warn,
  factor,
  icon,
  badge,
  plain = false,
}: {
  id: string;
  label: string;
  hint?: string;
  unit: string;
  value: string;
  onChange: (v: string) => void;
  error?: string;
  warn?: string; // shown in amber when there is no error
  factor?: FactorId;
  icon?: IconName;
  badge?: string;
  plain?: boolean; // small label without an icon (fields inside a group)
}) {
  const msgId = `${id}-msg`;
  const msg = error ?? warn ?? hint;
  return (
    <div className="min-w-0">
      {plain ? (
        <label htmlFor={id} className="block text-xs font-semibold text-slate-600">
          {label}
        </label>
      ) : (
        <FieldLabel htmlFor={id} factor={factor} icon={icon} label={label} badge={badge} />
      )}
      <div
        className={`mt-2 flex items-center gap-2 rounded-2xl bg-slate-50 pr-2 ring-1 ring-inset transition focus-within:bg-white focus-within:ring-2 focus-within:ring-teal-500 ${
          error ? "ring-rose-400" : "ring-slate-200 hover:ring-slate-300"
        }`}
      >
        <input
          id={id}
          inputMode="decimal"
          autoComplete="off"
          placeholder="—"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          aria-invalid={error ? true : undefined}
          aria-describedby={msg ? msgId : undefined}
          className="w-full min-w-0 bg-transparent py-3 pl-4 text-lg font-medium tabular-nums text-slate-900 outline-none placeholder:text-slate-300"
        />
        <span className="shrink-0 rounded-lg bg-white px-2 py-1 text-xs font-semibold text-slate-500 shadow-sm ring-1 ring-slate-200">{unit}</span>
      </div>
      {msg && (
        <p id={msgId} className={`mt-1.5 text-xs ${error ? "font-medium text-rose-600" : warn ? "font-medium text-amber-700" : "text-slate-500"}`}>
          {msg}
        </p>
      )}
    </div>
  );
}

/** Two-option switch (e.g. Yes / No, Male / Female). */
export function Choice<T extends string>({
  label,
  value,
  onChange,
  options,
  factor,
  icon,
}: {
  label: string;
  value: T | "";
  onChange: (v: T) => void;
  options: readonly (readonly [T, string])[];
  factor?: FactorId;
  icon?: IconName;
}) {
  return (
    <fieldset className="min-w-0">
      <legend className="w-full">
        <FieldLabel factor={factor} icon={icon} label={label} />
      </legend>
      <div role="radiogroup" className="mt-2 grid grid-cols-2 gap-1.5 rounded-2xl bg-slate-100 p-1.5">
        {options.map(([id, text]) => (
          <button
            key={id}
            type="button"
            role="radio"
            aria-checked={value === id}
            onClick={() => onChange(id)}
            className={`rounded-xl px-4 py-2.5 text-base font-semibold transition focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-500 ${
              value === id
                ? "bg-linear-to-br from-teal-600 to-cyan-700 text-white shadow-md shadow-cyan-700/20"
                : "text-slate-600 hover:bg-white hover:text-slate-900"
            }`}
          >
            {text}
          </button>
        ))}
      </div>
    </fieldset>
  );
}

const ICON_PATHS = {
  check: "M5 12.5l4.5 4.5L19 7.5",
  leaf: "M5 19c0-8 5-13 14-14 0 9-5 14-13 14M5 19l7-7",
  doctor: "M7 3v6a5 5 0 0010 0V3M12 14v3a4 4 0 008 0v-2M20 13a1.5 1.5 0 100-3 1.5 1.5 0 000 3",
  alert: "M12 4l9 16H3L12 4zM12 10v4M12 17.5v.01",
  right: "M5 12h14M13 6l6 6-6 6",
  left: "M19 12H5M11 6l-6 6 6 6",
  down: "M12 5v14M6 13l6 6 6-6",
  scale: "M5 4h14a1 1 0 011 1v14a1 1 0 01-1 1H5a1 1 0 01-1-1V5a1 1 0 011-1zM8.5 10a3.5 3.5 0 017 0M12 10l1.5-2.2",
  drop: "M12 3.5c-2.8 3.6-6 7-6 10.5a6 6 0 0012 0c0-3.5-3.2-6.9-6-10.5zM9.5 14.5a2.5 2.5 0 002.5 2.5",
  heart: "M12 20s-7-4.35-7-10a4 4 0 017-2.65A4 4 0 0119 10c0 5.65-7 10-7 10zM7.5 12h2.2l1.3-2.5 2 4.5 1.3-2h2.2",
  meter: "M8 3h8a2 2 0 012 2v14a2 2 0 01-2 2H8a2 2 0 01-2-2V5a2 2 0 012-2zM9 6.5h6v4H9zM12 15.5v.01",
  clipboard: "M9 4h6M9 4a1 1 0 00-1 1v1h8V5a1 1 0 00-1-1M8 6H6.5A1.5 1.5 0 005 7.5v12A1.5 1.5 0 006.5 21h11a1.5 1.5 0 001.5-1.5v-12A1.5 1.5 0 0017.5 6H16M9 12h6M9 16h4",
  gauge: "M4 16a8 8 0 0116 0M12 16l3.2-4.6M12 16v.01",
  sparkles: "M12 3l1.8 4.7 4.7 1.8-4.7 1.8L12 16l-1.8-4.7-4.7-1.8 4.7-1.8L12 3zM19 15l.8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8L19 15z",
  calculator: "M7 3h10a2 2 0 012 2v14a2 2 0 01-2 2H7a2 2 0 01-2-2V5a2 2 0 012-2zM8.5 7h7M9 12h.01M12 12h.01M15 12h.01M9 16h.01M12 16h.01M15 16h.01",
  refresh: "M4 12a8 8 0 0113.7-5.6L20 8.5M20 4v4.5h-4.5M20 12a8 8 0 01-13.7 5.6L4 15.5M4 20v-4.5h4.5",
  shield: "M12 3l7 3v5c0 4.5-3 8.3-7 10-4-1.7-7-5.5-7-10V6l7-3zM9 12l2 2 4-4",
  chip: "M7 7h10v10H7zM10 3v4M14 3v4M10 17v4M14 17v4M3 10h4M3 14h4M17 10h4M17 14h4",
  list: "M9 6h11M9 12h11M9 18h11M4.5 6h.01M4.5 12h.01M4.5 18h.01",
  pulse: "M3 12h4l2-5 4 10 2-5h6",
  calendar: "M7 3v3M17 3v3M4 9h16M5 5h14a1 1 0 011 1v13a1 1 0 01-1 1H5a1 1 0 01-1-1V6a1 1 0 011-1z",
  user: "M12 12a4 4 0 100-8 4 4 0 000 8zM5 20a7 7 0 0114 0",
  flask: "M9 3h6M10 3v6l-5 9a2 2 0 001.7 3h10.6a2 2 0 001.7-3l-5-9V3M7.5 15h9",
  heartFill: "M12 21s-8-5-8-11.5A4.5 4.5 0 0112 6a4.5 4.5 0 018 3.5C20 16 12 21 12 21z",
} as const;

export function Icon({ name, className = "h-5 w-5" }: { name: IconName; className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={ICON_PATHS[name]} />
    </svg>
  );
}
