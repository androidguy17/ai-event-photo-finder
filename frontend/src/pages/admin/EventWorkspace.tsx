import React, { useState } from "react";
import { BarChart3, Check, Copy, Download, ExternalLink, FolderKanban, ImagePlus, Loader2, Pencil, RefreshCw, Trash2, X } from "lucide-react";
import type { AdminEvent, AdminMeResponse, BrowserSession, IndexJob, IngestionMode } from "../../api";
import { ProgressPanel } from "../../components/ProgressPanel";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "../../components/ui/alert-dialog";
import { Badge } from "../../components/ui/badge";
import { Button } from "../../components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "../../components/ui/dialog";
import { Input } from "../../components/ui/input";
import { Label } from "../../components/ui/label";
import { AnalyticsPanel } from "./AnalyticsPanel";
import { EVENT_EMOJI_PRESETS } from "./CreateEventDialog";
import { IngestionModeForm } from "./IngestionModeForm";
import { cn } from "../../lib/utils";

interface EventWorkspaceProps {
  event: AdminEvent;
  me: AdminMeResponse;
  sessions: BrowserSession[];
  currentJob: IndexJob | null;
  copiedSlug: string;
  sourceUrlInput: string;
  selectedSessionId: number | null;
  msalToken: string;
  minConfidence: number;
  resumeMode: boolean;
  keepZipForDownload: boolean;
  zipFile: File | null;
  startingJob: boolean;
  exportingBundle: boolean;
  onCopyShareLink: (slug: string) => void;
  onSwitchMode: (mode: IngestionMode) => void;
  onSourceUrlChange: (value: string) => void;
  onSessionChange: (value: number | null) => void;
  onMsalTokenChange: (value: string) => void;
  onMinConfidenceChange: (value: number) => void;
  onResumeModeChange: (value: boolean) => void;
  onKeepZipChange: (value: boolean) => void;
  onZipFileChange: (file: File | null) => void;
  onOpenBrowserModal: () => void;
  onStartMsal: () => void;
  onStartIndex: () => void;
  onCancelJob: (jobId: number) => void;
  onRefresh: () => void;
  onExportBundle: () => void;
  onUpdateEventMeta: (payload: {
    title: string;
    event_date: string;
    description: string;
    emoji: string;
  }) => Promise<void>;
  onUploadCover: (file: File) => Promise<void>;
  onDeleteCover: () => Promise<void>;
  onClearIndex: () => Promise<void>;
  onDeleteEvent: () => Promise<void>;
}

