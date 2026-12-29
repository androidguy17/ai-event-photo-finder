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
  emoji?: string;
  cover_url?: string;
  folder_url?: string;
  photo_count: number;
  face_count: number;
  default_threshold?: number;
  max_selfies?: number;
  presets?: EventPreset[];
}

export interface HighlightPhoto {
  photo_id: number;
  event_slug: string;
  event_title: string;
  event_emoji: string;
  thumbnail_url: string;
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
  has_persistent_sso?: boolean;
  health_status?: string;
  health_valid?: boolean;
  health_detail?: string;
  expires_at: string;
  updated_at: string;
}

export interface SessionRenewResult {
  session_id: number;
  valid: boolean;
  status: string;
  renewed?: boolean;
  has_persistent_sso?: boolean;
  cookie_count?: number;
  account_hint?: string;
  detail: string;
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

export async function fetchEventHighlights(limit = 12): Promise<HighlightPhoto[]> {
  const data = await handleJson<{ photos: HighlightPhoto[] }>(
    await fetch(`/api/events/highlights?limit=${limit}`)
  );
  return data.photos;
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

export interface EventAnalytics {
  event_id: number;
  days: number;
  total_visits: number;
  unique_visitors: number;
  total_searches: number;
  total_downloads: number;
  gallery_saves: number;
  zip_downloads: number;
  full_res_downloads: number;
  open_originals: number;
  device_breakdown: {
    mobile: number;
    tablet: number;
    desktop: number;
    unknown: number;
  };
  daily_series: Array<{
    date: string;
    visits: number;
    unique_visitors: number;
    searches: number;
    downloads: number;
  }>;
  top_photos: Array<{
    photo_id: number;
    filename: string;
    count: number;
    thumbnail_url: string;
  }>;
  saved_selfies_count: number;
  recent_selfies: Array<{
    id: number;
    visitor_hash: string;
    match_count: number;
    threshold: number;
    created_at: string;
    image_url: string;
  }>;
}

export class SsoRequiredError extends Error {
  openUrl: string;
  constructor(message: string, openUrl: string) {
    super(message);
    this.name = "SsoRequiredError";
    this.openUrl = openUrl;
  }
}

export interface SaveToGalleryResult {
  savedCount: number;
  ssoFallbackPhotos: PhotoMatch[];
  failedCount: number;
  method: "share" | "direct";
  cancelled?: boolean;
  readyBatches?: File[][];
  fallbackToZip?: boolean;
}

export const GALLERY_SHARE_BATCH_SIZE = 10;

export function canShareImageFiles(files?: File[]): boolean {
  if (
    typeof navigator === "undefined" ||
    typeof navigator.canShare !== "function" ||
    typeof navigator.share !== "function"
  ) {
    return false;
  }
  try {
    const sample =
      files && files.length > 0
        ? files
        : [new File([new Uint8Array(1)], "photo.jpg", { type: "image/jpeg" })];
    return navigator.canShare({ files: sample });
  } catch {
    return false;
  }
}

export function trackHomeVisit(): void {
  try {
    void fetch("/api/track/home", {
      method: "POST",
      keepalive: true,
    }).catch(() => {});
  } catch {
    // Analytics must never interrupt UX
  }
}

export function trackEventAction(
  slug: string,
  payload: {
    event_type: "page_view" | "open_original" | "gallery_save" | "photo_download";
    photo_id?: number;
    photo_count?: number;
  }
): void {
  try {
    void fetch(`/api/events/${encodeURIComponent(slug)}/track`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
      keepalive: true,
    }).catch(() => {});
  } catch {
    // Analytics must never interrupt UX
  }
}

export function getFullResPhotoUrl(slug: string, photoId: number, inline = false): string {
  const base = `/api/events/${encodeURIComponent(slug)}/photos/${photoId}/full`;
  return inline ? `${base}?inline=true` : base;
}

export async function fetchFullResPhoto(
  slug: string,
  photo: PhotoMatch
): Promise<{ blob: Blob; filename: string; mimeType: string }> {
  const resp = await fetch(getFullResPhotoUrl(slug, photo.photo_id, false));
  if (resp.status === 403) {
    let detail = "This photo requires BITSoM Microsoft sign-in.";
    let openUrl = photo.open_url || "";
    try {
      const data = await resp.json();
      if (data?.detail) detail = data.detail;
      if (data?.open_url) openUrl = data.open_url;
      if (data?.code === "requires_sso") {
        throw new SsoRequiredError(detail, openUrl);
      }
    } catch (err) {
      if (err instanceof SsoRequiredError) throw err;
    }
    throw new SsoRequiredError(detail, openUrl);
  }
  if (!resp.ok) {
    let msg = `Could not download ${photo.filename} (${resp.status})`;
    try {
      const data = await resp.json();
      if (data?.detail) msg = data.detail;
    } catch {
      // ignore
    }
    throw new Error(msg);
  }
  const blob = await resp.blob();
  const mimeType = blob.type || resp.headers.get("content-type") || "image/jpeg";
  const filename = photo.filename || `photo-${photo.photo_id}.jpg`;
  return { blob, filename, mimeType };
}

function triggerBlobDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}

