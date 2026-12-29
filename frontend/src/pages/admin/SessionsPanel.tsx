import React, { useState } from "react";
import { Check, Copy, Loader2, Plus, RefreshCw, ShieldCheck, Trash2 } from "lucide-react";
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
  onRenewSession: (sessionId: number) => Promise<void>;
  onCopySession: (sessionId: number) => Promise<void>;
  onDeleteSession: (sessionId: number) => Promise<void>;
}

export const SessionsPanel: React.FC<SessionsPanelProps> = ({
  sessions,
  onConnect,
  onRenewSession,
  onCopySession,
  onDeleteSession,
}) => {
  const [confirmSession, setConfirmSession] = useState<BrowserSession | null>(null);
  const [renewingId, setRenewingId] = useState<number | null>(null);
  const [copiedId, setCopiedId] = useState<number | null>(null);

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
          No browser sessions saved yet. Connect your Microsoft 365 account (with &ldquo;Stay
          signed in&rdquo; checked) for automatic token renewal and zero-login student downloads.
        </p>
      ) : (
        <div className="space-y-2">
          {sessions.map((s) => {
            const isRenewing = renewingId === s.id;
            const statusTone =
              s.health_status === "active" || s.health_status === "renewed"
                ? "bg-mint text-mint-ink border-ink/40"
                : s.health_status === "expired" ||
                    s.health_status === "mfa_required" ||
                    s.health_status === "invalid_credentials" ||
                    s.health_status === "account_locked" ||
                    s.health_status === "login_timeout"
                  ? "bg-danger-soft text-danger border-danger/40"
                  : s.has_persistent_sso
                    ? "bg-lavender text-ink border-ink/30"
                    : "bg-butter/70 text-ink border-ink/30";
            const statusLabel =
              s.health_status === "renewed"
                ? "Auto-renewed"
                : s.health_status === "active"
                  ? "Active"
                  : s.health_status === "mfa_required"
                    ? "MFA needed"
                    : s.health_status === "invalid_credentials"
                      ? "Bad login"
                      : s.health_status === "account_locked"
                        ? "Locked"
                        : s.health_status === "login_timeout"
                          ? "Timeout"
                          : s.health_status === "expired"
                            ? "Expired"
                            : s.has_persistent_sso
                              ? "Auto-renew ready"
                              : "Short-lived";

            return (
              <div
                key={s.id}
                className="flex items-center justify-between gap-1.5 rounded-xl border border-stoneborder bg-paper/80 px-3 py-2"
              >
                <div className="min-w-0 flex-1 space-y-0.5">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <span className="truncate text-xs font-semibold text-ink">{s.label}</span>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span
                      className={`inline-flex items-center gap-1 rounded-full border px-1.5 py-[1px] text-[10px] font-bold ${statusTone}`}
                    >
                      {s.has_persistent_sso && <ShieldCheck className="h-2.5 w-2.5" />}
                      {statusLabel}
                    </span>
                    <span className="truncate text-[10.5px] text-muted">
                      {s.account_hint || `${s.cookie_count} cookies`}
                    </span>
                  </div>
                </div>
                <div className="flex items-center shrink-0">
                  <button
                    type="button"
                    disabled={isRenewing}
                    onClick={async () => {
                      setRenewingId(s.id);
                      try {
                        await onRenewSession(s.id);
                      } finally {
                        setRenewingId(null);
                      }
                    }}
                    title="Check expiry & auto-renew session"
                    aria-label={`Check and renew session ${s.label}`}
                    className="flex h-8 w-8 items-center justify-center rounded-lg text-muted transition-colors hover:bg-accent-soft hover:text-accent disabled:opacity-50"
                  >
                    {isRenewing ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin text-accent" />
                    ) : (
                      <RefreshCw className="h-3.5 w-3.5" />
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      await onCopySession(s.id);
                      setCopiedId(s.id);
                      setTimeout(() => setCopiedId((cur) => (cur === s.id ? null : cur)), 1800);
                    }}
                    title="Copy full session JSON (for Cloud Run import)"
                    aria-label={`Copy full session JSON for ${s.label}`}
                    className="flex h-8 w-8 items-center justify-center rounded-lg text-muted transition-colors hover:bg-butter/60 hover:text-ink"
                  >
                    {copiedId === s.id ? (
                      <Check className="h-3.5 w-3.5 text-mint-ink" />
                    ) : (
                      <Copy className="h-3.5 w-3.5" />
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmSession(s)}
                    aria-label={`Delete session ${s.label}`}
                    className="flex h-8 w-8 items-center justify-center rounded-lg text-muted transition-colors hover:bg-danger-soft hover:text-danger focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            );
          })}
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
