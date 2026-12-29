import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { ArrowUpRight, Check } from "lucide-react";
import type { HighlightPhoto } from "../api";
import { cn } from "../lib/utils";

interface SnapPipelineHeroProps {
  highlights: HighlightPhoto[];
  totalPhotos: number;
  onJumpLatest?: () => void;
}

type WorkerBeat = "hunt" | "lock" | "carry";

interface RotatingPhrase {
  id: string;
  text: string;
  tag: string;
  isPhotoCount?: boolean;
}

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

const ROTATING_PHRASES: RotatingPhrase[] = [
  { id: "live-count", text: "PHOTOS", tag: "LIVE INDEX · 99%", isPhotoCount: true },
  { id: "in-5-secs", text: "YOU IN 5 SECS", tag: "INSTANT · 5s" },
  { id: "your-gang", text: "YOUR GANG NOW", tag: "GROUP SHOT · 98%" },
  { id: "every-candid", text: "EVERY CANDID", tag: "UNPOSED · 99%" },
  { id: "best-angles", text: "YOUR BEST ANGLES", tag: "3D FACE-LOCK" },
  { id: "stage-moments", text: "STAGE MOMENTS", tag: "SPOTLIGHT · HD" },
  { id: "group-pic", text: "EVERY GROUP PIC", tag: "SQUAD · 1-TAP" },
  { id: "campus-memories", text: "CAMPUS MEMORIES", tag: "BITSoM · HD" },
  { id: "hd-original", text: "EVERY HD ORIGINAL", tag: "FULL-RES · .ZIP" },
];

function useCountUp(
  target: number,
  durationMs: number,
  triggerKey: number,
  disabled: boolean
): number {
  const [value, setValue] = useState(disabled ? target : 0);

  useEffect(() => {
    if (disabled || target <= 0) {
      setValue(target);
      return;
    }
    let rafId = 0;
    const start = performance.now();
    setValue(0);

    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / durationMs);
      const eased = 1 - Math.pow(1 - t, 3);
      setValue(Math.round(eased * target));
      if (t < 1) {
        rafId = window.requestAnimationFrame(tick);
      }
    };

    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [target, durationMs, triggerKey, disabled]);

  return value;
}

/** Single 35mm cinema frame cell with its OWN sprocket holes + black borders,
 *  so the entire perforated film strip physically rolls together! */
const FilmCell: React.FC<{ src: string; alt: string }> = ({ src, alt }) => (
  <div className="flex w-[96px] sm:w-[116px] lg:w-[158px] xl:w-[182px] shrink-0 flex-col bg-[#18181B] px-[4px] lg:px-[6px] py-[4px] lg:py-[6px]">
    <div className="flex items-center justify-around pb-[4px] lg:pb-[6px]" aria-hidden="true">
      <span className="h-[5px] w-[7px] lg:h-[7px] lg:w-[10px] rounded-[1.5px] bg-[#FAF8F3]" />
      <span className="h-[5px] w-[7px] lg:h-[7px] lg:w-[10px] rounded-[1.5px] bg-[#FAF8F3]" />
      <span className="h-[5px] w-[7px] lg:h-[7px] lg:w-[10px] rounded-[1.5px] bg-[#FAF8F3]" />
    </div>
    <div className="h-[52px] sm:h-[64px] lg:h-[88px] xl:h-[102px] w-full overflow-hidden rounded-[4px] lg:rounded-[6px] border border-[#3F3F46] bg-cream">
      <img
        src={src}
        alt={alt}
        draggable={false}
        className="h-full w-full object-cover object-[50%_22%]"
      />
    </div>
    <div className="flex items-center justify-around pt-[4px] lg:pt-[6px]" aria-hidden="true">
      <span className="h-[5px] w-[7px] lg:h-[7px] lg:w-[10px] rounded-[1.5px] bg-[#FAF8F3]" />
      <span className="h-[5px] w-[7px] lg:h-[7px] lg:w-[10px] rounded-[1.5px] bg-[#FAF8F3]" />
      <span className="h-[5px] w-[7px] lg:h-[7px] lg:w-[10px] rounded-[1.5px] bg-[#FAF8F3]" />
    </div>
  </div>
);

/** Continuous moving edge-to-edge 35mm cinema film reel. */
const MovingFilmReel: React.FC<{
  frames: Array<{ src: string; alt: string }>;
  reverse?: boolean;
  paused?: boolean;
}> = ({ frames, reverse = false, paused = false }) => {
  const loop = useMemo(() => [...frames, ...frames, ...frames, ...frames], [frames]);
  return (
    <div className="w-full overflow-hidden border-y-[1.5px] border-ink bg-[#18181B] shadow-brutal-xs">
      <div
        className={cn(
          "flex w-max",
          !paused && (reverse ? "animate-marquee-reverse" : "animate-marquee")
        )}
        style={{ animationDuration: reverse ? "28s" : "24s" }}
      >
        {loop.map((frame, idx) => (
          <FilmCell key={idx} src={frame.src} alt={frame.alt} />
        ))}
      </div>
    </div>
  );
};

