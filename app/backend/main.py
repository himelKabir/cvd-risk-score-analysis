"""FastAPI backend for the CVD Risk Score app, serving the thesis models (models_bundle.joblib).

    uvicorn main:app --port 8000          (from this folder)

Endpoints (interactive docs at /docs):
    GET  /api/health    server status and model
    GET  /api/meta      the bundle: features, models, hold-out results, formula, cut-points, versions
    POST /api/predict   score (exact with cholesterol, lab-free estimate + 90 % range without), risk group,
                        cholesterol-test decision, exact SHAP values, verdict and suggestions

If ../dist exists (npm run build), the web app is served at / too, so one command runs everything.
Set CORS_ORIGINS (comma-separated) when the web app is hosted on another domain.
"""

from __future__ import annotations

import os
from pathlib import Path
from typing import Any, Literal

from fastapi import APIRouter, FastAPI, Request
from fastapi.encoders import jsonable_encoder
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, ConfigDict, Field, model_validator

from advice import SOURCES, TARGET, advise
from scoring import DEFAULT_MODE, LIMITS, Bundle, bmi_from

HERE = Path(__file__).resolve().parent
BUNDLE = Bundle.load(os.environ.get("MODEL_PATH", HERE / "models_bundle.joblib"), HERE / "formula_baseline.json")


def _range(k: str) -> dict[str, float]:
    return {"ge": LIMITS[k][0], "le": LIMITS[k][1]}


class Inputs(BaseModel):
    model_config = ConfigDict(extra="forbid", allow_inf_nan=False)

    age: float = Field(**_range("age"), description="Age (years)", examples=[60])
    sex: Literal[0, 1] = Field(description="1 = male, 0 = female", examples=[1])
    weight: float = Field(**_range("weight"), description="Weight (kg)", examples=[80])
    height: float = Field(**_range("height"), description="Height (cm)", examples=[163])
    sbp: float = Field(**_range("sbp"), description="Systolic blood pressure (mmHg)", examples=[152])
    dbp: float = Field(**_range("dbp"), description="Diastolic blood pressure (mmHg)", examples=[95])
    dm: Literal[0, 1] = Field(description="Diabetes: 1 = yes, 0 = no", examples=[1])
    tc: float | None = Field(default=None, **_range("tc"),
                             description="Total cholesterol (mg/dL). Leave out for the lab-free estimate.", examples=[246])

    @model_validator(mode="after")
    def consistent(self) -> "Inputs":
        if self.dbp >= self.sbp:
            raise ValueError("diastolic BP must be lower than systolic BP")
        lo, hi = LIMITS["bmi"]
        if not lo <= bmi_from(self.weight, self.height) <= hi:
            raise ValueError(f"weight and height give a BMI outside {lo}-{hi}")
        return self


class PredictRequest(Inputs):
    model: Literal["ols", "catboost"] = Field(default="ols", description="Lab-free model (used when cholesterol is missing)")
    mode: Literal["tertiles", "topTertile", "top20"] = Field(default=DEFAULT_MODE, description="Cut-points for the cholesterol-test decision")


class Contribution(BaseModel):
    factor: str
    value: float


class Term(BaseModel):
    key: str
    coef: float
    value: float
    term: float


class Item(BaseModel):
    id: str
    factor: str
    level: int
    shap: float
    target: float | None
    gain: float | None


class ModelRef(BaseModel):
    key: str
    name: str


class Prediction(BaseModel):
    inputs: dict[str, float | None]
    mode: Literal["exact", "labfree"] = Field(description="exact = cholesterol measured (formula); labfree = model estimate")
    model: ModelRef
    score: float
    band: int = Field(description="0 = Low, 1 = Moderate, 2 = High (tertiles of the study score)")
    interval: list[float] | None = Field(description="90 % split-conformal range (lab-free only)")
    q: float | None = None
    triage: dict[str, Any] | None = None
    refer: bool | None = Field(description="Lab-free only: true if a cholesterol test is needed to decide (range crosses the cut-point)")
    intercept: float
    terms: list[Term] = Field(description="coef x value for the linear models (empty for CatBoost)")
    base: float = Field(description="SHAP base value")
    parts: list[Contribution] = Field(description="Exact SHAP values (weight + height grouped as 'body'); base + sum = score")
    level: int = Field(description="0 healthy habits, 1 change lifestyle, 2 consult a doctor, 3 see a doctor today")
    items: list[Item]
    healthy: list[str]
    extrapolated: list[str] = Field(description="Inputs outside the training range (lab-free only)")
    trained_on: int


app = FastAPI(
    title="CVD Risk Score API",
    version="2.0.0",
    description="Serves the CAIR-CVD-2025 thesis models: exact formula when cholesterol is known, lab-free OLS/CatBoost "
                "with a conformal range and cholesterol-test triage when it is not, exact SHAP explanations and "
                "guideline-based suggestions.",
)


@app.exception_handler(RequestValidationError)
async def validation_error(_: Request, exc: RequestValidationError) -> JSONResponse:
    # FastAPI's default handler echoes the input back, which crashes (500) for NaN/Infinity: not valid JSON.
    errors = []
    for e in exc.errors():
        e = {k: v for k, v in e.items() if k not in ("input", "url")}
        if "ctx" in e:
            e["ctx"] = {k: (str(v) if isinstance(v, Exception) else v) for k, v in e["ctx"].items()}
        errors.append(e)
    return JSONResponse(status_code=422, content={"detail": jsonable_encoder(errors)})


origins = [o.strip() for o in os.environ.get("CORS_ORIGINS", "").split(",") if o.strip()]
if origins:
    app.add_middleware(CORSMiddleware, allow_origins=origins, allow_methods=["GET", "POST"], allow_headers=["Content-Type"])

api = APIRouter(prefix="/api")


@api.get("/health")
def health() -> dict:
    s = BUNDLE.raw["split"]
    return {"status": "ok", "model": BUNDLE.raw["models"]["ols"]["name"], "n_train": s["n_train"],
            "dataset": BUNDLE.raw["dataset"], "versions": BUNDLE.raw["versions"]}


@api.get("/meta")
def meta() -> dict:
    b = BUNDLE.raw
    return {
        "dataset": b["dataset"], "features": b["feature_meta"], "default_model": b["default_model"],
        "models": {k: BUNDLE.model_info(k) for k in b["models"]}, "alpha": b["alpha"], "bands": b["bands"],
        "default_triage_mode": DEFAULT_MODE, "formula": b["formula"], "formula_baseline": BUNDLE.formula_mean,
        "split": b["split"], "versions": b["versions"], "limits": LIMITS, "targets": TARGET, "sources": SOURCES,
    }


@api.post("/predict", response_model=Prediction)
def predict(req: PredictRequest) -> dict:
    x = req.model_dump(exclude={"model", "mode"})
    return {**advise(BUNDLE, x, req.model, req.mode), "trained_on": BUNDLE.raw["split"]["n_train"]}


app.include_router(api)

dist = Path(os.environ.get("FRONTEND_DIST", HERE.parent / "dist"))
if (dist / "index.html").is_file():
    app.mount("/", StaticFiles(directory=dist, html=True), name="site")
