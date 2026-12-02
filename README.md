# CVD Risk Score Analysis (CAIR-CVD-2025)

B.Sc. thesis project, Department of CSE, Daffodil International University.

This repository holds the analysis notebook, the trained models and a web app that predicts a cardiovascular disease (CVD) risk score from the Bangladeshi **CAIR-CVD-2025** dataset.

## Key findings

- **The dataset's CVD Risk Score is a deterministic formula.** A leakage audit recovered it exactly (R² = 1.000):
  `score = 0.2 × BMI + 0.02 × Total Cholesterol + 0.05 × Systolic BP + 2 × Diabetes`
- **Lab-free estimate.** Without a cholesterol blood test, an OLS model predicts the score from age, sex, weight, height, BMI, blood pressure and diabetes (hold-out R² ≈ 0.79), with a split-conformal 90 % prediction range.
- **Cholesterol-test triage.** If the 90 % range crosses the High-risk line, the app recommends a cholesterol test; otherwise the risk group is already decided.
- **Explainability.** Exact SHAP values for every prediction.

See [`docs/CAIR_CVD_Thesis_Work_Summary.md`](docs/CAIR_CVD_Thesis_Work_Summary.md) for the full write-up.

## Repository layout

```
cvd-risk-score-analysis/
├── notebooks/
│   └── CAIR_CVD_CDI_Pipeline_v2_XAI_UI.ipynb   # full pipeline (Google Colab)
├── app/                                       # web app
│   ├── src/                                   # React + TypeScript frontend
│   ├── backend/                               # FastAPI backend + trained models
│   │   └── models_bundle.joblib               # models exported by the notebook
│   └── README.md                              # how to run the app
├── docs/
│   └── CAIR_CVD_Thesis_Work_Summary.md
└── data/
    └── README.md                              # how to get the dataset
```

## Quick start

**Notebook:** open `notebooks/CAIR_CVD_CDI_Pipeline_v2_XAI_UI.ipynb` in Google Colab, put `Dataset.csv` in your Drive folder (see [`data/README.md`](data/README.md)) and run all cells.

**Web app** (needs Node.js 20+ and Python 3.13):

```bash
# backend
cd app/backend
py -3.13 -m venv .venv
.venv\Scripts\python -m pip install -r requirements.txt
.venv\Scripts\python -m uvicorn main:app --port 8000

# frontend (in a second terminal)
cd app
npm install
npm run dev
```

More detail is in [`app/README.md`](app/README.md).

## Dataset

CAIR-CVD-2025, Mendeley Data, DOI [10.17632/d9scg7j8fp.1](https://doi.org/10.17632/d9scg7j8fp.1). Collected at Jamalpur Medical College Hospital, Bangladesh (Jan 2024 – Jan 2025); 1,529 patients × 22 columns.

## Team

- Md. Borhan Uddin Himel ([himelKabir](https://github.com/himelKabir))
- Khairul Bashar Siam ([kb-siam](https://github.com/kb-siam))

Supervisor: Dr. Naznin Sultana

> This app is a research demo, not a medical device. It does not replace advice from a doctor.
