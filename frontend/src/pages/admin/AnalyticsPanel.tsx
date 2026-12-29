import React, { useCallback, useEffect, useState } from "react";
import { BarChart3, Camera, Download, Eye, Loader2, RefreshCw, Search, Smartphone, Trash2, Users } from "lucide-react";
import { toast } from "sonner";
import { adminClearSearchSelfies, adminGetEventAnalytics, type EventAnalytics } from "../../api";
import { Button } from "../../components/ui/button";

interface AnalyticsPanelProps {
  eventId: number;
}

export const AnalyticsPanel: React.FC<AnalyticsPanelProps> = ({ eventId }) => {
  const [data, setData] = useState<EventAnalytics | null>(null);
  const [loading, setLoading] = useState(true);
  const [clearingSelfies, setClearingSelfies] = useState(false);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const res = await adminGetEventAnalytics(eventId, 14);
      setData(res);
    } catch (err: any) {
      setError(err.message || "Could not load analytics.");
    } finally {
      setLoading(false);
    }
  }, [eventId]);

  useEffect(() => {
    void load();
  }, [load]);

  const handleClearSelfies = async () => {
    setClearingSelfies(true);
    try {
      const res = await adminClearSearchSelfies(eventId);
      toast.success(`Cleared ${res.deleted} logged selfi${res.deleted === 1 ? "e" : "es"}.`);
      await load();
    } catch (err: any) {
      toast.error(err.message || "Could not clear logged selfies.");
    } finally {
      setClearingSelfies(false);
    }
  };

  if (loading && !data) {
    return (
      <div className="brutal-bento flex items-center justify-center gap-2 py-10 text-sm font-bold text-ink">
        <Loader2 className="h-4 w-4 animate-spin" />
        <span>Loading analytics...</span>
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="brutal-bento p-5 text-center space-y-3">
        <p className="text-xs font-semibold text-danger">{error || "No analytics available."}</p>
        <Button type="button" variant="outline" size="sm" onClick={() => void load()}>
          <RefreshCw className="h-3.5 w-3.5" />
          Retry
        </Button>
      </div>
    );
  }

  const maxDailyVisits = Math.max(
    1,
    ...data.daily_series.map((d) => Math.max(d.visits, d.searches, d.downloads))
  );
  const totalDevices =
    data.device_breakdown.mobile +
    data.device_breakdown.tablet +
    data.device_breakdown.desktop +
    data.device_breakdown.unknown;
  const pct = (n: number) => (totalDevices > 0 ? Math.round((n / totalDevices) * 100) : 0);

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <BarChart3 className="h-4 w-4 text-ink" />
          <h2 className="font-display text-sm font-bold uppercase tracking-wider text-ink">
            Event Analytics (Last {data.days} Days)
          </h2>
        </div>
        <Button type="button" variant="outline" size="sm" onClick={() => void load()} disabled={loading}>
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
          Refresh
        </Button>
      </div>

      {/* 4 Pastel KPI Bento Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
        <div className="rounded-xl border-[1.5px] border-ink bg-lavender p-3.5 shadow-brutal-xs space-y-1">
          <div className="flex items-center gap-1.5 text-[11px] font-bold text-ink/75">
            <Eye className="h-3.5 w-3.5" />
            Visits
          </div>
          <p className="font-display text-2xl font-bold tabular-nums text-ink">
            {data.total_visits.toLocaleString()}
          </p>
        </div>

        <div className="rounded-xl border-[1.5px] border-ink bg-mint p-3.5 shadow-brutal-xs space-y-1">
          <div className="flex items-center gap-1.5 text-[11px] font-bold text-mint-ink">
            <Users className="h-3.5 w-3.5" />
            Unique Visitors
          </div>
          <p className="font-display text-2xl font-bold tabular-nums text-ink">
            {data.unique_visitors.toLocaleString()}
          </p>
        </div>

        <div className="rounded-xl border-[1.5px] border-ink bg-butter p-3.5 shadow-brutal-xs space-y-1">
          <div className="flex items-center gap-1.5 text-[11px] font-bold text-ink/75">
            <Search className="h-3.5 w-3.5" />
            Selfie Searches
          </div>
          <p className="font-display text-2xl font-bold tabular-nums text-ink">
            {data.total_searches.toLocaleString()}
          </p>
        </div>

        <div className="rounded-xl border-[1.5px] border-ink bg-peach p-3.5 shadow-brutal-xs space-y-1">
          <div className="flex items-center gap-1.5 text-[11px] font-bold text-ink/75">
            <Download className="h-3.5 w-3.5" />
            Saves / DLs
          </div>
          <p className="font-display text-2xl font-bold tabular-nums text-ink">
            {data.total_downloads.toLocaleString()}
          </p>
        </div>
      </div>

      {/* Download Breakdown Pills */}
      <div className="brutal-bento p-3 flex flex-wrap items-center gap-2 text-xs font-semibold text-ink">
        <span className="text-muted">Breakdown:</span>
        <span className="rounded-full border border-ink bg-butter px-2.5 py-0.5 tabular-nums">
          Gallery Saves: {data.gallery_saves}
        </span>
        <span className="rounded-full border border-ink bg-lavender px-2.5 py-0.5 tabular-nums">
          Full-Res: {data.full_res_downloads}
        </span>
        <span className="rounded-full border border-ink bg-mint px-2.5 py-0.5 tabular-nums">
          ZIPs: {data.zip_downloads}
        </span>
        <span className="rounded-full border border-ink bg-surface px-2.5 py-0.5 tabular-nums">
          Open Original: {data.open_originals}
        </span>
      </div>

      {/* 14-Day Activity Chart */}
      <div className="brutal-bento p-4 space-y-3">
        <div className="flex items-center justify-between text-xs font-bold text-ink">
          <span>Daily Activity</span>
          <div className="flex items-center gap-3 text-[11px] font-semibold">
            <span className="inline-flex items-center gap-1">
              <span className="h-2.5 w-2.5 rounded-sm border border-ink bg-lavender" />
              Visits
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="h-2.5 w-2.5 rounded-sm border border-ink bg-butter" />
              Searches
            </span>
          </div>
        </div>
        <div className="grid grid-cols-14 gap-1 items-end h-28 pt-2" style={{ gridTemplateColumns: `repeat(${data.daily_series.length}, minmax(0, 1fr))` }}>
          {data.daily_series.map((day) => {
            const visitH = day.visits > 0 ? Math.max(10, Math.round((day.visits / maxDailyVisits) * 100)) : 0;
            const searchH = day.searches > 0 ? Math.max(10, Math.round((day.searches / maxDailyVisits) * 100)) : 0;
            const label = day.date.slice(5);
            return (
              <div key={day.date} className="flex flex-col items-center gap-1 h-full justify-end">
                <div className="flex items-end justify-center gap-0.5 w-full flex-1">
                  {visitH > 0 && (
                    <div
                      title={`${day.date}: ${day.visits} visits`}
                      style={{ height: `${visitH}%` }}
                      className="w-2 rounded-t-sm border border-ink bg-lavender"
                    />
                  )}
                  {searchH > 0 && (
                    <div
                      title={`${day.date}: ${day.searches} searches`}
                      style={{ height: `${searchH}%` }}
                      className="w-2 rounded-t-sm border border-ink bg-butter"
                    />
                  )}
                  {visitH === 0 && searchH === 0 && (
                    <div className="w-2 h-[2px] rounded bg-ink/20" />
                  )}
                </div>
                <span className="text-[9px] font-semibold text-muted tabular-nums leading-none">
                  {label.slice(3)}
                </span>
              </div>
            );
          })}
        </div>
      </div>

      {/* Device Split */}
      <div className="brutal-bento p-4 space-y-2.5">
        <div className="flex items-center justify-between text-xs font-bold text-ink">
          <span className="inline-flex items-center gap-1.5">
            <Smartphone className="h-3.5 w-3.5" />
            Device Split
          </span>
          <span className="text-[11px] font-semibold text-muted tabular-nums">
            {totalDevices} hits
          </span>
        </div>
        {totalDevices === 0 ? (
          <p className="text-xs text-muted">No visits recorded yet.</p>
        ) : (
          <>
            <div className="flex h-4 w-full overflow-hidden rounded-full border-[1.25px] border-ink bg-surface">
              {pct(data.device_breakdown.mobile) > 0 && (
                <div
                  style={{ width: `${pct(data.device_breakdown.mobile)}%` }}
                  className="bg-butter border-r border-ink last:border-r-0"
                  title={`Mobile: ${data.device_breakdown.mobile}`}
                />
              )}
              {pct(data.device_breakdown.tablet) > 0 && (
                <div
                  style={{ width: `${pct(data.device_breakdown.tablet)}%` }}
                  className="bg-mint border-r border-ink last:border-r-0"
                  title={`Tablet: ${data.device_breakdown.tablet}`}
                />
              )}
              {pct(data.device_breakdown.desktop) > 0 && (
                <div
                  style={{ width: `${pct(data.device_breakdown.desktop)}%` }}
                  className="bg-lavender border-r border-ink last:border-r-0"
                  title={`Desktop: ${data.device_breakdown.desktop}`}
                />
              )}
            </div>
            <div className="flex flex-wrap gap-3 text-[11px] font-semibold text-ink">
              <span>Mobile: {pct(data.device_breakdown.mobile)}%</span>
              <span>Tablet: {pct(data.device_breakdown.tablet)}%</span>
              <span>Desktop: {pct(data.device_breakdown.desktop)}%</span>
            </div>
          </>
        )}
      </div>

      {/* Top Downloaded Photos */}
      {data.top_photos.length > 0 && (
        <div className="brutal-bento p-4 space-y-2.5">
          <h3 className="font-display text-xs font-bold uppercase tracking-wider text-ink">
            Top Saved &amp; Opened Photos
          </h3>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            {data.top_photos.map((photo) => (
              <div
                key={photo.photo_id}
                className="flex items-center gap-2 rounded-xl border border-ink bg-surface p-1.5"
              >
                <img
                  src={photo.thumbnail_url}
                  alt={photo.filename}
                  className="h-10 w-10 rounded-lg border border-ink object-cover shrink-0"
                />
                <div className="min-w-0">
                  <p className="truncate text-[11px] font-bold text-ink">{photo.filename}</p>
                  <p className="text-[10px] font-semibold text-muted tabular-nums">
                    {photo.count} action{photo.count === 1 ? "" : "s"}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Disclosed Search Selfie Log (Admin Only) */}
      <div className="brutal-bento p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Camera className="h-4 w-4 text-ink" />
            <h3 className="font-display text-xs font-bold uppercase tracking-wider text-ink">
              Search Selfie Log ({data.saved_selfies_count})
            </h3>
          </div>
          {data.saved_selfies_count > 0 && (
            <Button
              type="button"
              variant="destructive-outline"
              size="sm"
              disabled={clearingSelfies}
              onClick={() => void handleClearSelfies()}
            >
              {clearingSelfies ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Trash2 className="h-3.5 w-3.5" />
              )}
              Clear Logged Selfies
            </Button>
          )}
        </div>

        {data.recent_selfies.length === 0 ? (
          <p className="text-xs text-muted">No logged search selfies yet.</p>
        ) : (
          <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
            {data.recent_selfies.map((s) => (
              <div
                key={s.id}
                className="overflow-hidden rounded-xl border-[1.25px] border-ink bg-surface"
              >
                <img
                  src={s.image_url}
                  alt={`Search selfie ${s.id}`}
                  loading="lazy"
                  className="aspect-square w-full object-cover object-[50%_20%]"
                />
                <div className="border-t border-ink bg-paper px-1.5 py-1 text-[10px] font-semibold text-ink tabular-nums leading-tight">
                  <div className="flex items-center justify-between gap-1">
                    <span>{s.match_count} match{s.match_count === 1 ? "" : "es"}</span>
                    <span className="text-muted">{s.threshold.toFixed(2)}</span>
                  </div>
                  <div className="truncate text-[9px] text-muted">
                    {s.created_at.slice(5, 16).replace("T", " ")}
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
