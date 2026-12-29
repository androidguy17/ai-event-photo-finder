import React, { useEffect, useMemo, useState } from "react";
import { motion } from "framer-motion";
import { ArrowRight, Calendar, Camera, Lock, ShieldCheck, Sparkles } from "lucide-react";
import {
  fetchEventHighlights,
  fetchPublicEvents,
  trackHomeVisit,
  type HighlightPhoto,
  type PublicEvent,
} from "../api";
import { BrandMark } from "../components/BrandMark";
import { MotionBackdrop } from "../components/MotionBackdrop";
import { ShareFooter } from "../components/ShareFooter";
import { SnapPipelineHero } from "../components/SnapPipelineHero";
import { Badge } from "../components/ui/badge";
import { Button } from "../components/ui/button";
import { Skeleton } from "../components/ui/skeleton";
import { cn, formatEventDate } from "../lib/utils";

interface HomePageProps {
  onNavigate: (to: string) => void;
}

const TILE_PALETTES = ["bg-butter", "bg-lavender", "bg-mint", "bg-peach"];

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

export const HomePage: React.FC<HomePageProps> = ({ onNavigate }) => {
  const [events, setEvents] = useState<PublicEvent[]>([]);
  const [highlights, setHighlights] = useState<HighlightPhoto[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    document.title = "youFinder — BITSoM Event Photo Finder";
    trackHomeVisit();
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

  return (
    <div className="relative min-h-dvh flex flex-col overflow-x-clip">
      {/* Full-Width Top Navigation Bar with Centered youFinder Logo & Organised Campus Tagline */}
      <header className="relative z-20 mx-auto flex w-full max-w-[1400px] flex-col gap-2 px-3 sm:px-6 lg:px-8 pt-safe pb-2.5 sm:pb-3">
        <div className="grid w-full grid-cols-[44px_1fr_auto] sm:grid-cols-[1fr_auto_1fr] items-center gap-2">
          {/* Left spacer to keep logo dead-center */}
          <div aria-hidden="true" />

          {/* Centered youFinder Brand Pill */}
          <div className="flex justify-center">
            <motion.button
              type="button"
              whileHover={{ scale: 1.03, y: -1 }}
              whileTap={{ scale: 0.97 }}
              onClick={() => onNavigate("/")}
              className="inline-flex min-h-[44px] sm:min-h-[48px] items-center gap-2 sm:gap-2.5 rounded-2xl border-[2px] border-ink bg-[#FFFDF7] px-2.5 sm:px-3.5 py-1.5 text-left shadow-[3px_3px_0_#18181B] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink"
            >
              <BrandMark className="h-8 w-8 sm:h-10 sm:w-10 shrink-0 rounded-xl shadow-[2px_2px_0_#18181B]" />
              <div className="min-w-0 leading-none pr-0.5 sm:pr-1">
                <span className="flex items-baseline font-display text-lg sm:text-[22px] font-black tracking-tight text-ink">
                  <span>you</span>
                  <span className="ml-[1px] rounded-md bg-[#FFE047] px-1.5 py-[1px] text-ink border-[1.25px] border-ink/90 shadow-[1.5px_1.5px_0_#18181B]">
                    Finder
                  </span>
                </span>
                <span className="mt-0.5 sm:mt-1 block text-[9.5px] sm:text-[11px] font-bold tracking-wide text-muted">
                  BITSoM Campus Snaps
                </span>
              </div>
            </motion.button>
          </div>

          {/* Right-aligned Admin button */}
          <div className="flex justify-end">
            <Button
              variant="soft"
              size="sm"
              onClick={() => onNavigate("/admin")}
              className="px-2.5 sm:px-3"
              aria-label="Open Admin"
            >
              <Lock className="h-3.5 w-3.5 sm:h-3 sm:w-3" />
              <span className="hidden sm:inline">Admin</span>
            </Button>
          </div>
        </div>

        <p className="mx-auto max-w-[680px] text-center">
          <span className="inline-flex items-center gap-1.5 rounded-full border-[1.5px] border-ink bg-[#FFFDF7] px-3 sm:px-4 py-1 text-[11px] sm:text-xs font-bold text-ink shadow-[2px_2px_0_#18181B]">
            <Sparkles className="h-3 w-3 shrink-0 text-[#E85D04]" />
            <span>An easy, organised way to find all campus event pictures in one place</span>
          </span>
        </p>
      </header>

      {/* Full-Screen Edge-to-Edge Hero (Mobile + Desktop) */}
      <div className="relative z-20 w-full">
        <SnapPipelineHero
          highlights={highlights}
          totalPhotos={totalPhotos}
          onJumpLatest={
            events[0]
              ? () => onNavigate(`/e/${encodeURIComponent(events[0].slug)}`)
              : undefined
          }
        />
      </div>

      {/* Lower Editorial Gallery Section with Left/Right Polaroid Cascades & Lower Clothesline */}
      <div className="relative flex-1 flex flex-col overflow-hidden">
        <MotionBackdrop highlights={highlights} />

        <main className="relative z-10 mx-auto flex w-full max-w-[560px] flex-1 flex-col px-3.5 sm:px-4 pt-6 sm:pt-10 pb-8 space-y-6">
          {/* High-Visibility Standout Event Selection Card */}
        <motion.section
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.28, delay: 0.08, ease: [0.22, 1, 0.36, 1] }}
          className="overflow-hidden rounded-[22px] border-[2.5px] border-ink bg-surface shadow-[5px_5px_0_#18181B]"
        >
          {/* Bold Highlight Header Strip */}
          <div className="border-b-[2px] border-ink bg-[#FFE047] px-4 py-3.5 sm:px-5">
            <div className="flex items-start justify-between gap-2">
              <div className="space-y-1">
                <div className="inline-flex items-center gap-1.5 rounded-full border-[1.5px] border-ink bg-ink px-2.5 py-0.5 text-[10px] font-black uppercase tracking-[0.14em] text-[#FFE047]">
                  <span className="relative flex h-2 w-2">
                    <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-[#34D399] opacity-80" />
                    <span className="relative inline-flex h-2 w-2 rounded-full bg-[#34D399]" />
                  </span>
                  Start here · Tap an event
                </div>
                <h2 className="font-display text-[22px] font-black leading-tight tracking-tight text-ink">
                  Pick your event
                </h2>
                <p className="text-xs font-semibold text-ink/80">
                  Choose an album below, flash a quick selfie &amp; save your shots
                </p>
              </div>
              {!loading && events.length > 0 && (
                <span className="inline-flex shrink-0 items-center gap-1 rounded-full border-[1.75px] border-ink bg-surface px-2.5 py-1 font-display text-xs font-extrabold tabular-nums text-ink shadow-[2px_2px_0_#18181B]">
                  {events.length} live
                </span>
              )}
            </div>
          </div>

          {/* Event Cards List */}
          <div className="bg-[#FFFDF7] p-3.5 sm:p-4">
            {loading ? (
              <div className="space-y-3">
                {[1, 2].map((i) => (
                  <Skeleton
                    key={i}
                    className="h-28 rounded-2xl border-[2px] border-ink/20 bg-paper"
                  />
                ))}
              </div>
            ) : events.length === 0 ? (
              <div className="rounded-2xl border-[2px] border-dashed border-ink/50 bg-paper px-4 py-8 text-center space-y-3">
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
              <div className="space-y-3">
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
                      whileTap={{ scale: 0.985 }}
                      onClick={() => onNavigate(`/e/${encodeURIComponent(ev.slug)}`)}
                      className="group relative flex w-full flex-col gap-3 rounded-2xl border-[2px] border-ink bg-surface p-3.5 text-left shadow-[3px_3px_0_#18181B] transition-all duration-150 hover:border-ink hover:bg-[#FFFBF0] hover:shadow-[5px_5px_0_#18181B] active:translate-x-[2px] active:translate-y-[2px] active:shadow-[1px_1px_0_#18181B] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink cursor-pointer"
                    >
                      <div className="flex w-full items-center gap-3.5">
                        {ev.cover_url ? (
                          <div className="h-16 w-16 shrink-0 overflow-hidden rounded-xl border-[2px] border-ink bg-surface shadow-[2px_2px_0_#18181B] transition-transform duration-150 group-hover:rotate-0 -rotate-2">
                            <img
                              src={ev.cover_url}
                              alt={ev.title}
                              className="h-full w-full object-cover"
                            />
                          </div>
                        ) : (
                          <span
                            className={cn(
                              "flex h-16 w-16 shrink-0 items-center justify-center rounded-xl border-[2px] border-ink text-[2rem] shadow-[2px_2px_0_#18181B] transition-transform duration-150 group-hover:rotate-0 group-hover:scale-105",
                              tileColor,
                              idx % 2 === 0 ? "-rotate-2" : "rotate-2"
                            )}
                          >
                            {displayEmoji}
                          </span>
                        )}

                        <div className="min-w-0 flex-1 space-y-1.5">
                          <h3 className="font-display text-lg sm:text-[19px] font-black leading-snug text-ink line-clamp-2">
                            {ev.title}
                          </h3>
                          <div className="flex flex-wrap items-center gap-1.5">
                            <Badge
                              variant="soft"
                              className="border-[1.25px] border-ink/80 text-[11px] font-bold py-0.5 px-2 tabular-nums"
                            >
                              {ev.photo_count.toLocaleString()} photo{ev.photo_count === 1 ? "" : "s"}
                            </Badge>
                            {ev.event_date && (
                              <Badge
                                variant="mint"
                                className="border-[1.25px] border-ink/80 text-[11px] font-bold py-0.5 px-2"
                              >
                                <Calendar className="h-2.5 w-2.5" />
                                {formatEventDate(ev.event_date)}
                              </Badge>
                            )}
                          </div>
                        </div>
                      </div>

                      {/* Unmistakable Thumb-Friendly Click/Tap CTA Strip */}
                      <div className="hero-flash-sweep relative flex w-full items-center justify-between gap-2 overflow-hidden rounded-xl border-[1.75px] border-ink bg-ink px-3.5 py-2.5 text-[#FFE047] shadow-[2px_2px_0_#E85D04] transition-colors duration-150 group-hover:bg-[#E85D04] group-hover:text-white group-hover:shadow-[2px_2px_0_#18181B]">
                        <span className="inline-flex items-center gap-2 font-display text-[13px] sm:text-sm font-extrabold tracking-wide whitespace-nowrap">
                          <Camera className="h-4 w-4 shrink-0" />
                          <span>Find my photos</span>
                        </span>
                        <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-white/15 px-2.5 py-0.5 text-[11px] font-black uppercase tracking-wider whitespace-nowrap transition-transform duration-150 group-hover:translate-x-0.5">
                          <Sparkles className="h-3 w-3" />
                          <span>Open</span>
                          <ArrowRight className="h-3.5 w-3.5" />
                        </span>
                      </div>
                    </motion.button>
                  );
                })}
              </div>
            )}
          </div>
        </motion.section>

        {/* Open lower canvas window so the giant diagonal end-to-end Polaroid clothesline
            sweeps across in full glory on both mobile and desktop above the WhatsApp share box */}
        <div aria-hidden="true" className="min-h-[240px] sm:min-h-[290px] lg:min-h-[330px] flex-1" />
        </main>
      </div>

      {/* Share to WhatsApp + App Link Footer positioned cleanly under the hanging photos */}
      <div className="relative z-20 mx-auto w-full max-w-[560px] px-4 pt-2 pb-8">
        <ShareFooter />
      </div>
    </div>
  );
};
