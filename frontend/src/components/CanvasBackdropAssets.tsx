import React from "react";
import { AnimatePresence, motion } from "framer-motion";

interface CanvasBackdropAssetsProps {
  phraseId: string;
  prefersReduced: boolean;
}

const CARD_BASE =
  "rounded-lg border border-white/20 bg-[#1E1E2B]/90 backdrop-blur-sm shadow-[0_6px_18px_rgba(0,0,0,0.5)]";

const FloatSlot: React.FC<{
  className: string;
  delay?: number;
  rotate?: number;
  prefersReduced: boolean;
  children: React.ReactNode;
}> = ({ className, delay = 0, rotate = 0, prefersReduced, children }) => (
  <motion.div
    initial={
      prefersReduced
        ? { opacity: 0.92 }
        : { opacity: 0, scale: 0.84, y: 8, rotate: rotate - 3 }
    }
    animate={
      prefersReduced
        ? { opacity: 0.92, rotate }
        : {
            opacity: 0.94,
            scale: 1,
            y: [0, -3, 0],
            rotate,
          }
    }
    exit={
      prefersReduced
        ? { opacity: 0 }
        : { opacity: 0, scale: 0.86, y: -6, transition: { duration: 0.16 } }
    }
    transition={
      prefersReduced
        ? { duration: 0 }
        : {
            opacity: { duration: 0.24, delay },
            scale: { type: "spring", stiffness: 320, damping: 24, delay },
            rotate: { duration: 0.28, delay },
            y: {
              duration: 3.2 + delay * 2,
              repeat: Infinity,
              ease: "easeInOut",
              delay,
            },
          }
    }
    className={`pointer-events-none absolute z-[4] select-none ${className}`}
  >
    {children}
  </motion.div>
);

