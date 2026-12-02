"""Write the SHAP baseline for the exact formula (used when cholesterol is measured).

    python make_baseline.py "D:\\Download\\CVD Dataset (2).csv"

The bundle stores development-set means for BMI, systolic BP and diabetes, but not for total cholesterol
(the lab-free models don't use it). This script rebuilds the same development split from the raw CSV
(20 % hold-out, stratified by score quintile x sex, seed 42), checks that it reproduces the bundle's means
exactly, and writes the four means to backend/formula_baseline.json and src/formulaBaseline.json.
"""

from __future__ import annotations

import argparse
import json
from pathlib import Path

import joblib
import pandas as pd
from sklearn.model_selection import train_test_split

HERE = Path(__file__).resolve().parent


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("csv", type=Path)
    ap.add_argument("--bundle", type=Path, default=HERE / "models_bundle.joblib")
    args = ap.parse_args()

    raw = pd.read_csv(args.csv)
    raw.columns = [c.strip() for c in raw.columns]
    df = pd.DataFrame({
        "sex": (raw["Sex"].astype(str).str.strip().str.upper() == "M").astype(int),
        "dm": (raw["Diabetes Status"].astype(str).str.strip().str.upper() == "Y").astype(int),
        "bmi": raw["BMI"], "tc": raw["Total Cholesterol (mg/dL)"], "sbp": raw["Systolic BP"],
        "score": raw["CVD Risk Score"],
    })
    lab = df.dropna(subset=["score"])
    strat = pd.qcut(lab["score"], 5, labels=False).astype(str) + "_" + lab["sex"].astype(str)
    dev, _ = train_test_split(lab, test_size=0.20, stratify=strat, random_state=42)
    mean = {k: float(dev[k].dropna().mean()) for k in ("bmi", "tc", "sbp", "dm")}

    bundle_mean = {m["key"]: m["mean"] for m in joblib.load(args.bundle)["feature_meta"]}
    for k in ("bmi", "sbp", "dm"):
        if abs(mean[k] - bundle_mean[k]) > 1e-9:
            raise SystemExit(f"Split mismatch: {k} mean {mean[k]} vs bundle {bundle_mean[k]}")

    out = {
        "source": "Development-set means (same split as models_bundle.joblib; BMI, SBP and diabetes equal the bundle's "
                  "feature means, cholesterol added by backend/make_baseline.py). SHAP baseline for the exact formula.",
        "mean": mean,
    }
    text = json.dumps(out, indent=2) + "\n"
    for p in (HERE / "formula_baseline.json", HERE.parent / "src" / "formulaBaseline.json"):
        p.write_text(text, encoding="utf-8")
        print("wrote", p)
    print("means:", mean)


if __name__ == "__main__":
    main()
