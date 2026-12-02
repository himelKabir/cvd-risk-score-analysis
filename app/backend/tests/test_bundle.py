"""The backend runs the thesis bundle (models_bundle.joblib) correctly."""

import json

import catboost
import pytest
import sklearn

from conftest import APP, BACKEND
from scoring import FEATURES, Bundle, bmi_from

HIGH = {"age": 60, "sex": 1, "weight": 80, "height": 163, "sbp": 152, "dbp": 95, "dm": 1, "tc": 246}
MODERATE = {"age": 48, "sex": 1, "weight": 74, "height": 168, "sbp": 134, "dbp": 86, "dm": 0, "tc": None}


@pytest.fixture(scope="module")
def bundle() -> Bundle:
    return Bundle.load(BACKEND / "models_bundle.joblib", BACKEND / "formula_baseline.json")


def test_bundle_and_installed_libraries_match(bundle):
    b = bundle.raw
    assert b["features"] == list(FEATURES)
    assert b["versions"]["scikit-learn"] == sklearn.__version__
    assert b["versions"]["catboost"] == catboost.__version__
    assert set(b["models"]) == {"ols", "catboost"}


def test_browser_fallback_uses_the_same_ols_as_the_bundle(bundle):
    m = json.loads((APP / "src" / "model.json").read_text(encoding="utf-8"))
    ols = bundle.raw["models"]["ols"]
    lf = {f["key"]: f for f in m["labfree"]["features"]}
    assert m["labfree"]["intercept"] == ols["intercept"]
    assert {k: lf[k]["coef"] for k in FEATURES} == ols["coef"]
    assert {k: lf[k]["mean"] for k in FEATURES} == bundle.feature_mean
    assert m["conformal"]["q"] == ols["q"]
    assert m["bands"] == bundle.raw["bands"]
    assert m["formula"]["coef"] == bundle.raw["formula"]["coef"]


def test_formula_baseline_matches_the_bundle_and_the_browser(bundle):
    for k in ("bmi", "sbp", "dm"):
        assert bundle.formula_mean[k] == pytest.approx(bundle.feature_mean[k], abs=1e-12)
    browser = json.loads((APP / "src" / "formulaBaseline.json").read_text(encoding="utf-8"))["mean"]
    assert browser == bundle.formula_mean


def test_holdout_results_recorded_in_the_bundle(bundle):
    rep = bundle.raw["holdout_report"]
    assert rep["ols"]["r2"] == pytest.approx(0.790, abs=1e-3)
    assert rep["ols"]["coverage"] > 0.9
    assert rep["catboost"]["r2"] == pytest.approx(0.749, abs=1e-3)


def test_bmi_rounds_half_up_like_the_browser():
    assert bmi_from(74, 168) == 26.2
    assert bmi_from(80, 163) == 30.1
    assert bmi_from(22.9 * 1.7**2, 170) == 22.9


def test_exact_formula_when_cholesterol_is_known(bundle):
    r = bundle.exact(HIGH)
    assert r["score"] == pytest.approx(0.2 * 30.1 + 0.02 * 246 + 0.05 * 152 + 2, abs=1e-12)  # 20.54
    assert r["base"] + sum(p["value"] for p in r["parts"]) == pytest.approx(r["score"], abs=1e-9)
    assert r["interval"] is None and r["refer"] is None


def test_ols_estimate_is_the_linear_model(bundle):
    ols = bundle.raw["models"]["ols"]
    row = bundle.row(MODERATE)
    expected = ols["intercept"] + sum(ols["coef"][k] * row[k] for k in FEATURES)
    r = bundle.labfree(MODERATE, "ols")
    assert r["score"] == pytest.approx(expected, abs=1e-9)
    assert r["interval"] == pytest.approx([expected - ols["q"], expected + ols["q"]], abs=1e-9)
    assert r["intercept"] + sum(t["term"] for t in r["terms"]) == pytest.approx(r["score"], abs=1e-9)


@pytest.mark.parametrize("key", ["ols", "catboost"])
def test_shap_values_add_up_and_group_weight_with_height(bundle, key):
    for x in (MODERATE, {**MODERATE, "dm": 1, "age": 70}, {**MODERATE, "weight": 110, "height": 175, "sbp": 170, "dbp": 100}):
        r = bundle.labfree(x, key)
        assert r["base"] + sum(p["value"] for p in r["parts"]) == pytest.approx(r["score"], abs=1e-6)
        assert sorted(p["factor"] for p in r["parts"]) == sorted(["age", "sex", "body", "bmi", "sbp", "dbp", "dm"])
        assert [p["value"] for p in r["parts"]] == sorted((p["value"] for p in r["parts"]), reverse=True)


def test_cholesterol_test_decision_is_conformal_triage(bundle):
    cut = bundle.cuts("topTertile")[0]
    for x in (MODERATE, {**MODERATE, "dm": 1}, {**MODERATE, "dm": 1, "weight": 95, "sbp": 160, "dbp": 100}):
        r = bundle.labfree(x)
        lo, hi = r["interval"]
        assert r["refer"] == (lo < cut < hi)
    assert bundle.labfree(MODERATE)["refer"] is False  # ≈15.95, range below the High line
    assert bundle.labfree({**MODERATE, "dm": 1})["refer"] is True  # ≈17.98, range crosses it


def test_inputs_outside_the_training_range_are_reported(bundle):
    assert bundle.extrapolated(MODERATE) == []
    assert set(bundle.extrapolated({**MODERATE, "age": 20, "dbp": 120, "sbp": 185})) == {"age", "dbp", "sbp"}
