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

type Beat = "scan" | "found" | "drag" | "saved";

interface PeerPreset {
  skin: string;
  hair: string;
  style: number; // 0..7 distinct hairstyles
  mouth: "smile" | "grin" | "small";
  facialHair?: "beard" | "mustache";
  earrings?: boolean;
  blush?: boolean;
}

const PEER_PRESETS: PeerPreset[] = [
  { skin: "#F7D9C4", hair: "#27272A", style: 0, mouth: "smile", earrings: true },        // long straight hair + earrings
  { skin: "#8F5636", hair: "#18181B", style: 1, mouth: "grin", blush: true },            // fluffy curly afro
  { skin: "#D59A72", hair: "#3B2418", style: 2, mouth: "smile", blush: true },           // high top bun + bangs
  { skin: "#C88B63", hair: "#27272A", style: 3, mouth: "small", facialHair: "beard" },   // short spiky crop + beard
  { skin: "#EAC0A2", hair: "#5C3A21", style: 4, mouth: "grin", earrings: true },         // side-swept waves + earrings
  { skin: "#B67750", hair: "#18181B", style: 5, mouth: "grin" },                         // high ponytail
  { skin: "#F2C9AC", hair: "#3F3F46", style: 6, mouth: "smile", facialHair: "mustache" },// short side-part + mustache
  { skin: "#E2B190", hair: "#2C1B12", style: 7, mouth: "smile", blush: true },           // shoulder bob + side fringe
];

