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

  const lowerWire = useMemo(() => buildDiagonalRow(3), [highlights]);

  // Outer-left Polaroid column (visible on lg+ screens)
  const leftOuterCards = useMemo(() => {
    const slots = [
      { topPct: 4, leftPct: 8, rotate: -6, selected: false, tag: undefined, scene: 1, clip: CLIP_COLORS[0] },
      { topPct: 24, leftPct: 16, rotate: 5, selected: true, tag: "98% MATCH", scene: 2, clip: CLIP_COLORS[1] },
      { topPct: 45, leftPct: 7, rotate: -5, selected: false, tag: undefined, scene: 3, clip: CLIP_COLORS[2] },
      { topPct: 64, leftPct: 14, rotate: 6, selected: true, tag: "FOUND!", scene: 4, clip: CLIP_COLORS[3] },
    ];
    return slots.map((slot, i) => {
      const hl = highlights.length > 0 ? highlights[i % highlights.length] : null;
      const useReal = Boolean(hl) && i % 2 === 0;
      const photoUrl = useReal
        ? hl?.thumbnail_url
        : NANO_PHOTO_POOL[i % NANO_PHOTO_POOL.length];
      return {
        ...slot,
        id: i,
        photoUrl,
        caption: useReal && hl ? hl.event_title : ["Campus Night", "Stage Shot", "Squad Snap", "Afterparty"][i],
      };
    });
  }, [highlights]);

  // Inner-left Polaroids (visible on xl+ screens, filling the white corridor beside Pick Your Event)
  const leftInnerCards = useMemo(() => {
    const slots = [
      { topPct: 33, rightPct: 7, rotate: -4, selected: true, tag: "97% MATCH", scene: 3, clip: CLIP_COLORS[2] },
      { topPct: 58, rightPct: 9, rotate: 5, selected: false, tag: undefined, scene: 1, clip: CLIP_COLORS[0] },
    ];
    return slots.map((slot, i) => {
      const hl = highlights.length > 0 ? highlights[(i + 4) % highlights.length] : null;
      const photoUrl = hl ? hl.thumbnail_url : NANO_PHOTO_POOL[(i + 1) % NANO_PHOTO_POOL.length];
      return {
        ...slot,
        id: i,
        photoUrl,
        caption: hl ? hl.event_title : ["Candid Moment", "Batch Photo"][i],
      };
    });
  }, [highlights]);

  // Outer-right Polaroid column (visible on lg+ screens)
  const rightOuterCards = useMemo(() => {
    const slots = [
      { topPct: 4, rightPct: 7, rotate: 5, selected: true, tag: "99% MATCH", caption: "Campus Night", scene: 4, clip: CLIP_COLORS[0] },
      { topPct: 26, rightPct: 14, rotate: -6, selected: false, tag: undefined, caption: "Grad Snap", scene: 1, clip: CLIP_COLORS[2] },
      { topPct: 47, rightPct: 6, rotate: 4, selected: true, tag: "FOUND!", caption: "Main Stage", scene: 2, clip: CLIP_COLORS[1] },
      { topPct: 65, rightPct: 13, rotate: -5, selected: true, tag: "98% MATCH", caption: "Squad Shot", scene: 3, clip: CLIP_COLORS[3] },
    ];
    return slots.map((slot, i) => {
      const hl = highlights.length > 0 ? highlights[(i + 2) % highlights.length] : null;
      const useReal = Boolean(hl) && i % 2 === 0;
      const photoUrl = useReal
        ? hl?.thumbnail_url
        : NANO_PHOTO_POOL[(i + 2) % NANO_PHOTO_POOL.length];
      return {
        ...slot,
        id: i,
        photoUrl,
        caption: useReal && hl ? hl.event_title : slot.caption,
      };
    });
  }, [highlights]);

  // Inner-right Polaroids (visible on xl+ screens, filling the white corridor beside Pick Your Event)
  const rightInnerCards = useMemo(() => {
    const slots = [
      { topPct: 14, leftPct: 8, rotate: -5, selected: false, tag: undefined, scene: 2, clip: CLIP_COLORS[1] },
      { topPct: 55, leftPct: 7, rotate: 4, selected: true, tag: "HD ORIGINAL", scene: 4, clip: CLIP_COLORS[3] },
    ];
    return slots.map((slot, i) => {
      const hl = highlights.length > 0 ? highlights[(i + 5) % highlights.length] : null;
      const photoUrl = hl ? hl.thumbnail_url : NANO_PHOTO_POOL[(i + 3) % NANO_PHOTO_POOL.length];
      return {
        ...slot,
        id: i,
        photoUrl,
        caption: hl ? hl.event_title : ["Crowd Shot", "Best Click"][i],
      };
    });
  }, [highlights]);

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 z-0 overflow-hidden select-none"
    >
      {/* Subtle sunlit corner pastel washes */}
      <div className="absolute -left-24 top-[6%] h-80 w-80 rounded-full bg-[#FDE047]/22 blur-3xl" />
      <div className="absolute -right-24 top-[14%] h-[420px] w-[420px] rounded-full bg-[#F9A8D4]/24 blur-3xl" />
      <div className="absolute right-[4%] bottom-[22%] h-72 w-72 rounded-full bg-[#93C5FD]/22 blur-3xl" />
      <div className="absolute -bottom-16 left-[12%] h-80 w-80 rounded-full bg-[#86EFAC]/24 blur-3xl" />

      {/* === 1. LEFT EDITORIAL WING (dynamically fills left of Pick Your Event with zero overlap) === */}
      <div className="hidden lg:block absolute inset-y-0 left-0 w-[calc(50vw-296px)] opacity-95">
        {/* Outer-left Polaroid column */}
        {leftOuterCards.map((card) => (
          <motion.div
            key={`lo-${card.id}`}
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
              left: `${card.leftPct}%`,
              transform: `rotate(${card.rotate}deg)`,
            }}
            className="absolute w-[132px] xl:w-[148px]"
          >
            <IllustratedPolaroid
              size="lg"
              photoUrl={card.photoUrl}
              sceneVariant={card.scene}
              caption={card.caption}
              showClip={card.id % 2 === 1}
              clipColor={card.clip}
              selected={card.selected}
              selectionTag={card.tag}
            />
          </motion.div>
        ))}

        {/* Inner-left lane (xl+): How-it-works sticky note + staggered Polaroids + speed pill */}
        <div className="hidden xl:block">
          {/* Butter-yellow "How It Works" Neo-Brutalist Sticky Note */}
          <motion.div
            animate={prefersReduced ? undefined : { y: [0, -5, 0], rotate: [-2.5, -1, -2.5] }}
            transition={{ duration: 6.4, repeat: Infinity, ease: "easeInOut" }}
            className="absolute top-[7%] right-[6%] z-10 w-[184px] rounded-2xl border-[2px] border-ink bg-[#FFF3A6] p-3 shadow-[4px_4px_0_#18181B]"
          >
            <div className="mb-1.5 inline-flex items-center gap-1 rounded-full border-[1.5px] border-ink bg-ink px-2 py-0.5 font-display text-[9px] font-black uppercase tracking-wider text-[#FFE047]">
              ✦ 3-STEP FLOW
            </div>
            <ol className="space-y-1 font-display text-[11.5px] font-extrabold leading-snug text-ink">
              <li>1. Tap an event album</li>
              <li>2. Upload 1 clear selfie</li>
              <li>3. Save full-HD shots</li>
            </ol>
          </motion.div>

          {/* Inner-left staggered Polaroids */}
          {leftInnerCards.map((card) => (
            <motion.div
              key={`li-${card.id}`}
              animate={
                prefersReduced
                  ? undefined
                  : { y: card.id % 2 === 0 ? [0, 6, 0] : [0, -6, 0] }
              }
              transition={{
                duration: 6 + card.id * 0.9,
                repeat: Infinity,
                ease: "easeInOut",
              }}
              style={{
                top: `${card.topPct}%`,
                right: `${card.rightPct}%`,
                transform: `rotate(${card.rotate}deg)`,
              }}
              className="absolute w-[142px] 2xl:w-[156px]"
            >
              <IllustratedPolaroid
                size="lg"
                photoUrl={card.photoUrl}
                sceneVariant={card.scene}
                caption={card.caption}
                showClip={card.id === 0}
                clipColor={card.clip}
                selected={card.selected}
                selectionTag={card.tag}
              />
            </motion.div>
          ))}

          {/* Floating Speed Sticker Pill */}
          <motion.div
            animate={prefersReduced ? undefined : { y: [0, 5, 0], rotate: [2, -1, 2] }}
            transition={{ duration: 5.2, repeat: Infinity, ease: "easeInOut" }}
            className="absolute top-[52%] right-[10%] z-20 rounded-full border-[2px] border-ink bg-[#DDD6FE] px-3 py-1 font-display text-[10.5px] font-black text-ink shadow-[2.5px_2.5px_0_#18181B]"
          >
            ⚡ ~2 SEC FACE MATCH
          </motion.div>
        </div>

        {/* Large pink eyed cursor hovering beside the left gallery */}
        {!prefersReduced && (
          <motion.div
            animate={{ x: [0, 26, 10, 0], y: [0, 28, 52, 0], rotate: [-10, 8, -4, -10] }}
            transition={{ duration: 8.8, repeat: Infinity, ease: "easeInOut" }}
            className="absolute top-[27%] left-[38%] z-20"
          >
            <EyedStickerCursor fill="#F472B6" className="h-[64px] w-[64px]" />
          </motion.div>
        )}
      </div>

      {/* === 2. RIGHT EDITORIAL WING (dynamically fills right of Pick Your Event with zero overlap) === */}
      <div className="hidden lg:block absolute inset-y-0 right-0 w-[calc(50vw-296px)] opacity-95">
        {/* Outer-right Polaroid column */}
        {rightOuterCards.map((card) => (
          <motion.div
            key={`ro-${card.id}`}
            animate={
              prefersReduced
                ? undefined
                : { y: card.id % 2 === 0 ? [0, -7, 0] : [0, 7, 0] }
            }
            transition={{
              duration: 5.4 + (card.id % 3) * 0.8,
              repeat: Infinity,
              ease: "easeInOut",
            }}
            style={{
              top: `${card.topPct}%`,
              right: `${card.rightPct}%`,
              transform: `rotate(${card.rotate}deg)`,
            }}
            className="absolute w-[134px] xl:w-[150px]"
          >
            <IllustratedPolaroid
              size="lg"
              photoUrl={card.photoUrl}
              sceneVariant={card.scene}
              caption={card.caption}
              showClip={card.id % 2 === 1}
              clipColor={card.clip}
              selected={card.selected}
              selectionTag={card.tag}
            />
          </motion.div>
        ))}

        {/* Inner-right lane (xl+): Selfie Pro Tip card + staggered Polaroids + ZIP pill */}
        <div className="hidden xl:block">
          {/* Inner-right staggered Polaroids */}
          {rightInnerCards.map((card) => (
            <motion.div
              key={`ri-${card.id}`}
              animate={
                prefersReduced
                  ? undefined
                  : { y: card.id % 2 === 0 ? [0, -6, 0] : [0, 6, 0] }
              }
              transition={{
                duration: 5.8 + card.id * 0.8,
                repeat: Infinity,
                ease: "easeInOut",
              }}
              style={{
                top: `${card.topPct}%`,
                left: `${card.leftPct}%`,
                transform: `rotate(${card.rotate}deg)`,
              }}
              className="absolute w-[142px] 2xl:w-[156px]"
            >
              <IllustratedPolaroid
                size="lg"
                photoUrl={card.photoUrl}
                sceneVariant={card.scene}
                caption={card.caption}
                showClip={card.id === 1}
                clipColor={card.clip}
                selected={card.selected}
                selectionTag={card.tag}
              />
            </motion.div>
          ))}

          {/* Peach/Cream "Selfie Pro Tip" Neo-Brutalist Card */}
          <motion.div
            animate={prefersReduced ? undefined : { y: [0, 5, 0], rotate: [2, 0.5, 2] }}
            transition={{ duration: 6.2, repeat: Infinity, ease: "easeInOut" }}
            className="absolute top-[37%] left-[6%] z-10 w-[186px] rounded-2xl border-[2px] border-ink bg-[#FFE8D6] p-3 shadow-[4px_4px_0_#18181B]"
          >
            <div className="mb-1 inline-flex items-center gap-1 rounded-full border-[1.5px] border-ink bg-white px-2 py-0.5 font-display text-[9px] font-black uppercase tracking-wider text-ink">
              💡 SELFIE TIP
            </div>
            <p className="font-display text-[11px] font-bold leading-snug text-ink/90">
              Good lighting works best—add a 2nd angle if you wore glasses.
            </p>
          </motion.div>

          {/* Floating Mint Match Badge */}
          <motion.div
            animate={prefersReduced ? undefined : { y: [0, 6, 0], rotate: [-3, 0, -3] }}
            transition={{ duration: 5.8, repeat: Infinity, ease: "easeInOut" }}
            className="absolute left-[10%] top-[6%] z-20 rounded-full border-[2px] border-ink bg-mint px-3 py-1 font-display text-[10.5px] font-black text-ink shadow-[2.5px_2.5px_0_#18181B]"
          >
            ✦ 1-TAP .ZIP READY
          </motion.div>
        </div>

        {/* Large blue eyed sticker cursor gliding across the right Polaroid cascade */}
        {!prefersReduced && (
          <motion.div
            animate={{
              y: [0, 52, 98, 34, 0],
              x: [0, -24, -6, -30, 0],
              rotate: [8, -8, 5, -6, 8],
            }}
            transition={{ duration: 9.2, repeat: Infinity, ease: "easeInOut" }}
            className="absolute right-[38%] top-[25%] z-30"
          >
            <EyedStickerCursor fill="#3B82F6" flip className="h-[66px] w-[66px]" />
          </motion.div>
        )}
      </div>

      {/* === 4. LOWER DIAGONAL END-TO-END CLOTHESLINE (sweeping edge-to-edge across the open lower stage!) === */}
      <div className="absolute -left-[18vw] bottom-[38px] sm:bottom-[46px] lg:bottom-[54px] w-[136vw] -rotate-[6.5deg] opacity-95">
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
