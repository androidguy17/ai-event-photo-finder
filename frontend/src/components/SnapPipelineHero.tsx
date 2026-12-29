import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion, useAnimationControls, useReducedMotion } from "framer-motion";
import { Check } from "lucide-react";
import type { HighlightPhoto } from "../api";
import { cn } from "../lib/utils";

interface SnapPipelineHeroProps {
  highlights: HighlightPhoto[];
  totalPhotos: number;
  onJumpLatest?: () => void;
}

type WorkerBeat = "hunt" | "lock" | "carry";

type SelectionTarget =
  | { kind: "find" }
  | { kind: "words"; start: number; count: 1 | 2 };

interface RotatingPhrase {
  id: string;
  words: string[];
  tag: string;
  isPhotoCount?: boolean;
  targets: SelectionTarget[];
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
  {
    id: "live-count",
    words: ["IN", "1,000+", "PHOTOS"],
    tag: "LIVE INDEX · 99%",
    isPhotoCount: true,
    targets: [
      { kind: "words", start: 1, count: 2 },
      { kind: "words", start: 2, count: 1 },
    ],
  },
  {
    id: "in-5-secs",
    words: ["IN", "5", "SECONDS"],
    tag: "INSTANT · 5s",
    targets: [
      { kind: "find" },
      { kind: "words", start: 1, count: 2 },
    ],
  },
  {
    id: "your-gang",
    words: ["WITH", "YOUR", "GANG"],
    tag: "GROUP SHOT · 98%",
    targets: [
      { kind: "words", start: 1, count: 2 },
      { kind: "words", start: 2, count: 1 },
    ],
  },
  {
    id: "every-candid",
    words: ["IN", "EVERY", "CANDID"],
    tag: "UNPOSED · 99%",
    targets: [
      { kind: "words", start: 1, count: 2 },
      { kind: "find" },
    ],
  },
  {
    id: "best-angles",
    words: ["AT", "EVERY", "ANGLE"],
    tag: "3D FACE-LOCK",
    targets: [
      { kind: "words", start: 2, count: 1 },
      { kind: "words", start: 1, count: 2 },
    ],
  },
  {
    id: "stage-moments",
    words: ["ON", "THE", "STAGE"],
    tag: "SPOTLIGHT · HD",
    targets: [
      { kind: "find" },
      { kind: "words", start: 2, count: 1 },
    ],
  },
  {
    id: "group-pic",
    words: ["IN", "GROUP", "PICS"],
    tag: "SQUAD · 1-TAP",
    targets: [
      { kind: "words", start: 1, count: 2 },
      { kind: "words", start: 2, count: 1 },
    ],
  },
  {
    id: "campus-memories",
    words: ["IN", "CAMPUS", "MEMORIES"],
    tag: "BITSoM · HD",
    targets: [
      { kind: "words", start: 2, count: 1 },
      { kind: "words", start: 1, count: 2 },
    ],
  },
  {
    id: "hd-original",
    words: ["IN", "FULL", "HD"],
    tag: "FULL-RES · .ZIP",
    targets: [
      { kind: "find" },
      { kind: "words", start: 1, count: 2 },
    ],
  },
];

const SHUTTER_BLADE_ANGLES = [0, 45, 90, 135, 180, 225, 270, 315];

function useCountUp(
  target: number,
  durationMs: number,
  triggerKey: number,
  disabled: boolean
): number {
  const [value, setValue] = useState(disabled ? target : 0);
  const valueRef = useRef(value);
  valueRef.current = value;
  const lastTriggerRef = useRef(triggerKey);

  useEffect(() => {
    if (disabled || target <= 0) {
      setValue(target);
      return;
    }
    const isFreshCycle = lastTriggerRef.current !== triggerKey;
    lastTriggerRef.current = triggerKey;
    const fromVal = isFreshCycle ? 0 : Math.min(valueRef.current, target);

    let rafId = 0;
    const start = performance.now();
    setValue(fromVal);

    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / durationMs);
      const eased = 1 - Math.pow(1 - t, 3);
      setValue(Math.round(fromVal + eased * (target - fromVal)));
      if (t < 1) {
        rafId = window.requestAnimationFrame(tick);
      }
    };

    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [target, durationMs, triggerKey, disabled]);

  return value;
}

/** Single 35mm cinema frame cell with its own sprocket holes + dark borders. */
const FilmCell: React.FC<{ src: string; alt: string }> = ({ src, alt }) => (
  <div className="flex w-[86px] sm:w-[114px] lg:w-[148px] shrink-0 flex-col bg-[#141418] px-[4px] lg:px-[5px] py-[3px] lg:py-[5px]">
    <div className="flex items-center justify-around pb-[3px] lg:pb-[4px]" aria-hidden="true">
      <span className="h-[4px] w-[6px] lg:h-[5px] lg:w-[8px] rounded-[1px] bg-[#D4D4D8]/85" />
      <span className="h-[4px] w-[6px] lg:h-[5px] lg:w-[8px] rounded-[1px] bg-[#D4D4D8]/85" />
      <span className="h-[4px] w-[6px] lg:h-[5px] lg:w-[8px] rounded-[1px] bg-[#D4D4D8]/85" />
    </div>
    <div className="h-[44px] sm:h-[56px] lg:h-[70px] w-full overflow-hidden rounded-[4px] border border-white/15 bg-[#1F1F26]">
      <img
        src={src}
        alt={alt}
        draggable={false}
        className="h-full w-full object-cover object-[50%_22%]"
      />
    </div>
    <div className="flex items-center justify-around pt-[3px] lg:pt-[4px]" aria-hidden="true">
      <span className="h-[4px] w-[6px] lg:h-[5px] lg:w-[8px] rounded-[1px] bg-[#D4D4D8]/85" />
      <span className="h-[4px] w-[6px] lg:h-[5px] lg:w-[8px] rounded-[1px] bg-[#D4D4D8]/85" />
      <span className="h-[4px] w-[6px] lg:h-[5px] lg:w-[8px] rounded-[1px] bg-[#D4D4D8]/85" />
    </div>
  </div>
);

/** Continuous edge-to-edge 35mm cinema film reel. */
const MovingFilmReel: React.FC<{
  frames: Array<{ src: string; alt: string }>;
  reverse?: boolean;
  paused?: boolean;
}> = ({ frames, reverse = false, paused = false }) => {
  const loop = useMemo(() => [...frames, ...frames, ...frames, ...frames], [frames]);
  return (
    <div className="w-full overflow-hidden border-y-[1.5px] border-black/80 bg-[#141418] shadow-[0_3px_10px_rgba(0,0,0,0.4)]">
      <div
        className={cn(
          "flex w-max",
          !paused && (reverse ? "animate-marquee-reverse" : "animate-marquee")
        )}
        style={{ animationDuration: reverse ? "30s" : "26s" }}
      >
        {loop.map((frame, idx) => (
          <FilmCell key={idx} src={frame.src} alt={frame.alt} />
        ))}
      </div>
    </div>
  );
};

/** Compact, realistic Kodak 35mm camera on the LEFT (chunky on phone too!) with
 *  animated 8-blade mechanical shutter, rotating knurled focus ring, flash pop,
 *  and tactile click bounce. */
