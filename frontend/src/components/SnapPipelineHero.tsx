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

interface FigmaWord {
  text: string;
  tag: string;
}

interface FigmaStatement {
  id: string;
  rows: [FigmaWord[], FigmaWord[]];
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

const FIGMA_STATEMENTS: FigmaStatement[] = [
  {
    id: "one-selfie",
    rows: [
      [
        { text: "ONE", tag: "INPUT" },
        { text: "SELFIE.", tag: "FACE-LOCK · 98%" },
      ],
      [
        { text: "EVERY", tag: "AI MATCH · 99%" },
        { text: "PHOTO.", tag: "FULL HD" },
      ],
    ],
  },
  {
    id: "find-yourself",
    rows: [
      [
        { text: "FIND", tag: "SCANNING" },
        { text: "YOURSELF", tag: "FACE-LOCK · 98%" },
      ],
      [
        { text: "IN", tag: "CROWD" },
        { text: "SECONDS.", tag: "INSTANT · 1s" },
      ],
    ],
  },
  {
    id: "skip-scroll",
    rows: [
      [
        { text: "SKIP", tag: "ZERO EFFORT" },
        { text: "THE", tag: "FILTER" },
      ],
      [
        { text: "1,000+", tag: "AUTO-PICK" },
        { text: "SCROLL.", tag: "DONE" },
      ],
    ],
  },
  {
    id: "spot-gang",
    rows: [
      [
        { text: "SPOT", tag: "DETECT" },
        { text: "YOUR", tag: "GROUP SHOT" },
      ],
      [
        { text: "GANG", tag: "98% MATCH" },
        { text: "NOW.", tag: "SAVED" },
      ],
    ],
  },
  {
    id: "gallery-drop",
    rows: [
      [
        { text: "REEL", tag: "35MM" },
        { text: "TO", tag: "SYNC" },
      ],
      [
        { text: "GALLERY.", tag: "NO ZIP" },
        { text: "DIRECT.", tag: "1-TAP" },
      ],
    ],
  },
];

/** Single 35mm cinema frame cell with its OWN sprocket holes + black borders,
 *  so the entire perforated film strip physically rolls together! */
const FilmCell: React.FC<{ src: string; alt: string }> = ({ src, alt }) => (
  <div className="flex w-[92px] sm:w-[102px] shrink-0 flex-col bg-[#18181B] px-[4px] py-[4px]">
    <div className="flex items-center justify-around pb-[4px]" aria-hidden="true">
      <span className="h-[5px] w-[7px] rounded-[1.5px] bg-[#FAF8F3]" />
      <span className="h-[5px] w-[7px] rounded-[1.5px] bg-[#FAF8F3]" />
      <span className="h-[5px] w-[7px] rounded-[1.5px] bg-[#FAF8F3]" />
    </div>
    <div className="h-[50px] sm:h-[56px] w-full overflow-hidden rounded-[4px] border border-[#3F3F46] bg-cream">
      <img
        src={src}
        alt={alt}
        draggable={false}
        className="h-full w-full object-cover object-[50%_22%]"
      />
    </div>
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

interface BoxRect {
  left: number;
  top: number;
  width: number;
  height: number;
}

/** Full-width dark Figma-inspired artboard where a real live selection bounding box
 *  physically glides, stretches, and resizes from word to word with smart alignment guides,
 *  live W×H pixel readout, and a multiplayer AI cursor tugging the corner handle. */
const FigmaDynamicCenterBox: React.FC<{
  statement: FigmaStatement;
  wordIdx: number;
  prefersReduced: boolean;
}> = ({ statement, wordIdx, prefersReduced }) => {
  const stageRef = useRef<HTMLDivElement | null>(null);
  const wordRefs = useRef<Array<HTMLSpanElement | null>>([]);
  const [box, setBox] = useState<BoxRect | null>(null);

  const flatWords = useMemo(
    () => [...statement.rows[0], ...statement.rows[1]],
    [statement]
  );
  const safeWordIdx = wordIdx % flatWords.length;
  const activeWord = flatWords[safeWordIdx];

  const measureActiveWord = () => {
    const container = stageRef.current;
    const el = wordRefs.current[safeWordIdx];
    if (!container || !el) return;
    const cRect = container.getBoundingClientRect();
    const wRect = el.getBoundingClientRect();
    const padX = 7;
    const padY = 4;
    setBox({
      left: wRect.left - cRect.left - padX,
      top: wRect.top - cRect.top - padY,
      width: wRect.width + padX * 2,
      height: wRect.height + padY * 2,
    });
  };

  useLayoutEffect(() => {
    measureActiveWord();
    // Re-measure one frame later in case webfont or AnimatePresence transition settled
    const raf = window.requestAnimationFrame(measureActiveWord);
    const t = window.setTimeout(measureActiveWord, 120);
    window.addEventListener("resize", measureActiveWord);
    return () => {
      window.cancelAnimationFrame(raf);
      window.clearTimeout(t);
      window.removeEventListener("resize", measureActiveWord);
    };
  }, [statement.id, safeWordIdx]);

  const dimW = box ? Math.round(box.width) : 96;
  const dimH = box ? Math.round(box.height) : 30;
  const posX = box ? Math.max(0, Math.round(box.left)) : 16;
  const posY = box ? Math.max(0, Math.round(box.top)) : 12;

  return (
    <div className="w-full overflow-hidden rounded-[18px] border-[2px] border-ink bg-[#121218] shadow-[4px_4px_0_#F57E10]">
      {/* Mini Figma Frame Header Chrome */}
      <div className="flex items-center justify-between gap-2 border-b border-white/10 bg-[#1A1A23] px-2.5 py-1">
        <div className="flex items-center gap-1.5 min-w-0">
          <span className="font-mono text-[9px] font-bold text-[#60A5FA]">#</span>
          <span className="truncate font-mono text-[8.5px] sm:text-[9.5px] font-semibold tracking-wide text-white/80">
            Frame 1 · BITSnap
          </span>
        </div>
        <div className="flex items-center gap-1.5 shrink-0 font-mono text-[8px] sm:text-[9px] tabular-nums text-white/55">
          <span className="hidden sm:inline">X:{posX}</span>
          <span className="hidden sm:inline">Y:{posY}</span>
          <span className="inline-flex items-center gap-1 rounded bg-[#2563EB]/25 px-1.5 py-[1px] text-[#93C5FD] font-bold">
            <span className="h-1.5 w-1.5 rounded-full bg-[#34D399]" />
            AUTO
          </span>
        </div>
      </div>

      {/* Live Figma Canvas Area filling full central width & height */}
      <div
        ref={stageRef}
        className="relative flex min-h-[142px] sm:min-h-[154px] w-full flex-col items-center justify-center overflow-hidden px-3 py-6 sm:px-5 sm:py-7"
        style={{
          backgroundImage:
            "radial-gradient(rgba(255,255,255,0.11) 1px, transparent 1px)",
          backgroundSize: "14px 14px",
        }}
      >
        {/* Red/Pink Figma Smart-Guide Alignment Crosshairs tracking the selected word */}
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

        {/* THE LIVE MORPHING FIGMA BLUE SELECTION FRAME (adjusts exact x/y/w/h on every word!) */}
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
                : { type: "spring", stiffness: 380, damping: 26, mass: 0.65 }
            }
            className="pointer-events-none absolute z-10 border-[1.75px] border-[#3B82F6] bg-[#3B82F6]/[0.18]"
          >
            {/* Top-left dynamic Figma tag pill */}
            <motion.span
              key={activeWord.tag}
              initial={prefersReduced ? false : { opacity: 0, y: 3, scale: 0.92 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              transition={{ duration: 0.16 }}
              className="absolute -top-[18px] -left-[1.5px] whitespace-nowrap rounded-[3px] bg-[#2563EB] px-1.5 py-[1.5px] font-mono text-[7.5px] sm:text-[8.5px] font-bold tracking-wider text-white shadow-sm"
            >
              {activeWord.tag}
            </motion.span>

            {/* Crisp 4 corner Figma resize handles */}
            <span className="absolute -left-[4px] -top-[4px] h-[7px] w-[7px] border-[1.5px] border-[#3B82F6] bg-white" />
            <span className="absolute -right-[4px] -top-[4px] h-[7px] w-[7px] border-[1.5px] border-[#3B82F6] bg-white" />
            <span className="absolute -bottom-[4px] -left-[4px] h-[7px] w-[7px] border-[1.5px] border-[#3B82F6] bg-white" />
            <span className="absolute -bottom-[4px] -right-[4px] h-[7px] w-[7px] border-[1.5px] border-[#3B82F6] bg-white" />

            {/* Live bottom-center Figma W × H pixel dimension pill */}
            <span className="absolute -bottom-[17px] left-1/2 -translate-x-1/2 whitespace-nowrap rounded-[3px] bg-[#2563EB] px-1.5 py-[1px] font-mono text-[7.5px] sm:text-[8px] font-bold tabular-nums text-white shadow-sm">
              {dimW} × {dimH}
            </span>

            {/* Animated Multiplayer Figma Cursor tugging the bottom-right corner handle */}
            <motion.div
              key={`cur-${statement.id}-${safeWordIdx}`}
              animate={
                prefersReduced
                  ? undefined
                  : { x: [6, 0, 3, 0], y: [5, 0, 2, 0] }
              }
              transition={{ duration: 0.55, ease: [0.22, 1, 0.36, 1] }}
              className="absolute -bottom-[19px] -right-[22px] z-20 flex items-start"
            >
              <svg
                viewBox="0 0 24 24"
                className="h-4 w-4 sm:h-[18px] sm:w-[18px] drop-shadow-[1px_1.5px_0_rgba(0,0,0,0.8)]"
              >
                <path
                  d="M4 3L20 11L12.5 13L9.5 20L4 3Z"
                  fill="#FFE047"
                  stroke="#18181B"
                  strokeWidth="2.2"
                  strokeLinejoin="round"
                />
              </svg>
              <span className="-ml-1 mt-2.5 rounded-[3px] border border-ink bg-[#F57E10] px-1 py-[0.5px] font-mono text-[7px] font-extrabold tracking-tight text-white shadow-sm">
                AI
              </span>
            </motion.div>
          </motion.div>
        )}

        {/* Bold Full-Space 2-Row Editorial Typography */}
        <AnimatePresence mode="wait">
          <motion.div
            key={statement.id}
            initial={prefersReduced ? false : { opacity: 0, y: 5 }}
            animate={{ opacity: 1, y: 0 }}
            exit={prefersReduced ? undefined : { opacity: 0, y: -5 }}
            transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
            className="relative z-20 flex w-full flex-col items-center justify-center gap-6 sm:gap-7"
          >
            {statement.rows.map((row, rIdx) => (
              <div
                key={rIdx}
                className="flex flex-wrap items-center justify-center gap-x-3.5 sm:gap-x-5"
              >
                {row.map((w, cIdx) => {
                  const flatIdx = rIdx * 2 + cIdx;
                  const isSelected = flatIdx === safeWordIdx;
                  return (
                    <span
                      key={`${statement.id}-${flatIdx}`}
                      ref={(el) => {
                        wordRefs.current[flatIdx] = el;
                      }}
                      className={cn(
                        "inline-block font-display text-[18px] sm:text-[26px] font-black uppercase leading-none tracking-[-0.02em] transition-colors duration-150 whitespace-nowrap",
                        isSelected ? "text-[#FFE047]" : "text-white"
                      )}
                    >
                      {w.text}
                    </span>
                  );
                })}
              </div>
            ))}
          </motion.div>
        </AnimatePresence>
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
  const [statementIdx, setStatementIdx] = useState(0);
  const [wordIdx, setWordIdx] = useState(1); // Start locked on the hero word ("SELFIE.")
  const [savedCount, setSavedCount] = useState(2);
  const [folderPulseKey, setFolderPulseKey] = useState(0);
  const [topSeq, setTopSeq] = useState(0);
  const [botSeq, setBotSeq] = useState(0);
  const timersRef = useRef<number[]>([]);

  const registerSave = () => {
    setSavedCount((c) => (c >= 99 ? 1 : c + 1));
    setFolderPulseKey((k) => k + 1);
  };

  // Live Figma word-by-word stepper: snaps across every word of the statement,
  // then advances cleanly to the next statement!
  useEffect(() => {
    if (prefersReduced) return;
    const id = window.setInterval(() => {
      setWordIdx((prevWord) => {
        if (prevWord >= 3) {
          setStatementIdx((prevStmt) => (prevStmt + 1) % FIGMA_STATEMENTS.length);
          return 0;
        }
        return prevWord + 1;
      });
    }, 980);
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
    setStatementIdx((prev) => (prev + 1) % FIGMA_STATEMENTS.length);
    setWordIdx(0);
  };

  const activeStatement = FIGMA_STATEMENTS[statementIdx];

  return (
    <section
      aria-label="BITSnap animated AI bot squad showcase"
      className="overflow-hidden rounded-[22px] border-[1.5px] border-ink bg-paper shadow-brutal-lg"
    >
      {/* Interactive Warm-Cream Stage */}
      <div
        onPointerDown={handleTapStage}
        className="relative h-[380px] sm:h-[404px] w-full overflow-hidden cursor-pointer select-none touch-manipulation"
        style={{
          backgroundImage: "radial-gradient(rgba(24,24,27,0.08) 1px, transparent 1px)",
          backgroundSize: "18px 18px",
        }}
      >
        {/* TOP EDGE-TO-EDGE MOVING 35MM FILM REEL (tilted -2.4°, scrolling left) */}
        <div className="pointer-events-none absolute -left-8 -right-8 top-[4px] -rotate-[2.4deg] z-10">
          <MovingFilmReel frames={REEL_FRAMES_TOP} paused={Boolean(prefersReduced)} />
        </div>

        {/* BOTTOM EDGE-TO-EDGE MOVING 35MM FILM REEL (tilted +2.4°, scrolling right) */}
        <div className="pointer-events-none absolute -left-8 -right-8 bottom-[4px] rotate-[2.4deg] z-10">
          <MovingFilmReel frames={REEL_FRAMES_BOTTOM} reverse paused={Boolean(prefersReduced)} />
        </div>

        {/* === CENTER FULL-SPACE LIVE FIGMA ARTBOARD === */}
        <div className="pointer-events-none absolute left-[82px] right-[86px] sm:left-[104px] sm:right-[112px] top-1/2 -translate-y-1/2 z-10 flex items-center justify-center">
          <FigmaDynamicCenterBox
            statement={activeStatement}
            wordIdx={wordIdx}
            prefersReduced={Boolean(prefersReduced)}
          />
        </div>

        {/* === LEFT: SOLID OPAQUE "YOUR SELFIE" REFERENCE CARD (static, scanned by Bot A!) === */}
        <div className="pointer-events-none absolute left-2 sm:left-3 top-1/2 -translate-y-1/2 z-20">
          <div className="-rotate-3 rounded-xl border-[1.5px] border-ink bg-surface p-1 pb-1.5 shadow-brutal-sm w-[68px] sm:w-[82px]">
            <div className="relative aspect-[4/5] w-full overflow-hidden rounded-lg border border-ink bg-[#FFF1DE]">
              <img
                src="/brand/hero/you-ref.webp"
                alt="Reference selfie photo being scanned by the AI bot"
                draggable={false}
                className="h-full w-full object-cover object-top"
              />
              {/* Crisp Blue AI Face-Lock Corner Brackets */}
              <div className="absolute inset-1.5 pointer-events-none" aria-hidden="true">
                <span className="absolute left-0 top-0 h-2.5 w-2.5 border-l-2 border-t-2 border-[#2563EB]" />
                <span className="absolute right-0 top-0 h-2.5 w-2.5 border-r-2 border-t-2 border-[#2563EB]" />
                <span className="absolute bottom-2 left-0 h-2.5 w-2.5 border-b-2 border-l-2 border-[#2563EB]" />
                <span className="absolute bottom-2 right-0 h-2.5 w-2.5 border-b-2 border-r-2 border-[#2563EB]" />
              </div>
              {/* Continuous gentle scan beam over the reference face */}
              {!prefersReduced && (
                <div
                  aria-hidden="true"
                  className="animate-scan-beam absolute inset-x-1 h-[2.5px] rounded-full bg-[#2563EB] shadow-[0_0_8px_#3B82F6]"
                />
              )}
            </div>
            <p className="mt-1 text-center font-display text-[7.5px] sm:text-[8.5px] font-bold tracking-wider text-ink">
              YOUR SELFIE
            </p>
          </div>
          {/* Small REF badge perched on corner */}
          <span className="absolute -top-2 -right-1 rounded-full border border-ink bg-lavender px-1.5 py-[1px] font-display text-[7.5px] font-bold text-ink shadow-brutal-xs">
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
          className="pointer-events-none absolute left-[52px] sm:left-[68px] top-[69%] -translate-y-1/2 z-30"
        >
          <img
            src="/brand/hero/bot-mini.webp"
            alt="AI bot scanning your reference selfie"
            draggable={false}
            className="h-[38px] sm:h-[44px] w-auto scale-x-[-1] object-contain drop-shadow-[1px_2px_0_rgba(24,24,27,0.18)]"
          />
          {!prefersReduced && (
            <span className="absolute left-0 top-1 h-3 w-3 rounded-full border-2 border-[#2563EB] opacity-70 animate-ping" />
          )}
        </motion.div>

        {/* === BOT B: TOP REEL HUNTER BOT === */}
        <motion.div
          animate={
            prefersReduced
              ? { left: "50%", top: "19%", rotate: 0 }
              : topBeat === "hunt"
              ? { left: ["34%", "56%", "46%"], top: ["19%", "17%", "19%"], rotate: [-6, 6, -3] }
              : topBeat === "lock"
              ? { left: "48%", top: "18%", rotate: -3, scale: 1.08 }
              : { left: "74%", top: "36%", rotate: 10, scale: 0.96 }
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
            className="h-[42px] sm:h-[48px] w-auto object-contain drop-shadow-[1.5px_2.5px_0_rgba(24,24,27,0.18)]"
          />
        </motion.div>

        {/* === BOT C: BOTTOM REEL HUNTER BOT (subtle mint/aqua hue tint for playful squad variety!) === */}
        <motion.div
          animate={
            prefersReduced
              ? { left: "50%", top: "78%", rotate: 0 }
              : botBeat === "hunt"
              ? { left: ["56%", "34%", "46%"], top: ["78%", "80%", "78%"], rotate: [6, -6, 3] }
              : botBeat === "lock"
              ? { left: "49%", top: "79%", rotate: 4, scale: 1.08 }
              : { left: "73%", top: "61%", rotate: -10, scale: 0.96 }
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
            className="h-[42px] sm:h-[48px] w-auto object-contain drop-shadow-[1.5px_2.5px_0_rgba(24,24,27,0.18)]"
          />
        </motion.div>

        {/* === MATCHED PHOTO #1 (dragged from TOP reel by Bot B) === */}
        <AnimatePresence>
          {(topBeat === "lock" || topBeat === "carry") && !prefersReduced && (
            <motion.div
              key={`top-drag-${topSeq}`}
              initial={{ left: "52%", top: "13%", scale: 0.65, rotate: -6, opacity: 0 }}
              animate={
                topBeat === "lock"
                  ? { left: "56%", top: "19%", scale: 0.92, rotate: 0, opacity: 1 }
                  : { left: "82%", top: "46%", scale: 0.54, rotate: 8, opacity: 1 }
              }
              exit={{ scale: 0.15, opacity: 0 }}
              transition={{ duration: topBeat === "carry" ? 1.0 : 0.3, ease: [0.22, 1, 0.36, 1] }}
              className="pointer-events-none absolute z-40 -translate-x-1/2 -translate-y-1/2"
            >
              <span className="absolute -top-3.5 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-full border-[1.25px] border-ink bg-butter px-2 py-[1px] font-display text-[9px] font-bold text-ink shadow-brutal-xs">
                98% MATCH
              </span>
              <div className="relative h-[50px] w-[76px] overflow-hidden rounded-lg border-[2px] border-[#2563EB] bg-cream shadow-brutal">
                <img
                  src="/brand/hero/frame-match-1.webp"
                  alt="Matched top reel photo"
                  className="h-full w-full object-cover object-[50%_22%]"
                />
                <span className="absolute right-1 top-1 flex h-4 w-4 items-center justify-center rounded-full border border-ink bg-mint">
                  <Check className="h-2.5 w-2.5 text-ink stroke-[3]" />
                </span>
              </div>
              <svg viewBox="0 0 24 24" className="absolute -bottom-3 -right-3 h-5 w-5 drop-shadow-[1px_1px_0_#18181B]">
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
              initial={{ left: "52%", top: "87%", scale: 0.65, rotate: 6, opacity: 0 }}
              animate={
                botBeat === "lock"
                  ? { left: "57%", top: "80%", scale: 0.92, rotate: 0, opacity: 1 }
                  : { left: "83%", top: "53%", scale: 0.54, rotate: -8, opacity: 1 }
              }
              exit={{ scale: 0.15, opacity: 0 }}
              transition={{ duration: botBeat === "carry" ? 1.0 : 0.3, ease: [0.22, 1, 0.36, 1] }}
              className="pointer-events-none absolute z-40 -translate-x-1/2 -translate-y-1/2"
            >
              <span className="absolute -top-3.5 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-full border-[1.25px] border-ink bg-mint px-2 py-[1px] font-display text-[9px] font-bold text-ink shadow-brutal-xs">
                97% MATCH
              </span>
              <div className="relative h-[50px] w-[76px] overflow-hidden rounded-lg border-[2px] border-[#2563EB] bg-cream shadow-brutal">
                <img
                  src="/brand/hero/frame-match-2.webp"
                  alt="Matched bottom reel photo"
                  className="h-full w-full object-cover object-[50%_22%]"
                />
                <span className="absolute right-1 top-1 flex h-4 w-4 items-center justify-center rounded-full border border-ink bg-mint">
                  <Check className="h-2.5 w-2.5 text-ink stroke-[3]" />
                </span>
              </div>
              <svg viewBox="0 0 24 24" className="absolute -bottom-3 -right-3 h-5 w-5 drop-shadow-[1px_1px_0_#18181B]">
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
          className="pointer-events-none absolute right-2 sm:right-3 top-1/2 -translate-y-1/2 z-20 flex flex-col items-center"
        >
          <AnimatePresence>
            {folderPulseKey > 0 && (
              <motion.span
                key={folderPulseKey}
                initial={{ y: 4, scale: 0.6, opacity: 0 }}
                animate={{ y: -24, scale: 1.08, opacity: 1 }}
                exit={{ y: -38, opacity: 0 }}
                transition={{ duration: 0.7, ease: "easeOut" }}
                className="absolute -top-3 right-0 z-30 rounded-full border-[1.25px] border-ink bg-mint px-2 py-[1px] font-display text-[10px] font-bold text-mint-ink shadow-brutal-xs"
              >
                +1 Saved!
              </motion.span>
            )}
          </AnimatePresence>

          <span className="absolute -right-1 -top-2 z-20 flex h-6 min-w-[24px] items-center justify-center rounded-full border-[1.5px] border-ink bg-mint px-1 font-display text-[10px] font-bold tabular-nums text-ink shadow-brutal-xs">
            {savedCount}
          </span>

          <div className="relative h-[64px] w-[76px] sm:h-[74px] sm:w-[92px]">
            <svg viewBox="0 0 100 80" className="absolute inset-0 h-full w-full" aria-hidden="true">
              <path
                d="M6 18C6 14 9 11 13 11H35L42 19H87C91 19 94 22 94 26V67C94 71 91 74 87 74H13C9 74 6 71 6 67V18Z"
                fill="#EAB308"
                stroke="#18181B"
                strokeWidth="2.5"
                strokeLinejoin="round"
              />
            </svg>
            <div className="absolute left-2 top-1.5 h-6 w-9 -rotate-6 overflow-hidden rounded-[4px] border-[1.5px] border-ink bg-cream shadow-sm">
              <img src="/brand/hero/frame-match-1.webp" alt="" className="h-full w-full object-cover" />
            </div>
            <div className="absolute right-2 top-1 h-6 w-9 rotate-6 overflow-hidden rounded-[4px] border-[1.5px] border-ink bg-cream shadow-sm">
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