export async function downloadSingleFullRes(slug: string, photo: PhotoMatch): Promise<void> {
  const { blob, filename } = await fetchFullResPhoto(slug, photo);
  triggerBlobDownload(blob, filename);
}

export interface BulkDownloadProgress {
  done: number;
  total: number;
  bytesLoaded: number;
}

export interface PreparedGalleryFiles {
  files: File[];
  ssoFallbackPhotos: PhotoMatch[];
  failedCount: number;
}

export async function prepareGalleryFiles(
  slug: string,
  photos: PhotoMatch[],
  onProgress?: (progress: BulkDownloadProgress) => void
): Promise<PreparedGalleryFiles> {
  const filesByIdx: Array<File | null> = new Array(photos.length).fill(null);
  const ssoFallbackPhotos: PhotoMatch[] = [];
  let failedCount = 0;
  let doneCount = 0;
  let bytesLoaded = 0;

  // Fetch up to 3 photos concurrently for ~3x faster bulk gallery saves
  const CONCURRENCY = Math.min(3, Math.max(1, photos.length));
  let nextIdx = 0;

  const worker = async () => {
    while (nextIdx < photos.length) {
      const idx = nextIdx++;
      const photo = photos[idx];
      try {
        const { blob, filename, mimeType } = await fetchFullResPhoto(slug, photo);
        filesByIdx[idx] = new File([blob], filename, { type: mimeType });
        bytesLoaded += blob.size;
      } catch (err) {
        if (err instanceof SsoRequiredError) {
          ssoFallbackPhotos.push(photo);
        } else {
          failedCount += 1;
        }
      } finally {
        doneCount += 1;
        onProgress?.({ done: doneCount, total: photos.length, bytesLoaded });
      }
    }
  };

  await Promise.all(Array.from({ length: CONCURRENCY }, () => worker()));
  const files = filesByIdx.filter((f): f is File => f !== null);
  return { files, ssoFallbackPhotos, failedCount };
}

export async function shareGalleryFilesBatch(
  slug: string,
  files: File[]
): Promise<"shared" | "cancelled" | "not_allowed" | "unsupported"> {
  if (!canShareImageFiles(files)) {
    return "unsupported";
  }
  try {
    await navigator.share({
      files,
      title: `youFinder Photos (${files.length})`,
    });
    if (files.length > 0) {
      trackEventAction(slug, { event_type: "gallery_save", photo_count: files.length });
    }
    return "shared";
  } catch (err: any) {
    if (err?.name === "AbortError") return "cancelled";
    if (err?.name === "NotAllowedError") return "not_allowed";
    return "unsupported";
  }
}

