import React, { useEffect, useRef, useState } from "react";
import {
  Check,
  Copy,
  ExternalLink,
  FolderArchive,
  Globe,
  KeyRound,
  Link2,
  Loader2,
  LogOut,
  Play,
  Plus,
  RefreshCw,
  ShieldCheck,
  Trash2,
  Upload,
} from "lucide-react";
import {
  adminCancelJob,
  adminClearEventIndex,
  adminCreateEvent,
  adminDeleteEvent,
  adminDeleteSession,
  adminGetMsalAuthUrl,
  adminListEvents,
  adminListSessions,
  adminLogin,
  adminLogout,
  adminMe,
  adminStartIndex,
  adminStartZipUploadIndex,
  adminUpdateEvent,
  type AdminEvent,
  type AdminMeResponse,
  type BrowserSession,
  type IndexJob,
  type IngestionMode,
} from "../api";
import { BrandMark } from "../components/BrandMark";
import { LiveBrowserModal } from "../components/LiveBrowserModal";
import { ProgressPanel } from "../components/ProgressPanel";

interface AdminPageProps {
  onNavigate: (to: string) => void;
}

const MODE_LABELS: Record<IngestionMode, { title: string; subtitle: string; icon: React.ReactNode }> = {
  onedrive_link: {
    title: "OneDrive / Graph Link",
    subtitle: "Public shared link or delegated MSAL OAuth token",
    icon: <Link2 className="h-4 w-4" />,
  },
  playwright_sso: {
    title: "Microsoft 365 Browser SSO",
    subtitle: "Bypass IT OAuth restrictions via interactive sign-in",
    icon: <Globe className="h-4 w-4" />,
  },
  zip_source: {
    title: "ZIP Upload / Cloud URL",
    subtitle: "Upload a .zip or paste a Google Drive / S3 / R2 link",
    icon: <FolderArchive className="h-4 w-4" />,
  },
};

