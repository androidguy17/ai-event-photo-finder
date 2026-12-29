import React, { useEffect, useMemo, useState } from "react";
import { motion } from "framer-motion";
import { ArrowRight, Calendar, Lock, ShieldCheck } from "lucide-react";
import {
  fetchEventHighlights,
  fetchPublicEvents,
  type HighlightPhoto,
  type PublicEvent,
} from "../api";
import { BrandMark } from "../components/BrandMark";
import { ClipoJiffyPills } from "../components/ClipoJiffyPills";
import { MotionBackdrop } from "../components/MotionBackdrop";
import { PolaroidWireShowcase } from "../components/PolaroidWireShowcase";
import { SnapPipelineHero } from "../components/SnapPipelineHero";
import { Badge } from "../components/ui/badge";
import { Button } from "../components/ui/button";
import { Skeleton } from "../components/ui/skeleton";
import { cn, formatEventDate } from "../lib/utils";

interface HomePageProps {
  onNavigate: (to: string) => void;
}

const TILE_PALETTES = ["bg-butter", "bg-lavender", "bg-mint", "bg-peach"];

const TOP_CONVEYOR = [
  "1,500+ SNAPS",
  "FOUND IN A JIFFY",
  "BITSOM CAMPUS",
  "REAL FULL-RES",
];

const BOTTOM_CONVEYOR = [
  "ONE SELFIE",
  "STRAIGHT TO GALLERY",
  "NO ZIP NEEDED",
  "GROUP & SOLO SHOTS",
];

function fallbackEmoji(title: string, idx: number): string {
  const low = title.toLowerCase();
  if (low.includes("film") || low.includes("movie") || low.includes("shaam")) return "🎬";
  if (low.includes("basket") || low.includes("ball")) return "🏀";
  if (low.includes("cricket") || low.includes("ipl")) return "🏏";
  if (low.includes("ganesh") || low.includes("diwali") || low.includes("navratri")) return "🪔";
  if (low.includes("convoc") || low.includes("grad")) return "🎓";
  if (low.includes("music") || low.includes("concert") || low.includes("dj")) return "🎶";
  return ["📸", "🎉", "✨", "🔥"][idx % 4];
}

/** Tiny inline Polaroid icon used inside the dual yellow + pink Clipo conveyor bands. */
const MiniPolaroidGlyph: React.FC<{ accent: string }> = ({ accent }) => (
  <span className="inline-flex h-5 w-5 shrink-0 flex-col rounded-[2px] border border-ink bg-white p-[1.5px] pb-[3px] shadow-[1px_1px_0_rgba(24,24,27,0.25)]">
    <span style={{ backgroundColor: accent }} className="block h-full w-full rounded-[1px]" />
  </span>
);