const PeerAvatar: React.FC<{
  cx: number;
  cy: number;
  preset: PeerPreset;
  shirt: string;
  isCenter?: boolean;
}> = ({ cx, cy, preset, shirt, isCenter = false }) => {
  const r = isCenter ? 8 : 7.3;
  const shoulderW = isCenter ? 14 : 12.5;
  const shoulderTop = cy + r + 3.5;

  return (
    <g opacity={isCenter ? 0.94 : 0.88}>
      {/* Hair drawn behind head (long, curly, ponytail, waves, bob) */}
      {preset.style === 0 && (
        <path
          d={`M${cx - r - 2} ${cy - 1}C${cx - r - 3} ${cy + 14} ${cx - r - 1} ${cy + 18} ${cx - r + 2} ${cy + 19}L${cx + r - 2} ${cy + 19}C${cx + r + 1} ${cy + 18} ${cx + r + 3} ${cy + 14} ${cx + r + 2} ${cy - 1}Z`}
          fill={preset.hair}
          stroke="#18181B"
          strokeWidth="1.2"
        />
      )}
      {preset.style === 1 && (
        <g fill={preset.hair} stroke="#18181B" strokeWidth="1.1">
          <circle cx={cx - r + 0.5} cy={cy - 4.5} r="4.6" />
          <circle cx={cx + r - 0.5} cy={cy - 4.5} r="4.6" />
          <circle cx={cx} cy={cy - r - 1} r="5.2" />
          <circle cx={cx - r - 1.5} cy={cy + 0.5} r="4" />
          <circle cx={cx + r + 1.5} cy={cy + 0.5} r="4" />
        </g>
      )}
      {preset.style === 2 && (
        <circle
          cx={cx}
          cy={cy - r - 2.6}
          r="4.2"
          fill={preset.hair}
          stroke="#18181B"
          strokeWidth="1.3"
        />
      )}
      {preset.style === 4 && (
        <path
          d={`M${cx - r - 2.2} ${cy - 2}Q${cx - r - 3.5} ${cy + 9} ${cx - r - 1} ${cy + 16}L${cx + r + 1} ${cy + 16}Q${cx + r + 3.5} ${cy + 9} ${cx + r + 2.2} ${cy - 2}Z`}
          fill={preset.hair}
          stroke="#18181B"
          strokeWidth="1.1"
        />
      )}
      {preset.style === 5 && (
        <path
          d={`M${cx + r - 1} ${cy - r + 1}Q${cx + r + 6} ${cy - 3} ${cx + r + 3.5} ${cy + 10}Q${cx + r + 0.5} ${cy + 8} ${cx + r - 1} ${cy - 1}Z`}
          fill={preset.hair}
          stroke="#18181B"
          strokeWidth="1.2"
        />
      )}
      {preset.style === 7 && (
        <path
          d={`M${cx - r - 2} ${cy - 1}Q${cx - r - 2} ${cy + 10} ${cx - r + 1} ${cy + 11.5}L${cx + r - 1} ${cy + 11.5}Q${cx + r + 2} ${cy + 10} ${cx + r + 2} ${cy - 1}Z`}
          fill={preset.hair}
          stroke="#18181B"
          strokeWidth="1.2"
        />
      )}

      {/* Shoulders / muted pastel outfit */}
      <path
        d={`M${cx - shoulderW} 52C${cx - shoulderW} ${shoulderTop + 4} ${cx - shoulderW / 2} ${shoulderTop} ${cx} ${shoulderTop}C${cx + shoulderW / 2} ${shoulderTop} ${cx + shoulderW} ${shoulderTop + 4} ${cx + shoulderW} 52Z`}
        fill={shirt}
        stroke="#18181B"
        strokeWidth="1.45"
      />

      {/* Head */}
      <circle cx={cx} cy={cy} r={r} fill={preset.skin} stroke="#18181B" strokeWidth="1.45" />

      {/* Front hair / bangs / crop */}
      {preset.style === 0 && (
        <path
          d={`M${cx - r} ${cy - 1}C${cx - r} ${cy - r - 1} ${cx + r} ${cy - r - 1} ${cx + r} ${cy - 1}C${cx + r - 2} ${cy - 5} ${cx + 2} ${cy - 5} ${cx} ${cy - 3}C${cx - 2} ${cy - 5} ${cx - r + 2} ${cy - 5} ${cx - r} ${cy - 1}Z`}
          fill={preset.hair}
        />
      )}
      {preset.style === 1 && (
        <path
          d={`M${cx - r} ${cy - 1.5}C${cx - r + 1} ${cy - r} ${cx + r - 1} ${cy - r} ${cx + r} ${cy - 1.5}C${cx + 4} ${cy - 5.5} ${cx - 4} ${cy - 5.5} ${cx - r} ${cy - 1.5}Z`}
          fill={preset.hair}
        />
      )}
      {preset.style === 2 && (
        <path
          d={`M${cx - r} ${cy - 1}C${cx - r} ${cy - r - 0.5} ${cx + r} ${cy - r - 0.5} ${cx + r} ${cy - 1}L${cx + r - 1.5} ${cy - 3}L${cx - r + 1.5} ${cy - 3}Z`}
          fill={preset.hair}
        />
      )}
      {preset.style === 3 && (
        <path
          d={`M${cx - r} ${cy - 1.5}L${cx - r + 1.5} ${cy - r - 1}L${cx - 2.5} ${cy - r + 0.5}L${cx} ${cy - r - 1.8}L${cx + 3} ${cy - r + 0.2}L${cx + r - 1} ${cy - r - 0.6}L${cx + r} ${cy - 1.5}C${cx + 4} ${cy - 5} ${cx - 4} ${cy - 5} ${cx - r} ${cy - 1.5}Z`}
          fill={preset.hair}
          stroke="#18181B"
          strokeWidth="0.9"
          strokeLinejoin="round"
        />
      )}
      {preset.style === 4 && (
        <path
          d={`M${cx - r} ${cy - 1}C${cx - r} ${cy - r - 0.8} ${cx + r} ${cy - r - 0.8} ${cx + r} ${cy - 1}C${cx + 5} ${cy - 6} ${cx - 2} ${cy - 2.5} ${cx - r} ${cy - 1}Z`}
          fill={preset.hair}
        />
      )}
      {preset.style === 5 && (
        <path
          d={`M${cx - r} ${cy - 1.5}C${cx - r} ${cy - r - 0.5} ${cx + r} ${cy - r - 0.5} ${cx + r} ${cy - 1.5}C${cx + 4} ${cy - 5} ${cx - 4} ${cy - 5} ${cx - r} ${cy - 1.5}Z`}
          fill={preset.hair}
        />
      )}
      {preset.style === 6 && (
        <path
          d={`M${cx - r} ${cy - 1.5}C${cx - r - 0.5} ${cy - r - 0.5} ${cx + r + 0.5} ${cy - r - 0.5} ${cx + r} ${cy - 1.5}C${cx + 4} ${cy - 6.2} ${cx - 3.5} ${cy - 3} ${cx - r} ${cy - 1.5}Z`}
          fill={preset.hair}
        />
      )}
      {preset.style === 7 && (
        <path
          d={`M${cx - r - 0.5} ${cy}C${cx - r} ${cy - r - 0.8} ${cx + r} ${cy - r - 0.8} ${cx + r + 0.5} ${cy}C${cx + 4} ${cy - 4.5} ${cx - 1} ${cy - 3} ${cx - r - 0.5} ${cy}Z`}
          fill={preset.hair}
        />
      )}

      {/* Optional earrings */}
      {preset.earrings && (
        <>
          <circle cx={cx - r - 0.4} cy={cy + 2.2} r="1" fill="#FCE38A" stroke="#18181B" strokeWidth="0.6" />
          <circle cx={cx + r + 0.4} cy={cy + 2.2} r="1" fill="#FCE38A" stroke="#18181B" strokeWidth="0.6" />
        </>
      )}

      {/* Optional beard / mustache */}
      {preset.facialHair === "beard" && (
        <path
          d={`M${cx - r + 1.2} ${cy + 2.2}Q${cx} ${cy + r + 2.5} ${cx + r - 1.2} ${cy + 2.2}Q${cx} ${cy + r - 1.5} ${cx - r + 1.2} ${cy + 2.2}Z`}
          fill={preset.hair}
          opacity="0.88"
        />
      )}
      {preset.facialHair === "mustache" && (
        <path
          d={`M${cx - 2.6} ${cy + 2.4}Q${cx} ${cy + 1.2} ${cx + 2.6} ${cy + 2.4}`}
          fill="none"
          stroke={preset.hair}
          strokeWidth="1.4"
          strokeLinecap="round"
        />
      )}

      {/* Eyes */}
      <circle cx={cx - 2.4} cy={cy + 0.6} r="0.95" fill="#18181B" />
      <circle cx={cx + 2.4} cy={cy + 0.6} r="0.95" fill="#18181B" />

      {/* Optional rosy cheeks */}
      {preset.blush && (
        <>
          <ellipse cx={cx - 4.3} cy={cy + 2.5} rx="1.4" ry="0.8" fill="#FF9AA2" opacity="0.6" />
          <ellipse cx={cx + 4.3} cy={cy + 2.5} rx="1.4" ry="0.8" fill="#FF9AA2" opacity="0.6" />
        </>
      )}

      {/* Varied mouth expression */}
      {preset.mouth === "grin" ? (
        <path
          d={`M${cx - 2.3} ${cy + 3.4}Q${cx} ${cy + 6.1} ${cx + 2.3} ${cy + 3.4}Z`}
          fill="#FFFFFF"
          stroke="#18181B"
          strokeWidth="0.9"
        />
      ) : preset.mouth === "small" ? (
        <path
          d={`M${cx - 1.5} ${cy + 4}Q${cx} ${cy + 4.9} ${cx + 1.5} ${cy + 4}`}
          fill="none"
          stroke="#18181B"
          strokeWidth="1"
          strokeLinecap="round"
        />
      ) : (
        <path
          d={`M${cx - 2.1} ${cy + 3.7}Q${cx} ${cy + 5.4} ${cx + 2.1} ${cy + 3.7}`}
          fill="none"
          stroke="#18181B"
          strokeWidth="1.05"
          strokeLinecap="round"
        />
      )}
    </g>
  );
};

