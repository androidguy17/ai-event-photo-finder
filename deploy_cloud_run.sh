#!/usr/bin/env bash
set -euo pipefail

# One-command Google Cloud Run deploy script for FrameFind (search-only mode
# with persistent SQLite backup/restore in a private Google Cloud Storage bucket).
#
# Usage in Google Cloud Shell (https://shell.cloud.google.com):
#   curl -4 -fsSL https://raw.githubusercontent.com/androidguy17/ai-event-photo-finder/main/deploy_cloud_run.sh -o deploy_gcp.sh && bash deploy_gcp.sh
#
# Optional overrides:
#   REGION=asia-south1 bash deploy_gcp.sh      # Deploy in Mumbai instead of us-central1
#   SERVICE_NAME=my-framefind bash deploy_gcp.sh
#   BUCKET_NAME=my-unique-bucket bash deploy_gcp.sh

REPO_URL="${REPO_URL:-https://github.com/androidguy17/ai-event-photo-finder.git}"
REPO_BRANCH="${REPO_BRANCH:-main}"
REGION="${REGION:-us-central1}"
SERVICE_NAME="${SERVICE_NAME:-framefind}"
AR_REPO="${AR_REPO:-framefind}"
MEMORY="${MEMORY:-4Gi}"
CPU="${CPU:-2}"
MIN_INSTANCES="${MIN_INSTANCES:-0}"
MAX_INSTANCES="${MAX_INSTANCES:-3}"
CONCURRENCY="${CONCURRENCY:-10}"
TIMEOUT="${TIMEOUT:-300}"
FACE_DET_SIZE="${FACE_DET_SIZE:-640}"
FACE_ENGINE_PRELOAD="${FACE_ENGINE_PRELOAD:-true}"

if ! command -v gcloud >/dev/null 2>&1; then
  echo "Error: gcloud CLI not found. Run this inside Google Cloud Shell (https://shell.cloud.google.com)."
  exit 1
fi

# 1. Resolve GCP project
PROJECT_ID="${PROJECT_ID:-$(gcloud config get-value project 2>/dev/null || true)}"
if [[ "$PROJECT_ID" == "(unset)" ]]; then
  PROJECT_ID=""
fi

if [[ -z "$PROJECT_ID" ]]; then
  echo "No active Google Cloud project selected. Available projects:"
  gcloud projects list --format="table(projectId,name)" || true
  echo ""
  read -rp "Enter the Project ID to deploy into: " PROJECT_ID
  PROJECT_ID="${PROJECT_ID//[[:space:]]/}"
  if [[ -z "$PROJECT_ID" ]]; then
    echo "Error: Project ID is required."
    exit 1
  fi
  gcloud config set project "$PROJECT_ID" >/dev/null
fi

PROJECT_ID_LOWER="$(printf '%s' "$PROJECT_ID" | tr '[:upper:]' '[:lower:]')"
BUCKET_NAME="${BUCKET_NAME:-framefind-db-${PROJECT_ID_LOWER}}"
GCS_DB_URI="gs://${BUCKET_NAME}/app.db"
IMAGE_TAG="$(date -u +%Y%m%d-%H%M%S)"
IMAGE_URI="${REGION}-docker.pkg.dev/${PROJECT_ID}/${AR_REPO}/app:${IMAGE_TAG}"

echo ""
echo "=== FrameFind -> Google Cloud Run ==="
echo "Project : ${PROJECT_ID}"
echo "Region  : ${REGION} (us-central1 maximizes Always Free tier + 5 GB GCS bucket)"
echo "Service : ${SERVICE_NAME} (${CPU} vCPU, ${MEMORY} RAM, min=${MIN_INSTANCES}, max=${MAX_INSTANCES})"
echo "DB Sync : ${GCS_DB_URI}"
echo ""

# 2. Prompt securely for admin password (never echoed or stored in repo)
if [[ -z "${ADMIN_PASSWORD:-}" ]]; then
  read -rsp "Create an Admin Password for /admin (input hidden): " ADMIN_PASSWORD
  echo ""
  if [[ -z "$ADMIN_PASSWORD" ]]; then
    echo "Error: Admin password cannot be empty."
    exit 1
  fi
  read -rsp "Confirm Admin Password: " ADMIN_PASSWORD_CONFIRM
  echo ""
  if [[ "$ADMIN_PASSWORD" != "$ADMIN_PASSWORD_CONFIRM" ]]; then
    echo "Error: Passwords did not match."
    exit 1
  fi
