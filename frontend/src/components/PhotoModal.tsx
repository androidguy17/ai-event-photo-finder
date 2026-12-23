import React from "react";
import Lightbox from "yet-another-react-lightbox";
import Counter from "yet-another-react-lightbox/plugins/counter";
import Zoom from "yet-another-react-lightbox/plugins/zoom";
import "yet-another-react-lightbox/styles.css";
import "yet-another-react-lightbox/plugins/counter.css";
import { Check, ExternalLink } from "lucide-react";
import type { PhotoMatch } from "../api";
import { formatMatchPercent } from "../lib/utils";

interface PhotoModalProps {
  photos: PhotoMatch[];
  index: number | null;
  selectedIds: Set<number>;
  onClose: () => void;
  onIndexChange: (index: number) => void;
  onToggleSelect: (photoId: number) => void;
}

export const PhotoModal: React.FC<PhotoModalProps> = ({
  photos,
  index,
  selectedIds,
  onClose,
  onIndexChange,
  onToggleSelect,
}) => {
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
      animation={{ fade: 220, swipe: 280 }}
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
              className={`inline-flex min-h-[44px] items-center gap-1.5 rounded-full px-3 sm:px-3.5 py-2 text-xs font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white ${
                activeSelected
                  ? "bg-accent text-white hover:bg-accent-hover"
                  : "bg-white/15 text-white hover:bg-white/25 backdrop-blur-sm"
              }`}
            >
              <Check className="h-4 w-4 shrink-0" />
              <span className="hidden sm:inline">{activeSelected ? "Selected" : "Select"}</span>
            </button>
          ) : null,
          activePhoto?.open_url ? (
            <a
              key="open-original"
              href={activePhoto.open_url}
              target="_blank"
              rel="noopener noreferrer"
              aria-label="Open original photo"
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full bg-white/15 px-3.5 py-2 text-xs font-semibold text-white backdrop-blur-sm transition hover:bg-white/25 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
            >
              <ExternalLink className="h-4 w-4" />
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
            <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/80 via-black/45 to-transparent px-4 pt-10 pb-[max(1rem,env(safe-area-inset-bottom))]">
              <div className="mx-auto flex max-w-3xl flex-wrap items-center justify-between gap-2 text-white">
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium">{matched.filename}</p>
                  <p className="text-xs text-white/75">
                    {matched.face_count > 1 ? `${matched.face_count} people · ` : ""}
                    {matched.width > 0 && matched.height > 0
                      ? `${matched.width}×${matched.height}`
                      : "Event photo"}
                  </p>
                </div>
                <span className="rounded-full bg-white/20 px-3 py-1 text-xs font-semibold tabular-nums backdrop-blur-sm">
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
