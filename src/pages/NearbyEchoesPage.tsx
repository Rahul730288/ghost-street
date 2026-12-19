import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Compass, Filter, Radio } from "lucide-react";
import { ghostApi } from "@/lib/api";
import { useWorld } from "@/context/WorldContext";
import { CAPSULE_CATEGORIES } from "@shared/moderation";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { unlockTypeLabel } from "@/lib/utils";

export function NearbyEchoesPage() {
  const { signals, setRawSignals, setUsingLocalFallback, setSelectedSignalId } = useWorld();
  const [categoryFilter, setCategoryFilter] = useState<string>("all");
  const [unlockFilter, setUnlockFilter] = useState<string>("all");
  const [loading, setLoading] = useState(false);
  const [demoMode, setDemoMode] = useState(true);
  const [error, setError] = useState<string | null>(null);

  async function scanNearby(useDemo: boolean) {
    setLoading(true);
    setError(null);
    setDemoMode(useDemo);
    try {
      if (useDemo) {
        const res = await ghostApi.radarScan({
          latitude: 12.9763,
          longitude: 77.5929,
          accuracyMeters: 15,
          demoMode: true,
        });
        if (Array.isArray(res.signals)) {
          setRawSignals(res.signals);
          setUsingLocalFallback(false);
        }
      } else {
        if (!navigator.geolocation) {
          throw new Error("Geolocation unsupported in this browser.");
        }
        await new Promise<void>((resolve, reject) => {
          navigator.geolocation.getCurrentPosition(
            async (pos) => {
              try {
                const res = await ghostApi.radarScan({
                  latitude: pos.coords.latitude,
                  longitude: pos.coords.longitude,
                  accuracyMeters: pos.coords.accuracy,
                  demoMode: false,
                });
                if (Array.isArray(res.signals)) {
                  setRawSignals(res.signals);
                  setUsingLocalFallback(false);
                }
                resolve();
              } catch (e) {
                reject(e);
              }
            },
            (geoErr) => reject(new Error(geoErr.message || "Location permission denied")),
            { enableHighAccuracy: true, timeout: 10000 }
          );
        });
      }
    } catch (err) {
      setUsingLocalFallback(true);
      if (!useDemo) setError(err instanceof Error ? err.message : "Failed to scan GPS");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void scanNearby(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const filtered = signals.filter((s) => {
    if (categoryFilter !== "all" && s.category !== categoryFilter) return false;
    if (unlockFilter !== "all" && s.unlockType !== unlockFilter) return false;
    return true;
  });

  return (
    <div className="mx-auto max-w-5xl px-4 py-6 sm:px-6 space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 rounded-3xl vanrah-card p-5">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight text-[var(--ink-primary)]">
            Nearby Vems · {demoMode ? "Demo" : "Live"}
          </h1>
          <p className="text-xs text-[var(--ink-secondary)] mt-0.5">
            Coarse sector &amp; MHz bands · Exact spot stays hidden
          </p>
        </div>

        <div className="flex gap-2">
          <Button size="sm" variant={demoMode ? "default" : "outline"} onClick={() => void scanNearby(true)}>
            Demo Feed
          </Button>
          <Button size="sm" variant={!demoMode ? "default" : "outline"} onClick={() => void scanNearby(false)}>
            <Compass className="h-3.5 w-3.5" />
            Use My GPS
          </Button>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-3 rounded-2xl vanrah-card p-3.5 text-xs">
        <span className="inline-flex items-center gap-1.5 font-semibold text-[#16A357]">
          <Filter className="h-3.5 w-3.5" /> Filter:
        </span>
        <select
          aria-label="Filter by category"
          value={categoryFilter}
          onChange={(e) => setCategoryFilter(e.target.value)}
          className="rounded-xl border border-[var(--border-soft)] bg-[var(--bg-surface-solid)] px-3 py-1.5 text-[var(--ink-primary)]"
        >
          <option value="all">All categories</option>
          {CAPSULE_CATEGORIES.map((c) => (
            <option key={c.id} value={c.id}>{c.label}</option>
          ))}
        </select>
        <select
          aria-label="Filter by unlock rule"
          value={unlockFilter}
          onChange={(e) => setUnlockFilter(e.target.value)}
          className="rounded-xl border border-[var(--border-soft)] bg-[var(--bg-surface-solid)] px-3 py-1.5 text-[var(--ink-primary)]"
        >
          <option value="all">All unlock rules</option>
          <option value="always">Open on Discovery</option>
          <option value="weather">Live Sky Sealed</option>
          <option value="time_window">Daily Custom Hours</option>
          <option value="one_year">1-Year Vault</option>
          <option value="three_year">3-Year Vault</option>
          <option value="custom_date">Custom Future Date</option>
        </select>
      </div>

      {error && (
        <div role="alert" className="rounded-2xl border border-red-500/35 bg-red-500/10 p-3 text-xs text-red-600">
          {error}
        </div>
      )}

      {loading ? (
        <p className="text-xs font-semibold text-[#16A357]">Scanning nearby frequencies...</p>
      ) : filtered.length === 0 ? (
        <div className="rounded-3xl vanrah-card p-6 text-center space-y-3">
          <p className="text-sm font-semibold text-[var(--ink-primary)]">
            {!demoMode && signals.length === 0
              ? "No real vems found around your current street yet."
              : "No vems match your current filters."}
          </p>
          <p className="text-xs text-[var(--ink-secondary)]">
            {!demoMode && signals.length === 0
              ? "Leave the first approved voice drop near this spot or switch back to Demo Feed to explore sample vems."
              : "Reset your category or unlock-rule filter to see nearby vems again."}
          </p>
          <div className="flex flex-wrap justify-center gap-2 pt-1">
            {!demoMode && signals.length === 0 ? (
              <>
                <Link to="/create">
                  <Button size="sm">Drop the First Vem</Button>
                </Link>
                <Button size="sm" variant="outline" onClick={() => void scanNearby(true)}>
                  Switch to Demo Feed
                </Button>
              </>
            ) : (
              <Button
                size="sm"
                variant="outline"
                onClick={() => {
                  setCategoryFilter("all");
                  setUnlockFilter("all");
                }}
              >
                Reset Filters
              </Button>
            )}
          </div>
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {filtered.map((item) => (
            <Card key={item.id}>
              <CardHeader className="pb-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <Badge variant={item.withinDiscoveryRange ? "acid" : "amber"}>
                    {item.coarseSector.label} · ~{item.approxMeters}m
                  </Badge>
                  <Badge variant="muted">{item.category}</Badge>
                </div>
                <CardTitle className="pt-2">{item.title}</CardTitle>
              </CardHeader>
              <CardContent className="space-y-3 text-xs text-[var(--ink-secondary)]">
                <p>{unlockTypeLabel(item.unlockType, item.weatherCondition)}</p>
                {item.hintPreview && (
                  <p className="rounded-xl bg-[var(--bg-subtle)] p-2.5 italic text-[var(--ink-primary)]">
                    “{item.hintPreview}”
                  </p>
                )}
                <div className="flex items-center justify-between pt-1">
                  <Link
                    to="/radar"
                    onClick={() => setSelectedSignalId(item.id)}
                    className="inline-flex items-center gap-1.5 font-semibold text-[#16A357] hover:underline"
                  >
                    <Radio className="h-3.5 w-3.5" />
                    Inspect Signal
                  </Link>
                  {item.withinDiscoveryRange ? (
                    <Link to={`/discover/${item.id}`}>
                      <Button size="sm" variant="acid">Open Vem</Button>
                    </Link>
                  ) : (
                    <Link to={`/countdown/${item.id}`} className="font-semibold text-[var(--ink-primary)] hover:text-[#16A357]">
                      Seal Status →
                    </Link>
                  )}
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
