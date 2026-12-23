export type IngestionMode = "onedrive_link" | "playwright_sso" | "zip_source";

export interface EventPreset {
  id: string;
  label: string;
  threshold: number;
  description: string;
}

export const DEFAULT_PRESETS: EventPreset[] = [
  {
    id: "strict",
    label: "Strict",
    threshold: 0.5,
    description: "Only very close matches",
  },
  {
    id: "balanced",
    label: "Balanced",
    threshold: 0.4,
    description: "Best mix — recommended",
  },
  {
    id: "broad",
    label: "Broad",
    threshold: 0.32,
    description: "More angles & candid shots",
  },
];

export interface PublicEvent {
  slug: string;
  title: string;
  description: string;
  event_date: string;
  photo_count: number;
  face_count: number;
  default_threshold?: number;
  max_selfies?: number;
  presets?: EventPreset[];
}

export interface IndexJob {
  id: number;
  event_id: number;
  status: "pending" | "running" | "completed" | "failed" | "cancelled";
  total_items: number;
  processed_items: number;
  indexed_items: number;
  skipped_items: number;
  error_items: number;
  faces_found: number;
  current_file: string;
  error_log: string[];
  started_at: string;
  finished_at: string;
}

export interface AdminEvent extends PublicEvent {
  id: number;
  ingestion_mode: IngestionMode;
  source_config: Record<string, any>;
  min_confidence: number;
  error_count: number;
  skipped_count: number;
  created_at: string;
  updated_at: string;
  latest_job: IndexJob | null;
}

export interface PhotoMatch {
  photo_id: number;
  filename: string;
  score: number;
  thumbnail_url: string;
  open_url: string;
  width: number;
  height: number;
  face_count: number;
}

export interface SearchResponse {
  event_slug: string;
  threshold: number;
  selfie_count?: number;
  selfies_used?: number;
  selfie_faces_detected: number;
  selfie_confidence: number;
  multi_face_detected?: boolean;
  reference_warnings?: string[];
  match_count: number;
  matches: PhotoMatch[];
  privacy_note: string;
}

export interface BrowserSession {
  id: number;
  label: string;
  provider: string;
  account_hint: string;
  cookie_count: number;
  expires_at: string;
  updated_at: string;
}

export interface AdminMeResponse {
  authenticated: boolean;
  search_only_mode?: boolean;
  msal: {
    configured: boolean;
    tenant_id: string;
    redirect_uri: string;
    scopes: string[];
  };
  face_engine: {
    model: string;
    loaded: boolean;
    providers: string[];
    device: string;
    det_size?: number | [number, number];
  };
  browser: {
    active: boolean;
    url: string;
    label: string;
  };
}

export async function copyToClipboard(text: string): Promise<boolean> {
  if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // Fall through to execCommand fallback (non-HTTPS or restricted Safari contexts)
    }
  }
  try {
    const textarea = document.createElement("textarea");
    textarea.value = text;
    textarea.setAttribute("readonly", "");
    textarea.style.position = "fixed";
    textarea.style.left = "-9999px";
    textarea.style.top = "0";
    textarea.style.opacity = "0";
    document.body.appendChild(textarea);
    textarea.focus();
    textarea.select();
    textarea.setSelectionRange(0, textarea.value.length);
    const copied = document.execCommand("copy");
    textarea.remove();
    return copied;
  } catch {
    return false;
  }
}

async function handleJson<T>(resp: Response): Promise<T> {
  if (!resp.ok) {
    let detail = `Request failed (${resp.status})`;
    try {
      const data = await resp.json();
      if (data?.detail) {
        detail = typeof data.detail === "string" ? data.detail : JSON.stringify(data.detail);
      }
    } catch {
      // ignore parse failure
    }
    throw new Error(detail);
  }
  return resp.json() as Promise<T>;
}

export async function fetchPublicEvents(): Promise<PublicEvent[]> {
  const data = await handleJson<{ events: PublicEvent[] }>(await fetch("/api/events"));
  return data.events;
}

