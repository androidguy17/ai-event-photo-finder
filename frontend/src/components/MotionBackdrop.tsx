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

interface MotionBackdropProps {
  highlights?: HighlightPhoto[];
}

interface WirePolaroidItem {
  key: string;
  photoUrl?: string;
  sceneVariant: number;
  caption: string;
  selected: boolean;
  selectionTag?: string;
  clipColor: string;
  altSway: boolean;
}

/** Full-document editorial backdrop (absolute inset-0 so it spans the full scroll height
 *  on both mobile and desktop without clipping):
 *  1. Upper diagonal end-to-end darkroom clothesline sweeping across the top region.
 *  2. Mid-left oversized Polaroid S-spiral ribbon + big hot-pink eyed cursor (desktop/tablet).
 *  3. Mid-right oversized floating Polaroid duo + big blue eyed cursor (desktop/tablet, zero collision).
 *  4. Lower diagonal end-to-end darkroom clothesline sweeping across the open lower gallery stage
 *     above the footer — fully visible edge-to-edge on BOTH mobile and desktop!
 */
export const MotionBackdrop: React.FC<MotionBackdropProps> = ({ highlights = [] }) => {
  const prefersReduced = useReducedMotion();

  const buildDiagonalRow = (offset: number): WirePolaroidItem[] => {
    const items: WirePolaroidItem[] = [];
    for (let i = 0; i < 9; i++) {
      const hl = highlights.length > 0 ? highlights[(i + offset) % highlights.length] : null;
      const useReal = Boolean(hl) && i % 2 === 0;
      const useNano = !useReal && i % 3 !== 1;
      const selected = (i + offset) % 4 === 1;
      items.push({
        key: `diag-${offset}-${i}`,
        photoUrl: useReal
          ? hl?.thumbnail_url
          : useNano
          ? NANO_PHOTO_POOL[(i + offset) % NANO_PHOTO_POOL.length]
          : undefined,
        sceneVariant: i + offset,
        caption: useReal && hl ? hl.event_title : `#${String(i + offset + 1).padStart(2, "0")}`,
        selected,
        selectionTag: selected ? (i % 2 === 0 ? "98% MATCH" : "FOUND!") : undefined,
        clipColor: CLIP_COLORS[(i + offset) % CLIP_COLORS.length],
        altSway: i % 2 === 1,
      });
    }
    return [...items, ...items];
  };

  const upperWire = useMemo(() => buildDiagonalRow(0), [highlights]);
  const lowerWire = useMemo(() => buildDiagonalRow(3), [highlights]);

  // Choreographed 6-card oversized Polaroid S-curve in the mid-left open pocket (27% -> 70%)
  // so it never collides with either the upper or lower diagonal clotheslines!
  const spiralCards = useMemo(() => {
    return Array.from({ length: 6 }).map((_, i) => {
      const t = i / 5;
      const topPct = 28 + t * 40;
      const waveX = Math.sin(t * Math.PI * 1.6) * 48 + (t > 0.5 ? 18 : 0);
      const rotate = Math.cos(t * Math.PI * 1.6) * 14;
      const usePhoto = i % 2 === 0;
      return {
        id: i,
        topPct,
        xPx: waveX,
        rotate,
        photoUrl: usePhoto ? NANO_PHOTO_POOL[i % NANO_PHOTO_POOL.length] : undefined,
        sceneVariant: i + 1,
        selected: i === 1 || i === 4,
        selectionTag: i === 1 ? "CARD_08" : i === 4 ? "CARD_22" : undefined,
      };
    });
  }, []);

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 z-0 overflow-hidden select-none"
    >
      {/* Subtle sunlit corner pastel washes */}
      <div className="absolute -left-24 -top-24 h-80 w-80 rounded-full bg-[#FDE047]/22 blur-3xl" />
      <div className="absolute -right-24 top-[30%] h-96 w-96 rounded-full bg-[#F9A8D4]/22 blur-3xl" />
      <div className="absolute -bottom-16 left-[12%] h-80 w-80 rounded-full bg-[#86EFAC]/24 blur-3xl" />

      {/* === 1. UPPER DIAGONAL END-TO-END CLOTHESLINE (sweeping edge-to-edge) === */}
      <div className="absolute -left-[18vw] top-[44px] sm:top-[64px] lg:top-[76px] w-[136vw] -rotate-[6.5deg] opacity-75 sm:opacity-85 lg:opacity-95">
        <div className="relative pt-7 pb-3">
          {/* Thick darkroom wire (behind clips & selection tags) */}
          <div className="absolute inset-x-0 top-[24px] h-[2.5px] bg-ink/90 shadow-[0_1.5px_0_rgba(24,24,27,0.16)] z-0" />
          <div
            className={cn(
              "relative z-10 flex w-max gap-5 sm:gap-7 px-4",
              !prefersReduced && "animate-marquee"
            )}
            style={{ animationDuration: "40s" }}
          >
            {upperWire.map((item, idx) => (
              <div
                key={`u-${item.key}-${idx}`}
                className={cn(
                  "w-[110px] sm:w-[140px] lg:w-[162px] shrink-0 pt-2.5",
                  !prefersReduced && (item.altSway ? "animate-pendulum-alt" : "animate-pendulum")
                )}
              >
                <IllustratedPolaroid
                  size="lg"
                  photoUrl={item.photoUrl}
                  sceneVariant={item.sceneVariant}
                  caption={item.caption}
                  showClip
                  clipColor={item.clipColor}
                  selected={item.selected}
                  selectionTag={item.selectionTag}
                />
              </div>
            ))}
          </div>

          {/* Oversized hot-pink eyed sticker cursor gliding across the upper wire */}
          {!prefersReduced && (
            <motion.div
              animate={{
                x: ["8vw", "24vw", "16vw", "8vw"],
                y: [18, 34, 14, 18],
                rotate: [-10, 8, -4, -10],
              }}
              transition={{ duration: 9.5, repeat: Infinity, ease: "easeInOut" }}
              className="absolute left-[18vw] top-8 z-20"
            >
              <EyedStickerCursor
                fill="#F472B6"
                className="h-14 w-14 sm:h-[68px] sm:w-[68px]"
              />
            </motion.div>
          )}
        </div>
      </div>

      {/* === 2. MID-LEFT OVERSIZED POLAROID S-SPIRAL (clean pocket between upper & lower wires) === */}
      <div className="hidden lg:block absolute inset-y-0 left-[2%] xl:left-[4%] w-[260px] opacity-95">
        {spiralCards.map((card) => (
          <motion.div
            key={card.id}
            animate={
              prefersReduced
                ? undefined
                : { y: card.id % 2 === 0 ? [0, -6, 0] : [0, 6, 0] }
            }
            transition={{
              duration: 5.5 + (card.id % 3),
              repeat: Infinity,
              ease: "easeInOut",
            }}
            style={{
              top: `${card.topPct}%`,
              left: `${24 + card.xPx}px`,
              transform: `rotate(${card.rotate}deg)`,
            }}
            className="absolute w-[124px] xl:w-[140px]"
          >
            <IllustratedPolaroid
              size="lg"
              photoUrl={card.photoUrl}
              sceneVariant={card.sceneVariant}
              selected={card.selected}
              selectionTag={card.selectionTag}
            />
          </motion.div>
        ))}

        {/* Large pink eyed cursor hovering beside the S-spiral */}
        {!prefersReduced && (
          <motion.div
            animate={{ x: [148, 178, 158, 148], y: [0, 28, 52, 0], rotate: [-10, 8, -4, -10] }}
            transition={{ duration: 8.8, repeat: Infinity, ease: "easeInOut" }}
            className="absolute top-[42%] left-0 z-20"
          >
            <EyedStickerCursor fill="#F472B6" className="h-[68px] w-[68px]" />
          </motion.div>
        )}
      </div>

      {/* === 3. MID-RIGHT OVERSIZED FLOATING POLAROID DUO (clean pocket between wires) === */}
      <div className="hidden lg:block absolute top-[35%] right-[2.5%] xl:right-[5%] w-[230px] xl:w-[260px] h-[270px] opacity-95">
        <motion.div
          animate={prefersReduced ? undefined : { y: [0, -7, 0] }}
          transition={{ duration: 6.2, repeat: Infinity, ease: "easeInOut" }}
          className="absolute right-0 top-0 w-[136px] xl:w-[154px] rotate-6"
        >
          <IllustratedPolaroid
            size="lg"
            sceneVariant={4}
            photoUrl={NANO_PHOTO_POOL[3]}
            caption="Campus Night"
          />
        </motion.div>

        <motion.div
          animate={prefersReduced ? undefined : { y: [0, 7, 0] }}
          transition={{ duration: 5.6, repeat: Infinity, ease: "easeInOut" }}
          className="absolute right-16 top-24 w-[132px] xl:w-[148px] -rotate-10"
        >
          <IllustratedPolaroid
            size="lg"
            sceneVariant={1}
            selected
            selectionTag="98% MATCH"
            caption="Grad Snap"
          />
        </motion.div>

        {!prefersReduced && (
          <motion.div
            animate={{ y: [-8, 10, -8], x: [0, -14, 0], rotate: [8, -6, 8] }}
            transition={{ duration: 7, repeat: Infinity, ease: "easeInOut" }}
            className="absolute right-4 bottom-0 z-20"
          >
            <EyedStickerCursor fill="#3B82F6" flip className="h-[68px] w-[68px]" />
          </motion.div>
        )}
      </div>

      {/* === 4. LOWER DIAGONAL END-TO-END CLOTHESLINE (sweeping edge-to-edge across the open lower stage!) === */}
      <div className="absolute -left-[18vw] bottom-[106px] sm:bottom-[92px] w-[136vw] -rotate-[6.5deg] opacity-95">
        <div className="relative pt-7 pb-3">
          {/* Thick darkroom wire (behind clips & selection tags) */}
          <div className="absolute inset-x-0 top-[24px] h-[2.5px] bg-ink/90 shadow-[0_1.5px_0_rgba(24,24,27,0.16)] z-0" />
          <div
            className={cn(
              "relative z-10 flex w-max gap-5 sm:gap-7 px-4",
              !prefersReduced && "animate-marquee-reverse"
            )}
            style={{ animationDuration: "44s" }}
          >
            {lowerWire.map((item, idx) => (
              <div
                key={`l-${item.key}-${idx}`}
                className={cn(
                  "w-[118px] sm:w-[146px] lg:w-[166px] shrink-0 pt-2.5",
                  !prefersReduced && (item.altSway ? "animate-pendulum" : "animate-pendulum-alt")
                )}
              >
                <IllustratedPolaroid
                  size="lg"
                  photoUrl={item.photoUrl}
                  sceneVariant={item.sceneVariant}
                  caption={item.caption}
                  showClip
                  clipColor={item.clipColor}
                  selected={item.selected}
                  selectionTag={item.selectionTag}
                />
              </div>
            ))}
          </div>

          {/* Oversized sunshine-yellow eyed sticker cursor gliding across the lower wire */}
          {!prefersReduced && (
            <motion.div
              animate={{
                x: ["-6vw", "-24vw", "-14vw", "-6vw"],
                y: [22, 10, 32, 22],
                rotate: [10, -8, 5, 10],
              }}
              transition={{ duration: 10.2, repeat: Infinity, ease: "easeInOut" }}
              className="absolute right-[20vw] top-8 z-20"
            >
              <EyedStickerCursor
                fill="#FFE047"
                flip
                className="h-14 w-14 sm:h-[68px] sm:w-[68px]"
              />
            </motion.div>
          )}
        </div>
      </div>
    </div>
  );
};
