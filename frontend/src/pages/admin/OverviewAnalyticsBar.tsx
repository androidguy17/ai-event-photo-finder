import React, { useCallback, useEffect, useState } from "react";
import {
  BarChart3,
  ChevronDown,
  ChevronUp,
  Download,
  Eye,
  RefreshCw,
  Search,
  Smartphone,
  Trophy,
  Users,
} from "lucide-react";
import { adminGetGlobalAnalytics, type GlobalAnalytics } from "../../api";
import { Button } from "../../components/ui/button";

interface OverviewAnalyticsBarProps {
  onSelectEvent: (eventId: number) => void;
  refreshSignal?: number;
}

export const OverviewAnalyticsBar: React.FC<OverviewAnalyticsBarProps> = ({
  onSelectEvent,
  refreshSignal = 0,
}) => {
  const [data, setData] = useState<GlobalAnalytics | null>(null);
  const [loading, setLoading] = useState(true);
  const [expanded, setExpanded] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await adminGetGlobalAnalytics(14);
      setData(res);
    } catch {
      // Silently ignore if not ready yet
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load, refreshSignal]);

  if (!data) {
    return null;
  }

  const totalDevices =
    data.device_breakdown.mobile +
    data.device_breakdown.tablet +
    data.device_breakdown.desktop +
    data.device_breakdown.unknown;
  const mobilePct =
    totalDevices > 0 ? Math.round((data.device_breakdown.mobile / totalDevices) * 100) : 0;
  const desktopPct =
    totalDevices > 0 ? Math.round((data.device_breakdown.desktop / totalDevices) * 100) : 0;
  const topAlbum = data.most_clicked_album;
  const maxAlbumVisits = Math.max(1, ...data.albums.map((a) => a.visits));

  return (
    <section
      aria-label="Site-wide analytics overview"
      className="rounded-2xl border-[1.75px] border-ink bg-surface p-4 shadow-card space-y-3"
    >
      {/* Header Row */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <BarChart3 className="h-4 w-4 text-accent" />
          <h2 className="font-display text-xs font-extrabold uppercase tracking-wider text-ink">
            Site Overview Analytics
          </h2>
          <span className="hidden sm:inline-flex items-center rounded-full border border-ink/25 bg-paper px-2 py-0.5 text-[10.5px] font-bold text-muted tabular-nums">
            {data.total_events} albums · {data.total_photos.toLocaleString()} photos
          </span>
        </div>

        <div className="flex items-center gap-1.5">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setExpanded((v) => !v)}
          >
            {expanded ? (
              <>
                <ChevronUp className="h-3.5 w-3.5" />
                <span>Hide Albums</span>
              </>
            ) : (
              <>
                <ChevronDown className="h-3.5 w-3.5" />
                <span>All Albums ({data.albums.length})</span>
              </>
            )}
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={loading}
            onClick={() => void load()}
            aria-label="Refresh overview analytics"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
          </Button>
        </div>
      </div>

      {/* 4 KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5">
        {/* Total Visits */}
        <div className="rounded-xl border-[1.5px] border-ink bg-lavender p-3 shadow-brutal-xs space-y-0.5">
          <div className="flex items-center gap-1.5 text-[11px] font-bold text-ink/75">
            <Eye className="h-3.5 w-3.5" />
            <span>Total Visits</span>
          </div>
          <p className="font-display text-2xl font-black tabular-nums text-ink">
            {data.total_visits.toLocaleString()}
          </p>
          <p className="text-[10.5px] font-semibold text-ink/70 tabular-nums">
            {data.home_visits.toLocaleString()} home · {data.album_visits.toLocaleString()} album clicks
          </p>
        </div>

        {/* Unique Visitors & Devices */}
        <div className="rounded-xl border-[1.5px] border-ink bg-mint p-3 shadow-brutal-xs space-y-0.5">
          <div className="flex items-center gap-1.5 text-[11px] font-bold text-mint-ink">
            <Users className="h-3.5 w-3.5" />
            <span>Unique Visitors</span>
          </div>
          <p className="font-display text-2xl font-black tabular-nums text-ink">
            {data.unique_visitors.toLocaleString()}
          </p>
          <p className="inline-flex items-center gap-1 text-[10.5px] font-semibold text-mint-ink tabular-nums">
            <Smartphone className="h-3 w-3 shrink-0" />
            <span>
              {totalDevices > 0 ? `${mobilePct}% mobile · ${desktopPct}% desktop` : "No device data yet"}
            </span>
          </p>
        </div>

        {/* Searches & Downloads */}
        <div className="rounded-xl border-[1.5px] border-ink bg-butter p-3 shadow-brutal-xs space-y-0.5">
          <div className="flex items-center gap-1.5 text-[11px] font-bold text-ink/75">
            <Search className="h-3.5 w-3.5" />
            <span>Searches &amp; Saves</span>
          </div>
          <p className="font-display text-2xl font-black tabular-nums text-ink">
            {data.total_searches.toLocaleString()}
          </p>
          <p className="inline-flex items-center gap-1 text-[10.5px] font-semibold text-ink/75 tabular-nums">
            <Download className="h-3 w-3 shrink-0" />
            <span>{data.total_downloads.toLocaleString()} downloads / gallery saves</span>
          </p>
        </div>

        {/* Most Clicked Album */}
        <button
          type="button"
          disabled={!topAlbum}
          onClick={() => topAlbum && onSelectEvent(topAlbum.id)}
          className="rounded-xl border-[1.5px] border-ink bg-peach p-3 text-left shadow-brutal-xs space-y-0.5 transition hover:brightness-[0.98] disabled:cursor-default"
        >
          <div className="flex items-center gap-1.5 text-[11px] font-bold text-ink/80">
            <Trophy className="h-3.5 w-3.5 text-[#C2410C]" />
            <span>Most Clicked Album</span>
          </div>
          {topAlbum ? (
            <>
              <p className="truncate font-display text-base sm:text-lg font-black text-ink">
                {topAlbum.emoji ? `${topAlbum.emoji} ` : ""}
                {topAlbum.title}
              </p>
              <p className="text-[10.5px] font-bold text-ink/75 tabular-nums">
                {topAlbum.visits.toLocaleString()} visits · {topAlbum.searches.toLocaleString()} searches ·{" "}
                {topAlbum.downloads.toLocaleString()} saves
              </p>
            </>
          ) : (
            <p className="text-xs font-semibold text-ink/70 pt-1">No albums yet</p>
          )}
        </button>
      </div>

      {/* Expandable Album Leaderboard */}
      {expanded && data.albums.length > 0 && (
        <div className="rounded-xl border border-stoneborder bg-paper/75 p-3 space-y-2">
          <div className="flex items-center justify-between text-[11px] font-bold uppercase tracking-wider text-muted px-1">
            <span>Album Ranking (by Clicks / Visits)</span>
            <span className="hidden sm:inline">Visits · Searches · Saves</span>
          </div>
          <div className="space-y-1.5">
            {data.albums.map((album, idx) => {
              const barWidth = Math.max(4, Math.round((album.visits / maxAlbumVisits) * 100));
              return (
                <button
                  key={album.id}
                  type="button"
                  onClick={() => onSelectEvent(album.id)}
                  className="w-full rounded-xl border border-ink/15 bg-surface px-3 py-2 text-left transition hover:border-ink/40 hover:bg-butter/20"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full border border-ink/30 bg-paper font-mono text-[10px] font-extrabold text-ink">
                        {idx + 1}
                      </span>
                      <span className="truncate text-xs font-bold text-ink">
                        {album.emoji ? `${album.emoji} ` : ""}
                        {album.title}
                      </span>
                      <span className="hidden md:inline text-[10.5px] text-muted tabular-nums">
                        ({album.photo_count.toLocaleString()} photos)
                      </span>
                    </div>
                    <div className="flex items-center gap-3 text-[11px] font-bold tabular-nums text-ink shrink-0">
                      <span className="inline-flex items-center gap-1 text-accent">
                        <Eye className="h-3 w-3" />
                        {album.visits.toLocaleString()}
                      </span>
                      <span className="inline-flex items-center gap-1 text-ink/75">
                        <Search className="h-3 w-3" />
                        {album.searches.toLocaleString()}
                      </span>
                      <span className="inline-flex items-center gap-1 text-mint-ink">
                        <Download className="h-3 w-3" />
                        {album.downloads.toLocaleString()}
                      </span>
                    </div>
                  </div>
                  <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-paper">
                    <div
                      className="h-full rounded-full bg-[#3B82F6]"
                      style={{ width: `${album.visits > 0 ? barWidth : 0}%` }}
                    />
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </section>
  );
};
