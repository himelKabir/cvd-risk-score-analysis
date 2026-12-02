# API only, for Hugging Face Spaces (Docker) or Render.   docker build -t cvd-api .   (from this folder)
# Set CORS_ORIGINS to the web app's address, e.g. https://cvd-score.vercel.app
FROM python:3.13-slim
WORKDIR /app
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
COPY scoring.py advice.py main.py models_bundle.joblib formula_baseline.json ./
ENV PORT=7860
EXPOSE 7860
CMD ["sh", "-c", "uvicorn main:app --host 0.0.0.0 --port ${PORT}"]
