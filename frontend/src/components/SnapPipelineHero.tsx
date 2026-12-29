import React, { useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { ArrowUpRight, Check } from "lucide-react";
import type { HighlightPhoto } from "../api";
import { cn } from "../lib/utils";

interface SnapPipelineHeroProps {
  highlights: HighlightPhoto[];
  totalPhotos: number;
  onJumpLatest?: () => void;
}

type Beat = "hunt" | "lock" | "carry" | "saved";

const REEL_FRAMES_TOP = [
  { src: "/brand/hero/frame-other-1.webp", alt: "Campus friends group photo" },
  { src: "/brand/hero/frame-match-1.webp", alt: "Orange jacket student with friends" },
  { src: "/brand/hero/frame-other-2.webp", alt: "Diverse students smiling together" },
  { src: "/brand/hero/frame-match-2.webp", alt: "Auditorium event group photo" },
  { src: "/brand/hero/frame-other-1.webp", alt: "Campus friends group photo" },
  { src: "/brand/hero/frame-other-2.webp", alt: "Diverse students smiling together" },
];

const REEL_FRAMES_BOTTOM = [
  { src: "/brand/hero/frame-other-2.webp", alt: "Diverse students smiling together" },
  { src: "/brand/hero/frame-match-2.webp", alt: "Auditorium event group photo" },
  { src: "/brand/hero/frame-other-1.webp", alt: "Campus friends group photo" },
  { src: "/brand/hero/frame-match-1.webp", alt: "Orange jacket student with friends" },
  { src: "/brand/hero/frame-other-2.webp", alt: "Diverse students smiling together" },
  { src: "/brand/hero/frame-other-1.webp", alt: "Campus friends group photo" },
];

/** Single 35mm cinema frame cell with its OWN sprocket holes + black borders,
 *  so the entire perforated film strip physically rolls together! */
const FilmCell: React.FC<{ src: string; alt: string }> = ({ src, alt }) => (
  <div className="flex w-[94px] sm:w-[104px] shrink-0 flex-col bg-[#18181B] px-[4px] py-[4px]">
    {/* Top moving sprocket holes */}
    <div className="flex items-center justify-around pb-[4px]" aria-hidden="true">
      <span className="h-[5px] w-[7px] rounded-[1.5px] bg-[#FAF8F3]" />
      <span className="h-[5px] w-[7px] rounded-[1.5px] bg-[#FAF8F3]" />
      <span className="h-[5px] w-[7px] rounded-[1.5px] bg-[#FAF8F3]" />
    </div>

    {/* Nano Banana 3:2 photo frame */}
    <div className="h-[54px] sm:h-[60px] w-full overflow-hidden rounded-[4px] border border-[#3F3F46] bg-cream">
      <img
        src={src}
        alt={alt}
        draggable={false}
        className="h-full w-full object-cover object-[50%_22%]"
      />
    </div>

    {/* Bottom moving sprocket holes */}
    <div className="flex items-center justify-around pt-[4px]" aria-hidden="true">
      <span className="h-[5px] w-[7px] rounded-[1.5px] bg-[#FAF8F3]" />
      <span className="h-[5px] w-[7px] rounded-[1.5px] bg-[#FAF8F3]" />
      <span className="h-[5px] w-[7px] rounded-[1.5px] bg-[#FAF8F3]" />
    </div>
  </div>
);

/** Continuous moving edge-to-edge 35mm cinema film reel. */
const MovingFilmReel: React.FC<{
  frames: Array<{ src: string; alt: string }>;
  reverse?: boolean;
  paused?: boolean;
}> = ({ frames, reverse = false, paused = false }) => {
  const loop = useMemo(() => [...frames, ...frames], [frames]);

  return (
    <div className="w-full overflow-hidden border-y-[1.5px] border-ink bg-[#18181B] shadow-brutal-xs">
      <div
        className={cn(
          "flex w-max",
          !paused && (reverse ? "animate-marquee-reverse" : "animate-marquee")
        )}
        style={{ animationDuration: reverse ? "18s" : "16s" }}
      >
        {loop.map((frame, idx) => (
          <FilmCell key={idx} src={frame.src} alt={frame.alt} />
        ))}
      </div>
    </div>
  );
};

export const SnapPipelineHero: React.FC<SnapPipelineHeroProps> = ({
  totalPhotos,
  onJumpLatest,
}) => {
  const prefersReduced = useReducedMotion();
  const [beat, setBeat] = useState<Beat>("hunt");
  const [reelSide, setReelSide] = useState<"top" | "bottom">("top");
  const [savedCount, setSavedCount] = useState(1);
  const timersRef = useRef<number[]>([]);

  const clearTimers = () => {
    timersRef.current.forEach((t) => window.clearTimeout(t));
    timersRef.current = [];
  };

  useEffect(() => {
    if (prefersReduced) return;
    const runCycle = (side: "top" | "bottom") => {
      setReelSide(side);
      setBeat("hunt");
      timersRef.current = [
        window.setTimeout(() => setBeat("lock"), 1750),
        window.setTimeout(() => setBeat("carry"), 2500),
        window.setTimeout(() => {
          setBeat("saved");
          setSavedCount((c) => (c >= 99 ? 1 : c + 1));
        }, 3850),
        window.setTimeout(() => {
          runCycle(side === "top" ? "bottom" : "top");
        }, 5150),
      ];
    };
    runCycle("top");
    return clearTimers;
  }, [prefersReduced]);

  const handleTapTrigger = () => {
    if (prefersReduced) return;
    clearTimers();
    const nextSide = reelSide === "top" ? "bottom" : "top";
    setReelSide(nextSide);
    setBeat("lock");
    timersRef.current = [
      window.setTimeout(() => setBeat("carry"), 650),
      window.setTimeout(() => {
        setBeat("saved");
        setSavedCount((c) => (c >= 99 ? 1 : c + 1));
      }, 1900),
      window.setTimeout(() => {
        setReelSide(nextSide === "top" ? "bottom" : "top");
        setBeat("hunt");
      }, 3150),
      window.setTimeout(() => {
        setBeat("lock");
      }, 4900),
    ];
  };

  const activeMatchSrc =
    reelSide === "top"
      ? "/brand/hero/frame-match-1.webp"
      : "/brand/hero/frame-match-2.webp";

  const isCelebrating = beat === "saved" || beat === "carry";

  // Flying mini-bot positions (percent of the stage container)
  const botTarget = useMemo(() => {
    if (beat === "hunt") {
      return {
        left: reelSide === "top" ? "50%" : "44%",
        top: reelSide === "top" ? "26%" : "58%",
        rotate: reelSide === "top" ? -8 : 8,
        scale: 1,
      };
    }
    if (beat === "lock") {
      return {
        left: reelSide === "top" ? "48%" : "48%",
        top: reelSide === "top" ? "25%" : "59%",
        rotate: reelSide === "top" ? -4 : 4,
        scale: 1.08,
      };
    }
    if (beat === "carry") {
      return {
        left: "65%",
        top: "43%",
        rotate: 10,
        scale: 0.96,
      };
    }
    return {
      left: "48%",
      top: "44%",
      rotate: 0,
      scale: 1.04,
    };
  }, [beat, reelSide]);

  return (
    <section
      aria-label="BITSnap animated film reel showcase"
      className="overflow-hidden rounded-[22px] border-[1.5px] border-ink bg-paper shadow-brutal-lg"
    >
      {/* Interactive Warm-Cream Stage */}
      <div
        onPointerDown={handleTapTrigger}
        className="relative h-[326px] sm:h-[346px] w-full overflow-hidden cursor-pointer select-none touch-manipulation"
        style={{
          backgroundImage: "radial-gradient(rgba(24,24,27,0.08) 1px, transparent 1px)",
          backgroundSize: "18px 18px",
        }}
      >
        {/* TOP EDGE-TO-EDGE MOVING 35MM FILM REEL (tilted -3°, scrolling left) */}
        <div className="pointer-events-none absolute -left-8 -right-8 top-[8px] -rotate-[2.8deg] z-10">
          <MovingFilmReel frames={REEL_FRAMES_TOP} paused={Boolean(prefersReduced)} />
        </div>

        {/* BOTTOM EDGE-TO-EDGE MOVING 35MM FILM REEL (tilted +3°, scrolling right) */}
        <div className="pointer-events-none absolute -left-8 -right-8 bottom-[8px] rotate-[2.8deg] z-10">
          <MovingFilmReel frames={REEL_FRAMES_BOTTOM} reverse paused={Boolean(prefersReduced)} />
        </div>

        {/* === LEFT: YOU (Nano Banana waving orange-jacket student, always looking right at bot) === */}
        <motion.div
          animate={
            isCelebrating && !prefersReduced
              ? { y: [0, -6, 0], rotate: [0, 3, -1, 0] }
              : { y: [0, -2, 0] }
          }
          transition={{ duration: isCelebrating ? 0.65 : 2.6, repeat: Infinity, ease: "easeInOut" }}
          className="pointer-events-none absolute left-2 sm:left-4 top-1/2 -translate-y-[48%] z-20 flex flex-col items-center"
        >
          {/* Celebration sparkles */}
          <AnimatePresence>
            {isCelebrating && (
              <>
                <motion.span
                  initial={{ scale: 0, opacity: 0 }}
                  animate={{ scale: 1.1, opacity: 1, rotate: [0, 20, 0] }}
                  exit={{ scale: 0, opacity: 0 }}
                  transition={{ duration: 0.35 }}
                  className="absolute -top-1 left-2 text-lg leading-none text-[#F57E10]"
                  aria-hidden="true"
                >
                  ✦
                </motion.span>
                <motion.span
                  initial={{ scale: 0, opacity: 0 }}
                  animate={{ scale: 1, opacity: 1, y: -5 }}
                  exit={{ scale: 0, opacity: 0 }}
                  transition={{ duration: 0.35, delay: 0.1 }}
                  className="absolute top-1 right-1 text-sm leading-none text-[#18181B]"
                  aria-hidden="true"
                >
                  ✦
                </motion.span>
              </>
            )}
          </AnimatePresence>

          <img
            src="/brand/hero/you-hero.webp"
            alt="You waving happily as BITSnap finds your photos"
            draggable={false}
            className="h-[104px] sm:h-[118px] w-auto object-contain drop-shadow-[2px_3px_0_rgba(24,24,27,0.14)]"
          />
          <span className="-mt-1 rounded-full border-[1.25px] border-ink bg-surface px-2.5 py-[1px] font-display text-[9px] font-bold text-ink shadow-brutal-xs">
            YOU
          </span>
        </motion.div>

        {/* === RIGHT: OPEN BUTTER-YELLOW "MY PHOTOS" FOLDER === */}
        <motion.div
          animate={
            beat === "saved" && !prefersReduced
              ? { scale: [1, 1.15, 0.95, 1] }
              : { scale: 1 }
          }
          transition={{ duration: 0.45, ease: "easeOut" }}
          className="pointer-events-none absolute right-3 sm:right-5 top-1/2 -translate-y-[46%] z-20 flex flex-col items-center"
        >
          {/* Floating +1 badge */}
          <AnimatePresence>
            {beat === "saved" && (
              <motion.span
                initial={{ y: 4, scale: 0.6, opacity: 0 }}
                animate={{ y: -24, scale: 1.08, opacity: 1 }}
                exit={{ y: -38, opacity: 0 }}
                transition={{ duration: 0.65, ease: "easeOut" }}
                className="absolute -top-3 right-0 z-30 rounded-full border-[1.25px] border-ink bg-mint px-2 py-[1px] font-display text-[10px] font-bold text-mint-ink shadow-brutal-xs"
              >
                +1 Saved!
              </motion.span>
            )}
          </AnimatePresence>

          {/* Live folder counter */}
          <span className="absolute -right-1 -top-2 z-20 flex h-6 min-w-[24px] items-center justify-center rounded-full border-[1.5px] border-ink bg-mint px-1 font-display text-[10px] font-bold tabular-nums text-ink shadow-brutal-xs">
            {savedCount}
          </span>

          {/* Folder SVG with real Nano Banana peeking snapshots */}
          <div className="relative h-[74px] w-[92px] sm:h-[82px] sm:w-[100px]">
            {/* Back folder tab */}
            <svg viewBox="0 0 100 80" className="absolute inset-0 h-full w-full" aria-hidden="true">
              <path
                d="M6 18C6 14 9 11 13 11H35L42 19H87C91 19 94 22 94 26V67C94 71 91 74 87 74H13C9 74 6 71 6 67V18Z"
                fill="#EAB308"
                stroke="#18181B"
                strokeWidth="2.5"
                strokeLinejoin="round"
              />
            </svg>

            {/* Peeking miniature Nano Banana matched photos inside */}
            <div className="absolute left-3 top-1.5 h-8 w-11 -rotate-6 overflow-hidden rounded-[4px] border-[1.5px] border-ink bg-cream shadow-sm">
              <img src="/brand/hero/frame-match-1.webp" alt="" className="h-full w-full object-cover" />
            </div>
            <div className="absolute right-3 top-1 h-8 w-11 rotate-6 overflow-hidden rounded-[4px] border-[1.5px] border-ink bg-cream shadow-sm">
              <img src="/brand/hero/frame-match-2.webp" alt="" className="h-full w-full object-cover" />
            </div>

            {/* Front butter-yellow flap */}
            <svg viewBox="0 0 100 80" className="absolute inset-0 h-full w-full" aria-label="My Photos folder">
              <path
                d="M4 31C4 27.5 6.8 25 10.2 25H89.8C93.2 25 96 27.5 96 31L92.5 67C92.1 71 88.9 74 85 74H15C11.1 74 7.9 71 7.5 67L4 31Z"
                fill="#FCE38A"
                stroke="#18181B"
                strokeWidth="2.5"
                strokeLinejoin="round"
              />
              <text
                x="50"
                y="54"
                textAnchor="middle"
                fill="#18181B"
                fontSize="12.5"
                fontWeight="700"
                fontFamily="Space Grotesk, sans-serif"
              >
                My Photos
              </text>
            </svg>
          </div>
        </motion.div>

        {/* === CENTER: FLYING CUTE MINI AI BOT (Nano Banana transparent sprite!) === */}
        <motion.div
          animate={
            prefersReduced
              ? { left: "44%", top: "42%", rotate: 0, scale: 1 }
              : {
                  left: beat === "hunt"
                    ? reelSide === "top"
                      ? ["32%", "48%", "41%"]
                      : ["48%", "34%", "44%"]
                    : botTarget.left,
                  top: botTarget.top,
                  rotate: botTarget.rotate,
                  scale: botTarget.scale,
                }
          }
          transition={
            beat === "hunt"
              ? { duration: 1.7, ease: "easeInOut" }
              : beat === "carry"
              ? { duration: 1.05, ease: [0.22, 1, 0.36, 1] }
              : { type: "spring", stiffness: 280, damping: 22 }
          }
          className="pointer-events-none absolute z-30 -translate-x-1/2 -translate-y-1/2"
        >
          <img
            src="/brand/hero/bot-mini.webp"
            alt="Cute mini AI bot scanning the film reels"
            draggable={false}
            className="h-[62px] sm:h-[70px] w-auto object-contain drop-shadow-[2px_3px_0_rgba(24,24,27,0.16)]"
          />
          {/* Subtle live search pulse while hunting */}
          {beat === "hunt" && !prefersReduced && (
            <span className="absolute right-0 top-2 h-5 w-5 rounded-full border-2 border-[#2563EB] opacity-75 animate-ping" />
          )}
        </motion.div>

        {/* === LIFTED & DRAGGED MATCHED GROUP PHOTO (with blue box, 98% pill & mouse cursor) === */}
        <AnimatePresence>
          {(beat === "lock" || beat === "carry") && !prefersReduced && (
            <motion.div
              key={`carry-${reelSide}-${savedCount}`}
              initial={{
                left: "52%",
                top: reelSide === "top" ? "15%" : "82%",
                scale: 0.72,
                rotate: reelSide === "top" ? -5 : 5,
                opacity: 0,
              }}
              animate={
                beat === "lock"
                  ? {
                      left: "56%",
                      top: reelSide === "top" ? "21%" : "72%",
                      scale: 1,
                      rotate: 0,
                      opacity: 1,
                    }
                  : {
                      left: "79%",
                      top: "48%",
                      scale: 0.62,
                      rotate: 9,
                      opacity: 1,
                    }
              }
              exit={{ scale: 0.15, opacity: 0, y: 8 }}
              transition={{
                duration: beat === "carry" ? 1.0 : 0.32,
                ease: [0.22, 1, 0.36, 1],
              }}
              className="pointer-events-none absolute z-40 -translate-x-1/2 -translate-y-1/2"
            >
              {/* Clean 98% Match pill perched neatly ABOVE the card (never obscured!) */}
              <span className="absolute -top-3.5 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-full border-[1.25px] border-ink bg-butter px-2 py-[1px] font-display text-[9px] font-bold text-ink shadow-brutal-xs">
                98% MATCH
              </span>

              <div className="relative h-[60px] w-[92px] sm:h-[66px] sm:w-[100px] overflow-hidden rounded-lg border-[2px] border-[#2563EB] bg-cream shadow-brutal">
                <img
                  src={activeMatchSrc}
                  alt="Matched group photo"
                  className="h-full w-full object-cover object-[50%_22%]"
                />
                <span className="absolute right-1 top-1 flex h-4 w-4 items-center justify-center rounded-full border border-ink bg-mint">
                  <Check className="h-2.5 w-2.5 text-ink stroke-[3]" />
                </span>
              </div>

              {/* Crisp mouse pointer dragging the photo */}
              <svg
                viewBox="0 0 24 24"
                className="absolute -bottom-3 -right-3 h-6 w-6 drop-shadow-[1.5px_1.5px_0_#18181B]"
              >
                <path
                  d="M4 3L20 11L12.5 13L9.5 20L4 3Z"
                  fill="#FFFFFF"
                  stroke="#18181B"
                  strokeWidth="2.2"
                  strokeLinejoin="round"
                />
              </svg>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* Clean Bottom Caption Bar */}
      <div className="flex items-center justify-between gap-2 border-t-[1.5px] border-ink bg-surface px-3.5 py-2.5">
        <div className="flex items-center gap-2 min-w-0">
          <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full border-[1.25px] border-ink bg-mint px-2.5 py-0.5 font-display text-[10px] font-bold text-ink tabular-nums">
            <span className="h-1.5 w-1.5 rounded-full bg-mint-ink animate-pulse" />
            {totalPhotos > 0 ? `${totalPhotos.toLocaleString()} live` : "BITSnap AI"}
          </span>
          <p className="truncate text-[11px] font-semibold text-muted">
            One selfie · every group shot saved
          </p>
        </div>

        {onJumpLatest && (
          <button
            type="button"
            onClick={onJumpLatest}
            className="inline-flex shrink-0 items-center gap-0.5 rounded-full border-[1.25px] border-ink bg-butter px-3 py-1 font-display text-[11px] font-bold text-ink shadow-brutal-xs hover:bg-butter-hover active:translate-x-[1px] active:translate-y-[1px]"
          >
            <span>Try now</span>
            <ArrowUpRight className="h-3 w-3" />
          </button>
        )}
      </div>
    </section>
  );
};
