# CVD Risk Score Prediction on CAIR-CVD-2025: Work Completed So Far

*B.Sc. thesis, status as of 10 November 2026 (updated with the web application and backend)*
*Latest full run: `results/run_20261109_134547` (Google Drive → Heart_Disease_Thesis)*

---

## 1. Dataset

| Item | Value |
|---|---|
| Name | CAIR-CVD-2025 (Mendeley Data, DOI 10.17632/d9scg7j8fp.1) |
| Source | Jamalpur Medical College Hospital, Bangladesh (Jan 2024 – Jan 2025) |
| Size | 1,529 patients × 22 columns |
| Missing values | About 4–5% per numeric column (737 missing cells in the 15 model features) |
| Targets | `CVD Risk Score` (continuous, our main target) and `CVD Risk Level` (LOW / INTERMEDIARY / HIGH) |

---

## 2. Main Findings (Leakage Audit)

### 2.1 The Risk Score is a deterministic formula

We used OLS regression on all 15 raw features (881 complete rows). It gave **R² = 1.000** with only four non-zero coefficients:

```
CVD Risk Score = 0.2 × BMI + 0.02 × Total Cholesterol + 0.05 × Systolic BP + 2 × Diabetes(0/1)
```

- We verified it on 1,270 rows. The maximum absolute difference is **0.0004**, which is rounding error.
- All other features (age, sex, smoking, HDL, FBS, family history and so on) have coefficient ≈ 0.
- **Implication:** high R² values reported for regression on this dataset reflect target leakage, not learning.

### 2.2 Other derived (redundant) columns

| Relation | R² |
|---|---|
| Estimated LDL = TC − HDL − 30 | 1.000 |
| Height (cm) = 100 × Height (m) | 0.999998 |
| Systolic/Diastolic BP = parsed from the BP string | 1.000 |
| WHtR = AC / Height (log-linear) | 0.99999 |
| BMI vs Weight / Height² | **0.20** (BMI is inconsistent with weight and height) |
| BP Category matches the AHA rule | 90.7% of rows |

### 2.3 Risk Level is not derived from the Risk Score

| Level | Mean score | Min–Max |
|---|---|---|
| LOW | 17.01 | 10.86–23.80 |
| INTERMEDIARY | 16.13 | 10.53–23.51 |
| HIGH | 17.61 | 10.89–24.17 |

The score ranges overlap almost completely and the means are not in order. As a result, Risk Level classification has a low ceiling (about 65–67% accuracy).

### 2.4 Data plausibility concerns (for the Limitations chapter)

- Mean height is **about 175 cm for both females and males**, roughly uniform between 150 and 200 cm. This is implausible for a Bangladeshi population.
- Correlations that are strong in real populations are close to zero here:
  - weight vs abdominal circumference: r = 0.04
  - BMI vs abdominal circumference: r = 0.03
  - age vs SBP: r = 0.09
- **13 rows have a negative Estimated LDL** (minimum −18 mg/dL).
- Reported BMI does not match weight / height².

**Suggested wording:** the data's characteristics are not consistent with a real patient population. This should be confirmed with the dataset authors.

---

## 3. Literature Comparison

| Paper | Task | What they reported | Did they find the formula? |
|---|---|---|---|
| Tasnim et al. 2026 (Bonview MEDIN) | Stacking regression + SHAP | 96% "accuracy"; training R² 1.00 attributed to overfitting | No |
| Fang et al. | Regression | Noted linearity but called the score "Framingham" | No |
| Sozol et al. 2026 | Stacking (XGB + CatBoost + LGBM → Ridge) + SHAP + web app | Feature selection picked exactly the four formula variables | No |
| ShakibJoy (GitHub, cvd-assessment) | Regression of the continuous score + SHAP | Ridge with median imputation, R² 0.971 (we reproduce 0.972); called the model a "digital twin" | No |

**Novelty check (updated 9 Nov 2026):** a fresh search found no published work that identifies the formula or audits the leakage. The overlap with other papers is limited to supporting components (regression framing, stacking, SHAP, an interface). Our work uses those as baselines, not as claimed contributions.

**Not yet verified:**
1. Kaggle notebooks on this dataset (code not inspected).
2. Whether the dataset authors have published the formula anywhere. We plan to email them.

---

## 4. Methodology

