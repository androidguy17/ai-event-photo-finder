import React, { useState } from "react";
import {
  AlertCircle,
  Check,
  CheckCircle2,
  ChevronDown,
  Copy,
  Loader2,
  Square,
} from "lucide-react";
import { toast } from "sonner";
import { copyToClipboard, type IndexJob } from "../api";
import { Button } from "./ui/button";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "./ui/collapsible";
import { cn } from "../lib/utils";

interface ProgressPanelProps {
  job: IndexJob;
  onCancel?: () => void;
}

const STATUS_LABEL: Record<IndexJob["status"], string> = {
  pending: "Preparing photo scan...",
  running: "Scanning & indexing photos...",
  completed: "Indexing complete",
  failed: "Indexing stopped with an error",
  cancelled: "Indexing cancelled",
};

export const ProgressPanel: React.FC<ProgressPanelProps> = ({ job, onCancel }) => {
  const [logOpen, setLogOpen] = useState(false);
  const [copiedLog, setCopiedLog] = useState(false);

  const pct =
    job.total_items > 0
      ? Math.min(100, Math.round((job.processed_items / job.total_items) * 100))
      : job.status === "completed"
      ? 100
      : 0;

  const isRunning = job.status === "running" || job.status === "pending";

  const handleCopyErrors = async () => {
    const ok = await copyToClipboard(job.error_log.join("\n"));
    if (ok) {
      setCopiedLog(true);
      toast.success("Error log copied.");
      setTimeout(() => setCopiedLog(false), 1800);
    } else {
      toast.error("Could not copy error log.");
    }
  };

  return (
    <div
      aria-live="polite"
      className="rounded-2xl border border-stoneborder bg-paper/80 p-4 sm:p-5 space-y-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2 text-sm font-semibold text-ink">
          {isRunning && <Loader2 className="h-4 w-4 animate-spin text-accent" />}
          {job.status === "completed" && <CheckCircle2 className="h-4 w-4 text-accent" />}
          {(job.status === "failed" || job.status === "cancelled") && (
            <AlertCircle className="h-4 w-4 text-warm" />
          )}
          <span>{STATUS_LABEL[job.status]}</span>
        </div>

        <div className="flex items-center gap-2.5">
          <span className="text-xs font-semibold tabular-nums text-muted">
            {job.processed_items}/{job.total_items || "?"} ({pct}%)
          </span>
          {isRunning && onCancel && (
            <Button type="button" variant="outline" size="sm" onClick={onCancel}>
              <Square className="h-3 w-3" />
              Stop
            </Button>
          )}
        </div>
      </div>

      <div className="h-2.5 w-full overflow-hidden rounded-full bg-stoneborder/80">
        <div
          className={cn(
            "h-full rounded-full transition-all duration-300 ease-out",
            job.status === "failed" ? "bg-warm" : "bg-accent"
          )}
          style={{ width: `${pct}%` }}
        />
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
        <div className="rounded-xl border border-stoneborder/80 bg-surface px-3.5 py-2.5">
          <div className="text-muted">Indexed</div>
          <div className="mt-0.5 text-base font-semibold tabular-nums text-ink">
            {job.indexed_items}
          </div>
        </div>
        <div className="rounded-xl border border-stoneborder/80 bg-surface px-3.5 py-2.5">
          <div className="text-muted">Faces found</div>
          <div className="mt-0.5 text-base font-semibold tabular-nums text-accent">
            {job.faces_found}
          </div>
        </div>
        <div className="rounded-xl border border-stoneborder/80 bg-surface px-3.5 py-2.5">
          <div className="text-muted">Skipped</div>
          <div className="mt-0.5 text-base font-semibold tabular-nums text-ink">
            {job.skipped_items}
          </div>
        </div>
        <div className="rounded-xl border border-stoneborder/80 bg-surface px-3.5 py-2.5">
          <div className="text-muted">Errors</div>
          <div className="mt-0.5 text-base font-semibold tabular-nums text-warm">
            {job.error_items}
          </div>
        </div>
      </div>

      {job.current_file && (
        <p className="truncate text-xs text-muted">
          {isRunning ? "Processing:" : "Last file:"} {job.current_file}
        </p>
      )}

      {job.error_log.length > 0 && (
        <Collapsible open={logOpen} onOpenChange={setLogOpen}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <CollapsibleTrigger asChild>
              <button
                type="button"
                className="inline-flex min-h-[36px] items-center gap-1.5 text-xs font-semibold text-warm hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded-md px-1"
              >
                <ChevronDown
                  className={cn("h-3.5 w-3.5 transition-transform", logOpen && "rotate-180")}
                />
                View {job.error_log.length} note{job.error_log.length === 1 ? "" : "s"}
              </button>
            </CollapsibleTrigger>
            {logOpen && (
              <Button type="button" variant="ghost" size="sm" onClick={handleCopyErrors}>
                {copiedLog ? <Check className="h-3.5 w-3.5 text-accent" /> : <Copy className="h-3.5 w-3.5" />}
                {copiedLog ? "Copied" : "Copy log"}
              </Button>
            )}
          </div>
          <CollapsibleContent className="overflow-hidden data-[state=open]:animate-collapsible-down data-[state=closed]:animate-collapsible-up">
            <ul className="mt-2 max-h-40 space-y-1.5 overflow-y-auto rounded-xl border border-warm-border bg-warm-soft/60 p-3 text-xs text-warm font-mono">
              {job.error_log.slice(-20).map((err, i) => (
                <li key={i} className="break-all leading-relaxed">
                  {err}
                </li>
              ))}
            </ul>
          </CollapsibleContent>
        </Collapsible>
      )}
    </div>
  );
};
