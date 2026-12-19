import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Flag, MessageSquareQuote, PlusCircle } from "lucide-react";
import { ghostApi, type RadarSignal } from "@/lib/api";
import { useAuth } from "@/context/AuthContext";
import { ShareCardGenerator } from "@/components/ShareCardGenerator";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input, Textarea } from "@/components/ui/input";

export function CommunityHintsPage() {
  const { user } = useAuth();
  const [hints, setHints] = useState<
    Array<{
      id: string;
      capsuleId: string;
      hintText: string;
      capsuleTitle: string;
      capsuleCategory: string;
      locationLabelCoarse: string;
      isDemo: boolean;
      createdAt: string;
    }>
  >([]);
  const [capsuleId, setCapsuleId] = useState("");
  const [hintText, setHintText] = useState("");
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    void ghostApi
      .getHints()
      .then((res) => setHints(res.hints))
      .catch(() => {});
  }, []);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setFeedback(null);
    try {
      const res = await ghostApi.submitHint(capsuleId.trim(), hintText.trim());
      setHintText("");
      setFeedback(res.message);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not submit hint");
    }
  }

  return (
    <div className="mx-auto max-w-5xl px-4 py-10 sm:px-6 space-y-8">
      <div className="space-y-2">
        <Badge variant="amber">Moderated Clues</Badge>
        <h1 className="font-editorial text-4xl">Community Hints</h1>
        <p className="text-sm text-[var(--ink-secondary)]">
          Atmospheric clues left by explorers—never private addresses or restricted locations. All
          new clues are held for moderation review before appearing here.
        </p>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        {hints.map((h) => (
          <Card key={h.id}>
            <CardHeader className="pb-2">
              <div className="flex items-center justify-between gap-2">
                <Badge variant={h.isDemo ? "amber" : "acid"}>
                  {h.isDemo ? "Demo Echo" : "Street Clue"}
                </Badge>
                <Link
                  to={`/report/${h.capsuleId}`}
                  className="text-xs text-[var(--ink-secondary)] hover:text-[var(--accent-coral)] inline-flex items-center gap-1"
                >
                  <Flag className="h-3 w-3" /> Report
                </Link>
              </div>
              <CardTitle className="text-lg pt-2">{h.capsuleTitle}</CardTitle>
              <CardDescription>{h.locationLabelCoarse}</CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              <p className="font-editorial italic text-base text-[var(--ink-primary)]">“{h.hintText}”</p>
              <Link
                to={`/discover/${h.capsuleId}`}
                className="inline-flex items-center gap-1 text-xs text-[#16A357] hover:underline"
              >
                <MessageSquareQuote className="h-3.5 w-3.5" />
                Inspect Capsule →
              </Link>
            </CardContent>
          </Card>
        ))}
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Leave a New Clue</CardTitle>
          <CardDescription>
            Submitted clues enter pending moderation to block spam and personal information leaks.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {!user ? (
            <Link to="/login" className="text-sm text-[#16A357] underline">
              Sign in to leave a clue →
            </Link>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-3">
              <div className="space-y-1">
                <label htmlFor="hint-cap-id" className="text-xs font-mono-tech text-[var(--ink-secondary)]">
                  Capsule ID
                </label>
                <Input
                  id="hint-cap-id"
                  required
                  value={capsuleId}
                  onChange={(e) => setCapsuleId(e.target.value)}
                  placeholder="e.g. demo-cap-bench-memory"
                />
              </div>
              <div className="space-y-1">
                <label htmlFor="hint-body" className="text-xs font-mono-tech text-[var(--ink-secondary)]">
                  Clue Text (4–180 characters)
                </label>
                <Textarea
                  id="hint-body"
                  required
                  minLength={4}
                  maxLength={180}
                  value={hintText}
                  onChange={(e) => setHintText(e.target.value)}
                  placeholder="The old bench remembers something."
                />
              </div>
              {error && <p className="text-xs text-[var(--accent-coral)]">{error}</p>}
              {feedback && <p className="text-xs text-[#16A357]">{feedback}</p>}
              <Button type="submit">
                <PlusCircle className="h-4 w-4" />
                Submit Clue for Review
              </Button>
            </form>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

export function GhostRadarSharingPage() {
  const [signals, setSignals] = useState<RadarSignal[]>([]);
  const [demoMode, setDemoMode] = useState(true);

  useEffect(() => {
    void ghostApi
      .radarScan({ latitude: 12.9763, longitude: 77.5929, accuracyMeters: 15, demoMode: true })
      .then((res) => setSignals(res.signals))
      .catch(() => {});
  }, []);

  function scanLiveForShare() {
    if (!navigator.geolocation) return;
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const res = await ghostApi.radarScan({
          latitude: pos.coords.latitude,
          longitude: pos.coords.longitude,
          accuracyMeters: pos.coords.accuracy,
          demoMode: false,
        });
        setDemoMode(false);
        setSignals(res.signals);
      },
      () => {}
    );
  }

  return (
    <div className="mx-auto max-w-3xl px-4 py-10 sm:px-6 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <Badge variant="rust" className="mb-2">Shareable Mystery Card</Badge>
          <h1 className="font-editorial text-4xl">Ghost Radar Sharing</h1>
          <p className="text-xs text-[var(--ink-secondary)] mt-1">
            Invite friends to explore without exposing coordinates, emails, or private details.
          </p>
        </div>
        <Button type="button" size="sm" variant="outline" onClick={scanLiveForShare}>
          Use My Live Area Count
        </Button>
      </div>

      <ShareCardGenerator
        signals={signals}
        zoneLabel={demoMode ? "Cubbon Demo Sector" : "Near Your Street"}
      />
    </div>
  );
}
