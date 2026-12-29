import React, { useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { ArrowUpRight, Check, Images, ScanFace, Smartphone } from "lucide-react";
import type { HighlightPhoto } from "../api";
import { cn } from "../lib/utils";

interface SnapPipelineHeroProps {
  highlights: HighlightPhoto[];
  totalPhotos: number;
  onJumpLatest?: () => void;
}

interface TapBurst {
  id: number;
  x: number;
  y: number;
  label: string;
  color: string;
}

const BURST_LABELS = [
  { label: "📸 98% Match!", color: "bg-butter" },
  { label: "✨ Found 14!", color: "bg-lavender" },
  { label: "🔥 Saved!", color: "bg-mint" },
  { label: "💫 Group shot!", color: "bg-peach" },
];

const PIPELINE_STEPS = [
  {
    id: "01",
    label: "Selfie",
    caption: "Flash 1 quick selfie from your camera or gallery",
    icon: Smartphone,
    pillBg: "bg-lavender",
  },
  {
    id: "02",
    label: "AI Match",
    caption: "Face-lock scans every campus event shot in ~1s",
    icon: ScanFace,
    pillBg: "bg-butter",
  },
  {
    id: "03",
    label: "Gallery",
    caption: "Save straight to Apple / Google Photos — no ZIP",
    icon: Images,
    pillBg: "bg-mint",
  },
];

const PLACEHOLDER_CARDS = [
  { bg: "bg-lavender", emoji: "🎬" },
  { bg: "bg-butter", emoji: "🏀" },
  { bg: "bg-mint", emoji: "🪔" },
  { bg: "bg-peach", emoji: "🎉" },
  { bg: "bg-cream", emoji: "📸" },
  { bg: "bg-lavender", emoji: "✨" },
];

export const SnapPipelineHero: React.FC<SnapPipelineHeroProps> = ({
  highlights,
  totalPhotos,
  onJumpLatest,
}) => {
  const prefersReduced = useReducedMotion();
  const stageRef = useRef<HTMLDivElement | null>(null);
  const [stepIdx, setStepIdx] = useState(0);
  const [bursts, setBursts] = useState<TapBurst[]>([]);
  const burstSeq = useRef(0);

  useEffect(() => {
    if (prefersReduced) return;
    const id = window.setInterval(() => {
      setStepIdx((prev) => (prev + 1) % PIPELINE_STEPS.length);
    }, 2600);
    return () => window.clearInterval(id);
  }, [prefersReduced]);

  const ribbonTiles = useMemo(() => {
    if (highlights.length > 0) {
      const base = highlights.slice(0, 8);
      const padded = base.length < 6 ? [...base, ...base, ...base].slice(0, 8) : base;
      return [...padded, ...padded];
    }
    return [...PLACEHOLDER_CARDS, ...PLACEHOLDER_CARDS];
  }, [highlights]);

  const handleStageTap = (e: React.PointerEvent<HTMLDivElement>) => {
    const rect = stageRef.current?.getBoundingClientRect();
    if (!rect) return;
    const x = Math.min(rect.width - 28, Math.max(28, e.clientX - rect.left));
    const y = Math.min(rect.height - 28, Math.max(28, e.clientY - rect.top));
    const preset = BURST_LABELS[burstSeq.current % BURST_LABELS.length];
    const id = ++burstSeq.current;
    setBursts((prev) => [...prev.slice(-4), { id, x, y, ...preset }]);
    window.setTimeout(() => {
      setBursts((prev) => prev.filter((b) => b.id !== id));
    }, 950);
  };

  const activeStep = PIPELINE_STEPS[stepIdx];

  return (
    <section
      aria-label="BITSnap interactive showcase"
      className="overflow-hidden rounded-[22px] border-[1.5px] border-ink bg-[#121216] shadow-brutal-lg"
    >
      {/* Interactive Stage (Dark theater frame for crisp Clipo/Wowww pop!) */}
      <div
        ref={stageRef}
        onPointerDown={handleStageTap}
        className="relative h-[300px] sm:h-[320px] w-full overflow-hidden cursor-pointer select-none touch-manipulation"
        style={{
          backgroundImage:
            "radial-gradient(circle at 20% 20%, rgba(229,222,255,0.16), transparent 45%), radial-gradient(circle at 82% 78%, rgba(245,126,16,0.22), transparent 50%), radial-gradient(rgba(255,255,255,0.12) 1px, transparent 1px)",
          backgroundSize: "100% 100%, 100% 100%, 20px 20px",
        }}
      >
        {/* === CLIPO-STYLE CRISSCROSSING PHOTO CONVEYOR RIBBONS === */}
        {/* Ribbon 1: Diagonal lavender photo strip */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -left-8 -right-8 top-6 -rotate-6 overflow-hidden border-y-[1.5px] border-ink bg-lavender/95 py-2 shadow-brutal-sm"
        >
          <div className={cn("flex w-max gap-2 px-2", !prefersReduced && "animate-marquee")}>
            {ribbonTiles.map((tile, idx) => (
              <div
                key={`r1-${idx}`}
                className="relative h-12 w-14 shrink-0 overflow-hidden rounded-lg border-[1.25px] border-ink bg-cream"
              >
                {"thumbnail_url" in tile ? (
                  <img
                    src={tile.thumbnail_url}
                    alt=""
                    loading="lazy"
                    className="h-full w-full object-cover object-[50%_20%]"
                  />
                ) : (
                  <div className={cn("flex h-full w-full items-center justify-center text-lg", tile.bg)}>
                    {tile.emoji}
                  </div>
                )}
                {idx % 3 === 1 && (
                  <span className="absolute right-0.5 top-0.5 flex h-3.5 w-3.5 items-center justify-center rounded-full border border-ink bg-mint">
                    <Check className="h-2.5 w-2.5 text-ink stroke-[3]" />
                  </span>
                )}
              </div>
            ))}
          </div>
        </div>

        {/* Ribbon 2: Reverse-scrolling butter/cream photo strip */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -left-8 -right-8 bottom-7 rotate-[5deg] overflow-hidden border-y-[1.5px] border-ink bg-butter/95 py-2 shadow-brutal-sm"
        >
          <div className={cn("flex w-max gap-2 px-2", !prefersReduced && "animate-marquee-reverse")}>
            {ribbonTiles.map((tile, idx) => (
              <div
                key={`r2-${idx}`}
                className="relative h-11 w-14 shrink-0 overflow-hidden rounded-lg border-[1.25px] border-ink bg-surface"
              >
                {"thumbnail_url" in tile ? (
                  <img
                    src={tile.thumbnail_url}
                    alt=""
                    loading="lazy"
                    className="h-full w-full object-cover object-[50%_25%]"
                  />
                ) : (
                  <div className={cn("flex h-full w-full items-center justify-center text-lg", tile.bg)}>
                    {tile.emoji}
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>

        {/* Center vertical AI Scanner Lens Bar */}
        {!prefersReduced && (
          <motion.div
            aria-hidden="true"
            animate={{ x: ["-46%", "46%"] }}
            transition={{ duration: 4.4, repeat: Infinity, repeatType: "mirror", ease: "easeInOut" }}
            className="pointer-events-none absolute inset-y-0 left-1/2 w-[3px] -translate-x-1/2 bg-[#F57E10] shadow-[0_0_22px_5px_rgba(245,126,16,0.55)]"
          />
        )}

        {/* Top subtle status pills */}
        <div className="pointer-events-none relative z-10 flex items-center justify-between px-3.5 pt-3">
          <span className="inline-flex items-center gap-1.5 rounded-full border-[1.25px] border-ink bg-mint px-2.5 py-0.5 font-display text-[10px] font-bold text-ink shadow-brutal-xs">
            <span className="h-1.5 w-1.5 rounded-full bg-mint-ink animate-pulse" />
            {totalPhotos > 0 ? `${totalPhotos.toLocaleString()} SHOTS LIVE` : "LIVE AT BITSOM"}
          </span>
          <span className="rounded-full border-[1.25px] border-ink bg-surface/95 px-2.5 py-0.5 font-display text-[10px] font-bold text-ink shadow-brutal-xs">
            TAP ANYWHERE ✦
          </span>
        </div>

        {/* === WOWWW.ART-STYLE KINETIC TYPE + AI FACE-LOCK BOUNDING BOX === */}
        <div className="pointer-events-none absolute inset-0 z-20 flex flex-col items-center justify-center px-3 text-center">
          <div className="rounded-2xl border-[1.5px] border-ink bg-[#121216]/85 px-4 py-3 backdrop-blur-[3px] shadow-[4px_4px_0_#F57E10]">
            <p className="font-display text-[1.75rem] sm:text-[2.1rem] font-bold uppercase leading-[1.02] tracking-tight text-white">
              One selfie.
            </p>
            <div className="mt-1.5 flex items-center justify-center gap-2">
              {/* Interactive-looking Figma/AI Bounding Box wrapping "EVERY" */}
              <motion.span
                animate={
                  prefersReduced
                    ? undefined
                    : { scale: [1, 1.04, 1], rotate: [-1.5, 1.5, -1.5] }
                }
                transition={{ duration: 3.2, repeat: Infinity, ease: "easeInOut" }}
                className="relative inline-block border-2 border-[#3B82F6] bg-[#3B82F6]/20 px-2.5 py-0.5"
              >
                {/* Floating match badge perched on the bounding box */}
                <span className="absolute -top-3.5 -left-1 rounded-sm bg-[#3B82F6] px-1.5 py-[1px] font-display text-[9px] font-bold tracking-wider text-white whitespace-nowrap">
                  FACE-LOCK · 98%
                </span>
                {/* 4 crisp corner anchor nodes */}
                <span className="absolute -left-1.5 -top-1.5 h-2.5 w-2.5 border-[1.5px] border-[#3B82F6] bg-white" />
                <span className="absolute -right-1.5 -top-1.5 h-2.5 w-2.5 border-[1.5px] border-[#3B82F6] bg-white" />
                <span className="absolute -bottom-1.5 -left-1.5 h-2.5 w-2.5 border-[1.5px] border-[#3B82F6] bg-white" />
                <span className="absolute -bottom-1.5 -right-1.5 h-2.5 w-2.5 border-[1.5px] border-[#3B82F6] bg-white" />
                <span className="font-display text-[1.75rem] sm:text-[2.1rem] font-bold uppercase leading-none text-butter">
                  Every
                </span>
                {/* Simulated dragging cursor arrow */}
                {!prefersReduced && (
                  <motion.svg
                    viewBox="0 0 24 24"
                    animate={{ x: [0, 7, 0], y: [0, 5, 0] }}
                    transition={{ duration: 2.2, repeat: Infinity, ease: "easeInOut" }}
                    className="absolute -bottom-4 -right-4 h-5 w-5 drop-shadow-[1px_1px_0_#000]"
                  >
                    <path
                      d="M4 3L20 11L12.5 13L9.5 20L4 3Z"
                      fill="#FCE38A"
                      stroke="#18181B"
                      strokeWidth="2"
                      strokeLinejoin="round"
                    />
                  </motion.svg>
                )}
              </motion.span>
              <span className="font-display text-[1.75rem] sm:text-[2.1rem] font-bold uppercase leading-none text-white">
                photo.
              </span>
            </div>
          </div>
        </div>

        {/* === SIMULATED CAMPUS MULTIPLAYER CURSORS (Wowww.art-inspired) === */}
        {!prefersReduced && (
          <>
            <motion.div
              aria-hidden="true"
              animate={{ x: [14, 58, 22, 14], y: [62, 74, 96, 62] }}
              transition={{ duration: 6.5, repeat: Infinity, ease: "easeInOut" }}
              className="pointer-events-none absolute left-0 top-0 z-10 flex items-center gap-0.5"
            >
              <svg viewBox="0 0 20 20" className="h-4 w-4 drop-shadow">
                <path d="M3 2L17 9L10.5 11L8 17.5L3 2Z" fill="#E5DEFF" stroke="#18181B" strokeWidth="1.8" strokeLinejoin="round" />
              </svg>
              <span className="rounded-full border border-ink bg-lavender px-1.5 py-[1px] font-display text-[9px] font-bold text-ink">
                Diya
              </span>
            </motion.div>

            <motion.div
              aria-hidden="true"
              animate={{ x: [-18, -64, -30, -18], y: [-52, -74, -44, -52] }}
              transition={{ duration: 7.4, repeat: Infinity, ease: "easeInOut" }}
              className="pointer-events-none absolute bottom-0 right-0 z-10 flex items-center gap-0.5"
            >
              <svg viewBox="0 0 20 20" className="h-4 w-4 drop-shadow">
                <path d="M3 2L17 9L10.5 11L8 17.5L3 2Z" fill="#C7F9DF" stroke="#18181B" strokeWidth="1.8" strokeLinejoin="round" />
              </svg>
              <span className="rounded-full border border-ink bg-mint px-1.5 py-[1px] font-display text-[9px] font-bold text-ink">
                Aarav
              </span>
            </motion.div>
          </>
        )}

        {/* === TAP-TO-SNAP SHUTTER FLASH RING & FLOATING STICKER === */}
        <AnimatePresence>
          {bursts.map((b) => (
            <React.Fragment key={b.id}>
              <motion.span
                initial={{ scale: 0.2, opacity: 0.9 }}
                animate={{ scale: 2.3, opacity: 0 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.45, ease: "easeOut" }}
                style={{ left: b.x - 24, top: b.y - 24 }}
                className="pointer-events-none absolute z-30 h-12 w-12 rounded-full border-2 border-butter"
              />
              <motion.span
                initial={{ scale: 0.5, y: 0, opacity: 1, rotate: -6 }}
                animate={{ scale: 1.05, y: -42, opacity: 0, rotate: 6 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.85, ease: [0.22, 1, 0.36, 1] }}
                style={{ left: b.x - 44, top: b.y - 16 }}
                className={cn(
                  "pointer-events-none absolute z-30 whitespace-nowrap rounded-full border-[1.5px] border-ink px-2.5 py-1 font-display text-xs font-bold text-ink shadow-brutal-xs",
                  b.color
                )}
              >
                {b.label}
              </motion.span>
            </React.Fragment>
          ))}
        </AnimatePresence>
      </div>

      {/* === CLIPO `04 · AI` INTERACTIVE PIPELINE PILL STRIP === */}
      <div className="border-t-[1.5px] border-ink bg-surface px-3 py-2.5 space-y-2">
        <div className="grid grid-cols-3 gap-1.5">
          {PIPELINE_STEPS.map((step, idx) => {
            const Icon = step.icon;
            const active = idx === stepIdx;
            return (
              <button
                key={step.id}
                type="button"
                onClick={() => setStepIdx(idx)}
                className={cn(
                  "relative flex items-center justify-center gap-1 rounded-full border-[1.25px] border-ink px-2 py-1.5 font-display text-[11px] font-bold transition-colors",
                  active ? "text-ink" : "bg-paper text-muted hover:text-ink"
                )}
              >
                {active && (
                  <motion.span
                    layoutId="hero-pipeline-pill"
                    transition={{ type: "spring", stiffness: 420, damping: 32 }}
                    className={cn("absolute inset-0 rounded-full", step.pillBg)}
                  />
                )}
                <span className="relative z-10 inline-flex items-center gap-1 whitespace-nowrap">
                  <span className="text-[10px] opacity-75">{step.id}</span>
                  <Icon className="h-3 w-3 shrink-0" />
                  <span>{step.label}</span>
                </span>
              </button>
            );
          })}
        </div>

        <div className="flex items-center justify-between gap-2 px-1">
          <AnimatePresence mode="wait">
            <motion.p
              key={activeStep.id}
              initial={{ opacity: 0, y: 4 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={{ duration: 0.18 }}
              className="truncate text-[11px] font-semibold text-muted"
            >
              {activeStep.caption}
            </motion.p>
          </AnimatePresence>

          {onJumpLatest && (
            <button
              type="button"
              onClick={onJumpLatest}
              className="inline-flex shrink-0 items-center gap-0.5 rounded-full border-[1.25px] border-ink bg-butter px-2.5 py-0.5 font-display text-[10px] font-bold text-ink shadow-brutal-xs hover:bg-butter-hover"
            >
              <span>Try now</span>
              <ArrowUpRight className="h-3 w-3" />
            </button>
          )}
        </div>
      </div>
    </section>
  );
};
