"""The trained models from the thesis (models_bundle.joblib, exported from the Colab notebook).

Two ways to get the CVD Risk Score:

* Cholesterol measured -> exact score from the recovered formula, score = 0.2 BMI + 0.02 TC + 0.05 SBP + 2 DM.
* Cholesterol unknown  -> lab-free estimate from a trained model (OLS by default, or CatBoost) using age, sex,
  weight, height, BMI, systolic BP, diastolic BP and diabetes, with a 90 % split-conformal range (score ± q).
  Triage: if that range crosses the decision cut-point, a cholesterol test is needed to decide; otherwise not.

Explanations are exact SHAP values: linear SHAP for OLS and the formula, TreeSHAP (CatBoost's own) for CatBoost.
"""

from __future__ import annotations

import json
import math
import warnings
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any, Literal

import catboost
import joblib
import pandas as pd
import sklearn
from catboost import Pool

FEATURES: tuple[str, ...] = ("age", "sex", "weight", "height_cm", "bmi", "sbp", "dbp", "dm")
# SHAP values of weight and height are summed into one "body" group (thesis Section 16.7).
GROUP: dict[str, str] = {"age": "age", "sex": "sex", "weight": "body", "height_cm": "body",
                         "bmi": "bmi", "sbp": "sbp", "dbp": "dbp", "dm": "dm"}
FORMULA_FACTORS: tuple[str, ...] = ("bmi", "tc", "sbp", "dm")

# Accepted input ranges (plausible values); identical to the web form (src/lib/formula.ts, LIMITS).
# Values outside the training range are accepted but reported in `extrapolated`.
LIMITS: dict[str, tuple[float, float]] = {
    "age": (18, 100), "weight": (20, 300), "height": (100, 230), "bmi": (10, 70),
    "sbp": (70, 260), "dbp": (40, 160), "tc": (70, 500),
}

ModelKey = Literal["ols", "catboost"]
Mode = Literal["tertiles", "topTertile", "top20"]
# The app asks "can High risk be ruled out without a cholesterol test?": the top-tertile cut-point,
# the same line as the High group. (Hold-out: 53 % referred, 100 % correct groups.)
DEFAULT_MODE: Mode = "topTertile"


def bmi_from(weight: float, height_cm: float) -> float:
    """BMI rounded to one decimal, half up (same as Math.round in the browser)."""
    return math.floor(weight / (height_cm / 100) ** 2 * 10 + 0.5) / 10


