import React, { useState } from "react";
import { Loader2 } from "lucide-react";
import type { IngestionMode } from "../../api";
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
import { MODE_LABELS } from "./shared";
import { cn } from "../../lib/utils";

interface CreateEventDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onCreate: (payload: {
    title: string;
    slug: string;
    eventDate: string;
    description: string;
    mode: IngestionMode;
    sourceUrl: string;
    minConfidence: number;
  }) => Promise<void>;
}

export const CreateEventDialog: React.FC<CreateEventDialogProps> = ({
  open,
  onOpenChange,
  onCreate,
}) => {
  const [title, setTitle] = useState("");
  const [slug, setSlug] = useState("");
  const [eventDate, setEventDate] = useState("");
  const [description, setDescription] = useState("");
  const [mode, setMode] = useState<IngestionMode>("playwright_sso");
  const [sourceUrl, setSourceUrl] = useState("");
  const [minConfidence, setMinConfidence] = useState(0.5);
  const [submitting, setSubmitting] = useState(false);

  const reset = () => {
    setTitle("");
    setSlug("");
    setEventDate("");
    setDescription("");
    setSourceUrl("");
    setMinConfidence(0.5);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      await onCreate({
        title,
        slug,
        eventDate,
        description,
        mode,
        sourceUrl,
        minConfidence,
      });
      reset();
      onOpenChange(false);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl flex flex-col p-0">
        <DialogHeader>
          <DialogTitle>Create New Event</DialogTitle>
          <DialogDescription>
            Each event gets a clean shareable link you can drop straight into WhatsApp.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="flex flex-col overflow-hidden">
          <div className="flex-1 overflow-y-auto px-5 py-4 space-y-4">
            <div className="grid gap-3.5 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="create-event-title">Event title *</Label>
                <Input
                  id="create-event-title"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Annual Convocation 2026"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="create-event-slug">URL slug (auto if blank)</Label>
                <Input
                  id="create-event-slug"
                  value={slug}
                  onChange={(e) => setSlug(e.target.value)}
                  placeholder="convocation-2026"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="create-event-date">Event date</Label>
                <Input
                  id="create-event-date"
                  value={eventDate}
                  onChange={(e) => setEventDate(e.target.value)}
                  placeholder="March 15, 2026"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="create-event-min-conf">Min face confidence</Label>
                <Input
                  id="create-event-min-conf"
                  type="number"
                  step={0.05}
                  min={0.1}
                  max={0.95}
                  value={minConfidence}
                  onChange={(e) => setMinConfidence(parseFloat(e.target.value) || 0.5)}
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="create-event-desc">Short description</Label>
              <Input
                id="create-event-desc"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Official photo gallery for guests & families."
              />
            </div>

            <div className="space-y-2">
              <Label>Photo source mode</Label>
              <div className="grid gap-2 sm:grid-cols-3">
                {(Object.keys(MODE_LABELS) as IngestionMode[]).map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setMode(m)}
                    aria-pressed={mode === m}
                    className={cn(
                      "rounded-xl border p-3 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                      mode === m
                        ? "border-accent bg-accent-soft text-accent"
                        : "border-stoneborder bg-paper text-ink hover:border-ink/25"
                    )}
                  >
                    <div className="flex items-center gap-1.5 text-xs font-semibold">
                      {MODE_LABELS[m].icon}
                      <span>{MODE_LABELS[m].title}</span>
                    </div>
                    <p className="mt-1 text-[11px] leading-snug text-muted">
                      {MODE_LABELS[m].subtitle}
                    </p>
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="create-event-source-url">
                Source folder or ZIP URL (optional now)
              </Label>
              <Input
                id="create-event-source-url"
                value={sourceUrl}
                onChange={(e) => setSourceUrl(e.target.value)}
                placeholder="https://yourcollege-my.sharepoint.com/:f:/g/personal/..."
              />
            </div>
          </div>

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={submitting || !title.trim()}>
              {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
              Create Event
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
};