/** Tiny reusable 3-person group photo illustration.
 *  Every peer has a unique hairstyle & skin tone; when `hasHero` is true, the orange-jacket hero stands out! */
const GroupPhotoFrame: React.FC<{
  bg: string;
  hasHero?: boolean;
  variant: number;
  highlightBox?: boolean;
}> = ({ bg, hasHero = false, variant, highlightBox = false }) => {
  const peerColors = [
    ["#C4B5FD", "#CBD5E1", "#E2E8F0"],
    ["#B8E8D0", "#D1D5DB", "#DDD6FE"],
    ["#E2E8F0", "#C4B5FD", "#D8F3DC"],
    ["#D1D5DB", "#BAE6FD", "#E9D5FF"],
  ][variant % 4];

  const leftPreset = PEER_PRESETS[(variant * 3) % PEER_PRESETS.length];
  const rightPreset = PEER_PRESETS[(variant * 3 + 1) % PEER_PRESETS.length];
  const centerPreset = PEER_PRESETS[(variant * 3 + 2) % PEER_PRESETS.length];

  return (
    <svg viewBox="0 0 84 52" className="h-full w-full block" aria-hidden="true">
      <rect width="84" height="52" fill={bg} />
      <circle cx="14" cy="12" r="9" fill="#FFFFFF" opacity="0.35" />
      <circle cx="72" cy="14" r="7" fill="#FFFFFF" opacity="0.3" />

      {/* Left Peer (unique hairstyle & skin tone) */}
      <PeerAvatar cx={19} cy={24} preset={leftPreset} shirt={peerColors[0]} />

      {/* Right Peer (unique hairstyle & skin tone) */}
      <PeerAvatar cx={65} cy={24.5} preset={rightPreset} shirt={peerColors[1]} />

      {/* Center Student: Either distinct Orange-Jacket Hero OR unique muted peer */}
      {hasHero ? (
        <g>
          <path
            d="M27 52C27 38.5 33.5 33 42 33C50.5 33 57 38.5 57 52Z"
            fill="#F57E10"
            stroke="#18181B"
            strokeWidth="1.6"
          />
          <path d="M38 33.5L42 48L46 33.5Z" fill="#FFFFFF" stroke="#18181B" strokeWidth="1.2" />
          <circle cx="42" cy="21.5" r="9" fill="#F2C7A5" stroke="#18181B" strokeWidth="1.6" />
          <path
            d="M33 20.5C32.5 12.5 37.5 9.5 42.5 10C48 10.5 51.5 14 51 20.5C47.5 15.5 38 15 33 20.5Z"
            fill="#18181B"
          />
          <circle cx="38.5" cy="21.8" r="2.7" fill="#FFFFFF" fillOpacity="0.45" stroke="#18181B" strokeWidth="1.25" />
          <circle cx="45.5" cy="21.8" r="2.7" fill="#FFFFFF" fillOpacity="0.45" stroke="#18181B" strokeWidth="1.25" />
          <line x1="41.2" y1="21.8" x2="42.8" y2="21.8" stroke="#18181B" strokeWidth="1.2" />
          <circle cx="38.5" cy="22" r="0.95" fill="#18181B" />
          <circle cx="45.5" cy="22" r="0.95" fill="#18181B" />
          <path d="M39.5 26.2Q42 28.4 44.5 26.2" fill="none" stroke="#18181B" strokeWidth="1.3" strokeLinecap="round" />

          {highlightBox && (
            <g stroke="#2563EB" strokeWidth="1.8" fill="none" strokeLinecap="round">
              <path d="M30 14V10H34" />
              <path d="M50 10H54V14" />
              <path d="M54 27V31H50" />
              <path d="M34 31H30V27" />
            </g>
          )}
        </g>
      ) : (
        <PeerAvatar cx={42} cy={23} preset={centerPreset} shirt={peerColors[2]} isCenter />
      )}
    </svg>
  );
};

