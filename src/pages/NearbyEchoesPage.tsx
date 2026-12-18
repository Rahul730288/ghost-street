import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Compass, Filter, Radio } from "lucide-react";
import { ghostApi } from "@/lib/api";
import { useWorld } from "@/context/WorldContext";
import { CAPSULE_CATEGORIES } from "@shared/moderation";
import { RadioFrequencyDial } from "@/components/RadioFrequencyDial";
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
        if (res.signals?.length) {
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
                if (res.signals) setRawSignals(res.signals);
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
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 rounded-xl border border-white/12 bg-[#06080d]/78 backdrop-blur-xl p-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold uppercase tracking-tight">
            NEARBY ECHOES // {demoMode ? "DEMO" : "LIVE"}
          </h1>
          <p className="text-xs font-mono-tech text-[#7a889b] mt-0.5">
            COARSE SECTOR &amp; MHz BANDS · NO EXACT COORDINATES EXPOSED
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

      <RadioFrequencyDial />

      <div className="flex flex-wrap items-center gap-3 rounded-xl border border-white/12 bg-[#06080d]/75 backdrop-blur-xl p-3 text-xs font-mono-tech">
        <span className="inline-flex items-center gap-1.5 text-[#3de8ff]">
          <Filter className="h-3.5 w-3.5" /> FILTER:
        </span>
        <select
          aria-label="Filter by category"
          value={categoryFilter}
          onChange={(e) => setCategoryFilter(e.target.value)}
          className="rounded border border-white/15 bg-[#0b0f17] px-2.5 py-1.5 text-[#edf2f7]"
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
          className="rounded border border-white/15 bg-[#0b0f17] px-2.5 py-1.5 text-[#edf2f7]"
        >
          <option value="all">All unlock rules</option>
          <option value="always">Open on Discovery</option>
          <option value="weather">Weather-Locked</option>
          <option value="time_window">Night Window (01:00–03:00)</option>
          <option value="one_year">1-Year Time Capsule</option>
          <option value="three_year">3-Year Time Capsule</option>
          <option value="custom_date">Custom Future Date</option>
        </select>
      </div>

      {error && (
        <div role="alert" className="rounded-lg border border-[#ff9a3c]/50 bg-[#06080d]/85 p-3 text-xs text-[#ff9a3c]">
          {error}
        </div>
      )}

      {loading ? (
        <p className="text-xs font-mono-tech text-[#3de8ff]">TUNING SECTOR FREQUENCIES...</p>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {filtered.map((item) => (
            <Card key={item.id}>
              <CardHeader className="pb-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <Badge variant={item.withinDiscoveryRange ? "acid" : "amber"}>
                    {item.coarseSector.label} · ~{item.approxMeters}m · {item.frequencyMhz.toFixed(1)} MHz
                  </Badge>
                  <Badge variant="muted">{item.category}</Badge>
                </div>
                <CardTitle className="pt-2">{item.title}</CardTitle>
              </CardHeader>
              <CardContent className="space-y-3 text-xs text-[#7a889b]">
                <p>{unlockTypeLabel(item.unlockType, item.weatherCondition)}</p>
                {item.hintPreview && (
                  <p className="font-mono-tech text-[#edf2f7]">“{item.hintPreview}”</p>
                )}
                <div className="flex items-center justify-between pt-2">
                  <Link
                    to="/radar"
                    onClick={() => setSelectedSignalId(item.id)}
                    className="inline-flex items-center gap-1 text-[#3de8ff] hover:underline font-mono-tech"
                  >
                    <Radio className="h-3.5 w-3.5" />
                    TRACK IN 3D
                  </Link>
                  {item.withinDiscoveryRange ? (
                    <Link to={`/discover/${item.id}`}>
                      <Button size="sm" variant="acid">OPEN TAPE</Button>
                    </Link>
                  ) : (
                    <Link to={`/countdown/${item.id}`} className="text-[#edf2f7] hover:text-[#3de8ff] font-mono-tech">
                      SEAL STATUS →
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
