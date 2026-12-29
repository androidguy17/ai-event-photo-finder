import React, { useCallback, useEffect, useRef, useState } from "react";
import { ChevronDown, KeyRound, Loader2, LogOut, Plus, Settings, Upload } from "lucide-react";
import { toast } from "sonner";
import {
  adminCancelJob,
  adminClearEventIndex,
  adminCreateEvent,
  adminDeleteEvent,
  adminDeleteEventCover,
  adminDeleteSession,
  adminExportAllEventsBundle,
  adminExportEventBundle,
  adminExportSession,
  adminGetMsalAuthUrl,
  adminImportEventBundle,
  adminListEvents,
  adminListSessions,
  adminLogin,
  adminLogout,
  adminMe,
  adminRenewSession,
  adminStartIndex,
  adminStartZipUploadIndex,
  adminUpdateEvent,
  adminUploadEventCover,
  copyToClipboard,
  type AdminEvent,
  type AdminMeResponse,
  type BrowserSession,
  type IndexJob,
  type IngestionMode,
} from "../api";
import { BrandMark } from "../components/BrandMark";
import { LiveBrowserModal } from "../components/LiveBrowserModal";
import { Badge } from "../components/ui/badge";
import { Button } from "../components/ui/button";
import {
  Drawer,
  DrawerContent,
  DrawerDescription,
  DrawerHeader,
  DrawerTitle,
  DrawerTrigger,
} from "../components/ui/drawer";
import { AdminLogin } from "./admin/AdminLogin";
import { CreateEventDialog } from "./admin/CreateEventDialog";
import { CredentialsDialog } from "./admin/CredentialsDialog";
import { EventSidebar } from "./admin/EventSidebar";
import { EventWorkspace } from "./admin/EventWorkspace";
import { ImportEventDialog } from "./admin/ImportEventDialog";
import { OverviewAnalyticsBar } from "./admin/OverviewAnalyticsBar";

interface AdminPageProps {
  onNavigate: (to: string) => void;
}

