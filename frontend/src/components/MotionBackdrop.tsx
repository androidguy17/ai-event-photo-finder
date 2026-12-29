import React, { useMemo } from "react";
import { motion, useReducedMotion } from "framer-motion";
import {
  CLIP_COLORS,
  EyedStickerCursor,
  IllustratedPolaroid,
  NANO_PHOTO_POOL,
} from "./ClipoIllustrations";
import { cn } from "../lib/utils";

/** Sweeping Clipo-style Polaroid spiral ribbon (left) + hanging wire garland (right)
 *  framing the entire drafting-grid page background on both mobile edges and desktop margins. */
export const MotionBackdrop: React.FC = () => {
  const prefersReduced = useReducedMotion();

  // Compute graceful S-curve coordinates for 15 overlapping mini Polaroids down the left margin.
  const spiralCards = useMemo(() => {
    return Array.from({ length: 15 }).map((_, i) => {
      const t = i / 14;
      const topPct = 3 + t * 92;
      const waveX = Math.sin(t * Math.PI * 2.1) * 44 + (t > 0.5 ? 24 : 0);
      const rotate = Math.cos(t * Math.PI * 2.1) * 20;
      const usePhoto = i % 2 === 0;
      return {
        id: i,
        topPct,
        xPx: waveX,
        rotate,
        photoUrl: usePhoto ? NANO_PHOTO_POOL[i % NANO_PHOTO_POOL.length] : undefined,
        sceneVariant: i,
        selected: i === 4 || i === 11,
        selectionTag: i === 4 ? "CARD_08" : i === 11 ? "CARD_22" : undefined,
      };
    });
  }, []);

  // Right-margin hanging wire Polaroids
  const hangingRight = useMemo(
    () => [
      { left: "10%", top: 10, variant: 0, photo: NANO_PHOTO_POOL[0], alt: false },
      { left: "36%", top: 20, variant: 1, photo: undefined, alt: true },
      { left: "62%", top: 18, variant: 2, photo: NANO_PHOTO_POOL[2], alt: false },
      { left: "84%", top: 8, variant: 3, photo: undefined, alt: true },
    ],
    []
  );

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-0 overflow-hidden select-none"
    >
      {/* Subtle sunlit corner pastel washes */}
      <div className="absolute -left-24 -top-24 h-72 w-72 rounded-full bg-[#FDE047]/20 blur-3xl" />
      <div className="absolute -right-24 top-[28%] h-80 w-80 rounded-full bg-[#F9A8D4]/20 blur-3xl" />
      <div className="absolute -bottom-24 left-[10%] h-72 w-72 rounded-full bg-[#86EFAC]/20 blur-3xl" />

      {/* === LEFT MARGIN: SWEEPING POLAROID S-SPIRAL RIBBON === */}
      <div className="absolute inset-y-0 -left-9 sm:left-[1%] lg:left-[4%] w-[150px] sm:w-[190px] opacity-40 sm:opacity-75 lg:opacity-90">
        {spiralCards.map((card) => (
          <motion.div
            key={card.id}
            animate={
              prefersReduced
                ? undefined
                : { y: card.id % 2 === 0 ? [0, -5, 0] : [0, 5, 0] }
            }
            transition={{
              duration: 5 + (card.id % 3),
              repeat: Infinity,
              ease: "easeInOut",
            }}
            style={{
              top: `${card.topPct}%`,
              left: `${36 + card.xPx}px`,
              transform: `rotate(${card.rotate}deg)`,
            }}
            className="absolute w-[56px] sm:w-[68px]"
          >
            <IllustratedPolaroid
              photoUrl={card.photoUrl}
              sceneVariant={card.sceneVariant}
              selected={card.selected}
              selectionTag={card.selectionTag}
            />
          </motion.div>
        ))}

        {/* Cute hot-pink eyed sticker cursor gliding beside the spiral */}
        <motion.div
          animate={
            prefersReduced
              ? undefined
              : { x: [78, 108, 86, 78], y: [18, 42, 68, 18], rotate: [-10, 8, -4, -10] }
          }
          transition={{ duration: 9, repeat: Infinity, ease: "easeInOut" }}
          className="absolute top-[22%] left-0 hidden sm:block"
        >
          <EyedStickerCursor fill="#F472B6" className="h-11 w-11" />
        </motion.div>
      </div>

      {/* === RIGHT MARGIN: HANGING WIRE GARLAND WITH PASTEL CLIPS === */}
      <div className="absolute top-[8%] -right-12 sm:right-[1%] lg:right-[3%] w-[210px] sm:w-[270px] h-[160px] opacity-40 sm:opacity-75 lg:opacity-90">
        <svg viewBox="0 0 280 70" className="absolute inset-x-0 top-0 w-full h-[64px]" fill="none">
          <path
            d="M0 10 Q140 52 280 12"
            stroke="#18181B"
            strokeWidth="2.2"
            strokeLinecap="round"
          />
          <circle cx="4" cy="10" r="4" fill="#FAF8F3" stroke="#18181B" strokeWidth="1.8" />
          <circle cx="276" cy="12" r="4" fill="#FAF8F3" stroke="#18181B" strokeWidth="1.8" />
        </svg>

        {hangingRight.map((p, i) => (
          <div
            key={i}
            style={{ left: p.left, top: `${p.top + 14}px` }}
            className={cn(
              "absolute w-[56px] sm:w-[64px] -translate-x-1/2",
              !prefersReduced && (p.alt ? "animate-pendulum-alt" : "animate-pendulum")
            )}
          >
            <IllustratedPolaroid
              photoUrl={p.photo}
              sceneVariant={p.variant}
              showClip
              clipColor={CLIP_COLORS[i % CLIP_COLORS.length]}
              selected={i === 2}
              selectionTag={i === 2 ? "MATCH!" : undefined}
            />
          </div>
        ))}
      </div>

      {/* Lower-right floating blue eyed cursor + mini Polaroid trio */}
      <div className="absolute bottom-[10%] -right-6 sm:right-[3%] lg:right-[6%] w-[150px] h-[170px] opacity-35 sm:opacity-75 lg:opacity-90">
        <div className="absolute right-4 bottom-6 w-[64px] rotate-6">
          <IllustratedPolaroid sceneVariant={4} photoUrl={NANO_PHOTO_POOL[3]} />
        </div>
        <div className="absolute right-12 bottom-16 w-[60px] -rotate-12">
          <IllustratedPolaroid sceneVariant={1} selected selectionTag="98%" />
        </div>
        <motion.div
          animate={
            prefersReduced
              ? undefined
              : { y: [-6, 8, -6], x: [0, -10, 0], rotate: [6, -6, 6] }
          }
          transition={{ duration: 6.8, repeat: Infinity, ease: "easeInOut" }}
          className="absolute right-6 bottom-2 hidden sm:block"
        >
          <EyedStickerCursor fill="#3B82F6" flip className="h-11 w-11" />
        </motion.div>
      </div>
    </div>
  );
};