1. **Cleaning and encoding:** short column names, binary and ordinal encoding, BP string parsing.
2. **Formula discovery (Section 4b):** OLS on complete rows.
3. **Leakage audit:** derived columns, BMI consistency, AHA category check, score vs level.
4. **CDI (Constraint-Discovered Imputation):**
   - Greedy forward-selection OLS finds exact relations (R² ≥ 0.9999, linear and log forms) **on training folds only**.
   - Missing values are filled deductively in every direction from these relations.
   - Target-involving relations are used on training rows only.
   - MICE fills whatever is still missing.
   - The method builds on deductive imputation (van der Loo & de Jonge) and MICE passive imputation.
5. **Validation:**
   - 20% locked hold-out (292 patients, stratified by score quintile × sex, seed 42).
   - 5×5 repeated K-fold CV on the development set.
6. **Models:** OLS, Random Forest, HistGB, XGBoost, LightGBM, CatBoost, and a Sozol-style stack.
7. **Statistics:** Nadeau–Bengio corrected resampled t-test, Wilcoxon signed-rank, bootstrap 95% CIs.
8. **Lab-free model:** no TC, HDL, LDL or FBS. Compared with an analytic ceiling R².
9. **Conformal triage:** split conformal and CQR intervals (90%) decide which patients need lab tests.
10. **Explainable AI:**
    - Exact linear SHAP: φⱼ = βⱼ (xⱼ − x̄ⱼ).
    - Agreement with CatBoost TreeSHAP.
    - What-if analysis.
    - Bootstrap stability (B = 200).
11. **Model export and web application (Sections 18–19):** the lab-free OLS is exported to `model.json` (browser) and, together with a lab-free CatBoost, to `models_bundle.joblib`, which a FastAPI backend serves to a React web app (see §7).

---

## 5. Results

### 5.1 Imputation × model benchmark (5×5 CV, development set)

| Imputer | Model | R² | MAE |
|---|---|---|---|
| **CDI** | **OLS** | **0.9934** | **0.0382** |
| CDI | CatBoost | 0.9917 | 0.1051 |
| CDI | Stack (Sozol-style) | 0.9917 | 0.1084 |
| CDI | XGBoost | 0.9860 | 0.1896 |
| CDI | LightGBM | 0.9850 | 0.2010 |
| CDI | HistGB | 0.9822 | 0.2252 |
| MICE | OLS | 0.9762 | 0.1430 |
| Median | OLS | 0.9677 | 0.1846 |

CDI beats MICE and median for every model (corrected t-test p < 10⁻⁸; Wilcoxon p = 5.96 × 10⁻⁸, the minimum possible with 25 folds, meaning CDI won in every fold).

### 5.2 Locked hold-out (n = 292)

| Imputer | Model | R² [95% CI] | MAE |
|---|---|---|---|
| **CDI** | **OLS** | **0.9970 [0.9921, 0.9996]** | **0.0185** |
| CDI | CatBoost | 0.9962 | 0.0718 |
| CDI | Stack | 0.9961 | 0.0767 |
| MICE | OLS | 0.9752 | 0.1363 |
| Median | OLS | 0.9720 | 0.1698 |

### 5.3 Train vs test (CDI)

| Model | Train R² | Test R² | Gap |
|---|---|---|---|
| OLS | 1.0000 | 0.9970 | 0.003 |
| CatBoost | 0.9997 | 0.9962 | 0.004 |
| Stack | 0.9994 | 0.9961 | 0.003 |
| XGBoost | 0.9997 | 0.9911 | 0.009 |
| LightGBM | 0.9997 | 0.9897 | 0.010 |
| HistGB | 0.9992 | 0.9896 | 0.010 |
| Random Forest | 0.9965 | 0.9742 | 0.022 |

Tree models overfit 3–7× more than OLS.

### 5.4 Accuracy-style metrics for the score (hold-out, CDI + OLS)

| Metric | Value |
|---|---|
| Within ±0.1 points | 96.9% |
| Within ±0.5 points | 98.6% |
| Within ±1.0 points | 99.7% |
| Correct 3-band (tertile) | 99.3% |
| Correct 2-band (top 20%) | 100% |

### 5.5 CDI ablation: imputation vs extra training rows (Section 14d)