export async function savePhotosToGallery(
  slug: string,
  photos: PhotoMatch[],
  onProgress?: (progress: BulkDownloadProgress) => void
): Promise<SaveToGalleryResult> {
  const startedAt = performance.now();
  const { files, ssoFallbackPhotos, failedCount } = await prepareGalleryFiles(
    slug,
    photos,
    onProgress
  );
  const elapsedMs = performance.now() - startedAt;

  if (files.length === 0) {
    return {
      savedCount: 0,
      ssoFallbackPhotos,
      failedCount,
      method: "direct",
    };
  }

  // Prefer native OS Share Sheet on phones (iOS Safari / Android Chrome) to save directly to Photos
  if (canShareImageFiles(files.slice(0, 1))) {
    const batches: File[][] = [];
    for (let i = 0; i < files.length; i += GALLERY_SHARE_BATCH_SIZE) {
      batches.push(files.slice(i, i + GALLERY_SHARE_BATCH_SIZE));
    }
    if (batches.length === 1 && elapsedMs < 1000 && canShareImageFiles(batches[0])) {
      const outcome = await shareGalleryFilesBatch(slug, batches[0]);
      if (outcome === "shared") {
        return {
          savedCount: batches[0].length,
          ssoFallbackPhotos,
          failedCount,
          method: "share",
        };
      }
      if (outcome === "cancelled") {
        return {
          savedCount: 0,
          ssoFallbackPhotos,
          failedCount,
          method: "share",
          cancelled: true,
        };
      }
      if (outcome === "not_allowed") {
        return {
          savedCount: 0,
          ssoFallbackPhotos,
          failedCount,
          method: "share",
          readyBatches: batches,
        };
      }
      // Fall through to ZIP fallback if unsupported
      return {
        savedCount: 0,
        ssoFallbackPhotos,
        failedCount,
        method: "direct",
        fallbackToZip: true,
      };
    }

    return {
      savedCount: 0,
      ssoFallbackPhotos,
      failedCount,
      method: "share",
      readyBatches: batches,
    };
  }

  // Single photo on desktop/non-share browsers: 1 direct download popup (no ZIP needed)
  if (files.length === 1) {
    triggerBlobDownload(files[0], files[0].name);
    trackEventAction(slug, { event_type: "gallery_save", photo_count: 1 });
    return {
      savedCount: 1,
      ssoFallbackPhotos,
      failedCount,
      method: "direct",
    };
  }

  // Multiple photos without native share sheet: never spam N download popups — caller downloads ZIP once
  return {
    savedCount: 0,
    ssoFallbackPhotos,
    failedCount,
    method: "direct",
    fallbackToZip: true,
  };
}

export async function downloadSelectedZip(
  slug: string,
  photoIds: number[],
  onProgress?: (progress: BulkDownloadProgress) => void
): Promise<string> {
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

  let blob: Blob;
  if (resp.body && typeof resp.body.getReader === "function") {
    const reader = resp.body.getReader();
    const chunks: BlobPart[] = [];
    let bytesLoaded = 0;
    let lastEmit = 0;
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (value) {
        chunks.push(value);
        bytesLoaded += value.byteLength;
        const now = performance.now();
        if (now - lastEmit >= 120) {
          lastEmit = now;
          onProgress?.({ done: 0, total: photoIds.length, bytesLoaded });
        }
      }
    }
    onProgress?.({ done: photoIds.length, total: photoIds.length, bytesLoaded });
    blob = new Blob(chunks, { type: "application/zip" });
  } else {
    blob = await resp.blob();
    onProgress?.({ done: photoIds.length, total: photoIds.length, bytesLoaded: blob.size });
  }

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
  emoji?: string;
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
    emoji: string;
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

export async function adminUploadEventCover(eventId: number, file: File): Promise<AdminEvent> {
  const form = new FormData();
  form.append("file", file);
  return handleJson<AdminEvent>(
    await fetch(`/api/admin/events/${eventId}/cover`, {
      method: "POST",
      credentials: "include",
      body: form,
    })
  );
}

