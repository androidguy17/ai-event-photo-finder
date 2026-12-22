import React, { useEffect } from "react";
import { Check, ExternalLink, X } from "lucide-react";
import type { PhotoMatch } from "../api";

interface PhotoModalProps {
  photo: PhotoMatch | null;
  selected: boolean;
  onClose: () => void;
  onToggleSelect: (photoId: number) => void;
}

export const PhotoModal: React.FC<PhotoModalProps> = ({
  photo,
  selected,
  onClose,
  onToggleSelect,
}) => {
  useEffect(() => {
    if (!photo) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [photo, onClose]);

  if (!photo) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-ink/75 p-4 backdrop-blur-sm animate-fade-in"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={`Preview ${photo.filename}`}
    >
      <div
        className="w-full max-w-lg overflow-hidden rounded-2xl bg-surface shadow-modal border border-stoneborder"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="relative bg-ink/5">
          <img
            src={photo.thumbnail_url}
            alt={photo.filename}
            className="max-h-[65vh] w-full object-contain bg-neutral-900"
          />
          <button
            type="button"
            onClick={onClose}
            aria-label="Close preview"
            className="absolute right-3 top-3 flex h-9 w-9 items-center justify-center rounded-full bg-surface/90 text-ink shadow hover:bg-surface"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="p-4 space-y-3">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold text-ink">{photo.filename}</p>
              <p className="text-xs text-muted">
                Similarity {(photo.score * 100).toFixed(0)}%
                {photo.width > 0 && photo.height > 0
                  ? ` · ${photo.width}×${photo.height}px`
                  : ""}
                {photo.face_count > 1 ? ` · ${photo.face_count} people` : ""}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => onToggleSelect(photo.photo_id)}
              className={`flex-1 inline-flex items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold transition ${
                selected
                  ? "bg-accent text-white hover:bg-accent-hover"
                  : "border border-stoneborder bg-paper text-ink hover:border-ink/30"
              }`}
            >
              <Check className="h-4 w-4" />
              {selected ? "Selected for download" : "Select photo"}
            </button>

            {photo.open_url && (
              <a
                href={photo.open_url}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-stoneborder bg-surface px-4 py-2.5 text-sm font-medium text-ink hover:bg-paper"
              >
                <ExternalLink className="h-4 w-4" />
                Open original
              </a>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