| Variant | Training rows | CV MAE (OLS) | Hold-out MAE (OLS) |
|---|---|---|---|
| Median | 1,167 | 0.1846 | 0.1698 |
| MICE | 1,167 | 0.1430 | 0.1363 |
| CDI (full) | 1,235 | 0.0382 | 0.0185 |
| CDI, same rows | 1,167 | 0.0382 | 0.0184 |
| **CDI, feature-only (target never used)** | 1,167 | **0.0580** | **0.0363** |

- The extra recovered rows contribute **nothing** (OLS results are identical).
- Even the strictest variant (feature-only) beats median and MICE significantly: OLS p < 10⁻⁹, CatBoost p < 10⁻¹⁰.
- How the improvement over median splits up:

  | Source | OLS | CatBoost |
  |---|---|---|
  | Feature-only relations | 86% | 79% |
  | Target-assisted feature filling | 14% | 19% |
  | Extra rows | 0% | 2% |

- **Caveat:** the gain depends on the dataset containing redundant derived columns (LDL, BP string, height in two units).

### 5.6 Lab-free screening vs theoretical ceiling (CV)

| Feature set | Model | R² | Ceiling R² | % of ceiling |
|---|---|---|---|---|
| Full (with labs), 15 features | OLS | 0.9933 | 1.000 | 99.3% |
| Lab-free, 13 features | OLS | **0.7637** | 0.7754 | **98.5%** |
| Lab-free | CatBoost | 0.7311 | 0.7754 | 94.3% |
| WHO-minimal, 5 features | OLS | 0.5936 | 0.5982 | 99.2% |

Without cholesterol, the score cannot be predicted beyond about R² 0.78, because TC is unrelated to all the other variables.

### 5.7 Conformal lab-referral triage (hold-out, 90% target coverage, achieved 91.1%)

| Risk bands | Method | Referral rate | Band accuracy (two-stage) | Lab tests saved |
|---|---|---|---|---|
| 3 bands (tertiles) | Split conformal | 80.8% | 99.3% | 19.2% |
| 2 bands (top tertile) | Split conformal | 53.4% | 100% | 46.6% |
| 2 bands (top 20%) | Split conformal | 38.7% | 100% | **61.3%** |

### 5.8 Risk Level classification

| Features | Accuracy | Macro precision | Macro recall | Macro F1 | QWK |
|---|---|---|---|---|---|
| 15 raw features | 0.647 | 0.554 | 0.534 | 0.532 | 0.330 |
| + Risk Score | 0.649 | 0.561 | 0.538 | 0.536 | 0.344 |
| All numeric incl. derived | 0.672 | 0.578 | 0.558 | 0.557 | 0.360 |
| Majority class (HIGH) | 0.476 | – | – | – | 0.000 |

Adding the Risk Score does not help, which confirms that the Level is not derived from the Score.

### 5.9 Explainable AI (Section 16)

- **Full model:** exactly four features carry the prediction. The coefficients match the formula exactly.

  | Feature | Share of prediction |
  |---|---|
  | BMI | 27.8% |
  | TC | 24.8% |
  | Diabetes | 24.6% |
  | SBP | 22.7% |
  | All others combined | ≈ 0% |

- **Lab-free model:** BMI 29.3%, Diabetes 24.5%, SBP 23.6%, then body-shape features.
- **Linear SHAP vs CatBoost TreeSHAP (lab-free):** Spearman ρ = 0.841 (p = 0.0003). The top-3 features agree (3/3).
- **What-if (full model):**

  | Change | Score change |
  |---|---|
  | BMI −2 | −0.4 |
  | SBP −10 | −0.5 |
  | Diabetes controlled | −2.0 |
  | TC −40 | −0.8 |
  | Smoking or age | 0 |

- **Bootstrap stability (lab-free):** the top-3 features stay identical in 89.5% of 200 refits. Only BMI, SBP and Diabetes have coefficient CIs that exclude zero.
- **Known issue:** AC, height and WHtR are collinear, so their individual SHAP values are unstable. For example, WHtR has a coefficient CI from −8.6 to +17.5, and one patient's waterfall shows WHtR +0.68 against AC −0.55. The fix is in Section 16.7 (pending, see §9). The web app already uses grouped body-shape SHAP (weight + height) without AC and WHtR.

### 5.10 Exported models used in the web app (Sections 18–19)

The export cells refit the lab-free models on complete rows (no AC, WHtR, TC, HDL, LDL or FBS) with their own split (train 639, calibration 213, hold-out 216), so the numbers are close to, but not identical to, §5.6–5.7. The OLS in `model.json` and in `models_bundle.joblib` is identical.

