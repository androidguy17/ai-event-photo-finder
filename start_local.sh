#!/usr/bin/env bash
set -euo pipefail

# One-command local launcher for youFinder (AI Event Photo Finder).
# Usage:
#   ./start_local.sh                 Build frontend if needed & serve app on http://localhost:7860
#   ./start_local.sh --dev           Run backend (--reload) + Vite dev server (http://localhost:5173)
#   ./start_local.sh --build         Force rebuild frontend/dist before starting
#   ./start_local.sh --reinstall     Reinstall Python and npm dependencies
#   ./start_local.sh --no-playwright Skip Playwright Chromium installation
#   ./start_local.sh --help          Show this help message

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
BACKEND_DIR="${ROOT_DIR}/backend"
FRONTEND_DIR="${ROOT_DIR}/frontend"
VENV_DIR="${BACKEND_DIR}/.venv"

DEV_MODE=false
FORCE_BUILD=false
FORCE_REINSTALL=false
INSTALL_PLAYWRIGHT=true

usage() {
  cat <<'EOF'
youFinder — Local Startup Script

Usage:
  ./start_local.sh [options]

Options:
  --dev            Run FastAPI (--reload) on PORT (default 7860) and Vite dev
                   server with hot reload on http://localhost:5173
  --build          Force rebuild of frontend/dist before launching
  --reinstall      Reinstall Python (pip) and frontend (npm) dependencies
  --no-playwright  Skip installing Playwright Chromium (useful if you only
                   use ZIP imports or already-indexed bundles)
  -h, --help       Show this help message and exit

Environment overrides:
  PORT             HTTP port for the FastAPI backend (default: 7860)
  DATA_DIR         Directory for SQLite DB & model cache (default: ./backend/data)
  FRONTEND_DIST    Built frontend directory (default: ./frontend/dist)
EOF
}

while [[ $# -gt 0 ]]; do
  case "$1" in
    --dev)
      DEV_MODE=true
      shift
      ;;
    --build)
      FORCE_BUILD=true
      shift
      ;;
    --reinstall)
      FORCE_REINSTALL=true
      shift
      ;;
    --no-playwright)
      INSTALL_PLAYWRIGHT=false
      shift
      ;;
    -h|--help)
      usage
      exit 0
      ;;
    *)
      echo "Unknown option: $1" >&2
      echo "Run './start_local.sh --help' for usage." >&2
      exit 1
      ;;
  esac
done

# 1. Check required runtimes
PYTHON_BIN=""
for candidate in python3.12 python3.11 python3.13 python3.10 python3; do
  if command -v "$candidate" >/dev/null 2>&1; then
    PYTHON_BIN="$candidate"
    break
  fi
done

if [[ -z "$PYTHON_BIN" ]]; then
  echo "Error: Python 3.10+ is required. Install it from https://www.python.org/downloads/ or via Homebrew ('brew install python')." >&2
  exit 1
fi

if ! command -v node >/dev/null 2>&1 || ! command -v npm >/dev/null 2>&1; then
  echo "Error: Node.js 18+ and npm are required. Install them from https://nodejs.org/ or via Homebrew ('brew install node')." >&2
  exit 1
fi

echo "==> Using Python: $($PYTHON_BIN --version)"
echo "==> Using Node.js: $(node --version)"

# 2. Ensure .env exists with local-safe DATA_DIR (never modify an existing .env)
if [[ ! -f "${ROOT_DIR}/.env" && -f "${ROOT_DIR}/.env.example" ]]; then
  echo "==> Creating .env from .env.example (with local DATA_DIR default)..."
  sed 's|^DATA_DIR=/app/data$|# DATA_DIR=./backend/data|' "${ROOT_DIR}/.env.example" > "${ROOT_DIR}/.env"
fi

# 3. Create Python virtual environment if needed
if [[ ! -x "${VENV_DIR}/bin/python" ]]; then
  echo "==> Creating Python virtual environment in backend/.venv..."
  "$PYTHON_BIN" -m venv "$VENV_DIR"
fi

VENV_PYTHON="${VENV_DIR}/bin/python"

# Helper for SHA-256 hash of requirements.txt
file_sha256() {
  local target="$1"
  if command -v sha256sum >/dev/null 2>&1; then
    sha256sum "$target" | awk '{print $1}'
  elif command -v shasum >/dev/null 2>&1; then
    shasum -a 256 "$target" | awk '{print $1}'
  else
    "$VENV_PYTHON" -c 'import hashlib, sys; print(hashlib.sha256(open(sys.argv[1], "rb").read()).hexdigest())' "$target"
  fi
}