export async function fetchPublicEvent(slug: string): Promise<PublicEvent> {
  return handleJson<PublicEvent>(await fetch(`/api/events/${encodeURIComponent(slug)}`));
}

export async function searchBySelfies(
  slug: string,
  files: File[],
  threshold: number
): Promise<SearchResponse> {
  const form = new FormData();
  for (const file of files) {
    form.append("selfies", file);
  }
  form.append("threshold", String(threshold));
  const resp = await fetch(`/api/events/${encodeURIComponent(slug)}/search`, {
    method: "POST",
    body: form,
  });
  return handleJson<SearchResponse>(resp);
}

export async function searchBySelfie(
  slug: string,
  file: File,
  threshold: number
): Promise<SearchResponse> {
  return searchBySelfies(slug, [file], threshold);
}

export async function downloadSelectedZip(slug: string, photoIds: number[]): Promise<string> {
  const resp = await fetch(`/api/events/${encodeURIComponent(slug)}/download`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ photo_ids: photoIds }),
  });
  if (!resp.ok) {
    let msg = `Download failed (${resp.status})`;
    try {
      const data = await resp.json();
      if (data?.detail) msg = data.detail;
    } catch {
      // ignore
    }
    throw new Error(msg);
  }
  const filename = `${slug}-photos.zip`;
  const blob = await resp.blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
  return filename;
}

// ---------------- Admin API ----------------

export async function adminMe(): Promise<AdminMeResponse> {
  return handleJson<AdminMeResponse>(
    await fetch("/api/admin/me", { credentials: "include" })
  );
}

export async function adminLogin(password: string): Promise<void> {
  await handleJson(
    await fetch("/api/admin/login", {
      method: "POST",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ password }),
    })
  );
}

export async function adminLogout(): Promise<void> {
  await handleJson(
    await fetch("/api/admin/logout", {
      method: "POST",
      credentials: "include",
    })
  );
}

export async function adminListEvents(): Promise<AdminEvent[]> {
  const data = await handleJson<{ events: AdminEvent[] }>(
    await fetch("/api/admin/events", { credentials: "include" })
  );
  return data.events;
}

export async function adminCreateEvent(payload: {
  slug: string;
  title: string;
  description: string;
  event_date: string;
  ingestion_mode: IngestionMode;
  source_config: Record<string, any>;
  min_confidence: number;
}): Promise<AdminEvent> {
  return handleJson<AdminEvent>(
    await fetch("/api/admin/events", {
      method: "POST",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    })
  );
}

export async function adminUpdateEvent(
  eventId: number,
  payload: Partial<{
    title: string;
    description: string;
    event_date: string;
    ingestion_mode: IngestionMode;
    source_config: Record<string, any>;
    min_confidence: number;
  }>
): Promise<AdminEvent> {
  return handleJson<AdminEvent>(
    await fetch(`/api/admin/events/${eventId}`, {
      method: "PUT",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    })
  );
}

export async function adminDeleteEvent(eventId: number): Promise<void> {
  await handleJson(
    await fetch(`/api/admin/events/${eventId}`, {
      method: "DELETE",
      credentials: "include",
    })
  );
}

export async function adminClearEventIndex(eventId: number): Promise<void> {
  await handleJson(
    await fetch(`/api/admin/events/${eventId}/clear-index`, {
      method: "POST",
      credentials: "include",
    })
  );
}

export async function adminExportEventBundle(eventId: number, slug: string): Promise<string> {
  const resp = await fetch(`/api/admin/events/${eventId}/export`, {
    credentials: "include",
  });
  if (!resp.ok) {
    let msg = `Export failed (${resp.status})`;
    try {
      const data = await resp.json();
      if (data?.detail) msg = data.detail;
    } catch {
      // ignore
    }
    throw new Error(msg);
  }
  const filename = `${slug}.framefind.zip`;
  const blob = await resp.blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
  return filename;
}