| Model | Inputs | Hold-out R² | MAE | 90% range (q) | Coverage |
|---|---|---|---|---|---|
| Recovered formula (cholesterol entered) | BMI, TC, SBP, diabetes | exact | 0 | – | – |
| **OLS, lab-free (default)** | age, sex, weight, height, BMI, SBP, DBP, diabetes | **0.790** | **1.01** | **±1.85** | **92.1%** |
| CatBoost, lab-free | same | 0.749 | 1.06 | ±2.08 | 91.7% |

- Formula check: max error 0.0004.
- Key OLS coefficients: BMI 0.209, SBP 0.050, diabetes 2.02; all others ≈ 0. OLS beats CatBoost here too, as in §5.1–5.3.
- Band cut-points (development-set quantiles): tertiles 15.86 / 17.99; top 20% at 19.07.

| Risk bands (OLS) | Referred | Band accuracy | Lab tests saved | Thesis (§5.7) |
|---|---|---|---|---|
| 3 bands (thirds) | 78.7% | 100% | 21.3% | 19.2% |
| 2 bands (top third), **app default** | 52.8% | 100% | 47.2% | 46.6% |
| 2 bands (top 20%) | 38.4% | 100% | **61.6%** | 61.3% |

---

## 6. Contributions (Framing for the Thesis)

1. **Leakage audit:** first demonstration that the CAIR-CVD-2025 Risk Score is a deterministic four-variable formula. This explains the near-perfect R² in prior work.
2. **Leakage-safe evaluation protocol:** locked hold-out, fold-internal constraint discovery, corrected statistical tests.
3. **CDI:** automated discovery and use of exact inter-column relations for imputation. It is an application of deductive and passive imputation, not a new algorithm. It shows significant gains, confirmed by ablation.
4. **Lab-free screening with a theoretical ceiling:** shows how far the score can be predicted without lab tests.
5. **Conformal triage:** refers only uncertain patients for lab tests (up to 61% of tests saved with 100% band accuracy).
6. **Faithful XAI:** explanations recover the true data-generating formula. This makes it a rare case where explanation correctness can be verified.

The web application and backend (§7) are a **demonstration of contributions 4–6**, not contributions in themselves. The guideline-based suggestions in the app come from published guidelines and are not a thesis contribution either.

**Do not claim:**
- "Our model achieves 99.7% accuracy, better than others."
- "First regression, SHAP or interface on this dataset."
- "CDI is a new imputation algorithm."
- "The app predicts real CVD risk." (The score ignores age and smoking, and the data may not be real.)

---

## 7. Web Application and Backend (completed 10 Nov 2026)

Location: `D:\defence\app`. A React web app backed by a FastAPI server that runs the trained thesis models. English and বাংলা; works on phones.

### 7.1 Platform decisions

| Option | Result |
|---|---|
| **React frontend + FastAPI backend (final)** | Runs the real notebook models server-side, with exact SHAP; browser fallback if the server is down |
| Static React app with in-browser model (first version) | Replaced; its logic is kept as the fallback |
| Streamlit app | Built as a backup; not used |

**Stack:** React 19 + TypeScript, Vite, Tailwind CSS v4 (frontend); FastAPI + uvicorn, scikit-learn 1.6.1, CatBoost 1.2.10, pandas, joblib on Python 3.13 (backend).

### 7.2 Architecture

```
Browser (React)                  POST /api/predict           FastAPI (backend/main.py)
  landing → calculator  ───────────────────────────────►    models_bundle.joblib
           → suggestions ◄───────────────────────────────    • cholesterol given → exact formula score
  (if the server is down, the same models run                • cholesterol blank → lab-free OLS ± 90% range
   in the browser; the footer shows which one is used)         + cholesterol-test decision
                                                             • exact SHAP values, verdict, suggestions
```

**Model pipeline:**
1. `export_model_json.py` (notebook Section 18) → `model.json`: the lab-free OLS for the browser fallback.
2. `save_models_cell.py` (notebook Section 19) → `models_bundle.joblib`: lab-free OLS + CatBoost, conformal q per model, band cut-points, formula, feature metadata, a 100-row SHAP background sample and library versions.
3. `backend/make_baseline.py` rebuilds the bundle's split from the raw CSV and writes the formula's SHAP baseline (`formula_baseline.json`, adding the cholesterol mean).

