"""Verdict and short suggestions from the model's score and SHAP values.

Python twin of src/lib/advice.ts (the browser fallback). Both are checked against the same cases in
tests/parity_cases.json, so the server and the browser always give the same advice.

Each factor is checked against a published threshold; suggestions are ordered by urgency, then by how much
the factor pushes the score up (its SHAP value). Without a cholesterol value, a "get a cholesterol test" item
appears when the model's 90 % range crosses the High-risk line (conformal triage).
"""

from __future__ import annotations

from typing import Any

from scoring import DEFAULT_MODE, Bundle, ModelKey, Mode, bmi_from

TARGET: dict[str, float] = {"sbp": 120.0, "tc": 180.0, "bmi": 22.9}

SOURCES: dict[str, str] = {
    "sbp": "ISH 2020",
    "tc": "NCEP ATP III",
    "dm": "ADA 2025",
    "bmi": "WHO 2004 (Asian BMI)",
    "score": "CAIR-CVD-2025 formula",
    "triage": "Conformal triage (CAIR-CVD-2025)",
}


def advise(bundle: Bundle, x: dict[str, Any], key: ModelKey = "ols", mode: Mode = DEFAULT_MODE) -> dict[str, Any]:
    exact = x.get("tc") is not None
    r = bundle.exact(x) if exact else bundle.labfree(x, key, mode)
    score, base = r["score"], r["base"]
    band = bundle.band(score)
    phi = {p["factor"]: p["value"] for p in r["parts"]}
    bmi = bmi_from(x["weight"], x["height"])
    value = {"bmi": bmi, "tc": x.get("tc"), "sbp": x["sbp"]}
    items: list[dict[str, Any]] = []

    def gain_for(factor: str) -> tuple[float | None, float | None]:
        """Score points saved by reaching the healthy target (same model, everything else unchanged)."""
        target = TARGET.get(factor)
        if target is None or value[factor] is None or value[factor] <= target:
            return None, None
        y = dict(x)
        if factor == "bmi":
            y["weight"] = target * (x["height"] / 100) ** 2  # losing weight lowers BMI
        else:
            y[factor] = target
        gain = score - bundle.score(y, key)
        return (target, gain) if gain > 0 else (None, None)

    def add(item_id: str, factor: str, level: int, shap: float) -> None:
        target, gain = gain_for(factor)
        items.append({"id": item_id, "factor": factor, "level": level, "shap": shap, "target": target, "gain": gain})

    # Blood pressure (ISH 2020): systolic and/or diastolic
    sbp, dbp = x["sbp"], x["dbp"]
    bp_shap = phi["sbp"] + phi.get("dbp", 0.0)
    if sbp >= 180 or dbp >= 110:
        add("sbpSevere", "sbp", 3, bp_shap)
    elif sbp >= 140 or dbp >= 90:
        add("sbpHigh", "sbp", 2, bp_shap)
    elif sbp >= 130 or dbp >= 85:
        add("sbpRaised", "sbp", 1, bp_shap)

    # Total cholesterol (NCEP ATP III), or a test when it is unknown and the range crosses the High-risk line
    if exact:
        if x["tc"] >= 240:
            add("tcHigh", "tc", 2, phi["tc"])
        elif x["tc"] >= 200:
            add("tcBorderline", "tc", 1, phi["tc"])
    elif r["refer"]:
        items.append({"id": "tcTest", "factor": "tc", "level": 1, "shap": 0.0, "target": None, "gain": None})

    # Diabetes needs regular medical follow-up (ADA)
    if x["dm"] == 1:
        add("dm", "dm", 2, phi["dm"])

    # BMI, Asian cut-offs (WHO 2004)
    if bmi >= 32.5:
        add("bmiObeseHigh", "bmi", 2, phi["bmi"])
    elif bmi >= 27.5:
        add("bmiObese", "bmi", 1, phi["bmi"])
    elif bmi >= 23:
        add("bmiOver", "bmi", 1, phi["bmi"])
    elif bmi < 18.5:
        add("bmiUnder", "bmi", 1, phi["bmi"])

    # A high combined score without any single doctor-level factor still deserves a check-up.
    if band == 2 and not any(i["level"] >= 2 for i in items):
        items.append({"id": "combined", "factor": "score", "level": 2, "shap": score - base, "target": None, "gain": None})

    items.sort(key=lambda i: (-i["level"], -i["shap"]))  # stable, like Array.prototype.sort
    flagged = {i["factor"] for i in items}
    healthy = [f for f in ("bmi", "tc", "sbp", "dm") if f not in flagged and (f != "tc" or exact)]
    level = max((i["level"] for i in items if i["id"] != "tcTest"), default=0)  # a test is not a verdict

    return {
        **r,
        "inputs": {**x, "bmi": bmi},
        "band": band,
        "level": level,
        "items": items,
        "healthy": healthy,
        "extrapolated": [] if exact else bundle.extrapolated(x),
    }
