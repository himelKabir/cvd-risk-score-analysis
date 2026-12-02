import pytest
from fastapi.testclient import TestClient

from conftest import APP
from main import app

client = TestClient(app)

HIGH = {"age": 60, "sex": 1, "weight": 80, "height": 163, "sbp": 152, "dbp": 95, "dm": 1, "tc": 246}
MODERATE = {"age": 48, "sex": 1, "weight": 74, "height": 168, "sbp": 134, "dbp": 86, "dm": 0}


def post(body):
    return client.post("/api/predict", json=body)


def test_health():
    body = client.get("/api/health").json()
    assert body["status"] == "ok"
    assert body["model"] == "OLS (lab-free)"
    assert body["n_train"] == 639


def test_meta_describes_the_bundle():
    body = client.get("/api/meta").json()
    assert set(body["models"]) == {"ols", "catboost"}
    assert body["models"]["ols"]["q"] == pytest.approx(1.851, abs=1e-3)
    assert body["bands"]["tertiles"] == pytest.approx([15.858, 17.987])
    assert body["default_triage_mode"] == "topTertile"


def test_with_cholesterol_the_score_is_exact():
    a = post(HIGH).json()
    assert a["mode"] == "exact"
    assert a["score"] == pytest.approx(20.54, abs=1e-9)
    assert (a["band"], a["level"]) == (2, 2)
    assert [i["id"] for i in a["items"]] == ["sbpHigh", "dm", "tcHigh", "bmiObese"]
    assert a["items"][0]["gain"] == pytest.approx(0.05 * 32, abs=1e-9)
    assert a["base"] + sum(p["value"] for p in a["parts"]) == pytest.approx(a["score"], abs=1e-9)
    assert a["interval"] is None and a["refer"] is None


def test_without_cholesterol_the_lab_free_model_estimates_with_a_range():
    a = post(MODERATE).json()
    assert a["mode"] == "labfree"
    assert a["model"]["name"] == "OLS (lab-free)"
    lo, hi = a["interval"]
    assert hi - lo == pytest.approx(2 * 1.8514, abs=1e-3)
    assert a["refer"] is False
    assert [i["id"] for i in a["items"]] == ["sbpRaised", "bmiOver"]
    assert a["healthy"] == ["dm"]  # cholesterol is unknown, so it is not called healthy
    assert a["trained_on"] == 639


def test_a_range_across_the_high_line_asks_for_a_cholesterol_test_but_is_not_a_verdict():
    a = post({**MODERATE, "dm": 1}).json()
    assert a["refer"] is True
    ids = [i["id"] for i in a["items"]]
    assert "tcTest" in ids
    assert a["level"] == 2  # from diabetes, not from the test


def test_catboost_can_be_chosen():
    a = post({**MODERATE, "model": "catboost"}).json()
    assert a["model"]["name"] == "CatBoost (lab-free)"
    assert a["terms"] == []
    assert a["base"] + sum(p["value"] for p in a["parts"]) == pytest.approx(a["score"], abs=1e-6)


def test_diastolic_pressure_counts_for_the_blood_pressure_advice():
    a = post({**MODERATE, "sbp": 125, "dbp": 112}).json()
    assert a["level"] == 3
    assert a["items"][0]["id"] == "sbpSevere"


def test_values_outside_the_training_range_are_flagged_not_rejected():
    r = post({**MODERATE, "age": 20})
    assert r.status_code == 200
    assert r.json()["extrapolated"] == ["age"]


@pytest.mark.parametrize(
    "body",
    [
        {**MODERATE, "age": 10},
        {**MODERATE, "sex": 2},
        {**MODERATE, "dbp": 140},  # not lower than systolic
        {**MODERATE, "weight": 300, "height": 120},  # BMI > 70
        {**MODERATE, "tc": 600},
        {**MODERATE, "model": "xgboost"},
        {k: v for k, v in MODERATE.items() if k != "dm"},
        {**MODERATE, "bmi": 26},  # BMI is calculated, not sent
    ],
)
def test_bad_input_is_rejected_with_422(body):
    assert post(body).status_code == 422


@pytest.mark.parametrize("value", ["NaN", "Infinity"])
def test_non_finite_numbers_are_rejected(value):
    body = f'{{"age": 48, "sex": 1, "weight": 74, "height": 168, "sbp": {value}, "dbp": 86, "dm": 0}}'
    r = client.post("/api/predict", content=body, headers={"Content-Type": "application/json"})
    assert r.status_code == 422


def test_no_cross_origin_access_unless_configured():
    r = client.post("/api/predict", json=MODERATE, headers={"Origin": "https://example.org"})
    assert "access-control-allow-origin" not in r.headers


@pytest.mark.skipif(not (APP / "dist" / "index.html").is_file(), reason="web app not built (npm run build)")
def test_serves_the_built_web_app():
    r = client.get("/")
    assert r.status_code == 200
    assert '<div id="root">' in r.text
    assert client.get("/api/nothing").status_code == 404