export const CanvasBackdropAssets: React.FC<CanvasBackdropAssetsProps> = ({
  phraseId,
  prefersReduced,
}) => {
  return (
    <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
      {/* Subtle Figma Top & Left Canvas Ruler Ticks */}
      <div
        className="absolute inset-x-0 top-0 h-[10px] border-b border-white/[0.06] opacity-55"
        style={{
          backgroundImage:
            "repeating-linear-gradient(90deg, rgba(255,255,255,0.28) 0 1px, transparent 1px 16px)",
        }}
      />
      <div
        className="absolute inset-y-0 left-0 w-[10px] border-r border-white/[0.06] opacity-55"
        style={{
          backgroundImage:
            "repeating-linear-gradient(180deg, rgba(255,255,255,0.28) 0 1px, transparent 1px 16px)",
        }}
      />

      <AnimatePresence mode="wait">
        <motion.div key={phraseId} className="absolute inset-0">
          {phraseId === "live-count" && (
            <>
              {/* TL: 2x2 Mini Photo Contact Sheet */}
              <FloatSlot
                className="left-3 top-3 sm:left-4 sm:top-3.5 lg:left-6 lg:top-5"
                rotate={-4}
                prefersReduced={prefersReduced}
              >
                <div className={`${CARD_BASE} p-1 lg:p-1.5`}>
                  <div className="grid grid-cols-2 gap-[3px] lg:gap-1">
                    <img
                      src="/brand/hero/frame-match-1.webp"
                      alt=""
                      className="h-5 w-7 sm:h-6 sm:w-8 lg:h-8 lg:w-11 rounded-[3px] object-cover"
                    />
                    <img
                      src="/brand/hero/frame-other-1.webp"
                      alt=""
                      className="h-5 w-7 sm:h-6 sm:w-8 lg:h-8 lg:w-11 rounded-[3px] object-cover"
                    />
                    <img
                      src="/brand/hero/frame-match-2.webp"
                      alt=""
                      className="h-5 w-7 sm:h-6 sm:w-8 lg:h-8 lg:w-11 rounded-[3px] object-cover"
                    />
                    <img
                      src="/brand/hero/frame-other-2.webp"
                      alt=""
                      className="h-5 w-7 sm:h-6 sm:w-8 lg:h-8 lg:w-11 rounded-[3px] object-cover"
                    />
                  </div>
                  <div className="mt-1 flex items-center justify-between px-0.5 font-mono text-[6.5px] lg:text-[8px] font-bold text-white/70">
                    <span>INDEX</span>
                    <span className="text-[#34D399]">● LIVE</span>
                  </div>
                </div>
              </FloatSlot>

              {/* TR: Neural Indexing Bars */}
              <FloatSlot
                className="hidden sm:block right-4 top-3.5 lg:right-6 lg:top-5"
                delay={0.05}
                rotate={3}
                prefersReduced={prefersReduced}
              >
                <div className={`${CARD_BASE} flex items-center gap-2 px-2 py-1.5 lg:px-3 lg:py-2`}>
                  <div className="flex items-end gap-[2.5px] h-4 lg:h-5">
                    <span className="w-[3px] h-[55%] rounded-full bg-[#60A5FA]" />
                    <span className="w-[3px] h-[95%] rounded-full bg-[#34D399]" />
                    <span className="w-[3px] h-[70%] rounded-full bg-[#FFE047]" />
                    <span className="w-[3px] h-[100%] rounded-full bg-[#60A5FA]" />
                  </div>
                  <div className="leading-tight font-mono">
                    <div className="text-[7px] lg:text-[9px] font-bold text-white/55">AI INDEX</div>
                    <div className="text-[9px] lg:text-[11px] font-extrabold text-[#34D399]">99.4%</div>
                  </div>
                </div>
              </FloatSlot>

              {/* BL: File Type Layer Pills */}
              <FloatSlot
                className="hidden sm:block left-4 bottom-3.5 lg:left-6 lg:bottom-5"
                delay={0.08}
                rotate={2}
                prefersReduced={prefersReduced}
              >
                <div className="flex items-center gap-1 lg:gap-1.5">
                  <span className="rounded border border-[#60A5FA]/40 bg-[#2563EB]/25 px-1.5 py-0.5 font-mono text-[7.5px] lg:text-[9.5px] font-bold text-[#93C5FD]">
                    RAW
                  </span>
                  <span className="rounded border border-[#FFE047]/40 bg-[#FFE047]/15 px-1.5 py-0.5 font-mono text-[7.5px] lg:text-[9.5px] font-bold text-[#FFE047]">
                    HD
                  </span>
                  <span className="rounded border border-[#34D399]/40 bg-[#34D399]/15 px-1.5 py-0.5 font-mono text-[7.5px] lg:text-[9.5px] font-bold text-[#6EE7B7]">
                    .JPG
                  </span>
                </div>
              </FloatSlot>

              {/* BR: Camera Shutter Ring */}
              <FloatSlot
                className="right-3 bottom-3 sm:right-4 sm:bottom-3.5 lg:right-6 lg:bottom-5"
                delay={0.06}
                rotate={-5}
                prefersReduced={prefersReduced}
              >
                <div className={`${CARD_BASE} flex items-center gap-1.5 px-2 py-1 lg:px-2.5 lg:py-1.5`}>
                  <svg viewBox="0 0 28 28" className="h-5 w-5 lg:h-7 lg:w-7">
                    <circle cx="14" cy="14" r="11" fill="#0F172A" stroke="#60A5FA" strokeWidth="1.8" />
                    <circle cx="14" cy="14" r="5.5" fill="#2563EB" stroke="#FFE047" strokeWidth="1.4" />
                    <circle cx="11.8" cy="11.8" r="1.6" fill="#FFFFFF" />
                  </svg>
                  <span className="font-mono text-[7.5px] lg:text-[9.5px] font-bold text-white/80">
                    SCANNING
                  </span>
                </div>
              </FloatSlot>
            </>
          )}

          {phraseId === "in-5-secs" && (
            <>
              {/* TL: Neon Stopwatch */}
              <FloatSlot
                className="left-3 top-3 sm:left-4 sm:top-3.5 lg:left-6 lg:top-5"
                rotate={-5}
                prefersReduced={prefersReduced}
              >
                <div className={`${CARD_BASE} flex items-center gap-1.5 lg:gap-2 px-2 py-1 lg:px-3 lg:py-1.5`}>
                  <svg viewBox="0 0 28 28" className="h-5 w-5 lg:h-7 lg:w-7 shrink-0">
                    <rect x="11" y="2" width="6" height="2.5" rx="1" fill="#FFE047" />
                    <circle cx="14" cy="16" r="9.5" fill="#121218" stroke="#60A5FA" strokeWidth="1.8" />
                    <path d="M14 16V10.5M14 16L18.5 18.5" stroke="#FFE047" strokeWidth="2" strokeLinecap="round" />
                  </svg>
                  <span className="font-mono text-[9px] lg:text-[12px] font-extrabold tabular-nums text-[#FFE047]">
                    00:05
                  </span>
                </div>
              </FloatSlot>

              {/* TR: Lightning Speed Badge */}
              <FloatSlot
                className="hidden sm:block right-4 top-3.5 lg:right-6 lg:top-5"
                delay={0.05}
                rotate={4}
                prefersReduced={prefersReduced}
              >
                <div className="flex items-center gap-1 rounded-full border border-[#F57E10]/60 bg-[#F57E10]/20 px-2.5 py-1 lg:px-3 lg:py-1.5 font-mono text-[8px] lg:text-[10px] font-extrabold text-[#FDBA74] shadow-md">
                  <svg viewBox="0 0 20 20" className="h-3.5 w-3.5 lg:h-4 lg:w-4 fill-[#FFE047]">
                    <path d="M11 1L3 11h6l-1 8 9-11h-6l0-7z" />
                  </svg>
                  <span>INSTANT MATCH</span>
                </div>
              </FloatSlot>

              {/* BL: Mini Reference Selfie Lock */}
              <FloatSlot
                className="hidden sm:block left-4 bottom-3.5 lg:left-6 lg:bottom-5"
                delay={0.08}
                rotate={3}
                prefersReduced={prefersReduced}
              >
                <div className={`${CARD_BASE} flex items-center gap-1.5 p-1 pr-2 lg:p-1.5 lg:pr-2.5`}>
                  <div className="relative h-7 w-7 lg:h-9 lg:w-9 overflow-hidden rounded border border-[#60A5FA]">
                    <img src="/brand/hero/you-ref.webp" alt="" className="h-full w-full object-cover object-top" />
                    <span className="absolute inset-0.5 border border-dashed border-[#FFE047]/80 rounded-[2px]" />
                  </div>
                  <div className="font-mono leading-tight">
                    <div className="text-[7px] lg:text-[8.5px] text-white/55">SELFIE</div>
                    <div className="text-[8px] lg:text-[10px] font-bold text-[#60A5FA]">LOCKED</div>
                  </div>
                </div>
              </FloatSlot>

              {/* BR: Radar Speed Pulse */}
              <FloatSlot
                className="right-3 bottom-3 sm:right-4 sm:bottom-3.5 lg:right-6 lg:bottom-5"
                delay={0.06}
                rotate={-3}
                prefersReduced={prefersReduced}
              >
                <div className={`${CARD_BASE} flex items-center gap-1.5 px-2 py-1 lg:px-2.5 lg:py-1.5`}>
                  <span className="flex h-2 w-2 rounded-full bg-[#34D399] shadow-[0_0_8px_#34D399]" />
                  <span className="font-mono text-[7.5px] lg:text-[9.5px] font-bold text-white/85">
                    0.4s / FACE
                  </span>
                </div>
              </FloatSlot>
            </>
          )}

          {phraseId === "your-gang" && (
            <>
              {/* TL: Group Polaroid with mini face boxes */}
              <FloatSlot
                className="left-3 top-3 sm:left-4 sm:top-3.5 lg:left-6 lg:top-5"
                rotate={-5}
                prefersReduced={prefersReduced}
              >
                <div className={`${CARD_BASE} p-1 lg:p-1.5`}>
                  <div className="relative h-9 w-14 sm:h-11 sm:w-16 lg:h-14 lg:w-[88px] overflow-hidden rounded-[4px]">
                    <img
                      src="/brand/hero/frame-other-1.webp"
                      alt=""
                      className="h-full w-full object-cover object-[50%_20%]"
                    />
                    <span className="absolute left-[14%] top-[16%] h-3.5 w-3.5 lg:h-4 lg:w-4 border border-[#FFE047] rounded-[2px]" />
                    <span className="absolute left-[46%] top-[12%] h-3.5 w-3.5 lg:h-4 lg:w-4 border border-[#60A5FA] rounded-[2px]" />
                    <span className="absolute right-[12%] top-[20%] h-3.5 w-3.5 lg:h-4 lg:w-4 border border-[#34D399] rounded-[2px]" />
                  </div>
                </div>
              </FloatSlot>

              {/* TR: Squad Avatar Cluster */}
              <FloatSlot
                className="hidden sm:block right-4 top-3.5 lg:right-6 lg:top-5"
                delay={0.05}
                rotate={3}
                prefersReduced={prefersReduced}
              >
                <div className={`${CARD_BASE} flex items-center gap-2 px-2 py-1 lg:px-2.5 lg:py-1.5`}>
                  <div className="flex -space-x-1.5">
                    <span className="flex h-5 w-5 lg:h-6 lg:w-6 items-center justify-center rounded-full border border-[#121218] bg-[#F472B6] font-mono text-[8px] font-black text-ink">A</span>
                    <span className="flex h-5 w-5 lg:h-6 lg:w-6 items-center justify-center rounded-full border border-[#121218] bg-[#FFE047] font-mono text-[8px] font-black text-ink">R</span>
                    <span className="flex h-5 w-5 lg:h-6 lg:w-6 items-center justify-center rounded-full border border-[#121218] bg-[#60A5FA] font-mono text-[8px] font-black text-ink">K</span>
                    <span className="flex h-5 w-5 lg:h-6 lg:w-6 items-center justify-center rounded-full border border-[#121218] bg-[#34D399] font-mono text-[8px] font-black text-ink">+4</span>
                  </div>
                  <span className="font-mono text-[7.5px] lg:text-[9.5px] font-bold text-white/80">
                    SQUAD
                  </span>
                </div>
              </FloatSlot>

              {/* BL: Multiplayer Friend Cursors */}
              <FloatSlot
                className="hidden sm:block left-4 bottom-3.5 lg:left-6 lg:bottom-5"
                delay={0.08}
                rotate={-2}
                prefersReduced={prefersReduced}
              >
                <div className="flex items-center gap-2">
                  <div className="flex items-center">
                    <svg viewBox="0 0 20 20" className="h-3.5 w-3.5 lg:h-4 lg:w-4">
                      <path d="M3 2L17 9L10.5 11L8 17L3 2Z" fill="#F472B6" stroke="#18181B" strokeWidth="1.6" />
                    </svg>
                    <span className="-ml-0.5 rounded bg-[#F472B6] px-1.5 py-[1px] font-mono text-[7px] lg:text-[8.5px] font-extrabold text-ink">
                      BESTIE
                    </span>
                  </div>
                  <div className="flex items-center">
                    <svg viewBox="0 0 20 20" className="h-3.5 w-3.5 lg:h-4 lg:w-4">
                      <path d="M3 2L17 9L10.5 11L8 17L3 2Z" fill="#34D399" stroke="#18181B" strokeWidth="1.6" />
                    </svg>
                    <span className="-ml-0.5 rounded bg-[#34D399] px-1.5 py-[1px] font-mono text-[7px] lg:text-[8.5px] font-extrabold text-ink">
                      CREW
                    </span>
                  </div>
                </div>
              </FloatSlot>

              {/* BR: Tagged Badge */}
              <FloatSlot
                className="right-3 bottom-3 sm:right-4 sm:bottom-3.5 lg:right-6 lg:bottom-5"
                delay={0.06}
                rotate={4}
                prefersReduced={prefersReduced}
              >
                <div className="rounded-full border border-[#34D399]/50 bg-[#34D399]/15 px-2.5 py-1 font-mono text-[7.5px] lg:text-[9.5px] font-extrabold text-[#6EE7B7]">
                  ✓ GANG FOUND
                </div>
              </FloatSlot>
            </>
          )}

          {phraseId === "every-candid" && (
            <>
              {/* TL: Camera Viewfinder HUD */}
              <FloatSlot
                className="left-3 top-3 sm:left-4 sm:top-3.5 lg:left-6 lg:top-5"
                rotate={-2}
                prefersReduced={prefersReduced}
              >
                <div className={`${CARD_BASE} px-2 py-1 lg:px-2.5 lg:py-1.5 font-mono`}>
                  <div className="flex items-center gap-1.5 text-[7.5px] lg:text-[9.5px] font-bold">
                    <span className="h-1.5 w-1.5 rounded-full bg-[#F43F5E]" />
                    <span className="text-white/90">REC</span>
                    <span className="text-white/45">ISO 800</span>
                    <span className="hidden lg:inline text-[#FFE047]">f/1.8</span>
                  </div>
                </div>
              </FloatSlot>

              {/* TR: Candid Polaroid with Flash Star */}
              <FloatSlot
                className="hidden sm:block right-4 top-3.5 lg:right-6 lg:top-5"
                delay={0.05}
                rotate={5}
                prefersReduced={prefersReduced}
              >
                <div className="relative rounded-md border border-white/25 bg-white p-1 pb-2 shadow-lg">
                  <img
                    src="/brand/hero/frame-match-1.webp"
                    alt=""
                    className="h-9 w-12 lg:h-12 lg:w-16 rounded-[2px] object-cover object-top"
                  />
                  <svg
                    viewBox="0 0 24 24"
                    className="absolute -right-2 -top-2 h-5 w-5 lg:h-6 lg:w-6 fill-[#FFE047] drop-shadow"
                  >
                    <path d="M12 1l2.4 7.6L22 11l-7.6 2.4L12 21l-2.4-7.6L2 11l7.6-2.4z" />
                  </svg>
                </div>
              </FloatSlot>

              {/* BL: Shutter Speed Tag */}
              <FloatSlot
                className="hidden sm:block left-4 bottom-3.5 lg:left-6 lg:bottom-5"
                delay={0.08}
                rotate={3}
                prefersReduced={prefersReduced}
              >
                <div className={`${CARD_BASE} flex items-center gap-1.5 px-2 py-1 lg:px-2.5 lg:py-1.5 font-mono text-[7.5px] lg:text-[9.5px] text-white/75`}>
                  <span className="text-[#60A5FA] font-extrabold">[+]</span>
                  <span>1/1000s · AF-C</span>
                </div>
              </FloatSlot>

              {/* BR: Unposed Sticker */}
              <FloatSlot
                className="right-3 bottom-3 sm:right-4 sm:bottom-3.5 lg:right-6 lg:bottom-5"
                delay={0.06}
                rotate={-4}
                prefersReduced={prefersReduced}
              >
                <div className="rounded border border-[#FFE047]/55 bg-[#FFE047]/15 px-2 py-0.5 lg:px-2.5 lg:py-1 font-mono text-[7.5px] lg:text-[9.5px] font-extrabold text-[#FFE047]">
                  ✦ UNPOSED
                </div>
              </FloatSlot>
            </>
          )}

          {phraseId === "best-angles" && (
            <>
              {/* TL: 3D Face Landmark Mesh SVG */}
              <FloatSlot
                className="left-3 top-3 sm:left-4 sm:top-3.5 lg:left-6 lg:top-5"
                rotate={-4}
                prefersReduced={prefersReduced}
              >
                <div className={`${CARD_BASE} flex items-center gap-2 px-2 py-1.5 lg:px-2.5 lg:py-2`}>
                  <svg viewBox="0 0 36 36" className="h-7 w-7 lg:h-9 lg:w-9">
                    <polygon
                      points="18,4 30,13 26,28 18,33 10,28 6,13"
                      fill="none"
                      stroke="#60A5FA"
                      strokeWidth="1.4"
                    />
                    <path
                      d="M6,13 L30,13 M18,4 L18,33 M10,28 L18,18 L26,28 M12,15 L18,18 L24,15"
                      stroke="#34D399"
                      strokeWidth="1"
                      opacity="0.75"
                    />
                    <circle cx="13" cy="15" r="1.6" fill="#FFE047" />
                    <circle cx="23" cy="15" r="1.6" fill="#FFE047" />
                    <circle cx="18" cy="21" r="1.6" fill="#60A5FA" />
                    <circle cx="18" cy="27" r="1.5" fill="#F472B6" />
                  </svg>
                  <div className="font-mono leading-tight">
                    <div className="text-[7px] lg:text-[8.5px] text-white/55">MESH</div>
                    <div className="text-[8.5px] lg:text-[10.5px] font-extrabold text-[#60A5FA]">68 PTS</div>
                  </div>
                </div>
              </FloatSlot>

              {/* TR: Tilt Protractor Gauge */}
              <FloatSlot
                className="hidden sm:block right-4 top-3.5 lg:right-6 lg:top-5"
                delay={0.05}
                rotate={4}
                prefersReduced={prefersReduced}
              >
                <div className={`${CARD_BASE} flex items-center gap-1.5 px-2.5 py-1 lg:px-3 lg:py-1.5 font-mono`}>
                  <svg viewBox="0 0 28 18" className="h-4 w-6 lg:h-5 lg:w-7">
                    <path d="M3 16 A11 11 0 0 1 25 16" fill="none" stroke="#60A5FA" strokeWidth="1.8" />
                    <line x1="14" y1="16" x2="21" y2="7" stroke="#FFE047" strokeWidth="2" strokeLinecap="round" />
                  </svg>
                  <span className="text-[8px] lg:text-[10px] font-extrabold text-[#FFE047]">±45° 3D</span>
                </div>
              </FloatSlot>

              {/* BL: Reference Angle Scan Card */}
              <FloatSlot
                className="hidden sm:block left-4 bottom-3.5 lg:left-6 lg:bottom-5"
                delay={0.08}
                rotate={3}
                prefersReduced={prefersReduced}
              >
                <div className={`${CARD_BASE} flex items-center gap-1.5 p-1 pr-2`}>
                  <img
                    src="/brand/hero/you-ref.webp"
                    alt=""
                    className="h-7 w-7 lg:h-9 lg:w-9 rounded object-cover object-top border border-[#34D399]"
                  />
                  <span className="font-mono text-[7.5px] lg:text-[9.5px] font-bold text-[#6EE7B7]">
                    SIDE &amp; FRONT
                  </span>
                </div>
              </FloatSlot>

              {/* BR: Best Shot Star */}
              <FloatSlot
                className="right-3 bottom-3 sm:right-4 sm:bottom-3.5 lg:right-6 lg:bottom-5"
                delay={0.06}
                rotate={-5}
                prefersReduced={prefersReduced}
              >
                <div className="rounded-full border border-[#FFE047]/50 bg-[#FFE047]/15 px-2.5 py-1 font-mono text-[7.5px] lg:text-[9.5px] font-extrabold text-[#FFE047]">
                  ★ GOLDEN ANGLE
                </div>
              </FloatSlot>
            </>
          )}

          {phraseId === "stage-moments" && (
            <>
              {/* TL: Stage Spotlight Cones */}
              <FloatSlot
                className="left-3 top-2.5 sm:left-4 sm:top-3 lg:left-6 lg:top-4"
                rotate={-3}
                prefersReduced={prefersReduced}
              >
                <div className={`${CARD_BASE} p-1.5 lg:p-2`}>
                  <svg viewBox="0 0 64 34" className="h-7 w-14 lg:h-9 lg:w-[72px]">
                    <line x1="2" y1="4" x2="62" y2="4" stroke="#94A3B8" strokeWidth="2" />
                    <polygon points="14,5 22,5 30,34 4,34" fill="#FFE047" opacity="0.32" />
                    <polygon points="42,5 50,5 60,34 34,34" fill="#F472B6" opacity="0.32" />
                    <rect x="13" y="2" width="10" height="5" rx="1.5" fill="#FFE047" />
                    <rect x="41" y="2" width="10" height="5" rx="1.5" fill="#F472B6" />
                  </svg>
                </div>
              </FloatSlot>

              {/* TR: Auditorium Stage Photo Card */}
              <FloatSlot
                className="hidden sm:block right-4 top-3.5 lg:right-6 lg:top-5"
                delay={0.05}
                rotate={4}
                prefersReduced={prefersReduced}
              >
                <div className={`${CARD_BASE} p-1 lg:p-1.5`}>
                  <img
                    src="/brand/hero/frame-match-2.webp"
                    alt=""
                    className="h-9 w-14 lg:h-12 lg:w-20 rounded-[4px] object-cover"
                  />
                  <div className="mt-0.5 text-center font-mono text-[6.5px] lg:text-[8px] font-bold text-[#F472B6]">
                    ● ON STAGE
                  </div>
                </div>
              </FloatSlot>

              {/* BL: Stage Audio Equalizer */}
              <FloatSlot
                className="hidden sm:block left-4 bottom-3.5 lg:left-6 lg:bottom-5"
                delay={0.08}
                rotate={2}
                prefersReduced={prefersReduced}
              >
                <div className={`${CARD_BASE} flex items-center gap-2 px-2 py-1.5 lg:px-2.5`}>
                  <div className="flex items-end gap-[2.5px] h-4">
                    <span className="w-[3px] h-[45%] rounded-full bg-[#F472B6]" />
                    <span className="w-[3px] h-[100%] rounded-full bg-[#FFE047]" />
                    <span className="w-[3px] h-[65%] rounded-full bg-[#60A5FA]" />
                    <span className="w-[3px] h-[90%] rounded-full bg-[#F472B6]" />
                    <span className="w-[3px] h-[50%] rounded-full bg-[#FFE047]" />
                  </div>
                  <span className="font-mono text-[7.5px] lg:text-[9px] font-bold text-white/80">
                    SPOTLIGHT
                  </span>
                </div>
              </FloatSlot>

              {/* BR: Confetti Sparkle Tag */}
              <FloatSlot
                className="right-3 bottom-3 sm:right-4 sm:bottom-3.5 lg:right-6 lg:bottom-5"
                delay={0.06}
                rotate={-4}
                prefersReduced={prefersReduced}
              >
                <div className="rounded-full border border-[#F472B6]/55 bg-[#F472B6]/20 px-2.5 py-1 font-mono text-[7.5px] lg:text-[9.5px] font-extrabold text-[#F9A8D4]">
                  ✨ MAIN STAGE
                </div>
              </FloatSlot>
            </>
          )}

          {phraseId === "group-pic" && (
            <>
              {/* TL: Fanned 2-Photo Stack */}
              <FloatSlot
                className="left-3 top-3 sm:left-4 sm:top-3.5 lg:left-6 lg:top-5"
                rotate={-3}
                prefersReduced={prefersReduced}
              >
                <div className="relative h-10 w-16 lg:h-14 lg:w-[88px]">
                  <div className="absolute left-0 top-1 -rotate-12 rounded border border-white/25 bg-white p-[2px] shadow-md">
                    <img
                      src="/brand/hero/frame-other-2.webp"
                      alt=""
                      className="h-8 w-11 lg:h-11 lg:w-[60px] rounded-[2px] object-cover"
                    />
                  </div>
                  <div className="absolute left-4 top-0 rotate-6 rounded border border-white/25 bg-white p-[2px] shadow-md">
                    <img
                      src="/brand/hero/frame-match-1.webp"
                      alt=""
                      className="h-8 w-11 lg:h-11 lg:w-[60px] rounded-[2px] object-cover"
                    />
                  </div>
                </div>
              </FloatSlot>

              {/* TR: Multi-Face Detector Counter */}
              <FloatSlot
                className="hidden sm:block right-4 top-3.5 lg:right-6 lg:top-5"
                delay={0.05}
                rotate={3}
                prefersReduced={prefersReduced}
              >
                <div className={`${CARD_BASE} flex items-center gap-1.5 px-2.5 py-1 lg:px-3 lg:py-1.5 font-mono`}>
                  <span className="grid grid-cols-3 gap-[2px]">
                    {Array.from({ length: 6 }).map((_, i) => (
                      <span key={i} className="h-1.5 w-1.5 rounded-[1px] border border-[#60A5FA] bg-[#60A5FA]/30" />
                    ))}
                  </span>
                  <span className="text-[7.5px] lg:text-[9.5px] font-extrabold text-[#93C5FD]">
                    6 FACES
                  </span>
                </div>
              </FloatSlot>

              {/* BL: 1-Tap Select All Pill */}
              <FloatSlot
                className="hidden sm:block left-4 bottom-3.5 lg:left-6 lg:bottom-5"
                delay={0.08}
                rotate={-2}
                prefersReduced={prefersReduced}
              >
                <div className="rounded-md border border-[#34D399]/50 bg-[#34D399]/15 px-2 py-1 font-mono text-[7.5px] lg:text-[9.5px] font-extrabold text-[#6EE7B7]">
                  ☑ SELECT ALL
                </div>
              </FloatSlot>

              {/* BR: 1-Tap Save Chip */}
              <FloatSlot
                className="right-3 bottom-3 sm:right-4 sm:bottom-3.5 lg:right-6 lg:bottom-5"
                delay={0.06}
                rotate={4}
                prefersReduced={prefersReduced}
              >
                <div className="rounded-full border border-[#FFE047]/50 bg-[#FFE047]/15 px-2.5 py-1 font-mono text-[7.5px] lg:text-[9.5px] font-extrabold text-[#FFE047]">
                  1-TAP SAVE
                </div>
              </FloatSlot>
            </>
          )}

          {phraseId === "campus-memories" && (
            <>
              {/* TL: Graduation Cap & BITSoM Stamp */}
              <FloatSlot
                className="left-3 top-3 sm:left-4 sm:top-3.5 lg:left-6 lg:top-5"
                rotate={-4}
                prefersReduced={prefersReduced}
              >
                <div className={`${CARD_BASE} flex items-center gap-1.5 lg:gap-2 px-2 py-1 lg:px-2.5 lg:py-1.5`}>
                  <svg viewBox="0 0 32 24" className="h-5 w-6 lg:h-6 lg:w-8 shrink-0">
                    <polygon points="16,2 30,9 16,16 2,9" fill="#60A5FA" stroke="#FFFFFF" strokeWidth="1.2" />
                    <path d="M8 12v5c0 2.5 16 2.5 16 0v-5" fill="#2563EB" stroke="#FFFFFF" strokeWidth="1.2" />
                    <path d="M28 10v7" stroke="#FFE047" strokeWidth="1.8" strokeLinecap="round" />
                    <circle cx="28" cy="18" r="2" fill="#FFE047" />
                  </svg>
                  <div className="font-mono leading-tight">
                    <div className="text-[7.5px] lg:text-[9.5px] font-extrabold text-white/90">BITSoM</div>
                    <div className="text-[6.5px] lg:text-[8px] text-[#FFE047]">CAMPUS</div>
                  </div>
                </div>
              </FloatSlot>

              {/* TR: Campus Friends Polaroid with Clothespin */}
              <FloatSlot
                className="hidden sm:block right-4 top-3.5 lg:right-6 lg:top-5"
                delay={0.05}
                rotate={5}
                prefersReduced={prefersReduced}
              >
                <div className="relative rounded-md border border-white/25 bg-white p-1 pb-2 shadow-lg">
                  <span className="absolute -top-2 left-1/2 -translate-x-1/2 h-3 w-1.5 rounded-[1px] bg-[#86EFAC] border border-ink" />
                  <img
                    src="/brand/hero/frame-other-2.webp"
                    alt=""
                    className="h-9 w-12 lg:h-12 lg:w-16 rounded-[2px] object-cover object-top"
                  />
                </div>
              </FloatSlot>

              {/* BL: Campus Fest Ticket Stub */}
              <FloatSlot
                className="hidden sm:block left-4 bottom-3.5 lg:left-6 lg:bottom-5"
                delay={0.08}
                rotate={-3}
                prefersReduced={prefersReduced}
              >
                <div className="flex items-center gap-1.5 rounded border border-dashed border-[#F57E10]/70 bg-[#F57E10]/20 px-2 py-1 lg:px-2.5 font-mono text-[7.5px] lg:text-[9px] font-extrabold text-[#FDBA74]">
                  <span>🎟</span>
                  <span>FEST PASS · 2026</span>
                </div>
              </FloatSlot>

              {/* BR: Core Memory Bookmark */}
              <FloatSlot
                className="right-3 bottom-3 sm:right-4 sm:bottom-3.5 lg:right-6 lg:bottom-5"
                delay={0.06}
                rotate={3}
                prefersReduced={prefersReduced}
              >
                <div className="rounded-full border border-[#C4B5FD]/55 bg-[#6D28D9]/30 px-2.5 py-1 font-mono text-[7.5px] lg:text-[9.5px] font-extrabold text-[#E5DEFF]">
                  ★ CORE MEMORY
                </div>
              </FloatSlot>
            </>
          )}

          {phraseId === "hd-original" && (
            <>
              {/* TL: 4K Resolution Spec Chip */}
              <FloatSlot
                className="left-3 top-3 sm:left-4 sm:top-3.5 lg:left-6 lg:top-5"
                rotate={-3}
                prefersReduced={prefersReduced}
              >
                <div className={`${CARD_BASE} flex items-center gap-1.5 px-2 py-1 lg:px-2.5 lg:py-1.5 font-mono`}>
                  <span className="rounded bg-[#FFE047] px-1 py-[1px] text-[7px] lg:text-[9px] font-black text-ink">
                    4K
                  </span>
                  <span className="text-[7.5px] lg:text-[9.5px] font-bold text-white/85 tabular-nums">
                    6000 × 4000
                  </span>
                </div>
              </FloatSlot>

              {/* TR: ZIP Bundle Card */}
              <FloatSlot
                className="hidden sm:block right-4 top-3.5 lg:right-6 lg:top-5"
                delay={0.05}
                rotate={4}
                prefersReduced={prefersReduced}
              >
                <div className={`${CARD_BASE} flex items-center gap-1.5 px-2.5 py-1 lg:px-3 lg:py-1.5 font-mono`}>
                  <svg viewBox="0 0 20 20" className="h-4 w-4 lg:h-5 lg:w-5 shrink-0">
                    <path
                      d="M2 5a2 2 0 012-2h4l2 2h6a2 2 0 012 2v8a2 2 0 01-2 2H4a2 2 0 01-2-2V5z"
                      fill="#FFE047"
                    />
                    <path d="M10 8v5m0 0l-2.2-2.2M10 13l2.2-2.2" stroke="#18181B" strokeWidth="1.6" strokeLinecap="round" />
                  </svg>
                  <span className="text-[7.5px] lg:text-[9.5px] font-extrabold text-[#FFE047]">
                    photos.zip
                  </span>
                </div>
              </FloatSlot>

              {/* BL: Original File Spec */}
              <FloatSlot
                className="hidden sm:block left-4 bottom-3.5 lg:left-6 lg:bottom-5"
                delay={0.08}
                rotate={2}
                prefersReduced={prefersReduced}
              >
                <div className={`${CARD_BASE} px-2 py-1 lg:px-2.5 font-mono text-[7px] lg:text-[9px] text-white/75`}>
                  IMG_4092.JPG · <span className="text-[#60A5FA] font-bold">8.4 MB</span>
                </div>
              </FloatSlot>

              {/* BR: Zero Compression Badge */}
              <FloatSlot
                className="right-3 bottom-3 sm:right-4 sm:bottom-3.5 lg:right-6 lg:bottom-5"
                delay={0.06}
                rotate={-4}
                prefersReduced={prefersReduced}
              >
                <div className="rounded-full border border-[#34D399]/55 bg-[#34D399]/15 px-2.5 py-1 font-mono text-[7.5px] lg:text-[9.5px] font-extrabold text-[#6EE7B7]">
                  ↓ FULL-RES
                </div>
              </FloatSlot>
            </>
          )}
        </motion.div>
      </AnimatePresence>
    </div>
  );
};
