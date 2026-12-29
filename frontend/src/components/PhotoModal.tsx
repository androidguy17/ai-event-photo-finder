import React, { useEffect, useMemo, useRef, useState } from "react";
import Lightbox from "yet-another-react-lightbox";
import Counter from "yet-another-react-lightbox/plugins/counter";
import Zoom from "yet-another-react-lightbox/plugins/zoom";
import "yet-another-react-lightbox/styles.css";
import "yet-another-react-lightbox/plugins/counter.css";
import { Check, Download, Loader2, Sparkles } from "lucide-react";
import { toast } from "sonner";
import {
  downloadSingleFullRes,
  getFullResPhotoUrl,
  SsoRequiredError,
  type PhotoMatch,
} from "../api";
import { formatMatchPercent } from "../lib/utils";

interface PhotoModalProps {
  eventSlug: string;
  photos: PhotoMatch[];
  index: number | null;
  selectedIds: Set<number>;
  onClose: () => void;
  onIndexChange: (index: number) => void;
  onToggleSelect: (photoId: number) => void;
}

type HdState = "idle" | "loading" | "ready" | "fallback";

export const PhotoModal: React.FC<PhotoModalProps> = ({
  eventSlug,
  photos,
  index,
  selectedIds,
  onClose,
  onIndexChange,
  onToggleSelect,
}) => {
  const [downloading, setDownloading] = useState(false);
  const [hdUrls, setHdUrls] = useState<Record<number, string>>({});
  const [hdStates, setHdStates] = useState<Record<number, HdState>>({});
  const hdUrlsRef = useRef<Record<number, string>>({});

  const isOpen = index !== null && index >= 0 && index < photos.length;
  const activePhoto = isOpen && index !== null ? photos[index] : null;
  const activeSelected = activePhoto ? selectedIds.has(activePhoto.photo_id) : false;

  // Revoke any cached full-res object URLs on unmount
  useEffect(() => {
    return () => {
      Object.values(hdUrlsRef.current).forEach((url) => URL.revokeObjectURL(url));
      hdUrlsRef.current = {};
    };
  }, []);

  // Progressively load full-res HD original for the active slide (thumbnail displays instantly)
  useEffect(() => {
    if (!isOpen || !activePhoto) return;
    const pid = activePhoto.photo_id;
    if (hdUrlsRef.current[pid]) return;

    const controller = new AbortController();
    setHdStates((prev) => ({ ...prev, [pid]: "loading" }));

    (async () => {
      try {
        const resp = await fetch(getFullResPhotoUrl(eventSlug, pid, true), {
          signal: controller.signal,
        });
        if (!resp.ok) {
          setHdStates((prev) => ({ ...prev, [pid]: "fallback" }));
          return;
        }
        const blob = await resp.blob();
        if (controller.signal.aborted || !blob.size || !blob.type.startsWith("image/")) {
          if (!controller.signal.aborted) {
            setHdStates((prev) => ({ ...prev, [pid]: "fallback" }));
          }
          return;
        }
        const objectUrl = URL.createObjectURL(blob);
        hdUrlsRef.current[pid] = objectUrl;
        setHdUrls((prev) => ({ ...prev, [pid]: objectUrl }));
        setHdStates((prev) => ({ ...prev, [pid]: "ready" }));
      } catch (err: any) {
        if (err?.name !== "AbortError") {
          setHdStates((prev) => ({ ...prev, [pid]: "fallback" }));
        }
      }
    })();

    return () => controller.abort();
  }, [isOpen, activePhoto?.photo_id, eventSlug]);

  const slides = useMemo(
    () =>
      photos.map((photo) => ({
        src: hdUrls[photo.photo_id] || photo.thumbnail_url,
        alt: photo.filename,
        width: photo.width > 0 ? photo.width : undefined,
        height: photo.height > 0 ? photo.height : undefined,
        photoId: photo.photo_id,
      })),
    [photos, hdUrls]
  );

  const handleDownload = async () => {
    if (!activePhoto || downloading) return;
    setDownloading(true);
    const toastId = toast.loading(`Downloading full-res ${activePhoto.filename}...`);
    try {
      await downloadSingleFullRes(eventSlug, activePhoto);
      toast.success(`Downloaded ${activePhoto.filename}`, { id: toastId });
    } catch (err: any) {
      if (err instanceof SsoRequiredError) {
        toast.error("Microsoft sign-in required for this photo.", {
          id: toastId,
          action: err.openUrl
            ? {
                label: "Open in SharePoint",
                onClick: () => window.open(err.openUrl, "_blank", "noopener,noreferrer"),
              }
            : undefined,
        });
      } else {
        toast.error(err.message || "Could not download photo right now.", { id: toastId });
      }
    } finally {
      setDownloading(false);
    }
  };

  return (
    <Lightbox
      open={isOpen}
      close={onClose}
      index={index ?? 0}
      slides={slides}
      plugins={[Zoom, Counter]}
      on={{
        view: ({ index: nextIndex }) => onIndexChange(nextIndex),
      }}
      carousel={{ finite: false, padding: 12 }}
      animation={{ fade: 200, swipe: 260 }}
      controller={{ closeOnBackdropClick: true }}
      zoom={{ maxZoomPixelRatio: 4, doubleClickMaxStops: 2 }}
      counter={{ container: { style: { top: "max(0.9rem, env(safe-area-inset-top))" } } }}
      toolbar={{
        buttons: [
          activePhoto ? (
            <button
              key="select-toggle"
              type="button"
              onClick={() => onToggleSelect(activePhoto.photo_id)}
              aria-pressed={activeSelected}
              aria-label={activeSelected ? "Deselect photo" : "Select photo"}
              className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-full border-[1.25px] border-ink px-3.5 py-1.5 text-xs font-bold transition focus-visible:outline-none ${
                activeSelected
                  ? "bg-mint text-mint-ink"
                  : "bg-surface/95 text-ink hover:bg-lavender"
              }`}
            >
              <Check className="h-3.5 w-3.5 shrink-0 stroke-[2.75]" />
              <span>{activeSelected ? "Picked" : "Pick"}</span>
            </button>
          ) : null,
          activePhoto ? (
            <button
              key="download-full"
              type="button"
              onClick={handleDownload}
              disabled={downloading}
              aria-label="Download full resolution photo"
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-full border-[1.25px] border-ink bg-butter px-3.5 py-1.5 text-xs font-bold text-ink transition hover:bg-butter-hover disabled:opacity-70"
            >
              {downloading ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Download className="h-3.5 w-3.5" />
              )}
              <span>{downloading ? "Downloading..." : "Download"}</span>
            </button>
          ) : null,
          "zoom",
          "close",
        ],
      }}
      render={{
        slideFooter: ({ slide }) => {
          const slidePhotoId = (slide as { photoId?: number }).photoId;
          const matched = photos.find((p) => p.photo_id === slidePhotoId);
          if (!matched) return null;
          const state = hdStates[matched.photo_id] || "idle";
          const isLoadingActive = activePhoto?.photo_id === matched.photo_id && state === "loading";
          return (
            <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/85 via-black/45 to-transparent px-4 pt-10 pb-[max(1rem,env(safe-area-inset-bottom))]">
              <div className="mx-auto max-w-3xl space-y-2 text-white">
                {isLoadingActive && (
                  <div
                    role="status"
                    aria-live="polite"
                    className="flex flex-col gap-1.5 rounded-xl border border-white/20 bg-[#18181F]/90 px-3 py-2 backdrop-blur-sm"
                  >
                    <div className="flex items-center justify-between gap-2 text-[11px] font-bold">
                      <span className="inline-flex items-center gap-1.5 text-white">
                        <Loader2 className="h-3.5 w-3.5 animate-spin text-[#FFE047]" />
                        <span>Loading Full HD…</span>
                      </span>
                      <span className="text-white/70 tabular-nums">
                        {matched.width > 0 && matched.height > 0
                          ? `Fetching ${matched.width}×${matched.height} original`
                          : "Fetching original"}
                      </span>
                    </div>
                    <div className="h-1.5 w-full overflow-hidden rounded-full border border-white/20 bg-white/10">
                      <div className="h-full w-full brutal-stripes" />
                    </div>
                  </div>
                )}
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <p className="truncate text-sm font-bold">{matched.filename}</p>
                      {state === "ready" && (
                        <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-ink bg-mint px-2 py-0.5 text-[10px] font-extrabold text-mint-ink">
                          <Sparkles className="h-2.5 w-2.5" />
                          FULL HD
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-white/80">
                      {matched.face_count > 1 ? `${matched.face_count} people · ` : ""}
                      {matched.width > 0 && matched.height > 0
                        ? `${matched.width}×${matched.height}`
                        : "Event photo"}
                    </p>
                  </div>
                  <span className="rounded-full border border-ink bg-butter px-3 py-1 text-xs font-bold tabular-nums text-ink">
                    {formatMatchPercent(matched.score)}% match
                  </span>
                </div>
              </div>
            </div>
          );
        },
      }}
    />
  );
};
