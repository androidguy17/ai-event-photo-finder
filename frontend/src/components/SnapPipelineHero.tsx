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

type WorkerBeat = "hunt" | "lock" | "carry";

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

const DYNAMIC_STATEMENTS = [
  { top: "FIND", boxed: "YOURSELF", after: "FAST.", tag: "FACE-LOCK · 98%" },
  { top: "ONE SELFIE.", boxed: "EVERY", after: "PHOTO.", tag: "AI MATCH · 99%" },
  { top: "SKIP THE", boxed: "1,000+", after: "SCROLL.", tag: "INSTANT · 1s" },
  { top: "SPOT", boxed: "YOUR GANG", after: "NOW.", tag: "GROUP SHOT" },
  { top: "FILM ROLL TO", boxed: "GALLERY", after: "DROP.", tag: "NO ZIP" },
];

/** Single 35mm cinema frame cell with its OWN sprocket holes + black borders. */
const FilmCell: React.FC<{ src: string; alt: string }> = ({ src, alt }) => (
  <div className="flex w-[92px] sm:w-[104px] shrink-0 flex-col bg-[#18181B] px-[4px] py-[4px]">
    <div className="flex items-center justify-around pb-[4px]" aria-hidden="true">
      <span className="h-[4.5px] w-[7px] rounded-[1.5px] bg-[#FAF8F3]" />
      <span className="h-[4.5px] w-[7px] rounded-[1.5px] bg-[#FAF8F3]" />
      <span className="h-[4.5px] w-[7px] rounded-[1.5px] bg-[#FAF8F3]" />
    </div>
    <div className="h-[52px] sm:h-[58px] w-full overflow-hidden rounded-[4px] border border-[#3F3F46] bg-cream">
      <img
        src={src}
        alt={alt}
        draggable={false}
        className="h-full w-full object-cover object-[50%_22%]"
      />
    </div>
    <div className="flex items-center justify-around pt-[4px]" aria-hidden="true">
      <span className="h-[4.5px] w-[7px] rounded-[1.5px] bg-[#FAF8F3]" />
      <span className="h-[4.5px] w-[7px] rounded-[1.5px] bg-[#FAF8F3]" />
      <span className="h-[4.5px] w-[7px] rounded-[1.5px] bg-[#FAF8F3]" />
    </div>
  </div>
);

