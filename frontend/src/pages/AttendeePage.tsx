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
  FolderOpen,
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
  canShareImageFiles,
  downloadSelectedZip,
  downloadSingleFullRes,
  fetchPublicEvent,
  GALLERY_SHARE_BATCH_SIZE,
  prepareGalleryFiles,
  searchBySelfies,
  shareGalleryFilesBatch,
  SsoRequiredError,
  trackEventAction,
  type BulkDownloadProgress,
  type PhotoMatch,
  type PublicEvent,
  type SearchResponse,
} from "../api";
import { BrandMark } from "../components/BrandMark";
import { PhotoModal } from "../components/PhotoModal";
import { SelfieUploader, type SelfieItem } from "../components/SelfieUploader";
import { ShareFooter } from "../components/ShareFooter";
import { ThresholdSlider } from "../components/ThresholdSlider";
import { Badge } from "../components/ui/badge";
import { Button } from "../components/ui/button";
import { Skeleton } from "../components/ui/skeleton";
import { cn, formatEventDate, formatMatchPercent } from "../lib/utils";

type ResultFilter = "all" | "best" | "group";

interface BulkProgressState extends BulkDownloadProgress {
  mode: "gallery" | "zip";
  startedAt: number;
}

function formatEta(seconds: number): string {
  const s = Math.max(1, Math.round(seconds));
  if (s < 60) return `~${s}s left`;
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return rem > 0 ? `~${m}m ${rem}s left` : `~${m}m left`;
}

