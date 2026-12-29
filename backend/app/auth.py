"""Admin authentication using timing-safe password/token verification and HMAC sessions."""

from __future__ import annotations

import base64
import hashlib
import hmac
import json
import time
from typing import Any

from fastapi import Depends, HTTPException, Request, Response, status

from app.config import Settings, settings

ADMIN_COOKIE_NAME = "epf_admin_session"


def _b64url_encode(data: bytes) -> str:
    return base64.urlsafe_b64encode(data).rstrip(b"=").decode("ascii")


def _b64url_decode(data: str) -> bytes:
    padding = "=" * (-len(data) % 4)
    return base64.urlsafe_b64decode(data + padding)


def _sign(payload_b64: str, secret: str) -> str:
    sig = hmac.new(
        secret.encode("utf-8"), payload_b64.encode("ascii"), hashlib.sha256
    ).digest()
    return _b64url_encode(sig)


def verify_admin_secret(
    candidate: str,
    cfg: Settings = settings,
    *,
    db_override_password: str = "",
) -> bool:
    if not candidate:
        return False
    valid = False
    active_password = db_override_password or cfg.admin_password
    if active_password:
        valid = hmac.compare_digest(candidate, active_password) or valid
    if cfg.admin_token:
        valid = hmac.compare_digest(candidate, cfg.admin_token) or valid
    return valid


def create_session_token(cfg: Settings = settings, role: str = "admin") -> str:
    now = int(time.time())
    payload = {
        "sub": role,
        "iat": now,
        "exp": now + cfg.session_ttl_seconds,
    }
    payload_b64 = _b64url_encode(json.dumps(payload, separators=(",", ":")).encode("utf-8"))
    signature = _sign(payload_b64, cfg.session_secret)
    return f"{payload_b64}.{signature}"


def verify_session_token(token: str, cfg: Settings = settings) -> dict[str, Any] | None:
    if not token or "." not in token:
        return None
    parts = token.split(".", 1)
    if len(parts) != 2:
        return None
    payload_b64, signature = parts
    expected_sig = _sign(payload_b64, cfg.session_secret)
    if not hmac.compare_digest(signature, expected_sig):
        return None
    try:
        payload = json.loads(_b64url_decode(payload_b64).decode("utf-8"))
    except (ValueError, UnicodeDecodeError):
        return None
    if int(payload.get("exp", 0)) < int(time.time()):
        return None
    return payload


def extract_token_from_request(request: Request) -> str | None:
    auth_header = request.headers.get("Authorization", "")
    if auth_header.startswith("Bearer "):
        token = auth_header[7:].strip()
        if token:
            return token
    cookie_token = request.cookies.get(ADMIN_COOKIE_NAME)
    if cookie_token:
        return cookie_token.strip()
    query_token = request.query_params.get("token")
    if query_token:
        return query_token.strip()
    return None


def is_admin_authenticated(request: Request, cfg: Settings = settings) -> bool:
    token = extract_token_from_request(request)
    if not token:
        return False
    # Allow direct static ADMIN_TOKEN via Bearer header or query (helpful for SSE / scripts)
    if cfg.admin_token and hmac.compare_digest(token, cfg.admin_token):
        return True
    if cfg.admin_password and hmac.compare_digest(token, cfg.admin_password):
        # Allow header Bearer only with password? Keep strict: only accept signed session token or ADMIN_TOKEN.
        return False
    return verify_session_token(token, cfg) is not None


def get_active_settings(request: Request) -> Settings:
    return getattr(request.app.state, "settings", settings)


def require_admin(request: Request, cfg: Settings = Depends(get_active_settings)) -> dict[str, Any]:
    if not is_admin_authenticated(request, cfg):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Admin authentication required.",
        )
    return {"role": "admin"}


def set_admin_cookie(response: Response, token: str, cfg: Settings = settings) -> None:
    response.set_cookie(
        key=ADMIN_COOKIE_NAME,
        value=token,
        max_age=cfg.session_ttl_seconds,
        httponly=True,
        samesite="lax",
        secure=cfg.cookie_secure,
        path="/",
    )


def clear_admin_cookie(response: Response) -> None:
    response.delete_cookie(key=ADMIN_COOKIE_NAME, path="/")