const KodakCameraUnit: React.FC<{
  phraseIdx: number;
  clickSeq: number;
  prefersReduced: boolean;
  onSnap: () => void;
}> = ({ phraseIdx, clickSeq, prefersReduced, onSnap }) => {
  const cameraControls = useAnimationControls();
  const shutterBtnControls = useAnimationControls();
  const bladeControls = useAnimationControls();
  const focusRingControls = useAnimationControls();
  const focusAngleRef = useRef(0);

  useEffect(() => {
    if (prefersReduced || clickSeq === 0) return;

    void cameraControls.start({
      x: [0, -2.5, 2.5, -1, 0],
      y: [0, 4.5, -3.5, 1.2, 0],
      rotate: [0, -1.2, 0.9, -0.35, 0],
      scale: [1, 0.985, 1.015, 0.996, 1],
      transition: { duration: 0.42, ease: [0.22, 1, 0.36, 1] },
    });

    void shutterBtnControls.start({
      y: [0, 5.5, -1, 0],
      scaleY: [1, 0.62, 1.05, 1],
      transition: { duration: 0.26, ease: [0.22, 1, 0.36, 1] },
    });

    void bladeControls.start({
      rotate: [0, 39, -3, 0],
      transition: {
        duration: 0.36,
        times: [0, 0.34, 0.78, 1],
        ease: [0.22, 1, 0.36, 1],
      },
    });

    focusAngleRef.current += 24;
    void focusRingControls.start({
      rotate: focusAngleRef.current,
      transition: { duration: 0.52, ease: [0.22, 1, 0.36, 1] },
    });
  }, [clickSeq, prefersReduced, cameraControls, shutterBtnControls, bladeControls, focusRingControls]);

  const exposureNumber = String(phraseIdx + 1).padStart(2, "0");

  return (
    <motion.button
      type="button"
      onClick={onSnap}
      aria-label="Snap camera shutter to preview next highlight"
      animate={cameraControls}
      whileHover={prefersReduced ? undefined : { scale: 1.015 }}
      whileTap={prefersReduced ? undefined : { scale: 0.985 }}
      className="group relative mx-auto block w-[94%] max-w-[342px] sm:max-w-[360px] md:max-w-[336px] lg:max-w-[388px] pt-[24px] sm:pt-[26px] lg:pt-[28px] text-left cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FFE047] rounded-[24px]"
    >
      {/* === KODAK CAMERA TOP DECK === */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 z-10 flex items-end justify-between px-4 sm:px-5 lg:px-6"
      >
        {/* Left Top Deck: Rewind Crank + Flash Housing */}
        <div className="flex items-end gap-2 sm:gap-2.5">
          <div className="flex flex-col items-center">
            <div className="h-[4px] w-3.5 lg:w-4 rounded-t-[2px] border-[1.5px] border-b-0 border-black bg-[#D4D4D8]" />
            <div
              className="h-[11px] w-7 lg:h-[13px] lg:w-9 rounded-t-[4px] border-[2px] border-b-0 border-black bg-[#27272A]"
              style={{
                backgroundImage:
                  "repeating-linear-gradient(90deg, rgba(255,255,255,0.22) 0 1.5px, transparent 1.5px 4px)",
              }}
            />
          </div>

          {/* Fresnel Flash Bulb */}
          <div className="relative flex h-[18px] w-11 lg:h-[21px] lg:w-13 items-center justify-center rounded-t-[6px] border-[2px] border-b-0 border-black bg-[#18181F] px-1 pt-1">
            <div
              className="relative h-full w-full overflow-hidden rounded-[3px] border border-black/80"
              style={{
                backgroundImage:
                  "repeating-linear-gradient(0deg, rgba(24,24,27,0.16) 0 1px, transparent 1px 3px), linear-gradient(180deg, #FFFDF2, #FEF08A 55%, #FACC15)",
              }}
            />
            {!prefersReduced && clickSeq > 0 && (
              <motion.div
                key={`flash-pop-${clickSeq}`}
                initial={{ opacity: 0.95, scale: 0.4 }}
                animate={{ opacity: 0, scale: 1.95 }}
                transition={{ duration: 0.34, ease: "easeOut" }}
                className="pointer-events-none absolute -inset-3 flex items-center justify-center"
              >
                <div className="h-10 w-10 lg:h-12 lg:w-12 rounded-full bg-[#FEF08A]/85 blur-md" />
                <svg
                  viewBox="0 0 32 32"
                  className="absolute h-8 w-8 lg:h-10 lg:w-10 fill-white drop-shadow-[0_0_8px_#FFE047]"
                >
                  <path d="M16 0L19 12L32 16L19 20L16 32L13 20L0 16L13 12Z" />
                </svg>
              </motion.div>
            )}
          </div>
        </div>

        {/* Center Pentaprism Crown */}
        <div className="relative flex h-[24px] sm:h-[26px] lg:h-[28px] items-center gap-1.5 sm:gap-2 rounded-t-[10px] lg:rounded-t-[12px] border-[2px] border-b-0 border-black bg-[#16161C] px-3 sm:px-3.5 lg:px-4 shadow-[inset_0_1px_0_rgba(255,255,255,0.16)]">
          <span className="absolute -top-[4px] left-1/2 -translate-x-1/2 h-[4px] w-8 lg:w-10 rounded-t-[2px] border-[1.5px] border-b-0 border-black bg-[#A1A1AA]" />
          <span className="flex h-3 w-4 items-center justify-center rounded-[3px] border border-white/25 bg-gradient-to-br from-[#60A5FA]/50 via-[#0F172A] to-[#1E293B]">
            <span className="h-1 w-1 rounded-full bg-white/85" />
          </span>
          <span className="inline-flex items-center rounded-[4px] border border-black bg-[#FACC15] px-1.5 lg:px-2 py-[1px] font-display text-[9px] lg:text-[10.5px] font-black tracking-[0.14em] text-[#DC2626] shadow-[1px_1px_0_#000]">
            KODAK
          </span>
          <span className="flex h-2 w-2 rounded-full bg-[#EF4444] shadow-[0_0_8px_#EF4444]" />
        </div>

        {/* Right Top Deck: Exposure Counter + Clicking Red Shutter Button */}
        <div className="flex items-end gap-2">
          <div className="flex h-[16px] lg:h-[18px] items-center gap-1 rounded-t-[5px] border-[2px] border-b-0 border-black bg-[#27272A] px-1.5 font-mono text-[8px] lg:text-[9px] font-bold tabular-nums text-[#FACC15]">
            <span className="text-white/45">EXP</span>
            <span>{exposureNumber}</span>
          </div>

          <div className="relative flex flex-col items-center">
            {!prefersReduced && clickSeq > 0 && (
              <motion.svg
                key={`click-spark-${clickSeq}`}
                viewBox="0 0 40 18"
                initial={{ opacity: 1, y: 4, scale: 0.7 }}
                animate={{ opacity: 0, y: -8, scale: 1.18 }}
                transition={{ duration: 0.34, ease: "easeOut" }}
                className="pointer-events-none absolute -top-[16px] lg:-top-[19px] left-1/2 -translate-x-1/2 h-4 w-9"
              >
                <path
                  d="M8 14L4 5M20 11L20 2M32 14L36 5"
                  stroke="#FACC15"
                  strokeWidth="2.8"
                  strokeLinecap="round"
                />
              </motion.svg>
            )}
            <motion.div
              animate={shutterBtnControls}
              className="origin-bottom h-[9px] w-6 lg:h-[11px] lg:w-8 rounded-t-full border-[2px] border-b-0 border-black bg-gradient-to-b from-[#FB7185] via-[#EF4444] to-[#B91C1C] shadow-[inset_0_1.5px_0_rgba(255,255,255,0.45)]"
            />
            <div className="h-[6px] w-8 lg:h-[7px] lg:w-10 rounded-t-[4px] border-[2px] border-b-0 border-black bg-gradient-to-b from-[#E4E4E7] to-[#71717A]" />
          </div>
        </div>
      </div>

      {/* Left & Right Metal Strap Lugs */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -left-[7px] top-[54%] -translate-y-1/2 z-0 h-8 w-[9px] rounded-l-md border-[2px] border-r-0 border-black bg-[#D4D4D8]"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -right-[7px] top-[54%] -translate-y-1/2 z-0 h-8 w-[9px] rounded-r-md border-[2px] border-l-0 border-black bg-[#D4D4D8]"
      />

      {/* === MAIN KODAK 35MM CAMERA CHASSIS === */}
      <div className="relative z-10 w-full overflow-hidden rounded-[22px] lg:rounded-[24px] border-[2px] border-white/20 bg-[#18181F] shadow-[0_14px_34px_rgba(0,0,0,0.85),0_0_0_1px_rgba(255,255,255,0.08)]">
        {/* Kodak Gold Top Faceplate Band + Red Pinstripe */}
        <div className="border-b-[2px] border-[#DC2626] bg-gradient-to-r from-[#F59E0B] via-[#FACC15] to-[#F59E0B] px-3.5 lg:px-4 py-1.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 min-w-0">
              <span className="inline-flex items-center rounded-[3px] bg-[#18181B] px-1.5 py-[1px] font-mono text-[8.5px] lg:text-[9.5px] font-black tracking-wider text-[#FACC15]">
                35MM
              </span>
              <span className="truncate font-mono text-[9.5px] lg:text-[11px] font-extrabold tracking-wide text-ink">
                youFinder · AI CAM
              </span>
            </div>
            <span className="inline-flex shrink-0 items-center gap-1 rounded bg-ink px-1.5 py-[1px] font-mono text-[8.5px] lg:text-[9.5px] font-extrabold text-[#FFE047]">
              <span className="h-1.5 w-1.5 rounded-full bg-[#34D399]" />
              REC
            </span>
          </div>
        </div>

        {/* Camera Front Body: Leatherette Grips + Prominent Centered Optical Lens */}
        <div className="relative flex items-stretch bg-[#18181F] p-2.5 lg:p-3 gap-2">
          {/* Left Grip Strip */}
          <div
            aria-hidden="true"
            className="flex w-[12px] lg:w-[14px] shrink-0 flex-col items-center justify-between rounded-l-[10px] border border-white/10 bg-[#22222C] py-3"
          >
            <span className="h-1.5 w-1.5 rounded-full bg-[#EF4444]" />
            <span className="h-12 w-[2px] rounded-full bg-white/15" />
            <span className="h-1.5 w-1.5 rounded-full bg-white/25" />
          </div>

          {/* Center Lens Housing Bay */}
          <div
            className="relative flex flex-1 items-center justify-center overflow-hidden rounded-[14px] border-[2px] border-black/90 bg-[#111117] py-4 sm:py-4 lg:py-5 shadow-[inset_0_2px_14px_rgba(0,0,0,0.85)] ring-1 ring-white/10"
            style={{
              backgroundImage:
                "radial-gradient(circle at 50% 50%, rgba(59,130,246,0.12), transparent 68%)",
            }}
          >
            {/* Subtle Flash Sheen on Lens Glass */}
            {!prefersReduced && clickSeq > 0 && (
              <motion.div
                key={`lens-flash-${clickSeq}`}
                aria-hidden="true"
                initial={{ opacity: 0.28 }}
                animate={{ opacity: 0 }}
                transition={{ duration: 0.24, ease: "easeOut" }}
                className="pointer-events-none absolute inset-0 z-20 bg-gradient-to-br from-[#FEF9C3] via-white to-transparent"
              />
            )}

            {/* Top-left mini AF illuminator dot */}
            <span
              aria-hidden="true"
              className="absolute left-2.5 top-2.5 h-2 w-2 rounded-full border border-white/20 bg-[#FACC15]/80 shadow-[0_0_6px_rgba(250,204,21,0.6)]"
            />
            {/* Top-right f/1.8 micro spec */}
            <span
              aria-hidden="true"
              className="absolute right-2.5 top-2 font-mono text-[7.5px] lg:text-[8px] font-bold tracking-wider text-white/40"
            >
              AF · 1/500
            </span>

            {/* Protruding 35mm Optical Lens + 8-Blade Mechanical Shutter */}
            <svg
              viewBox="0 0 300 300"
              aria-hidden="true"
              className="relative z-10 h-[186px] w-[186px] sm:h-[196px] sm:w-[196px] md:h-[184px] md:w-[184px] lg:h-[210px] lg:w-[210px] select-none drop-shadow-[0_10px_20px_rgba(0,0,0,0.8)]"
            >
              <defs>
                <radialGradient id="heroLensBarrel" cx="35%" cy="30%" r="70%">
                  <stop offset="0%" stopColor="#3B3B48" />
                  <stop offset="52%" stopColor="#1E1E28" />
                  <stop offset="100%" stopColor="#09090D" />
                </radialGradient>
                <radialGradient id="heroLensGlass" cx="35%" cy="28%" r="72%">
                  <stop offset="0%" stopColor="#2563EB" stopOpacity="0.65" />
                  <stop offset="42%" stopColor="#0F172A" stopOpacity="0.94" />
                  <stop offset="85%" stopColor="#080C15" stopOpacity="0.99" />
                  <stop offset="100%" stopColor="#04060B" stopOpacity="1" />
                </radialGradient>
                <linearGradient id="heroBladeMetal" x1="0%" y1="0%" x2="100%" y2="100%">
                  <stop offset="0%" stopColor="#3A3A4A" />
                  <stop offset="50%" stopColor="#1E1E28" />
                  <stop offset="100%" stopColor="#101017" />
                </linearGradient>
                <clipPath id="heroApertureClip">
                  <circle cx="150" cy="150" r="84" />
                </clipPath>
              </defs>

              {/* Outer Matte Barrel */}
              <circle
                cx="150"
                cy="150"
                r="144"
                fill="url(#heroLensBarrel)"
                stroke="rgba(255,255,255,0.18)"
                strokeWidth="2.5"
              />

              {/* Rotating Knurled Focus Ring */}
              <motion.g
                animate={focusRingControls}
                style={{ transformOrigin: "150px 150px" }}
              >
                <circle
                  cx="150"
                  cy="150"
                  r="134"
                  fill="none"
                  stroke="rgba(255,255,255,0.22)"
                  strokeWidth="7"
                  strokeDasharray="3 5"
                />
                <circle
                  cx="150"
                  cy="150"
                  r="122"
                  fill="none"
                  stroke="rgba(250,204,21,0.34)"
                  strokeWidth="1.75"
                  strokeDasharray="18 14 4 14"
                />
                <circle cx="150" cy="16" r="3.5" fill="#FACC15" />
              </motion.g>

              {/* Inner Step-Down Bezel & Iconic Red Ring */}
              <circle
                cx="150"
                cy="150"
                r="112"
                fill="#14141C"
                stroke="rgba(255,255,255,0.14)"
                strokeWidth="1.5"
              />
              <circle
                cx="150"
                cy="150"
                r="104"
                fill="none"
                stroke="#EF4444"
                strokeOpacity="0.72"
                strokeWidth="2"
              />
              <circle
                cx="150"
                cy="150"
                r="92"
                fill="#090A10"
                stroke="rgba(255,255,255,0.16)"
                strokeWidth="1.5"
              />

              {/* Engraved Lens Markings */}
              <text
                x="150"
                y="49"
                textAnchor="middle"
                fill="rgba(255,255,255,0.52)"
                fontSize="8"
                fontWeight="700"
                letterSpacing="2.2"
                fontFamily="ui-monospace, SFMono-Regular, monospace"
              >
                KODAK · 35MM · F/1.8
              </text>
              <text
                x="150"
                y="256"
                textAnchor="middle"
                fill="rgba(250,204,21,0.56)"
                fontSize="7.5"
                fontWeight="700"
                letterSpacing="2"
                fontFamily="ui-monospace, SFMono-Regular, monospace"
              >
                AI OPTIC · AUTO FOCUS
              </text>

              {/* Multi-Coated Glass Core */}
              <circle cx="150" cy="150" r="84" fill="url(#heroLensGlass)" />

              {/* Optical Reflections + 8-Blade Mechanical Shutter */}
              <g clipPath="url(#heroApertureClip)">
                <ellipse
                  cx="120"
                  cy="116"
                  rx="32"
                  ry="15"
                  transform="rotate(-32 120 116)"
                  fill="rgba(96,165,250,0.28)"
                />
                <ellipse
                  cx="178"
                  cy="180"
                  rx="18"
                  ry="9"
                  transform="rotate(-32 178 180)"
                  fill="rgba(250,204,21,0.2)"
                />
                <circle
                  cx="150"
                  cy="150"
                  r="44"
                  fill="none"
                  stroke="rgba(96,165,250,0.34)"
                  strokeWidth="1.5"
                />
                <circle
                  cx="150"
                  cy="150"
                  r="20"
                  fill="rgba(59,130,246,0.2)"
                  stroke="rgba(255,255,255,0.22)"
                  strokeWidth="1.2"
                />
                <circle cx="137" cy="136" r="5" fill="rgba(255,255,255,0.55)" />

                {SHUTTER_BLADE_ANGLES.map((angle) => (
                  <g key={angle} transform={`rotate(${angle} 150 150)`}>
                    <motion.path
                      d="M 150 66 L 244 167 L 286 112 L 256 20 L 176 18 Z"
                      fill="url(#heroBladeMetal)"
                      stroke="rgba(255,255,255,0.26)"
                      strokeWidth="1.25"
                      animate={bladeControls}
                      style={{ transformOrigin: "150px 66px" }}
                    />
                  </g>
                ))}
              </g>

              {/* Inner Glass Bevel Rim */}
              <circle
                cx="150"
                cy="150"
                r="84"
                fill="none"
                stroke="rgba(255,255,255,0.22)"
                strokeWidth="1.75"
              />
            </svg>
          </div>

          {/* Right Textured Palm Grip */}
          <div
            aria-hidden="true"
            className="flex w-[16px] lg:w-[20px] shrink-0 flex-col items-center justify-center rounded-r-[10px] border border-white/10 bg-[#22222C] py-3"
            style={{
              backgroundImage:
                "repeating-linear-gradient(180deg, rgba(255,255,255,0.14) 0 2px, transparent 2px 7px)",
            }}
          />
        </div>

        {/* Camera Baseplate Bar */}
        <div className="flex items-center justify-between border-t border-white/10 bg-[#121218] px-3.5 lg:px-4 py-1 font-mono text-[7.5px] lg:text-[8.5px] font-bold tracking-[0.12em] text-white/50">
          <span>KODAK · GOLD 400</span>
          <span className="text-[#FACC15]/80">TAP TO SNAP</span>
          <span className="tabular-nums text-white/65">FRAME {exposureNumber}/09</span>
        </div>
      </div>
    </motion.button>
  );
};

interface BoxRect {
  left: number;
  top: number;
  width: number;
  height: number;
}

/** Right-column editorial typography lockup with giant fixed blue "FIND",
 *  single-line rotating yellow phrases below (zero badge overlap!), and
 *  the live morphing Figma selection box + AI cursor. */
const FigmaEditorialTextStage: React.FC<{
  phrase: RotatingPhrase;
  cycleCount: number;
  animatedPhotoCount: number;
  totalPhotos: number;
  prefersReduced: boolean;
}> = ({
  phrase,
  cycleCount,
  animatedPhotoCount,
  totalPhotos,
  prefersReduced,
}) => {
  const stageRef = useRef<HTMLDivElement | null>(null);
  const findRef = useRef<HTMLSpanElement | null>(null);
  const wordTargetRef = useRef<HTMLSpanElement | null>(null);
  const [box, setBox] = useState<BoxRect | null>(null);
  const [exitingPhrase, setExitingPhrase] = useState<{
    key: number;
    words: string[];
  } | null>(null);
  const prevPhraseIdRef = useRef<string>(phrase.id);
  const latestWordsRef = useRef<string[]>([]);
  const exitSeqRef = useRef<number>(0);

  const activeTarget = phrase.targets[cycleCount % phrase.targets.length];

  const words = useMemo(
    () =>
      phrase.isPhotoCount
        ? totalPhotos > 0
          ? ["IN", `${animatedPhotoCount.toLocaleString()}+`, "PHOTOS"]
          : ["IN", "ALL", "PHOTOS"]
        : phrase.words,
    [phrase, animatedPhotoCount, totalPhotos]
  );

  useEffect(() => {
    if (prevPhraseIdRef.current !== phrase.id) {
      if (!prefersReduced && latestWordsRef.current.length > 0) {
        exitSeqRef.current += 1;
        setExitingPhrase({
          key: exitSeqRef.current,
          words: latestWordsRef.current,
        });
      }
      prevPhraseIdRef.current = phrase.id;
    }
    latestWordsRef.current = words;
  }, [phrase.id, words, prefersReduced]);

  const measureTarget = useCallback(() => {
    const container = stageRef.current;
    const el = activeTarget.kind === "find" ? findRef.current : wordTargetRef.current;
    if (!container || !el) return;

    let left = 0;
    let top = 0;
    let node: HTMLElement | null = el;
    while (node && node !== container) {
      left += node.offsetLeft;
      top += node.offsetTop;
      node = node.offsetParent as HTMLElement | null;
    }

    let width = el.offsetWidth;
    let height = el.offsetHeight;

    if (node !== container) {
      const cRect = container.getBoundingClientRect();
      const wRect = el.getBoundingClientRect();
      left = wRect.left - cRect.left;
      top = wRect.top - cRect.top;
      width = wRect.width;
      height = wRect.height;
    }

    if (width === 0 || height === 0) return;
    const isFind = activeTarget.kind === "find";
    const padX = isFind ? 10 : 8;
    const padY = isFind ? 6 : 5;
    setBox({
      left: left - padX,
      top: top - padY,
      width: width + padX * 2,
      height: height + padY * 2,
    });
  }, [activeTarget.kind]);

  useLayoutEffect(() => {
    measureTarget();
    const raf1 = window.requestAnimationFrame(measureTarget);
    const raf2 = window.requestAnimationFrame(() =>
      window.requestAnimationFrame(measureTarget)
    );

    const observer =
      typeof ResizeObserver !== "undefined"
        ? new ResizeObserver(() => measureTarget())
        : null;
    if (observer) {
      if (stageRef.current) observer.observe(stageRef.current);
      if (findRef.current) observer.observe(findRef.current);
      if (wordTargetRef.current) observer.observe(wordTargetRef.current);
    }

    let fontsActive = true;
    document.fonts?.ready.then(() => {
      if (fontsActive) measureTarget();
    });

    window.addEventListener("resize", measureTarget);
    return () => {
      fontsActive = false;
      window.cancelAnimationFrame(raf1);
      window.cancelAnimationFrame(raf2);
      observer?.disconnect();
      window.removeEventListener("resize", measureTarget);
    };
  }, [phrase.id, cycleCount, animatedPhotoCount, measureTarget]);

  const dimW = box ? Math.round(box.width) : 220;
  const dimH = box ? Math.round(box.height) : 54;
  const posX = box ? Math.max(0, Math.round(box.left)) : 16;
  const posY = box ? Math.max(0, Math.round(box.top)) : 12;

  const isSelectingFind = activeTarget.kind === "find";
  const selectedStart = activeTarget.kind === "words" ? activeTarget.start : -1;
  const selectedEnd =
    activeTarget.kind === "words" ? activeTarget.start + activeTarget.count : -1;

  const beforeWords =
    activeTarget.kind === "words" ? words.slice(0, selectedStart) : words;
  const highlightedWords =
    activeTarget.kind === "words" ? words.slice(selectedStart, selectedEnd) : [];
  const afterWords =
    activeTarget.kind === "words" ? words.slice(selectedEnd) : [];

  return (
    <div className="flex w-full flex-col items-center text-center md:items-start md:text-left">
      {/* Top Status & Coordinate Pill Row */}
      <div className="mb-2.5 sm:mb-3.5 flex flex-wrap items-center justify-center md:justify-start gap-2">
        <span className="inline-flex items-center gap-1.5 rounded-full border-[1.5px] border-black bg-[#18181F] px-3 py-1 font-mono text-[10px] sm:text-[11px] font-bold tracking-wider text-[#FFE047] shadow-[2px_2px_0_#09090B]">
          <span className="h-2 w-2 rounded-full bg-[#34D399] animate-pulse" />
          {totalPhotos > 0
            ? `${totalPhotos.toLocaleString()}+ CAMPUS PHOTOS LIVE`
            : "AI FACE-LOCK · INSTANT"}
        </span>
        <span className="hidden sm:inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/[0.06] px-2.5 py-1 font-mono text-[10px] font-semibold tabular-nums text-white/60">
          <span>AF-LOCK</span>
          <span>X:{posX}</span>
          <span>Y:{posY}</span>
        </span>
      </div>

      {/* Interactive Figma Selection Stage (padded generously so pills never clip or collide) */}
      <div
        ref={stageRef}
        className="relative w-full py-6 sm:py-7 px-3 sm:px-4 md:px-2"
      >
        {/* Subtle Red/Pink Smart-Guide Alignment Crosshairs */}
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
              className="pointer-events-none absolute inset-x-0 z-[5] h-[1px] border-t border-dashed border-[#F43F5E]/40"
            />
            <motion.div
              aria-hidden="true"
              animate={{ left: box.left + box.width / 2 }}
              transition={
                prefersReduced
                  ? { duration: 0 }
                  : { type: "spring", stiffness: 360, damping: 28, mass: 0.7 }
              }
              className="pointer-events-none absolute inset-y-0 z-[5] w-[1px] border-l border-dashed border-[#F43F5E]/40"
            />
          </>
        )}

        {/* LIVE MORPHING FIGMA BLUE SELECTION BOX */}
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
            className={cn(
              "pointer-events-none absolute z-10 border-[1.75px] lg:border-[2px] border-[#3B82F6]",
              isSelectingFind
                ? "bg-[#3B82F6]/[0.16] shadow-[0_0_24px_rgba(59,130,246,0.24)]"
                : "bg-[#3B82F6]/[0.14]"
            )}
          >
            {/* Top-left dynamic tag pill */}
            <motion.span
              key={`${phrase.id}-${cycleCount % 2}`}
              initial={prefersReduced ? false : { opacity: 0, y: 3, scale: 0.92 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              transition={{ duration: 0.18 }}
              className="absolute -top-[20px] lg:-top-[22px] -left-[1.5px] whitespace-nowrap rounded-[3px] bg-[#2563EB] px-1.5 lg:px-2 py-[1.5px] lg:py-[2px] font-mono text-[8px] sm:text-[9px] lg:text-[10px] font-bold tracking-wider text-white shadow-sm"
            >
              {isSelectingFind ? `FIND YOU · ${phrase.tag}` : phrase.tag}
            </motion.span>

            {/* 4 Corner Figma Resize Handles */}
            <span className="absolute -left-[4px] -top-[4px] h-[7px] w-[7px] lg:h-[8px] lg:w-[8px] border-[1.5px] border-[#3B82F6] bg-white" />
            <span className="absolute -right-[4px] -top-[4px] h-[7px] w-[7px] lg:h-[8px] lg:w-[8px] border-[1.5px] border-[#3B82F6] bg-white" />
            <span className="absolute -bottom-[4px] -left-[4px] h-[7px] w-[7px] lg:h-[8px] lg:w-[8px] border-[1.5px] border-[#3B82F6] bg-white" />
            <span className="absolute -bottom-[4px] -right-[4px] h-[7px] w-[7px] lg:h-[8px] lg:w-[8px] border-[1.5px] border-[#3B82F6] bg-white" />

            {/* Bottom-center W × H Dimension Pill */}
            <span className="absolute -bottom-[19px] lg:-bottom-[21px] left-1/2 -translate-x-1/2 whitespace-nowrap rounded-[3px] bg-[#2563EB] px-1.5 lg:px-2 py-[1px] lg:py-[2px] font-mono text-[7.5px] sm:text-[8.5px] lg:text-[9.5px] font-bold tabular-nums text-white shadow-sm">
              {dimW} × {dimH}
            </span>

            {/* Animated Multiplayer Figma Cursor */}
            <motion.div
              key={`cur-${phrase.id}-${cycleCount % 2}`}
              animate={
                prefersReduced ? undefined : { x: [8, 0, 3, 0], y: [6, 0, 2, 0] }
              }
              transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
              className="absolute -bottom-[20px] -right-[24px] lg:-bottom-[22px] lg:-right-[26px] z-20 flex items-start"
            >
              <svg
                viewBox="0 0 24 24"
                className="h-4 w-4 lg:h-5 lg:w-5 drop-shadow-[1px_1.5px_0_rgba(0,0,0,0.8)]"
              >
                <path
                  d="M4 3L20 11L12.5 13L9.5 20L4 3Z"
                  fill="#FFE047"
                  stroke="#18181B"
                  strokeWidth="2.2"
                  strokeLinejoin="round"
                />
              </svg>
              <span className="-ml-1 mt-2.5 lg:mt-3 rounded-[3px] border border-ink bg-[#F57E10] px-1 lg:px-1.5 py-[0.5px] font-mono text-[7px] lg:text-[8.5px] font-extrabold tracking-tight text-white shadow-sm">
                AI
              </span>
            </motion.div>
          </motion.div>
        )}

        {/* Stacked 2-Row Editorial Lockup: Giant Fixed Blue "FIND YOU" + Clean Single-Line Rotating Yellow Phrase */}
        <div className="relative z-20 flex flex-col items-center md:items-start gap-6 sm:gap-7 lg:gap-8">
          <span
            ref={findRef}
            className="inline-block font-display text-[48px] sm:text-[60px] md:text-[62px] lg:text-[78px] xl:text-[88px] font-black uppercase leading-[0.82] tracking-[-0.04em] text-[#60A5FA] drop-shadow-[0_4px_24px_rgba(96,165,250,0.34)] whitespace-nowrap"
          >
            FIND YOU
          </span>

          <div className="relative w-full overflow-hidden py-[4px]">
            {/* Previous phrase scrolling upward and out */}
            {exitingPhrase && !prefersReduced && (
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-y-0 left-0 right-0 flex items-center justify-center md:justify-start"
              >
                <motion.div
                  key={exitingPhrase.key}
                  initial={{ y: "0%", opacity: 1 }}
                  animate={{ y: "-130%", opacity: 0 }}
                  transition={{ duration: 0.36, ease: [0.22, 1, 0.36, 1] }}
                  onAnimationComplete={() =>
                    setExitingPhrase((cur) =>
                      cur?.key === exitingPhrase.key ? null : cur
                    )
                  }
                  className="flex flex-nowrap items-center justify-center md:justify-start gap-x-[0.28em] font-display text-[25px] sm:text-[34px] md:text-[34px] lg:text-[42px] xl:text-[50px] font-black uppercase leading-[0.94] tracking-[-0.025em] text-[#FFE047] tabular-nums whitespace-nowrap"
                >
                  {exitingPhrase.words.map((word, idx) => (
                    <span key={idx} className="inline-block whitespace-nowrap">
                      {word}
                    </span>
                  ))}
                </motion.div>
              </div>
            )}

            {/* Active single-line rotating phrase */}
            <div className="flex flex-nowrap items-center justify-center md:justify-start gap-x-[0.28em] font-display text-[25px] sm:text-[34px] md:text-[34px] lg:text-[42px] xl:text-[50px] font-black uppercase leading-[0.94] tracking-[-0.025em] text-[#FFE047] drop-shadow-[0_2px_14px_rgba(0,0,0,0.5)] tabular-nums whitespace-nowrap">
              {beforeWords.length > 0 &&
                beforeWords.map((word, idx) => (
                  <span key={`b-${idx}`} className="inline-block whitespace-nowrap">
                    <motion.span
                      key={`${phrase.id}-before-${idx}`}
                      initial={prefersReduced ? false : { y: "130%", opacity: 0 }}
                      animate={{ y: "0%", opacity: 1 }}
                      transition={{ duration: 0.38, ease: [0.22, 1, 0.36, 1] }}
                      className="inline-block"
                    >
                      {word}
                    </motion.span>
                  </span>
                ))}
              {highlightedWords.length > 0 && (
                <span ref={wordTargetRef} className="inline-block whitespace-nowrap">
                  <motion.span
                    key={`${phrase.id}-hl`}
                    initial={prefersReduced ? false : { y: "130%", opacity: 0 }}
                    animate={{ y: "0%", opacity: 1 }}
                    transition={{ duration: 0.38, ease: [0.22, 1, 0.36, 1] }}
                    className="inline-block"
                  >
                    {highlightedWords.join(" ")}
                  </motion.span>
                </span>
              )}
              {afterWords.length > 0 &&
                afterWords.map((word, idx) => (
                  <span key={`a-${idx}`} className="inline-block whitespace-nowrap">
                    <motion.span
                      key={`${phrase.id}-after-${idx}`}
                      initial={prefersReduced ? false : { y: "130%", opacity: 0 }}
                      animate={{ y: "0%", opacity: 1 }}
                      transition={{ duration: 0.38, ease: [0.22, 1, 0.36, 1] }}
                      className="inline-block"
                    >
                      {word}
                    </motion.span>
                  </span>
                ))}
            </div>
          </div>
        </div>
      </div>

      {/* Crisp Subtitle */}
      <p className="mt-2 sm:mt-3 max-w-[440px] text-[13.5px] sm:text-[15px] lg:text-base font-medium leading-relaxed text-[#D4D4D8]">
        Drop one quick selfie and spot every group shot of you in seconds — full HD originals, zero endless scrolling.
      </p>
    </div>
  );
};

export const SnapPipelineHero: React.FC<SnapPipelineHeroProps> = ({
  totalPhotos,
}) => {
  const prefersReduced = useReducedMotion();
  const [isDesktop, setIsDesktop] = useState<boolean>(() =>
    typeof window !== "undefined" ? window.innerWidth >= 1024 : true
  );
  const [topBeat, setTopBeat] = useState<WorkerBeat>("hunt");
  const [botBeat, setBotBeat] = useState<WorkerBeat>("hunt");
  const [phraseIdx, setPhraseIdx] = useState(0);
  const [clickSeq, setClickSeq] = useState(0);
  const [countRunKey, setCountRunKey] = useState(0);
  const [savedCount, setSavedCount] = useState(4);
  const [folderPulseKey, setFolderPulseKey] = useState(0);
  const [topSeq, setTopSeq] = useState(0);
  const [botSeq, setBotSeq] = useState(0);
  const timersRef = useRef<number[]>([]);

  useEffect(() => {
    if (typeof window === "undefined" || !window.matchMedia) return;
    const mq = window.matchMedia("(min-width: 1024px)");
    const update = () => setIsDesktop(mq.matches);
    update();
    mq.addEventListener("change", update);
    return () => mq.removeEventListener("change", update);
  }, []);

  const animatedHeroPhotos = useCountUp(
    totalPhotos,
    850,
    countRunKey,
    Boolean(prefersReduced)
  );

  const registerSave = () => {
    setSavedCount((c) => (c >= 99 ? 1 : c + 1));
    setFolderPulseKey((k) => k + 1);
  };

  // Shuffle to the next phrase every 2.2 seconds while keeping FIND constant
  useEffect(() => {
    if (prefersReduced) return;
    const id = window.setInterval(() => {
      setClickSeq((c) => c + 1);
      setPhraseIdx((prev) => {
        const next = (prev + 1) % ROTATING_PHRASES.length;
        if (next === 0) {
          setCountRunKey((k) => k + 1);
        }
        return next;
      });
    }, 2200);
    return () => window.clearInterval(id);
  }, [prefersReduced]);

  // Dual out-of-phase AI hunter bots dragging matched photos with mouse pointers into My Photos!
  useEffect(() => {
    if (prefersReduced) return;

    const CYCLE_MS = 5000;

    const startTopLoop = () => {
      setTopBeat("hunt");
      timersRef.current.push(
        window.setTimeout(() => {
          setTopSeq((s) => s + 1);
          setTopBeat("lock");
        }, 1500),
        window.setTimeout(() => setTopBeat("carry"), 2250),
        window.setTimeout(() => {
          setTopBeat("hunt");
          registerSave();
        }, 3400)
      );
    };

    const startBottomLoop = () => {
      setBotBeat("hunt");
      timersRef.current.push(
        window.setTimeout(() => {
          setBotSeq((s) => s + 1);
          setBotBeat("lock");
        }, 1500),
        window.setTimeout(() => setBotBeat("carry"), 2250),
        window.setTimeout(() => {
          setBotBeat("hunt");
          registerSave();
        }, 3400)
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
      timersRef.current.forEach((t) => window.clearTimeout(t));
      timersRef.current = [];
    };
  }, [prefersReduced]);

  const handleSnap = () => {
    setClickSeq((c) => c + 1);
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
      aria-label="youFinder AI camera showcase"
      className="relative w-full overflow-hidden border-y-[2.5px] border-ink bg-hero-grey-grid shadow-[0_5px_0_#18181B]"
    >
      {/* Top Slanted 35mm Rolling Film Reel */}
      <div className="pointer-events-none relative -mx-10 pt-2 sm:pt-3 -rotate-[2deg] lg:-rotate-[1.4deg] z-10">
        <MovingFilmReel frames={REEL_FRAMES_TOP} paused={Boolean(prefersReduced)} />
      </div>

      {/* === TOP REEL HUNTER ROBO + CARRIED PHOTO (locked together as one unit!) === */}
      <motion.div
        animate={
          prefersReduced
            ? { left: "52%", top: isDesktop ? "11%" : "7%", rotate: 0 }
            : topBeat === "hunt"
            ? isDesktop
              ? { left: ["30%", "64%", "48%"], top: ["11%", "9%", "11%"], rotate: [-7, 7, -3] }
              : { left: ["22%", "74%", "46%"], top: ["7%", "6%", "7%"], rotate: [-7, 7, -3] }
            : topBeat === "lock"
            ? isDesktop
              ? { left: "50%", top: "12%", rotate: -3, scale: 1.06 }
              : { left: "46%", top: "8%", rotate: -3, scale: 1.06 }
            : isDesktop
            ? { left: "90%", top: "48%", rotate: 8, scale: 0.92 }
            : { left: "84%", top: "81%", rotate: 8, scale: 0.92 }
        }
        transition={
          topBeat === "hunt"
            ? { duration: 1.45, ease: "easeInOut" }
            : topBeat === "carry"
            ? { duration: 1.0, ease: [0.22, 1, 0.36, 1] }
            : { type: "spring", stiffness: 280, damping: 20 }
        }
        className="pointer-events-none absolute z-30 -translate-x-1/2 -translate-y-1/2"
      >
        <div className="relative flex items-center">
          <img
            src="/brand/hero/bot-mini.webp"
            alt="AI bot scanning top film reel"
            draggable={false}
            className="h-[40px] sm:h-[48px] lg:h-[60px] w-auto object-contain drop-shadow-[0_4px_10px_rgba(0,0,0,0.65)]"
          />

          {/* Matched photo + white mouse pointer attached directly to the bot */}
          <AnimatePresence>
            {(topBeat === "lock" || topBeat === "carry") && !prefersReduced && (
              <motion.div
                key={`top-drag-${topSeq}`}
                initial={{ scale: 0.45, opacity: 0, x: -6, y: -6 }}
                animate={
                  topBeat === "lock"
                    ? { scale: 0.96, opacity: 1, x: 2, y: 2 }
                    : { scale: 0.62, opacity: 1, x: -4, y: 4 }
                }
                exit={{ scale: 0.15, opacity: 0 }}
                transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
                className="relative -ml-1.5"
              >
                <span className="absolute -top-3.5 lg:-top-4 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-full border-[1.25px] border-black bg-butter px-1.5 lg:px-2 py-[1px] font-display text-[8px] lg:text-[10px] font-bold text-ink shadow-brutal-xs">
                  98% MATCH
                </span>
                <div className="relative h-[42px] w-[62px] lg:h-[58px] lg:w-[88px] overflow-hidden rounded-lg border-[2px] border-[#3B82F6] bg-cream shadow-[3px_3px_0_#000]">
                  <img
                    src="/brand/hero/frame-match-1.webp"
                    alt="Matched top reel photo"
                    className="h-full w-full object-cover object-[50%_22%]"
                  />
                  <span className="absolute right-1 top-1 flex h-3.5 w-3.5 lg:h-4 lg:w-4 items-center justify-center rounded-full border border-ink bg-mint">
                    <Check className="h-2 w-2 lg:h-2.5 lg:w-2.5 text-ink stroke-[3]" />
                  </span>
                </div>
                <svg viewBox="0 0 24 24" className="absolute -bottom-2.5 -right-2.5 h-4 w-4 lg:h-5 lg:w-5 drop-shadow-[1px_1.5px_0_#000]">
                  <path d="M4 3L20 11L12.5 13L9.5 20L4 3Z" fill="#FFFFFF" stroke="#18181B" strokeWidth="2.2" strokeLinejoin="round" />
                </svg>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </motion.div>

      {/* === BOTTOM REEL HUNTER ROBO + CARRIED PHOTO (locked together as one unit!) === */}
      <motion.div
        animate={
          prefersReduced
            ? { left: "44%", top: isDesktop ? "89%" : "93%", rotate: 0 }
            : botBeat === "hunt"
            ? isDesktop
              ? { left: ["64%", "30%", "48%"], top: ["89%", "91%", "89%"], rotate: [7, -7, 3] }
              : { left: ["60%", "20%", "36%"], top: ["92%", "93%", "92%"], rotate: [7, -7, 3] }
            : botBeat === "lock"
            ? isDesktop
              ? { left: "48%", top: "88%", rotate: 4, scale: 1.06 }
              : { left: "36%", top: "90%", rotate: 4, scale: 1.06 }
            : isDesktop
            ? { left: "90%", top: "52%", rotate: -8, scale: 0.92 }
            : { left: "84%", top: "82%", rotate: -8, scale: 0.92 }
        }
        transition={
          botBeat === "hunt"
            ? { duration: 1.45, ease: "easeInOut" }
            : botBeat === "carry"
            ? { duration: 1.0, ease: [0.22, 1, 0.36, 1] }
            : { type: "spring", stiffness: 280, damping: 20 }
        }
        className="pointer-events-none absolute z-30 -translate-x-1/2 -translate-y-1/2"
      >
        <div className="relative flex items-center">
          <img
            src="/brand/hero/bot-mini.webp"
            alt="AI bot scanning bottom film reel"
            draggable={false}
            style={{ filter: "hue-rotate(-75deg) saturate(1.1)" }}
            className="h-[40px] sm:h-[48px] lg:h-[60px] w-auto object-contain drop-shadow-[0_4px_10px_rgba(0,0,0,0.65)]"
          />

          {/* Matched photo + yellow mouse pointer attached directly to the bot */}
          <AnimatePresence>
            {(botBeat === "lock" || botBeat === "carry") && !prefersReduced && (
              <motion.div
                key={`bot-drag-${botSeq}`}
                initial={{ scale: 0.45, opacity: 0, x: -6, y: 6 }}
                animate={
                  botBeat === "lock"
                    ? { scale: 0.96, opacity: 1, x: 2, y: -2 }
                    : { scale: 0.62, opacity: 1, x: -4, y: -4 }
                }
                exit={{ scale: 0.15, opacity: 0 }}
                transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
                className="relative -ml-1.5"
              >
                <span className="absolute -top-3.5 lg:-top-4 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-full border-[1.25px] border-black bg-mint px-1.5 lg:px-2 py-[1px] font-display text-[8px] lg:text-[10px] font-bold text-ink shadow-brutal-xs">
                  97% MATCH
                </span>
                <div className="relative h-[42px] w-[62px] lg:h-[58px] lg:w-[88px] overflow-hidden rounded-lg border-[2px] border-[#3B82F6] bg-cream shadow-[3px_3px_0_#000]">
                  <img
                    src="/brand/hero/frame-match-2.webp"
                    alt="Matched bottom reel photo"
                    className="h-full w-full object-cover object-[50%_22%]"
                  />
                  <span className="absolute right-1 top-1 flex h-3.5 w-3.5 lg:h-4 lg:w-4 items-center justify-center rounded-full border border-ink bg-mint">
                    <Check className="h-2 w-2 lg:h-2.5 lg:w-2.5 text-ink stroke-[3]" />
                  </span>
                </div>
                <svg viewBox="0 0 24 24" className="absolute -bottom-2.5 -right-2.5 h-4 w-4 lg:h-5 lg:w-5 drop-shadow-[1px_1.5px_0_#000]">
                  <path d="M4 3L20 11L12.5 13L9.5 20L4 3Z" fill="#FCE38A" stroke="#18181B" strokeWidth="2.2" strokeLinejoin="round" />
                </svg>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </motion.div>

      {/* === LIVE "MY PHOTOS" SAVED FOLDER (fully inside viewport, zero edge clipping!) === */}
      <motion.div
        key={`folder-wrap-${folderPulseKey > 0 ? "active" : "idle"}`}
        animate={
          folderPulseKey > 0 && !prefersReduced
            ? { scale: [1, 1.12, 0.96, 1] }
            : { scale: 1 }
        }
        transition={{ duration: 0.4, ease: "easeOut" }}
        className="pointer-events-none absolute right-3 sm:right-5 lg:right-6 xl:right-8 bottom-[78px] sm:bottom-[94px] lg:bottom-auto lg:top-1/2 lg:-translate-y-1/2 z-20 flex flex-col items-center"
      >
        <AnimatePresence>
          {folderPulseKey > 0 && (
            <motion.span
              key={folderPulseKey}
              initial={{ y: 4, scale: 0.6, opacity: 0 }}
              animate={{ y: -24, scale: 1.06, opacity: 1 }}
              exit={{ y: -38, opacity: 0 }}
              transition={{ duration: 0.68, ease: "easeOut" }}
              className="absolute -top-3 lg:-top-4 right-0 z-30 whitespace-nowrap rounded-full border-[1.25px] border-black bg-mint px-2 lg:px-2.5 py-[1px] font-display text-[9.5px] lg:text-[11.5px] font-bold text-mint-ink shadow-brutal-xs"
            >
              +1 Saved!
            </motion.span>
          )}
        </AnimatePresence>

        <span className="absolute -right-1 -top-2 z-20 flex h-6 min-w-[24px] lg:h-7 lg:min-w-[28px] items-center justify-center rounded-full border-[1.5px] border-black bg-mint px-1.5 font-display text-[10px] lg:text-[12px] font-bold tabular-nums text-ink shadow-brutal-xs">
          {savedCount}
        </span>

        <div className="relative h-[64px] w-[78px] sm:h-[78px] sm:w-[94px] lg:h-[104px] lg:w-[126px] xl:h-[116px] xl:w-[140px]">
          <svg viewBox="0 0 100 80" className="absolute inset-0 h-full w-full drop-shadow-[0_5px_10px_rgba(0,0,0,0.45)]" aria-hidden="true">
            <path
              d="M6 18C6 14 9 11 13 11H35L42 19H87C91 19 94 22 94 26V67C94 71 91 74 87 74H13C9 74 6 71 6 67V18Z"
              fill="#EAB308"
              stroke="#09090B"
              strokeWidth="2.5"
              strokeLinejoin="round"
            />
          </svg>
          <div className="absolute left-2 lg:left-3 top-1.5 lg:top-2.5 h-6 w-9 lg:h-10 lg:w-14 -rotate-6 overflow-hidden rounded-[4px] border-[1.5px] border-black bg-cream shadow-sm">
            <img src="/brand/hero/frame-match-1.webp" alt="" className="h-full w-full object-cover" />
          </div>
          <div className="absolute right-2 lg:right-3 top-1 lg:top-2 h-6 w-9 lg:h-10 lg:w-14 rotate-6 overflow-hidden rounded-[4px] border-[1.5px] border-black bg-cream shadow-sm">
            <img src="/brand/hero/frame-match-2.webp" alt="" className="h-full w-full object-cover" />
          </div>
          <svg viewBox="0 0 100 80" className="absolute inset-0 h-full w-full" aria-label="My Photos folder">
            <path
              d="M4 31C4 27.5 6.8 25 10.2 25H89.8C93.2 25 96 27.5 96 31L92.5 67C92.1 71 88.9 74 85 74H15C11.1 74 7.9 71 7.5 67L4 31Z"
              fill="#FCE38A"
              stroke="#09090B"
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

      {/* Main Studio-Grey Split Stage: Camera on LEFT, Bold Editorial Text on RIGHT (Stacked cleanly on Mobile) */}
      <div className="relative z-10 mx-auto w-full max-w-[1220px] px-4 sm:px-6 lg:px-10 lg:pr-[156px] xl:pr-[176px] pt-9 pb-24 sm:pt-11 sm:pb-24 lg:py-16">
        <div className="grid grid-cols-1 md:grid-cols-[minmax(0,336px)_1fr] lg:grid-cols-[minmax(0,392px)_1fr] items-center gap-7 sm:gap-9 lg:gap-12">
          {/* LEFT: Compact Kodak 35mm Camera (chunky on phone!) with Animated Lens & 8-Blade Shutter */}
          <div className="flex w-full justify-center md:justify-start">
            <KodakCameraUnit
              phraseIdx={phraseIdx}
              clickSeq={clickSeq}
              prefersReduced={Boolean(prefersReduced)}
              onSnap={handleSnap}
            />
          </div>

          {/* RIGHT: Giant Fixed Blue "FIND" + Rotating Yellow Phrase + Morphing Figma Selection Box */}
          <div className="min-w-0 w-full">
            <FigmaEditorialTextStage
              phrase={activePhrase}
              cycleCount={countRunKey}
              animatedPhotoCount={animatedHeroPhotos}
              totalPhotos={totalPhotos}
              prefersReduced={Boolean(prefersReduced)}
            />
          </div>
        </div>
      </div>

      {/* Bottom Slanted 35mm Rolling Film Reel */}
      <div className="pointer-events-none relative -mx-10 pb-2 sm:pb-3 rotate-[2deg] lg:rotate-[1.4deg] z-10">
        <MovingFilmReel frames={REEL_FRAMES_BOTTOM} reverse paused={Boolean(prefersReduced)} />
      </div>
    </section>
  );
};
