import React, { useState } from "react";
import { ImagePlus, Loader2, X } from "lucide-react";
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

export const EVENT_EMOJI_PRESETS = [
  "🎬",
  "🏀",
  "🪔",
  "🎉",
  "🎓",
  "🎤",
  "📸",
  "🏏",
  "🎶",
  "✨",
  "🔥",
  "🏆",
];

interface CreateEventDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onCreate: (payload: {
    title: string;
    slug: string;
    eventDate: string;
    description: string;
    emoji: string;
    coverFile: File | null;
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
  const [emoji, setEmoji] = useState("");
  const [coverFile, setCoverFile] = useState<File | null>(null);
  const [coverPreview, setCoverPreview] = useState("");
  const [mode, setMode] = useState<IngestionMode>("playwright_sso");
  const [sourceUrl, setSourceUrl] = useState("");
  const [minConfidence, setMinConfidence] = useState(0.5);
  const [submitting, setSubmitting] = useState(false);

  const reset = () => {
    setTitle("");
    setSlug("");
    setEventDate("");
    setDescription("");
    setEmoji("");
    if (coverPreview) URL.revokeObjectURL(coverPreview);
    setCoverFile(null);
    setCoverPreview("");
    setSourceUrl("");
    setMinConfidence(0.5);
  };

  const handleCoverPick = (file: File | null) => {
    if (coverPreview) URL.revokeObjectURL(coverPreview);
    setCoverFile(file);
    setCoverPreview(file ? URL.createObjectURL(file) : "");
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
        emoji,
        coverFile,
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
                  placeholder="Filmy Shaam 2026"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="create-event-slug">URL slug (auto if blank)</Label>
                <Input
                  id="create-event-slug"
                  value={slug}
                  onChange={(e) => setSlug(e.target.value)}
                  placeholder="filmy-shaam"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="create-event-date">Event date</Label>
                <Input
                  id="create-event-date"
                  value={eventDate}
                  onChange={(e) => setEventDate(e.target.value)}
                  placeholder="11 Dec 2026"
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

            {/* Emoji & Cover Image */}
            <div className="grid gap-3.5 sm:grid-cols-[1.2fr_0.8fr]">
              <div className="space-y-1.5">
                <Label htmlFor="create-event-emoji">Event emoji (optional)</Label>
                <div className="flex flex-wrap items-center gap-1.5">
                  {EVENT_EMOJI_PRESETS.map((em) => (
                    <button
                      key={em}
                      type="button"
                      onClick={() => setEmoji(emoji === em ? "" : em)}
                      className={cn(
                        "flex h-9 w-9 items-center justify-center rounded-xl border-[1.25px] text-lg transition-colors",
                        emoji === em
                          ? "border-ink bg-butter shadow-brutal-xs"
                          : "border-ink/30 bg-paper hover:border-ink"
                      )}
                    >
                      {em}
                    </button>
                  ))}
                  <Input
                    id="create-event-emoji"
                    value={emoji}
                    onChange={(e) => setEmoji(e.target.value.slice(0, 8))}
                    placeholder="Custom"
                    className="h-9 min-h-[36px] w-20 px-2 text-center text-sm"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <Label>Cover image (optional)</Label>
                <div className="flex items-center gap-2.5">
                  {coverPreview ? (
                    <div className="relative h-14 w-14 shrink-0 overflow-hidden rounded-xl border-[1.5px] border-ink">
                      <img src={coverPreview} alt="Cover preview" className="h-full w-full object-cover" />
                      <button
                        type="button"
                        onClick={() => handleCoverPick(null)}
                        aria-label="Remove cover image"
                        className="absolute right-0.5 top-0.5 flex h-5 w-5 items-center justify-center rounded-full border border-ink bg-surface text-ink"
                      >
                        <X className="h-3 w-3" />
                      </button>
                    </div>
                  ) : null}
                  <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border-[1.5px] border-dashed border-ink/60 bg-paper px-3 py-2 text-xs font-bold text-ink hover:bg-lavender/40">
                    <ImagePlus className="h-4 w-4" />
                    <span>{coverFile ? "Change" : "Upload"}</span>
                    <input
                      type="file"
                      accept="image/*"
                      className="sr-only"
                      onChange={(e) => handleCoverPick(e.target.files?.[0] || null)}
                    />
                  </label>
                </div>
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="create-event-desc">Short description</Label>
              <Input
                id="create-event-desc"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Official photo gallery for BITSoM students."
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
                      "rounded-xl border-[1.5px] p-3 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink",
                      mode === m
                        ? "border-ink bg-lavender text-ink shadow-brutal-xs"
                        : "border-ink/30 bg-paper text-ink hover:border-ink"
                    )}
                  >
                    <div className="flex items-center gap-1.5 text-xs font-bold">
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