export const AdminPage: React.FC<AdminPageProps> = ({ onNavigate }) => {
  const [authLoading, setAuthLoading] = useState(true);
  const [me, setMe] = useState<AdminMeResponse | null>(null);
  const [password, setPassword] = useState("");
  const [loginError, setLoginError] = useState("");

  const [events, setEvents] = useState<AdminEvent[]>([]);
  const [sessions, setSessions] = useState<BrowserSession[]>([]);
  const [selectedEventId, setSelectedEventId] = useState<number | null>(null);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [copiedSlug, setCopiedSlug] = useState("");

  // Create Event form
  const [showCreate, setShowCreate] = useState(false);
  const [newTitle, setNewTitle] = useState("");
  const [newSlug, setNewSlug] = useState("");
  const [newDate, setNewDate] = useState("");
  const [newDesc, setNewDesc] = useState("");
  const [newMode, setNewMode] = useState<IngestionMode>("playwright_sso");
  const [newUrl, setNewUrl] = useState("");
  const [newMinConf, setNewMinConf] = useState(0.5);

  // Per-event indexing controls
  const [sourceUrlInput, setSourceUrlInput] = useState("");
  const [selectedSessionId, setSelectedSessionId] = useState<number | null>(null);
  const [msalToken, setMsalToken] = useState("");
  const [minConfidence, setMinConfidence] = useState(0.5);
  const [resumeMode, setResumeMode] = useState(true);
  const [keepZipForDownload, setKeepZipForDownload] = useState(false);
  const [zipFile, setZipFile] = useState<File | null>(null);
  const [startingJob, setStartingJob] = useState(false);
  const [activeJobs, setActiveJobs] = useState<Record<number, IndexJob>>({});

  // Live browser modal
  const [browserModalOpen, setBrowserModalOpen] = useState(false);
  const sseRefs = useRef<Record<number, EventSource>>({});

  const selectedEvent = events.find((e) => e.id === selectedEventId) || null;

  const refreshData = async () => {
    const [evList, sessList] = await Promise.all([adminListEvents(), adminListSessions()]);
    setEvents(evList);
    setSessions(sessList);
    if (evList.length > 0 && (selectedEventId === null || !evList.some((e) => e.id === selectedEventId))) {
      setSelectedEventId(evList[0].id);
    }
    const nextJobs: Record<number, IndexJob> = {};
    for (const ev of evList) {
      if (ev.latest_job) nextJobs[ev.id] = ev.latest_job;
    }
    setActiveJobs((prev) => ({ ...nextJobs, ...prev }));
  };

  useEffect(() => {
    adminMe()
      .then((info) => {
        setMe(info);
        if (info.authenticated) return refreshData();
      })
      .finally(() => setAuthLoading(false));

    return () => {
      Object.values(sseRefs.current).forEach((es) => es.close());
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!selectedEvent) return;
    const cfg = selectedEvent.source_config || {};
    setSourceUrlInput(cfg.folder_url || cfg.zip_url || "");
    setSelectedSessionId(cfg.session_id ? Number(cfg.session_id) : sessions[0]?.id ?? null);
    setMinConfidence(selectedEvent.min_confidence ?? 0.5);
  }, [selectedEventId, selectedEvent?.id, sessions.length]);

  const subscribeJob = (eventId: number, jobId: number) => {
    const existing = sseRefs.current[eventId];
    if (existing) existing.close();

    const es = new EventSource(`/api/admin/events/${eventId}/jobs/${jobId}/stream`);
    sseRefs.current[eventId] = es;

    es.onmessage = (evt) => {
      try {
        const job = JSON.parse(evt.data) as IndexJob;
        setActiveJobs((prev) => ({ ...prev, [eventId]: job }));
        if (["completed", "failed", "cancelled"].includes(job.status)) {
          es.close();
          delete sseRefs.current[eventId];
          refreshData().catch(() => {});
        }
      } catch {
        // ignore parse error
      }
    };
    es.onerror = () => {
      es.close();
      delete sseRefs.current[eventId];
    };
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoginError("");
    try {
      await adminLogin(password);
      setPassword("");
      const info = await adminMe();
      setMe(info);
      await refreshData();
    } catch (err: any) {
      setLoginError(err.message || "Invalid password.");
    }
  };

  const handleLogout = async () => {
    await adminLogout();
    setMe((prev) => (prev ? { ...prev, authenticated: false } : null));
  };

  const handleCreateEvent = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setNotice("");
    const slug =
      newSlug.trim().toLowerCase() ||
      newTitle
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-|-$/g, "");
    try {
      const cfg =
        newMode === "zip_source"
          ? { zip_url: newUrl.trim() }
          : { folder_url: newUrl.trim(), session_id: sessions[0]?.id ?? null };
      const created = await adminCreateEvent({
        slug,
        title: newTitle.trim(),
        description: newDesc.trim(),
        event_date: newDate.trim(),
        ingestion_mode: newMode,
        source_config: cfg,
        min_confidence: newMinConf,
      });
      setShowCreate(false);
      setNewTitle("");
      setNewSlug("");
      setNewDate("");
      setNewDesc("");
      setNewUrl("");
      await refreshData();
      setSelectedEventId(created.id);
      setNotice(`Created event "/e/${created.slug}".`);
    } catch (err: any) {
      setError(err.message || "Could not create event.");
    }
  };

  const handleSwitchMode = async (mode: IngestionMode) => {
    if (!selectedEvent) return;
    setError("");
    try {
      await adminUpdateEvent(selectedEvent.id, { ingestion_mode: mode });
      await refreshData();
    } catch (err: any) {
      setError(err.message);
    }
  };

  const handleStartIndex = async () => {
    if (!selectedEvent) return;
    setStartingJob(true);
    setError("");
    setNotice("");
    try {
      await adminUpdateEvent(selectedEvent.id, {
        min_confidence: minConfidence,
        source_config: {
          ...(selectedEvent.source_config || {}),
          ...(selectedEvent.ingestion_mode === "zip_source"
            ? { zip_url: sourceUrlInput.trim() }
            : { folder_url: sourceUrlInput.trim() }),
          session_id: selectedSessionId,
        },
      });

      let job: IndexJob;
      if (selectedEvent.ingestion_mode === "zip_source" && zipFile) {
        job = await adminStartZipUploadIndex(
          selectedEvent.id,
          zipFile,
          resumeMode,
          minConfidence,
          keepZipForDownload
        );
        setZipFile(null);
      } else {
        job = await adminStartIndex(selectedEvent.id, {
          resume: resumeMode,
          min_confidence: minConfidence,
          source_url: sourceUrlInput.trim() || undefined,
          session_id: selectedSessionId,
          msal_access_token: msalToken.trim() || undefined,
        });
      }

      setActiveJobs((prev) => ({ ...prev, [selectedEvent.id]: job }));
      subscribeJob(selectedEvent.id, job.id);
      setNotice("Indexing started — streaming live progress below.");
    } catch (err: any) {
      setError(err.message || "Failed to start indexing.");
    } finally {
      setStartingJob(false);
    }
  };

  const handleCopyShareLink = async (slug: string) => {
    const url = `${window.location.origin}/e/${slug}`;
    await navigator.clipboard.writeText(url);
    setCopiedSlug(slug);
    setTimeout(() => setCopiedSlug(""), 2000);
  };

  const handleClearIndex = async () => {
    if (!selectedEvent) return;
    if (!window.confirm(`Delete all indexed thumbnails and embeddings for "${selectedEvent.title}"?`)) return;
    await adminClearEventIndex(selectedEvent.id);
    await refreshData();
    setNotice("Event index cleared.");
  };

  const handleDeleteEvent = async () => {
    if (!selectedEvent) return;
    if (!window.confirm(`Permanently delete event "${selectedEvent.title}"?`)) return;
    await adminDeleteEvent(selectedEvent.id);
    setSelectedEventId(null);
    await refreshData();
    setNotice("Event deleted.");
  };

  const handleMsalStart = async () => {
    try {
      const url = await adminGetMsalAuthUrl();
      window.open(url, "_blank", "noopener,noreferrer");
    } catch (err: any) {
      setError(err.message);
    }
  };

  if (authLoading) {
    return (
      <div className="min-h-dvh flex items-center justify-center">
        <Loader2 className="h-6 w-6 animate-spin text-accent" />
      </div>
    );
  }

  if (!me?.authenticated) {
    return (
      <div className="min-h-dvh flex flex-col items-center justify-center px-5">
        <div className="w-full max-w-sm rounded-2xl border border-stoneborder bg-surface p-6 shadow-card space-y-5">
          <div className="flex items-center gap-2.5">
            <BrandMark />
            <div>
              <h1 className="text-lg font-bold text-ink">Organizer Admin</h1>
              <p className="text-xs text-muted">FrameFind Multi-Event Console</p>
            </div>
          </div>

          <form onSubmit={handleLogin} className="space-y-4">
            <div>
              <label
                htmlFor="admin-password"
                className="mb-1.5 block text-xs font-medium text-muted"
              >
                Admin Password / Token
              </label>
              <input
                id="admin-password"
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter ADMIN_PASSWORD"
                className="w-full rounded-xl border border-stoneborder bg-paper px-3.5 py-2.5 text-sm focus:border-accent focus:outline-none"
              />
            </div>

            {loginError && (
              <p className="rounded-lg bg-warm/10 px-3 py-2 text-xs text-warm">
                {loginError}
              </p>
            )}

            <button
              type="submit"
              className="w-full rounded-xl bg-accent px-4 py-2.5 text-sm font-semibold text-white hover:bg-accent-hover transition"
            >
              Sign In
            </button>
          </form>

          <button
            type="button"
            onClick={() => onNavigate("/")}
            className="w-full text-center text-xs text-muted hover:text-ink"
          >
            ← Back to public event directory
          </button>
        </div>
      </div>
    );
  }

  const currentJob = selectedEvent ? activeJobs[selectedEvent.id] : null;

  return (
    <div className="min-h-dvh flex flex-col">
      <header className="border-b border-stoneborder bg-surface/80 backdrop-blur-sm sticky top-0 z-30">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 sm:px-6 py-3.5">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => onNavigate("/")}
              className="inline-flex items-center gap-2 text-sm font-bold text-ink"
            >
              <BrandMark />
              <span>FrameFind</span>
            </button>
            <span className="hidden sm:inline-flex items-center gap-1.5 rounded-full bg-paper border border-stoneborder px-2.5 py-0.5 text-[11px] font-medium text-muted">
              {me.face_engine.model} · {me.face_engine.device.toUpperCase()}
            </span>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setBrowserModalOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-stoneborder bg-paper px-3 py-1.5 text-xs font-semibold text-ink hover:border-accent/50"
            >
              <KeyRound className="h-3.5 w-3.5 text-accent" />
              <span className="hidden sm:inline">Microsoft 365 Sessions</span>
              <span className="rounded-full bg-accent-soft px-1.5 text-[10px] text-accent">
                {sessions.length}
              </span>
            </button>
            <button
              type="button"
              onClick={handleLogout}
              className="inline-flex items-center gap-1 rounded-xl border border-stoneborder bg-surface px-3 py-1.5 text-xs font-medium text-muted hover:text-ink"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Log out</span>
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-6xl flex-1 px-4 sm:px-6 py-6 space-y-5">
        {notice && (
          <div className="rounded-xl border border-accent/30 bg-accent-soft px-4 py-2.5 text-xs font-medium text-accent">
            {notice}
          </div>
        )}
        {error && (
          <div className="rounded-xl border border-warm/30 bg-warm/10 px-4 py-2.5 text-xs font-medium text-warm">
            {error}
          </div>
        )}

        <div className="grid gap-6 lg:grid-cols-[290px_1fr]">
          {/* Sidebar: Events & Saved Sessions */}
          <aside className="space-y-5">
            <div className="rounded-2xl border border-stoneborder bg-surface p-4 space-y-3 shadow-card">
              <div className="flex items-center justify-between">
                <h2 className="text-xs font-semibold uppercase tracking-wider text-muted">
                  Events
                </h2>
                <button
                  type="button"
                  onClick={() => setShowCreate((v) => !v)}
                  className="inline-flex items-center gap-1 rounded-lg bg-accent px-2.5 py-1 text-xs font-semibold text-white hover:bg-accent-hover"
                >
                  <Plus className="h-3.5 w-3.5" />
                  New
                </button>
              </div>

              {events.length === 0 ? (
                <p className="py-4 text-center text-xs text-muted">
                  Create your first event to generate a shareable attendee link.
                </p>
              ) : (
                <div className="space-y-1.5">
                  {events.map((ev) => {
                    const active = ev.id === selectedEventId;
                    return (
                      <button
                        key={ev.id}
                        type="button"
                        onClick={() => setSelectedEventId(ev.id)}
                        className={`w-full rounded-xl border px-3 py-2.5 text-left transition ${
                          active
                            ? "border-accent bg-accent-soft"
                            : "border-transparent hover:bg-paper"
                        }`}
                      >
                        <div className="truncate text-sm font-semibold text-ink">
                          {ev.title}
                        </div>
                        <div className="mt-0.5 flex items-center justify-between text-[11px] text-muted">
                          <span className="truncate">/e/{ev.slug}</span>
                          <span className="tabular-nums">{ev.photo_count} photos</span>
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="rounded-2xl border border-stoneborder bg-surface p-4 space-y-3 shadow-card">
              <div className="flex items-center justify-between">
                <h2 className="text-xs font-semibold uppercase tracking-wider text-muted">
                  Saved M365 Sessions
                </h2>
                <button
                  type="button"
                  onClick={() => setBrowserModalOpen(true)}
                  className="text-xs font-semibold text-accent hover:underline"
                >
                  + Connect
                </button>
              </div>
              {sessions.length === 0 ? (
                <p className="text-xs text-muted">
                  No browser sessions saved yet. Connect your college Microsoft 365 account
                  to index restricted SharePoint folders.
                </p>
              ) : (
                <div className="space-y-2">
                  {sessions.map((s) => (
                    <div
                      key={s.id}
                      className="flex items-center justify-between gap-2 rounded-xl border border-stoneborder bg-paper px-3 py-2"
                    >
                      <div className="min-w-0">
                        <div className="truncate text-xs font-semibold text-ink">
                          {s.label}
                        </div>
                        <div className="text-[11px] text-muted truncate">
                          {s.account_hint || `${s.cookie_count} cookies encrypted`}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={async () => {
                          await adminDeleteSession(s.id);
                          await refreshData();
                        }}
                        aria-label="Delete session"
                        className="rounded-lg p-1 text-muted hover:text-warm"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </aside>

          {/* Main Workspace */}
          <div className="space-y-5">
            {showCreate && (
              <form
                onSubmit={handleCreateEvent}
                className="rounded-2xl border border-stoneborder bg-surface p-5 shadow-card space-y-4 animate-fade-in"
              >
                <h2 className="font-serif text-xl font-semibold text-ink">Create New Event</h2>
                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-xs font-medium text-muted">
                      Event title *
                    </label>
                    <input
                      required
                      value={newTitle}
                      onChange={(e) => setNewTitle(e.target.value)}
                      placeholder="Annual Convocation 2026"
                      className="w-full rounded-xl border border-stoneborder bg-paper px-3 py-2 text-sm focus:border-accent focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-medium text-muted">
                      URL slug (auto if blank)
                    </label>
                    <input
                      value={newSlug}
                      onChange={(e) => setNewSlug(e.target.value)}
                      placeholder="convocation-2026"
                      className="w-full rounded-xl border border-stoneborder bg-paper px-3 py-2 text-sm focus:border-accent focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-medium text-muted">
                      Event date
                    </label>
                    <input
                      value={newDate}
                      onChange={(e) => setNewDate(e.target.value)}
                      placeholder="March 15, 2026"
                      className="w-full rounded-xl border border-stoneborder bg-paper px-3 py-2 text-sm focus:border-accent focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-medium text-muted">
                      Min face confidence
                    </label>
                    <input
                      type="number"
                      step={0.05}
                      min={0.1}
                      max={0.95}
                      value={newMinConf}
                      onChange={(e) => setNewMinConf(parseFloat(e.target.value) || 0.5)}
                      className="w-full rounded-xl border border-stoneborder bg-paper px-3 py-2 text-sm focus:border-accent focus:outline-none"
                    />
                  </div>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-medium text-muted">
                    Short description
                  </label>
                  <input
                    value={newDesc}
                    onChange={(e) => setNewDesc(e.target.value)}
                    placeholder="Official photography gallery for attendees & families."
                    className="w-full rounded-xl border border-stoneborder bg-paper px-3 py-2 text-sm focus:border-accent focus:outline-none"
                  />
                </div>

                <div className="grid gap-2 sm:grid-cols-3">
                  {(Object.keys(MODE_LABELS) as IngestionMode[]).map((mode) => (
                    <button
                      key={mode}
                      type="button"
                      onClick={() => setNewMode(mode)}
                      className={`rounded-xl border p-3 text-left transition ${
                        newMode === mode
                          ? "border-accent bg-accent-soft text-accent"
                          : "border-stoneborder bg-paper text-ink"
                      }`}
                    >
                      <div className="flex items-center gap-1.5 text-xs font-semibold">
                        {MODE_LABELS[mode].icon}
                        {MODE_LABELS[mode].title}
                      </div>
                      <p className="mt-1 text-[11px] opacity-75">
                        {MODE_LABELS[mode].subtitle}
                      </p>
                    </button>
                  ))}
                </div>

                <div>
                  <label className="mb-1 block text-xs font-medium text-muted">
                    Source folder or ZIP URL (optional now)
                  </label>
                  <input
                    value={newUrl}
                    onChange={(e) => setNewUrl(e.target.value)}
                    placeholder="https://yourcollege-my.sharepoint.com/:f:/g/personal/..."
                    className="w-full rounded-xl border border-stoneborder bg-paper px-3 py-2 text-sm focus:border-accent focus:outline-none"
                  />
                </div>

                <div className="flex gap-2">
                  <button
                    type="submit"
                    className="rounded-xl bg-accent px-5 py-2 text-sm font-semibold text-white hover:bg-accent-hover"
                  >
                    Create Event
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowCreate(false)}
                    className="rounded-xl border border-stoneborder bg-surface px-4 py-2 text-sm font-medium text-ink hover:bg-paper"
                  >
                    Cancel
                  </button>
                </div>
              </form>
            )}

            {selectedEvent ? (
              <div className="rounded-2xl border border-stoneborder bg-surface p-5 sm:p-6 shadow-card space-y-6">
                <div className="flex flex-wrap items-start justify-between gap-4 border-b border-stoneborder pb-5">
                  <div className="space-y-1">
                    <h1 className="font-serif text-2xl sm:text-3xl font-semibold text-ink">
                      {selectedEvent.title}
                    </h1>
                    <div className="flex flex-wrap items-center gap-3 text-xs text-muted">
                      <span>{selectedEvent.photo_count} photos indexed</span>
                      <span>·</span>
                      <span>{selectedEvent.face_count} faces embedded</span>
                      {selectedEvent.error_count > 0 && (
                        <>
                          <span>·</span>
                          <span className="text-warm">{selectedEvent.error_count} skipped/errors</span>
                        </>
                      )}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => handleCopyShareLink(selectedEvent.slug)}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-stoneborder bg-paper px-3.5 py-2 text-xs font-semibold text-ink hover:border-accent/50"
                    >
                      {copiedSlug === selectedEvent.slug ? (
                        <>
                          <Check className="h-3.5 w-3.5 text-accent" />
                          Copied Link
                        </>
                      ) : (
                        <>
                          <Copy className="h-3.5 w-3.5" />
                          Copy /e/{selectedEvent.slug}
                        </>
                      )}
                    </button>
                    <a
                      href={`/e/${selectedEvent.slug}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 rounded-xl bg-accent-soft px-3.5 py-2 text-xs font-semibold text-accent hover:bg-accent/15"
                    >
                      <ExternalLink className="h-3.5 w-3.5" />
                      Open Attendee Page
                    </a>
                  </div>
                </div>

                {/* Ingestion Mode Selector */}
                <div className="space-y-3">
                  <h2 className="text-xs font-semibold uppercase tracking-wider text-muted">
                    Photo Source & Ingestion Mode
                  </h2>
                  <div className="grid gap-2.5 sm:grid-cols-3">
                    {(Object.keys(MODE_LABELS) as IngestionMode[]).map((mode) => {
                      const active = selectedEvent.ingestion_mode === mode;
                      return (
                        <button
                          key={mode}
                          type="button"
                          onClick={() => handleSwitchMode(mode)}
                          className={`rounded-xl border p-3 text-left transition ${
                            active
                              ? "border-accent bg-accent-soft text-accent"
                              : "border-stoneborder bg-paper text-ink hover:border-ink/25"
                          }`}
                        >
                          <div className="flex items-center gap-1.5 text-xs font-semibold">
                            {MODE_LABELS[mode].icon}
                            {MODE_LABELS[mode].title}
                          </div>
                          <p className="mt-1 text-[11px] opacity-75">
                            {MODE_LABELS[mode].subtitle}
                          </p>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Mode-Specific Inputs */}
                <div className="space-y-4 rounded-xl border border-stoneborder bg-paper/60 p-4">
                  {selectedEvent.ingestion_mode === "onedrive_link" && (
                    <div className="space-y-3">
                      <div>
                        <label className="mb-1 block text-xs font-medium text-muted">
                          OneDrive / SharePoint shared folder URL
                        </label>
                        <input
                          value={sourceUrlInput}
                          onChange={(e) => setSourceUrlInput(e.target.value)}
                          placeholder="https://1drv.ms/f/... or https://org.sharepoint.com/:f:/..."
                          className="w-full rounded-xl border border-stoneborder bg-surface px-3 py-2 text-sm focus:border-accent focus:outline-none"
                        />
                      </div>
                      <div className="grid gap-3 sm:grid-cols-[1fr_auto] items-end">
                        <div>
                          <label className="mb-1 block text-xs font-medium text-muted">
                            Optional MSAL Delegated Graph Token (Files.Read)
                          </label>
                          <input
                            type="password"
                            value={msalToken}
                            onChange={(e) => setMsalToken(e.target.value)}
                            placeholder="Leave blank for public links"
                            className="w-full rounded-xl border border-stoneborder bg-surface px-3 py-2 text-sm focus:border-accent focus:outline-none"
                          />
                        </div>
                        {me.msal.configured && (
                          <button
                            type="button"
                            onClick={handleMsalStart}
                            className="rounded-xl border border-stoneborder bg-surface px-3.5 py-2 text-xs font-semibold text-ink hover:bg-paper"
                          >
                            Get MSAL Token
                          </button>
                        )}
                      </div>
                    </div>
                  )}

                  {selectedEvent.ingestion_mode === "playwright_sso" && (
                    <div className="space-y-3">
                      <div className="flex items-start gap-2 text-xs text-muted">
                        <ShieldCheck className="h-4 w-4 shrink-0 text-accent mt-0.5" />
                        <span>
                          Sign directly into your college Microsoft 365 account in our cloud
                          browser (or import exported cookies) so we can index nested SharePoint
                          subfolders without IT OAuth approval.
                        </span>
                      </div>
                      <div>
                        <label className="mb-1 block text-xs font-medium text-muted">
                          Restricted SharePoint / OneDrive folder URL
                        </label>
                        <input
                          value={sourceUrlInput}
                          onChange={(e) => setSourceUrlInput(e.target.value)}
                          placeholder="https://college-my.sharepoint.com/:f:/g/personal/..."
                          className="w-full rounded-xl border border-stoneborder bg-surface px-3 py-2 text-sm focus:border-accent focus:outline-none"
                        />
                      </div>
                      <div className="flex flex-col sm:flex-row gap-2.5">
                        <select
                          value={selectedSessionId ?? ""}
                          onChange={(e) =>
                            setSelectedSessionId(e.target.value ? Number(e.target.value) : null)
                          }
                          className="flex-1 rounded-xl border border-stoneborder bg-surface px-3 py-2 text-sm focus:border-accent focus:outline-none"
                        >
                          <option value="">Select saved Microsoft 365 session...</option>
                          {sessions.map((s) => (
                            <option key={s.id} value={s.id}>
                              {s.label} {s.account_hint ? `(${s.account_hint})` : ""} —{" "}
                              {s.cookie_count} cookies
                            </option>
                          ))}
                        </select>
                        <button
                          type="button"
                          onClick={() => setBrowserModalOpen(true)}
                          className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-accent bg-surface px-4 py-2 text-xs font-semibold text-accent hover:bg-accent-soft"
                        >
                          <Globe className="h-4 w-4" />
                          Sign In / Import Session
                        </button>
                      </div>
                    </div>
                  )}

                  {selectedEvent.ingestion_mode === "zip_source" && (
                    <div className="space-y-3">
                      <div>
                        <label className="mb-1 block text-xs font-medium text-muted">
                          Direct .zip download URL (Google Drive, Dropbox, S3, R2, SharePoint)
                        </label>
                        <input
                          value={sourceUrlInput}
                          onChange={(e) => setSourceUrlInput(e.target.value)}
                          placeholder="https://drive.google.com/file/d/.../view or https://.../event.zip"
                          className="w-full rounded-xl border border-stoneborder bg-surface px-3 py-2 text-sm focus:border-accent focus:outline-none"
                        />
                      </div>
                      <div className="flex items-center gap-3 text-xs text-muted">
                        <span className="h-px flex-1 bg-stoneborder" />
                        <span>OR upload a .zip directly</span>
                        <span className="h-px flex-1 bg-stoneborder" />
                      </div>
                      <label className="flex cursor-pointer items-center justify-center gap-2 rounded-xl border-2 border-dashed border-stoneborder bg-surface px-4 py-4 text-xs font-medium text-muted hover:border-accent/50">
                        <Upload className="h-4 w-4 text-accent" />
                        <span>{zipFile ? zipFile.name : "Choose .zip archive to index"}</span>
                        <input
                          type="file"
                          accept=".zip,application/zip"
                          className="hidden"
                          onChange={(e) => setZipFile(e.target.files?.[0] || null)}
                        />
                      </label>
                      {zipFile && (
                        <label className="flex items-center gap-2 text-xs text-muted">
                          <input
                            type="checkbox"
                            checked={keepZipForDownload}
                            onChange={(e) => setKeepZipForDownload(e.target.checked)}
                            className="rounded border-stoneborder text-accent focus:ring-accent"
                          />
                          Retain archive temporarily so attendees can download matched full-res
                          photos (off = zero-bloat delete immediately after indexing)
                        </label>
                      )}
                    </div>
                  )}

                  {/* Indexing Parameters */}
                  <div className="flex flex-wrap items-center justify-between gap-4 border-t border-stoneborder pt-4">
                    <div className="flex flex-wrap items-center gap-4 text-xs">
                      <label className="flex items-center gap-2 text-muted">
                        <span>Min face confidence</span>
                        <input
                          type="number"
                          min={0.1}
                          max={0.95}
                          step={0.05}
                          value={minConfidence}
                          onChange={(e) => setMinConfidence(parseFloat(e.target.value) || 0.5)}
                          className="w-20 rounded-lg border border-stoneborder bg-surface px-2 py-1 text-xs text-ink"
                        />
                      </label>
                      <label className="flex items-center gap-2 text-muted cursor-pointer">
                        <input
                          type="checkbox"
                          checked={resumeMode}
                          onChange={(e) => setResumeMode(e.target.checked)}
                          className="rounded border-stoneborder text-accent focus:ring-accent"
                        />
                        Resumable (skip already-indexed)
                      </label>
                    </div>

                    <button
                      type="button"
                      onClick={handleStartIndex}
                      disabled={startingJob}
                      className="inline-flex items-center gap-2 rounded-xl bg-accent px-5 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-accent-hover disabled:opacity-50"
                    >
                      {startingJob ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <Play className="h-4 w-4" />
                      )}
                      {resumeMode ? "Start / Resume Indexing" : "Run Full Re-Index"}
                    </button>
                  </div>
                </div>

                {/* Live SSE Progress Panel */}
                {currentJob && (
                  <ProgressPanel
                    job={currentJob}
                    onCancel={() =>
                      adminCancelJob(selectedEvent.id, currentJob.id).catch(() => {})
                    }
                  />
                )}

                {/* Event Maintenance Actions */}
                <div className="flex flex-wrap items-center justify-between gap-3 border-t border-stoneborder pt-4">
                  <button
                    type="button"
                    onClick={() => refreshData()}
                    className="inline-flex items-center gap-1.5 text-xs font-medium text-muted hover:text-ink"
                  >
                    <RefreshCw className="h-3.5 w-3.5" />
                    Refresh stats
                  </button>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={handleClearIndex}
                      className="rounded-xl border border-stoneborder bg-surface px-3 py-1.5 text-xs font-medium text-muted hover:text-warm hover:border-warm/40"
                    >
                      Clear Index
                    </button>
                    <button
                      type="button"
                      onClick={handleDeleteEvent}
                      className="inline-flex items-center gap-1 rounded-xl border border-warm/30 bg-warm/5 px-3 py-1.5 text-xs font-medium text-warm hover:bg-warm/10"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      Delete Event
                    </button>
                  </div>
                </div>
              </div>
            ) : (
              !showCreate && (
                <div className="rounded-2xl border border-dashed border-stoneborder bg-surface p-10 text-center space-y-3">
                  <p className="font-serif text-xl font-medium text-ink">
                    Create an event to get started
                  </p>
                  <p className="text-xs text-muted max-w-md mx-auto">
                    Each event gets its own public mobile-friendly URL (like{" "}
                    <code>/e/convocation-2026</code>) that you can drop right into WhatsApp.
                  </p>
                  <button
                    type="button"
                    onClick={() => setShowCreate(true)}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-accent px-4 py-2 text-sm font-semibold text-white hover:bg-accent-hover"
                  >
                    <Plus className="h-4 w-4" />
                    Create First Event
                  </button>
                </div>
              )
            )}
          </div>
        </div>
      </main>

      <LiveBrowserModal
        open={browserModalOpen}
        defaultUrl={sourceUrlInput || "https://login.microsoftonline.com"}
        onClose={() => setBrowserModalOpen(false)}
        onSessionSaved={async (session) => {
          await refreshData();
          setSelectedSessionId(session.id);
          setNotice(`Saved encrypted session "${session.label}" (${session.cookie_count} cookies).`);
        }}
      />
    </div>
  );
};