interface BoxRect {
  left: number;
  top: number;
  width: number;
  height: number;
}

/** Full-width dark Figma-inspired artboard where bold blue "FIND" stays constant on one line
 *  while the rotating phrase beside it shuffles every 2 seconds inside a live morphing Figma
 *  selection box (starting with a 0 -> actual totalPhotos count-up in 1.5s). */
const FigmaDynamicCenterBox: React.FC<{
  phrase: RotatingPhrase;
  animatedPhotoCount: number;
  prefersReduced: boolean;
}> = ({ phrase, animatedPhotoCount, prefersReduced }) => {
  const stageRef = useRef<HTMLDivElement | null>(null);
  const targetRef = useRef<HTMLDivElement | null>(null);
  const [box, setBox] = useState<BoxRect | null>(null);

  const measureTarget = () => {
    const container = stageRef.current;
    const el = targetRef.current;
    if (!container || !el) return;
    const cRect = container.getBoundingClientRect();
    const wRect = el.getBoundingClientRect();
    const padX = 10;
    const padY = 6;
    setBox({
      left: wRect.left - cRect.left - padX,
      top: wRect.top - cRect.top - padY,
      width: wRect.width + padX * 2,
      height: wRect.height + padY * 2,
    });
  };

  useLayoutEffect(() => {
    measureTarget();
    const raf = window.requestAnimationFrame(measureTarget);
    const t = window.setTimeout(measureTarget, 120);
    window.addEventListener("resize", measureTarget);
    return () => {
      window.cancelAnimationFrame(raf);
      window.clearTimeout(t);
      window.removeEventListener("resize", measureTarget);
    };
  }, [phrase.id, animatedPhotoCount]);

  const dimW = box ? Math.round(box.width) : 220;
  const dimH = box ? Math.round(box.height) : 48;
  const posX = box ? Math.max(0, Math.round(box.left)) : 16;
  const posY = box ? Math.max(0, Math.round(box.top)) : 12;

  return (
    <div className="w-full overflow-hidden rounded-[18px] lg:rounded-[24px] border-[2px] border-ink bg-[#121218] shadow-[4px_4px_0_#F57E10] lg:shadow-[7px_7px_0_#F57E10]">
      {/* Mini Figma Frame Header Chrome */}
      <div className="flex items-center justify-between gap-2 border-b border-white/10 bg-[#1A1A23] px-2.5 lg:px-5 py-1 lg:py-2">
        <div className="flex items-center gap-1.5 min-w-0">
          <span className="font-mono text-[9px] lg:text-[12px] font-bold text-[#60A5FA]">#</span>
          <span className="truncate font-mono text-[8.5px] sm:text-[9.5px] lg:text-[12px] font-semibold tracking-wide text-white/80">
            Frame 1 · youFinder
          </span>
        </div>
        <div className="flex items-center gap-2 shrink-0 font-mono text-[8px] sm:text-[9px] lg:text-[11px] tabular-nums text-white/55">
          <span className="hidden md:inline text-white/40">AUTO-LAYOUT</span>
          <span className="hidden sm:inline">X:{posX}</span>
          <span className="hidden sm:inline">Y:{posY}</span>
          <span className="inline-flex items-center gap-1 rounded bg-[#2563EB]/25 px-1.5 lg:px-2 py-[1px] lg:py-[2px] text-[#93C5FD] font-bold">
            <span className="h-1.5 w-1.5 rounded-full bg-[#34D399]" />
            LIVE
          </span>
        </div>
      </div>

      {/* Live Figma Canvas Area filling full central width & height */}
      <div
        ref={stageRef}
        className="relative flex min-h-[168px] sm:min-h-[208px] lg:min-h-[290px] xl:min-h-[330px] w-full flex-col items-center justify-center overflow-hidden px-3 py-8 sm:px-6 sm:py-10 lg:px-10 lg:py-12"
        style={{
          backgroundImage:
            "radial-gradient(rgba(255,255,255,0.11) 1px, transparent 1px)",
          backgroundSize: "14px 14px",
        }}
      >
        {/* Subtle ambient blue glow behind constant FIND */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute left-1/4 top-1/2 h-32 w-48 -translate-y-1/2 rounded-full bg-[#3B82F6]/12 blur-3xl"
        />

        {/* Red/Pink Figma Smart-Guide Alignment Crosshairs tracking the rotating phrase */}
        {box && (
          <>
            <motion.div
              aria-hidden="true"
              animate={{ top: box.top + box.height / 2 }}
              transition={
                prefersReduced
                  ? { duration: 0 }
                  : { type: "spring", stiffness: 360, damping: 28, mass: 0.7 }
              }
              className="pointer-events-none absolute inset-x-0 h-[1px] border-t border-dashed border-[#F43F5E]/45"
            />
            <motion.div
              aria-hidden="true"
              animate={{ left: box.left + box.width / 2 }}
              transition={
                prefersReduced
                  ? { duration: 0 }
                  : { type: "spring", stiffness: 360, damping: 28, mass: 0.7 }
              }
              className="pointer-events-none absolute inset-y-0 w-[1px] border-l border-dashed border-[#F43F5E]/45"
            />
          </>
        )}

        {/* LIVE MORPHING FIGMA BLUE SELECTION FRAME dynamically resizing to the rotating phrase */}
        {box && (
          <motion.div
            aria-hidden="true"
            initial={false}
            animate={{
              left: box.left,
              top: box.top,
              width: box.width,
              height: box.height,
            }}
            transition={
              prefersReduced
                ? { duration: 0 }
                : { type: "spring", stiffness: 340, damping: 26, mass: 0.65 }
            }
            className="pointer-events-none absolute z-10 border-[1.75px] lg:border-[2px] border-[#3B82F6] bg-[#3B82F6]/[0.16]"
          >
            {/* Top-left dynamic Figma tag pill */}
            <motion.span
              key={phrase.tag}
              initial={prefersReduced ? false : { opacity: 0, y: 3, scale: 0.92 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              transition={{ duration: 0.18 }}
              className="absolute -top-[18px] lg:-top-[22px] -left-[1.5px] whitespace-nowrap rounded-[3px] bg-[#2563EB] px-1.5 lg:px-2 py-[1.5px] lg:py-[2px] font-mono text-[7px] sm:text-[8.5px] lg:text-[10.5px] font-bold tracking-wider text-white shadow-sm"
            >
              {phrase.tag}
            </motion.span>

            {/* Crisp 4 corner Figma resize handles */}
            <span className="absolute -left-[4px] -top-[4px] h-[7px] w-[7px] lg:h-[9px] lg:w-[9px] border-[1.5px] border-[#3B82F6] bg-white" />
            <span className="absolute -right-[4px] -top-[4px] h-[7px] w-[7px] lg:h-[9px] lg:w-[9px] border-[1.5px] border-[#3B82F6] bg-white" />
            <span className="absolute -bottom-[4px] -left-[4px] h-[7px] w-[7px] lg:h-[9px] lg:w-[9px] border-[1.5px] border-[#3B82F6] bg-white" />
            <span className="absolute -bottom-[4px] -right-[4px] h-[7px] w-[7px] lg:h-[9px] lg:w-[9px] border-[1.5px] border-[#3B82F6] bg-white" />

            {/* Live bottom-center Figma W × H pixel dimension pill */}
            <span className="absolute -bottom-[17px] lg:-bottom-[22px] left-1/2 -translate-x-1/2 whitespace-nowrap rounded-[3px] bg-[#2563EB] px-1.5 lg:px-2 py-[1px] lg:py-[2px] font-mono text-[7px] sm:text-[8px] lg:text-[10px] font-bold tabular-nums text-white shadow-sm">
              {dimW} × {dimH}
            </span>

            {/* Animated Multiplayer Figma Cursor tugging the bottom-right corner handle */}
            <motion.div
              key={`cur-${phrase.id}`}
              animate={
                prefersReduced
                  ? undefined
                  : { x: [8, 0, 3, 0], y: [6, 0, 2, 0] }
              }
              transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
              className="absolute -bottom-[19px] -right-[22px] lg:-bottom-[24px] lg:-right-[28px] z-20 flex items-start"
            >
              <svg
                viewBox="0 0 24 24"
                className="h-4 w-4 sm:h-[18px] sm:w-[18px] lg:h-6 lg:w-6 drop-shadow-[1px_1.5px_0_rgba(0,0,0,0.8)]"
              >
                <path
                  d="M4 3L20 11L12.5 13L9.5 20L4 3Z"
                  fill="#FFE047"
                  stroke="#18181B"
                  strokeWidth="2.2"
                  strokeLinejoin="round"
                />
              </svg>
              <span className="-ml-1 mt-2.5 lg:mt-3.5 rounded-[3px] border border-ink bg-[#F57E10] px-1 lg:px-1.5 py-[0.5px] font-mono text-[7px] lg:text-[9px] font-extrabold tracking-tight text-white shadow-sm">
                AI
              </span>
            </motion.div>
          </motion.div>
        )}

        {/* SINGLE-LINE EDITORIAL LOCKUP: Fixed-Position Larger Blue "FIND" + Shuffling Phrase */}
        <div className="relative z-20 flex w-full max-w-[238px] sm:max-w-[380px] md:max-w-[460px] lg:max-w-[560px] xl:max-w-[680px] items-baseline justify-start gap-2 sm:gap-3 lg:gap-4 whitespace-nowrap">
          <span className="shrink-0 font-display text-[18px] sm:text-[28px] md:text-[34px] lg:text-[48px] xl:text-[60px] font-black uppercase leading-none tracking-[-0.03em] text-[#60A5FA] drop-shadow-[0_0_20px_rgba(96,165,250,0.4)]">
            FIND
          </span>

          <div ref={targetRef} className="inline-flex items-baseline">
            <AnimatePresence mode="wait">
              <motion.span
                key={phrase.id}
                initial={prefersReduced ? false : { opacity: 0, y: 12, filter: "blur(4px)" }}
                animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
                exit={prefersReduced ? undefined : { opacity: 0, y: -12, filter: "blur(4px)" }}
                transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
                className="inline-block font-display text-[13.5px] sm:text-[21px] md:text-[25px] lg:text-[36px] xl:text-[44px] font-black uppercase leading-none tracking-[-0.02em] text-[#FFE047] tabular-nums whitespace-nowrap"
              >
                {phrase.isPhotoCount
                  ? `IN ${animatedPhotoCount.toLocaleString()}+ PHOTOS`
                  : phrase.text}
              </motion.span>
            </AnimatePresence>
          </div>
        </div>
      </div>
    </div>
  );
};

export const SnapPipelineHero: React.FC<SnapPipelineHeroProps> = ({
  totalPhotos,
  onJumpLatest,
}) => {
  const prefersReduced = useReducedMotion();
  const [topBeat, setTopBeat] = useState<WorkerBeat>("hunt");
  const [botBeat, setBotBeat] = useState<WorkerBeat>("hunt");
  const [phraseIdx, setPhraseIdx] = useState(0);
  const [countRunKey, setCountRunKey] = useState(0);
  const [savedCount, setSavedCount] = useState(2);
  const [folderPulseKey, setFolderPulseKey] = useState(0);
  const [topSeq, setTopSeq] = useState(0);
  const [botSeq, setBotSeq] = useState(0);
  const timersRef = useRef<number[]>([]);

  const targetPhotoCount = totalPhotos > 0 ? totalPhotos : 1000;
  const animatedHeroPhotos = useCountUp(
    targetPhotoCount,
    1500,
    countRunKey,
    Boolean(prefersReduced)
  );
  const animatedBarPhotos = useCountUp(
    totalPhotos,
    1500,
    0,
    Boolean(prefersReduced)
  );

  const registerSave = () => {
    setSavedCount((c) => (c >= 99 ? 1 : c + 1));
    setFolderPulseKey((k) => k + 1);
  };

  // Shuffle to the next phrase every 2 seconds while keeping FIND constant
  useEffect(() => {
    if (prefersReduced) return;
    const id = window.setInterval(() => {
      setPhraseIdx((prev) => {
        const next = (prev + 1) % ROTATING_PHRASES.length;
        if (next === 0) {
          setCountRunKey((k) => k + 1);
        }
        return next;
      });
    }, 2000);
    return () => window.clearInterval(id);
  }, [prefersReduced]);

  // Dual out-of-phase reel hunter bots working side by side!
  useEffect(() => {
    if (prefersReduced) return;

    const CYCLE_MS = 5200;

    const startTopLoop = () => {
      setTopBeat("hunt");
      timersRef.current.push(
        window.setTimeout(() => {
          setTopSeq((s) => s + 1);
          setTopBeat("lock");
        }, 1600),
        window.setTimeout(() => setTopBeat("carry"), 2350),
        window.setTimeout(() => {
          setTopBeat("hunt");
          registerSave();
        }, 3550)
      );
    };

    const startBottomLoop = () => {
      setBotBeat("hunt");
      timersRef.current.push(
        window.setTimeout(() => {
          setBotSeq((s) => s + 1);
          setBotBeat("lock");
        }, 1600),
        window.setTimeout(() => setBotBeat("carry"), 2350),
        window.setTimeout(() => {
          setBotBeat("hunt");
          registerSave();
        }, 3550)
      );
    };

    startTopLoop();
    const topInterval = window.setInterval(startTopLoop, CYCLE_MS);

    // Offset bottom bot by half a cycle so both bots continuously feed My Photos!
    let botInterval: number | undefined;
    const botStarter = window.setTimeout(() => {
      startBottomLoop();
      botInterval = window.setInterval(startBottomLoop, CYCLE_MS);
    }, CYCLE_MS / 2);

    return () => {
      window.clearInterval(topInterval);
      window.clearTimeout(botStarter);
      if (botInterval) window.clearInterval(botInterval);
      timersRef.current.forEach((t) => window.clearTimeout(t));
      timersRef.current = [];
    };
  }, [prefersReduced]);

  const handleTapStage = () => {
    setPhraseIdx((prev) => {
      const next = (prev + 1) % ROTATING_PHRASES.length;
      if (next === 0) {
        setCountRunKey((k) => k + 1);
      }
      return next;
    });
  };

  const activePhrase = ROTATING_PHRASES[phraseIdx];

  return (
    <section
      aria-label="youFinder animated AI bot squad showcase"
      className="w-full overflow-hidden border-y-[2.5px] border-ink bg-drafting-grid shadow-[0_5px_0_#18181B]"
    >
      {/* Interactive Full-Screen Drafting-Grid Stage (mobile + desktop) */}
      <div
        onPointerDown={handleTapStage}
        className="bg-drafting-grid relative h-[432px] sm:h-[500px] lg:h-[calc(100dvh-132px)] lg:min-h-[560px] lg:max-h-[760px] w-full overflow-hidden cursor-pointer select-none touch-manipulation"
      >
        {/* TOP EDGE-TO-EDGE MOVING 35MM FILM REEL (tilted -1.8°, scrolling left) */}
        <div className="pointer-events-none absolute -left-10 -right-10 top-[6px] lg:top-[12px] -rotate-[2.2deg] lg:-rotate-[1.4deg] z-10">
          <MovingFilmReel frames={REEL_FRAMES_TOP} paused={Boolean(prefersReduced)} />
        </div>

        {/* BOTTOM EDGE-TO-EDGE MOVING 35MM FILM REEL (tilted +1.8°, scrolling right) */}
        <div className="pointer-events-none absolute -left-10 -right-10 bottom-[6px] lg:bottom-[12px] rotate-[2.2deg] lg:rotate-[1.4deg] z-10">
          <MovingFilmReel frames={REEL_FRAMES_BOTTOM} reverse paused={Boolean(prefersReduced)} />
        </div>

        {/* === CENTER FULL-SPACE LIVE FIGMA ARTBOARD (edge-to-edge between Selfie & My Photos) === */}
        <div className="pointer-events-none absolute left-[76px] right-[80px] sm:left-[114px] sm:right-[122px] lg:left-[186px] lg:right-[198px] xl:left-[218px] xl:right-[230px] top-1/2 -translate-y-1/2 z-10 flex items-center justify-center">
          <FigmaDynamicCenterBox
            phrase={activePhrase}
            animatedPhotoCount={animatedHeroPhotos}
            prefersReduced={Boolean(prefersReduced)}
          />
        </div>

        {/* === LEFT: SOLID OPAQUE "YOUR SELFIE" REFERENCE CARD (static, scanned by Bot A!) === */}
        <div className="pointer-events-none absolute left-2 sm:left-4 lg:left-6 xl:left-8 top-1/2 -translate-y-1/2 z-20">
          <div className="-rotate-3 rounded-xl lg:rounded-2xl border-[1.75px] lg:border-[2.25px] border-ink bg-surface p-1 pb-1.5 lg:p-2 lg:pb-2.5 shadow-brutal-sm lg:shadow-brutal w-[66px] sm:w-[90px] lg:w-[144px] xl:w-[164px]">
            <div className="relative aspect-[4/5] w-full overflow-hidden rounded-lg lg:rounded-xl border border-ink bg-[#FFF1DE]">
              <img
                src="/brand/hero/you-ref.webp"
                alt="Reference selfie photo being scanned by the AI bot"
                draggable={false}
                className="h-full w-full object-cover object-top"
              />
              {/* Crisp Blue AI Face-Lock Corner Brackets */}
              <div className="absolute inset-1.5 lg:inset-2.5 pointer-events-none" aria-hidden="true">
                <span className="absolute left-0 top-0 h-2.5 w-2.5 lg:h-4 lg:w-4 border-l-2 border-t-2 border-[#2563EB]" />
                <span className="absolute right-0 top-0 h-2.5 w-2.5 lg:h-4 lg:w-4 border-r-2 border-t-2 border-[#2563EB]" />
                <span className="absolute bottom-2 left-0 h-2.5 w-2.5 lg:h-4 lg:w-4 border-b-2 border-l-2 border-[#2563EB]" />
                <span className="absolute bottom-2 right-0 h-2.5 w-2.5 lg:h-4 lg:w-4 border-b-2 border-r-2 border-[#2563EB]" />
              </div>
              {/* Continuous gentle scan beam over the reference face */}
              {!prefersReduced && (
                <div
                  aria-hidden="true"
                  className="animate-scan-beam absolute inset-x-1 h-[2.5px] lg:h-[3px] rounded-full bg-[#2563EB] shadow-[0_0_8px_#3B82F6]"
                />
              )}
            </div>
            <p className="mt-1 lg:mt-2 text-center font-display text-[7.5px] sm:text-[9px] lg:text-[12px] font-bold tracking-wider text-ink">
              YOUR SELFIE
            </p>
          </div>
          {/* Small REF badge perched on corner */}
          <span className="absolute -top-2 -right-1 lg:-top-3 lg:-right-2 rounded-full border-[1.25px] border-ink bg-lavender px-1.5 lg:px-2.5 py-[1px] lg:py-0.5 font-display text-[7.5px] lg:text-[11px] font-bold text-ink shadow-brutal-xs">
            REF
          </span>
        </div>

        {/* === BOT A: REFERENCE SCANNER BOT (perched at lower corner of YOUR SELFIE) === */}
        <motion.div
          animate={
            prefersReduced
              ? undefined
              : { y: [-3, 3, -3], rotate: [-4, 4, -4] }
          }
          transition={{ duration: 2.2, repeat: Infinity, ease: "easeInOut" }}
          className="pointer-events-none absolute left-[48px] sm:left-[72px] lg:left-[132px] xl:left-[154px] top-[69%] -translate-y-1/2 z-30"
        >
          <img
            src="/brand/hero/bot-mini.webp"
            alt="AI bot scanning your reference selfie"
            draggable={false}
            className="h-[38px] sm:h-[48px] lg:h-[66px] w-auto scale-x-[-1] object-contain drop-shadow-[1px_2px_0_rgba(24,24,27,0.18)]"
          />
          {!prefersReduced && (
            <span className="absolute left-0 top-1 h-3 w-3 lg:h-4 lg:w-4 rounded-full border-2 border-[#2563EB] opacity-70 animate-ping" />
          )}
        </motion.div>

        {/* === BOT B: TOP REEL HUNTER BOT === */}
        <motion.div
          animate={
            prefersReduced
              ? { left: "50%", top: "21%", rotate: 0 }
              : topBeat === "hunt"
              ? { left: ["34%", "58%", "46%"], top: ["21%", "19%", "21%"], rotate: [-6, 6, -3] }
              : topBeat === "lock"
              ? { left: "48%", top: "20%", rotate: -3, scale: 1.08 }
              : { left: "76%", top: "38%", rotate: 10, scale: 0.96 }
          }
          transition={
            topBeat === "hunt"
              ? { duration: 1.55, ease: "easeInOut" }
              : topBeat === "carry"
              ? { duration: 1.05, ease: [0.22, 1, 0.36, 1] }
              : { type: "spring", stiffness: 280, damping: 20 }
          }
          className="pointer-events-none absolute z-30 -translate-x-1/2 -translate-y-1/2"
        >
          <img
            src="/brand/hero/bot-mini.webp"
            alt="AI bot scanning top film reel"
            draggable={false}
            className="h-[42px] sm:h-[52px] lg:h-[68px] w-auto object-contain drop-shadow-[1.5px_2.5px_0_rgba(24,24,27,0.18)]"
          />
        </motion.div>

        {/* === BOT C: BOTTOM REEL HUNTER BOT (subtle mint/aqua hue tint for playful squad variety!) === */}
        <motion.div
          animate={
            prefersReduced
              ? { left: "50%", top: "78%", rotate: 0 }
              : botBeat === "hunt"
              ? { left: ["58%", "34%", "46%"], top: ["78%", "80%", "78%"], rotate: [6, -6, 3] }
              : botBeat === "lock"
              ? { left: "49%", top: "79%", rotate: 4, scale: 1.08 }
              : { left: "75%", top: "60%", rotate: -10, scale: 0.96 }
          }
          transition={
            botBeat === "hunt"
              ? { duration: 1.55, ease: "easeInOut" }
              : botBeat === "carry"
              ? { duration: 1.05, ease: [0.22, 1, 0.36, 1] }
              : { type: "spring", stiffness: 280, damping: 20 }
          }
          className="pointer-events-none absolute z-30 -translate-x-1/2 -translate-y-1/2"
        >
          <img
            src="/brand/hero/bot-mini.webp"
            alt="AI bot scanning bottom film reel"
            draggable={false}
            style={{ filter: "hue-rotate(-75deg) saturate(1.1)" }}
            className="h-[42px] sm:h-[52px] lg:h-[68px] w-auto object-contain drop-shadow-[1.5px_2.5px_0_rgba(24,24,27,0.18)]"
          />
        </motion.div>

        {/* === MATCHED PHOTO #1 (dragged from TOP reel by Bot B) === */}
        <AnimatePresence>
          {(topBeat === "lock" || topBeat === "carry") && !prefersReduced && (
            <motion.div
              key={`top-drag-${topSeq}`}
              initial={{ left: "52%", top: "15%", scale: 0.65, rotate: -6, opacity: 0 }}
              animate={
                topBeat === "lock"
                  ? { left: "56%", top: "21%", scale: 0.95, rotate: 0, opacity: 1 }
                  : { left: "84%", top: "46%", scale: 0.56, rotate: 8, opacity: 1 }
              }
              exit={{ scale: 0.15, opacity: 0 }}
              transition={{ duration: topBeat === "carry" ? 1.0 : 0.3, ease: [0.22, 1, 0.36, 1] }}
              className="pointer-events-none absolute z-40 -translate-x-1/2 -translate-y-1/2"
            >
              <span className="absolute -top-3.5 lg:-top-5 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-full border-[1.25px] border-ink bg-butter px-2 lg:px-2.5 py-[1px] lg:py-0.5 font-display text-[9px] lg:text-[11px] font-bold text-ink shadow-brutal-xs">
                98% MATCH
              </span>
              <div className="relative h-[50px] w-[76px] lg:h-[76px] lg:w-[116px] overflow-hidden rounded-lg lg:rounded-xl border-[2px] border-[#2563EB] bg-cream shadow-brutal">
                <img
                  src="/brand/hero/frame-match-1.webp"
                  alt="Matched top reel photo"
                  className="h-full w-full object-cover object-[50%_22%]"
                />
                <span className="absolute right-1 top-1 flex h-4 w-4 lg:h-5 lg:w-5 items-center justify-center rounded-full border border-ink bg-mint">
                  <Check className="h-2.5 w-2.5 lg:h-3 lg:w-3 text-ink stroke-[3]" />
                </span>
              </div>
              <svg viewBox="0 0 24 24" className="absolute -bottom-3 -right-3 h-5 w-5 lg:h-6 lg:w-6 drop-shadow-[1px_1px_0_#18181B]">
                <path d="M4 3L20 11L12.5 13L9.5 20L4 3Z" fill="#FFFFFF" stroke="#18181B" strokeWidth="2.2" strokeLinejoin="round" />
              </svg>
            </motion.div>
          )}
        </AnimatePresence>

        {/* === MATCHED PHOTO #2 (dragged from BOTTOM reel by Bot C) === */}
        <AnimatePresence>
          {(botBeat === "lock" || botBeat === "carry") && !prefersReduced && (
            <motion.div
              key={`bot-drag-${botSeq}`}
              initial={{ left: "52%", top: "85%", scale: 0.65, rotate: 6, opacity: 0 }}
              animate={
                botBeat === "lock"
                  ? { left: "57%", top: "78%", scale: 0.95, rotate: 0, opacity: 1 }
                  : { left: "85%", top: "53%", scale: 0.56, rotate: -8, opacity: 1 }
              }
              exit={{ scale: 0.15, opacity: 0 }}
              transition={{ duration: botBeat === "carry" ? 1.0 : 0.3, ease: [0.22, 1, 0.36, 1] }}
              className="pointer-events-none absolute z-40 -translate-x-1/2 -translate-y-1/2"
            >
              <span className="absolute -top-3.5 lg:-top-5 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-full border-[1.25px] border-ink bg-mint px-2 lg:px-2.5 py-[1px] lg:py-0.5 font-display text-[9px] lg:text-[11px] font-bold text-ink shadow-brutal-xs">
                97% MATCH
              </span>
              <div className="relative h-[50px] w-[76px] lg:h-[76px] lg:w-[116px] overflow-hidden rounded-lg lg:rounded-xl border-[2px] border-[#2563EB] bg-cream shadow-brutal">
                <img
                  src="/brand/hero/frame-match-2.webp"
                  alt="Matched bottom reel photo"
                  className="h-full w-full object-cover object-[50%_22%]"
                />
                <span className="absolute right-1 top-1 flex h-4 w-4 lg:h-5 lg:w-5 items-center justify-center rounded-full border border-ink bg-mint">
                  <Check className="h-2.5 w-2.5 lg:h-3 lg:w-3 text-ink stroke-[3]" />
                </span>
              </div>
              <svg viewBox="0 0 24 24" className="absolute -bottom-3 -right-3 h-5 w-5 lg:h-6 lg:w-6 drop-shadow-[1px_1px_0_#18181B]">
                <path d="M4 3L20 11L12.5 13L9.5 20L4 3Z" fill="#FCE38A" stroke="#18181B" strokeWidth="2.2" strokeLinejoin="round" />
              </svg>
            </motion.div>
          )}
        </AnimatePresence>

        {/* === RIGHT: OPEN BUTTER-YELLOW "MY PHOTOS" FOLDER === */}
        <motion.div
          key={`folder-wrap-${folderPulseKey > 0 ? "active" : "idle"}`}
          animate={
            folderPulseKey > 0 && !prefersReduced
              ? { scale: [1, 1.13, 0.96, 1] }
              : { scale: 1 }
          }
          transition={{ duration: 0.4, ease: "easeOut" }}
          className="pointer-events-none absolute right-2 sm:right-4 lg:right-6 xl:right-8 top-1/2 -translate-y-1/2 z-20 flex flex-col items-center"
        >
          <AnimatePresence>
            {folderPulseKey > 0 && (
              <motion.span
                key={folderPulseKey}
                initial={{ y: 4, scale: 0.6, opacity: 0 }}
                animate={{ y: -26, scale: 1.08, opacity: 1 }}
                exit={{ y: -42, opacity: 0 }}
                transition={{ duration: 0.7, ease: "easeOut" }}
                className="absolute -top-3 lg:-top-5 right-0 z-30 rounded-full border-[1.25px] border-ink bg-mint px-2 lg:px-3 py-[1px] lg:py-0.5 font-display text-[10px] lg:text-[13px] font-bold text-mint-ink shadow-brutal-xs"
              >
                +1 Saved!
              </motion.span>
            )}
          </AnimatePresence>

          <span className="absolute -right-1 -top-2 lg:-right-2 lg:-top-3 z-20 flex h-6 min-w-[24px] lg:h-8 lg:min-w-[32px] items-center justify-center rounded-full border-[1.5px] lg:border-[2px] border-ink bg-mint px-1.5 font-display text-[10px] lg:text-[13px] font-bold tabular-nums text-ink shadow-brutal-xs">
            {savedCount}
          </span>

          <div className="relative h-[64px] w-[76px] sm:h-[84px] sm:w-[100px] lg:h-[132px] lg:w-[158px] xl:h-[148px] xl:w-[178px]">
            <svg viewBox="0 0 100 80" className="absolute inset-0 h-full w-full" aria-hidden="true">
              <path
                d="M6 18C6 14 9 11 13 11H35L42 19H87C91 19 94 22 94 26V67C94 71 91 74 87 74H13C9 74 6 71 6 67V18Z"
                fill="#EAB308"
                stroke="#18181B"
                strokeWidth="2.5"
                strokeLinejoin="round"
              />
            </svg>
            <div className="absolute left-2 lg:left-4 top-1.5 lg:top-3 h-6 w-9 lg:h-12 lg:w-16 -rotate-6 overflow-hidden rounded-[4px] lg:rounded-[6px] border-[1.5px] border-ink bg-cream shadow-sm">
              <img src="/brand/hero/frame-match-1.webp" alt="" className="h-full w-full object-cover" />
            </div>
            <div className="absolute right-2 lg:right-4 top-1 lg:top-2.5 h-6 w-9 lg:h-12 lg:w-16 rotate-6 overflow-hidden rounded-[4px] lg:rounded-[6px] border-[1.5px] border-ink bg-cream shadow-sm">
              <img src="/brand/hero/frame-match-2.webp" alt="" className="h-full w-full object-cover" />
            </div>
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
      </div>

      {/* Clean Full-Width Bottom Caption Bar */}
      <div className="border-t-[2px] border-ink bg-surface">
        <div className="mx-auto flex max-w-[1400px] items-center justify-between gap-3 px-4 sm:px-6 lg:px-8 py-2.5 lg:py-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full border-[1.5px] border-ink bg-mint px-2.5 lg:px-3 py-0.5 lg:py-1 font-display text-[10.5px] lg:text-xs font-bold text-ink tabular-nums">
              <span className="h-1.5 w-1.5 rounded-full bg-mint-ink animate-pulse" />
              {totalPhotos > 0 ? `${animatedBarPhotos.toLocaleString()} photos ready` : "youFinder AI"}
            </span>
            <p className="truncate text-[11.5px] lg:text-sm font-semibold text-muted">
              One selfie · every group shot saved in full HD
            </p>
          </div>

          {onJumpLatest && (
            <button
              type="button"
              onClick={onJumpLatest}
              className="inline-flex shrink-0 items-center gap-1 rounded-full border-[1.5px] border-ink bg-butter px-3.5 lg:px-4 py-1 lg:py-1.5 font-display text-[11.5px] lg:text-xs font-bold text-ink shadow-brutal-xs hover:bg-butter-hover active:translate-x-[1px] active:translate-y-[1px]"
            >
              <span>Try now</span>
              <ArrowUpRight className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </div>
    </section>
  );
};
