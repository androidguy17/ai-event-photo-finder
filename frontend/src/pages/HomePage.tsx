import React, { useEffect, useState } from "react";
import { ArrowRight, Calendar, Camera, Lock, ShieldCheck } from "lucide-react";
import { fetchPublicEvents, type PublicEvent } from "../api";
import { BrandMark } from "../components/BrandMark";

interface HomePageProps {
  onNavigate: (to: string) => void;
}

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
      <header className="mx-auto flex w-full max-w-4xl items-center justify-between px-5 py-5">
        <button
          type="button"
          onClick={() => onNavigate("/")}
          className="flex items-center gap-2.5 text-left"
        >
          <BrandMark />
          <span className="text-base font-bold tracking-tight text-ink">FrameFind</span>
        </button>
        <button
          type="button"
          onClick={() => onNavigate("/admin")}
          className="inline-flex items-center gap-1.5 rounded-full border border-stoneborder bg-surface px-3.5 py-1.5 text-xs font-semibold text-ink shadow-sm hover:border-ink/25"
        >
          <Lock className="h-3.5 w-3.5 text-muted" />
          Organizer Admin
        </button>
      </header>

      <main className="mx-auto w-full max-w-4xl flex-1 px-5 pb-16 pt-8 sm:pt-14 space-y-12">
        <section className="max-w-2xl space-y-4 animate-fade-in">
          <h1 className="font-serif text-4xl sm:text-5xl font-semibold leading-[1.08] text-ink">
            Find your event photos with a single selfie.
          </h1>
          <p className="text-base sm:text-lg leading-relaxed text-muted">
            Select your event below, snap or upload a quick selfie, and download only your
            full-resolution photos. Selfies are processed strictly in memory and never stored.
          </p>
          <div className="flex flex-wrap items-center gap-4 pt-1 text-xs font-medium text-muted">
            <span className="inline-flex items-center gap-1.5">
              <ShieldCheck className="h-4 w-4 text-accent" />
              Zero selfie storage
            </span>
            <span className="inline-flex items-center gap-1.5">
              <Camera className="h-4 w-4 text-accent" />
              On-demand full-resolution ZIP downloads
            </span>
          </div>
        </section>

        <section className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold uppercase tracking-wider text-muted">
              Active Events
            </h2>
            {events.length > 0 && (
              <span className="text-xs text-muted">{events.length} available</span>
            )}
          </div>

          {loading ? (
            <div className="grid gap-3 sm:grid-cols-2">
              {[1, 2].map((i) => (
                <div
                  key={i}
                  className="h-28 rounded-2xl border border-stoneborder bg-surface/60 animate-pulse"
                />
              ))}
            </div>
          ) : events.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-stoneborder bg-surface p-8 text-center space-y-3">
              <p className="text-sm font-medium text-ink">No events published yet</p>
              <p className="text-xs text-muted max-w-md mx-auto">
                If you're an event organizer, sign in to the Admin Dashboard to connect a
                OneDrive/SharePoint folder or upload a photo archive.
              </p>
              <button
                type="button"
                onClick={() => onNavigate("/admin")}
                className="inline-flex items-center gap-2 rounded-xl bg-accent px-4 py-2 text-sm font-semibold text-white hover:bg-accent-hover"
              >
                Open Admin Dashboard
                <ArrowRight className="h-4 w-4" />
              </button>
            </div>
          ) : (
            <div className="grid gap-3 sm:grid-cols-2">
              {events.map((ev) => (
                <button
                  key={ev.slug}
                  type="button"
                  onClick={() => onNavigate(`/e/${ev.slug}`)}
                  className="group rounded-2xl border border-stoneborder bg-surface p-5 text-left shadow-card transition hover:border-accent/40 hover:-translate-y-0.5"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="space-y-1 min-w-0">
                      <h3 className="truncate font-serif text-xl font-medium text-ink group-hover:text-accent transition-colors">
                        {ev.title}
                      </h3>
                      {ev.description && (
                        <p className="line-clamp-2 text-xs text-muted">{ev.description}</p>
                      )}
                    </div>
                    <ArrowRight className="h-4 w-4 shrink-0 text-muted transition-transform group-hover:translate-x-0.5 group-hover:text-accent mt-1.5" />
                  </div>
                  <div className="mt-4 flex flex-wrap items-center gap-3 text-xs text-muted">
                    {ev.event_date && (
                      <span className="inline-flex items-center gap-1">
                        <Calendar className="h-3.5 w-3.5" />
                        {ev.event_date}
                      </span>
                    )}
                    <span className="tabular-nums">
                      {ev.photo_count} photo{ev.photo_count === 1 ? "" : "s"} indexed
                    </span>
                  </div>
                </button>
              ))}
            </div>
          )}
        </section>
      </main>

      <footer className="border-t border-stoneborder/70 py-5 text-center text-xs text-muted">
        FrameFind · Private, cloud-streamed event photo discovery
      </footer>
    </div>
  );
};