fi

# 3. Enable required APIs
echo "[1/6] Enabling Cloud Run, Cloud Build, Artifact Registry, and Storage APIs..."
if ! gcloud services enable \
  run.googleapis.com \
  cloudbuild.googleapis.com \
  artifactregistry.googleapis.com \
  storage.googleapis.com \
  --project "$PROJECT_ID"; then
  echo ""
  echo "Failed to enable APIs. Make sure Billing is linked to project '${PROJECT_ID}':"
  echo "  https://console.cloud.google.com/billing/linkedaccount?project=${PROJECT_ID}"
  exit 1
fi

PROJECT_NUMBER="$(gcloud projects describe "$PROJECT_ID" --format='value(projectNumber)')"
RUN_SA="${PROJECT_NUMBER}-compute@developer.gserviceaccount.com"

# 4. Ensure Artifact Registry repo exists
echo "[2/6] Preparing Artifact Registry repository '${AR_REPO}' in ${REGION}..."
if ! gcloud artifacts repositories describe "$AR_REPO" \
  --location "$REGION" \
  --project "$PROJECT_ID" >/dev/null 2>&1; then
  gcloud artifacts repositories create "$AR_REPO" \
    --repository-format=docker \
    --location="$REGION" \
    --description="FrameFind container images" \
    --project "$PROJECT_ID"
fi

# 5. Ensure private GCS bucket exists and grant Cloud Run access
echo "[3/6] Preparing private GCS bucket '${BUCKET_NAME}' for SQLite persistence..."
if ! gcloud storage buckets describe "gs://${BUCKET_NAME}" --project "$PROJECT_ID" >/dev/null 2>&1; then
  gcloud storage buckets create "gs://${BUCKET_NAME}" \
    --project "$PROJECT_ID" \
    --location "$REGION" \
    --uniform-bucket-level-access \
    --public-access-prevention
fi

gcloud storage buckets add-iam-policy-binding "gs://${BUCKET_NAME}" \
  --member="serviceAccount:${RUN_SA}" \
  --role="roles/storage.objectAdmin" \
  --quiet >/dev/null

# On brand-new GCP projects, the default compute SA used by Cloud Build no longer
# receives build/storage/logging roles automatically; grant them idempotently.
for role in \
  roles/cloudbuild.builds.builder \
  roles/artifactregistry.writer \
  roles/logging.logWriter \
  roles/storage.objectViewer; do
  gcloud projects add-iam-policy-binding "$PROJECT_ID" \
    --member="serviceAccount:${RUN_SA}" \
    --role="$role" \
    --condition=None \
    --quiet >/dev/null 2>&1 || true
done

# 6. Prepare source directory (works whether run from repo root or $HOME in Cloud Shell)
echo "[4/6] Fetching latest FrameFind source code..."
if [[ -f "./Dockerfile" && -f "./cloudbuild.yaml" && -d "./backend" ]]; then
  SRC_DIR="$(pwd)"
else
  SRC_DIR="${HOME}/ai-event-photo-finder"
  if [[ -d "${SRC_DIR}/.git" ]]; then
    git -C "$SRC_DIR" fetch origin "$REPO_BRANCH" --depth 1
    git -C "$SRC_DIR" checkout -f "$REPO_BRANCH"
    git -C "$SRC_DIR" reset --hard "origin/${REPO_BRANCH}"
  else
    git clone --depth 1 --branch "$REPO_BRANCH" "$REPO_URL" "$SRC_DIR"
  fi
fi

# 7. Preserve existing SESSION_SECRET on redeploy so admin sessions stay valid
if [[ -z "${SESSION_SECRET:-}" ]]; then
  EXISTING_SECRET="$(
    gcloud run services describe "$SERVICE_NAME" \
      --region "$REGION" \
      --project "$PROJECT_ID" \
      --format=json 2>/dev/null \
    | python3 -c '
import json, sys
try:
    data = json.load(sys.stdin)
    for env in data["spec"]["template"]["spec"]["containers"][0].get("env", []):
        if env.get("name") == "SESSION_SECRET" and env.get("value"):
            print(env["value"], end="")
            break
except Exception:
    pass
' || true
  )"
  if [[ -n "$EXISTING_SECRET" ]]; then
    SESSION_SECRET="$EXISTING_SECRET"
  else
    SESSION_SECRET="$(openssl rand -hex 32)"
  fi
