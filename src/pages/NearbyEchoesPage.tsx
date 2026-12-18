import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Compass, Filter, Radio } from "lucide-react";
import { ghostApi, type RadarSignal } from "@/lib/api";
import { CAPSULE_CATEGORIES } from "@shared/moderation";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { unlockTypeLabel } from "@/lib/utils";

export function NearbyEchoesPage() {
  const [signals, setSignals] = useState<RadarSignal[]>([]);
  const [categoryFilter, setCategoryFilter] = useState<string>("all");
  const [unlockFilter, setUnlockFilter] = useState<string>("all");
  const [loading, setLoading] = useState(true);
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
        setSignals(res.signals);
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
                setSignals(res.signals);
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
      setError(err instanceof Error ? err.message : "Failed to load nearby echoes");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void scanNearby(true);
  }, []);

  const filtered = signals.filter((s) => {
    if (categoryFilter !== "all" && s.category !== categoryFilter) return false;
    if (unlockFilter !== "all" && s.unlockType !== unlockFilter) return false;
    return true;
  });

  return (
    <div className="mx-auto max-w-5xl px-4 py-10 sm:px-6 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <Badge variant={demoMode ? "amber" : "acid"} className="mb-2">
            {demoMode ? "Demo Zone Coarse Feed" : "Live Coarse Echoes"}
          </Badge>
          <h1 className="font-editorial text-3xl sm:text-4xl">Nearby Echoes</h1>
          <p className="text-xs text-[#8E9289] mt-1">
            Approximate sector &amp; distance bands only. Exact GPS coordinates are hidden to protect
            discovery mystery and prevent triangulation.
          </p>
        </div>

        <div className="flex gap-2">
          <Button size="sm" variant={demoMode ? "amber" : "outline"} onClick={() => void scanNearby(true)}>
            Demo Feed
          </Button>
          <Button size="sm" variant={!demoMode ? "acid" : "outline"} onClick={() => void scanNearby(false)}>
            <Compass className="h-3.5 w-3.5" />
            Use My GPS
          </Button>
        </div>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-3 rounded-lg border border-[#262A27] bg-[#121413] p-3 text-xs">
        <span className="inline-flex items-center gap-1.5 font-mono-tech text-[#8E9289]">
          <Filter className="h-3.5 w-3.5" /> Filter:
        </span>
        <select
          aria-label="Filter by category"
          value={categoryFilter}
          onChange={(e) => setCategoryFilter(e.target.value)}
          className="rounded border border-[#2D322E] bg-[#0A0B0A] px-2.5 py-1.5 text-[#EDEAE0]"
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
          className="rounded border border-[#2D322E] bg-[#0A0B0A] px-2.5 py-1.5 text-[#EDEAE0]"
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
        <div role="alert" className="rounded border border-[#C85A32]/50 bg-[#C85A32]/15 p-3 text-xs text-[#F4B49D]">
          {error}
        </div>
      )}

      {loading ? (
        <p className="text-sm font-mono-tech text-[#8E9289]">Scanning sector frequencies...</p>
      ) : filtered.length === 0 ? (
        <Card>
          <CardContent className="py-10 text-center text-sm text-[#8E9289]">
            No echoes matched those filters. Try clearing filters or opening the live Ghost Radar.
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {filtered.map((item) => (
            <Card key={item.id}>
              <CardHeader>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <Badge variant={item.withinDiscoveryRange ? "acid" : "rust"}>
                    Sector {item.coarseSector.label} · ~{item.approxMeters}m
                  </Badge>
                  <Badge variant="muted">{item.category}</Badge>
                </div>
                <CardTitle className="pt-2">{item.title}</CardTitle>
              </CardHeader>
              <CardContent className="space-y-3 text-xs text-[#8E9289]">
                <p>Rule: {unlockTypeLabel(item.unlockType, item.weatherCondition)}</p>
                {item.hintPreview && (
                  <p className="italic font-editorial text-sm text-[#EDEAE0]">“{item.hintPreview}”</p>
                )}
                <div className="flex items-center justify-between pt-2">
                  <Link to="/radar" className="inline-flex items-center gap-1 text-[#E5A93B] hover:underline">
                    <Radio className="h-3.5 w-3.5" />
                    Track on Radar
                  </Link>
                  {item.withinDiscoveryRange ? (
                    <Link to={`/discover/${item.id}`}>
                      <Button size="sm" variant="acid">Reveal</Button>
                    </Link>
                  ) : (
                    <Link to={`/countdown/${item.id}`} className="text-[#8E9289] hover:text-[#EDEAE0]">
                      Seal Details →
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
