import React, { useEffect, useRef } from "react";
import { Camera, ImagePlus, Plus, X } from "lucide-react";
import { AnimatePresence, motion } from "framer-motion";
import { toast } from "sonner";
import { Button } from "./ui/button";
import { cn } from "../lib/utils";

export interface SelfieItem {
  id: string;
  file: File;
  previewUrl: string;
}

interface SelfieUploaderProps {
  items: SelfieItem[];
  maxSelfies?: number;
  disabled?: boolean;
  onAddFiles: (files: File[]) => void;
  onRemove: (id: string) => void;
  openPickerRef?: React.MutableRefObject<(() => void) | null>;
}

const MAX_FILE_SIZE_BYTES = 15 * 1024 * 1024;
const IMAGE_EXT_REGEX = /\.(jpe?g|png|webp|heic|heif|bmp|avif)$/i;

function validateFiles(fileList: File[], remainingSlots: number): File[] {
  const valid: File[] = [];
  for (const file of fileList) {
    const isImage =
      file.type.startsWith("image/") || (file.type === "" && IMAGE_EXT_REGEX.test(file.name));
    if (!isImage) {
      toast.error(`"${file.name}" isn't a supported photo. Please pick a JPG, PNG, or HEIC image.`);
      continue;
    }
    if (file.size === 0) {
      toast.error(`"${file.name}" appears to be empty.`);
      continue;
    }
    if (file.size > MAX_FILE_SIZE_BYTES) {
      toast.error(`"${file.name}" is larger than 15 MB. Please choose a smaller photo.`);
      continue;
    }
    valid.push(file);
  }
  if (valid.length > remainingSlots) {
    toast.info(`You can add up to ${remainingSlots} more selfie${remainingSlots === 1 ? "" : "s"}.`);
    return valid.slice(0, remainingSlots);
  }
  return valid;
}

const SLOT_LABELS = ["Front view", "Another angle", "Smiling / glasses"];

