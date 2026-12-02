import { useI18n } from "../i18n.ts";
import { bandOf, CUTS } from "../lib/formula.ts";
import { BAND_COLOR, BAND_SOFT } from "./ui.tsx";

// Dataset scores lie between about 10.5 and 24.2.
const D0 = 10;
const D1 = 25;
const CX = 130;
const CY = 140;
const R = 100;
const W = 20; // arc thickness
const GAP_DEG = 1.4; // ≈2px surface gap between zones

const clamp = (v: number) => Math.min(D1, Math.max(D0, v));
const frac = (v: number) => (clamp(v) - D0) / (D1 - D0);
const polar = (deg: number, r = R): [number, number] => {
  const a = (Math.PI * (180 - deg)) / 180; // 0° = left end, 180° = right end
  return [CX + r * Math.cos(a), CY - r * Math.sin(a)];
};
const arc = (d1: number, d2: number) => {
  const [x1, y1] = polar(d1);
  const [x2, y2] = polar(d2);
  return `M ${x1.toFixed(2)} ${y1.toFixed(2)} A ${R} ${R} 0 0 1 ${x2.toFixed(2)} ${y2.toFixed(2)}`;
};

/** Arc just outside the zones (radius r), used for the model's 90 % range. */
const outerArc = (d1: number, d2: number, r: number) => {
  const [x1, y1] = polar(d1, r);
  const [x2, y2] = polar(d2, r);
  return `M ${x1.toFixed(2)} ${y1.toFixed(2)} A ${r} ${r} 0 0 1 ${x2.toFixed(2)} ${y2.toFixed(2)}`;
};

/**
 * Semicircle gauge: Low / Moderate / High zones (the active one in full colour), a marker at the score and,
 * for a lab-free estimate, the 90 % range as a thin arc outside the zones.
 */
export default function Gauge({ value, range = null }: { value: number | null; range?: [number, number] | null }) {
  const { t, fmt } = useI18n();
  const edges = [D0, ...CUTS, D1].map((v) => frac(v) * 180);
  const active = value === null ? null : bandOf(value);
  const markerDeg = value === null ? 0 : frac(value) * 180;

  return (
    <svg viewBox="0 0 260 168" className="mx-auto w-full max-w-[19rem]" role="img" aria-label={value === null || active === null ? t.score.empty : `${t.score.total} ${fmt.n(value, 2)}, ${t.score.bands[active]}`}>
      {[0, 1, 2].map((i) => (
        <path
          key={i}
          d={arc(edges[i] + (i > 0 ? GAP_DEG / 2 : 0), edges[i + 1] - (i < 2 ? GAP_DEG / 2 : 0))}
          fill="none"
          stroke={value === null ? "#e2e8f0" : active === i ? BAND_COLOR[i] : BAND_SOFT[i]}
          strokeWidth={W}
          strokeLinecap="butt"
          className="transition-[stroke] duration-500"
        />
      ))}

      {range && value !== null && (
        <path
          d={outerArc(frac(range[0]) * 180, frac(range[1]) * 180, R + W / 2 + 6)}
          fill="none"
          stroke="#475569"
          strokeOpacity={0.55}
          strokeWidth={4}
          strokeLinecap="round"
        >
          <title>{t.score.range(fmt.n(range[0], 2), fmt.n(range[1], 2))}</title>
        </path>
      )}

      {/* cut-point labels just outside the arc */}
      {CUTS.map((c, i) => {
        const [x, y] = polar(edges[i + 1], R + W / 2 + 20); // clear of the marker (radius ≈ 16)
        return (
          <text key={c} x={x} y={y} textAnchor="middle" dominantBaseline="middle" fill="#94a3b8" style={{ fontSize: 10, fontVariantNumeric: "tabular-nums" }}>
            {fmt.n(c, 1)}
          </text>
        );
      })}
      <text x={CX - R} y={CY + 22} textAnchor="middle" fill="#94a3b8" style={{ fontSize: 10 }}>
        {fmt.n(D0)}
      </text>
      <text x={CX + R} y={CY + 22} textAnchor="middle" fill="#94a3b8" style={{ fontSize: 10 }}>
        {fmt.n(D1)}
      </text>

      {/* marker: drawn at the left end and rotated to the score, so it glides when the value changes */}
      {active !== null && (
        <g className="gauge-marker" style={{ transform: `rotate(${markerDeg}deg)`, transformOrigin: `${CX}px ${CY}px` }}>
          <circle cx={CX - R} cy={CY} r={13} fill="#fff" stroke={BAND_COLOR[active]} strokeWidth={5} style={{ filter: "drop-shadow(0 2px 4px rgb(15 23 42 / 0.25))" }} />
        </g>
      )}

      <text x={CX} y={CY - 18} textAnchor="middle" fill="#0f172a" style={{ fontSize: 48, fontWeight: 800, letterSpacing: "-0.02em", fontVariantNumeric: "tabular-nums" }}>
        {value === null ? "—" : fmt.n(value, 2)}
      </text>
      <text x={CX} y={CY + 6} textAnchor="middle" fill="#64748b" style={{ fontSize: 11, fontWeight: 600, letterSpacing: "0.08em" }}>
        {t.score.total.toUpperCase()}
      </text>
    </svg>
  );
}
