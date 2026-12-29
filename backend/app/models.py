"""Pydantic schemas for requests and responses."""

from __future__ import annotations

import re
from typing import Any, Literal

from pydantic import BaseModel, Field, field_validator

SLUG_PATTERN = re.compile(r"^[a-z0-9][a-z0-9-]{0,62}[a-z0-9]?$")

IngestionMode = Literal["onedrive_link", "playwright_sso", "zip_source"]


class LoginRequest(BaseModel):
    password: str = Field(..., min_length=1)


class EventCreateRequest(BaseModel):
    slug: str = Field(..., min_length=2, max_length=64)
    title: str = Field(..., min_length=1, max_length=160)
    description: str = Field(default="", max_length=1000)
    event_date: str = Field(default="", max_length=40)
    emoji: str = Field(default="", max_length=16)
    ingestion_mode: IngestionMode = "onedrive_link"
    source_config: dict[str, Any] = Field(default_factory=dict)
    min_confidence: float = Field(default=0.5, ge=0.1, le=0.99)

    @field_validator("slug")
    @classmethod
    def validate_slug(cls, value: str) -> str:
        normalized = value.strip().lower()
        if not SLUG_PATTERN.match(normalized):
            raise ValueError(
                "Slug must contain only lowercase letters, numbers, and hyphens."
            )
        return normalized


class EventUpdateRequest(BaseModel):
    title: str | None = Field(default=None, min_length=1, max_length=160)
    description: str | None = Field(default=None, max_length=1000)
    event_date: str | None = Field(default=None, max_length=40)
    emoji: str | None = Field(default=None, max_length=16)
    ingestion_mode: IngestionMode | None = None
    source_config: dict[str, Any] | None = None
    min_confidence: float | None = Field(default=None, ge=0.1, le=0.99)


class StartIndexRequest(BaseModel):
    resume: bool = True
    min_confidence: float | None = Field(default=None, ge=0.1, le=0.99)
    source_url: str | None = None
    session_id: int | None = None
    msal_access_token: str | None = None
    max_items: int | None = Field(default=None, ge=1, le=20000)


class DownloadSelectedRequest(BaseModel):
    photo_ids: list[int] = Field(..., min_length=1, max_length=500)


class TrackAnalyticsRequest(BaseModel):
    event_type: Literal["page_view", "open_original", "gallery_save", "photo_download"]
    photo_id: int | None = None
    photo_count: int | None = Field(default=None, ge=0, le=500)


class BrowserStartRequest(BaseModel):
    url: str = "https://login.microsoftonline.com"
    label: str = "Microsoft 365 Organizer Session"


class BrowserActionRequest(BaseModel):
    action: Literal["click", "type", "press", "scroll", "goto"]
    x: float | None = None
    y: float | None = None
    text: str | None = None
    key: str | None = None
    delta_y: float | None = 400
    url: str | None = None


class BrowserSaveRequest(BaseModel):
    label: str = "Microsoft 365 Organizer Session"
    account_hint: str = ""


class SessionImportRequest(BaseModel):
    label: str = "Imported Browser Session"
    account_hint: str = ""
    storage_state_json: str | dict[str, Any] | list[dict[str, Any]]