/** Perforated 35mm cinema film reel strip with sprocket holes along top & bottom. */
const FilmReelStrip: React.FC<{
  frames: Array<{ bg: string; hasHero: boolean; variant: number }>;
  reverse?: boolean;
  paused?: boolean;
}> = ({ frames, reverse = false, paused = false }) => {
  const loop = useMemo(() => [...frames, ...frames], [frames]);
  const holes = useMemo(() => Array.from({ length: 18 }), []);

  return (
    <div className="relative bg-[#18181B] py-[5px] border-y-[1.5px] border-ink shadow-brutal-xs">
      {/* Top sprocket holes */}
      <div className="flex items-center justify-around px-1 pb-[4px]" aria-hidden="true">
        {holes.map((_, i) => (
          <span key={`t-${i}`} className="h-[5px] w-[7px] rounded-[1.5px] bg-[#FAF8F3] shrink-0" />
        ))}
      </div>

      {/* Moving film frames */}
      <div className="overflow-hidden">
        <div
          className={cn(
            "flex w-max gap-[6px] px-1",
            !paused && (reverse ? "animate-marquee-reverse" : "animate-marquee")
          )}
          style={{ animationDuration: reverse ? "22s" : "20s" }}
        >
          {loop.map((f, idx) => (
            <div
              key={idx}
              className="relative h-[44px] w-[72px] sm:h-[48px] sm:w-[78px] shrink-0 overflow-hidden rounded-[4px] border border-[#3F3F46] bg-cream"
            >
              <GroupPhotoFrame
                bg={f.bg}
                hasHero={f.hasHero}
                variant={f.variant}
                highlightBox={f.hasHero}
              />
              {f.hasHero && (
                <span className="absolute right-0.5 top-0.5 flex h-3.5 w-3.5 items-center justify-center rounded-full border border-ink bg-mint">
                  <Check className="h-2.5 w-2.5 text-ink stroke-[3]" />
                </span>
              )}
            </div>
          ))}
        </div>
      </div>

      {/* Bottom sprocket holes */}
      <div className="flex items-center justify-around px-1 pt-[4px]" aria-hidden="true">
        {holes.map((_, i) => (
          <span key={`b-${i}`} className="h-[5px] w-[7px] rounded-[1.5px] bg-[#FAF8F3] shrink-0" />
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
  const [beat, setBeat] = useState<Beat>("scan");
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
      setBeat("scan");
      timersRef.current = [
        window.setTimeout(() => setBeat("found"), 1350),
        window.setTimeout(() => setBeat("drag"), 2050),
        window.setTimeout(() => {
          setBeat("saved");
          setSavedCount((c) => (c >= 99 ? 1 : c + 1));
        }, 3250),
        window.setTimeout(() => {
          runCycle(side === "top" ? "bottom" : "top");
        }, 4350),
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
    setBeat("found");
    timersRef.current = [
      window.setTimeout(() => setBeat("drag"), 450),
      window.setTimeout(() => {
        setBeat("saved");
        setSavedCount((c) => (c >= 99 ? 1 : c + 1));
      }, 1500),
      window.setTimeout(() => setBeat("scan"), 2650),
      window.setTimeout(() => {
        setReelSide(nextSide === "top" ? "bottom" : "top");
        setBeat("found");
      }, 3950),
    ];
  };

  const isHappy = beat === "found" || beat === "drag" || beat === "saved";

  const topFrames = useMemo(
    () => [
      { bg: "#F3F0FF", hasHero: false, variant: 0 },
      { bg: "#FEF9E7", hasHero: true, variant: 1 },
      { bg: "#ECFDF5", hasHero: false, variant: 2 },
      { bg: "#F8FAFC", hasHero: false, variant: 3 },
      { bg: "#FFF1E6", hasHero: true, variant: 4 },
      { bg: "#F3F0FF", hasHero: false, variant: 5 },
    ],
    []
  );

  const bottomFrames = useMemo(
    () => [
      { bg: "#ECFDF5", hasHero: false, variant: 6 },
      { bg: "#F3F0FF", hasHero: false, variant: 7 },
      { bg: "#FEF9E7", hasHero: true, variant: 8 },
      { bg: "#F8FAFC", hasHero: false, variant: 9 },
      { bg: "#ECFDF5", hasHero: true, variant: 10 },
      { bg: "#FFF1E6", hasHero: false, variant: 11 },
    ],
    []
  );

  return (
    <section
      aria-label="BITSnap animated film reel showcase"
      className="overflow-hidden rounded-[22px] border-[1.5px] border-ink bg-paper shadow-brutal-lg"
    >
      {/* Interactive Cream Stage with Top & Bottom Tilted 35mm Reels */}
      <div
        onPointerDown={handleTapTrigger}
        className="relative h-[306px] sm:h-[322px] w-full overflow-hidden cursor-pointer select-none touch-manipulation"
        style={{
          backgroundImage: "radial-gradient(rgba(24,24,27,0.09) 1px, transparent 1px)",
          backgroundSize: "18px 18px",
        }}
      >
        {/* TOP 35MM FILM REEL (tilted -3.5°, edge to edge, scrolling left) */}
        <div className="pointer-events-none absolute -left-8 -right-8 top-[10px] -rotate-[3.2deg] z-10">
          <FilmReelStrip frames={topFrames} paused={Boolean(prefersReduced)} />
        </div>

        {/* BOTTOM 35MM FILM REEL (tilted +3.5°, edge to edge, scrolling right) */}
        <div className="pointer-events-none absolute -left-8 -right-8 bottom-[10px] rotate-[3.2deg] z-10">
          <FilmReelStrip frames={bottomFrames} reverse paused={Boolean(prefersReduced)} />
        </div>

        {/* === CENTER STAGE: YOU (left) · CUTE MINI BOT (center) · MY PHOTOS FOLDER (right) === */}
        <div className="relative z-20 flex h-full items-center justify-between px-3 sm:px-6 pt-2">
          {/* LEFT: YOU — exact same orange-jacket + glasses hero, ALWAYS looking right at the bot */}
          <motion.div
            animate={
              isHappy && !prefersReduced
                ? { y: [0, -5, 0], rotate: [0, 3, 0] }
                : { y: [0, -2, 0] }
            }
            transition={{ duration: isHappy ? 0.65 : 2.6, repeat: Infinity, ease: "easeInOut" }}
            className="relative flex flex-col items-center shrink-0"
          >
            {/* Celebration sparkles when found/saved */}
            <AnimatePresence>
              {isHappy && (
                <>
                  <motion.span
                    initial={{ scale: 0, opacity: 0 }}
                    animate={{ scale: 1, opacity: 1, rotate: [0, 18, 0] }}
                    exit={{ scale: 0, opacity: 0 }}
                    transition={{ duration: 0.35 }}
                    className="absolute -top-2 -left-1 text-base leading-none"
                    aria-hidden="true"
                  >
                    ✦
                  </motion.span>
                  <motion.span
                    initial={{ scale: 0, opacity: 0 }}
                    animate={{ scale: 1, opacity: 1, y: -4 }}
                    exit={{ scale: 0, opacity: 0 }}
                    transition={{ duration: 0.35, delay: 0.08 }}
                    className="absolute -top-3 right-1 text-xs font-bold text-[#F57E10]"
                    aria-hidden="true"
                  >
                    ✦
                  </motion.span>
                </>
              )}
            </AnimatePresence>

            <svg viewBox="0 0 88 94" className="h-[88px] w-[82px] sm:h-[96px] sm:w-[90px]" aria-label="You watching the AI bot">
              {/* Orange Jacket Torso */}
              <path
                d="M14 94C14 71 26 60 42 60C58 60 70 71 70 94Z"
                fill="#F57E10"
                stroke="#18181B"
                strokeWidth="2.4"
              />
              {/* White Tee */}
              <path d="M35 61L42 91L49 61Z" fill="#FFFFFF" stroke="#18181B" strokeWidth="1.9" />
              {/* Collar lapel lines */}
              <path d="M33 61L28 71M51 61L56 71" stroke="#18181B" strokeWidth="1.8" strokeLinecap="round" />

              {/* Happy waving arm (raises when photo found!) */}
              <motion.g
                animate={
                  isHappy && !prefersReduced
                    ? { rotate: [-8, 16, -8], y: -2 }
                    : { rotate: 0, y: 12 }
                }
                transition={{ duration: 0.45, repeat: isHappy ? Infinity : 0, ease: "easeInOut" }}
                style={{ transformOrigin: "64px 72px" }}
              >
                <path
                  d="M64 70C70 64 73 56 75 49"
                  stroke="#F57E10"
                  strokeWidth="8"
                  strokeLinecap="round"
                />
                <path
                  d="M64 70C70 64 73 56 75 49"
                  stroke="#18181B"
                  strokeWidth="2.2"
                  strokeLinecap="round"
                  fill="none"
                />
                {/* Cute waving hand */}
                <circle cx="76" cy="46" r="6" fill="#F2C7A5" stroke="#18181B" strokeWidth="2" />
              </motion.g>

              {/* Head tilted slightly right toward the AI bot */}
              <g transform="rotate(4 42 40)">
                <circle cx="42" cy="39" r="19" fill="#F2C7A5" stroke="#18181B" strokeWidth="2.4" />
                {/* Dark fluffy hair */}
                <path
                  d="M23 36C22 20 32 14 43 15C55 16 62 23 61 36C56 26 35 25 23 36Z"
                  fill="#18181B"
                />
                {/* Ears */}
                <circle cx="23.5" cy="40" r="3.5" fill="#F2C7A5" stroke="#18181B" strokeWidth="1.8" />
                {/* Round Glasses shifted slightly right (looking at bot!) */}
                <circle cx="38" cy="39.5" r="5.5" fill="#FFFFFF" fillOpacity="0.5" stroke="#18181B" strokeWidth="2" />
                <circle cx="51" cy="39.5" r="5.5" fill="#FFFFFF" fillOpacity="0.5" stroke="#18181B" strokeWidth="2" />
                <line x1="43.5" y1="39.5" x2="45.5" y2="39.5" stroke="#18181B" strokeWidth="2" />
                {/* Pupils clearly looking RIGHT toward the bot */}
                <circle cx="40.2" cy="39.5" r="2" fill="#18181B" />
                <circle cx="53.2" cy="39.5" r="2" fill="#18181B" />
                <circle cx="40.9" cy="38.8" r="0.7" fill="#FFFFFF" />
                <circle cx="53.9" cy="38.8" r="0.7" fill="#FFFFFF" />
                {/* Rosy cheeks when happy */}
                {isHappy && (
                  <>
                    <ellipse cx="32.5" cy="45.5" rx="3.2" ry="1.8" fill="#FF9AA2" opacity="0.75" />
                    <ellipse cx="55.5" cy="45.5" rx="2.8" ry="1.7" fill="#FF9AA2" opacity="0.75" />
                  </>
                )}
                {/* Expression: curious smile vs big joyful open smile */}
                {isHappy ? (
                  <path
                    d="M39 46.5Q45.5 54 52 46.5Z"
                    fill="#FFFFFF"
                    stroke="#18181B"
                    strokeWidth="1.8"
                    strokeLinejoin="round"
                  />
                ) : (
                  <path
                    d="M41 47.5Q45.5 50.5 50 47.5"
                    fill="none"
                    stroke="#18181B"
                    strokeWidth="2"
                    strokeLinecap="round"
                  />
                )}
              </g>
            </svg>

            <span className="mt-[-4px] rounded-full border-[1.25px] border-ink bg-surface px-2 py-[1px] font-display text-[9px] font-bold text-ink shadow-brutal-xs">
              YOU
            </span>
          </motion.div>

          {/* CENTER: CUTE MINI CHIBI AI BOT (compact, adorable, holding magnifying glass!) */}
          <motion.div
            animate={
              prefersReduced
                ? undefined
                : {
                    y: reelSide === "top" ? [-6, -12, -6] : [6, 12, 6],
                    rotate: reelSide === "top" ? -5 : 5,
                  }
            }
            transition={{ duration: 1.6, repeat: Infinity, ease: "easeInOut" }}
            className="relative flex flex-col items-center shrink-0 mx-1"
          >
            {/* Tiny floating MATCH! pill when bot finds a photo */}
            <AnimatePresence>
              {beat === "found" && (
                <motion.span
                  initial={{ scale: 0.4, y: 4, opacity: 0 }}
                  animate={{ scale: 1, y: -6, opacity: 1 }}
                  exit={{ scale: 0.6, opacity: 0 }}
                  transition={{ type: "spring", stiffness: 500, damping: 20 }}
                  className="absolute -top-6 whitespace-nowrap rounded-full border-[1.25px] border-ink bg-butter px-2 py-[1px] font-display text-[9px] font-bold text-ink shadow-brutal-xs"
                >
                  Found! 98%
                </motion.span>
              )}
            </AnimatePresence>

            <svg
              viewBox="0 0 92 84"
              className="h-[68px] w-[74px] sm:h-[74px] sm:w-[80px] drop-shadow-[2px_3px_0_rgba(24,24,27,0.16)]"
              aria-label="Cute mini AI robot searching with a magnifying glass"
            >
              {/* Cute glowing antenna */}
              <line x1="40" y1="20" x2="40" y2="9" stroke="#18181B" strokeWidth="2.4" strokeLinecap="round" />
              <circle
                cx="40"
                cy="7.5"
                r="4.5"
                fill={isHappy ? "#34D399" : "#FCE38A"}
                stroke="#18181B"
                strokeWidth="2"
              />
              {isHappy && (
                <g stroke="#F57E10" strokeWidth="1.6" strokeLinecap="round">
                  <line x1="30" y1="6" x2="33" y2="7.5" />
                  <line x1="50" y1="6" x2="47" y2="7.5" />
                  <line x1="40" y1="1" x2="40" y2="2" />
                </g>
              )}

              {/* Cute round headphone ears */}
              <rect x="11" y="31" width="7" height="14" rx="3.5" fill="#C4B5FD" stroke="#18181B" strokeWidth="2" />
              <rect x="62" y="31" width="7" height="14" rx="3.5" fill="#C4B5FD" stroke="#18181B" strokeWidth="2" />

              {/* Compact Chibi Capsule Body */}
              <rect
                x="16"
                y="19"
                width="48"
                height="42"
                rx="19"
                fill="#E5DEFF"
                stroke="#18181B"
                strokeWidth="2.4"
              />
              {/* Soft white belly highlight */}
              <ellipse cx="40" cy="54" rx="13" ry="4" fill="#FFFFFF" opacity="0.55" />

              {/* Glossy Dark Face Visor */}
              <rect
                x="23"
                y="26"
                width="34"
                height="22"
                rx="10"
                fill="#18181B"
              />
              {/* Tiny visor reflection */}
              <path d="M28 30Q31 28 35 28.5" stroke="#FFFFFF" strokeWidth="1.5" strokeLinecap="round" opacity="0.35" fill="none" />

              {/* Expressive eyes: shiny big dots OR joyful ^ ^ eyes */}
              {isHappy ? (
                <>
                  <path d="M30 37Q33 32.5 36 37" fill="none" stroke="#C7F9DF" strokeWidth="2.4" strokeLinecap="round" />
                  <path d="M44 37Q47 32.5 50 37" fill="none" stroke="#C7F9DF" strokeWidth="2.4" strokeLinecap="round" />
                  <path d="M36.5 41.5Q40 44.5 43.5 41.5" fill="none" stroke="#FCE38A" strokeWidth="2" strokeLinecap="round" />
                </>
              ) : (
                <>
                  <circle cx="33" cy="36.5" r="3.4" fill="#FFFFFF" />
                  <circle cx="34" cy="36" r="1.4" fill="#18181B" />
                  <circle cx="32.2" cy="35" r="0.9" fill="#FFFFFF" />
                  <circle cx="47" cy="36.5" r="3.4" fill="#FFFFFF" />
                  <circle cx="48" cy="36" r="1.4" fill="#18181B" />
                  <circle cx="46.2" cy="35" r="0.9" fill="#FFFFFF" />
                  <path d="M38 42Q40 43.6 42 42" fill="none" stroke="#FFFFFF" strokeWidth="1.6" strokeLinecap="round" />
                </>
              )}

              {/* Cute rosy peach cheeks */}
              <ellipse cx="27" cy="41.5" rx="2.8" ry="1.6" fill="#FFB3BA" opacity="0.85" />
              <ellipse cx="53" cy="41.5" rx="2.8" ry="1.6" fill="#FFB3BA" opacity="0.85" />

              {/* Cute little floating feet */}
              <ellipse cx="32" cy="65" rx="5.5" ry="3.2" fill="#FFFFFF" stroke="#18181B" strokeWidth="2" />
              <ellipse cx="48" cy="65" rx="5.5" ry="3.2" fill="#FFFFFF" stroke="#18181B" strokeWidth="2" />

              {/* Left tiny arm waving */}
              <path d="M16 47C11 46 8 42 10 38" stroke="#18181B" strokeWidth="2.2" fill="none" strokeLinecap="round" />

              {/* Right arm holding cute mint-handled MAGNIFYING GLASS */}
              <motion.g
                animate={
                  prefersReduced
                    ? undefined
                    : { rotate: reelSide === "top" ? -18 : 22 }
                }
                transition={{ duration: 0.45, ease: "easeOut" }}
                style={{ transformOrigin: "62px 46px" }}
              >
                <line x1="60" y1="47" x2="71" y2="39" stroke="#C7F9DF" strokeWidth="5.5" strokeLinecap="round" />
                <line x1="60" y1="47" x2="71" y2="39" stroke="#18181B" strokeWidth="2" strokeLinecap="round" />
                <circle cx="77" cy="33" r="10.5" fill="#E0F2FE" fillOpacity="0.88" stroke="#18181B" strokeWidth="2.4" />
                {/* Cute lens shine */}
                <path d="M72.5 29A5.5 5.5 0 0 1 78.5 26.5" fill="none" stroke="#FFFFFF" strokeWidth="2" strokeLinecap="round" />
              </motion.g>
            </svg>
          </motion.div>

          {/* RIGHT: Open Butter-Yellow "My Photos" Folder with Live Bounce Counter */}
          <motion.div
            animate={
              beat === "saved" && !prefersReduced
                ? { scale: [1, 1.14, 0.96, 1] }
                : { scale: 1 }
            }
            transition={{ duration: 0.42, ease: "easeOut" }}
            className="relative flex flex-col items-center shrink-0"
          >
            {/* Floating +1 pop */}
            <AnimatePresence>
              {beat === "saved" && (
                <motion.span
                  initial={{ y: 4, scale: 0.6, opacity: 0 }}
                  animate={{ y: -22, scale: 1.05, opacity: 1 }}
                  exit={{ y: -36, opacity: 0 }}
                  transition={{ duration: 0.65, ease: "easeOut" }}
                  className="pointer-events-none absolute -top-2 right-0 rounded-full border-[1.25px] border-ink bg-mint px-1.5 py-[1px] font-display text-[10px] font-bold text-mint-ink shadow-brutal-xs"
                >
                  +1
                </motion.span>
              )}
            </AnimatePresence>

            {/* Live total count badge */}
            <span className="absolute -right-1 -top-2 z-10 flex h-6 min-w-[24px] items-center justify-center rounded-full border-[1.5px] border-ink bg-mint px-1 font-display text-[10px] font-bold tabular-nums text-ink shadow-brutal-xs">
              {savedCount}
            </span>

            <svg viewBox="0 0 92 72" className="h-[68px] w-[86px] sm:h-[74px] sm:w-[92px]" aria-label="My Photos folder">
              {/* Back folder tab */}
              <path
                d="M6 16C6 12.7 8.7 10 12 10H32L38 17H80C83.3 17 86 19.7 86 23V60C86 63.3 83.3 66 80 66H12C8.7 66 6 63.3 6 60V16Z"
                fill="#EAB308"
                stroke="#18181B"
                strokeWidth="2.4"
                strokeLinejoin="round"
              />
              {/* Peeking saved white photos inside */}
              <rect x="16" y="13" width="32" height="22" rx="3" transform="rotate(-6 16 13)" fill="#FFFFFF" stroke="#18181B" strokeWidth="1.8" />
              <rect x="40" y="11" width="32" height="22" rx="3" transform="rotate(6 40 11)" fill="#E5DEFF" stroke="#18181B" strokeWidth="1.8" />
              {/* Front butter-yellow flap */}
              <path
                d="M4 28C4 25.2 6.2 23 9 23H83C85.8 23 88 25.2 88 28L85 60C84.7 63.3 82 66 78.7 66H13.3C10 66 7.3 63.3 7 60L4 28Z"
                fill="#FCE38A"
                stroke="#18181B"
                strokeWidth="2.4"
                strokeLinejoin="round"
              />
              <text
                x="46"
                y="49"
                textAnchor="middle"
                fill="#18181B"
                fontSize="11.5"
                fontWeight="700"
                fontFamily="Space Grotesk, sans-serif"
              >
                My Photos
              </text>
            </svg>
          </motion.div>
        </div>

        {/* === ANIMATED PICKED PHOTO + MOUSE POINTER ARCING FROM REEL -> FOLDER === */}
        <AnimatePresence>
          {(beat === "found" || beat === "drag") && !prefersReduced && (
            <motion.div
              key={`drag-${reelSide}-${savedCount}`}
              initial={{
                left: "44%",
                top: reelSide === "top" ? "13%" : "70%",
                scale: 0.55,
                rotate: reelSide === "top" ? -8 : 8,
                opacity: 0,
              }}
              animate={
                beat === "found"
                  ? {
                      left: "48%",
                      top: reelSide === "top" ? "18%" : "64%",
                      scale: 1,
                      rotate: 0,
                      opacity: 1,
                    }
                  : {
                      left: "77%",
                      top: "40%",
                      scale: 0.62,
                      rotate: 10,
                      opacity: 0.95,
                    }
              }
              exit={{ scale: 0.2, opacity: 0, y: 12 }}
              transition={{ duration: beat === "drag" ? 0.95 : 0.35, ease: [0.22, 1, 0.36, 1] }}
              className="pointer-events-none absolute z-30 -translate-x-1/2 -translate-y-1/2"
            >
              <div className="relative h-[54px] w-[86px] overflow-hidden rounded-lg border-[1.75px] border-ink bg-cream shadow-brutal">
                <GroupPhotoFrame bg="#FEF9E7" hasHero variant={1} highlightBox />
                <span className="absolute right-1 top-1 flex h-4 w-4 items-center justify-center rounded-full border border-ink bg-mint">
                  <Check className="h-2.5 w-2.5 text-ink stroke-[3]" />
                </span>
              </div>
              {/* Crisp dragging mouse pointer arrow */}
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

      {/* Clean Bottom Caption Bar (replaces overlapping 01/02/03 pills!) */}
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
