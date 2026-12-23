import React from "react";
import { Globe, Loader2, Play, ShieldCheck, Upload } from "lucide-react";
import type { AdminEvent, AdminMeResponse, BrowserSession, IngestionMode } from "../../api";
import { Button } from "../../components/ui/button";
import { Input } from "../../components/ui/input";
import { Label } from "../../components/ui/label";
import { Switch } from "../../components/ui/switch";
import { MODE_LABELS } from "./shared";
import { cn } from "../../lib/utils";

interface IngestionModeFormProps {
  event: AdminEvent;
  me: AdminMeResponse;
  sessions: BrowserSession[];
  sourceUrlInput: string;
  selectedSessionId: number | null;
  msalToken: string;
  minConfidence: number;
  resumeMode: boolean;
  keepZipForDownload: boolean;
  zipFile: File | null;
  startingJob: boolean;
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
}

export const IngestionModeForm: React.FC<IngestionModeFormProps> = ({
  event,
  me,
  sessions,
  sourceUrlInput,
  selectedSessionId,
  msalToken,
  minConfidence,
  resumeMode,
  keepZipForDownload,
  zipFile,
  startingJob,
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
}) => {
  return (
    <div className="space-y-4">
      <div className="space-y-2.5">
        <h2 className="text-xs font-semibold uppercase tracking-wider text-muted">
          Photo Source &amp; Ingestion Mode
        </h2>
        <div className="grid gap-2.5 sm:grid-cols-3">
          {(Object.keys(MODE_LABELS) as IngestionMode[]).map((mode) => {
            const active = event.ingestion_mode === mode;
            return (
              <button
                key={mode}
                type="button"
                onClick={() => onSwitchMode(mode)}
                aria-pressed={active}
                className={cn(
                  "rounded-xl border p-3.5 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                  active
                    ? "border-accent bg-accent-soft text-accent"
                    : "border-stoneborder bg-paper text-ink hover:border-ink/25"
                )}
              >
                <div className="flex items-center gap-1.5 text-xs font-semibold">
                  {MODE_LABELS[mode].icon}
                  <span>{MODE_LABELS[mode].title}</span>
                </div>
                <p className="mt-1 text-[11px] leading-snug text-muted">
                  {MODE_LABELS[mode].subtitle}
                </p>
              </button>
            );
          })}
        </div>
      </div>

      {/* Mode-Specific Controls */}
      <div className="space-y-4 rounded-2xl border border-stoneborder bg-paper/70 p-4 sm:p-5">
        {event.ingestion_mode === "onedrive_link" && (
          <div className="space-y-3.5">
            <div className="space-y-1.5">
              <Label htmlFor="onedrive-folder-url">OneDrive / SharePoint shared folder URL</Label>
              <Input
                id="onedrive-folder-url"
                value={sourceUrlInput}
                onChange={(e) => onSourceUrlChange(e.target.value)}
                placeholder="https://1drv.ms/f/... or https://org.sharepoint.com/:f:/..."
              />
            </div>
            <div className="grid gap-3 sm:grid-cols-[1fr_auto] sm:items-end">
              <div className="space-y-1.5">
                <Label htmlFor="msal-graph-token">
                  Optional MSAL delegated Graph token (Files.Read)
                </Label>
                <Input
                  id="msal-graph-token"
                  type="password"
                  value={msalToken}
                  onChange={(e) => onMsalTokenChange(e.target.value)}
                  placeholder="Leave blank for public links"
                />
              </div>
              {me.msal.configured && (
                <Button type="button" variant="outline" onClick={onStartMsal}>
                  Get MSAL Token
                </Button>
              )}
            </div>
          </div>
        )}

        {event.ingestion_mode === "playwright_sso" && (
          <div className="space-y-3.5">
            <div className="flex items-start gap-2.5 text-xs leading-relaxed text-muted">
              <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-accent" />
              <span>
                Sign directly into your college Microsoft 365 account in our cloud browser (or
                paste exported cookies) to index nested SharePoint folders without IT OAuth setup.
              </span>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="sso-folder-url">Restricted SharePoint / OneDrive folder URL</Label>
              <Input
                id="sso-folder-url"
                value={sourceUrlInput}
                onChange={(e) => onSourceUrlChange(e.target.value)}
                placeholder="https://college-my.sharepoint.com/:f:/g/personal/..."
              />
            </div>

            <div className="flex flex-col sm:flex-row gap-2.5">
              <div className="flex-1 space-y-1.5">
                <Label htmlFor="sso-session-select" className="sr-only">
                  Saved Microsoft 365 session
                </Label>
                <select
                  id="sso-session-select"
                  value={selectedSessionId ?? ""}
                  onChange={(e) =>
                    onSessionChange(e.target.value ? Number(e.target.value) : null)
                  }
                  className="flex min-h-[44px] w-full rounded-xl border border-input bg-surface px-3.5 py-2.5 text-base md:text-sm text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:border-accent"
                >
                  <option value="">Select saved Microsoft 365 session...</option>
                  {sessions.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.label} {s.account_hint ? `(${s.account_hint})` : ""} — {s.cookie_count}{" "}
                      cookies
                    </option>
                  ))}
                </select>
              </div>
              <Button type="button" variant="soft" onClick={onOpenBrowserModal}>
                <Globe className="h-4 w-4" />
                Sign In / Import
              </Button>
            </div>
          </div>
        )}

        {event.ingestion_mode === "zip_source" && (
          <div className="space-y-3.5">
            <div className="space-y-1.5">
              <Label htmlFor="zip-source-url">
                Direct .zip download URL (Google Drive, Dropbox, S3, R2, SharePoint)
              </Label>
              <Input
                id="zip-source-url"
                value={sourceUrlInput}
                onChange={(e) => onSourceUrlChange(e.target.value)}
                placeholder="https://drive.google.com/file/d/.../view or https://.../event.zip"
              />
            </div>

            <div className="flex items-center gap-3 text-xs text-muted">
              <span className="h-px flex-1 bg-stoneborder" />
              <span>or upload a .zip directly</span>
              <span className="h-px flex-1 bg-stoneborder" />
            </div>

            <label
              htmlFor="zip-upload-input"
              className="flex min-h-[56px] cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed border-stoneborder bg-surface px-4 py-3 text-sm font-medium text-muted transition-colors hover:border-accent/55 hover:text-ink"
            >
              <Upload className="h-4 w-4 shrink-0 text-accent" />
              <span className="truncate">{zipFile ? zipFile.name : "Choose .zip archive"}</span>
              <input
                id="zip-upload-input"
                type="file"
                accept=".zip,application/zip"
                className="sr-only"
                onChange={(e) => onZipFileChange(e.target.files?.[0] || null)}
              />
            </label>

            {zipFile && (
              <div className="flex items-start justify-between gap-3 rounded-xl border border-stoneborder bg-surface px-3.5 py-3">
                <Label htmlFor="keep-zip-switch" className="text-xs font-medium text-ink leading-relaxed cursor-pointer">
                  Keep archive temporarily for full-res downloads
                  <span className="block text-[11px] font-normal text-muted">
                    Off = remove uploaded ZIP immediately after scanning.
                  </span>
                </Label>
                <Switch
                  id="keep-zip-switch"
                  checked={keepZipForDownload}
                  onCheckedChange={onKeepZipChange}
                />
              </div>
            )}
          </div>
        )}

        {/* Shared Indexing Parameters */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-t border-stoneborder pt-4">
          <div className="flex flex-wrap items-center gap-4">
            <div className="flex items-center gap-2.5">
              <Label htmlFor="index-min-confidence">Min confidence</Label>
              <Input
                id="index-min-confidence"
                type="number"
                min={0.1}
                max={0.95}
                step={0.05}
                value={minConfidence}
                onChange={(e) => onMinConfidenceChange(parseFloat(e.target.value) || 0.5)}
                className="w-24"
              />
            </div>

            <div className="flex items-center gap-2.5">
              <Switch
                id="index-resume-switch"
                checked={resumeMode}
                onCheckedChange={onResumeModeChange}
              />
              <Label htmlFor="index-resume-switch" className="cursor-pointer font-medium text-ink">
                Skip already indexed
              </Label>
            </div>
          </div>

          <Button
            type="button"
            size="lg"
            onClick={onStartIndex}
            disabled={startingJob}
            className="w-full sm:w-auto"
          >
            {startingJob ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Play className="h-4 w-4" />
            )}
            <span>{resumeMode ? "Start / Resume Scan" : "Run Full Re-Scan"}</span>
          </Button>
        </div>
      </div>
    </div>
  );
};
