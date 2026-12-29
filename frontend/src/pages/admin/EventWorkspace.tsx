import React, { useState } from "react";
import { BarChart3, Check, Copy, Download, ExternalLink, FolderKanban, Loader2, RefreshCw, Trash2 } from "lucide-react";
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
import { AnalyticsPanel } from "./AnalyticsPanel";
import { IngestionModeForm } from "./IngestionModeForm";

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
  onClearIndex,
  onDeleteEvent,
}) => {
  const [confirmClearOpen, setConfirmClearOpen] = useState(false);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const [activeTab, setActiveTab] = useState<"source" | "analytics">("source");

  return (
    <div className="brutal-card p-5 sm:p-6 space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 border-b-[1.5px] border-ink pb-5">
        <div className="space-y-2 min-w-0">
          <h1 className="font-display text-2xl sm:text-3xl font-bold leading-tight text-ink">
            {event.title}
          </h1>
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
