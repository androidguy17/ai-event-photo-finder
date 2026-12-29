import React, { useRef, useState } from "react";
import { FileArchive, Loader2, Upload } from "lucide-react";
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

interface ImportEventDialogProps {
  open: boolean;
  serverModel: string;
  onOpenChange: (open: boolean) => void;
  onImport: (payload: {
    file: File;
    slugOverride: string;
    replaceExisting: boolean;
    onProgress?: (progress: {
      phase: "uploading" | "importing";
      percent: number;
      chunk: number;
      totalChunks: number;
    }) => void;
  }) => Promise<void>;
}

export const ImportEventDialog: React.FC<ImportEventDialogProps> = ({
  open,
  serverModel,
  onOpenChange,
  onImport,
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [file, setFile] = useState<File | null>(null);
  const [slugOverride, setSlugOverride] = useState("");
  const [replaceExisting, setReplaceExisting] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [progressText, setProgressText] = useState("Importing…");

  const reset = () => {
    setFile(null);
    setSlugOverride("");
    setReplaceExisting(false);
    setProgressText("Importing…");
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!file) return;
    setSubmitting(true);
    setProgressText("Starting upload…");
    try {
      await onImport({
        file,
        slugOverride: slugOverride.trim(),
        replaceExisting,
        onProgress: (p) => {
          if (p.phase === "uploading") {
            setProgressText(`Uploading ${p.chunk}/${p.totalChunks} (${p.percent}%)…`);
          } else {
            setProgressText("Importing & syncing DB…");
          }
        },
      });
      reset();
      onOpenChange(false);
    } finally {
      setSubmitting(false);
      setProgressText("Importing…");
    }
  };

  const formatBytes = (bytes: number) => {
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!submitting) onOpenChange(next);
      }}
    >
      <DialogContent className="max-w-lg flex flex-col p-0">
        <DialogHeader>
          <DialogTitle>Import Indexed Event(s)</DialogTitle>
          <DialogDescription>
            Upload a single <code>.framefind.zip</code> or a full <code>.framefind-all.zip</code>{" "}
            (all events at once) exported from your Mac to go live without re-indexing.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="flex flex-col overflow-hidden">
          <div className="flex-1 overflow-y-auto px-5 py-4 space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="import-bundle-file">Event bundle (.zip) *</Label>
              <input
                ref={fileInputRef}
                id="import-bundle-file"
                type="file"
                accept=".zip,application/zip"
                required
                className="sr-only"
                onChange={(e) => {
                  const picked = e.target.files?.[0] || null;
                  setFile(picked);
                  if (picked && picked.name.toLowerCase().includes("framefind-all")) {
                    setReplaceExisting(true);
                  }
                }}
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="flex w-full min-h-[84px] flex-col items-center justify-center gap-1.5 rounded-xl border border-dashed border-stoneborder bg-paper px-4 py-4 text-center transition-colors hover:border-accent hover:bg-accent-soft/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                {file ? (
                  <>
                    <FileArchive className="h-5 w-5 text-accent" />
                    <span className="max-w-full truncate text-sm font-semibold text-ink">
                      {file.name}
                    </span>
                    <span className="text-xs text-muted tabular-nums">
                      {formatBytes(file.size)} · Click to change
                    </span>
                  </>
                ) : (
                  <>
                    <Upload className="h-5 w-5 text-muted" />
                    <span className="text-sm font-medium text-ink">
                      Choose a .framefind.zip or .framefind-all.zip
                    </span>
                    <span className="text-xs text-muted">
                      Titles, covers, thumbnails &amp; face vectors (cookie-free, chunked upload)
                    </span>
                  </>
                )}
              </button>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="import-slug-override">URL slug override (optional)</Label>
              <Input
                id="import-slug-override"
                value={slugOverride}
                onChange={(e) => setSlugOverride(e.target.value)}
                placeholder="Leave blank to keep original slug"
              />
            </div>

            <label className="flex items-start gap-2.5 rounded-xl border border-stoneborder bg-paper/70 p-3 text-xs leading-relaxed text-ink cursor-pointer">
              <input
                type="checkbox"
                checked={replaceExisting}
                onChange={(e) => setReplaceExisting(e.target.checked)}
                className="mt-0.5 h-4 w-4 rounded border-stoneborder accent-accent"
              />
              <span>
                Replace existing event if the URL slug already exists (keeps the same attendee
                share link).
              </span>
            </label>

            <p className="text-xs leading-relaxed text-muted">
              Server model: <code className="rounded bg-secondary px-1.5 py-0.5">{serverModel}</code>.
              Bundles must be indexed with the same model so selfie matching stays accurate.
            </p>
          </div>

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              disabled={submitting}
              onClick={() => onOpenChange(false)}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={!file || submitting}>
              {submitting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  {progressText}
                </>
              ) : (
                <>
                  <Upload className="h-4 w-4" />
                  Import Event
                </>
              )}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
};