@dataclass(frozen=True)
class Bundle:
    raw: dict[str, Any] = field(repr=False)
    formula_mean: dict[str, float]  # SHAP baseline for the exact formula (development-set means)

    @classmethod
    def load(cls, path: str | Path, baseline_path: str | Path) -> "Bundle":
        b = joblib.load(path)
        if b.get("bundle_version") != 1 or tuple(b.get("features", ())) != FEATURES:
            raise ValueError(f"{path}: expected bundle_version 1 with features {FEATURES}.")
        for lib, have in (("scikit-learn", sklearn.__version__), ("catboost", catboost.__version__)):
            if b["versions"].get(lib) != have:
                warnings.warn(f"{path} was saved with {lib} {b['versions'].get(lib)} but {have} is installed.", stacklevel=2)
        mean = json.loads(Path(baseline_path).read_text(encoding="utf-8"))["mean"]
        return cls(raw=b, formula_mean={f: float(mean[f]) for f in FORMULA_FACTORS})

    # ------------------------------------------------------------------ metadata
    @property
    def feature_mean(self) -> dict[str, float]:
        return {m["key"]: float(m["mean"]) for m in self.raw["feature_meta"]}

    @property
    def training_range(self) -> dict[str, tuple[float, float]]:
        return {m["key"]: (float(m["min"]), float(m["max"])) for m in self.raw["feature_meta"]}

    @property
    def coef(self) -> dict[str, float]:
        return {k: float(v) for k, v in self.raw["formula"]["coef"].items()}

    def cuts(self, mode: Mode = "tertiles") -> list[float]:
        return [float(c) for c in self.raw["bands"][mode]]

    def band(self, score: float) -> int:
        """0 = Low, 1 = Moderate, 2 = High (tertiles of the development-set score)."""
        return sum(score >= c for c in self.cuts("tertiles"))

    def model_info(self, key: ModelKey) -> dict[str, Any]:
        m = self.raw["models"][key]
        return {"key": key, "name": m["name"], "q": float(m["q"]), "holdout": self.raw["holdout_report"][key]}

    # ------------------------------------------------------------------ inputs
    @staticmethod
    def row(x: dict[str, float]) -> dict[str, float]:
        """The model's feature row (BMI computed from weight and height)."""
        return {"age": x["age"], "sex": x["sex"], "weight": x["weight"], "height_cm": x["height"],
                "bmi": bmi_from(x["weight"], x["height"]), "sbp": x["sbp"], "dbp": x["dbp"], "dm": x["dm"]}

    def extrapolated(self, x: dict[str, float]) -> list[str]:
        r = self.row(x)
        rng = self.training_range
        return [k for k in ("age", "weight", "height_cm", "bmi", "sbp", "dbp") if not rng[k][0] <= r[k] <= rng[k][1]]

    # ------------------------------------------------------------------ exact formula (cholesterol known)
    def exact(self, x: dict[str, float]) -> dict[str, Any]:
        v = {"bmi": bmi_from(x["weight"], x["height"]), "tc": float(x["tc"]), "sbp": float(x["sbp"]), "dm": float(x["dm"])}
        c = self.coef
        terms = [{"key": f, "coef": c[f], "value": v[f], "term": c[f] * v[f]} for f in FORMULA_FACTORS]
        base = sum(c[f] * self.formula_mean[f] for f in FORMULA_FACTORS)
        parts = [{"factor": f, "value": c[f] * (v[f] - self.formula_mean[f])} for f in FORMULA_FACTORS]
        return {"mode": "exact", "model": {"key": "formula", "name": "Recovered formula"},
                "score": sum(t["term"] for t in terms), "interval": None, "refer": None,
                "intercept": 0.0, "terms": terms, "base": base, "parts": _sorted(parts)}

    # ------------------------------------------------------------------ lab-free model (cholesterol unknown)
    def predict(self, x: dict[str, float], key: ModelKey = "ols") -> float:
        frame = pd.DataFrame([self.row(x)], columns=list(FEATURES))
        return float(self.raw["models"][key]["model"].predict(frame)[0])

    def labfree(self, x: dict[str, float], key: ModelKey = "ols", mode: Mode = DEFAULT_MODE) -> dict[str, Any]:
        m = self.raw["models"][key]
        r = self.row(x)
        p = self.predict(x, key)
        q = float(m["q"])
        lo, hi = p - q, p + q
        cut = self.cuts(mode)
        refer = any(lo < c < hi for c in cut)

        if key == "ols":
            coef = {k: float(v) for k, v in m["coef"].items()}
            mean = self.feature_mean
            intercept = float(m["intercept"])
            terms = [{"key": k, "coef": coef[k], "value": float(r[k]), "term": coef[k] * r[k]} for k in FEATURES]
            base = intercept + sum(coef[k] * mean[k] for k in FEATURES)
            phi = {k: coef[k] * (r[k] - mean[k]) for k in FEATURES}
        else:  # TreeSHAP; the last column is the expected value
            sv = m["model"].get_feature_importance(Pool(pd.DataFrame([r], columns=list(FEATURES))), type="ShapValues")[0]
            intercept, terms, base = 0.0, [], float(sv[-1])
            phi = {k: float(s) for k, s in zip(FEATURES, sv[:-1])}

        grouped: dict[str, float] = {}
        for k, val in phi.items():
            grouped[GROUP[k]] = grouped.get(GROUP[k], 0.0) + val
        parts = [{"factor": g, "value": val} for g, val in grouped.items()]
        return {"mode": "labfree", "model": {"key": key, "name": m["name"]}, "score": p,
                "interval": [lo, hi], "q": q, "triage": {"mode": mode, "cuts": cut}, "refer": refer,
                "intercept": intercept, "terms": terms, "base": base, "parts": _sorted(parts)}

    def score(self, x: dict[str, float], key: ModelKey = "ols") -> float:
        """The score the app shows: exact when cholesterol is known, otherwise the model's estimate."""
        if x.get("tc") is not None:
            return self.exact(x)["score"]
        return self.predict(x, key)


def _sorted(parts: list[dict[str, Any]]) -> list[dict[str, Any]]:
    return sorted(parts, key=lambda p: -p["value"])  # largest push up first (stable, like Array.sort)