### 7.3 Pages

| Page | Content |
|---|---|
| Landing | Heart quote, WHO fact, **Start calculating** |
| Calculator | Inputs: age, sex, weight, height (BMI computed), SBP, DBP, diabetes, total cholesterol (optional). Output: score on a gauge, study group, model terms worked through; without cholesterol also the 90% range and the cholesterol-test decision |
| Suggestions | Verdict (healthy habits / change lifestyle / consult a doctor / see a doctor today), ordered actions, XAI chart of what drives the score; inputs kept in the URL |

### 7.4 Backend API

| Method | Path | Returns |
|---|---|---|
| GET | `/api/health` | Status, model, training size, library versions |
| GET | `/api/meta` | Features and ranges, models with q and hold-out results, formula, cut-points, split, versions |
| POST | `/api/predict` | Mode (exact / lab-free), score, study group, 90% range, refer decision, model terms, exact SHAP values, verdict level, suggestions, extrapolation flags |

- Options: `"model": "ols" | "catboost"`, `"mode": "topTertile" | "tertiles" | "top20"` (default top third, cut-point 17.99).
- Invalid input (out of range, diastolic ≥ systolic, NaN, unknown fields) returns 422. Values outside the training range are accepted but flagged.

### 7.5 Explanations (XAI)

| Case | Method |
|---|---|
| Cholesterol entered (formula) | Exact linear SHAP: βⱼ (xⱼ − mean), baseline = development-set means |
| Lab-free OLS | Exact linear SHAP |
| Lab-free CatBoost | CatBoost's own TreeSHAP |

Weight and height are summed into one "body" factor (Section 16.7). Base value + all SHAP values = score exactly.

### 7.6 Suggestions

| Factor | Lifestyle | Doctor | Source |
|---|---|---|---|
| Blood pressure | 130–139 or diastolic 85–89 | ≥140 or ≥90 (≥180 / ≥110: see a doctor today) | ISH 2020 |
| Total cholesterol (if measured) | 200–239 | ≥240 | NCEP ATP III |
| Cholesterol unknown | "Get a cholesterol test" when the range crosses the High line | – | conformal triage (this thesis) |
| Diabetes | – | yes (regular follow-up) | ADA 2025 |
| BMI (Asian cut-offs) | <18.5 or 23–32.4 | ≥32.5 | WHO 2004 |
| Score group | – | top study third with no single doctor-level factor | dataset tertile |

Suggestions are ordered by urgency, then by SHAP value, and each shows the score gain from reaching a healthy target (SBP 120, TC 180, BMI 22.9).

### 7.7 Verification

- **Backend (pytest, 33 tests):** bundle loads with matching library versions and its OLS equals `model.json`; formula, OLS equation and range; SHAP additivity for OLS, CatBoost and formula; triage rule; extrapolation flags; API answers and 422 errors (including NaN/Infinity).
- **Frontend (vitest, 24 tests):** models, SHAP additivity, triage, form parsing, all thresholds, English and Bangla text, API client fallback.
- **Server–browser parity:** identical results on 900 test cases (to 10⁻⁶).
- **Headless Chrome:** full flow landing → calculator → suggestions, results served by `POST /api/predict`, phone width in both languages, no console errors.

### 7.8 Running it