REQ_FILE="${BACKEND_DIR}/requirements.txt"
REQ_HASH_FILE="${VENV_DIR}/.req_hash"
CURRENT_REQ_HASH="$(file_sha256 "$REQ_FILE")"
STORED_REQ_HASH=""
if [[ -f "$REQ_HASH_FILE" ]]; then
  STORED_REQ_HASH="$(cat "$REQ_HASH_FILE" 2>/dev/null || true)"
fi

if [[ "$FORCE_REINSTALL" == true || "$CURRENT_REQ_HASH" != "$STORED_REQ_HASH" ]]; then
  echo "==> Installing Python dependencies from backend/requirements.txt..."
  "$VENV_PYTHON" -m pip install --upgrade pip -q
  "$VENV_PYTHON" -m pip install -r "$REQ_FILE"
  printf '%s' "$CURRENT_REQ_HASH" > "$REQ_HASH_FILE"
else
  echo "==> Python dependencies are up to date."
fi

# 4. Install Playwright Chromium once (optional)
PW_MARKER="${VENV_DIR}/.playwright_ok"
if [[ "$INSTALL_PLAYWRIGHT" == true ]]; then
  if [[ "$FORCE_REINSTALL" == true || ! -f "$PW_MARKER" ]]; then
    echo "==> Ensuring Playwright Chromium is installed (for Microsoft 365 SSO indexing)..."
    if "$VENV_PYTHON" -m playwright install chromium; then
      touch "$PW_MARKER"
    else
      echo "Warning: Could not install Playwright Chromium (offline or network issue)." >&2
      echo "         You can still run the app and use ZIP/bundle imports, or retry later." >&2
    fi
  fi
fi

# 5. Install frontend dependencies if missing or --reinstall
if [[ "$FORCE_REINSTALL" == true || ! -d "${FRONTEND_DIR}/node_modules" ]]; then
  echo "==> Installing frontend dependencies..."
  (cd "$FRONTEND_DIR" && npm install --no-audit --no-fund)
fi

# 6. Export local-safe defaults (take precedence over .env setdefault calls)
export DATA_DIR="${DATA_DIR:-${BACKEND_DIR}/data}"
export FRONTEND_DIST="${FRONTEND_DIST:-${FRONTEND_DIR}/dist}"
export INSIGHTFACE_HOME="${INSIGHTFACE_HOME:-${DATA_DIR}/insightface}"
export PORT="${PORT:-7860}"

mkdir -p "$DATA_DIR" "$INSIGHTFACE_HOME"

if [[ "$DEV_MODE" == true ]]; then
  echo ""
  echo "==> Starting youFinder in DEV mode..."
  echo "    Backend API : http://localhost:${PORT}/api/health"
  echo "    Frontend UI : http://localhost:5173/"
  echo "    Admin Panel : http://localhost:5173/admin"
  echo "    Data Dir    : ${DATA_DIR}"
  echo "    Press Ctrl+C to stop both servers."
  echo ""

  (cd "$BACKEND_DIR" && exec "$VENV_PYTHON" -m uvicorn app.main:app --host 0.0.0.0 --port "$PORT" --reload) &
  BACKEND_PID=$!

  cleanup() {
    if kill -0 "$BACKEND_PID" 2>/dev/null; then
      echo ""
      echo "==> Stopping backend server (PID ${BACKEND_PID})..."
      kill "$BACKEND_PID" 2>/dev/null || true
      wait "$BACKEND_PID" 2>/dev/null || true
    fi
  }
  trap cleanup EXIT INT TERM

  cd "$FRONTEND_DIR"
  npm run dev
else
  if [[ "$FORCE_BUILD" == true || ! -f "${FRONTEND_DIR}/dist/index.html" ]]; then
    echo "==> Building frontend production bundle..."
    (cd "$FRONTEND_DIR" && npm run build)
  else
    echo "==> Using existing frontend/dist (pass --build to rebuild)."
  fi

  echo ""
  echo "=========================================================="
  echo "youFinder is starting locally!"
  echo "  Event Gallery : http://localhost:${PORT}/"
  echo "  Admin Console : http://localhost:${PORT}/admin"
  echo "  Health Check  : http://localhost:${PORT}/api/health"
  echo "  Data Dir      : ${DATA_DIR}"
  echo "  Note: If ADMIN_PASSWORD is not set in .env, check the"
  echo "        startup log below for the temporary password."
  echo "=========================================================="
  echo ""

  cd "$BACKEND_DIR"
  exec "$VENV_PYTHON" -m uvicorn app.main:app --host 0.0.0.0 --port "$PORT"
fi
