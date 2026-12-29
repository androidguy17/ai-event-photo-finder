import React, { useMemo } from "react";
import { motion, useReducedMotion } from "framer-motion";
import type { HighlightPhoto } from "../api";
import {
  CLIP_COLORS,
  EyedStickerCursor,
  IllustratedPolaroid,
  NANO_PHOTO_POOL,
} from "./ClipoIllustrations";
import { cn } from "../lib/utils";

interface PolaroidWireShowcaseProps {
  highlights: HighlightPhoto[];
  onNavigate: (to: string) => void;
}

interface WireItem {
  key: string;
  photoUrl?: string;
  sceneVariant: number;
  caption: string;
  eventSlug?: string;
  selected: boolean;
  selectionTag?: string;
  clipColor: string;
  altSway: boolean;
}

/** Full-bleed 2-wire darkroom clothesline packed with swaying pastel-clipped Polaroids
 *  and Clipo-style eyed die-cut sticker cursors picking out matches. */
export const PolaroidWireShowcase: React.FC<PolaroidWireShowcaseProps> = ({
  highlights,
  onNavigate,
}) => {
  const prefersReduced = useReducedMotion();

  const buildRow = (offset: number): WireItem[] => {
    const items: WireItem[] = [];
    for (let i = 0; i < 8; i++) {
      const hl = highlights.length > 0 ? highlights[(i + offset) % highlights.length] : null;
      const useReal = Boolean(hl) && i % 2 === 0;
      const useNano = !useReal && i % 3 !== 1;
      const selected = (i + offset) % 4 === 1;
      items.push({
        key: `w-${offset}-${i}`,
        photoUrl: useReal
          ? hl?.thumbnail_url
          : useNano
          ? NANO_PHOTO_POOL[(i + offset) % NANO_PHOTO_POOL.length]
          : undefined,
        sceneVariant: i + offset,
        caption: useReal && hl ? hl.event_title : `#${String(i + offset + 1).padStart(2, "0")}`,
        eventSlug: useReal && hl ? hl.event_slug : undefined,
        selected,
        selectionTag: selected ? (i % 2 === 0 ? "98%" : "FOUND!") : undefined,
        clipColor: CLIP_COLORS[(i + offset) % CLIP_COLORS.length],
        altSway: i % 2 === 1,
      });
    }
    return [...items, ...items];
  };

  const topRow = useMemo(() => buildRow(0), [highlights]);
  const bottomRow = useMemo(() => buildRow(3), [highlights]);

  return (
    <section
      aria-label="Hanging Polaroids showcase"
      className="relative -mx-4 overflow-hidden py-3 space-y-2"
    >
      {/* Swiss-editorial micro label */}
      <div className="flex items-center justify-between px-4 pb-1">
        <span className="inline-flex items-center gap-1.5 rounded-full border-[1.25px] border-ink bg-surface px-2.5 py-0.5 font-display text-[10px] font-bold tracking-wider text-ink shadow-brutal-xs">
          <span className="h-1.5 w-1.5 rounded-full bg-[#F472B6]" />
          PLENTY OF SNAPS · HANGING LIVE
        </span>
        <span className="font-display text-[10px] font-bold text-muted">
          TAP ANY POLAROID
        </span>
      </div>

      {/* === WIRE 1 (scrolling left) === */}
      <div className="relative pt-4 pb-2 marquee-wrap">
        {/* Taut darkroom wire line */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-[14px] h-[2px] bg-ink z-10"
        />
        <div
          className={cn("flex w-max gap-4 px-3", !prefersReduced && "animate-marquee")}
          style={{ animationDuration: "28s" }}
        >
          {topRow.map((item, idx) => (
            <button
              key={`${item.key}-${idx}`}
              type="button"
              onClick={() => {
                if (item.eventSlug) onNavigate(`/e/${encodeURIComponent(item.eventSlug)}`);
              }}
              className={cn(
                "w-[88px] sm:w-[96px] shrink-0 pt-2 transition-transform duration-150 hover:scale-110 hover:z-20 focus-visible:outline-none",
                !prefersReduced && (item.altSway ? "animate-pendulum-alt" : "animate-pendulum")
              )}
            >
              <IllustratedPolaroid
                photoUrl={item.photoUrl}
                sceneVariant={item.sceneVariant}
                caption={item.caption}
                showClip
                clipColor={item.clipColor}
                selected={item.selected}
                selectionTag={item.selectionTag}
              />
            </button>
          ))}
        </div>

        {/* Hot-pink eyed sticker cursor gliding across Wire 1 */}
        {!prefersReduced && (
          <motion.div
            aria-hidden="true"
            animate={{ x: [22, 160, 88, 22], y: [28, 36, 22, 28], rotate: [-8, 6, -4, -8] }}
            transition={{ duration: 7.2, repeat: Infinity, ease: "easeInOut" }}
            className="pointer-events-none absolute left-0 top-6 z-20"
          >
            <EyedStickerCursor fill="#F472B6" className="h-9 w-9 sm:h-10 sm:w-10" />
          </motion.div>
        )}
      </div>

      {/* === WIRE 2 (scrolling right) === */}
      <div className="relative pt-4 pb-2 marquee-wrap">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-[14px] h-[2px] bg-ink z-10"
        />
        <div
          className={cn("flex w-max gap-4 px-3", !prefersReduced && "animate-marquee-reverse")}
          style={{ animationDuration: "32s" }}
        >
          {bottomRow.map((item, idx) => (
            <button
              key={`${item.key}-${idx}`}
              type="button"
              onClick={() => {
                if (item.eventSlug) onNavigate(`/e/${encodeURIComponent(item.eventSlug)}`);
              }}
              className={cn(
                "w-[88px] sm:w-[96px] shrink-0 pt-2 transition-transform duration-150 hover:scale-110 hover:z-20 focus-visible:outline-none",
                !prefersReduced && (item.altSway ? "animate-pendulum" : "animate-pendulum-alt")
              )}
            >
              <IllustratedPolaroid
                photoUrl={item.photoUrl}
                sceneVariant={item.sceneVariant}
                caption={item.caption}
                showClip
                clipColor={item.clipColor}
                selected={item.selected}
                selectionTag={item.selectionTag}
              />
            </button>
          ))}
        </div>

        {/* Sunshine-yellow eyed sticker cursor gliding across Wire 2 */}
        {!prefersReduced && (
          <motion.div
            aria-hidden="true"
            animate={{ x: [-24, -170, -90, -24], y: [26, 18, 34, 26], rotate: [8, -8, 4, 8] }}
            transition={{ duration: 8.1, repeat: Infinity, ease: "easeInOut" }}
            className="pointer-events-none absolute right-0 top-6 z-20"
          >
            <EyedStickerCursor fill="#FDE047" flip className="h-9 w-9 sm:h-10 sm:w-10" />
          </motion.div>
        )}
      </div>
    </section>
  );
};
