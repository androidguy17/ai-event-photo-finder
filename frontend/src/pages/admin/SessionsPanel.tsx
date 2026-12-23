import React, { useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import type { BrowserSession } from "../../api";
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
import { Button } from "../../components/ui/button";

interface SessionsPanelProps {
  sessions: BrowserSession[];
  onConnect: () => void;
  onDeleteSession: (sessionId: number) => Promise<void>;
}

export const SessionsPanel: React.FC<SessionsPanelProps> = ({
  sessions,
  onConnect,
  onDeleteSession,
}) => {
  const [confirmSession, setConfirmSession] = useState<BrowserSession | null>(null);

  return (
    <div className="rounded-2xl border border-stoneborder bg-surface p-4 space-y-3 shadow-card">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-xs font-semibold uppercase tracking-wider text-muted">
          Saved M365 Sessions
        </h2>
        <Button type="button" variant="ghost" size="sm" onClick={onConnect} className="text-accent">
          <Plus className="h-3.5 w-3.5" />
          Connect
        </Button>
      </div>

      {sessions.length === 0 ? (
        <p className="text-xs leading-relaxed text-muted">
          No browser sessions saved yet. Connect your Microsoft 365 account to index restricted
          SharePoint folders.
        </p>
      ) : (
        <div className="space-y-2">
          {sessions.map((s) => (
            <div
              key={s.id}
              className="flex items-center justify-between gap-2 rounded-xl border border-stoneborder bg-paper/80 px-3 py-2"
            >
              <div className="min-w-0">
                <div className="truncate text-xs font-semibold text-ink">{s.label}</div>
                <div className="truncate text-[11px] text-muted">
                  {s.account_hint || `${s.cookie_count} cookies encrypted`}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setConfirmSession(s)}
                aria-label={`Delete session ${s.label}`}
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg text-muted transition-colors hover:bg-danger-soft hover:text-danger focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            </div>
          ))}
        </div>
      )}

      <AlertDialog
        open={confirmSession !== null}
        onOpenChange={(open) => {
          if (!open) setConfirmSession(null);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete saved session?</AlertDialogTitle>
            <AlertDialogDescription>
              Remove &ldquo;{confirmSession?.label}&rdquo; from encrypted storage? Events using it
              will need a fresh sign-in before re-indexing.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              destructive
              onClick={async () => {
                if (!confirmSession) return;
                const id = confirmSession.id;
                setConfirmSession(null);
                await onDeleteSession(id);
              }}
            >
              Delete Session
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
};