function formatLoadedSize(bytes: number): string {
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

interface ReadyGalleryBatches {
  batches: File[][];
  currentBatchIdx: number;
  totalFiles: number;
  savedSoFar: number;
}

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
  const [bulkProgress, setBulkProgress] = useState<BulkProgressState | null>(null);
  const [bulkNow, setBulkNow] = useState<number>(() => Date.now());
  const [readyGalleryBatches, setReadyGalleryBatches] = useState<ReadyGalleryBatches | null>(null);
  const [ssoFallbackUrl, setSsoFallbackUrl] = useState<string>("");

  useEffect(() => {
    if (!bulkProgress) return;
    setBulkNow(Date.now());
    const timer = window.setInterval(() => setBulkNow(Date.now()), 500);
    return () => window.clearInterval(timer);
  }, [bulkProgress !== null]);

  useEffect(() => {
    setReadyGalleryBatches(null);
  }, [selectedIds]);

  useEffect(() => {
    return () => {
      setReadyGalleryBatches(null);
    };
  }, []);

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
        document.title = `${data.title} — youFinder`;
        if (trackedSlugRef.current !== slug) {
          trackedSlugRef.current = slug;
          trackEventAction(slug, { event_type: "page_view" });
        }
      })
      .catch(() => {
        setNotFound(true);
        document.title = "Event not found — youFinder";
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
    if (picked.length === 0 || savingGallery || downloadingZip) return;
    const startedAt = Date.now();
    setSavingGallery(true);
    setReadyGalleryBatches(null);
    setSsoFallbackUrl("");
    setBulkProgress({ mode: "gallery", done: 0, total: picked.length, bytesLoaded: 0, startedAt });
    let shouldFallbackToZip = false;
    try {
      const { files, ssoFallbackPhotos, failedCount } = await prepareGalleryFiles(
        slug,
        picked,
        (progress) => {
          setBulkProgress({ mode: "gallery", ...progress, startedAt });
        }
      );
      const elapsedMs = Date.now() - startedAt;

      if (ssoFallbackPhotos.length > 0) {
        const firstOpenUrl = ssoFallbackPhotos.find((p) => p.open_url)?.open_url || "";
        if (firstOpenUrl) setSsoFallbackUrl(firstOpenUrl);
        toast.error(
          `${ssoFallbackPhotos.length} photo${ssoFallbackPhotos.length === 1 ? " requires" : "s require"} BITSoM Microsoft sign-in. Tap Open in SharePoint.`
        );
      }

      if (files.length === 0) {
        if (ssoFallbackPhotos.length === 0 && failedCount > 0) {
          toast.error("Could not fetch selected photos right now.");
        }
        return;
      }

      if (files.length === 1 && !canShareImageFiles(files)) {
        await handleQuickDownloadSingle(picked[0]);
        return;
      }

      if (canShareImageFiles(files.slice(0, 1))) {
        const batches: File[][] = [];
        for (let i = 0; i < files.length; i += GALLERY_SHARE_BATCH_SIZE) {
          batches.push(files.slice(i, i + GALLERY_SHARE_BATCH_SIZE));
        }
        if (batches.length === 1 && elapsedMs < 1000) {
          const outcome = await shareGalleryFilesBatch(slug, batches[0]);
          if (outcome === "shared") {
            toast.success(
              `Saved — tap "Save ${batches[0].length} Image${batches[0].length === 1 ? "" : "s"}" in the share sheet!`
            );
            return;
          }
          if (outcome === "cancelled") {
            return;
          }
          if (outcome === "unsupported") {
            shouldFallbackToZip = true;
          } else {
            // "not_allowed" — iOS gesture window expired, offer fresh-gesture 1-tap button
            setReadyGalleryBatches({
              batches,
              currentBatchIdx: 0,
              totalFiles: files.length,
              savedSoFar: 0,
            });
            toast.info("Photos ready! Tap the button below to save to Photos.");
            return;
          }
        } else {
          setReadyGalleryBatches({
            batches,
            currentBatchIdx: 0,
            totalFiles: files.length,
            savedSoFar: 0,
          });
          toast.info(
            batches.length > 1
              ? `Ready in ${batches.length} quick taps — save directly to Photos below.`
              : "Photos ready! Tap the button below to save to Photos."
          );
          return;
        }
      } else {
        shouldFallbackToZip = true;
      }
    } finally {
      setSavingGallery(false);
      setBulkProgress(null);
    }

    if (shouldFallbackToZip) {
      toast.info(
        "Downloading all photos as a single ZIP (browsers block multiple simultaneous saves)."
      );
      await handleDownloadZip();
    }
  };

  const handleTapReadyGalleryBatch = async () => {
    if (!readyGalleryBatches) return;
    const { batches, currentBatchIdx, totalFiles, savedSoFar } = readyGalleryBatches;
    const batch = batches[currentBatchIdx];
    if (!batch || batch.length === 0) {
      setReadyGalleryBatches(null);
      return;
    }

    const outcome = await shareGalleryFilesBatch(slug, batch);
    if (outcome === "shared") {
      const nextSaved = savedSoFar + batch.length;
      const nextIdx = currentBatchIdx + 1;
      if (nextIdx < batches.length) {
        setReadyGalleryBatches({
          batches,
          currentBatchIdx: nextIdx,
          totalFiles,
          savedSoFar: nextSaved,
        });
        toast.success(
          `Batch ${nextIdx} done! Tap again to save the remaining ${totalFiles - nextSaved} photo${totalFiles - nextSaved === 1 ? "" : "s"}.`
        );
      } else {
        setReadyGalleryBatches(null);
        toast.success(
          `All ${nextSaved} photo${nextSaved === 1 ? "" : "s"} sent to your share sheet!`
        );
      }
    } else if (outcome === "cancelled") {
      setReadyGalleryBatches(null);
    } else {
      setReadyGalleryBatches(null);
      toast.error(
        "Your browser blocked the Photos share sheet. Use Download ZIP for 1-click download."
      );
    }
  };

  const handleDownloadZip = async () => {
    if (selectedIds.size === 0 || downloadingZip || savingGallery) return;
    const startedAt = Date.now();
    const count = selectedIds.size;
    setDownloadingZip(true);
    setError("");
    setBulkProgress({ mode: "zip", done: 0, total: count, bytesLoaded: 0, startedAt });
    try {
      await downloadSelectedZip(slug, Array.from(selectedIds), (progress) => {
        setBulkProgress({ mode: "zip", ...progress, startedAt });
      });
      toast.success(`Downloaded ${count} photo${count === 1 ? "" : "s"} as ZIP.`);
    } catch (err: any) {
      const msg = err.message || "Could not build ZIP download.";
      setError(msg);
      toast.error(msg);
    } finally {
      setDownloadingZip(false);
      setBulkProgress(null);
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
      <div className="min-h-dvh flex items-center justify-center bg-drafting-grid px-5">
        <div className="rounded-[22px] border-[2.5px] border-ink bg-surface shadow-[5px_5px_0_#18181B] flex items-center gap-3 px-5 py-4 text-sm font-bold text-ink">
          <Loader2 className="h-5 w-5 animate-spin text-ink" />
          <span>Loading event...</span>
        </div>
      </div>
    );
  }

  if (notFound || !event) {
    return (
      <div className="min-h-dvh flex flex-col items-center justify-center bg-drafting-grid px-5 text-center">
        <div className="max-w-sm w-full overflow-hidden rounded-[24px] border-[2.5px] border-ink bg-surface shadow-[6px_6px_0_#18181B]">
          <div className="border-b-[2px] border-ink bg-[#FFE047] px-5 py-4">
            <BrandMark className="mx-auto h-12 w-12 rounded-xl shadow-brutal-sm" />
            <h1 className="mt-2.5 font-display text-2xl font-extrabold text-ink">Event not found</h1>
          </div>
          <div className="p-5 space-y-4">
            <p className="text-sm font-medium text-muted leading-relaxed">
              Check the link you received, or browse live BITSoM albums instead.
            </p>
            <Button onClick={() => onNavigate("/")} size="lg" className="w-full">
              <ArrowLeft className="h-4 w-4" />
              Back to events
            </Button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-dvh flex flex-col bg-drafting-grid pb-sticky-safe">
      {/* Centered youFinder Neo-Brutalist Top Bar matching HomePage */}
      <header className="relative z-20 mx-auto grid w-full max-w-[1400px] grid-cols-[1fr_auto_1fr] items-center gap-2 px-4 sm:px-6 lg:px-8 pt-safe pb-2.5">
        <div className="flex items-center justify-start">
          <button
            type="button"
            onClick={() => onNavigate("/")}
            className="inline-flex items-center gap-1.5 rounded-full border-[1.75px] border-ink bg-surface px-3 py-1.5 text-xs font-bold text-ink shadow-brutal-xs hover:bg-butter active:translate-x-[1px] active:translate-y-[1px]"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Events</span>
          </button>
        </div>

        <button
          type="button"
          onClick={() => onNavigate("/")}
          className="group inline-flex min-h-[44px] items-center gap-2 rounded-2xl border-[2px] border-ink bg-surface px-3 py-1.5 shadow-[3px_3px_0_#18181B] transition-transform hover:-translate-y-0.5 active:translate-y-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink"
        >
          <BrandMark className="h-8 w-8 sm:h-9 sm:w-9 shrink-0 rounded-lg" />
          <div className="text-left leading-none">
            <span className="block font-display text-base sm:text-lg font-extrabold tracking-tight text-ink">
              you<span className="text-[#2563EB]">Finder</span>
            </span>
            <span className="mt-0.5 block font-mono text-[8.5px] sm:text-[9.5px] font-bold uppercase tracking-[0.12em] text-muted">
              AI Photo Match
            </span>
          </div>
        </button>

        <div className="flex items-center justify-end">
          <span className="inline-flex items-center gap-1.5 rounded-full border-[1.75px] border-ink bg-mint px-2.5 sm:px-3 py-1 text-[11px] sm:text-xs font-extrabold tabular-nums text-ink shadow-brutal-xs">
            <span className="h-2 w-2 rounded-full bg-mint-ink animate-pulse" aria-hidden="true" />
            <span>{event.photo_count.toLocaleString()}</span>
            <span className="hidden sm:inline">photos</span>
          </span>
        </div>
      </header>

      <main className="mx-auto w-full max-w-[540px] lg:max-w-4xl flex-1 px-4 pt-1 space-y-4">
        {/* Top Phone-First Shell (Event Header + Banner + Search Card) */}
        <div className="mx-auto w-full max-w-[540px] space-y-4">
          {/* Framed Neo-Brutalist Event Card matching Pick Your Event */}
          <section className="overflow-hidden rounded-[24px] border-[2.5px] border-ink bg-surface shadow-[6px_6px_0_#18181B]">
            <div className="border-b-[2px] border-ink bg-[#FFE047] px-4 sm:px-5 py-3.5">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-full border-[1.5px] border-ink bg-[#121218] px-2.5 py-0.5 font-mono text-[10px] font-bold uppercase tracking-wider text-[#FFE047]">
                  <span className="h-1.5 w-1.5 rounded-full bg-[#34D399]" />
                  STEP 1 · FLASH A SELFIE
                </span>
                {event.event_date && (
                  <span className="inline-flex items-center gap-1 rounded-full border-[1.5px] border-ink bg-surface px-2.5 py-0.5 text-[11px] font-bold text-ink">
                    <Calendar className="h-3 w-3" />
                    {formatEventDate(event.event_date)}
                  </span>
                )}
              </div>
              <h1 className="mt-2 font-display text-xl sm:text-2xl font-extrabold tracking-tight text-ink leading-tight">
                {event.emoji ? `${event.emoji} ` : ""}
                {event.title}
              </h1>
              <p className="mt-0.5 text-xs font-semibold text-ink/75">
                {event.description || "Upload a quick selfie to pull every photo you're in."}
              </p>
              {event.folder_url && (
                <div className="mt-2.5">
                  <a
                    href={event.folder_url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 rounded-full border-[1.75px] border-ink bg-surface px-3.5 py-1.5 font-display text-xs font-extrabold text-ink shadow-[2px_2px_0_#18181B] transition hover:bg-paper active:translate-x-[1px] active:translate-y-[1px]"
                  >
                    <FolderOpen className="h-3.5 w-3.5 text-[#2563EB]" />
                    <span>Show All Photos</span>
                    <ExternalLink className="h-3 w-3 opacity-75" />
                  </a>
                </div>
              )}
            </div>

            <div className="aspect-[2.35/1] w-full overflow-hidden border-b-[2px] border-ink bg-cream">
              <img
                src={event.cover_url || "/brand/event-banner.webp"}
                alt={`${event.title} banner`}
                className="h-full w-full object-cover object-center"
              />
            </div>

            {/* Main Search Form Body */}
            <div className="p-4 sm:p-5 space-y-3.5">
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

            {/* Single concise beta notice */}
            {/* <div
              role="note"
              className="flex items-start gap-2 rounded-xl border-[1.25px] border-ink bg-paper px-3 py-2 text-[11px] font-medium leading-relaxed text-muted"
            >
              <ShieldCheck className="h-3.5 w-3.5 shrink-0 mt-0.5 text-ink" />
              <span>
                <strong className="text-ink">Beta notice:</strong> Search selfies are temporarily
                logged by the organizer to verify match accuracy.
              </span>
            </div> */}
            </div>
          </section>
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
              <div className="mx-auto max-w-[540px] flex items-center justify-between gap-3 rounded-2xl border-[2px] border-ink bg-peach px-4 py-3 shadow-[4px_4px_0_#18181B]">
                <p className="text-xs font-semibold text-ink">
                  Sign in with your <span className="font-bold">@bitsom.edu.in</span> Microsoft account to open full-res shots.
                </p>
                <a
                  href={ssoFallbackUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex shrink-0 items-center gap-1 rounded-full border-[1.5px] border-ink bg-surface px-3 py-1.5 text-xs font-bold text-ink shadow-brutal-xs hover:bg-butter"
                >
                  <ExternalLink className="h-3 w-3" />
                  Open
                </a>
              </div>
            )}

            {/* Header & Quick Actions */}
            <div className="overflow-hidden rounded-[22px] border-[2.5px] border-ink bg-surface shadow-[5px_5px_0_#18181B]">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b-[1.5px] border-ink bg-[#FFE047]/70 px-4 py-3">
                <div>
                  <h2 className="font-display text-xl font-extrabold text-ink">
                    {matches.length === 0
                      ? "No matches yet"
                      : `${matches.length} photo${matches.length === 1 ? "" : "s"} found`}
                  </h2>
                  <p className="text-xs font-semibold text-ink/75">
                    {matches.length === 0
                      ? "Try Broad sensitivity or add another selfie angle."
                      : "Tap to preview · ✓ to select"}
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
                <div className="flex flex-wrap items-center gap-1.5 px-4 py-2.5 bg-surface">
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

        <div className="pt-4 pb-2">
          <ShareFooter eventTitle={event.title} />
        </div>
      </main>

      {/* 2-Button Sticky Bottom Action Bar: Save to Gallery (No ZIP) + Download ZIP + Live ETA Progress */}
      {matches.length > 0 && (
        <div className="fixed inset-x-0 bottom-0 z-30 border-t-[2px] border-ink bg-paper/95 backdrop-blur-sm pb-[max(0.75rem,env(safe-area-inset-bottom))]">
          <div className="mx-auto flex max-w-[520px] lg:max-w-4xl items-center justify-between gap-2.5 px-4 pt-3">
            {bulkProgress ? (
              (() => {
                const elapsedSec = Math.max(0.5, (bulkNow - bulkProgress.startedAt) / 1000);
                let percent = 0;
                let etaText = "";
                let statusLabel = "";

                if (bulkProgress.mode === "gallery") {
                  percent = bulkProgress.total > 0
                    ? Math.round((bulkProgress.done / bulkProgress.total) * 100)
                    : 0;
                  statusLabel = `Preparing ${bulkProgress.done}/${bulkProgress.total} photo${bulkProgress.total === 1 ? "" : "s"}`;
                  if (bulkProgress.done > 0 && bulkProgress.done < bulkProgress.total) {
                    const secPerPhoto = elapsedSec / bulkProgress.done;
                    etaText = formatEta((bulkProgress.total - bulkProgress.done) * secPerPhoto);
                  } else if (bulkProgress.done === 0) {
                    etaText = formatEta(Math.max(2, bulkProgress.total * 2.2 - elapsedSec));
                  } else {
                    etaText = "Finishing...";
                  }
                } else {
                  const estTotalBytes = Math.max(
                    bulkProgress.bytesLoaded * 1.15,
                    bulkProgress.total * 9 * 1024 * 1024
                  );
                  const hasRealThroughput =
                    bulkProgress.bytesLoaded >= 512 * 1024 && elapsedSec >= 1.5;
                  if (hasRealThroughput) {
                    const bytesPerSec = bulkProgress.bytesLoaded / elapsedSec;
                    percent = Math.min(
                      95,
                      Math.max(4, Math.round((bulkProgress.bytesLoaded / estTotalBytes) * 100))
                    );
                    if (bytesPerSec >= 50 * 1024) {
                      const remSec = Math.max(
                        1,
                        (estTotalBytes - bulkProgress.bytesLoaded) / bytesPerSec
                      );
                      etaText = remSec > 3600 ? "Estimating..." : formatEta(remSec);
                    } else {
                      etaText = "Estimating...";
                    }
                  } else {
                    percent = 0;
                    etaText = "Starting...";
                  }
                  statusLabel = `Packing ${bulkProgress.total} photo${bulkProgress.total === 1 ? "" : "s"} into ZIP`;
                }

                return (
                  <div className="w-full rounded-2xl border-[2px] border-ink bg-surface px-3.5 py-2.5 shadow-[3px_3px_0_#18181B] space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <Loader2 className="h-4 w-4 shrink-0 animate-spin text-ink" />
                        <span className="truncate text-xs sm:text-sm font-extrabold text-ink">
                          {statusLabel}
                        </span>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        {bulkProgress.bytesLoaded > 0 && (
                          <span className="font-mono text-[11px] font-bold text-muted tabular-nums">
                            {formatLoadedSize(bulkProgress.bytesLoaded)}
                          </span>
                        )}
                        <span className="rounded-full border-[1.5px] border-ink bg-[#FFE047] px-2.5 py-0.5 font-mono text-[11px] font-extrabold text-ink tabular-nums">
                          {etaText}
                        </span>
                      </div>
                    </div>
                    <div className="h-2.5 w-full overflow-hidden rounded-full border-[1.5px] border-ink bg-paper">
                      {percent > 0 ? (
                        <div
                          className="h-full bg-[#2563EB] transition-all duration-300"
                          style={{ width: `${percent}%` }}
                        />
                      ) : (
                        <div className="h-full w-full brutal-stripes" />
                      )}
                    </div>
                  </div>
                );
              })()
            ) : readyGalleryBatches ? (
              (() => {
                const { batches, currentBatchIdx, totalFiles, savedSoFar } = readyGalleryBatches;
                const batch = batches[currentBatchIdx] || [];
                const rangeStart = savedSoFar + 1;
                const rangeEnd = savedSoFar + batch.length;
                const label =
                  batches.length > 1
                    ? `Tap to Save ${batch.length} Photos (${rangeStart}–${rangeEnd} of ${totalFiles})`
                    : `Tap to Save ${batch.length} Photo${batch.length === 1 ? "" : "s"} to Photos`;
                return (
                  <div className="flex w-full items-center gap-2">
                    <Button
                      type="button"
                      size="lg"
                      onClick={handleTapReadyGalleryBatch}
                      className="flex-1 px-3 text-sm bg-mint text-mint-ink hover:bg-mint/90"
                    >
                      <Images className="h-4 w-4 shrink-0" />
                      <span className="truncate">{label}</span>
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      size="lg"
                      onClick={() => setReadyGalleryBatches(null)}
                      className="shrink-0 px-3.5 text-sm"
                    >
                      Cancel
                    </Button>
                  </div>
                );
              })()
            ) : selectedIds.size > 0 ? (
              <div className="flex w-full items-center gap-2">
                <Button
                  type="button"
                  size="lg"
                  onClick={() => {
                    if (selectedIds.size === 1) {
                      const only = matches.find((m) => selectedIds.has(m.photo_id));
                      if (only) void handleQuickDownloadSingle(only);
                    } else {
                      void handleDownloadZip();
                    }
                  }}
                  disabled={downloadingZip || savingGallery}
                  className="flex-1 px-3 text-sm"
                >
                  <Download className="h-4 w-4 shrink-0" />
                  <span className="truncate">
                    {selectedIds.size === 1
                      ? "Download Photo (1)"
                      : `Download ZIP (${selectedIds.size})`}
                  </span>
                </Button>

                <Button
                  type="button"
                  variant="soft"
                  size="lg"
                  onClick={handleSaveToGallery}
                  disabled={savingGallery || downloadingZip}
                  className="shrink-0 px-3.5 text-sm"
                >
                  <Images className="h-4 w-4 shrink-0" />
                  <span>Save to Photos</span>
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