export const SelfieUploader: React.FC<SelfieUploaderProps> = ({
  items,
  maxSelfies = 3,
  disabled = false,
  onAddFiles,
  onRemove,
  openPickerRef,
}) => {
  const cameraInputRef = useRef<HTMLInputElement | null>(null);
  const libraryInputRef = useRef<HTMLInputElement | null>(null);

  const remaining = Math.max(0, maxSelfies - items.length);
  const isFull = remaining === 0;

  useEffect(() => {
    if (openPickerRef) {
      openPickerRef.current = () => {
        if (remaining > 0 && !disabled) {
          libraryInputRef.current?.click();
        }
      };
    }
  }, [openPickerRef, remaining, disabled]);

  const handleSelected = (files: FileList | null) => {
    if (!files || files.length === 0) return;
    const accepted = validateFiles(Array.from(files), remaining);
    if (accepted.length > 0) {
      onAddFiles(accepted);
    }
  };

  return (
    <div className="space-y-4">
      <input
        ref={cameraInputRef}
        id="selfie-camera-input"
        type="file"
        accept="image/*"
        capture="user"
        className="sr-only"
        aria-label="Take a selfie with camera"
        onChange={(e) => {
          handleSelected(e.target.files);
          e.currentTarget.value = "";
        }}
      />
      <input
        ref={libraryInputRef}
        id="selfie-library-input"
        type="file"
        accept="image/*"
        multiple={remaining > 1}
        className="sr-only"
        aria-label="Choose selfie photos from library"
        onChange={(e) => {
          handleSelected(e.target.files);
          e.currentTarget.value = "";
        }}
      />

      {/* Header row */}
      <div className="flex items-baseline justify-between gap-2">
        <div>
          <h2 className="text-sm font-semibold text-ink">
            Your selfies
          </h2>
          <p className="mt-0.5 text-xs text-muted">
            Good lighting · Clear face · Add 2–3 angles for better matches
          </p>
        </div>
        <span className="shrink-0 text-xs font-medium tabular-nums text-muted">
          {items.length} of {maxSelfies}
        </span>
      </div>

      {/* 1–3 Selfie Slot Grid */}
      <div className="grid grid-cols-3 gap-2.5 sm:gap-3 sm:max-w-md">
        {Array.from({ length: maxSelfies }).map((_, idx) => {
          const item = items[idx];
          const isNextSlot = idx === items.length;
          return (
            <div key={idx} className="relative aspect-[4/5]">
              <AnimatePresence mode="popLayout" initial={false}>
                {item ? (
                  <motion.div
                    key={item.id}
                    initial={{ opacity: 0, scale: 0.94 }}
                    animate={{ opacity: 1, scale: 1 }}
                    exit={{ opacity: 0, scale: 0.92 }}
                    transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
                    className="group relative h-full w-full overflow-hidden rounded-2xl border border-stoneborder bg-secondary shadow-sm"
                  >
                    <img
                      src={item.previewUrl}
                      alt={`Uploaded selfie ${idx + 1}`}
                      className="h-full w-full object-cover object-[50%_20%]"
                    />
                    <span className="pointer-events-none absolute bottom-2 left-2 rounded-full bg-ink/65 px-2 py-0.5 text-[11px] font-medium text-white backdrop-blur-sm">
                      #{idx + 1}
                    </span>
                    <button
                      type="button"
                      disabled={disabled}
                      onClick={() => onRemove(item.id)}
                      aria-label={`Remove selfie ${idx + 1}`}
                      className="absolute right-1 top-1 flex h-11 w-11 items-start justify-end p-1.5 focus-visible:outline-none disabled:opacity-50"
                    >
                      <span className="flex h-7 w-7 items-center justify-center rounded-full bg-ink/75 text-white shadow-sm backdrop-blur-sm transition hover:bg-danger">
                        <X className="h-3.5 w-3.5" />
                      </span>
                    </button>
                  </motion.div>
                ) : (
                  <motion.button
                    key={`empty-${idx}`}
                    type="button"
                    disabled={disabled || isFull}
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    transition={{ duration: 0.15 }}
                    onClick={() => libraryInputRef.current?.click()}
                    aria-label={`Add selfie ${idx + 1}`}
                    className={cn(
                      "flex h-full w-full flex-col items-center justify-center gap-1.5 rounded-2xl border border-dashed px-2 text-center transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                      isNextSlot
                        ? "border-accent/55 bg-accent-soft/45 text-accent hover:bg-accent-soft/80"
                        : "border-stoneborder bg-paper/70 text-muted hover:border-ink/25 hover:bg-secondary/50",
                      disabled && "opacity-50 cursor-not-allowed"
                    )}
                  >
                    <span
                      className={cn(
                        "flex h-9 w-9 items-center justify-center rounded-full transition-colors",
                        isNextSlot ? "bg-surface text-accent shadow-sm" : "bg-secondary/80 text-muted"
                      )}
                    >
                      <Plus className="h-4 w-4" />
                    </span>
                    <span className="text-[11px] font-semibold leading-tight">
                      {idx === 0 ? "Add selfie" : "Optional"}
                    </span>
                    <span className="hidden sm:block text-[11px] leading-tight text-muted">
                      {SLOT_LABELS[idx] || "Extra angle"}
                    </span>
                  </motion.button>
                )}
              </AnimatePresence>
            </div>
          );
        })}
      </div>

      {/* Action buttons */}
      <div className="grid grid-cols-2 gap-2.5 sm:max-w-md">
        <Button
          type="button"
          variant={items.length === 0 ? "soft" : "outline"}
          size="lg"
          disabled={disabled || isFull}
          onClick={() => cameraInputRef.current?.click()}
          className="w-full px-3 sm:px-5 text-sm"
        >
          <Camera className="h-4 w-4 shrink-0" />
          <span>{items.length === 0 ? "Take Selfie" : "Camera"}</span>
        </Button>
        <Button
          type="button"
          variant="outline"
          size="lg"
          disabled={disabled || isFull}
          onClick={() => libraryInputRef.current?.click()}
          className="w-full px-3 sm:px-5 text-sm"
        >
          <ImagePlus className="h-4 w-4 shrink-0 text-accent" />
          <span>{items.length === 0 ? "Choose Photo" : isFull ? "All 3 Added" : "Add Photo"}</span>
        </Button>
      </div>
    </div>
  );
};
