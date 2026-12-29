import React, { useEffect, useRef, useState } from "react";
import { Camera, CheckCircle2, ImagePlus, Loader2, Plus, X } from "lucide-react";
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
  scanning?: boolean;
  onAddFiles: (files: File[]) => void;
  onRemove: (id: string) => void;
  openPickerRef?: React.MutableRefObject<(() => void) | null>;
}

const MAX_FILE_SIZE_BYTES = 15 * 1024 * 1024;
const IMAGE_EXT_REGEX = /\.(jpe?g|png|webp|heic|heif|bmp|avif)$/i;
const HEIC_EXT_REGEX = /\.(heic|heif)$/i;
const ACCEPTED_SELFIE_TYPES = "image/*,.heic,.heif,image/heic,image/heif";

function validateFiles(fileList: File[], remainingSlots: number): File[] {
  const valid: File[] = [];
  for (const file of fileList) {
    const isImage =
      file.type.startsWith("image/") || IMAGE_EXT_REGEX.test(file.name);
    if (!isImage) {
      toast.error(`"${file.name}" isn't a supported photo. Pick a JPG, PNG, or HEIC image.`);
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

export const SelfieUploader: React.FC<SelfieUploaderProps> = ({
  items,
  maxSelfies = 3,
  disabled = false,
  scanning = false,
  onAddFiles,
  onRemove,
  openPickerRef,
}) => {
  const cameraInputRef = useRef<HTMLInputElement | null>(null);
  const libraryInputRef = useRef<HTMLInputElement | null>(null);
  const [unrenderableIds, setUnrenderableIds] = useState<Record<string, boolean>>({});
  const [convertedUrls, setConvertedUrls] = useState<Record<string, string>>({});
  const [convertingIds, setConvertingIds] = useState<Record<string, boolean>>({});
  const convertedUrlsRef = useRef<Record<string, string>>({});
  const requestedIdsRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    return () => {
      Object.values(convertedUrlsRef.current).forEach((u) => URL.revokeObjectURL(u));
      convertedUrlsRef.current = {};
    };
  }, []);

  const requestServerPreview = async (item: SelfieItem) => {
    if (requestedIdsRef.current.has(item.id)) return;
    requestedIdsRef.current.add(item.id);
    setConvertingIds((prev) => ({ ...prev, [item.id]: true }));
    try {
      const form = new FormData();
      form.append("file", item.file);
      const resp = await fetch("/api/preview-image", {
        method: "POST",
        body: form,
      });
      if (!resp.ok) {
        setUnrenderableIds((prev) => ({ ...prev, [item.id]: true }));
        return;
      }
      const blob = await resp.blob();
      if (!blob.size || !blob.type.startsWith("image/")) {
        setUnrenderableIds((prev) => ({ ...prev, [item.id]: true }));
        return;
      }
      const url = URL.createObjectURL(blob);
      convertedUrlsRef.current[item.id] = url;
      setConvertedUrls((prev) => ({ ...prev, [item.id]: url }));
      setUnrenderableIds((prev) => {
        const next = { ...prev };
        delete next[item.id];
        return next;
      });
    } catch {
      setUnrenderableIds((prev) => ({ ...prev, [item.id]: true }));
    } finally {
      setConvertingIds((prev) => ({ ...prev, [item.id]: false }));
    }
  };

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
    <div className="brutal-bento p-3.5 space-y-3">
      <input
        ref={cameraInputRef}
        id="selfie-camera-input"
        type="file"
        accept={ACCEPTED_SELFIE_TYPES}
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
        accept={ACCEPTED_SELFIE_TYPES}
        multiple={remaining > 1}
        className="sr-only"
        aria-label="Choose selfie photos from library"
        onChange={(e) => {
          handleSelected(e.target.files);
          e.currentTarget.value = "";
        }}
      />

      {/* Header row */}
      <div className="flex items-center justify-between gap-2">
        <span className="font-display text-xs font-bold uppercase tracking-wider text-ink">
          Your Selfies
        </span>
        <span className="rounded-full border-[1.25px] border-ink bg-surface px-2 py-0.5 text-[11px] font-bold tabular-nums text-ink">
          {items.length} / {maxSelfies}
        </span>
      </div>

      {/* Action buttons prominently visible when empty (phone-first above the fold) */}
      <div className="grid grid-cols-2 gap-2.5">
        <Button
          type="button"
          variant="soft"
          size="lg"
          disabled={disabled || isFull}
          onClick={() => cameraInputRef.current?.click()}
          className="w-full px-3 text-sm"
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
          className="w-full px-3 text-sm"
        >
          <ImagePlus className="h-4 w-4 shrink-0" />
          <span>{items.length === 0 ? "Choose Photo" : isFull ? "All Added" : "Add Photo"}</span>
        </Button>
      </div>

      {/* Compact 3-slot preview strip appears once at least 1 selfie is added */}
      {items.length > 0 ? (
        <div className="grid grid-cols-3 gap-2 pt-0.5">
          {Array.from({ length: maxSelfies }).map((_, idx) => {
            const item = items[idx];
            return (
              <div key={idx} className="relative aspect-[4/5]">
                <AnimatePresence mode="popLayout" initial={false}>
                  {item ? (
                    <motion.div
                      key={item.id}
                      initial={{ opacity: 0, scale: 0.92 }}
                      animate={{ opacity: 1, scale: 1 }}
                      exit={{ opacity: 0, scale: 0.9 }}
                      transition={{ duration: 0.16 }}
                      className="relative h-full w-full overflow-hidden rounded-xl border-[1.5px] border-ink bg-surface shadow-brutal-xs"
                    >
                      {convertingIds[item.id] ? (
                        <div className="flex h-full w-full flex-col items-center justify-center gap-1.5 bg-lavender/45 px-2 text-center">
                          <Loader2 className="h-5 w-5 animate-spin text-accent" />
                          <span className="text-[10px] font-bold text-ink">
                            Previewing HEIC…
                          </span>
                        </div>
                      ) : unrenderableIds[item.id] ? (
                        <div className="flex h-full w-full flex-col items-center justify-center gap-1 bg-lavender/45 px-2 text-center">
                          <CheckCircle2 className="h-5 w-5 text-mint-ink" />
                          <span className="rounded bg-ink px-1.5 py-0.5 font-mono text-[9px] font-bold uppercase text-butter">
                            {HEIC_EXT_REGEX.test(item.file.name) ? "HEIC" : "PHOTO"}
                          </span>
                          <span className="max-w-full truncate text-[9.5px] font-semibold text-ink/80">
                            {item.file.name}
                          </span>
                        </div>
                      ) : (
                        <img
                          src={convertedUrls[item.id] || item.previewUrl}
                          alt={`Uploaded selfie ${idx + 1}`}
                          onError={() => {
                            if (!convertedUrls[item.id]) {
                              void requestServerPreview(item);
                            } else {
                              setUnrenderableIds((prev) => ({ ...prev, [item.id]: true }));
                            }
                          }}
                          className="h-full w-full object-cover object-[50%_20%]"
                        />
                      )}
                      {scanning && (
                        <div
                          aria-hidden="true"
                          className="pointer-events-none absolute inset-0 bg-ink/15"
                        >
                          <div className="animate-scan-beam absolute inset-x-1 h-1 rounded-full bg-butter shadow-[0_0_12px_#FCE38A,0_0_4px_#18181B]" />
                          <span className="absolute left-1.5 top-1.5 h-3 w-3 rounded-tl border-l-2 border-t-2 border-butter" />
                          <span className="absolute right-1.5 top-1.5 h-3 w-3 rounded-tr border-r-2 border-t-2 border-butter" />
                          <span className="absolute bottom-1.5 left-1.5 h-3 w-3 rounded-bl border-b-2 border-l-2 border-butter" />
                          <span className="absolute bottom-1.5 right-1.5 h-3 w-3 rounded-br border-b-2 border-r-2 border-butter" />
                        </div>
                      )}
                      <span className="pointer-events-none absolute bottom-1.5 left-1.5 rounded-full border border-ink bg-butter px-1.5 py-0.5 text-[10px] font-bold text-ink">
                        #{idx + 1}
                      </span>
                      <button
                        type="button"
                        disabled={disabled}
                        onClick={() => onRemove(item.id)}
                        aria-label={`Remove selfie ${idx + 1}`}
                        className="absolute right-0.5 top-0.5 flex h-9 w-9 items-start justify-end p-1 focus-visible:outline-none disabled:opacity-50"
                      >
                        <span className="flex h-6 w-6 items-center justify-center rounded-full border border-ink bg-surface text-ink shadow-brutal-xs hover:bg-danger-soft hover:text-danger">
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
                      onClick={() => libraryInputRef.current?.click()}
                      aria-label={`Add selfie ${idx + 1}`}
                      className={cn(
                        "flex h-full w-full flex-col items-center justify-center gap-1 rounded-xl border-[1.25px] border-dashed border-ink/45 bg-surface px-1 text-center text-muted transition-colors hover:border-ink hover:bg-lavender/35 hover:text-ink",
                        disabled && "opacity-50 cursor-not-allowed"
                      )}
                    >
                      <Plus className="h-4 w-4" />
                      <span className="text-[10px] font-semibold leading-tight">
                        Add angle
                      </span>
                    </motion.button>
                  )}
                </AnimatePresence>
              </div>
            );
          })}
        </div>
      ) : (
        <p className="text-[11px] font-medium text-muted text-center">
          Clear face &amp; good lighting · Add up to {maxSelfies} angles for best matches
        </p>
      )}
    </div>
  );
};
