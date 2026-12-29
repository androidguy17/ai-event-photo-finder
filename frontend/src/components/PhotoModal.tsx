import React, { useState } from "react";
import Lightbox from "yet-another-react-lightbox";
import Counter from "yet-another-react-lightbox/plugins/counter";
import Zoom from "yet-another-react-lightbox/plugins/zoom";
import "yet-another-react-lightbox/styles.css";
import "yet-another-react-lightbox/plugins/counter.css";
import { Check, Download, ExternalLink, Images, Loader2 } from "lucide-react";
import { toast } from "sonner";
import {
  downloadSingleFullRes,
  savePhotosToGallery,
  SsoRequiredError,
  trackEventAction,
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

export const PhotoModal: React.FC<PhotoModalProps> = ({
  eventSlug,
  photos,
  index,
  selectedIds,
  onClose,
  onIndexChange,
  onToggleSelect,
}) => {
  const [busyAction, setBusyAction] = useState<"download" | "save" | null>(null);
  const isOpen = index !== null && index >= 0 && index < photos.length;
  const activePhoto = isOpen && index !== null ? photos[index] : null;
  const activeSelected = activePhoto ? selectedIds.has(activePhoto.photo_id) : false;

  const slides = React.useMemo(
    () =>
      photos.map((photo) => ({
        src: photo.thumbnail_url,
        alt: photo.filename,
        width: photo.width > 0 ? photo.width : undefined,
        height: photo.height > 0 ? photo.height : undefined,
      })),
    [photos]
  );

  const handleFullDownload = async () => {
    if (!activePhoto || busyAction) return;
    setBusyAction("download");
    const toastId = toast.loading(`Downloading ${activePhoto.filename}...`);
    try {
      await downloadSingleFullRes(eventSlug, activePhoto);
      toast.success(`Downloaded ${activePhoto.filename}`, { id: toastId });
    } catch (err: any) {
      if (err instanceof SsoRequiredError) {
        toast.error("Microsoft sign-in required. Tap Original to view or save.", {
          id: toastId,
          action: err.openUrl
            ? {
                label: "Open",
                onClick: () => window.open(err.openUrl, "_blank", "noopener,noreferrer"),
              }
            : undefined,
        });
      } else {
        toast.error(err.message || "Could not download full-res photo.", { id: toastId });
      }
    } finally {
      setBusyAction(null);
    }
  };

  const handleSaveSingle = async () => {
    if (!activePhoto || busyAction) return;
    setBusyAction("save");
    try {
      const res = await savePhotosToGallery(eventSlug, [activePhoto]);
      if (res.cancelled) return;
      if (res.savedCount > 0) {
        toast.success(
          res.method === "share" ? "Opened share sheet — tap Save Image!" : `Saved ${activePhoto.filename}`
        );
      } else if (res.ssoFallbackPhotos.length > 0 && activePhoto.open_url) {
        toast.error("Microsoft sign-in required. Tap Original to save from SharePoint.", {
          action: {
            label: "Open",
            onClick: () => window.open(activePhoto.open_url, "_blank", "noopener,noreferrer"),
          },
        });
      } else {
        toast.error("Could not save photo right now.");
      }
    } finally {
      setBusyAction(null);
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
      zoom={{ maxZoomPixelRatio: 3, doubleClickMaxStops: 2 }}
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
              className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-full border-[1.25px] border-ink px-3 py-1.5 text-xs font-bold transition focus-visible:outline-none ${
                activeSelected
                  ? "bg-mint text-mint-ink"
                  : "bg-surface/95 text-ink hover:bg-lavender"
              }`}
            >
              <Check className="h-3.5 w-3.5 shrink-0 stroke-[2.75]" />
              <span className="hidden sm:inline">{activeSelected ? "Picked" : "Pick"}</span>
            </button>
          ) : null,
          activePhoto ? (
            <button
              key="save-gallery"
              type="button"
              onClick={handleSaveSingle}
              disabled={busyAction !== null}
              aria-label="Save photo to gallery"
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-full border-[1.25px] border-ink bg-butter px-3 py-1.5 text-xs font-bold text-ink transition hover:bg-butter-hover disabled:opacity-60"
            >
              {busyAction === "save" ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Images className="h-3.5 w-3.5" />
              )}
              <span className="hidden sm:inline">Save</span>
            </button>
          ) : null,
          activePhoto ? (
            <button
              key="download-full"
              type="button"
              onClick={handleFullDownload}
              disabled={busyAction !== null}
              aria-label="Download full resolution photo"
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-full border-[1.25px] border-ink bg-lavender px-3 py-1.5 text-xs font-bold text-ink transition hover:bg-lavender-strong disabled:opacity-60"
            >
              {busyAction === "download" ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Download className="h-3.5 w-3.5" />
              )}
              <span className="hidden sm:inline">Full-Res</span>
            </button>
          ) : null,
          activePhoto?.open_url ? (
            <a
              key="open-original"
              href={activePhoto.open_url}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() =>
                trackEventAction(eventSlug, {
                  event_type: "open_original",
                  photo_id: activePhoto.photo_id,
                })
              }
              aria-label="Open original photo"
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-full border-[1.25px] border-ink bg-surface/95 px-3 py-1.5 text-xs font-bold text-ink transition hover:bg-peach"
            >
              <ExternalLink className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Original</span>
            </a>
          ) : null,
          "zoom",
          "close",
        ],
      }}
      render={{
        slideFooter: ({ slide }) => {
          const matched = photos.find((p) => p.thumbnail_url === slide.src);
          if (!matched) return null;
          return (
            <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/85 via-black/45 to-transparent px-4 pt-10 pb-[max(1rem,env(safe-area-inset-bottom))]">
              <div className="mx-auto flex max-w-3xl flex-wrap items-center justify-between gap-2 text-white">
                <div className="min-w-0">
                  <p className="truncate text-sm font-bold">{matched.filename}</p>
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
          );
        },
      }}
    />
  );
};
