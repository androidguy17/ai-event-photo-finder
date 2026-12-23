# ---- Stage 1: Build mobile-first React/Vite frontend ----
FROM node:22-slim AS frontend-builder

WORKDIR /frontend
COPY frontend/package.json ./
RUN npm install --no-audit --no-fund
COPY frontend/ ./
RUN npm run build

# ---- Stage 2: Python 3.12 + FastAPI + InsightFace + Playwright ----
FROM python:3.12-slim-bookworm AS runtime

ARG USE_GPU=false
ARG INSTALL_PLAYWRIGHT=true

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PIP_NO_CACHE_DIR=1 \
    DATA_DIR=/app/data \
    FRONTEND_DIST=/app/frontend_dist \
    INSIGHTFACE_HOME=/app/data/insightface \
    PLAYWRIGHT_BROWSERS_PATH=/ms-playwright \
    PORT=7860

WORKDIR /app

# System dependencies for OpenCV headless, InsightFace build, and Playwright Chromium
RUN apt-get update && apt-get install -y --no-install-recommends \
    build-essential \
    libgl1 \
    libglib2.0-0 \
    libsm6 \
    libxext6 \
    libxrender1 \
    curl \
    ca-certificates \
    && rm -rf /var/lib/apt/lists/*

COPY backend/requirements.txt ./requirements.txt
RUN pip install --upgrade pip \
    && pip install -r requirements.txt \
    && if [ "$USE_GPU" = "true" ]; then \
         pip uninstall -y onnxruntime && pip install onnxruntime-gpu>=1.19.0; \
       fi \
    && apt-get purge -y --auto-remove build-essential \
    && rm -rf /var/lib/apt/lists/*

# Install Playwright Chromium browser for cloud-hosted Microsoft 365 SSO sign-in
# (set --build-arg INSTALL_PLAYWRIGHT=false for lightweight search-only cloud deploys)
RUN mkdir -p /ms-playwright \
    && if [ "$INSTALL_PLAYWRIGHT" = "true" ]; then \
         apt-get update && apt-get install -y --no-install-recommends libatomic1 \
         && playwright install chromium \
         && playwright install-deps chromium \
         && rm -rf /var/lib/apt/lists/*; \
       fi

# Copy backend code and compiled frontend bundle
COPY backend/ ./backend/
COPY --from=frontend-builder /frontend/dist ./frontend_dist

# Prepare persistent writable directory (HF Spaces runs as UID 1000)
RUN mkdir -p /app/data/insightface \
    && useradd -m -u 1000 appuser || true \
    && chown -R 1000:1000 /app /ms-playwright

WORKDIR /app/backend
USER 1000

EXPOSE 7860

HEALTHCHECK --interval=30s --timeout=5s --start-period=15s --retries=3 \
    CMD curl -fsS http://127.0.0.1:${PORT:-7860}/api/health || exit 1

CMD ["sh", "-c", "exec uvicorn app.main:app --host 0.0.0.0 --port ${PORT:-7860} --workers 1"]
