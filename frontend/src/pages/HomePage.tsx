import React, { useEffect, useState } from "react";
import { motion } from "framer-motion";
import { ArrowRight, Calendar, Camera, Images, Lock, ShieldCheck, Sparkles } from "lucide-react";
import { fetchPublicEvents, type PublicEvent } from "../api";
import { BrandMark } from "../components/BrandMark";
import { Badge } from "../components/ui/badge";
import { Button } from "../components/ui/button";
import { Skeleton } from "../components/ui/skeleton";
import { formatEventDate } from "../lib/utils";

interface HomePageProps {
  onNavigate: (to: string) => void;
}

const STEPS = [
  {
    step: "1",
    title: "Snap a selfie",
    detail: "Camera or gallery",
    icon: Camera,
    bg: "bg-lavender",
  },
  {
    step: "2",
    title: "AI finds you",
    detail: "Instant matches",
    icon: Sparkles,
    bg: "bg-butter",
  },
  {
    step: "3",
    title: "Save to gallery",
    detail: "No ZIP needed",
    icon: Images,
    bg: "bg-mint",
  },
];

export const HomePage: React.FC<HomePageProps> = ({ onNavigate }) => {
  const [events, setEvents] = useState<PublicEvent[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    document.title = "BITSnap — BITSoM Event Photo Finder";
    fetchPublicEvents()
      .then(setEvents)
      .catch(() => setEvents([]))
      .finally(() => setLoading(false));
  }, []);

  return (
    <div className="min-h-dvh flex flex-col bg-paper">
      <main className="mx-auto w-full max-w-[520px] flex-1 px-4 pt-safe pb-12 space-y-4">
        {/* Room Clean–style Top Bar */}
        <header className="flex items-center justify-between gap-3 pt-1">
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
                BITSoM Event Photos
              </span>
            </div>
          </button>

          <Button
            variant="soft"
            size="sm"
            onClick={() => onNavigate("/admin")}
          >
            <Lock className="h-3 w-3" />
            <span>Organizer</span>
          </Button>
        </header>

        {/* Framed 21:9 Pastel Line-Art Campus Hero Banner */}
        <motion.section
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
          className="overflow-hidden rounded-2xl border-[1.5px] border-ink bg-surface shadow-brutal-lg"
        >
          <div className="aspect-[2/1] w-full overflow-hidden bg-cream">
            <img
              src="/brand/hero-bitsom.webp"
              alt="BITSoM students taking a selfie together on campus"
              className="h-full w-full object-cover object-center"
            />
          </div>
        </motion.section>

        {/* Main Tactile White Card */}
        <motion.section
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.3, delay: 0.05, ease: [0.22, 1, 0.36, 1] }}
          className="brutal-card p-4 sm:p-5 space-y-4"
        >
          <div className="space-y-1">
            <h1 className="font-display text-2xl font-bold leading-tight text-ink">
              Find your event photos in seconds.
            </h1>
            <p className="text-sm text-muted leading-relaxed">
              Pick an event below, snap a quick selfie, and save every photo you appear in straight to your phone.
            </p>
          </div>

          {/* 3-Step Pastel Bento Strip */}
          <div className="grid grid-cols-3 gap-2">
            {STEPS.map(({ step, title, detail, icon: Icon, bg }) => (
              <div
                key={step}
                className="rounded-xl border-[1.25px] border-ink bg-paper p-2.5 text-center space-y-1.5"
              >
                <span
                  className={`mx-auto flex h-8 w-8 items-center justify-center rounded-lg border-[1.25px] border-ink ${bg}`}
                >
                  <Icon className="h-4 w-4 text-ink" />
                </span>
                <p className="font-display text-[11px] font-bold leading-tight text-ink">
                  {title}
                </p>
                <p className="text-[10px] leading-tight text-muted">{detail}</p>
              </div>
            ))}
          </div>

          {/* Active Events Bento List */}
          <div className="brutal-bento p-3.5 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-display text-xs font-bold uppercase tracking-wider text-ink">
                Campus Events
              </h2>
              {!loading && events.length > 0 && (
                <span className="rounded-full border-[1.25px] border-ink bg-surface px-2 py-0.5 text-[11px] font-bold tabular-nums text-ink">
                  {events.length} live
                </span>
              )}
            </div>

            {loading ? (
              <div className="space-y-2">
                {[1, 2].map((i) => (
                  <Skeleton key={i} className="h-20 rounded-xl border-[1.25px] border-ink/20 bg-surface" />
                ))}
              </div>
            ) : events.length === 0 ? (
              <div className="rounded-xl border-[1.25px] border-dashed border-ink/50 bg-surface px-4 py-6 text-center space-y-3">
                <p className="font-display text-base font-bold text-ink">No events live yet</p>
                <p className="text-xs text-muted leading-relaxed">
                  Organizers can sign in to publish a gallery link for batch groups.
                </p>
                <Button onClick={() => onNavigate("/admin")} size="sm">
                  Open Organizer Console
                  <ArrowRight className="h-3.5 w-3.5" />
                </Button>
              </div>
            ) : (
              <div className="space-y-2">
                {events.map((ev) => (
                  <button
                    key={ev.slug}
                    type="button"
                    onClick={() => onNavigate(`/e/${encodeURIComponent(ev.slug)}`)}
                    className="group flex w-full items-center justify-between gap-3 rounded-xl border-[1.5px] border-ink bg-surface px-3.5 py-3 text-left shadow-brutal-xs transition-[transform,box-shadow,background-color] duration-100 hover:bg-lavender/35 active:translate-x-[1.5px] active:translate-y-[1.5px] active:shadow-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink"
                  >
                    <div className="min-w-0 space-y-1.5">
                      <h3 className="font-display text-base font-bold leading-snug text-ink truncate">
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
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border-[1.25px] border-ink bg-butter shadow-brutal-xs transition-transform group-hover:translate-x-0.5">
                      <ArrowRight className="h-4 w-4 text-ink" />
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>
        </motion.section>

        {/* Micro Footer Bar matching Room Clean */}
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