export const AdminPage: React.FC<AdminPageProps> = ({ onNavigate }) => {
  const [authLoading, setAuthLoading] = useState(true);
  const [me, setMe] = useState<AdminMeResponse | null>(null);
  const [password, setPassword] = useState("");
  const [loginError, setLoginError] = useState("");
  const [loggingIn, setLoggingIn] = useState(false);

  const [events, setEvents] = useState<AdminEvent[]>([]);
  const [sessions, setSessions] = useState<BrowserSession[]>([]);
  const [selectedEventId, setSelectedEventId] = useState<number | null>(null);
  const [copiedSlug, setCopiedSlug] = useState("");
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);
  const [createDialogOpen, setCreateDialogOpen] = useState(false);
  const [importDialogOpen, setImportDialogOpen] = useState(false);
  const [credentialsDialogOpen, setCredentialsDialogOpen] = useState(false);
  const [exportingBundle, setExportingBundle] = useState(false);
  const [exportingAll, setExportingAll] = useState(false);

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
  const lastSyncedEventIdRef = useRef<number | null>(null);

  const selectedEvent = events.find((e) => e.id === selectedEventId) || null;

  const subscribeJob = useCallback((eventId: number, jobId: number) => {
    const existing = sseRefs.current[eventId];
    if (existing) existing.close();

    const es = new EventSource(`/api/admin/events/${eventId}/jobs/${jobId}/stream`, {
      withCredentials: true,
    });
    sseRefs.current[eventId] = es;

    es.onmessage = (evt) => {
      try {
        const job = JSON.parse(evt.data) as IndexJob;
        setActiveJobs((prev) => ({ ...prev, [eventId]: job }));
        if (["completed", "failed", "cancelled"].includes(job.status)) {
          es.close();
          delete sseRefs.current[eventId];
          if (job.status === "completed") {
            toast.success(`Scan complete — ${job.indexed_items} indexed, ${job.faces_found} faces.`);
          } else if (job.status === "failed") {
            toast.error("Photo scan stopped with an error.");
          } else {
            toast.info("Photo scan cancelled.");
          }
          void refreshDataRef.current();
        }
      } catch {
        // ignore parse errors
      }
    };

    es.onerror = () => {
      es.close();
      delete sseRefs.current[eventId];
    };
  }, []);

  const refreshData = useCallback(async () => {
    const [evList, sessList] = await Promise.all([adminListEvents(), adminListSessions()]);
    setEvents(evList);
    setSessions(sessList);
    setSelectedEventId((prevId) => {
      if (evList.length === 0) return null;
      if (prevId !== null && evList.some((e) => e.id === prevId)) return prevId;
      return evList[0].id;
    });

    const nextJobs: Record<number, IndexJob> = {};
    for (const ev of evList) {
      if (ev.latest_job) {
        nextJobs[ev.id] = ev.latest_job;
      }
    }
    setActiveJobs((prev) => {
      const merged = { ...prev };
      for (const [idStr, job] of Object.entries(nextJobs)) {
        const id = Number(idStr);
        // Always update if server has a newer job or no active SSE overwriting it
        if (!sseRefs.current[id]) {
          merged[id] = job;
        }
      }
      return merged;
    });

    // Auto-resubscribe SSE for any event that already has a running/pending job on load
    for (const ev of evList) {
      const job = ev.latest_job;
      if (
        job &&
        (job.status === "running" || job.status === "pending") &&
        !sseRefs.current[ev.id]
      ) {
        subscribeJob(ev.id, job.id);
      }
    }
  }, [subscribeJob]);

  const refreshDataRef = useRef(refreshData);
  useEffect(() => {
    refreshDataRef.current = refreshData;
  }, [refreshData]);

  useEffect(() => {
    adminMe()
      .then((info) => {
        setMe(info);
        if (info.authenticated) return refreshData();
      })
      .catch(() => {
        toast.error("Could not connect to organizer service.");
      })
      .finally(() => setAuthLoading(false));

    return () => {
      Object.values(sseRefs.current).forEach((es) => es.close());
      sseRefs.current = {};
    };
  }, [refreshData]);

  // Sync form fields ONLY when the active event changes (fixes sessions.length reset bug)
  useEffect(() => {
    if (!selectedEvent) {
      lastSyncedEventIdRef.current = null;
      return;
    }
    if (lastSyncedEventIdRef.current === selectedEvent.id) return;
    lastSyncedEventIdRef.current = selectedEvent.id;

    const cfg = selectedEvent.source_config || {};
    setSourceUrlInput(cfg.folder_url || cfg.zip_url || "");
    setSelectedSessionId(cfg.session_id ? Number(cfg.session_id) : null);
    setMinConfidence(selectedEvent.min_confidence ?? 0.5);
    setZipFile(null);
  }, [selectedEvent]);

  // Keep selectedSessionId valid without overwriting user-typed sourceUrlInput
  useEffect(() => {
    if (sessions.length === 0) {
      setSelectedSessionId(null);
      return;
    }
    setSelectedSessionId((prev) => {
      if (prev !== null && sessions.some((s) => s.id === prev)) return prev;
      const cfgId = selectedEvent?.source_config?.session_id
        ? Number(selectedEvent.source_config.session_id)
        : null;
      if (cfgId !== null && sessions.some((s) => s.id === cfgId)) return cfgId;
      return sessions[0].id;
    });
  }, [sessions, selectedEvent?.source_config?.session_id]);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoggingIn(true);
    setLoginError("");
    try {
      await adminLogin(password);
      setPassword("");
      const info = await adminMe();
      setMe(info);
      await refreshData();
      toast.success("Signed in.");
    } catch (err: any) {
      setLoginError(err.message || "Invalid password.");
    } finally {
      setLoggingIn(false);
    }
  };

  const handleLogout = async () => {
    await adminLogout();
    Object.values(sseRefs.current).forEach((es) => es.close());
    sseRefs.current = {};
    setMe((prev) => (prev ? { ...prev, authenticated: false } : null));
    toast.info("Signed out.");
  };

  const handleCreateEvent = async (payload: {
    title: string;
    slug: string;
    eventDate: string;
    description: string;
    emoji: string;
    coverFile: File | null;
    mode: IngestionMode;
    sourceUrl: string;
    minConfidence: number;
  }) => {
    const slug =
      payload.slug.trim().toLowerCase() ||
      payload.title
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-|-$/g, "");
    try {
      const cfg =
        payload.mode === "zip_source"
          ? { zip_url: payload.sourceUrl.trim() }
          : { folder_url: payload.sourceUrl.trim(), session_id: sessions[0]?.id ?? null };
      const created = await adminCreateEvent({
        slug,
        title: payload.title.trim(),
        description: payload.description.trim(),
        event_date: payload.eventDate.trim(),
        emoji: payload.emoji.trim(),
        ingestion_mode: payload.mode,
        source_config: cfg,
        min_confidence: payload.minConfidence,
      });
      if (payload.coverFile) {
        try {
          await adminUploadEventCover(created.id, payload.coverFile);
        } catch (err: any) {
          toast.error(err.message || "Event created, but cover image upload failed.");
        }
      }
      await refreshData();
      setSelectedEventId(created.id);
      toast.success(`Created "/e/${created.slug}".`);
    } catch (err: any) {
      toast.error(err.message || "Could not create event.");
      throw err;
    }
  };

  const handleUpdateEventMeta = async (payload: {
    title: string;
    event_date: string;
    description: string;
    emoji: string;
  }) => {
    if (!selectedEvent) return;
    try {
      await adminUpdateEvent(selectedEvent.id, payload);
      await refreshData();
      toast.success("Event updated.");
    } catch (err: any) {
      toast.error(err.message || "Could not update event.");
      throw err;
    }
  };

  const handleUploadCover = async (file: File) => {
    if (!selectedEvent) return;
    try {
      await adminUploadEventCover(selectedEvent.id, file);
      await refreshData();
      toast.success("Cover image updated.");
    } catch (err: any) {
      toast.error(err.message || "Could not upload cover image.");
    }
  };

  const handleDeleteCover = async () => {
    if (!selectedEvent) return;
    try {
      await adminDeleteEventCover(selectedEvent.id);
      await refreshData();
      toast.success("Cover image removed.");
    } catch (err: any) {
      toast.error(err.message || "Could not remove cover image.");
    }
  };

  const handleSwitchMode = async (mode: IngestionMode) => {
    if (!selectedEvent) return;
    try {
      await adminUpdateEvent(selectedEvent.id, { ingestion_mode: mode });
      await refreshData();
    } catch (err: any) {
      toast.error(err.message || "Could not update source mode.");
    }
  };

  const handleStartIndex = async () => {
    if (!selectedEvent) return;
    setStartingJob(true);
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
      toast.success("Photo scan started.");
    } catch (err: any) {
      toast.error(err.message || "Failed to start photo scan.");
    } finally {
      setStartingJob(false);
    }
  };

  const handleCopyShareLink = async (slug: string) => {
    const url = `${window.location.origin}/e/${slug}`;
    const ok = await copyToClipboard(url);
    if (ok) {
      setCopiedSlug(slug);
      toast.success("Attendee link copied.");
      setTimeout(() => setCopiedSlug(""), 2000);
    } else {
      toast.error("Could not copy automatically. Please copy the link manually.");
    }
  };

  const handleClearIndex = async () => {
    if (!selectedEvent) return;
    try {
      await adminClearEventIndex(selectedEvent.id);
      await refreshData();
      toast.success("Event index cleared.");
    } catch (err: any) {
      toast.error(err.message || "Could not clear index.");
    }
  };

  const handleDeleteEvent = async () => {
    if (!selectedEvent) return;
    try {
      const targetId = selectedEvent.id;
      if (sseRefs.current[targetId]) {
        sseRefs.current[targetId].close();
        delete sseRefs.current[targetId];
      }
      await adminDeleteEvent(targetId);
      setSelectedEventId(null);
      lastSyncedEventIdRef.current = null;
      await refreshData();
      toast.success("Event deleted.");
    } catch (err: any) {
      toast.error(err.message || "Could not delete event.");
    }
  };

  const handleDeleteSession = async (sessionId: number) => {
    try {
      await adminDeleteSession(sessionId);
      await refreshData();
      toast.success("Session deleted.");
    } catch (err: any) {
      toast.error(err.message || "Could not delete session.");
    }
  };

  const handleRenewSession = async (sessionId: number) => {
    try {
      const res = await adminRenewSession(sessionId, false);
      await refreshData();
      if (res.valid) {
        toast.success(res.detail || "Session is active.");
      } else {
        toast.error(res.detail || "Session expired — click Connect to sign in.");
      }
    } catch (err: any) {
      toast.error(err.message || "Could not check/renew session.");
    }
  };

  const handleCopySession = async (sessionId: number) => {
    try {
      const res = await adminExportSession(sessionId);
      await copyToClipboard(JSON.stringify(res.storage_state));
      toast.success("Copied full M365 session JSON (paste into Cloud Run → M365 Sessions).");
    } catch (err: any) {
      toast.error(err.message || "Could not copy session JSON.");
    }
  };

  const handleSessionChange = async (sessionId: number | null) => {
    setSelectedSessionId(sessionId);
    if (!selectedEvent) return;
    try {
      await adminUpdateEvent(selectedEvent.id, {
        source_config: {
          ...(selectedEvent.source_config || {}),
          session_id: sessionId,
        },
      });
      await refreshData();
      toast.success(sessionId ? "Linked M365 session to event." : "Unlinked M365 session.");
    } catch (err: any) {
      toast.error(err.message || "Could not save event session.");
    }
  };

  const handleMsalStart = async () => {
    try {
      const url = await adminGetMsalAuthUrl();
      window.open(url, "_blank", "noopener,noreferrer");
    } catch (err: any) {
      toast.error(err.message || "Could not open MSAL auth URL.");
    }
  };

  const handleExportBundle = async () => {
    if (!selectedEvent) return;
    setExportingBundle(true);
    try {
      const filename = await adminExportEventBundle(selectedEvent.id, selectedEvent.slug);
      toast.success(`Exported ${filename} (cookie-free).`);
    } catch (err: any) {
      toast.error(err.message || "Could not export event bundle.");
    } finally {
      setExportingBundle(false);
    }
  };

  const handleExportAllBundles = async () => {
    if (exportingAll || events.length === 0) return;
    setExportingAll(true);
    const toastId = toast.loading(`Packing all ${events.length} events into one archive...`);
    try {
      const filename = await adminExportAllEventsBundle();
      toast.success(`Exported ${filename} (${events.length} events, cookie-free).`, {
        id: toastId,
      });
    } catch (err: any) {
      toast.error(err.message || "Could not export all events.", { id: toastId });
    } finally {
      setExportingAll(false);
    }
  };

  const handleImportEvent = async (payload: {
    file: File;
    slugOverride: string;
    replaceExisting: boolean;
    onProgress?: (progress: {
      phase: "uploading" | "importing";
      percent: number;
      chunk: number;
      totalChunks: number;
    }) => void;
  }) => {
    try {
      const result = await adminImportEventBundle(payload);
      await refreshData();
      setSelectedEventId(result.event.id);
      if (result.imported_count > 1) {
        const totalPhotos = result.events.reduce((s, e) => s + (e.photo_count || 0), 0);
        const totalFaces = result.events.reduce((s, e) => s + (e.face_count || 0), 0);
        toast.success(
          `Imported ${result.imported_count} events (${totalPhotos.toLocaleString()} photos, ${totalFaces.toLocaleString()} faces)!`
        );
      } else {
        toast.success(
          `Imported "/e/${result.event.slug}" (${result.event.photo_count} photos, ${result.event.face_count} faces).`
        );
      }
    } catch (err: any) {
      toast.error(err.message || "Could not import event bundle.");
      throw err;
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
      <AdminLogin
        password={password}
        loginError={loginError}
        submitting={loggingIn}
        onPasswordChange={setPassword}
        onSubmit={handleLogin}
        onBackHome={() => onNavigate("/")}
      />
    );
  }

  const currentJob = selectedEvent ? activeJobs[selectedEvent.id] || null : null;

  return (
    <div className="min-h-dvh flex flex-col">
      {/* Sticky Header */}
      <header className="sticky top-0 z-30 border-b-[1.5px] border-ink bg-paper/95 backdrop-blur-sm pt-safe">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-2 px-4 sm:px-6 pb-3">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => onNavigate("/")}
              className="inline-flex min-h-[44px] items-center gap-2.5 rounded-xl text-sm font-bold text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink"
            >
              <BrandMark className="h-9 w-9 rounded-xl shadow-brutal-xs" />
              <span className="font-display text-base font-bold">youFinder</span>
            </button>
            <Badge variant="soft" className="hidden md:inline-flex">
              {me.face_engine.model} · {me.face_engine.device.toUpperCase()}
              {me.search_only_mode ? " · Search-only" : ""}
            </Badge>
          </div>

          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setCredentialsDialogOpen(true)}
              title="Change M365 auto-renewal login or admin password"
            >
              <Settings className="h-3.5 w-3.5 text-ink" />
              <span className="hidden sm:inline">Settings</span>
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setBrowserModalOpen(true)}
            >
              <KeyRound className="h-3.5 w-3.5 text-accent" />
              <span className="hidden sm:inline">M365 Sessions</span>
              <span className="rounded-full bg-accent-soft px-1.5 py-0.5 text-[11px] font-semibold text-accent tabular-nums">
                {sessions.length}
              </span>
            </Button>
            <Button type="button" variant="outline" size="sm" onClick={handleLogout}>
              <LogOut className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Log out</span>
            </Button>
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-6xl flex-1 px-4 sm:px-6 py-5 pb-12 space-y-5">
        {/* Site-Wide Visits, Most Clicked Album & Basic Analytics */}
        <OverviewAnalyticsBar
          onSelectEvent={(id) => setSelectedEventId(id)}
          refreshSignal={events.length}
        />

        {/* Mobile (<lg) Event Switcher Bar powered by Vaul Drawer */}
        <div className="flex items-center gap-2 lg:hidden">
          <Drawer open={mobileDrawerOpen} onOpenChange={setMobileDrawerOpen}>
            <DrawerTrigger asChild>
              <button
                type="button"
                className="flex min-h-[48px] flex-1 items-center justify-between gap-2 rounded-xl border border-stoneborder bg-surface px-4 py-2.5 text-left shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <div className="min-w-0">
                  <span className="block text-[11px] font-semibold uppercase tracking-wider text-muted">
                    Event
                  </span>
                  <span className="block truncate text-sm font-semibold text-ink">
                    {selectedEvent ? selectedEvent.title : "Choose an event"}
                  </span>
                </div>
                <ChevronDown className="h-4 w-4 shrink-0 text-muted" />
              </button>
            </DrawerTrigger>
            <DrawerContent>
              <DrawerHeader>
                <DrawerTitle>Events &amp; Sessions</DrawerTitle>
                <DrawerDescription>Switch events or manage Microsoft 365 sign-ins</DrawerDescription>
              </DrawerHeader>
              <EventSidebar
                bare
                events={events}
                sessions={sessions}
                selectedEventId={selectedEventId}
                activeJobs={activeJobs}
                onSelectEvent={(id) => {
                  setSelectedEventId(id);
                  setMobileDrawerOpen(false);
                }}
                onOpenCreate={() => {
                  setMobileDrawerOpen(false);
                  setCreateDialogOpen(true);
                }}
                onOpenImport={() => {
                  setMobileDrawerOpen(false);
                  setImportDialogOpen(true);
                }}
                onExportAll={() => {
                  setMobileDrawerOpen(false);
                  void handleExportAllBundles();
                }}
                exportingAll={exportingAll}
                onConnectSession={() => {
                  setMobileDrawerOpen(false);
                  setBrowserModalOpen(true);
                }}
                onRenewSession={handleRenewSession}
                onCopySession={handleCopySession}
                onDeleteSession={handleDeleteSession}
              />
            </DrawerContent>
          </Drawer>

          <Button
            type="button"
            size="default"
            onClick={() => setCreateDialogOpen(true)}
            className="min-h-[48px] shrink-0"
          >
            <Plus className="h-4 w-4" />
            <span>New</span>
          </Button>
        </div>

        <div className="grid gap-6 lg:grid-cols-[300px_1fr]">
          {/* Desktop Sidebar */}
          <aside className="hidden lg:block">
            <EventSidebar
              events={events}
              sessions={sessions}
              selectedEventId={selectedEventId}
              activeJobs={activeJobs}
              onSelectEvent={setSelectedEventId}
              onOpenCreate={() => setCreateDialogOpen(true)}
              onOpenImport={() => setImportDialogOpen(true)}
              onExportAll={() => void handleExportAllBundles()}
              exportingAll={exportingAll}
              onConnectSession={() => setBrowserModalOpen(true)}
              onRenewSession={handleRenewSession}
              onCopySession={handleCopySession}
              onDeleteSession={handleDeleteSession}
            />
          </aside>

          {/* Main Workspace */}
          <div>
            {selectedEvent ? (
              <EventWorkspace
                event={selectedEvent}
                me={me}
                sessions={sessions}
                currentJob={currentJob}
                copiedSlug={copiedSlug}
                sourceUrlInput={sourceUrlInput}
                selectedSessionId={selectedSessionId}
                msalToken={msalToken}
                minConfidence={minConfidence}
                resumeMode={resumeMode}
                keepZipForDownload={keepZipForDownload}
                zipFile={zipFile}
                startingJob={startingJob}
                exportingBundle={exportingBundle}
                onCopyShareLink={handleCopyShareLink}
                onSwitchMode={handleSwitchMode}
                onSourceUrlChange={setSourceUrlInput}
                onSessionChange={handleSessionChange}
                onMsalTokenChange={setMsalToken}
                onMinConfidenceChange={setMinConfidence}
                onResumeModeChange={setResumeMode}
                onKeepZipChange={setKeepZipForDownload}
                onZipFileChange={setZipFile}
                onOpenBrowserModal={() => setBrowserModalOpen(true)}
                onStartMsal={handleMsalStart}
                onStartIndex={handleStartIndex}
                onCancelJob={(jobId) => {
                  adminCancelJob(selectedEvent.id, jobId)
                    .then(() => toast.info("Stopping scan..."))
                    .catch(() => toast.error("Could not cancel scan."));
                }}
                onRefresh={() => {
                  refreshData()
                    .then(() => toast.success("Stats refreshed."))
                    .catch(() => toast.error("Failed to refresh stats."));
                }}
                onExportBundle={handleExportBundle}
                onUpdateEventMeta={handleUpdateEventMeta}
                onUploadCover={handleUploadCover}
                onDeleteCover={handleDeleteCover}
                onClearIndex={handleClearIndex}
                onDeleteEvent={handleDeleteEvent}
              />
            ) : (
              <div className="rounded-2xl border border-dashed border-stoneborder bg-surface p-10 text-center space-y-4">
                <p className="font-serif text-2xl font-medium text-ink">
                  Create or import an event
                </p>
                <p className="mx-auto max-w-md text-sm leading-relaxed text-muted">
                  Each event gets its own mobile-friendly link (like{" "}
                  <code className="rounded bg-secondary px-1.5 py-0.5 text-xs">
                    /e/convocation-2026
                  </code>
                  ) ready to share on WhatsApp. Already indexed on your Mac? Import its{" "}
                  <code className="rounded bg-secondary px-1.5 py-0.5 text-xs">.framefind.zip</code>{" "}
                  bundle directly.
                </p>
                <div className="flex flex-wrap items-center justify-center gap-2.5">
                  <Button type="button" size="lg" onClick={() => setCreateDialogOpen(true)}>
                    <Plus className="h-4 w-4" />
                    Create First Event
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="lg"
                    onClick={() => setImportDialogOpen(true)}
                  >
                    <Upload className="h-4 w-4" />
                    Import Bundle
                  </Button>
                </div>
              </div>
            )}
          </div>
        </div>
      </main>

      <CreateEventDialog
        open={createDialogOpen}
        onOpenChange={setCreateDialogOpen}
        onCreate={handleCreateEvent}
      />

      <ImportEventDialog
        open={importDialogOpen}
        serverModel={me.face_engine.model}
        onOpenChange={setImportDialogOpen}
        onImport={handleImportEvent}
      />

      <CredentialsDialog
        open={credentialsDialogOpen}
        onOpenChange={setCredentialsDialogOpen}
        onUpdated={refreshData}
      />

      <LiveBrowserModal
        open={browserModalOpen}
        defaultUrl={sourceUrlInput || "https://login.microsoftonline.com"}
        onClose={() => setBrowserModalOpen(false)}
        onSessionSaved={async (session) => {
          await refreshData();
          setSelectedSessionId(session.id);
          toast.success(`Saved session "${session.label}" (${session.cookie_count} cookies).`);
        }}
      />
    </div>
  );
};

export default AdminPage;
