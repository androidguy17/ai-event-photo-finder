<div align="center">

<img src="frontend/public/favicon.svg" width="76" height="76" alt="youFinder logo" />

# youFinder — AI Event Photo Finder

**Drop a quick selfie and pull every full-HD campus event photo you're in — in seconds.**

Built for college and community events whose high-resolution galleries live inside **Microsoft OneDrive / SharePoint folders** (even behind institutional Microsoft 365 SSO) or direct `.zip` archives.

![Python](https://img.shields.io/badge/Python-3.12-3776AB?logo=python&logoColor=white)
![FastAPI](https://img.shields.io/badge/FastAPI-0.115+-009688?logo=fastapi&logoColor=white)
![React](https://img.shields.io/badge/React-18-61DAFB?logo=react&logoColor=black)
![InsightFace](https://img.shields.io/badge/InsightFace-buffalo__l-FF6F00)
![Docker](https://img.shields.io/badge/Docker-ready-2496ED?logo=docker&logoColor=white)
![Cloud Run](https://img.shields.io/badge/Google_Cloud_Run-ready-4285F4?logo=googlecloud&logoColor=white)

<br />

<img src="docs/screenshots/landing-hero.png" alt="youFinder interactive 35mm AI Cam landing hero" width="100%" />

</div>

---

## Visual Tour

### Live Event Albums & Polaroid Gallery
Browse active event albums from a mobile-friendly directory built for instant WhatsApp sharing.

<p align="center">
  <img src="docs/screenshots/landing-events.png" alt="youFinder event albums and Polaroid gallery" width="100%" />
</p>

### Multi-Angle Selfie Search & Mobile Experience

<table>
  <tr>
    <th align="center">Attendee Selfie Search (Desktop)</th>
    <th align="center">Mobile-First Hero</th>
  </tr>
  <tr>
    <td align="center" valign="top">
      <img src="docs/screenshots/attendee-search.png" alt="youFinder attendee selfie search page" width="600" />
    </td>
    <td align="center" valign="top">
      <img src="docs/screenshots/landing-mobile.png" alt="youFinder mobile hero view" width="240" />
    </td>
  </tr>
</table>

> *Screenshots use demo album data and illustrated artwork only.*

---

## Key Features

- **Interactive Landing Page & Event Directory (`/`)** — 35mm AI Cam hero, animated filmstrip & Polaroid clothesline backdrop, live campus photo count, and direct WhatsApp share card.
- **Multi-Angle Selfie Search (`/e/<slug>`)** — Upload up to **3 selfie angles** per search with native `.heic` / `.heif` support (including RAM-only `/api/preview-image` live previews for Chrome/Firefox), guarded horizontal-flip TTA for better recall, and **Strict (`0.50`) / Balanced (`0.40`) / Broad (`0.32`)** match sensitivity presets.
- **Progressive Full-HD Lightbox & Streamed Downloads** — View matched previews instantly, load full-resolution originals inside the lightbox (with on-the-fly HEIC/TIFF-to-JPEG conversion for inline viewing), save single photos with one tap, stream selected photos as an on-demand `.zip` (`zipstream-ng`), or jump straight to the album's **"Show All Photos"** folder.
- **Zero-Bloat "Stream-and-Delete" Face Indexing** — Downloads photos into memory one batch at a time, extracts 512-d L2-normalized **InsightFace (`buffalo_l`)** embeddings with automatic **CUDA / Apple CoreML / CPU** acceleration, stores only a compact ~320px WebP thumbnail, and discards the full-resolution image immediately. Resumable indexing streams live progress via **SSE**.
- **Three Flexible Ingestion Modes (No IT OAuth App Needed)**
  1. **OneDrive / SharePoint Link** — Public or delegated Graph link (optional MSAL `Files.Read` OAuth).
  2. **Cloud-Hosted Microsoft 365 SSO (Playwright)** — Interactive Chromium login modal inside `/admin`, encrypted Cookie-Editor / `storage_state.json` import, plus optional automated sliding session renewal.
  3. **Direct `.zip` Upload or URL** — Google Drive, Dropbox, S3, R2, or SharePoint `.zip` links.
- **1-Click Bundle Export & Import** — Index fast on your Mac or GPU machine, export a single event (`.framefind.zip`) or entire workspace (`.framefind-all.zip`), and import it into a lightweight `SEARCH_ONLY_MODE=true` cloud deployment.
- **Admin Console (`/admin`)** — Protected by `ADMIN_PASSWORD` / `ADMIN_TOKEN`, with event management, indexing controls, site-wide & per-event analytics (visits, searches, downloads, album leaderboard), and optional GCS SQLite persistence (`GCS_DB_URI`).

---

## Run Locally (One-Command Script)

### Prerequisites
- **Python 3.10+**
- **Node.js 18+** & **npm**

### Start the App
Clone the repository and run [`start_local.sh`](start_local.sh):

```bash
git clone https://github.com/androidguy17/ai-event-photo-finder.git
cd ai-event-photo-finder
chmod +x start_local.sh
./start_local.sh
```

What `start_local.sh` handles automatically:
1. Creates `.env` from `.env.example` (if missing) with a local-safe `DATA_DIR` (`./backend/data`) — never overwrites an existing `.env`.
2. Creates `backend/.venv` and installs Python dependencies only on first run or when `backend/requirements.txt` changes.
3. Installs Playwright Chromium once for Microsoft 365 SSO indexing (skip with `--no-playwright`).
4. Installs frontend packages and builds `frontend/dist` (or runs Vite HMR in `--dev` mode).
5. Starts the app on `http://localhost:7860`.

### Script Options

| Flag | Description |
| --- | --- |
| *(none)* | Build `frontend/dist` if missing and serve the full app at `http://localhost:7860` |
| `--dev` | Run FastAPI (`--reload` on `:7860`) and Vite dev server with hot reload at `http://localhost:5173` |
| `--build` | Force rebuild of `frontend/dist` before starting |
| `--reinstall` | Reinstall Python (`pip`) and frontend (`npm`) dependencies |
| `--no-playwright` | Skip Playwright Chromium installation (useful for ZIP/bundle-only setups) |
| `-h`, `--help` | Show usage help |

### Local URLs

| Page | Default Mode | `--dev` Mode |
| --- | --- | --- |
| Public event directory | `http://localhost:7860/` | `http://localhost:5173/` |
| Admin console | `http://localhost:7860/admin` | `http://localhost:5173/admin` |
| Event search page | `http://localhost:7860/e/<event-slug>` | `http://localhost:5173/e/<event-slug>` |
| Health check | `http://localhost:7860/api/health` | `http://localhost:7860/api/health` |

> **Admin password:** Set `ADMIN_PASSWORD` in `.env` for a permanent login. If left unset, a temporary password is generated and printed in the startup logs.

---

## Quick Start (Docker Compose)

```bash
cp .env.example .env
# Edit .env to set ADMIN_PASSWORD and SESSION_SECRET
docker compose up --build
```

For NVIDIA GPU acceleration:

```bash
USE_GPU=true docker compose up --build
```

Open `http://localhost:7860/` (public gallery) or `http://localhost:7860/admin` (admin console).

---

## Cloud Deployment

### Google Cloud Run (Recommended — scales to zero)
Builds a lightweight search-only image (`INSTALL_PLAYWRIGHT=false`) and backs up SQLite to a private Google Cloud Storage bucket (`GCS_DB_URI`):

```bash
# Run in Google Cloud Shell or with gcloud CLI configured
export PROJECT_ID="your-gcp-project-id"
export ADMIN_PASSWORD="your-strong-password"
chmod +x deploy_cloud_run.sh
./deploy_cloud_run.sh
```

Or build via Cloud Build:

```bash
gcloud builds submit --config cloudbuild.yaml
```

### Other Deployment Scripts
- **AWS EC2 / VM:** [`deploy_aws.sh`](deploy_aws.sh)
- **Oracle Cloud VM:** [`deploy_oracle.sh`](deploy_oracle.sh)
- **Hugging Face Spaces:** Synced via [`.github/workflows/deploy_hf.yml`](.github/workflows/deploy_hf.yml) when `HF_SPACE_ID` and `HF_TOKEN` are configured in GitHub repository settings (add `ADMIN_PASSWORD`, `SESSION_SECRET`, and `COOKIE_SECURE=true` as Space secrets).

---

## Data Persistence & Safe Updates

- **Git pushes never touch your live data:** `data/`, `backend/data/`, `.env`, and `*.db` are gitignored.
- **Cloud Run persistence:** When `GCS_DB_URI` is set (e.g., `gs://framefind-db-<project>/app.db`), the SQLite database — including events, face embeddings, analytics, and saved search selfies — is restored on container startup and automatically backed up to GCS after changes (batched within ~90s and flushed on graceful shutdown).
- **Bundle re-imports preserve analytics & selfies:** Replacing an event via `.framefind.zip` updates the event metadata, `photos`, and `faces` in place without deleting `search_selfies` or `analytics_events`.

---

## Environment Variables

| Variable | Default | Description |
| --- | --- | --- |
| `ADMIN_PASSWORD` | *(generated if unset)* | Password for `/admin` sign-in |
| `ADMIN_TOKEN` | `""` | Optional static Bearer token for scripts/CI |
| `SESSION_SECRET` | *(persisted in `DATA_DIR`)* | Signs admin cookies & encrypts saved M365 browser sessions |
| `COOKIE_SECURE` | `false` | Set `true` behind HTTPS (Cloud Run / HF Spaces) |
| `DATA_DIR` | `/app/data` | Directory for SQLite DB & InsightFace cache (`./backend/data` via `start_local.sh`) |
| `PORT` | `7860` | HTTP server port |
| `SEARCH_ONLY_MODE` | `false` | Disable in-cloud Playwright indexing for lightweight deploys |
| `GCS_DB_URI` | `""` | Optional `gs://<bucket>/app.db` for automatic Cloud Run SQLite backup/restore |
| `INSIGHTFACE_MODEL` | `buffalo_l` | InsightFace model pack |
| `FACE_DET_SIZE` | `960` | Detector input resolution (`640` in `deploy_cloud_run.sh`) |
| `FACE_ENGINE_PRELOAD` | `false` | Load InsightFace at startup instead of lazily |
| `DEFAULT_MIN_CONFIDENCE` | `0.5` | Default face detection confidence threshold |
| `DEFAULT_MATCH_THRESHOLD` | `0.40` | Default attendee cosine-similarity threshold (`Balanced` preset) |
| `INDEX_CONCURRENCY` | `6` | Parallel photo download/decode workers during indexing |
| `INDEX_USE_PREVIEW` | `true` | Prefer high-res SharePoint previews when large enough to speed up indexing |
| `THUMBNAIL_MAX_WIDTH` | `320` | Max width in px for stored WebP thumbnails |
| `THUMBNAIL_QUALITY` | `75` | WebP quality for preview thumbnails |
| `M365_AUTO_EMAIL` | `""` | Optional M365 email for automated sliding session renewal (env only) |
| `M365_AUTO_PASSWORD` | `""` | Optional M365 password for automated session renewal (env only) |
| `SESSION_KEEPALIVE_INTERVAL_SECONDS` | `14400` | Interval (seconds) for background session keep-alive checks |
| `MSAL_CLIENT_ID` | `""` | Optional Azure AD app client ID for delegated Graph OAuth |
| `MSAL_TENANT_ID` | `common` | Optional Azure AD tenant ID |
| `MSAL_CLIENT_SECRET` | `""` | Optional confidential client secret |
| `MSAL_REDIRECT_URI` | `""` | OAuth callback URL (`https://<host>/api/admin/msal/callback`) |

---

## Running Tests

```bash
cd backend
.venv/bin/pytest -v
```

*(If using a custom Python environment, run `pytest -v` from `backend/`.)*
