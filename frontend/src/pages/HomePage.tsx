import React, { useEffect, useState } from "react";
import { motion } from "framer-motion";
import { ArrowRight, Calendar, Camera, Download, Lock, ShieldCheck, Sparkles } from "lucide-react";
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
    detail: "Add 1–3 clear photos from your camera or gallery.",
    icon: Camera,
  },
  {
    step: "2",
    title: "AI finds you",
    detail: "Every matching group and candid shot appears in seconds.",
    icon: Sparkles,
  },
  {
    step: "3",
    title: "Save as ZIP",
    detail: "Pick your favorites and download them together.",
    icon: Download,
  },
];

export const HomePage: React.FC<HomePageProps> = ({ onNavigate }) => {
  const [events, setEvents] = useState<PublicEvent[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchPublicEvents()
      .then(setEvents)
      .catch(() => setEvents([]))
      .finally(() => setLoading(false));
  }, []);

  return (
    <div className="min-h-dvh flex flex-col">
      <header className="sticky top-0 z-20 border-b border-stoneborder/60 bg-paper/85 backdrop-blur-md pt-safe">
        <div className="mx-auto flex w-full max-w-4xl items-center justify-between px-4 sm:px-6 pb-3">
          <button
            type="button"
            onClick={() => onNavigate("/")}
            className="inline-flex min-h-[44px] items-center gap-2.5 text-left rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <BrandMark className="h-8 w-8" />
            <span className="text-base font-bold tracking-tight text-ink">FrameFind</span>
          </button>

          <Button
            variant="outline"
            size="sm"
            onClick={() => onNavigate("/admin")}
            className="rounded-full px-4"
          >
            <Lock className="h-3.5 w-3.5 text-muted" />
            <span>Organizer</span>
          </Button>
        </div>
      </header>

      <main className="mx-auto w-full max-w-4xl flex-1 px-4 sm:px-6 pb-20 pt-10 sm:pt-16 space-y-12 sm:space-y-14">
        {/* Editorial Hero */}
        <motion.section
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
          className="max-w-2xl space-y-5"
        >
          <h1 className="font-serif text-[2.35rem] sm:text-5xl font-medium leading-[1.06] text-ink">
            Find your event photos in seconds.
          </h1>
          <p className="text-base sm:text-lg leading-relaxed text-muted max-w-xl">
            Open your event below, add a quick selfie, and download only the photos you appear
            in. No account needed.
          </p>
          <div className="inline-flex items-center gap-2 text-xs font-medium text-accent">
            <ShieldCheck className="h-4 w-4 shrink-0" />
            <span>Private — selfies are deleted immediately after matching</span>
          </div>
        </motion.section>

        {/* Clean 3-step visual strip */}
        <motion.section
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4, delay: 0.08, ease: [0.22, 1, 0.36, 1] }}
          aria-label="How it works"
          className="grid gap-3 sm:grid-cols-3 border-y border-stoneborder/80 py-6"
        >
          {STEPS.map(({ step, title, detail, icon: Icon }) => (
            <div key={step} className="flex items-start gap-3">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-accent-soft text-accent">
                <Icon className="h-4 w-4" />
              </span>
              <div className="min-w-0">
                <h2 className="text-sm font-semibold text-ink">{title}</h2>
                <p className="mt-0.5 text-xs leading-relaxed text-muted">{detail}</p>
              </div>
            </div>
          ))}
        </motion.section>

        {/* Active Events */}
        <section className="space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-xs font-semibold uppercase tracking-widest text-muted">
              Events
            </h2>
            {!loading && events.length > 0 && (
              <span className="text-xs font-medium text-muted tabular-nums">
                {events.length} available
              </span>
            )}
          </div>

          {loading ? (
            <div className="grid gap-3.5 sm:grid-cols-2">
              {[1, 2].map((i) => (
                <Skeleton key={i} className="h-36 rounded-2xl border border-stoneborder/60" />
              ))}
            </div>
          ) : events.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-stoneborder bg-surface px-6 py-10 text-center space-y-3">
              <p className="font-serif text-xl font-medium text-ink">No events published yet</p>
              <p className="mx-auto max-w-sm text-sm text-muted leading-relaxed">
                Are you an organizer? Sign in to create an event and share its private link with
                guests.
              </p>
              <div className="pt-1">
                <Button onClick={() => onNavigate("/admin")} size="lg">
                  Open Organizer Console
                  <ArrowRight className="h-4 w-4" />
                </Button>
              </div>
            </div>
          ) : (
            <div className="grid gap-3.5 sm:grid-cols-2">
              {events.map((ev, idx) => (
                <motion.button
                  key={ev.slug}
                  type="button"
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{
                    duration: 0.3,
                    delay: Math.min(idx * 0.05, 0.25),
                    ease: [0.22, 1, 0.36, 1],
                  }}
                  onClick={() => onNavigate(`/e/${encodeURIComponent(ev.slug)}`)}
                  className="group flex min-h-[132px] flex-col justify-between rounded-2xl border border-stoneborder bg-surface p-5 text-left shadow-card transition-all duration-200 hover:-translate-y-0.5 hover:border-accent/40 hover:shadow-card-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0 space-y-1.5">
                      <h3 className="font-serif text-[1.35rem] font-medium leading-snug text-ink transition-colors group-hover:text-accent">
                        {ev.title}
                      </h3>
                      {ev.description && (
                        <p className="line-clamp-2 text-sm text-muted leading-relaxed">
                          {ev.description}
                        </p>
                      )}
                    </div>
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-paper text-muted transition-all group-hover:bg-accent-soft group-hover:text-accent">
                      <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
                    </span>
                  </div>

                  <div className="mt-5 flex flex-wrap items-center gap-2">
                    {ev.event_date && (
                      <Badge variant="neutral">
                        <Calendar className="h-3 w-3 text-muted" />
                        {formatEventDate(ev.event_date)}
                      </Badge>
                    )}
                    <Badge variant="soft" className="tabular-nums">
                      {ev.photo_count.toLocaleString()} photo{ev.photo_count === 1 ? "" : "s"}
                    </Badge>
                  </div>
                </motion.button>
              ))}
            </div>
          )}
        </section>
      </main>

      <footer className="border-t border-stoneborder/70 py-6 pb-safe text-center text-xs text-muted">
        FrameFind · Private event photo discovery
      </footer>
    </div>
  );
};
