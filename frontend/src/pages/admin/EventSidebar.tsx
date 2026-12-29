import React from "react";
import { Download, Loader2, Plus, Upload } from "lucide-react";
import type { AdminEvent, BrowserSession, IndexJob } from "../../api";
import { Button } from "../../components/ui/button";
import { SessionsPanel } from "./SessionsPanel";
import { cn } from "../../lib/utils";

interface EventSidebarProps {
  events: AdminEvent[];
  sessions: BrowserSession[];
  selectedEventId: number | null;
  activeJobs: Record<number, IndexJob>;
  onSelectEvent: (eventId: number) => void;
  onOpenCreate: () => void;
  onOpenImport: () => void;
  onExportAll: () => void;
  exportingAll?: boolean;
  onConnectSession: () => void;
  onRenewSession: (sessionId: number) => Promise<void>;
  onCopySession: (sessionId: number) => Promise<void>;
  onDeleteSession: (sessionId: number) => Promise<void>;
  bare?: boolean;
}

export const EventSidebar: React.FC<EventSidebarProps> = ({
  events,
  sessions,
  selectedEventId,
  activeJobs,
  onSelectEvent,
  onOpenCreate,
  onOpenImport,
  onExportAll,
  exportingAll = false,
  onConnectSession,
  onRenewSession,
  onCopySession,
  onDeleteSession,
  bare = false,
}) => {
  return (
    <div className={cn("space-y-4", bare && "p-4 overflow-y-auto")}>
      <div
        className={cn(
          "space-y-3",
          !bare && "rounded-2xl border border-stoneborder bg-surface p-4 shadow-card"
        )}
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-muted">Events</h2>
          <div className="flex items-center gap-1.5">
            {events.length > 0 && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={exportingAll}
                onClick={onExportAll}
                title="Export all events (titles, covers & face indexes) into one file"
              >
                {exportingAll ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Download className="h-3.5 w-3.5" />
                )}
                {exportingAll ? "Packing…" : "Export All"}
              </Button>
            )}
            <Button type="button" variant="outline" size="sm" onClick={onOpenImport}>
              <Upload className="h-3.5 w-3.5" />
              Import
            </Button>
            <Button type="button" size="sm" onClick={onOpenCreate}>
              <Plus className="h-3.5 w-3.5" />
              New
            </Button>
          </div>
        </div>

        {events.length === 0 ? (
          <p className="py-4 text-center text-xs leading-relaxed text-muted">
            Create your first event to get a shareable attendee link.
          </p>
        ) : (
          <div className="space-y-1.5">
            {events.map((ev) => {
              const active = ev.id === selectedEventId;
              const job = activeJobs[ev.id];
              const isRunning = job && (job.status === "running" || job.status === "pending");
              return (
                <button
                  key={ev.id}
                  type="button"
                  onClick={() => onSelectEvent(ev.id)}
                  className={cn(
                    "w-full min-h-[54px] rounded-xl border px-3.5 py-2.5 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                    active
                      ? "border-accent bg-accent-soft"
                      : "border-transparent bg-transparent hover:bg-paper"
                  )}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="flex items-center gap-2 min-w-0">
                      {ev.cover_url ? (
                        <img
                          src={ev.cover_url}
                          alt=""
                          className="h-6 w-6 shrink-0 rounded-md border border-ink object-cover"
                        />
                      ) : ev.emoji ? (
                        <span className="text-base leading-none shrink-0">{ev.emoji}</span>
                      ) : null}
                      <span className="truncate text-sm font-semibold text-ink">{ev.title}</span>
                    </span>
                    {isRunning && (
                      <Loader2
                        aria-label="Indexing running"
                        className="h-3.5 w-3.5 shrink-0 animate-spin text-accent"
                      />
                    )}
                  </div>
                  <div className="mt-0.5 flex items-center justify-between gap-2 text-xs text-muted">
                    <span className="truncate">/e/{ev.slug}</span>
                    <span className="shrink-0 tabular-nums">{ev.photo_count} photos</span>
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </div>

      <SessionsPanel
        sessions={sessions}
        onConnect={onConnectSession}
        onRenewSession={onRenewSession}
        onCopySession={onCopySession}
        onDeleteSession={onDeleteSession}
      />
    </div>
  );
};
