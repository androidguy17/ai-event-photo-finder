---
title: FrameFind AI Event Photo Finder
emoji: 📸
colorFrom: green
colorTo: gray
sdk: docker
app_port: 7860
pinned: false
---

# FrameFind — Cloud-Hosted AI Event Photo Finder

A 100% cloud-hosted, full-stack web app designed for college and organization events whose high-resolution photos live in **access-restricted Microsoft OneDrive / SharePoint folders** behind institutional Microsoft 365 SSO.

Attendees open a mobile-friendly link (`/e/<event-slug>`) from WhatsApp, take or upload a single selfie (processed strictly in RAM and discarded immediately), and download **only** their matched full-resolution photos as a streamed `.zip`.

## Key Features

- **Multi-event Admin Dashboard (`/admin`)** protected by `ADMIN_PASSWORD` / `ADMIN_TOKEN` with shareable `/e/<slug>` URLs.
- **Three Ingestion Modes (No IT OAuth App Needed):**
  1. **OneDrive / SharePoint Public or Delegated Graph Link** (supports optional MSAL `Files.Read` OAuth).
  2. **Cloud-Hosted Authenticated Browser Sign-In (Playwright SSO)** — interactive Chromium login modal inside `/admin` plus encrypted Cookie-Editor / `storage_state.json` handoff. Passwords are never stored.
  3. **Direct `.zip` Upload or Cloud URL Fallback** (Google Drive, Dropbox, S3, R2, SharePoint zip links).
- **Zero-Bloat "Stream-and-Delete" Face Indexing:**
  - Downloads photos one by one into RAM/ephemeral temp, extracts 512-d L2-normalized InsightFace (`buffalo_l`) embeddings, stores a compressed ~300px WebP thumbnail (~15–25 KB), and immediately deletes the full-resolution image.
  - Resumable indexing (skips already-indexed files), skips corrupt/non-image files gracefully, and streams live progress via **SSE**.
- **Privacy-First Attendee Search & Streamed Downloads (`/e/<slug>`):**
  - Mobile-first selfie camera/upload, Strict / Balanced / Broad threshold presets (default `0.45`).
  - Selfies are decoded in memory and discarded immediately after matching — zero disk or DB persistence.
  - On-demand streamed `.zip` downloads (`zipstream-ng`) fetching only matched full-resolution images lazily one at a time.

## Quick Start (Docker Compose)

```bash
cp .env.example .env
# Edit .env to set ADMIN_PASSWORD and SESSION_SECRET
docker compose up --build
```

Open:
- Public event directory: `http://localhost:7860/`
- Admin dashboard: `http://localhost:7860/admin`
- Attendee link (per event): `http://localhost:7860/e/<event-slug>`

For NVIDIA GPU acceleration:
```bash
USE_GPU=true docker compose up --build
```

## Deploy to Hugging Face Spaces (Docker — Free CPU Tier)

1. Create a new Space on [huggingface.co/spaces](https://huggingface.co/spaces) with **SDK: Docker**.
2. Push this repository to the Space (the YAML frontmatter at the top of this README configures port `7860` automatically).
3. In **Space Settings → Variables and secrets**, add:
   - `ADMIN_PASSWORD` (secret)
   - `SESSION_SECRET` (secret, random 32+ chars)
   - `COOKIE_SECURE=true`

> **Tip:** Enable persistent storage on HF Spaces (or swap SQLite for Postgres) so your event index survives container rebuilds.

## Deploy to Google Cloud Run

### Option A: One-command CLI deploy
```bash
export PROJECT_ID="your-gcp-project-id"
export ADMIN_PASSWORD="your-strong-password"
chmod +x deploy_cloud_run.sh
./deploy_cloud_run.sh
```

### Option B: Cloud Build pipeline
Create secrets in Secret Manager (`epf-admin-password`, `epf-session-secret`), then run:
```bash
gcloud builds submit --config cloudbuild.yaml
```

## Environment Variables

| Variable | Default | Description |
| --- | --- | --- |
| `ADMIN_PASSWORD` | *(generated if unset)* | Password for `/admin` sign-in |
| `ADMIN_TOKEN` | `""` | Optional static Bearer token for scripts/CI |
| `SESSION_SECRET` | *(generated in `DATA_DIR`)* | Signs admin cookies & encrypts saved M365 browser sessions |
| `COOKIE_SECURE` | `false` | Set `true` behind HTTPS (Cloud Run / HF Spaces) |
| `DATA_DIR` | `/app/data` | Directory for SQLite DB & InsightFace model cache |
| `PORT` | `7860` | HTTP server port |
| `INSIGHTFACE_MODEL` | `buffalo_l` | InsightFace model pack |
| `FACE_DET_SIZE` | `640` | Detector input resolution |
| `FACE_ENGINE_PRELOAD` | `false` | Load InsightFace at startup instead of lazily |
| `DEFAULT_MIN_CONFIDENCE` | `0.5` | Default face detection confidence threshold |
| `DEFAULT_MATCH_THRESHOLD` | `0.45` | Default attendee cosine-similarity threshold |
| `THUMBNAIL_MAX_WIDTH` | `320` | Max width in px for stored WebP thumbnails |
| `THUMBNAIL_QUALITY` | `75` | WebP quality for preview thumbnails |
| `MSAL_CLIENT_ID` | `""` | Optional Azure AD app client ID for delegated Graph OAuth |
| `MSAL_TENANT_ID` | `common` | Optional Azure AD tenant ID |
| `MSAL_CLIENT_SECRET` | `""` | Optional confidential client secret |
| `MSAL_REDIRECT_URI` | `""` | OAuth callback URL (`https://<host>/api/admin/msal/callback`) |

## Running Automated Tests

```bash
cd backend
pytest -v
```