- Development: backend `uvicorn main:app --port 8000` + frontend `npm run dev` (http://localhost:5173).
- Defense (one window, no internet): `npm run build` once, then start only the backend and open http://localhost:8000.
- Deployment (planned): backend on Hugging Face Spaces / Render (Dockerfile included), frontend on Vercel with `VITE_API_URL`.

### 7.9 Open review points

1. Wording such as "heart risk" and "High risk" on the landing and suggestions pages conflicts with the thesis finding that the score is a dataset formula (ignores age, sex and smoking; data may not be real). Prefer "CAIR-CVD-2025 score" and "study group".
2. The "several factors together → ask a doctor" suggestion is triggered by a dataset tertile, not a clinical threshold.
3. The leakage audit and results are not shown in the current app; a short Research/About page would connect it to the thesis.

**Suggested thesis wording:** *"The trained lab-free models were saved from the notebook and served by a FastAPI backend that returns the score, its 90% conformal range, the cholesterol-test decision and exact SHAP explanations. A React frontend displays these results and falls back to an identical in-browser implementation; server and browser outputs were verified to agree on 900 test cases."*

---

## 8. Output Files

### 8.1 Notebook run (`run_20261109_134547`)

- **Tables:**
  - `02_missingness`
  - `03_descriptive_stats`, `03_correlation_matrix`
  - `04_leakage_audit`, `04_score_by_level`, `04b_formula_discovery_ols`
  - `05_discovered_constraints_fulldata`, `06_cdi_fill_counts`
  - `08_benchmark_foldwise`, `08_benchmark_summary`
  - `09_statistical_tests`
  - `10_labfree_vs_ceiling`, `11_conformal_triage`, `12_level_classification`
  - `13_permutation_importance_labfree`, `13_shap_labfree`
  - `14_holdout_results`, `14_holdout_predictions`, `14b_train_vs_test`, `14c_score_accuracy_style_metrics`
  - `14d_cdi_ablation_summary`, `14d_cdi_ablation_tests`, `14d_cdi_ablation_holdout_ols`
  - `16_1` to `16_6` XAI tables
- **Figures:**
  - EDA overview
  - benchmark MAE
  - lab-free ceiling
  - conformal intervals
  - level confusion matrix
  - permutation importance
  - SHAP summary
  - hold-out scatter with Bland–Altman plot
  - global SHAP, beeswarm, dependence and waterfall plots
- **Models:** `labfree_model.pkl`, `interface_bundle.pkl`, `model.json` (web app export)

### 8.2 Web application (`D:\defence\app`)

- `backend/`: `main.py` (FastAPI), `scoring.py` (models, range, triage, SHAP), `advice.py` (suggestions), `models_bundle.joblib`, `formula_baseline.json`, `make_baseline.py`, `requirements.txt`, `Dockerfile`, `tests/` (33 tests + `parity_cases.json`).
- `src/`: React app (`CalculatorPage`, `SuggestionsPage`, `LandingPage`, `Gauge`), `lib/formula.ts` and `lib/advice.ts` (browser fallback), `lib/api.ts`, `i18n.ts` (English/Bangla), `model.json`.
- Earlier versions: `cvd-triage-app.zip` (first React version), `cvd-streamlit-app.zip`, `D:\defence\cvd-screening-app-v1-full.zip` (15-input version).

---

## 9. Pending / Next Steps

- [ ] Run **Section 16.7** (lab-free v2 without AC and WHtR, plus grouped body-shape SHAP) and **16.8** (cleaned what-if table). The cells are written.
- [ ] Add a **data plausibility cell (4c)** to formally document the concerns in §2.4.
- [ ] Email the dataset authors (CAIR Lab, Daffodil International University) asking how the Risk Score and Risk Level were computed.
- [ ] Check the Kaggle notebooks on this dataset for prior discovery of the formula.
- [ ] **Web app:** address the review points in §7.9; deploy (Hugging Face Spaces + Vercel); take screenshots for the thesis.
- [ ] Update the outdated methodology doc, then write the thesis chapters.
- [ ] Optional:
  - external validation (e.g. the Zenodo CVD dataset, n = 328)
  - multiple classifiers for Risk Level
  - a CDI vs passive/deductive imputation comparison
  - per-sex triage results on the hold-out

---

## 10. Key References

- Nirob et al. (2025). *CAIR-CVD-2025 dataset.* Mendeley Data. https://data.mendeley.com/datasets/d9scg7j8fp/1
- Tasnim, S., et al. (2026). *Advancing Interpretable AI for Cardiovascular Risk Assessment: A Stacking Regression Approach.* MEDIN 3(3). https://ojs.bonviewpress.com/index.php/MEDIN/article/view/7812
- ShakibJoy. *cvd-assessment.* GitHub. https://github.com/ShakibJoy/cvd-assessment
- Sozol et al. (2026). Fang et al.
- Kapoor, S. & Narayanan, A. (2023). *Leakage and the reproducibility crisis in ML-based science.* Patterns.
- van der Loo, M. & de Jonge, E. *Deductive imputation* (R package `deductive`).
- van Buuren, S. *Flexible Imputation of Missing Data* (MICE, passive imputation).
- Nadeau, C. & Bengio, Y. (2003). *Inference for the generalization error.* Machine Learning.
- Angelopoulos, A. & Bates, S. *A gentle introduction to conformal prediction.*
- Lundberg, S. & Lee, S.-I. (2017). *A unified approach to interpreting model predictions (SHAP).* NeurIPS.
