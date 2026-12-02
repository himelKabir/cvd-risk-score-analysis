# CVD Risk Score (CAIR-CVD-2025 thesis demo)

A web app that runs the **trained thesis models** (`backend/models_bundle.joblib`, exported from the Colab notebook) on a Python backend (FastAPI), with the same models in the browser as a fallback.

```
Browser (React)                  POST /api/predict           FastAPI  (backend/main.py)
  landing → calculator  ───────────────────────────────►    models_bundle.joblib
           → suggestions ◄───────────────────────────────    • cholesterol given  → exact formula score
  (if the server is down, the same models run                • cholesterol blank  → lab-free OLS estimate ± 90 % range
   in the browser; the footer shows which one is used)                              + cholesterol-test decision
                                                             • exact SHAP values, verdict and suggestions
```

## Pages

| Page | What it shows |
|---|---|
| **Landing** (`#/`) | A heart quote, a WHO fact and a **Start calculating** button. |
| **Calculator** (`#/calculator`) | **Left:** age, sex, weight and height (BMI is calculated), systolic and diastolic BP, diabetes, and total cholesterol (optional). **Right:** the score on a gauge, the risk group, and the model's terms worked through. Without cholesterol, it also shows the 90 % range and whether a cholesterol test is needed. Then a **Get suggestions** button. |
| **Suggestions** (`#/suggestions?age=…`) | The verdict (*keep up healthy habits*, *change your lifestyle*, *consult a doctor* or *see a doctor today*), short actions with key phrases in bold, and an XAI chart of what drives the score. The inputs are in the URL, so the page also works in a new tab. |

English and বাংলা, standard system font, works on phones.

## The models (`backend/models_bundle.joblib`)

| | Used when | Inputs | Hold-out R² | MAE | 90 % range | Coverage |
|---|---|---|---|---|---|---|
| **Recovered formula** | cholesterol is entered | BMI, total cholesterol, SBP, diabetes | exact | 0 | – | – |
| **OLS (lab-free)**, the default | cholesterol is blank | age, sex, weight, height, BMI, SBP, DBP, diabetes | 0.790 | 1.01 | ±1.85 | 92.1 % |
| CatBoost (lab-free) | API option `"model": "catboost"` | same | 0.749 | 1.06 | ±2.08 | 91.7 % |

Formula: `score = 0.2 × BMI + 0.02 × Total Cholesterol + 0.05 × Systolic BP + 2 × Diabetes`.

- **Lab-free estimate.** The OLS predicts the score without a blood test and gives a split-conformal 90 % range (score ± q). The models were trained on 639 patients, with 213 used for calibration and 216 for the hold-out, all from the bundle's own split.
- **Cholesterol-test decision (conformal triage).** If the range crosses the High-risk line (17.99, the top tertile), a cholesterol test is needed to decide. If not, High risk is either ruled out or certain. On the hold-out this sends 53 % of people for a test, and the risk group is correct for 100 % of them. The API also offers `"mode": "tertiles"` (79 % sent) and `"top20"` (38 % sent).
- **Explanations.** SHAP values are exact: linear SHAP for the OLS and the formula, and CatBoost's own TreeSHAP. Weight and height are added together as one "body" factor. The base value plus all SHAP values equals the score exactly.
- **Out-of-range inputs.** Values outside the training range (e.g. age < 25 or > 79) are accepted but flagged.