export async function adminDeleteEventCover(eventId: number): Promise<AdminEvent> {
  return handleJson<AdminEvent>(
    await fetch(`/api/admin/events/${eventId}/cover`, {
      method: "DELETE",
      credentials: "include",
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

export interface AlbumAnalyticsRow {
  id: number;
  slug: string;
  title: string;
  emoji: string;
  photo_count: number;
  face_count: number;
  visits: number;
  unique_visitors: number;
  searches: number;
  downloads: number;
}

export interface GlobalAnalytics {
  days: number;
  total_visits: number;
  home_visits: number;
  album_visits: number;
  unique_visitors: number;
  total_searches: number;
  total_downloads: number;
  total_events: number;
  total_photos: number;
  total_faces: number;
  device_breakdown: {
    mobile: number;
    tablet: number;
    desktop: number;
    unknown: number;
  };
  most_clicked_album: AlbumAnalyticsRow | null;
  albums: AlbumAnalyticsRow[];
  daily_series: Array<{
    date: string;
    visits: number;
    home_visits: number;
    album_visits: number;
    searches: number;
    downloads: number;
  }>;
}

export async function adminGetGlobalAnalytics(days = 14): Promise<GlobalAnalytics> {
  return handleJson<GlobalAnalytics>(
    await fetch(`/api/admin/analytics/overview?days=${days}`, {
      credentials: "include",
    })
  );
}

export async function adminGetEventAnalytics(
  eventId: number,
  days = 14
): Promise<EventAnalytics> {
  return handleJson<EventAnalytics>(
    await fetch(`/api/admin/events/${eventId}/analytics?days=${days}`, {
      credentials: "include",
    })
  );
}

export async function adminClearSearchSelfies(eventId: number): Promise<{ deleted: number }> {
  return handleJson<{ deleted: number }>(
    await fetch(`/api/admin/events/${eventId}/analytics/selfies`, {
      method: "DELETE",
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

export async function adminExportAllEventsBundle(): Promise<string> {
  const resp = await fetch("/api/admin/events/export-all", {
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
  const blob = await resp.blob();
  const filename = "youfinder-all-events.framefind-all.zip";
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

export interface BundleImportProgress {
  phase: "uploading" | "importing";
  percent: number;
  chunk: number;
  totalChunks: number;
}

export interface BundleImportResult {
  event: AdminEvent;
  events: AdminEvent[];
  imported_count: number;
}

const SINGLE_SHOT_BUNDLE_LIMIT = 10 * 1024 * 1024; // 10 MiB; above this, upload in chunks to stay well under Cloud Run's 32 MiB cap

export async function adminImportEventBundle(payload: {
  file: File;
  slugOverride?: string;
  replaceExisting?: boolean;
  onProgress?: (progress: BundleImportProgress) => void;
}): Promise<BundleImportResult> {
  if (payload.file.size <= SINGLE_SHOT_BUNDLE_LIMIT) {
    payload.onProgress?.({ phase: "importing", percent: 100, chunk: 1, totalChunks: 1 });
    const form = new FormData();
    form.append("file", payload.file);
    if (payload.slugOverride) {
      form.append("slug_override", payload.slugOverride);
    }
    form.append("replace_existing", String(Boolean(payload.replaceExisting)));
    const data = await handleJson<{
      event: AdminEvent;
      events?: AdminEvent[];
      imported_count?: number;
    }>(
      await fetch("/api/admin/events/import", {
        method: "POST",
        credentials: "include",
        body: form,
      })
    );
    const events = data.events && data.events.length > 0 ? data.events : [data.event];
    return {
      event: data.event,
      events,
      imported_count: data.imported_count ?? events.length,
    };
  }

  // Chunked upload for large bundles (> 10 MiB) so Cloud Run never rejects with 413
  const initData = await handleJson<{
    upload_id: string;
    chunk_size_bytes: number;
  }>(
    await fetch("/api/admin/events/import/init", {
      method: "POST",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ total_size: payload.file.size }),
    })
  );

  const chunkSize = Math.max(1024 * 1024, Math.min(initData.chunk_size_bytes || SINGLE_SHOT_BUNDLE_LIMIT, 15 * 1024 * 1024));
  const totalChunks = Math.ceil(payload.file.size / chunkSize);
  let uploadedChunks = 0;

  try {
    for (let idx = 0; idx < totalChunks; idx += 1) {
      const start = idx * chunkSize;
      const end = Math.min(payload.file.size, start + chunkSize);
      const slice = payload.file.slice(start, end);

      payload.onProgress?.({
        phase: "uploading",
        percent: Math.round((idx / totalChunks) * 100),
        chunk: idx + 1,
        totalChunks,
      });

      await handleJson<{ ok: boolean }>(
        await fetch(
          `/api/admin/events/import/${encodeURIComponent(initData.upload_id)}/chunk?index=${idx}`,
          {
            method: "PUT",
            credentials: "include",
            headers: { "Content-Type": "application/octet-stream" },
            body: slice,
          }
        )
      );
      uploadedChunks = idx + 1;
    }

    payload.onProgress?.({
      phase: "importing",
      percent: 100,
      chunk: totalChunks,
      totalChunks,
    });

    const data = await handleJson<{
      event: AdminEvent;
      events?: AdminEvent[];
      imported_count?: number;
    }>(
      await fetch(
        `/api/admin/events/import/${encodeURIComponent(initData.upload_id)}/complete`,
        {
          method: "POST",
          credentials: "include",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            total_chunks: totalChunks,
            slug_override: payload.slugOverride || undefined,
            replace_existing: Boolean(payload.replaceExisting),
          }),
        }
      )
    );
    const events = data.events && data.events.length > 0 ? data.events : [data.event];
    return {
      event: data.event,
      events,
      imported_count: data.imported_count ?? events.length,
    };
  } catch (err) {
    if (uploadedChunks > 0) {
      fetch(
        `/api/admin/events/import/${encodeURIComponent(initData.upload_id)}?total_chunks=${uploadedChunks}`,
        { method: "DELETE", credentials: "include" }
      ).catch(() => undefined);
    }
    throw err;
  }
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

export async function adminRenewSession(
  sessionId: number,
  force = false
): Promise<SessionRenewResult> {
  return handleJson<SessionRenewResult>(
    await fetch(`/api/admin/sessions/${sessionId}/renew?force=${force ? "true" : "false"}`, {
      method: "POST",
      credentials: "include",
    })
  );
}

export interface CredentialsSettingsResponse {
  m365_auto: {
    configured: boolean;
    email: string;
    source: "admin_db" | "env" | "none";
    updated_at: string;
  };
  admin_password_overridden: boolean;
}

export async function adminGetCredentialsSettings(): Promise<CredentialsSettingsResponse> {
  return handleJson<CredentialsSettingsResponse>(
    await fetch("/api/admin/settings/credentials", { credentials: "include" })
  );
}

export async function adminUpdateM365AutoSettings(payload: {
  email: string;
  password?: string;
  test_now?: boolean;
}): Promise<{
  m365_auto: CredentialsSettingsResponse["m365_auto"];
  renew_results: SessionRenewResult[] | null;
}> {
  return handleJson(
    await fetch("/api/admin/settings/m365-auto", {
      method: "PUT",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    })
  );
}

export async function adminClearM365AutoSettings(): Promise<void> {
  await handleJson(
    await fetch("/api/admin/settings/m365-auto", {
      method: "DELETE",
      credentials: "include",
    })
  );
}

export async function adminUpdateDashboardPassword(payload: {
  current_password: string;
  new_password: string;
}): Promise<void> {
  await handleJson(
    await fetch("/api/admin/settings/admin-password", {
      method: "PUT",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    })
  );
}

export async function adminExportSession(sessionId: number): Promise<{
  session_id: number;
  storage_state: Record<string, unknown>;
}> {
  return handleJson(
    await fetch(`/api/admin/sessions/${sessionId}/export`, {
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