fi

# 8. Build lightweight search-only image (no Playwright Chromium)
echo "[5/6] Building search-only Docker image (~4-6 min first time)..."
if ! gcloud builds submit "$SRC_DIR" \
  --project "$PROJECT_ID" \
  --config "${SRC_DIR}/cloudbuild.yaml" \
  --substitutions "_REGION=${REGION},_REPO=${AR_REPO},_TAG=${IMAGE_TAG},_USE_GPU=false,_INSTALL_PLAYWRIGHT=false"; then
  if command -v docker >/dev/null 2>&1; then
    echo ""
    echo "Cloud Build failed (often a new-project IAM propagation delay)."
    echo "Falling back to building & pushing directly with Docker in Cloud Shell..."
    gcloud auth configure-docker "${REGION}-docker.pkg.dev" --quiet
    docker build \
      --build-arg USE_GPU=false \
      --build-arg INSTALL_PLAYWRIGHT=false \
      -t "$IMAGE_URI" \
      "$SRC_DIR"
    docker push "$IMAGE_URI"
  else
    echo "Error: Cloud Build failed and docker is not available for fallback."
    exit 1
  fi
fi

# 9. Write safely escaped env-vars YAML and deploy to Cloud Run
ENV_FILE="$(mktemp /tmp/framefind_env_XXXXXX.yaml)"
trap 'rm -f "$ENV_FILE"' EXIT

ENV_FILE="$ENV_FILE" \
ADMIN_PASSWORD="$ADMIN_PASSWORD" \
SESSION_SECRET="$SESSION_SECRET" \
GCS_DB_URI="$GCS_DB_URI" \
FACE_DET_SIZE="$FACE_DET_SIZE" \
FACE_ENGINE_PRELOAD="$FACE_ENGINE_PRELOAD" \
python3 - <<'PY'
import json, os
values = {
    "ADMIN_PASSWORD": os.environ["ADMIN_PASSWORD"],
    "SESSION_SECRET": os.environ["SESSION_SECRET"],
    "COOKIE_SECURE": "true",
    "SEARCH_ONLY_MODE": "true",
    "GCS_DB_URI": os.environ["GCS_DB_URI"],
    "INSIGHTFACE_MODEL": "buffalo_l",
    "FACE_DET_SIZE": os.environ["FACE_DET_SIZE"],
    "FACE_ENGINE_PRELOAD": os.environ["FACE_ENGINE_PRELOAD"],
}
with open(os.environ["ENV_FILE"], "w", encoding="utf-8") as f:
    for k, v in values.items():
        f.write(f"{k}: {json.dumps(v)}\n")
PY

echo "[6/6] Deploying '${SERVICE_NAME}' to Google Cloud Run (scales to zero when idle)..."
gcloud run deploy "$SERVICE_NAME" \
  --project "$PROJECT_ID" \
  --image "$IMAGE_URI" \
  --region "$REGION" \
  --platform managed \
  --allow-unauthenticated \
  --memory "$MEMORY" \
  --cpu "$CPU" \
  --min-instances "$MIN_INSTANCES" \
  --max-instances "$MAX_INSTANCES" \
  --concurrency "$CONCURRENCY" \
  --timeout "$TIMEOUT" \
  --port 7860 \
  --env-vars-file "$ENV_FILE" \
  --quiet

SERVICE_URL="$(gcloud run services describe "$SERVICE_NAME" --region "$REGION" --project "$PROJECT_ID" --format='value(status.url)')"

echo ""
echo "=========================================================="
echo "FrameFind is LIVE on Google Cloud Run!"
echo "  Admin Panel : ${SERVICE_URL}/admin"
echo "  Health Check: ${SERVICE_URL}/api/health"
echo "  DB Backup   : ${GCS_DB_URI}"
echo ""
echo "Next steps:"
echo "  1. On your Mac, run 'git pull' inside ai-event-photo-finder"
echo "     and click 'Export Bundle' on your event in local /admin."
echo "  2. Open ${SERVICE_URL}/admin, sign in with your password,"
echo "     and click 'Import' to upload the .framefind.zip bundle."
echo "  3. Share ${SERVICE_URL}/e/<event-slug> with attendees!"
echo ""
echo "Note: Because min-instances=0 (to stay free when idle), the"
echo "very first visit after sleeping takes ~15-25s to wake up."
echo "=========================================================="