`src/model.json` (the notebook's web export) contains the same OLS as the bundle. The browser uses it as its fallback, and the tests check that the two are identical.

`backend/formula_baseline.json` holds the development-set means used as the formula's SHAP baseline. The bundle has no cholesterol mean, so `backend/make_baseline.py` rebuilds the bundle's split from the raw CSV, checks it against the bundle's means, and adds the cholesterol mean.

### API

| Method | Path | Returns |
|---|---|---|
| GET | `/api/health` | Status, model, training size, library versions |
| GET | `/api/meta` | The bundle: features and ranges, models with q and hold-out results, formula, cut-points, split, versions |
| POST | `/api/predict` | `mode` (exact / labfree), score, risk group, `interval`, `refer`, terms, exact SHAP values, verdict level, suggestions, `extrapolated` |

Example request: `{"age": 48, "sex": 1, "weight": 74, "height": 168, "sbp": 134, "dbp": 86, "dm": 0}`. Add `"tc": 246` for the exact score. Optional fields are `"model": "ols" | "catboost"` and `"mode": "topTertile" | "tertiles" | "top20"`. Invalid input (out of range, diastolic ≥ systolic, NaN, unknown fields) returns 422. Interactive docs: http://localhost:8000/docs.

## How the suggestions are decided

| Factor | Lifestyle | Doctor | Source |
|---|---|---|---|
| Blood pressure | 130–139 or diastolic 85–89 | ≥140 or ≥90 (≥180 / ≥110: see a doctor today) | ISH 2020 |
| Total cholesterol (if measured) | 200–239 | ≥240 | NCEP ATP III |
| Cholesterol unknown | "Get a cholesterol test" when the range crosses the High-risk line | – | conformal triage (this thesis) |
| Diabetes | – | yes (regular follow-up) | ADA 2025 |
| BMI (Asian cut-offs) | <18.5 or 23–32.4 | ≥32.5 | WHO 2004 |
| Score group | – | High group with no single doctor-level factor | this thesis |

- **Verdict:** the most urgent level found. The cholesterol test is listed as a suggestion but never decides the verdict.
- **Order:** suggestions are sorted by urgency, then by SHAP value.
- **Gains:** each one shows how much reaching a healthy target (SBP 120, cholesterol 180, BMI 22.9) would lower the score, computed with the same model.

The rules exist twice: in `backend/advice.py` and, for the browser fallback, in `src/lib/advice.ts`. Both test suites check them against the same 900 cases in `backend/tests/parity_cases.json`, and they agree to 10⁻⁶.

## Run

Requires Node.js 20+ and **Python 3.13**, because the bundle was saved with scikit-learn 1.6.1, which has no Python 3.14 build. In Command Prompt, use `cd /d` to switch drive.

**First time only**

```bat
cd /d D:\defence\app
npm install

cd /d D:\defence\app\backend
py -3.13 -m venv .venv
.venv\Scripts\python -m pip install -r requirements-dev.txt
```

**Every time: two Command Prompt windows**

```bat
:: window 1: the backend
cd /d D:\defence\app\backend
.venv\Scripts\python -m uvicorn main:app --port 8000

:: window 2: the web app (forwards /api to the backend)
cd /d D:\defence\app
npm run dev
```

Open the address Vite prints (http://localhost:5173, or 5174 if 5173 is busy). When the backend is used, the footer says *"Score computed by the server: the thesis models (trained on 639 patients)"*.

**One window (handy for the defense):** run `npm run build` once, then start only the backend and open http://localhost:8000. The backend serves the web app too, with no internet needed.

**Tests**

```bat
cd /d D:\defence\app
npm test                                   :: 24 frontend tests

cd /d D:\defence\app\backend
.venv\Scripts\python -m pytest             :: 33 backend tests
```

Demo links: `?example=healthy|moderate|high` (opens the calculator; *moderate* has no cholesterol, so it shows the lab-free estimate) and `?lang=en|bn`.

**After changing the rules or the models:** run `npx vite-node scripts/make-parity-cases.ts` to regenerate the parity cases. If the bundle changes, also run `.venv\Scripts\python make_baseline.py "D:\Download\CVD Dataset (2).csv"`, and replace `src/model.json` with the matching notebook export.

## Deploy

- **Backend:** Hugging Face Spaces (Docker) or Render, using `backend/Dockerfile` (Python 3.13). Set `CORS_ORIGINS` to the web app's address. Free tiers sleep when idle, and the app uses the browser fallback until the server wakes.
- **Web app:** Vercel or GitHub Pages. Set `VITE_API_URL` (e.g. `https://<space>.hf.space/api`) before `npm run build`.

## Verification

- **Backend (pytest, 33):**
  - The bundle loads with matching scikit-learn and catboost versions, and its OLS is identical to `src/model.json`.
  - The baseline matches both the bundle and the browser.
  - Exact formula, OLS equation and range are checked.
  - SHAP values add up for the OLS, CatBoost and the formula.
  - The triage rule is checked, and out-of-range inputs are flagged.
  - API: health, meta, exact and lab-free answers, the cholesterol-test item, CatBoost, diastolic-only severe BP, and 422 for bad input (including NaN and Infinity).
  - Server-vs-browser parity holds on 900 cases.
- **Frontend (vitest, 24):**
  - Both models, SHAP additivity and the triage rule.
  - Form parsing: optional cholesterol, BP order, training-range flags and the URL round-trip.
  - Every threshold, complete English and Bangla text, and the same 900 parity cases.
  - The API client accepts valid answers, rejects malformed ones, and falls back and backs off when the server fails.
- **Headless Chrome:**
  - Landing → Start calculating → calculator.
  - Lab-free estimate 15.95 (range 14.10–17.80, "no cholesterol test needed"). With diabetes, 17.98, and a test is recommended.
  - Exact score 18.86 once cholesterol is entered.
  - Suggestions and back, with the form kept.
  - Every result came from `POST /api/predict` (200).
  - Phone width in English and Bangla, with no console errors.

## Files

```
src/
  components/LandingPage.tsx  quote + Start calculating
  components/CalculatorPage.tsx, SuggestionsPage.tsx, Gauge.tsx, ui.tsx
  lib/formula.ts          inputs, form parsing, exact formula + lab-free OLS + triage (browser fallback)
  lib/advice.ts           thresholds → verdict and ordered suggestions (browser fallback)
  lib/api.ts              calls the backend; falls back to the browser; server status
  i18n.ts                 English and Bangla text
  model.json              notebook export of the lab-free OLS (same as the bundle)
  formulaBaseline.json    formula SHAP baseline (same as backend/formula_baseline.json)
backend/
  models_bundle.joblib    the trained thesis models (copied from the Colab export)
  scoring.py              loads the bundle: exact formula, lab-free OLS/CatBoost, range, triage, SHAP
  advice.py               the same rules as advice.ts
  main.py                 FastAPI app (/api/health, /api/meta, /api/predict; serves ../dist if built)
  make_baseline.py        writes the formula SHAP baseline from the raw CSV + bundle
  tests/                  pytest suites + parity_cases.json
scripts/make-parity-cases.ts   regenerates parity_cases.json from the browser code
```

The earlier 15-input version is saved as `D:\defence\cvd-screening-app-v1-full.zip`.

Research prototype. The dataset may not reflect a real population, and smoking is not considered. It is not a diagnosis.
