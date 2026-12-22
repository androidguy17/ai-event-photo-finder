#!/usr/bin/env bash
set -euo pipefail

PROJECT_ID="${PROJECT_ID:-$(gcloud config get-value project 2>/dev/null || true)}"
REGION="${REGION:-asia-south1}"
SERVICE_NAME="${SERVICE_NAME:-ai-event-photo-finder}"
ADMIN_PASSWORD="${ADMIN_PASSWORD:-}"
SESSION_SECRET="${SESSION_SECRET:-$(openssl rand -base64 32)}"

if [[ -z "$PROJECT_ID" ]]; then
  echo "Error: set PROJECT_ID or run 'gcloud config set project <your-project-id>'"
  exit 1
fi

if [[ -z "$ADMIN_PASSWORD" ]]; then
  echo "Error: export ADMIN_PASSWORD='your-strong-password' before deploying."
  exit 1
fi

echo "Deploying ${SERVICE_NAME} to Google Cloud Run (${REGION}) in project ${PROJECT_ID}..."

gcloud run deploy "${SERVICE_NAME}" \
  --source . \
  --region "${REGION}" \
  --platform managed \
  --allow-unauthenticated \
  --memory 4Gi \
  --cpu 2 \
  --timeout 900 \
  --port 7860 \
  --set-env-vars "ADMIN_PASSWORD=${ADMIN_PASSWORD},SESSION_SECRET=${SESSION_SECRET},COOKIE_SECURE=true"

echo "Done! Share /e/<event-slug> with attendees and manage events at /admin."