/** Calm, smooth edge-to-edge 35mm cinema film reel. */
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
        style={{ animationDuration: reverse ? "29s" : "26s" }}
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
  const [topBeat, setTopBeat] = useState<WorkerBeat>("hunt");
  const [botBeat, setBotBeat] = useState<WorkerBeat>("hunt");
  const [statementIdx, setStatementIdx] = useState(0);
  const [savedCount, setSavedCount] = useState(2);
  const [showSavedPop, setShowSavedPop] = useState(false);
  const [folderBounce, setFolderBounce] = useState(false);
  const [topSeq, setTopSeq] = useState(0);
  const [botSeq, setBotSeq] = useState(0);
  const timersRef = useRef<number[]>([]);
  const popTimerRef = useRef<number | null>(null);

  const registerSave = () => {
    setSavedCount((c) => (c >= 99 ? 1 : c + 1));
    setShowSavedPop(true);
    setFolderBounce(true);
    if (popTimerRef.current) window.clearTimeout(popTimerRef.current);
    popTimerRef.current = window.setTimeout(() => {
      setShowSavedPop(false);
      setFolderBounce(false);
    }, 950);
  };

  // Calmer rotating statements (every 3.6s)
  useEffect(() => {
    if (prefersReduced) return;
    const id = window.setInterval(() => {
      setStatementIdx((prev) => (prev + 1) % DYNAMIC_STATEMENTS.length);
    }, 3600);
    return () => window.clearInterval(id);
  }, [prefersReduced]);

  // Polished, calmer 6.6s out-of-phase 3-bot choreography
  useEffect(() => {
    if (prefersReduced) return;

    const CYCLE_MS = 6600;

    const startTopLoop = () => {
      setTopBeat("hunt");
      timersRef.current.push(
        window.setTimeout(() => {
          setTopSeq((s) => s + 1);
          setTopBeat("lock");
        }, 2200),
        window.setTimeout(() => setTopBeat("carry"), 3100),
        window.setTimeout(() => {
          setTopBeat("hunt");
          registerSave();
        }, 4350)
      );
    };

    const startBottomLoop = () => {
      setBotBeat("hunt");
      timersRef.current.push(
        window.setTimeout(() => {
          setBotSeq((s) => s + 1);
          setBotBeat("lock");
        }, 2200),
        window.setTimeout(() => setBotBeat("carry"), 3100),
        window.setTimeout(() => {
          setBotBeat("hunt");
          registerSave();
        }, 4350)
      );
    };

    startTopLoop();
    const topInterval = window.setInterval(startTopLoop, CYCLE_MS);

    let botInterval: number | undefined;
    const botStarter = window.setTimeout(() => {
      startBottomLoop();
      botInterval = window.setInterval(startBottomLoop, CYCLE_MS);
    }, CYCLE_MS / 2);

    return () => {
      window.clearInterval(topInterval);
      window.clearTimeout(botStarter);
      if (botInterval) window.clearInterval(botInterval);
      if (popTimerRef.current) window.clearTimeout(popTimerRef.current);
      timersRef.current.forEach((t) => window.clearTimeout(t));
      timersRef.current = [];
    };
  }, [prefersReduced]);

  const handleTapStage = () => {
    setStatementIdx((prev) => (prev + 1) % DYNAMIC_STATEMENTS.length);
  };

  const activeStatement = DYNAMIC_STATEMENTS[statementIdx];

  return (
    <section
      aria-label="BITSnap animated AI bot squad showcase"
      className="overflow-hidden rounded-[22px] border-[1.5px] border-ink bg-paper shadow-brutal-lg"
    >
      {/* Polished Warm-Cream Stage with generous spacing */}
      <div
        onPointerDown={handleTapStage}
        className="relative h-[356px] sm:h-[376px] w-full overflow-hidden cursor-pointer select-none touch-manipulation"
        style={{
          backgroundImage: "radial-gradient(rgba(24,24,27,0.08) 1px, transparent 1px)",
          backgroundSize: "18px 18px",
        }}
      >
        {/* TOP EDGE-TO-EDGE MOVING 35MM FILM REEL */}
        <div className="pointer-events-none absolute -left-8 -right-8 top-[6px] -rotate-[2.4deg] z-10">
          <MovingFilmReel frames={REEL_FRAMES_TOP} paused={Boolean(prefersReduced)} />
        </div>

        {/* BOTTOM EDGE-TO-EDGE MOVING 35MM FILM REEL */}
        <div className="pointer-events-none absolute -left-8 -right-8 bottom-[6px] rotate-[2.4deg] z-10">
          <MovingFilmReel frames={REEL_FRAMES_BOTTOM} reverse paused={Boolean(prefersReduced)} />
        </div>

        {/* === CENTER: POLISHED DARK BADGE + FACE-LOCK BOUNDING-BOX TYPOGRAPHY === */}
        <div className="pointer-events-none absolute inset-x-0 top-1/2 -translate-y-1/2 z-10 flex items-center justify-center px-[96px] sm:px-[118px]">
          <div className="rounded-2xl border-[1.5px] border-ink bg-[#121216]/95 px-3 py-2.5 sm:px-4 sm:py-3 shadow-[3px_3px_0_#F57E10] text-center">
            <AnimatePresence mode="wait">
              <motion.div
                key={activeStatement.top + activeStatement.boxed}
                initial={{ opacity: 0, y: 5 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -5 }}
                transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
                className="flex flex-col items-center gap-1.5"
              >
                <p className="font-display text-[12px] sm:text-[16px] font-bold uppercase leading-none tracking-tight text-white whitespace-nowrap">
                  {activeStatement.top}
                </p>

                <div className="flex items-center justify-center gap-1.5 sm:gap-2">
                  <span className="relative inline-block border-[1.75px] border-[#3B82F6] bg-[#3B82F6]/20 px-1.5 py-[2px] -rotate-1">
                    <span className="absolute -top-3 -left-1 rounded-[3px] bg-[#3B82F6] px-1 py-[0.5px] font-display text-[7px] sm:text-[8px] font-bold tracking-wider text-white whitespace-nowrap">
                      {activeStatement.tag}
                    </span>
                    <span className="absolute -left-1 -top-1 h-2 w-2 border-[1.5px] border-[#3B82F6] bg-white" />
                    <span className="absolute -right-1 -top-1 h-2 w-2 border-[1.5px] border-[#3B82F6] bg-white" />
                    <span className="absolute -bottom-1 -left-1 h-2 w-2 border-[1.5px] border-[#3B82F6] bg-white" />
                    <span className="absolute -bottom-1 -right-1 h-2 w-2 border-[1.5px] border-[#3B82F6] bg-white" />
                    <span className="font-display text-[12px] sm:text-[16px] font-bold uppercase leading-none text-butter whitespace-nowrap">
                      {activeStatement.boxed}
                    </span>
                    {!prefersReduced && (
                      <motion.svg
                        viewBox="0 0 24 24"
                        animate={{ x: [0, 3.5, 0], y: [0, 2.5, 0] }}
                        transition={{ duration: 2.6, repeat: Infinity, ease: "easeInOut" }}
                        className="absolute -bottom-3 -right-3 h-4 w-4 drop-shadow-[1px_1px_0_#000]"
                      >
                        <path
                          d="M4 3L20 11L12.5 13L9.5 20L4 3Z"
                          fill="#FCE38A"
                          stroke="#18181B"
                          strokeWidth="2.2"
                          strokeLinejoin="round"
                        />
                      </motion.svg>
                    )}
                  </span>

                  <span className="font-display text-[12px] sm:text-[16px] font-bold uppercase leading-none tracking-tight text-white whitespace-nowrap">
                    {activeStatement.after}
                  </span>
                </div>
              </motion.div>
            </AnimatePresence>
          </div>
        </div>

        {/* === LEFT: SOLID OPAQUE "YOUR SELFIE" REFERENCE CARD === */}
        <div className="pointer-events-none absolute left-2.5 sm:left-4 top-1/2 -translate-y-1/2 z-20">
          <div className="-rotate-2 rounded-xl border-[1.5px] border-ink bg-surface p-1 pb-2 shadow-brutal-sm w-[72px] sm:w-[84px]">
            <div className="relative aspect-[4/5] w-full overflow-hidden rounded-lg border border-ink bg-[#FFF1DE]">
              <img
                src="/brand/hero/you-ref.webp"
                alt="Reference selfie photo being scanned by the AI bot"
                draggable={false}
                className="h-full w-full object-cover object-top"
              />
              <div className="absolute inset-1.5 pointer-events-none" aria-hidden="true">
                <span className="absolute left-0 top-0 h-2.5 w-2.5 border-l-2 border-t-2 border-[#2563EB]" />
                <span className="absolute right-0 top-0 h-2.5 w-2.5 border-r-2 border-t-2 border-[#2563EB]" />
                <span className="absolute bottom-2 left-0 h-2.5 w-2.5 border-b-2 border-l-2 border-[#2563EB]" />
                <span className="absolute bottom-2 right-0 h-2.5 w-2.5 border-b-2 border-r-2 border-[#2563EB]" />
              </div>
              {!prefersReduced && (
                <div
                  aria-hidden="true"
                  style={{ animationDuration: "2.2s" }}
                  className="animate-scan-beam absolute inset-x-1 h-[2px] rounded-full bg-[#2563EB] shadow-[0_0_8px_#3B82F6]"
                />
              )}
            </div>
            <p className="mt-1 text-center font-display text-[8px] sm:text-[9px] font-bold tracking-wider text-ink">
              YOUR SELFIE
            </p>
          </div>
          <span className="absolute -top-2 -right-1 rounded-full border border-ink bg-lavender px-1.5 py-[1px] font-display text-[8px] font-bold text-ink shadow-brutal-xs">
            REF
          </span>
        </div>

        {/* === BOT A: REFERENCE SCANNER BOT (calmly scanning YOUR SELFIE) === */}
        <motion.div
          animate={prefersReduced ? undefined : { y: [-2, 3, -2], rotate: [-3, 3, -3] }}
          transition={{ duration: 3.4, repeat: Infinity, ease: "easeInOut" }}
          className="pointer-events-none absolute left-[78px] sm:left-[98px] top-[59%] -translate-y-1/2 z-30"
        >
          <img
            src="/brand/hero/bot-mini.webp"
            alt="AI bot scanning your reference selfie"
            draggable={false}
            className="h-[40px] sm:h-[46px] w-auto scale-x-[-1] object-contain drop-shadow-[1px_2px_0_rgba(24,24,27,0.16)]"
          />
        </motion.div>

        {/* === BOT B: TOP REEL HUNTER BOT === */}
        <motion.div
          animate={
            prefersReduced
              ? { left: "50%", top: "24%", rotate: 0 }
              : topBeat === "hunt"
              ? { left: ["34%", "54%", "46%"], top: ["25%", "23%", "25%"], rotate: [-5, 5, -2] }
              : topBeat === "lock"
              ? { left: "48%", top: "24%", rotate: -2, scale: 1.06 }
              : { left: "67%", top: "41%", rotate: 8, scale: 0.96 }
          }
          transition={
            topBeat === "hunt"
              ? { duration: 2.1, ease: "easeInOut" }
              : topBeat === "carry"
              ? { duration: 1.2, ease: [0.22, 1, 0.36, 1] }
              : { type: "spring", stiffness: 220, damping: 22 }
          }
          className="pointer-events-none absolute z-30 -translate-x-1/2 -translate-y-1/2"
        >
          <img
            src="/brand/hero/bot-mini.webp"
            alt="AI bot scanning top film reel"
            draggable={false}
            className="h-[44px] sm:h-[50px] w-auto object-contain drop-shadow-[1.5px_2.5px_0_rgba(24,24,27,0.16)]"
          />
        </motion.div>

        {/* === BOT C: BOTTOM REEL HUNTER BOT (mint-tinted buddy, staggered) === */}
        <motion.div
          animate={
            prefersReduced
              ? { left: "50%", top: "76%", rotate: 0 }
              : botBeat === "hunt"
              ? { left: ["56%", "36%", "46%"], top: ["75%", "77%", "75%"], rotate: [5, -5, 2] }
              : botBeat === "lock"
              ? { left: "49%", top: "75%", rotate: 3, scale: 1.06 }
              : { left: "68%", top: "58%", rotate: -8, scale: 0.96 }
          }
          transition={
            botBeat === "hunt"
              ? { duration: 2.1, ease: "easeInOut" }
              : botBeat === "carry"
              ? { duration: 1.2, ease: [0.22, 1, 0.36, 1] }
              : { type: "spring", stiffness: 220, damping: 22 }
          }
          className="pointer-events-none absolute z-30 -translate-x-1/2 -translate-y-1/2"
        >
          <img
            src="/brand/hero/bot-mini.webp"
            alt="AI bot scanning bottom film reel"
            draggable={false}
            style={{ filter: "hue-rotate(-75deg) saturate(1.1)" }}
            className="h-[44px] sm:h-[50px] w-auto object-contain drop-shadow-[1.5px_2.5px_0_rgba(24,24,27,0.16)]"
          />
        </motion.div>

        {/* === MATCHED PHOTO #1 (carried smoothly from TOP reel by Bot B) === */}
        <AnimatePresence>
          {(topBeat === "lock" || topBeat === "carry") && !prefersReduced && (
            <motion.div
              key={`top-drag-${topSeq}`}
              initial={{ left: "52%", top: "14%", scale: 0.68, rotate: -5, opacity: 0 }}
              animate={
                topBeat === "lock"
                  ? { left: "57%", top: "21%", scale: 0.94, rotate: 0, opacity: 1 }
                  : { left: "80%", top: "47%", scale: 0.54, rotate: 7, opacity: 1 }
              }
              exit={{ scale: 0.15, opacity: 0 }}
              transition={{ duration: topBeat === "carry" ? 1.15 : 0.38, ease: [0.22, 1, 0.36, 1] }}
              className="pointer-events-none absolute z-40 -translate-x-1/2 -translate-y-1/2"
            >
              <span className="absolute -top-3.5 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-full border-[1.25px] border-ink bg-butter px-2 py-[1px] font-display text-[9px] font-bold text-ink shadow-brutal-xs">
                98% MATCH
              </span>
              <div className="relative h-[52px] w-[80px] overflow-hidden rounded-lg border-[2px] border-[#2563EB] bg-cream shadow-brutal">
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

        {/* === MATCHED PHOTO #2 (carried smoothly from BOTTOM reel by Bot C) === */}
        <AnimatePresence>
          {(botBeat === "lock" || botBeat === "carry") && !prefersReduced && (
            <motion.div
              key={`bot-drag-${botSeq}`}
              initial={{ left: "52%", top: "86%", scale: 0.68, rotate: 5, opacity: 0 }}
              animate={
                botBeat === "lock"
                  ? { left: "57%", top: "79%", scale: 0.94, rotate: 0, opacity: 1 }
                  : { left: "80%", top: "53%", scale: 0.54, rotate: -7, opacity: 1 }
              }
              exit={{ scale: 0.15, opacity: 0 }}
              transition={{ duration: botBeat === "carry" ? 1.15 : 0.38, ease: [0.22, 1, 0.36, 1] }}
              className="pointer-events-none absolute z-40 -translate-x-1/2 -translate-y-1/2"
            >
              <span className="absolute -top-3.5 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-full border-[1.25px] border-ink bg-mint px-2 py-[1px] font-display text-[9px] font-bold text-ink shadow-brutal-xs">
                97% MATCH
              </span>
              <div className="relative h-[52px] w-[80px] overflow-hidden rounded-lg border-[2px] border-[#2563EB] bg-cream shadow-brutal">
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
          animate={folderBounce && !prefersReduced ? { scale: [1, 1.09, 0.97, 1] } : { scale: 1 }}
          transition={{ duration: 0.45, ease: "easeOut" }}
          className="pointer-events-none absolute right-2.5 sm:right-4 top-1/2 -translate-y-1/2 z-20 flex flex-col items-center"
        >
          {/* Single clean +1 Saved! badge (never ghosts/doubles!) */}
          <AnimatePresence mode="wait">
            {showSavedPop && (
              <motion.span
                key="saved-pop"
                initial={{ y: 2, scale: 0.75, opacity: 0 }}
                animate={{ y: -24, scale: 1, opacity: 1 }}
                exit={{ y: -32, opacity: 0 }}
                transition={{ duration: 0.35, ease: "easeOut" }}
                className="absolute -top-3 right-0 z-30 whitespace-nowrap rounded-full border-[1.25px] border-ink bg-mint px-2 py-[1px] font-display text-[10px] font-bold text-mint-ink shadow-brutal-xs"
              >
                +1 Saved!
              </motion.span>
            )}
          </AnimatePresence>

          <span className="absolute -right-1 -top-2 z-20 flex h-6 min-w-[24px] items-center justify-center rounded-full border-[1.5px] border-ink bg-mint px-1 font-display text-[10px] font-bold tabular-nums text-ink shadow-brutal-xs">
            {savedCount}
          </span>

          <div className="relative h-[68px] w-[84px] sm:h-[76px] sm:w-[94px]">
            <svg viewBox="0 0 100 80" className="absolute inset-0 h-full w-full" aria-hidden="true">
              <path
                d="M6 18C6 14 9 11 13 11H35L42 19H87C91 19 94 22 94 26V67C94 71 91 74 87 74H13C9 74 6 71 6 67V18Z"
                fill="#EAB308"
                stroke="#18181B"
                strokeWidth="2.5"
                strokeLinejoin="round"
              />
            </svg>
            <div className="absolute left-2.5 top-1.5 h-7 w-10 -rotate-6 overflow-hidden rounded-[4px] border-[1.5px] border-ink bg-cream shadow-sm">
              <img src="/brand/hero/frame-match-1.webp" alt="" className="h-full w-full object-cover" />
            </div>
            <div className="absolute right-2.5 top-1 h-7 w-10 rotate-6 overflow-hidden rounded-[4px] border-[1.5px] border-ink bg-cream shadow-sm">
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
