import React, { useEffect, useMemo, useRef, useState } from "react";
import { motion } from "framer-motion";
import {
  AlertCircle,
  AlertTriangle,
  ArrowLeft,
  Calendar,
  Check,
  CheckSquare,
  Download,
  ImagePlus,
  Loader2,
  MousePointerClick,
  Search,
  ShieldCheck,
  Sparkles,
  Square,
} from "lucide-react";
import { toast } from "sonner";
import {
  DEFAULT_PRESETS,
  downloadSelectedZip,
  fetchPublicEvent,
  searchBySelfies,
  type PhotoMatch,
  type PublicEvent,
  type SearchResponse,
} from "../api";
import { BrandMark } from "../components/BrandMark";
import { PhotoModal } from "../components/PhotoModal";
import { SelfieUploader, type SelfieItem } from "../components/SelfieUploader";
import { ThresholdSlider } from "../components/ThresholdSlider";
import { Badge } from "../components/ui/badge";
import { Button } from "../components/ui/button";
import { Skeleton } from "../components/ui/skeleton";
import { cn, formatEventDate, formatMatchPercent } from "../lib/utils";

interface AttendeePageProps {
  slug: string;
  onNavigate: (to: string) => void;
}

export const AttendeePage: React.FC<AttendeePageProps> = ({ slug, onNavigate }) => {
  const [event, setEvent] = useState<PublicEvent | null>(null);
  const [loadingEvent, setLoadingEvent] = useState(true);
  const [notFound, setNotFound] = useState(false);

  const [selfies, setSelfies] = useState<SelfieItem[]>([]);
  const [threshold, setThreshold] = useState<number>(0.4);
  const [lastSearchedThreshold, setLastSearchedThreshold] = useState<number | null>(null);
  const [searching, setSearching] = useState(false);
  const [error, setError] = useState("");
  const [hasSearched, setHasSearched] = useState(false);
  const [searchMeta, setSearchMeta] = useState<Omit<SearchResponse, "matches"> | null>(null);
  const [matches, setMatches] = useState<PhotoMatch[]>([]);
  const [selectedIds, setSelectedIds] = useState<Set<number>>(new Set());
  const [selectMode, setSelectMode] = useState(false);
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);
  const [downloading, setDownloading] = useState(false);

  const selfiesRef = useRef<SelfieItem[]>([]);
  const openPickerRef = useRef<(() => void) | null>(null);
  const resultsRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    selfiesRef.current = selfies;
  }, [selfies]);

  useEffect(() => {
    return () => {
      for (const item of selfiesRef.current) {
        URL.revokeObjectURL(item.previewUrl);
      }
    };
  }, []);

  useEffect(() => {
    setLoadingEvent(true);
    setNotFound(false);
    fetchPublicEvent(slug)
      .then((data) => {
        setEvent(data);
        if (typeof data.default_threshold === "number") {
          setThreshold(data.default_threshold);
        }
        document.title = `${data.title} — FrameFind`;
      })
      .catch(() => {
        setNotFound(true);
        document.title = "Event not found — FrameFind";
      })
      .finally(() => setLoadingEvent(false));
  }, [slug]);

  const maxSelfies = event?.max_selfies ?? 3;
  const presets = event?.presets && event.presets.length > 0 ? event.presets : DEFAULT_PRESETS;
  const broadThreshold =
    presets.find((p) => p.id === "broad")?.threshold ??
    presets[presets.length - 1]?.threshold ??
    0.32;

  const handleAddFiles = (files: File[]) => {
    setError("");
    setSelfies((prev) => {
      const remaining = Math.max(0, maxSelfies - prev.length);
      const nextItems = files.slice(0, remaining).map((file) => ({
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        file,
        previewUrl: URL.createObjectURL(file),
      }));
      return [...prev, ...nextItems];
    });
  };

  const handleRemoveSelfie = (id: string) => {
    setSelfies((prev) => {
      const target = prev.find((item) => item.id === id);
      if (target) URL.revokeObjectURL(target.previewUrl);
      return prev.filter((item) => item.id !== id);
    });
  };

  const runSearch = async (thresholdOverride?: number) => {
    if (selfies.length === 0) {
      toast.info("Please add at least one selfie first.");
      return;
    }
    const targetThreshold = thresholdOverride ?? threshold;
    if (thresholdOverride !== undefined) {
      setThreshold(thresholdOverride);
    }

    setSearching(true);
    setError("");
    try {
      const res = await searchBySelfies(
        slug,
        selfies.map((s) => s.file),
        targetThreshold
      );
      const { matches: found, ...meta } = res;
      setMatches(found);
      setSearchMeta(meta);
      setHasSearched(true);
      setLastSearchedThreshold(targetThreshold);
      setSelectedIds(new Set(found.map((m) => m.photo_id)));
      setSelectMode(false);
      requestAnimationFrame(() => {
        resultsRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
      });
    } catch (err: any) {
      const message = err.message || "Could not search photos. Please try another selfie.";
      setError(message);
      toast.error(message);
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
    const count = selectedIds.size;
    const toastId = toast.loading(`Preparing ${count} photo${count === 1 ? "" : "s"} as ZIP...`);
    try {
      await downloadSelectedZip(slug, Array.from(selectedIds));
      toast.success(`Downloaded ${count} photo${count === 1 ? "" : "s"} as ZIP.`, {
        id: toastId,
      });
    } catch (err: any) {
      const msg = err.message || "Could not build ZIP download.";
      setError(msg);
      toast.error(msg, { id: toastId });
    } finally {
      setDownloading(false);
    }
  };

  const diagnosticNotes = useMemo(() => {
    if (!searchMeta) return [];
    const notes: string[] = [];
    if (Array.isArray(searchMeta.reference_warnings)) {
      for (const w of searchMeta.reference_warnings) {
        if (w && !notes.includes(w)) notes.push(w);
      }
    }
    const selfiesUsed = searchMeta.selfies_used ?? searchMeta.selfie_count ?? selfies.length;
    if (searchMeta.multi_face_detected && notes.length === 0) {
      notes.push("We spotted more than one face in a selfie and used the clearest one. Solo selfies work best.");
    } else if (searchMeta.selfie_faces_detected > selfiesUsed && notes.length === 0) {
      notes.push("Multiple faces were found in a selfie — we used the largest, clearest face.");
    }
    if (
      typeof searchMeta.selfie_confidence === "number" &&
      searchMeta.selfie_confidence > 0 &&
      searchMeta.selfie_confidence < 0.55 &&
      !notes.some((n) => n.toLowerCase().includes("lighting") || n.toLowerCase().includes("clear"))
    ) {
      notes.push("Your selfie looked a bit dim or angled. A brighter, front-facing shot can help find more photos.");
    }
    return notes;
  }, [searchMeta, selfies.length]);

  const thresholdChangedSinceSearch =
    hasSearched &&
    lastSearchedThreshold !== null &&
    Math.abs(threshold - lastSearchedThreshold) >= 0.015;

  const canTryBroad =
    hasSearched &&
    matches.length === 0 &&
    (lastSearchedThreshold === null || lastSearchedThreshold > broadThreshold + 0.015);

  if (loadingEvent) {
    return (
      <div className="min-h-dvh flex items-center justify-center px-5">
        <div className="flex flex-col items-center gap-3 text-sm text-muted">
          <Loader2 className="h-6 w-6 animate-spin text-accent" />
          <span>Loading event gallery...</span>
        </div>
      </div>
    );
  }

  if (notFound || !event) {
    return (
      <div className="min-h-dvh flex flex-col items-center justify-center px-5 text-center space-y-4">
        <BrandMark className="h-11 w-11" />
        <h1 className="font-serif text-3xl font-medium text-ink">Event not found</h1>
        <p className="max-w-sm text-sm text-muted leading-relaxed">
          Please check the link you received, or browse active events instead.
        </p>
        <Button onClick={() => onNavigate("/")} size="lg">
          <ArrowLeft className="h-4 w-4" />
          Back to events
        </Button>
      </div>
    );
  }

  return (
    <div className="min-h-dvh flex flex-col pb-sticky-safe">
      {/* Compact Sticky Header */}
      <header className="sticky top-0 z-20 border-b border-stoneborder/60 bg-paper/85 backdrop-blur-md pt-safe">
        <div className="mx-auto flex w-full max-w-5xl items-center justify-between gap-2 px-4 sm:px-6 pb-3">
          <button
            type="button"
            onClick={() => onNavigate("/")}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-lg text-sm font-semibold text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <BrandMark className="h-7 w-7" />
            <span>FrameFind</span>
          </button>

          <Badge variant="soft" className="py-1.5 px-3">
            <ShieldCheck className="h-3.5 w-3.5 shrink-0" />
            <span className="hidden sm:inline">Private — selfies deleted immediately</span>
            <span className="sm:hidden">Selfies deleted</span>
          </Badge>
        </div>
      </header>

      <main className="mx-auto w-full max-w-5xl flex-1 px-4 sm:px-6 pt-6 space-y-7">
        {/* Compact Event Header */}
        <section className="space-y-2">
          <h1 className="font-serif text-3xl sm:text-4xl font-medium leading-tight text-ink">
            {event.title}
          </h1>
          <div className="flex flex-wrap items-center gap-2">
            {event.event_date && (
              <Badge variant="neutral">
                <Calendar className="h-3 w-3 text-muted" />
                {formatEventDate(event.event_date)}
              </Badge>
            )}
            <Badge variant="outline" className="tabular-nums">
              {event.photo_count.toLocaleString()} photo{event.photo_count === 1 ? "" : "s"} ready
            </Badge>
          </div>
          {event.description && (
            <p className="max-w-2xl text-sm leading-relaxed text-muted pt-0.5">
              {event.description}
            </p>
          )}
        </section>

        {/* Selfie Search Card */}
        <section className="rounded-2xl border border-stoneborder bg-surface p-5 sm:p-6 shadow-card space-y-6">
          <div className="space-y-6 lg:grid lg:grid-cols-[minmax(0,1.05fr)_minmax(0,1fr)] lg:gap-8 lg:space-y-0 lg:items-start">
            <SelfieUploader
              items={selfies}
              maxSelfies={maxSelfies}
              disabled={searching}
              onAddFiles={handleAddFiles}
              onRemove={handleRemoveSelfie}
              openPickerRef={openPickerRef}
            />

            <div className="border-t border-stoneborder/80 pt-5 lg:border-t-0 lg:border-l lg:pt-0 lg:pl-8 space-y-5">
              <ThresholdSlider
                value={threshold}
                onChange={setThreshold}
                presets={presets}
                disabled={searching}
              />

              <div className="flex flex-col gap-3 pt-1">
                <Button
                  type="button"
                  size="lg"
                  disabled={selfies.length === 0 || searching}
                  onClick={() => runSearch()}
                  className="w-full"
                >
                  {searching ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      <span>Finding your photos...</span>
                    </>
                  ) : (
                    <>
                      <Search className="h-4 w-4" />
                      <span>{hasSearched ? "Search Again" : "Find My Photos"}</span>
                    </>
                  )}
                </Button>

                {thresholdChangedSinceSearch && !searching ? (
                  <Button
                    type="button"
                    variant="soft"
                    size="lg"
                    onClick={() => runSearch(threshold)}
                    className="w-full"
                  >
                    <Sparkles className="h-4 w-4" />
                    Apply new setting &amp; search
                  </Button>
                ) : (
                  <p className="text-xs text-muted leading-relaxed">
                    Private search — your selfies are never saved to this site.
                  </p>
                )}
              </div>
            </div>
          </div>

          {error && (
            <div
              role="alert"
              className="flex items-start gap-2.5 rounded-xl border border-danger-border bg-danger-soft px-4 py-3 text-sm text-danger"
            >
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}
        </section>

        {/* Loading Skeleton Grid */}
        {searching && (
          <section aria-live="polite" className="space-y-4">
            <div className="flex items-center gap-2 text-sm font-medium text-muted">
              <Loader2 className="h-4 w-4 animate-spin text-accent" />
              <span>Looking for you across {event.photo_count.toLocaleString()} photos...</span>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3 sm:gap-4">
              {Array.from({ length: 8 }).map((_, i) => (
                <div key={i} className="space-y-2">
                  <Skeleton className="aspect-[4/5] w-full rounded-2xl" />
                  <Skeleton className="h-3 w-2/3 rounded-md" />
                </div>
              ))}
            </div>
          </section>
        )}

        {/* Results Gallery */}
        {!searching && hasSearched && (
          <section ref={resultsRef} aria-live="polite" className="space-y-5 scroll-mt-20">
            {/* Friendly diagnostic feedback */}
            {diagnosticNotes.length > 0 && (
              <div className="rounded-2xl border border-warm-border bg-warm-soft px-4 py-3.5 space-y-1.5">
                <div className="flex items-center gap-2 text-xs font-semibold text-warm">
                  <AlertTriangle className="h-4 w-4 shrink-0" />
                  <span>Helpful tip for better matches</span>
                </div>
                <ul className="space-y-1 text-xs leading-relaxed text-warm pl-6 list-disc">
                  {diagnosticNotes.map((note, i) => (
                    <li key={i}>{note}</li>
                  ))}
                </ul>
              </div>
            )}

            <div className="flex flex-wrap items-end justify-between gap-3">
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="font-serif text-2xl sm:text-3xl font-medium text-ink">
                    {matches.length === 0
                      ? "No matches yet"
                      : `${matches.length} photo${matches.length === 1 ? "" : "s"} found`}
                  </h2>
                  {searchMeta?.selfies_used && searchMeta.selfies_used > 1 && (
                    <Badge variant="soft">
                      Matched with {searchMeta.selfies_used} selfies
                    </Badge>
                  )}
                </div>
                <p className="text-xs sm:text-sm text-muted">
                  {matches.length === 0
                    ? "Try a slightly broader match or add another clear selfie angle."
                    : selectMode
                    ? "Tap any photo to pick or unpick it for download."
                    : "Sorted by closest match. Tap a photo to zoom in, or use the corner check to pick."}
                </p>
              </div>

              {matches.length > 0 && (
                <div className="flex flex-wrap items-center gap-2">
                  <Button
                    type="button"
                    variant={selectMode ? "default" : "outline"}
                    size="sm"
                    onClick={() => setSelectMode((v) => !v)}
                    aria-pressed={selectMode}
                  >
                    <MousePointerClick className="h-3.5 w-3.5" />
                    <span>{selectMode ? "Done Selecting" : "Select"}</span>
                  </Button>
                  <Button type="button" variant="outline" size="sm" onClick={toggleSelectAll}>
                    {allSelected ? (
                      <>
                        <Square className="h-3.5 w-3.5 text-muted" />
                        <span>Clear</span>
                      </>
                    ) : (
                      <>
                        <CheckSquare className="h-3.5 w-3.5 text-accent" />
                        <span>Select All ({matches.length})</span>
                      </>
                    )}
                  </Button>
                </div>
              )}
            </div>

            {matches.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-stoneborder bg-surface px-6 py-10 text-center space-y-4">
                <p className="text-sm text-muted max-w-md mx-auto leading-relaxed">
                  We didn&apos;t spot a confident match at this setting. You can widen the search
                  in one tap, or add another selfie (different lighting or angle helps a lot).
                </p>
                <div className="flex flex-col sm:flex-row items-center justify-center gap-2.5">
                  {canTryBroad && (
                    <Button
                      type="button"
                      size="lg"
                      onClick={() => runSearch(broadThreshold)}
                      className="w-full sm:w-auto"
                    >
                      <Sparkles className="h-4 w-4" />
                      Try Broad
                    </Button>
                  )}
                  {selfies.length < maxSelfies && (
                    <Button
                      type="button"
                      variant={canTryBroad ? "outline" : "default"}
                      size="lg"
                      onClick={() => openPickerRef.current?.()}
                      className="w-full sm:w-auto"
                    >
                      <ImagePlus className="h-4 w-4" />
                      Add another selfie
                    </Button>
                  )}
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3 sm:gap-4">
                {matches.map((photo, idx) => {
                  const selected = selectedIds.has(photo.photo_id);
                  return (
                    <motion.article
                      key={photo.photo_id}
                      initial={{ opacity: 0, y: 10 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{
                        duration: 0.25,
                        delay: Math.min(idx * 0.025, 0.25),
                        ease: [0.22, 1, 0.36, 1],
                      }}
                      className={cn(
                        "group relative overflow-hidden rounded-2xl border bg-surface transition-all duration-150",
                        selected
                          ? "border-accent ring-2 ring-accent/20 shadow-card"
                          : "border-stoneborder hover:border-ink/25"
                      )}
                    >
                      <button
                        type="button"
                        onClick={() => {
                          if (selectMode) {
                            toggleSelect(photo.photo_id);
                          } else {
                            setLightboxIndex(idx);
                          }
                        }}
                        aria-label={
                          selectMode
                            ? `${selected ? "Deselect" : "Select"} ${photo.filename}`
                            : `Preview ${photo.filename}`
                        }
                        className="block w-full aspect-[4/5] overflow-hidden bg-secondary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
                      >
                        <img
                          src={photo.thumbnail_url}
                          alt={photo.filename}
                          loading="lazy"
                          className="h-full w-full object-cover object-[50%_20%] transition-transform duration-300 group-hover:scale-[1.03]"
                        />
                      </button>

                      {/* Dedicated 44×44px thumb-friendly select tap target */}
                      <button
                        type="button"
                        onClick={() => toggleSelect(photo.photo_id)}
                        aria-pressed={selected}
                        aria-label={selected ? `Deselect ${photo.filename}` : `Select ${photo.filename}`}
                        className="absolute left-0 top-0 z-10 flex h-11 w-11 items-start justify-start p-2 focus-visible:outline-none"
                      >
                        <motion.span
                          whileTap={{ scale: 0.88 }}
                          className={cn(
                            "flex h-7 w-7 items-center justify-center rounded-full border-2 shadow-sm transition-colors",
                            selected
                              ? "border-white bg-accent text-white"
                              : "border-white/95 bg-ink/45 text-white backdrop-blur-sm hover:bg-ink/65"
                          )}
                        >
                          {selected && <Check className="h-4 w-4 stroke-[2.75]" />}
                        </motion.span>
                      </button>

                      {/* Match % badge */}
                      <span className="pointer-events-none absolute right-2.5 top-2.5 rounded-full bg-ink/70 px-2.5 py-1 text-[11px] font-semibold tabular-nums text-white backdrop-blur-sm">
                        {formatMatchPercent(photo.score)}%
                      </span>

                      <div className="flex items-center justify-between gap-2 px-3 py-2 text-xs text-muted">
                        <span className="truncate">{photo.filename}</span>
                      </div>
                    </motion.article>
                  );
                })}
              </div>
            )}
          </section>
        )}
      </main>

      {/* Sticky mobile-friendly bottom ZIP download bar */}
      {matches.length > 0 && (
        <div className="fixed inset-x-0 bottom-0 z-30 border-t border-stoneborder bg-surface/95 backdrop-blur-md pb-[max(0.75rem,env(safe-area-inset-bottom))] shadow-sheet">
          <div className="mx-auto flex max-w-5xl items-center justify-between gap-3 px-4 sm:px-6 pt-3">
            <div className="min-w-0">
              {selectedIds.size > 0 ? (
                <p className="text-sm font-medium text-ink">
                  <span className="font-semibold tabular-nums">{selectedIds.size}</span> photo
                  {selectedIds.size === 1 ? "" : "s"} selected
                </p>
              ) : (
                <p className="text-sm text-muted">Tap photos to select</p>
              )}
            </div>

            {selectedIds.size > 0 ? (
              <Button
                type="button"
                size="lg"
                onClick={handleDownload}
                disabled={downloading}
                className="shrink-0"
              >
                {downloading ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    <span>Preparing ZIP...</span>
                  </>
                ) : (
                  <>
                    <Download className="h-4 w-4" />
                    <span>Download (.zip)</span>
                  </>
                )}
              </Button>
            ) : (
              <Button type="button" variant="soft" size="default" onClick={toggleSelectAll}>
                Select All ({matches.length})
              </Button>
            )}
          </div>
        </div>
      )}

      {/* Full-screen swipe & pinch-to-zoom lightbox */}
      <PhotoModal
        photos={matches}
        index={lightboxIndex}
        selectedIds={selectedIds}
        onClose={() => setLightboxIndex(null)}
        onIndexChange={setLightboxIndex}
        onToggleSelect={toggleSelect}
      />
    </div>
  );
};