export const HomePage: React.FC<HomePageProps> = ({ onNavigate }) => {
  const [events, setEvents] = useState<PublicEvent[]>([]);
  const [highlights, setHighlights] = useState<HighlightPhoto[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    document.title = "BITSnap — BITSoM Event Photo Finder";
    Promise.all([
      fetchPublicEvents().catch(() => [] as PublicEvent[]),
      fetchEventHighlights(12).catch(() => [] as HighlightPhoto[]),
    ])
      .then(([evList, hlList]) => {
        setEvents(evList);
        setHighlights(hlList);
      })
      .finally(() => setLoading(false));
  }, []);

  const totalPhotos = useMemo(
    () => events.reduce((acc, ev) => acc + (ev.photo_count || 0), 0),
    [events]
  );

  const topLoop = useMemo(() => [...TOP_CONVEYOR, ...TOP_CONVEYOR], []);
  const bottomLoop = useMemo(() => [...BOTTOM_CONVEYOR, ...BOTTOM_CONVEYOR], []);

  return (
    <div className="relative min-h-dvh flex flex-col overflow-x-clip">
      <MotionBackdrop />

      <main className="relative z-10 mx-auto w-full max-w-[540px] flex-1 px-4 pt-safe pb-12 space-y-4">
        {/* Top Bar */}
        <header className="flex items-center justify-between gap-2 pt-1">
          <motion.button
            type="button"
            whileHover={{ scale: 1.02 }}
            whileTap={{ scale: 0.97 }}
            onClick={() => onNavigate("/")}
            className="inline-flex min-h-[44px] items-center gap-2.5 text-left rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink"
          >
            <BrandMark className="h-10 w-10 shrink-0 rounded-xl shadow-brutal-sm" />
            <div className="min-w-0 leading-tight">
              <span className="block font-display text-lg font-bold tracking-tight text-ink">
                BITSnap
              </span>
              <span className="block text-[11px] font-medium text-muted">
                BITSoM Campus Snaps
              </span>
            </div>
          </motion.button>

          <Button variant="soft" size="sm" onClick={() => onNavigate("/admin")}>
            <Lock className="h-3 w-3" />
            <span>Admin</span>
          </Button>
        </header>

        {/* Approved Top Hero: 35mm Film-Reel + 3-Bot Squad + Dark Face-Lock Box */}
        <SnapPipelineHero
          highlights={highlights}
          totalPhotos={totalPhotos}
          onJumpLatest={
            events[0]
              ? () => onNavigate(`/e/${encodeURIComponent(events[0].slug)}`)
              : undefined
          }
        />

        {/* Clipo-Style Stacked Dual Conveyor Ribbon (Sunshine Yellow + Punchy Pink!) */}
        <div
          aria-hidden="true"
          className="marquee-wrap -mx-4 overflow-hidden border-y-[1.5px] border-ink shadow-brutal-xs"
        >
          {/* Track 1: Sunshine Yellow scrolling left */}
          <div className="bg-[#FDE047] py-1.5 overflow-hidden">
            <div
              className="animate-marquee gap-4 px-3 font-display text-[11px] font-bold tracking-wider text-ink items-center"
              style={{ animationDuration: "20s" }}
            >
              {topLoop.map((phrase, idx) => (
                <span key={`t-${idx}`} className="inline-flex items-center gap-2.5 whitespace-nowrap">
                  <MiniPolaroidGlyph accent={["#F472B6", "#3B82F6", "#34D399", "#F57E10"][idx % 4]} />
                  <span>{phrase}</span>
                  <span className="opacity-60">→</span>
                </span>
              ))}
            </div>
          </div>

          {/* Track 2: Punchy Clipo Pink scrolling right */}
          <div className="border-t-[1.5px] border-ink bg-[#F9A8D4] py-1.5 overflow-hidden">
            <div
              className="animate-marquee-reverse gap-4 px-3 font-display text-[11px] font-bold tracking-wider text-ink items-center"
              style={{ animationDuration: "22s" }}
            >
              {bottomLoop.map((phrase, idx) => (
                <span key={`b-${idx}`} className="inline-flex items-center gap-2.5 whitespace-nowrap">
                  <span className="opacity-60">←</span>
                  <span>{phrase}</span>
                  <MiniPolaroidGlyph accent={["#FDE047", "#A7F3D0", "#93C5FD", "#FFFFFF"][idx % 4]} />
                </span>
              ))}
            </div>
          </div>
        </div>

        {/* Vibrant Campus Events Bento Card */}
        <motion.section
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.28, delay: 0.08, ease: [0.22, 1, 0.36, 1] }}
          className="brutal-card p-4 sm:p-5 space-y-3.5"
        >
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="font-display text-lg font-bold leading-tight text-ink">
                Pick your event
              </h2>
              <p className="text-xs font-medium text-muted">
                Flash a selfie · grab every shot straight to your camera roll
              </p>
            </div>
            {!loading && events.length > 0 && (
              <Badge variant="default" className="tabular-nums shrink-0">
                {events.length} live
              </Badge>
            )}
          </div>

          {loading ? (
            <div className="space-y-2.5">
              {[1, 2, 3].map((i) => (
                <Skeleton
                  key={i}
                  className="h-20 rounded-2xl border-[1.25px] border-ink/20 bg-paper"
                />
              ))}
            </div>
          ) : events.length === 0 ? (
            <div className="rounded-2xl border-[1.5px] border-dashed border-ink/50 bg-paper px-4 py-8 text-center space-y-3">
              <p className="text-3xl" aria-hidden="true">📷</p>
              <p className="font-display text-base font-bold text-ink">No events live yet</p>
              <p className="text-xs text-muted leading-relaxed">
                Organizers can sign in to publish a gallery link for batch groups.
              </p>
              <Button onClick={() => onNavigate("/admin")} size="sm">
                Open Admin
                <ArrowRight className="h-3.5 w-3.5" />
              </Button>
            </div>
          ) : (
            <div className="space-y-2.5">
              {events.map((ev, idx) => {
                const tileColor = TILE_PALETTES[idx % TILE_PALETTES.length];
                const displayEmoji = ev.emoji || fallbackEmoji(ev.title, idx);
                return (
                  <motion.button
                    key={ev.slug}
                    type="button"
                    initial={{ opacity: 0, y: 14, scale: 0.98 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    transition={{
                      type: "spring",
                      stiffness: 340,
                      damping: 26,
                      delay: Math.min(idx * 0.06, 0.3),
                    }}
                    whileHover={{ y: -2 }}
                    whileTap={{ scale: 0.99 }}
                    onClick={() => onNavigate(`/e/${encodeURIComponent(ev.slug)}`)}
                    className="group flex w-full items-center gap-3 rounded-2xl border-[1.5px] border-ink bg-paper p-3 text-left shadow-brutal-sm transition-colors duration-150 hover:bg-surface hover:shadow-brutal focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink"
                  >
                    {ev.cover_url ? (
                      <div className="h-14 w-14 shrink-0 overflow-hidden rounded-xl border-[1.5px] border-ink bg-surface shadow-brutal-xs transition-transform duration-150 group-hover:rotate-0 -rotate-2">
                        <img
                          src={ev.cover_url}
                          alt={ev.title}
                          className="h-full w-full object-cover"
                        />
                      </div>
                    ) : (
                      <span
                        className={cn(
                          "flex h-14 w-14 shrink-0 items-center justify-center rounded-xl border-[1.5px] border-ink text-[1.75rem] shadow-brutal-xs transition-transform duration-150 group-hover:rotate-0 group-hover:scale-105",
                          tileColor,
                          idx % 2 === 0 ? "-rotate-2" : "rotate-2"
                        )}
                      >
                        {displayEmoji}
                      </span>
                    )}

                    <div className="min-w-0 flex-1 space-y-1.5">
                      <h3 className="font-display text-lg font-bold leading-tight text-ink truncate">
                        {ev.title}
                      </h3>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <Badge variant="soft" className="text-[11px] py-0.5 px-2 tabular-nums">
                          {ev.photo_count.toLocaleString()} photo{ev.photo_count === 1 ? "" : "s"}
                        </Badge>
                        {ev.event_date && (
                          <Badge variant="mint" className="text-[11px] py-0.5 px-2">
                            <Calendar className="h-2.5 w-2.5" />
                            {formatEventDate(ev.event_date)}
                          </Badge>
                        )}
                      </div>
                    </div>

                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border-[1.5px] border-ink bg-butter shadow-brutal-xs transition-transform duration-150 group-hover:translate-x-0.5 group-hover:bg-butter-hover">
                      <ArrowRight className="h-4 w-4 text-ink" />
                    </span>
                  </motion.button>
                );
              })}
            </div>
          )}
        </motion.section>

        {/* Full-Bleed 2-Wire Hanging Polaroids Clothesline + Eyed Sticker Cursors */}
        <PolaroidWireShowcase highlights={highlights} onNavigate={onNavigate} />

        {/* Clipo 01 / 02 / 03 Animated Pill Micro-Stages ("Yours in a jiffy") */}
        <ClipoJiffyPills totalPhotos={totalPhotos} />

        {/* Micro Footer Bar */}
        <footer className="flex flex-wrap items-center justify-between gap-2 px-1 pt-1 pb-safe">
          <span className="inline-flex items-center gap-1.5 rounded-full border-[1.25px] border-ink bg-butter px-2.5 py-1 text-[11px] font-bold text-ink shadow-brutal-xs">
            <ShieldCheck className="h-3.5 w-3.5 shrink-0" />
            Testing mode · Search selfies logged
          </span>
          <span className="text-[11px] font-medium text-muted">
            BITSnap · BITSoM Mumbai
          </span>
        </footer>
      </main>
    </div>
  );
};
