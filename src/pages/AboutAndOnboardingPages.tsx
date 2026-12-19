import { Link } from "react-router-dom";
import { Camera, MapPin, Mic, Plus, Radio, ShieldAlert, AlertTriangle } from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { SensorPermissionControls } from "@/components/SensorPermissionControls";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";

export function AboutPage() {
  return (
    <div className="mx-auto max-w-4xl px-4 py-12 sm:px-6 space-y-10">
      <div className="space-y-3">
        <Badge variant="amber">About Vanrah</Badge>
        <h1 className="font-display text-4xl sm:text-5xl font-extrabold tracking-tight">Hide a vem. Let someone find it.</h1>
        <p className="text-base text-[var(--ink-secondary)] leading-relaxed">
          Vanrah turns ordinary streets, benches, and corners into hidden audio notes called vems — sealed
          by real local weather, custom daily hours, or your exact countdown from minutes to years.
        </p>
      </div>

      <div className="grid gap-5 md:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Why an Invisible Radar?</CardTitle>
          </CardHeader>
          <CardContent className="text-sm text-[var(--ink-secondary)] space-y-2 leading-relaxed">
            <p>
              Traditional pin maps turn discovery into clicking dots on a screen. Our radar provides
              only coarse compass sector and distance warmth until you step within 25 metres.
            </p>
            <p>
              Exact coordinates are retained in a restricted server table and never serialized to
              public clients.
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Curated Launch Zone Strategy</CardTitle>
          </CardHeader>
          <CardContent className="text-sm text-[var(--ink-secondary)] space-y-2 leading-relaxed">
            <p>
              Rather than launching empty worldwide, Vanrah starts with a curated Indian
              pedestrian launch zone alongside a clearly labelled Demo Mode simulation field so
              first-time explorers can immediately test every mechanic.
            </p>
            <p>
              Unmoderated public submissions never go live automatically—every audio clip passes
              through private storage and moderator sign-off.
            </p>
          </CardContent>
        </Card>
      </div>

      <Card className="border-[#16A357]/35 bg-[var(--bg-subtle)]">
        <CardHeader>
          <div className="flex items-center gap-2 text-[#16A357]">
            <AlertTriangle className="h-4 w-4" />
            <CardTitle className="text-lg">Honest Free-Tier Storage & Availability Notice</CardTitle>
          </div>
        </CardHeader>
        <CardContent className="text-sm text-[var(--ink-secondary)] space-y-2 leading-relaxed">
          <p>
            Vanrah is built to run at ₹0 using Cloudflare Pages Free and Supabase Free
            (500 MB database, 1 GB file storage). Free-tier projects automatically pause after 7
            days without database traffic and do not carry paid-tier permanence SLAs.
          </p>
          <p className="text-[var(--ink-primary)] font-medium">
            For long countdown capsules, always download and keep your own personal audio backup copy from{" "}
            <Link to="/my-capsules" className="text-[var(--accent-coral)] underline">My Voice Drops</Link>.
          </p>
        </CardContent>
      </Card>
    </div>
  );
}

export function OnboardingPage() {
  const { user } = useAuth();
  return (
    <div className="mx-auto max-w-4xl px-4 py-12 sm:px-6 space-y-8">
      <div className="space-y-3">
        <Badge variant="acid">First-Time Explorer Briefing</Badge>
        <h1 className="font-editorial text-4xl">Enable Location &amp; Mic for Vanrah.</h1>
        <p className="text-sm text-[var(--ink-secondary)] leading-relaxed">
          Vanrah never asks for device permissions silently or tracks you in the background.
          Enable Location &amp; Microphone once below so you can drop voice notes at your spot right away.
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-xl">Quick Sensor Setup (Required Before Dropping Voice Notes)</CardTitle>
          <CardDescription>
            Tap Allow on each sensor below when prompted by your browser, or skip and allow later when you open Radar or Record.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <SensorPermissionControls />
        </CardContent>
      </Card>

      <div className="grid gap-4 sm:grid-cols-3">
        {[
          {
            icon: MapPin,
            title: "Location (Geolocation)",
            why: "Only requested when you actively press Scan on the Radar or select a safe public spot for a new capsule. Stops immediately when you leave the Radar page.",
          },
          {
            icon: Mic,
            title: "Microphone",
            why: "Only requested when you click Start Recording in the Audio Studio. You can always upload an existing audio file instead.",
          },
          {
            icon: Camera,
            title: "Camera (QR Scanner)",
            why: "Only requested when scanning a physical Vanrah tag on the Scan page. Manual entry is always available.",
          },
        ].map((item) => {
          const Icon = item.icon;
          return (
            <Card key={item.title}>
              <CardHeader>
                <Icon className="h-5 w-5 text-[var(--accent-coral)] mb-1" />
                <CardTitle className="text-lg">{item.title}</CardTitle>
              </CardHeader>
              <CardContent className="text-xs text-[var(--ink-secondary)] leading-relaxed">{item.why}</CardContent>
            </Card>
          );
        })}
      </div>

      <Card className="border-[var(--accent-coral)]/40">
        <CardHeader>
          <div className="flex items-center gap-2 text-[var(--accent-coral)]">
            <ShieldAlert className="h-4 w-4" />
            <CardTitle className="text-lg">Launch Zone & Street Safety Rules</CardTitle>
          </div>
        </CardHeader>
        <CardContent className="text-sm text-[var(--ink-secondary)] space-y-2 leading-relaxed">
          <p>
            • Live public capsules are concentrated in our initial launch zone. If none are near you
            yet, turn on <strong className="text-[var(--ink-primary)]">Demo Mode</strong> on the Radar to walk
            around clearly labelled fictional echoes.
          </p>
          <p>
            • Never trespass, enter restricted yards, or stand in traffic while watching the radar.
            For 01:00–03:00 AM night-window capsules, discover the spot during safe daylight and
            listen from home during the window.
          </p>
        </CardContent>
      </Card>

      <div className="flex flex-wrap gap-3">
        <Link to="/create">
          <Button size="lg">
            <Plus className="h-4 w-4" />
            Drop Your First Vem
          </Button>
        </Link>
        <Link to="/radar">
          <Button size="lg" variant="outline">
            <Radio className="h-4 w-4" />
            Open Explore Radar
          </Button>
        </Link>
        {!user && (
          <Link to="/register">
            <Button size="lg" variant="outline">
              Create Explorer Account
            </Button>
          </Link>
        )}
      </div>
    </div>
  );
}
