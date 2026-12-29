import React, { useMemo } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { Check } from "lucide-react";
import { CLIP_COLORS, EyedStickerCursor, MiniCampusScene, NANO_PHOTO_POOL } from "./ClipoIllustrations";
import { cn } from "../lib/utils";

interface ClipoJiffyPillsProps {
  totalPhotos: number;
}

/** Clipo-inspired 01 / 02 / 03 numbered animated pill strips showing
 *  "plenty of event photos -> instant AI match -> clipped straight to your gallery". */
export const ClipoJiffyPills: React.FC<ClipoJiffyPillsProps> = ({ totalPhotos }) => {
  const prefersReduced = useReducedMotion();

  const numberedCards = useMemo(
    () =>
      Array.from({ length: 12 }).map((_, i) => ({
        num: String(i + 1).padStart(2, "0"),
        color: ["#3B82F6", "#F472B6", "#F57E10", "#10B981"][i % 4],
        dark: i === 4 || i === 9,
      })),
    []
  );

  const scanStrip = useMemo(
    () =>
      Array.from({ length: 8 }).map((_, i) => ({
        id: i,
        photo: i % 2 === 0 ? NANO_PHOTO_POOL[i % NANO_PHOTO_POOL.length] : undefined,
        variant: i,
        match: i === 1 || i === 4 || i === 6,
      })),
    []
  );

  return (
    <section
      aria-label="How youFinder finds your photos in a jiffy"
      className="brutal-card p-4 sm:p-5 space-y-4"
    >
      <div className="flex items-center justify-between gap-2">
        <div>
          <h2 className="font-display text-lg font-bold leading-tight text-ink">
            Yours in a jiffy.
          </h2>
          <p className="text-xs font-medium text-muted">
            Zero scrolling through hundreds of crowd photos
          </p>
        </div>
        <span className="rounded-full border-[1.25px] border-ink bg-[#F9A8D4] px-2.5 py-0.5 font-display text-[10px] font-bold text-ink shadow-brutal-xs">
          AI MAGIC
        </span>
      </div>

      {/* === 01: SUNSHINE YELLOW CONVEYOR (Massive Photo Volume) === */}
      <div className="space-y-1.5">
        <div className="flex items-center gap-2.5">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border-[1.5px] border-ink bg-[#34D399] font-display text-sm font-bold text-ink shadow-brutal-xs">
            01
          </span>
          <div className="relative h-14 flex-1 overflow-hidden rounded-full border-[1.5px] border-ink bg-[#FDE047] shadow-brutal-xs">
            <div
              className={cn(
                "flex h-full w-max items-center gap-2 px-3",
                !prefersReduced && "animate-marquee"
              )}
              style={{ animationDuration: "18s" }}
            >
              {[...numberedCards, ...numberedCards].map((c, idx) => (
                <div
                  key={idx}
                  className={cn(
                    "relative flex h-9 w-11 shrink-0 flex-col justify-between rounded-[6px] border-[1.25px] border-ink p-1",
                    c.dark ? "bg-[#121216] text-white" : "bg-white text-ink"
                  )}
                >
                  <span className="font-display text-[7px] font-bold leading-none opacity-80">
                    {c.num}
                  </span>
                  <span
                    style={{ backgroundColor: c.color }}
                    className="ml-auto h-3 w-3 rounded-full"
                  />
                </div>
              ))}
            </div>
          </div>
        </div>
        <p className="pl-[54px] text-[11px] font-semibold text-muted">
          {totalPhotos > 0 ? `${totalPhotos.toLocaleString()}+` : "1,500+"} event snaps flood in from DSLR &amp; phones
        </p>
      </div>

      {/* === 02: PUNCHY CLIPO PINK SCANNER (Instant AI Face-Lock) === */}
      <div className="space-y-1.5">
        <div className="flex items-center gap-2.5">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border-[1.5px] border-ink bg-[#3B82F6] font-display text-sm font-bold text-white shadow-brutal-xs">
            02
          </span>
          <div className="relative h-14 flex-1 overflow-hidden rounded-full border-[1.5px] border-ink bg-[#F472B6] shadow-brutal-xs">
            <div
              className={cn(
                "flex h-full w-max items-center gap-2 px-3",
                !prefersReduced && "animate-marquee-reverse"
              )}
              style={{ animationDuration: "16s" }}
            >
              {[...scanStrip, ...scanStrip].map((s, idx) => (
                <div
                  key={idx}
                  className={cn(
                    "relative h-9 w-12 shrink-0 overflow-hidden rounded-[5px] border-[1.5px] bg-white",
                    s.match
                      ? "border-[#2563EB] ring-2 ring-white"
                      : "border-ink/80 opacity-85"
                  )}
                >
                  {s.photo ? (
                    <img src={s.photo} alt="" className="h-full w-full object-cover object-[50%_20%]" />
                  ) : (
                    <MiniCampusScene variant={s.variant} />
                  )}
                  {s.match && (
                    <span className="absolute right-0.5 top-0.5 flex h-3 w-3 items-center justify-center rounded-full border border-ink bg-[#86EFAC]">
                      <Check className="h-2 w-2 text-ink stroke-[3]" />
                    </span>
                  )}
                </div>
              ))}
            </div>

            {/* Dark Navy Face-Lock Zone on the right (echoes Clipo's yellow+navy split!) */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-y-0 right-0 flex w-[84px] items-center justify-center border-l-[1.5px] border-ink bg-[#121629]/90 px-2"
            >
              <div className="relative h-9 w-14 border-[1.5px] border-dashed border-[#60A5FA] bg-[#2563EB]/20 flex items-center justify-center">
                <span className="font-display text-[8px] font-bold tracking-wider text-[#FDE047]">
                  LOCKED
                </span>
              </div>
            </div>

            {/* Cute eyed cursor inspecting the pink strip */}
            {!prefersReduced && (
              <motion.div
                aria-hidden="true"
                animate={{ x: [18, 62, 18], y: [0, -4, 0] }}
                transition={{ duration: 3.4, repeat: Infinity, ease: "easeInOut" }}
                className="pointer-events-none absolute left-0 bottom-0"
              >
                <EyedStickerCursor fill="#FFFFFF" className="h-8 w-8" />
              </motion.div>
            )}
          </div>
        </div>
        <p className="pl-[54px] text-[11px] font-semibold text-muted">
          Face-lock filters out everyone else and spots yours in seconds
        </p>
      </div>

      {/* === 03: FRESH MINT WIRE (Clipped Straight to Camera Roll) === */}
      <div className="space-y-1.5">
        <div className="flex items-center gap-2.5">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border-[1.5px] border-ink bg-[#F472B6] font-display text-sm font-bold text-white shadow-brutal-xs">
            03
          </span>
          <div className="relative flex h-14 flex-1 items-center justify-between overflow-hidden rounded-full border-[1.5px] border-ink bg-[#A7F3D0] px-4 shadow-brutal-xs">
            {/* Wire line inside pill */}
            <div aria-hidden="true" className="absolute inset-x-4 top-[14px] h-[1.5px] bg-ink" />
            <div className="flex items-center gap-2 pt-1.5">
              {[0, 1, 2, 3].map((i) => (
                <div
                  key={i}
                  className={cn(
                    "relative w-10 rounded-[4px] border-[1.25px] border-ink bg-white p-[2px] pb-[4px] shadow-sm",
                    !prefersReduced && (i % 2 === 0 ? "animate-pendulum" : "animate-pendulum-alt")
                  )}
                >
                  <span
                    aria-hidden="true"
                    style={{ backgroundColor: CLIP_COLORS[i % CLIP_COLORS.length] }}
                    className="absolute -top-[8px] left-1/2 h-[10px] w-[6px] -translate-x-1/2 rounded-[1px] border border-ink"
                  />
                  <div className="aspect-[4/3] overflow-hidden rounded-[2px]">
                    <img
                      src={NANO_PHOTO_POOL[i % NANO_PHOTO_POOL.length]}
                      alt=""
                      className="h-full w-full object-cover object-[50%_20%]"
                    />
                  </div>
                </div>
              ))}
            </div>
            <motion.span
              animate={prefersReduced ? undefined : { scale: [1, 1.08, 1] }}
              transition={{ duration: 1.9, repeat: Infinity, ease: "easeInOut" }}
              className="relative z-10 inline-flex shrink-0 items-center gap-1 rounded-full border-[1.25px] border-ink bg-[#FDE047] px-2.5 py-1 font-display text-[10px] font-bold text-ink shadow-brutal-xs"
            >
              <Check className="h-3 w-3 stroke-[3]" />
              Saved
            </motion.span>
          </div>
        </div>
        <p className="pl-[54px] text-[11px] font-semibold text-muted">
          Clipped straight to Apple Photos / Google Photos — no ZIP needed
        </p>
      </div>
    </section>
  );
};