export const EventWorkspace: React.FC<EventWorkspaceProps> = ({
  event,
  me,
  sessions,
  currentJob,
  copiedSlug,
  sourceUrlInput,
  selectedSessionId,
  msalToken,
  minConfidence,
  resumeMode,
  keepZipForDownload,
  zipFile,
  startingJob,
  exportingBundle,
  onCopyShareLink,
  onSwitchMode,
  onSourceUrlChange,
  onSessionChange,
  onMsalTokenChange,
  onMinConfidenceChange,
  onResumeModeChange,
  onKeepZipChange,
  onZipFileChange,
  onOpenBrowserModal,
  onStartMsal,
  onStartIndex,
  onCancelJob,
  onRefresh,
  onExportBundle,
  onUpdateEventMeta,
  onUploadCover,
  onDeleteCover,
  onClearIndex,
  onDeleteEvent,
}) => {
  const [confirmClearOpen, setConfirmClearOpen] = useState(false);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const [editOpen, setEditOpen] = useState(false);
  const [editTitle, setEditTitle] = useState(event.title);
  const [editDate, setEditDate] = useState(event.event_date || "");
  const [editDesc, setEditDesc] = useState(event.description || "");
  const [editEmoji, setEditEmoji] = useState(event.emoji || "");
  const [savingMeta, setSavingMeta] = useState(false);
  const [coverBusy, setCoverBusy] = useState(false);
  const [activeTab, setActiveTab] = useState<"source" | "analytics">("source");

  const openEditDialog = () => {
    setEditTitle(event.title);
    setEditDate(event.event_date || "");
    setEditDesc(event.description || "");
    setEditEmoji(event.emoji || "");
    setEditOpen(true);
  };

  const handleSaveMeta = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editTitle.trim()) return;
    setSavingMeta(true);
    try {
      await onUpdateEventMeta({
        title: editTitle.trim(),
        event_date: editDate.trim(),
        description: editDesc.trim(),
        emoji: editEmoji.trim(),
      });
      setEditOpen(false);
    } finally {
      setSavingMeta(false);
    }
  };

  return (
    <div className="brutal-card p-5 sm:p-6 space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 border-b-[1.5px] border-ink pb-5">
        <div className="flex items-start gap-3 min-w-0">
          {event.cover_url ? (
            <img
              src={`${event.cover_url}?v=${encodeURIComponent(event.updated_at)}`}
              alt=""
              className="h-14 w-14 shrink-0 rounded-2xl border-[1.5px] border-ink object-cover shadow-brutal-xs"
            />
          ) : event.emoji ? (
            <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl border-[1.5px] border-ink bg-butter text-2xl shadow-brutal-xs">
              {event.emoji}
            </div>
          ) : null}
          <div className="space-y-2 min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="font-display text-2xl sm:text-3xl font-bold leading-tight text-ink">
                {event.title}
              </h1>
              <button
                type="button"
                onClick={openEditDialog}
                aria-label="Edit event name, emoji, or cover"
                className="inline-flex h-8 w-8 items-center justify-center rounded-full border-[1.25px] border-ink bg-paper text-ink shadow-brutal-xs hover:bg-butter"
              >
                <Pencil className="h-3.5 w-3.5" />
              </button>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant="soft" className="tabular-nums">
                {event.photo_count.toLocaleString()} photos indexed
              </Badge>
              <Badge variant="mint" className="tabular-nums">
                {event.face_count.toLocaleString()} faces found
              </Badge>
              {event.error_count > 0 && (
                <Badge variant="warm" className="tabular-nums">
                  {event.error_count} skipped/errors
                </Badge>
              )}
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button type="button" variant="outline" size="sm" onClick={() => onCopyShareLink(event.slug)}>
            {copiedSlug === event.slug ? (
              <>
                <Check className="h-3.5 w-3.5 text-mint-ink" />
                Copied Link
              </>
            ) : (
              <>
                <Copy className="h-3.5 w-3.5" />
                Copy /e/{event.slug}
              </>
            )}
          </Button>
          <a
            href={`/e/${encodeURIComponent(event.slug)}`}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-[40px] sm:min-h-[34px] items-center gap-1.5 rounded-full border-[1.25px] border-ink bg-butter px-3.5 py-1.5 text-xs font-bold text-ink shadow-brutal-xs transition-colors hover:bg-butter-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink"
          >
            <ExternalLink className="h-3.5 w-3.5" />
            Open Attendee Page
          </a>
        </div>
      </div>

      {/* Room Clean–style Segmented Tab Switcher */}
      <div className="grid grid-cols-2 overflow-hidden rounded-xl border-[1.5px] border-ink bg-paper divide-x-[1.5px] divide-ink shadow-brutal-xs max-w-sm">
        <button
          type="button"
          onClick={() => setActiveTab("source")}
          className={`inline-flex min-h-[42px] items-center justify-center gap-1.5 px-3 font-display text-xs font-bold transition-colors ${
            activeTab === "source" ? "bg-lavender text-ink" : "bg-surface text-muted hover:text-ink"
          }`}
        >
          <FolderKanban className="h-3.5 w-3.5" />
          Indexing &amp; Source
        </button>
        <button
          type="button"
          onClick={() => setActiveTab("analytics")}
          className={`inline-flex min-h-[42px] items-center justify-center gap-1.5 px-3 font-display text-xs font-bold transition-colors ${
            activeTab === "analytics" ? "bg-mint text-mint-ink" : "bg-surface text-muted hover:text-ink"
          }`}
        >
          <BarChart3 className="h-3.5 w-3.5" />
          Analytics
        </button>
      </div>

      {activeTab === "analytics" ? (
        <AnalyticsPanel eventId={event.id} />
      ) : (
        <>
          {/* Source & Indexing */}
          <IngestionModeForm
            event={event}
            me={me}
            sessions={sessions}
            sourceUrlInput={sourceUrlInput}
            selectedSessionId={selectedSessionId}
            msalToken={msalToken}
            minConfidence={minConfidence}
            resumeMode={resumeMode}
            keepZipForDownload={keepZipForDownload}
            zipFile={zipFile}
            startingJob={startingJob}
            onSwitchMode={onSwitchMode}
            onSourceUrlChange={onSourceUrlChange}
            onSessionChange={onSessionChange}
            onMsalTokenChange={onMsalTokenChange}
            onMinConfidenceChange={onMinConfidenceChange}
            onResumeModeChange={onResumeModeChange}
            onKeepZipChange={onKeepZipChange}
            onZipFileChange={onZipFileChange}
            onOpenBrowserModal={onOpenBrowserModal}
            onStartMsal={onStartMsal}
            onStartIndex={onStartIndex}
          />

          {/* Live SSE Progress Panel */}
          {currentJob && (
            <ProgressPanel job={currentJob} onCancel={() => onCancelJob(currentJob.id)} />
          )}
        </>
      )}

      {/* Maintenance Actions */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-t-[1.5px] border-ink pt-4">
        <div className="flex flex-wrap items-center gap-2">
          <Button type="button" variant="ghost" size="sm" onClick={onRefresh}>
            <RefreshCw className="h-3.5 w-3.5" />
            Refresh stats
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={event.photo_count === 0 || exportingBundle}
            title={
              event.photo_count === 0
                ? "Index at least one photo before exporting"
                : "Download cookie-free event bundle for cloud upload"
            }
            onClick={onExportBundle}
          >
            {exportingBundle ? (
              <>
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                Exporting…
              </>
            ) : (
              <>
                <Download className="h-3.5 w-3.5" />
                Export Bundle
              </>
            )}
          </Button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setConfirmClearOpen(true)}
          >
            Clear Index
          </Button>
          <Button
            type="button"
            variant="destructive-outline"
            size="sm"
            onClick={() => setConfirmDeleteOpen(true)}
          >
            <Trash2 className="h-3.5 w-3.5" />
            Delete Event
          </Button>
        </div>
      </div>

      {/* Clear Index Confirmation */}
      <AlertDialog open={confirmClearOpen} onOpenChange={setConfirmClearOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Clear indexed photos?</AlertDialogTitle>
            <AlertDialogDescription>
              This removes all saved thumbnails and face matches for &ldquo;{event.title}&rdquo;.
              Your original photos stay untouched in your folder or archive.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              destructive
              onClick={async () => {
                setConfirmClearOpen(false);
                await onClearIndex();
              }}
            >
              Clear Index
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Edit Event (Rename, Emoji, Cover) Dialog */}
      <Dialog open={editOpen} onOpenChange={setEditOpen}>
        <DialogContent className="max-w-lg flex flex-col p-0">
          <DialogHeader>
            <DialogTitle>Edit Event</DialogTitle>
            <DialogDescription>
              Rename this event, pick an emoji, or upload a cover image.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSaveMeta} className="flex flex-col overflow-hidden">
            <div className="flex-1 overflow-y-auto px-5 py-4 space-y-4">
              <div className="space-y-1.5">
                <Label htmlFor="edit-event-title">Event title *</Label>
                <Input
                  id="edit-event-title"
                  required
                  value={editTitle}
                  onChange={(e) => setEditTitle(e.target.value)}
                  placeholder="Filmy Shaam 2026"
                />
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="edit-event-date">Event date</Label>
                  <Input
                    id="edit-event-date"
                    value={editDate}
                    onChange={(e) => setEditDate(e.target.value)}
                    placeholder="11 Dec 2026"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="edit-event-desc">Short description</Label>
                  <Input
                    id="edit-event-desc"
                    value={editDesc}
                    onChange={(e) => setEditDesc(e.target.value)}
                    placeholder="Campus event gallery"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="edit-event-emoji">Event emoji</Label>
                <div className="flex flex-wrap items-center gap-1.5">
                  {EVENT_EMOJI_PRESETS.map((em) => (
                    <button
                      key={em}
                      type="button"
                      onClick={() => setEditEmoji(editEmoji === em ? "" : em)}
                      className={cn(
                        "flex h-9 w-9 items-center justify-center rounded-xl border-[1.25px] text-lg transition-colors",
                        editEmoji === em
                          ? "border-ink bg-butter shadow-brutal-xs"
                          : "border-ink/30 bg-paper hover:border-ink"
                      )}
                    >
                      {em}
                    </button>
                  ))}
                  <Input
                    id="edit-event-emoji"
                    value={editEmoji}
                    onChange={(e) => setEditEmoji(e.target.value.slice(0, 8))}
                    placeholder="Custom"
                    className="h-9 min-h-[36px] w-20 px-2 text-center text-sm"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <Label>Cover image (optional)</Label>
                <div className="flex items-center gap-3">
                  {event.cover_url ? (
                    <div className="relative h-16 w-16 shrink-0 overflow-hidden rounded-xl border-[1.5px] border-ink shadow-brutal-xs">
                      <img
                        src={`${event.cover_url}?v=${encodeURIComponent(event.updated_at)}`}
                        alt="Current cover"
                        className="h-full w-full object-cover"
                      />
                      <button
                        type="button"
                        disabled={coverBusy}
                        onClick={async () => {
                          setCoverBusy(true);
                          try {
                            await onDeleteCover();
                          } finally {
                            setCoverBusy(false);
                          }
                        }}
                        aria-label="Remove cover image"
                        className="absolute right-0.5 top-0.5 flex h-5 w-5 items-center justify-center rounded-full border border-ink bg-surface text-ink hover:bg-danger-soft"
                      >
                        <X className="h-3 w-3" />
                      </button>
                    </div>
                  ) : null}
                  <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border-[1.5px] border-dashed border-ink/60 bg-paper px-3.5 py-2.5 text-xs font-bold text-ink hover:bg-lavender/40">
                    {coverBusy ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <ImagePlus className="h-4 w-4" />
                    )}
                    <span>{event.cover_url ? "Replace image" : "Upload image"}</span>
                    <input
                      type="file"
                      accept="image/*"
                      className="sr-only"
                      disabled={coverBusy}
                      onChange={async (e) => {
                        const f = e.target.files?.[0];
                        e.currentTarget.value = "";
                        if (!f) return;
                        setCoverBusy(true);
                        try {
                          await onUploadCover(f);
                        } finally {
                          setCoverBusy(false);
                        }
                      }}
                    />
                  </label>
                </div>
              </div>
            </div>

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setEditOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={savingMeta || !editTitle.trim()}>
                {savingMeta && <Loader2 className="h-4 w-4 animate-spin" />}
                Save Changes
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Delete Event Confirmation */}
      <AlertDialog open={confirmDeleteOpen} onOpenChange={setConfirmDeleteOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete this event permanently?</AlertDialogTitle>
            <AlertDialogDescription>
              &ldquo;{event.title}&rdquo; and its attendee link (/e/{event.slug}) will stop working
              immediately.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              destructive
              onClick={async () => {
                setConfirmDeleteOpen(false);
                await onDeleteEvent();
              }}
            >
              Delete Event
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
};
