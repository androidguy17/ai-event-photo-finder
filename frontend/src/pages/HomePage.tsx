import React, { useEffect, useMemo, useState } from "react";
import { motion } from "framer-motion";
import { ArrowRight, Calendar, Lock, ShieldCheck, Sparkles } from "lucide-react";
import {
  fetchEventHighlights,
  fetchPublicEvents,
  type HighlightPhoto,
  type PublicEvent,
} from "../api";
import { BrandMark } from "../components/BrandMark";
import { Badge } from "../components/ui/badge";
import { Button } from "../components/ui/button";
import { Skeleton } from "../components/ui/skeleton";
import { cn, formatEventDate } from "../lib/utils";

interface HomePageProps {
  onNavigate: (to: string) => void;
}

const TILE_PALETTES = [
  "bg-butter",
  "bg-lavender",
  "bg-mint",
  "bg-peach",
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

  // Duplicate highlights list for a seamless infinite CSS marquee loop
  const marqueeItems = useMemo(() => {
    if (highlights.length === 0) return [];
    const base = highlights.length < 5 ? [...highlights, ...highlights, ...highlights] : highlights;
    return [...base, ...base];
  }, [highlights]);

  return (
    <div className="min-h-dvh flex flex-col bg-paper overflow-x-clip">
      <main className="mx-auto w-full max-w-[540px] flex-1 px-4 pt-safe pb-12 space-y-4">
        {/* Top Bar */}
        <header className="flex items-center justify-between gap-2 pt-1">
          <button
            type="button"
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
          </button>

          <div className="flex items-center gap-1.5">
            {totalPhotos > 0 && (
              <Badge variant="mint" className="hidden sm:inline-flex py-1 px-2.5 tabular-nums">
                <span className="h-2 w-2 rounded-full bg-mint-strong animate-pulse" aria-hidden="true" />
                {totalPhotos.toLocaleString()} snaps
              </Badge>
            )}
            <Button
              variant="soft"
              size="sm"
              onClick={() => onNavigate("/admin")}
            >
              <Lock className="h-3 w-3" />
              <span>Admin</span>
            </Button>
          </div>
        </header>

        {/* Playful Animated Hero Banner with Floating Stickers */}
        <motion.section
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
          className="relative"
        >
          <div className="overflow-hidden rounded-2xl border-[1.5px] border-ink bg-surface shadow-brutal-lg">
            <div className="relative aspect-[2/1] w-full overflow-hidden bg-cream">
              <img
                src="/brand/hero-bitsom.webp"
                alt="BITSoM students taking a selfie together on campus"
                className="h-full w-full object-cover object-center"
              />
              {/* Bottom crisp gradient for overlaid punchline */}
              <div className="absolute inset-x-0 bottom-0 h-24 bg-gradient-to-t from-ink/80 via-ink/35 to-transparent" />

              {/* Top-left live pill */}
              <span className="absolute left-3 top-3 inline-flex items-center gap-1.5 rounded-full border-[1.25px] border-ink bg-butter px-2.5 py-1 font-display text-[11px] font-bold text-ink shadow-brutal-xs">
                <Sparkles className="h-3 w-3" />
                LIVE AT BITSOM
              </span>

              {/* Hero punchline right over the visual */}
              <div className="absolute inset-x-3 bottom-3 flex items-end justify-between gap-2">
                <h1 className="font-display text-2xl sm:text-[1.75rem] font-bold leading-none text-white drop-shadow-[0_2px_0_rgba(24,24,27,0.9)]">
                  Spot yourself in seconds.
                </h1>
              </div>
            </div>
          </div>

          {/* Playful bobbing stickers */}
          <span
            aria-hidden="true"
            className="animate-float pointer-events-none absolute -right-2 -top-3 flex h-10 w-10 items-center justify-center rounded-xl border-[1.5px] border-ink bg-lavender text-lg shadow-brutal-sm"
          >
            📸
          </span>
          <span
            aria-hidden="true"
            className="animate-float-delay pointer-events-none absolute -left-2 bottom-10 flex h-8 w-8 items-center justify-center rounded-full border-[1.5px] border-ink bg-mint text-sm shadow-brutal-xs"
          >
            ✨
          </span>
        </motion.section>

        {/* Live Animated Polaroid Filmstrip Marquee (replaces boring 3-step instructions!) */}
        {marqueeItems.length > 0 && (
          <section
            aria-label="Recent campus snaps"
            className="marquee-wrap -mx-4 overflow-hidden py-2"
          >
            <div className="animate-marquee gap-3 px-4">
              {marqueeItems.map((item, idx) => (
                <button
                  key={`${item.event_slug}-${item.photo_id}-${idx}`}
                  type="button"
                  onClick={() => onNavigate(`/e/${encodeURIComponent(item.event_slug)}`)}
                  className={cn(
                    "group/p flex w-[112px] shrink-0 flex-col rounded-xl border-[1.5px] border-ink bg-surface p-1.5 pb-2 shadow-brutal-xs transition-transform duration-150 hover:scale-105 hover:z-10 hover:rotate-0",
                    idx % 2 === 0 ? "-rotate-2" : "rotate-2"
                  )}
                >
                  <div className="aspect-[4/3] w-full overflow-hidden rounded-lg border border-ink/80 bg-cream">
                    <img
                      src={item.thumbnail_url}
                      alt={item.event_title}
                      loading="lazy"
                      className="h-full w-full object-cover object-[50%_20%]"
                    />
                  </div>
                  <span className="mt-1.5 flex w-full items-center justify-center gap-1 truncate px-0.5 font-display text-[10px] font-bold text-ink">
                    <span>{item.event_emoji || fallbackEmoji(item.event_title, idx)}</span>
                    <span className="truncate">{item.event_title}</span>
                  </span>
                </button>
              ))}
            </div>
          </section>
        )}

        {/* Vibrant Campus Events Bento Card */}
        <motion.section
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.3, delay: 0.06, ease: [0.22, 1, 0.36, 1] }}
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
                  <button
                    key={ev.slug}
                    type="button"
                    onClick={() => onNavigate(`/e/${encodeURIComponent(ev.slug)}`)}
                    className="group flex w-full items-center gap-3 rounded-2xl border-[1.5px] border-ink bg-paper p-3 text-left shadow-brutal-sm transition-[transform,box-shadow,background-color] duration-150 hover:-translate-y-0.5 hover:bg-surface hover:shadow-brutal active:translate-x-[2px] active:translate-y-[2px] active:shadow-brutal-press focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink"
                  >
                    {/* Custom Cover Image OR Tilted Pastel Emoji Tile */}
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
                  </button>
                );
              })}
            </div>
          )}
        </motion.section>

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