export async function adminImportEventBundle(payload: {
  file: File;
  slugOverride?: string;
  replaceExisting?: boolean;
}): Promise<AdminEvent> {
  const form = new FormData();
  form.append("file", payload.file);
  if (payload.slugOverride) {
    form.append("slug_override", payload.slugOverride);
  }
  form.append("replace_existing", String(Boolean(payload.replaceExisting)));
  const data = await handleJson<{ event: AdminEvent }>(
    await fetch("/api/admin/events/import", {
      method: "POST",
      credentials: "include",
      body: form,
    })
  );
  return data.event;
}

export async function adminStartIndex(
  eventId: number,
  payload: {
    resume: boolean;
    min_confidence: number;
    source_url?: string;
    session_id?: number | null;
    msal_access_token?: string;
  }
): Promise<IndexJob> {
  const data = await handleJson<{ job: IndexJob }>(
    await fetch(`/api/admin/events/${eventId}/index`, {
      method: "POST",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        resume: payload.resume,
        min_confidence: payload.min_confidence,
        source_url: payload.source_url || undefined,
        session_id: payload.session_id ?? undefined,
        msal_access_token: payload.msal_access_token || undefined,
      }),
    })
  );
  return data.job;
}

export async function adminStartZipUploadIndex(
  eventId: number,
  file: File,
  resume: boolean,
  minConfidence: number,
  keepForDownload: boolean
): Promise<IndexJob> {
  const form = new FormData();
  form.append("file", file);
  form.append("resume", String(resume));
  form.append("min_confidence", String(minConfidence));
  form.append("keep_for_download", String(keepForDownload));
  const data = await handleJson<{ job: IndexJob }>(
    await fetch(`/api/admin/events/${eventId}/index-zip`, {
      method: "POST",
      credentials: "include",
      body: form,
    })
  );
  return data.job;
}

export async function adminCancelJob(eventId: number, jobId: number): Promise<void> {
  await handleJson(
    await fetch(`/api/admin/events/${eventId}/jobs/${jobId}/cancel`, {
      method: "POST",
      credentials: "include",
    })
  );
}

export async function adminListSessions(): Promise<BrowserSession[]> {
  const data = await handleJson<{ sessions: BrowserSession[] }>(
    await fetch("/api/admin/sessions", { credentials: "include" })
  );
  return data.sessions;
}

export async function adminImportSession(payload: {
  label: string;
  account_hint: string;
  storage_state_json: string;
}): Promise<BrowserSession> {
  const data = await handleJson<{ session: BrowserSession }>(
    await fetch("/api/admin/sessions/import", {
      method: "POST",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    })
  );
  return data.session;
}

export async function adminDeleteSession(sessionId: number): Promise<void> {
  await handleJson(
    await fetch(`/api/admin/sessions/${sessionId}`, {
      method: "DELETE",
      credentials: "include",
    })
  );
}

export async function adminBrowserStart(url: string, label: string) {
  return handleJson<{ active: boolean; url: string; label: string }>(
    await fetch("/api/admin/browser/start", {
      method: "POST",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ url, label }),
    })
  );
}

export async function adminBrowserAction(payload: {
  action: "click" | "type" | "press" | "scroll" | "goto";
  x?: number;
  y?: number;
  text?: string;
  key?: string;
  delta_y?: number;
  url?: string;
}) {
  return handleJson<{ active: boolean; url: string; label: string }>(
    await fetch("/api/admin/browser/action", {
      method: "POST",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    })
  );
}

export async function adminBrowserSave(label: string, accountHint: string): Promise<BrowserSession> {
  const data = await handleJson<{ session: BrowserSession }>(
    await fetch("/api/admin/browser/save", {
      method: "POST",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ label, account_hint: accountHint }),
    })
  );
  return data.session;
}

export async function adminBrowserClose(): Promise<void> {
  await handleJson(
    await fetch("/api/admin/browser/close", {
      method: "POST",
      credentials: "include",
    })
  );
}

export async function adminGetMsalAuthUrl(): Promise<string> {
  const data = await handleJson<{ auth_url: string }>(
    await fetch("/api/admin/msal/auth-url", { credentials: "include" })
  );
  return data.auth_url;
}
