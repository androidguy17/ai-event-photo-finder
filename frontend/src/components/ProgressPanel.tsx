import React from "react";
import { AlertCircle, CheckCircle2, Loader2, Square } from "lucide-react";
import type { IndexJob } from "../api";

interface ProgressPanelProps {
  job: IndexJob;
  onCancel?: () => void;
}

export const ProgressPanel: React.FC<ProgressPanelProps> = ({ job, onCancel }) => {
  const pct =
    job.total_items > 0
      ? Math.min(100, Math.round((job.processed_items / job.total_items) * 100))
      : job.status === "completed"
      ? 100
      : 0;

  const isRunning = job.status === "running" || job.status === "pending";

  return (
    <div className="rounded-xl border border-stoneborder bg-paper p-4 space-y-3">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-sm font-semibold text-ink">
          {isRunning && <Loader2 className="h-4 w-4 animate-spin text-accent" />}
          {job.status === "completed" && (
            <CheckCircle2 className="h-4 w-4 text-accent" />
          )}
          {(job.status === "failed" || job.status === "cancelled") && (
            <AlertCircle className="h-4 w-4 text-warm" />
          )}
          <span className="capitalize">
            {job.status === "running"
              ? "Indexing stream-and-delete..."
              : `Job ${job.status}`}
          </span>
        </div>

        <div className="flex items-center gap-2">
          <span className="text-xs font-semibold tabular-nums text-muted">
            {job.processed_items}/{job.total_items || "?"} ({pct}%)
          </span>
          {isRunning && onCancel && (
            <button
              type="button"
              onClick={onCancel}
              className="inline-flex items-center gap-1 rounded-lg border border-stoneborder bg-surface px-2.5 py-1 text-xs font-medium text-ink hover:bg-paper"
            >
              <Square className="h-3 w-3" /> Stop
            </button>
          )}
        </div>
      </div>

      <div className="h-2 w-full overflow-hidden rounded-full bg-stoneborder/70">
        <div
          className={`h-full transition-all duration-300 ${
            job.status === "failed" ? "bg-warm" : "bg-accent"
          }`}
          style={{ width: `${pct}%` }}
        />
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
        <div className="rounded-lg bg-surface px-3 py-2 border border-stoneborder/60">
          <div className="text-muted">Indexed</div>
          <div className="font-semibold tabular-nums text-ink">{job.indexed_items}</div>
        </div>
        <div className="rounded-lg bg-surface px-3 py-2 border border-stoneborder/60">
          <div className="text-muted">Faces found</div>
          <div className="font-semibold tabular-nums text-accent">{job.faces_found}</div>
        </div>
        <div className="rounded-lg bg-surface px-3 py-2 border border-stoneborder/60">
          <div className="text-muted">Skipped</div>
          <div className="font-semibold tabular-nums text-ink">{job.skipped_items}</div>
        </div>
        <div className="rounded-lg bg-surface px-3 py-2 border border-stoneborder/60">
          <div className="text-muted">Errors</div>
          <div className="font-semibold tabular-nums text-warm">{job.error_items}</div>
        </div>
      </div>

      {job.current_file && (
        <p className="truncate text-xs text-muted">Current: {job.current_file}</p>
      )}

      {job.error_log.length > 0 && (
        <details className="text-xs">
          <summary className="cursor-pointer font-medium text-warm">
            View {job.error_log.length} error note{job.error_log.length > 1 ? "s" : ""}
          </summary>
          <ul className="mt-2 max-h-32 space-y-1 overflow-y-auto rounded-lg bg-surface p-2.5 border border-stoneborder text-muted">
            {job.error_log.slice(-20).map((err, i) => (
              <li key={i} className="break-all">
                {err}
              </li>
            ))}
          </ul>
        </details>
      )}
    </div>
  );
};
