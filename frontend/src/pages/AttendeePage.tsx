import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  AlertCircle,
  ArrowLeft,
  Calendar,
  Camera,
  Check,
  CheckSquare,
  Download,
  Loader2,
  ShieldCheck,
  Square,
  Upload,
} from "lucide-react";
import {
  downloadSelectedZip,
  fetchPublicEvent,
  searchBySelfie,
  type PhotoMatch,
  type PublicEvent,
} from "../api";
import { BrandMark } from "../components/BrandMark";
import { PhotoModal } from "../components/PhotoModal";
import { ThresholdSlider } from "../components/ThresholdSlider";

interface AttendeePageProps {
  slug: string;
  onNavigate: (to: string) => void;
}

export const AttendeePage: React.FC<AttendeePageProps> = ({ slug, onNavigate }) => {
  const [event, setEvent] = useState<PublicEvent | null>(null);
  const [loadingEvent, setLoadingEvent] = useState(true);
  const [notFound, setNotFound] = useState(false);

  const [selfieFile, setSelfieFile] = useState<File | null>(null);
  const [selfiePreview, setSelfiePreview] = useState<string>("");
  const [threshold, setThreshold] = useState<number>(0.45);
  const [searching, setSearching] = useState(false);
  const [error, setError] = useState("");
  const [hasSearched, setHasSearched] = useState(false);
  const [matches, setMatches] = useState<PhotoMatch[]>([]);
  const [selectedIds, setSelectedIds] = useState<Set<number>>(new Set());
  const [previewPhoto, setPreviewPhoto] = useState<PhotoMatch | null>(null);
  const [downloading, setDownloading] = useState(false);

  const cameraInputRef = useRef<HTMLInputElement | null>(null);
  const uploadInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    setLoadingEvent(true);
    setNotFound(false);
    fetchPublicEvent(slug)
      .then((data) => {
        setEvent(data);
        if (data.default_threshold) setThreshold(data.default_threshold);
      })
      .catch(() => setNotFound(true))
      .finally(() => setLoadingEvent(false));
  }, [slug]);

  useEffect(() => {
    return () => {
      if (selfiePreview) URL.revokeObjectURL(selfiePreview);
    };
  }, [selfiePreview]);

  const handleFileSelected = (file: File | null) => {
    if (!file) return;
    setSelfieFile(file);
    setError("");
    setSelfiePreview((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return URL.createObjectURL(file);
    });
  };

  const runSearch = async (fileOverride?: File, thresholdOverride?: number) => {
    const file = fileOverride || selfieFile;
    if (!file) return;
    setSearching(true);
    setError("");
    try {
      const res = await searchBySelfie(slug, file, thresholdOverride ?? threshold);
      setMatches(res.matches);
      setHasSearched(true);
      setSelectedIds(new Set(res.matches.map((m) => m.photo_id)));
    } catch (err: any) {
      setError(err.message || "Could not search photos. Please try another selfie.");
    } finally {
      setSearching(false);
    }
  };

  const toggleSelect = (photoId: number) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(photoId)) next.delete(photoId);
      else next.add(photoId);
      return next;
    });
  };

  const allSelected = useMemo(
    () => matches.length > 0 && selectedIds.size === matches.length,
    [matches, selectedIds]
  );

  const toggleSelectAll = () => {
    if (allSelected) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(matches.map((m) => m.photo_id)));
    }
  };

  const handleDownload = async () => {
    if (selectedIds.size === 0) return;
    setDownloading(true);
    setError("");
    try {
      await downloadSelectedZip(slug, Array.from(selectedIds));
    } catch (err: any) {
      setError(err.message || "Could not build ZIP download.");
    } finally {
      setDownloading(false);
    }
  };

  if (loadingEvent) {
    return (
      <div className="min-h-dvh flex items-center justify-center">
        <Loader2 className="h-6 w-6 animate-spin text-accent" />
      </div>
    );
  }

  if (notFound || !event) {
    return (
      <div className="min-h-dvh flex flex-col items-center justify-center px-5 text-center space-y-4">
        <BrandMark className="h-10 w-10" />
        <h1 className="font-serif text-3xl font-semibold text-ink">Event not found</h1>
        <p className="max-w-sm text-sm text-muted">
          Check the link you received or return to the event directory.
        </p>
        <button
          type="button"
          onClick={() => onNavigate("/")}
          className="inline-flex items-center gap-2 rounded-xl bg-accent px-4 py-2.5 text-sm font-semibold text-white hover:bg-accent-hover"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to events
        </button>
      </div>
    );
  }

  return (
    <div className="min-h-dvh flex flex-col pb-28">
      <header className="mx-auto flex w-full max-w-5xl items-center justify-between px-4 sm:px-6 py-4">
        <button
          type="button"
          onClick={() => onNavigate("/")}
          className="inline-flex items-center gap-2 text-sm font-semibold text-ink"
        >
          <BrandMark className="h-7 w-7" />
          <span>FrameFind</span>
        </button>
        <span className="inline-flex items-center gap-1.5 rounded-full bg-accent-soft px-3 py-1 text-[11px] font-semibold text-accent">
          <ShieldCheck className="h-3.5 w-3.5" />
          Selfie never stored
        </span>
      </header>

      <main className="mx-auto w-full max-w-5xl flex-1 px-4 sm:px-6 pt-2 space-y-6">
        <section className="space-y-2">
          <h1 className="font-serif text-3xl sm:text-4xl font-semibold text-ink">
            {event.title}
          </h1>
          <div className="flex flex-wrap items-center gap-3 text-xs text-muted">
            {event.event_date && (
              <span className="inline-flex items-center gap-1">
                <Calendar className="h-3.5 w-3.5" />
                {event.event_date}
              </span>
            )}
            <span className="tabular-nums">
              {event.photo_count} photo{event.photo_count === 1 ? "" : "s"} indexed
            </span>
          </div>
          {event.description && (
            <p className="max-w-2xl text-sm text-muted">{event.description}</p>
          )}
        </section>

        {/* Selfie Search Card */}
        <section className="rounded-2xl border border-stoneborder bg-surface p-5 sm:p-6 shadow-card space-y-5">
          <div className="flex flex-col sm:flex-row gap-5">
            <div className="flex flex-col items-center justify-center sm:w-44 shrink-0">
              {selfiePreview ? (
                <div className="relative h-36 w-36 overflow-hidden rounded-2xl border border-stoneborder bg-paper">
                  <img
                    src={selfiePreview}
                    alt="Selected selfie preview"
                    className="h-full w-full object-cover"
                  />
                </div>
              ) : (
                <div className="flex h-36 w-36 flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-stoneborder bg-paper text-muted">
                  <Camera className="h-7 w-7 opacity-60" />
                  <span className="text-[11px] font-medium">Your selfie</span>
                </div>
              )}
            </div>

            <div className="flex-1 space-y-4">
              <div className="grid grid-cols-2 gap-2.5">
                <input
                  ref={cameraInputRef}
                  type="file"
                  accept="image/*"
                  capture="user"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0] || null;
                    handleFileSelected(f);
                    e.currentTarget.value = "";
                  }}
                />
                <input
                  ref={uploadInputRef}
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0] || null;
                    handleFileSelected(f);
                    e.currentTarget.value = "";
                  }}
                />

                <button
                  type="button"
                  onClick={() => cameraInputRef.current?.click()}
                  className="inline-flex items-center justify-center gap-2 rounded-xl border border-stoneborder bg-paper px-4 py-3 text-sm font-semibold text-ink hover:border-accent/50 transition"
                >
                  <Camera className="h-4 w-4 text-accent" />
                  Take Selfie
                </button>
                <button
                  type="button"
                  onClick={() => uploadInputRef.current?.click()}
                  className="inline-flex items-center justify-center gap-2 rounded-xl border border-stoneborder bg-paper px-4 py-3 text-sm font-semibold text-ink hover:border-accent/50 transition"
                >
                  <Upload className="h-4 w-4 text-accent" />
                  Upload Photo
                </button>
              </div>

              <ThresholdSlider value={threshold} onChange={setThreshold} disabled={searching} />

              <div className="flex flex-col sm:flex-row sm:items-center gap-3">
                <button
                  type="button"
                  onClick={() => runSearch()}
                  disabled={!selfieFile || searching}
                  className="inline-flex items-center justify-center gap-2 rounded-xl bg-accent px-6 py-3 text-sm font-semibold text-white shadow-sm hover:bg-accent-hover disabled:opacity-50 transition"
                >
                  {searching ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      Finding your photos...
                    </>
                  ) : hasSearched ? (
                    "Search Again"
                  ) : (
                    "Find My Photos"
                  )}
                </button>
                <p className="text-xs text-muted">
                  Processed strictly in RAM and discarded immediately after matching.
                </p>
              </div>
            </div>
          </div>

          {error && (
            <div className="flex items-start gap-2 rounded-xl border border-warm/30 bg-warm/10 px-4 py-3 text-xs text-warm">
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}
        </section>

        {/* Results Gallery */}
        {hasSearched && (
          <section className="space-y-4 animate-fade-in">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="font-serif text-2xl font-semibold text-ink">
                  {matches.length === 0
                    ? "No matches yet"
                    : `${matches.length} photo${matches.length === 1 ? "" : "s"} found`}
                </h2>
                <p className="text-xs text-muted">
                  {matches.length === 0
                    ? "Try switching to 'Broad' sensitivity or uploading a clearer front-facing selfie."
                    : "Sorted by best match. Tap a photo to preview, or tap the checkmark to select."}
                </p>
              </div>

              {matches.length > 0 && (
                <button
                  type="button"
                  onClick={toggleSelectAll}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-stoneborder bg-surface px-3.5 py-2 text-xs font-semibold text-ink hover:bg-paper"
                >
                  {allSelected ? (
                    <>
                      <Square className="h-4 w-4 text-muted" />
                      Deselect All
                    </>
                  ) : (
                    <>
                      <CheckSquare className="h-4 w-4 text-accent" />
                      Select All ({matches.length})
                    </>
                  )}
                </button>
              )}
            </div>

            {matches.length > 0 && (
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
                {matches.map((photo) => {
                  const selected = selectedIds.has(photo.photo_id);
                  return (
                    <div
                      key={photo.photo_id}
                      className={`group relative overflow-hidden rounded-2xl border bg-surface transition ${
                        selected
                          ? "border-accent ring-2 ring-accent/20"
                          : "border-stoneborder hover:border-ink/30"
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => setPreviewPhoto(photo)}
                        className="block w-full aspect-[4/3] overflow-hidden bg-paper"
                      >
                        <img
                          src={photo.thumbnail_url}
                          alt={photo.filename}
                          loading="lazy"
                          className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                        />
                      </button>

                      <button
                        type="button"
                        onClick={() => toggleSelect(photo.photo_id)}
                        aria-label={selected ? "Deselect photo" : "Select photo"}
                        className={`absolute left-2.5 top-2.5 flex h-7 w-7 items-center justify-center rounded-full border shadow-sm transition ${
                          selected
                            ? "border-accent bg-accent text-white"
                            : "border-white/80 bg-ink/40 text-white hover:bg-ink/60"
                        }`}
                      >
                        {selected && <Check className="h-4 w-4" />}
                      </button>

                      <span className="absolute right-2.5 top-2.5 rounded-full bg-ink/65 px-2 py-0.5 text-[11px] font-semibold tabular-nums text-white backdrop-blur-sm">
                        {(photo.score * 100).toFixed(0)}%
                      </span>

                      <div className="flex items-center justify-between gap-2 px-3 py-2 text-[11px] text-muted">
                        <span className="truncate">{photo.filename}</span>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        )}
      </main>

      {/* Sticky mobile-friendly download action bar */}
      {matches.length > 0 && selectedIds.size > 0 && (
        <div className="fixed inset-x-0 bottom-0 z-40 border-t border-stoneborder bg-surface/95 backdrop-blur-md pb-safe">
          <div className="mx-auto flex max-w-5xl items-center justify-between gap-3 px-4 sm:px-6 py-3">
            <div className="text-sm font-medium text-ink">
              <span className="font-semibold tabular-nums">{selectedIds.size}</span> photo
              {selectedIds.size === 1 ? "" : "s"} selected
            </div>
            <button
              type="button"
              onClick={handleDownload}
              disabled={downloading}
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-accent px-5 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-accent-hover disabled:opacity-50"
            >
              {downloading ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Streaming ZIP...
                </>
              ) : (
                <>
                  <Download className="h-4 w-4" />
                  Download Selected (.zip)
                </>
              )}
            </button>
          </div>
        </div>
      )}

      <PhotoModal
        photo={previewPhoto}
        selected={previewPhoto ? selectedIds.has(previewPhoto.photo_id) : false}
        onClose={() => setPreviewPhoto(null)}
        onToggleSelect={toggleSelect}
      />
    </div>
  );
};
