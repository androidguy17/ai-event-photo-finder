import React, { useEffect, useMemo, useRef, useState } from "react";
import { motion } from "framer-motion";
import {
  AlertCircle,
  AlertTriangle,
  ArrowLeft,
  Calendar,
  Check,
  CheckSquare,
  ChevronDown,
  Download,
  ExternalLink,
  ImagePlus,
  Images,
  Loader2,
  MousePointerClick,
  Search,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Square,
} from "lucide-react";
import { toast } from "sonner";
import {
  DEFAULT_PRESETS,
  downloadSelectedZip,
  downloadSingleFullRes,
  fetchPublicEvent,
  savePhotosToGallery,
  searchBySelfies,
  SsoRequiredError,
  trackEventAction,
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

type ResultFilter = "all" | "best" | "group";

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
  const [sensitivityOpen, setSensitivityOpen] = useState(false);
  const [lastSearchedThreshold, setLastSearchedThreshold] = useState<number | null>(null);
  const [searching, setSearching] = useState(false);
  const [error, setError] = useState("");
  const [hasSearched, setHasSearched] = useState(false);
  const [searchMeta, setSearchMeta] = useState<Omit<SearchResponse, "matches"> | null>(null);
  const [matches, setMatches] = useState<PhotoMatch[]>([]);
  const [resultFilter, setResultFilter] = useState<ResultFilter>("all");
  const [selectedIds, setSelectedIds] = useState<Set<number>>(new Set());
  const [selectMode, setSelectMode] = useState(false);
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);
  const [downloadingZip, setDownloadingZip] = useState(false);
  const [savingGallery, setSavingGallery] = useState(false);
  const [galleryProgress, setGalleryProgress] = useState<{ done: number; total: number } | null>(null);
  const [ssoFallbackUrl, setSsoFallbackUrl] = useState<string>("");

  const selfiesRef = useRef<SelfieItem[]>([]);
  const openPickerRef = useRef<(() => void) | null>(null);
  const resultsRef = useRef<HTMLElement | null>(null);
  const trackedSlugRef = useRef<string>("");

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
        document.title = `${data.title} — BITSnap`;
        if (trackedSlugRef.current !== slug) {
          trackedSlugRef.current = slug;
          trackEventAction(slug, { event_type: "page_view" });
        }
      })
      .catch(() => {
        setNotFound(true);
        document.title = "Event not found — BITSnap";
      })
      .finally(() => setLoadingEvent(false));
  }, [slug]);

  const maxSelfies = event?.max_selfies ?? 3;
  const presets = event?.presets && event.presets.length > 0 ? event.presets : DEFAULT_PRESETS;
  const broadThreshold =
    presets.find((p) => p.id === "broad")?.threshold ??
    presets[presets.length - 1]?.threshold ??
    0.32;

  const activePresetLabel = useMemo(() => {
    const found = presets.find((p) => Math.abs(threshold - p.threshold) < 0.015);
    return found ? found.label : "Custom";
  }, [presets, threshold]);

  const filteredMatches = useMemo(() => {
    if (resultFilter === "best") return matches.filter((m) => m.score >= 0.55);
    if (resultFilter === "group") return matches.filter((m) => m.face_count > 1);
    return matches;
  }, [matches, resultFilter]);

  const bestCount = useMemo(() => matches.filter((m) => m.score >= 0.55).length, [matches]);
  const groupCount = useMemo(() => matches.filter((m) => m.face_count > 1).length, [matches]);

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
      toast.info("Add at least one selfie first.");
      return;
    }
    const targetThreshold = thresholdOverride ?? threshold;
    if (thresholdOverride !== undefined) {
      setThreshold(thresholdOverride);
    }

    setSearching(true);
    setError("");
    setSsoFallbackUrl("");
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
      setResultFilter("all");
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
    () => filteredMatches.length > 0 && filteredMatches.every((m) => selectedIds.has(m.photo_id)),
    [filteredMatches, selectedIds]
  );

  const toggleSelectAll = () => {
    if (allSelected) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(filteredMatches.map((m) => m.photo_id)));
    }
  };

  const handleSaveToGallery = async () => {
    const picked = matches.filter((m) => selectedIds.has(m.photo_id));
    if (picked.length === 0 || savingGallery) return;
    setSavingGallery(true);
    setSsoFallbackUrl("");
    setGalleryProgress({ done: 0, total: picked.length });
    try {
      const res = await savePhotosToGallery(slug, picked, (done, total) => {
        setGalleryProgress({ done, total });
      });
      if (res.cancelled) return;
      if (res.savedCount > 0) {
        toast.success(
          res.method === "share"
            ? `Ready — tap "Save ${res.savedCount} Image${res.savedCount === 1 ? "" : "s"}" in the share sheet!`
            : `Saved ${res.savedCount} photo${res.savedCount === 1 ? "" : "s"} directly (no ZIP).`
        );
      }
      if (res.ssoFallbackPhotos.length > 0) {
        const firstOpenUrl = res.ssoFallbackPhotos.find((p) => p.open_url)?.open_url || "";
        if (firstOpenUrl) setSsoFallbackUrl(firstOpenUrl);
        toast.error(
          `${res.ssoFallbackPhotos.length} photo${res.ssoFallbackPhotos.length === 1 ? " requires" : "s require"} BITSoM Microsoft sign-in. Tap Open in SharePoint.`
        );
      } else if (res.savedCount === 0 && res.failedCount > 0) {
        toast.error("Could not fetch selected photos right now.");
      }
    } finally {
      setSavingGallery(false);
      setGalleryProgress(null);
    }
  };

  const handleDownloadZip = async () => {
    if (selectedIds.size === 0 || downloadingZip) return;
    setDownloadingZip(true);
    setError("");
    const count = selectedIds.size;
    const toastId = toast.loading(`Packing ${count} photo${count === 1 ? "" : "s"} into ZIP...`);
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
      setDownloadingZip(false);
    }
  };

  const handleQuickDownloadSingle = async (photo: PhotoMatch) => {
    const toastId = toast.loading(`Downloading ${photo.filename}...`);
    try {
      await downloadSingleFullRes(slug, photo);
      toast.success(`Downloaded ${photo.filename}`, { id: toastId });
    } catch (err: any) {
      if (err instanceof SsoRequiredError) {
        if (err.openUrl) setSsoFallbackUrl(err.openUrl);
        toast.error("Sign-in required — tap Original to open in SharePoint.", {
          id: toastId,
          action: err.openUrl
            ? {
                label: "Open",
                onClick: () => window.open(err.openUrl, "_blank", "noopener,noreferrer"),
              }
            : undefined,
        });
      } else {
        toast.error(err.message || "Download failed.", { id: toastId });
      }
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
      notes.push("We spotted more than one face in a selfie and used the clearest one.");
    } else if (searchMeta.selfie_faces_detected > selfiesUsed && notes.length === 0) {
      notes.push("Multiple faces were found in a selfie — we picked the largest one.");
    }
    if (
      typeof searchMeta.selfie_confidence === "number" &&
      searchMeta.selfie_confidence > 0 &&
      searchMeta.selfie_confidence < 0.55 &&
      !notes.some((n) => n.toLowerCase().includes("lighting") || n.toLowerCase().includes("clear"))
    ) {
      notes.push("Selfie looked a bit dim or angled. A brighter front shot helps find more.");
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
      <div className="min-h-dvh flex items-center justify-center bg-paper px-5">
        <div className="brutal-card flex items-center gap-3 px-5 py-4 text-sm font-bold text-ink">
          <Loader2 className="h-5 w-5 animate-spin text-ink" />
          <span>Loading event...</span>
        </div>
      </div>
    );
  }

  if (notFound || !event) {
    return (
      <div className="min-h-dvh flex flex-col items-center justify-center bg-paper px-5 text-center">
        <div className="brutal-card-lg max-w-sm w-full p-6 space-y-4">
          <BrandMark className="mx-auto h-12 w-12 rounded-xl shadow-brutal-sm" />
          <h1 className="font-display text-2xl font-bold text-ink">Event not found</h1>
          <p className="text-sm text-muted leading-relaxed">
            Check the link you received, or browse live BITSoM events instead.
          </p>
          <Button onClick={() => onNavigate("/")} size="lg" className="w-full">
            <ArrowLeft className="h-4 w-4" />
            Back to events
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-dvh flex flex-col bg-paper pb-sticky-safe">
      <main className="mx-auto w-full max-w-[520px] lg:max-w-4xl flex-1 px-4 pt-safe space-y-4">
        {/* Room Clean–style Top Bar */}
        <header className="flex items-center justify-between gap-2 pt-1 max-w-[520px] mx-auto w-full lg:max-w-none">
          <button
            type="button"
            onClick={() => onNavigate("/")}
            className="inline-flex min-h-[44px] items-center gap-2.5 text-left rounded-xl min-w-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink"
          >
            <BrandMark className="h-10 w-10 shrink-0 rounded-xl shadow-brutal-sm" />
            <div className="min-w-0 leading-tight">
              <span className="block truncate font-display text-base sm:text-lg font-bold text-ink">
                {event.emoji ? `${event.emoji} ` : ""}
                {event.title}
              </span>
              <span className="block text-[11px] font-medium text-muted">
                BITSnap · BITSoM
              </span>
            </div>
          </button>

          <Badge variant="soft" className="shrink-0 py-1.5 px-3 tabular-nums">
            <span className="h-2 w-2 rounded-full bg-mint-strong animate-pulse" aria-hidden="true" />
            <span>{event.photo_count.toLocaleString()}</span>
            <span className="hidden sm:inline">photos</span>
          </Badge>
        </header>

        {/* Top Phone-First Shell (Banner + Search Card) */}
        <div className="mx-auto w-full max-w-[520px] space-y-4">
          {/* Framed 21:9 Event Banner */}
          <section className="overflow-hidden rounded-2xl border-[1.5px] border-ink bg-surface shadow-brutal-lg">
            <div className="aspect-[2.15/1] w-full overflow-hidden bg-cream">
              <img
                src={event.cover_url || "/brand/event-banner.webp"}
                alt={`${event.title} banner`}
                className="h-full w-full object-cover object-center"
              />
            </div>
            {(event.event_date || event.description) && (
              <div className="flex flex-wrap items-center gap-2 border-t-[1.5px] border-ink bg-paper px-3.5 py-2.5">
                {event.event_date && (
                  <Badge variant="mint" className="text-[11px] py-0.5 px-2">
                    <Calendar className="h-2.5 w-2.5" />
                    {formatEventDate(event.event_date)}
                  </Badge>
                )}
                {event.description && (
                  <p className="text-xs font-medium text-muted line-clamp-2 flex-1 min-w-[160px]">
                    {event.description}
                  </p>
                )}
              </div>
            )}
          </section>

          {/* Main Search Form Card */}
          <section className="brutal-card p-4 sm:p-5 space-y-3.5">
            <SelfieUploader
              items={selfies}
              maxSelfies={maxSelfies}
              disabled={searching}
              scanning={searching}
              onAddFiles={handleAddFiles}
              onRemove={handleRemoveSelfie}
              openPickerRef={openPickerRef}
            />

            {/* Collapsible Match Sensitivity row (keeps CTA above the fold on phones) */}
            <div className="space-y-2.5">
              <button
                type="button"
                onClick={() => setSensitivityOpen((v) => !v)}
                className="flex w-full items-center justify-between rounded-xl border-[1.25px] border-ink bg-paper px-3.5 py-2.5 text-left transition-colors hover:bg-lavender/35"
              >
                <span className="inline-flex items-center gap-2 text-xs font-bold text-ink">
                  <SlidersHorizontal className="h-3.5 w-3.5" />
                  Match Sensitivity
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <Badge variant="soft" className="py-0.5 px-2 text-[11px] shadow-none">
                    {activePresetLabel}
                  </Badge>
                  <ChevronDown
                    className={cn(
                      "h-4 w-4 text-ink transition-transform duration-150",
                      sensitivityOpen && "rotate-180"
                    )}
                  />
                </span>
              </button>

              {sensitivityOpen && (
                <div className="brutal-bento p-3">
                  <ThresholdSlider
                    value={threshold}
                    onChange={setThreshold}
                    presets={presets}
                    disabled={searching}
                  />
                </div>
              )}
            </div>

            {/* Full-width Butter Yellow Primary CTA */}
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

            {/* Clear visible disclaimer for search selfie logging */}
            <div
              role="note"
              className="flex items-start gap-2 rounded-xl border-[1.25px] border-ink bg-butter/40 px-3 py-2 text-[11px] font-medium leading-relaxed text-ink"
            >
              <ShieldCheck className="h-3.5 w-3.5 shrink-0 mt-0.5 text-ink" />
              <span>
                <strong>Disclaimer:</strong> Selfies uploaded during search are temporarily saved
                in the organizer&apos;s testing log to review match quality.
              </span>
            </div>

            {thresholdChangedSinceSearch && !searching && (
              <Button
                type="button"
                variant="soft"
                size="default"
                onClick={() => runSearch(threshold)}
                className="w-full"
              >
                <Sparkles className="h-4 w-4" />
                Apply &ldquo;{activePresetLabel}&rdquo; &amp; search
              </Button>
            )}

            {error && (
              <div
                role="alert"
                className="flex items-start gap-2.5 rounded-xl border-[1.5px] border-ink bg-danger-soft px-3.5 py-2.5 text-xs font-semibold text-danger"
              >
                <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                <span>{error}</span>
              </div>
            )}
          </section>

          {/* Disclaimer pill matching Room Clean */}
          {!hasSearched && (
            <div className="flex items-center justify-between px-1">
              <span className="inline-flex items-center gap-1.5 rounded-full border-[1.25px] border-ink bg-butter px-2.5 py-1 text-[11px] font-bold text-ink shadow-brutal-xs">
                <ShieldCheck className="h-3.5 w-3.5" />
                Testing mode · Selfies logged for review
              </span>
              <span className="text-[11px] font-medium text-muted">Match QA</span>
            </div>
          )}
        </div>

        {/* Searching Barber-Pole Progress + Skeleton Grid */}
        {searching && (
          <section aria-live="polite" className="space-y-4 pt-2">
            <div className="brutal-card p-4 space-y-2.5 max-w-[520px] mx-auto">
              <div className="flex items-center justify-between text-xs font-bold text-ink">
                <span>Scanning {event.photo_count.toLocaleString()} event photos...</span>
                <Loader2 className="h-4 w-4 animate-spin" />
              </div>
              <div className="h-3.5 w-full overflow-hidden rounded-full border-[1.5px] border-ink bg-paper">
                <div className="h-full w-full brutal-stripes" />
              </div>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
              {Array.from({ length: 6 }).map((_, i) => (
                <div
                  key={i}
                  className="overflow-hidden rounded-2xl border-[1.5px] border-ink bg-surface p-2 space-y-2 shadow-brutal-xs"
                >
                  <Skeleton className="aspect-[4/5] w-full rounded-xl bg-lavender/40" />
                  <Skeleton className="h-3 w-2/3 rounded-md bg-paper" />
                </div>
              ))}
            </div>
          </section>
        )}

        {/* Results Gallery */}
        {!searching && hasSearched && (
          <section ref={resultsRef} aria-live="polite" className="space-y-4 scroll-mt-6 pt-2">
            {diagnosticNotes.length > 0 && (
              <div className="mx-auto max-w-[520px] rounded-2xl border-[1.5px] border-ink bg-butter/55 px-4 py-3 space-y-1 shadow-brutal-xs">
                <div className="flex items-center gap-2 text-xs font-bold text-ink">
                  <AlertTriangle className="h-4 w-4 shrink-0" />
                  <span>Tip for even better matches</span>
                </div>
                <ul className="space-y-0.5 text-xs font-medium text-ink/85 pl-5 list-disc">
                  {diagnosticNotes.map((note, i) => (
                    <li key={i}>{note}</li>
                  ))}
                </ul>
              </div>
            )}

            {ssoFallbackUrl && (
              <div className="mx-auto max-w-[520px] flex items-center justify-between gap-3 rounded-2xl border-[1.5px] border-ink bg-peach px-4 py-3 shadow-brutal-xs">
                <p className="text-xs font-semibold text-ink">
                  Some photos need BITSoM Microsoft sign-in to save directly.
                </p>
                <a
                  href={ssoFallbackUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex shrink-0 items-center gap-1 rounded-full border-[1.25px] border-ink bg-surface px-3 py-1.5 text-xs font-bold text-ink shadow-brutal-xs hover:bg-butter"
                >
                  <ExternalLink className="h-3 w-3" />
                  Open
                </a>
              </div>
            )}

            {/* Header & Quick Actions */}
            <div className="brutal-card p-3.5 sm:p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="font-display text-xl font-bold text-ink">
                    {matches.length === 0
                      ? "No matches yet"
                      : `${matches.length} photo${matches.length === 1 ? "" : "s"} found`}
                  </h2>
                  <p className="text-xs font-medium text-muted">
                    {matches.length === 0
                      ? "Try Broad sensitivity or add another selfie angle."
                      : "Tap photo to zoom & download · Tap circle to pick"}
                  </p>
                </div>

                {matches.length > 0 && (
                  <div className="flex items-center gap-1.5">
                    <Button
                      type="button"
                      variant={selectMode ? "default" : "outline"}
                      size="sm"
                      onClick={() => setSelectMode((v) => !v)}
                      aria-pressed={selectMode}
                    >
                      <MousePointerClick className="h-3.5 w-3.5" />
                      <span>{selectMode ? "Done" : "Select"}</span>
                    </Button>
                    <Button type="button" variant="outline" size="sm" onClick={toggleSelectAll}>
                      {allSelected ? (
                        <>
                          <Square className="h-3.5 w-3.5" />
                          <span>Clear</span>
                        </>
                      ) : (
                        <>
                          <CheckSquare className="h-3.5 w-3.5" />
                          <span>All ({filteredMatches.length})</span>
                        </>
                      )}
                    </Button>
                  </div>
                )}
              </div>

              {/* Quick Filter Pills */}
              {matches.length > 0 && (bestCount > 0 || groupCount > 0) && (
                <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                  <button
                    type="button"
                    onClick={() => setResultFilter("all")}
                    className={cn(
                      "rounded-full border-[1.25px] border-ink px-3 py-1 text-xs font-bold transition-colors",
                      resultFilter === "all"
                        ? "bg-lavender text-ink shadow-brutal-xs"
                        : "bg-paper text-muted hover:text-ink"
                    )}
                  >
                    All ({matches.length})
                  </button>
                  {bestCount > 0 && (
                    <button
                      type="button"
                      onClick={() => setResultFilter("best")}
                      className={cn(
                        "rounded-full border-[1.25px] border-ink px-3 py-1 text-xs font-bold transition-colors",
                        resultFilter === "best"
                          ? "bg-mint text-mint-ink shadow-brutal-xs"
                          : "bg-paper text-muted hover:text-ink"
                      )}
                    >
                      Best Matches ({bestCount})
                    </button>
                  )}
                  {groupCount > 0 && (
                    <button
                      type="button"
                      onClick={() => setResultFilter("group")}
                      className={cn(
                        "rounded-full border-[1.25px] border-ink px-3 py-1 text-xs font-bold transition-colors",
                        resultFilter === "group"
                          ? "bg-butter text-ink shadow-brutal-xs"
                          : "bg-paper text-muted hover:text-ink"
                      )}
                    >
                      Group Shots ({groupCount})
                    </button>
                  )}
                </div>
              )}
            </div>

            {matches.length === 0 ? (
              <div className="mx-auto max-w-[520px] brutal-card p-6 text-center space-y-4">
                <p className="text-sm font-medium text-muted">
                  Didn&apos;t spot a match at this setting. Widen it in one tap or add a clearer selfie.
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
                      variant={canTryBroad ? "soft" : "default"}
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
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2.5 sm:gap-3.5">
                {filteredMatches.map((photo, idx) => {
                  const selected = selectedIds.has(photo.photo_id);
                  return (
                    <motion.article
                      key={photo.photo_id}
                      initial={{ opacity: 0, y: 8 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{
                        duration: 0.2,
                        delay: Math.min(idx * 0.02, 0.2),
                      }}
                      className={cn(
                        "group relative overflow-hidden rounded-2xl border-[1.5px] border-ink bg-surface transition-all",
                        selected ? "shadow-brutal ring-2 ring-mint-strong/50" : "shadow-brutal-xs"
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
                        className="block w-full aspect-[4/5] overflow-hidden bg-cream focus-visible:outline-none"
                      >
                        <img
                          src={photo.thumbnail_url}
                          alt={photo.filename}
                          loading="lazy"
                          className="h-full w-full object-cover object-[50%_20%] transition-transform duration-300 group-hover:scale-[1.03]"
                        />
                      </button>

                      {/* 44x44 Select Checkmark */}
                      <button
                        type="button"
                        onClick={() => toggleSelect(photo.photo_id)}
                        aria-pressed={selected}
                        aria-label={selected ? `Deselect ${photo.filename}` : `Select ${photo.filename}`}
                        className="absolute left-0 top-0 z-10 flex h-11 w-11 items-start justify-start p-2 focus-visible:outline-none"
                      >
                        <span
                          className={cn(
                            "flex h-7 w-7 items-center justify-center rounded-full border-[1.5px] border-ink shadow-brutal-xs transition-colors",
                            selected ? "bg-mint text-mint-ink" : "bg-surface/90 text-ink"
                          )}
                        >
                          {selected && <Check className="h-4 w-4 stroke-[3]" />}
                        </span>
                      </button>

                      {/* Match % pill */}
                      <span className="pointer-events-none absolute right-2 top-2 rounded-full border-[1.25px] border-ink bg-butter px-2 py-0.5 text-[10px] font-bold tabular-nums text-ink shadow-brutal-xs">
                        {formatMatchPercent(photo.score)}%
                      </span>

                      {/* Footer with filename + quick single full-res download */}
                      <div className="flex items-center justify-between gap-1 border-t-[1.5px] border-ink bg-paper px-2.5 py-1.5">
                        <span className="truncate text-[11px] font-semibold text-ink">
                          {photo.filename}
                        </span>
                        <button
                          type="button"
                          onClick={() => handleQuickDownloadSingle(photo)}
                          aria-label={`Download ${photo.filename}`}
                          className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-ink bg-surface text-ink hover:bg-butter"
                        >
                          <Download className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </motion.article>
                  );
                })}
              </div>
            )}
          </section>
        )}
      </main>

      {/* 2-Button Sticky Bottom Action Bar: Save to Gallery (No ZIP) + Download ZIP */}
      {matches.length > 0 && (
        <div className="fixed inset-x-0 bottom-0 z-30 border-t-[1.5px] border-ink bg-paper/95 backdrop-blur-sm pb-[max(0.75rem,env(safe-area-inset-bottom))]">
          <div className="mx-auto flex max-w-[520px] lg:max-w-4xl items-center justify-between gap-2.5 px-4 pt-3">
            {selectedIds.size > 0 ? (
              <div className="flex w-full items-center gap-2">
                <Button
                  type="button"
                  size="lg"
                  onClick={handleSaveToGallery}
                  disabled={savingGallery || downloadingZip}
                  className="flex-1 px-3 text-sm"
                >
                  {savingGallery ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin shrink-0" />
                      <span className="truncate">
                        {galleryProgress
                          ? `Saving ${galleryProgress.done}/${galleryProgress.total}...`
                          : "Preparing..."}
                      </span>
                    </>
                  ) : (
                    <>
                      <Images className="h-4 w-4 shrink-0" />
                      <span className="truncate">
                        Save to Gallery ({selectedIds.size})
                      </span>
                    </>
                  )}
                </Button>

                <Button
                  type="button"
                  variant="soft"
                  size="lg"
                  onClick={handleDownloadZip}
                  disabled={downloadingZip || savingGallery}
                  className="shrink-0 px-4 text-sm"
                >
                  {downloadingZip ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Download className="h-4 w-4" />
                  )}
                  <span>ZIP</span>
                </Button>
              </div>
            ) : (
              <div className="flex w-full items-center justify-between gap-3">
                <span className="text-xs font-bold text-muted">
                  Tap photos to pick them
                </span>
                <Button type="button" variant="soft" size="sm" onClick={toggleSelectAll}>
                  Select All ({filteredMatches.length})
                </Button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Full-screen Lightbox */}
      <PhotoModal
        eventSlug={slug}
        photos={filteredMatches}
        index={lightboxIndex}
        selectedIds={selectedIds}
        onClose={() => setLightboxIndex(null)}
        onIndexChange={setLightboxIndex}
        onToggleSelect={toggleSelect}
      />
    </div>
  );
};
