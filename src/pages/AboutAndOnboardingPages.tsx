import { Link } from "react-router-dom";
import { Camera, MapPin, Mic, Radio, ShieldAlert, AlertTriangle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";

export function AboutPage() {
  return (
    <div className="mx-auto max-w-4xl px-4 py-12 sm:px-6 space-y-10">
      <div className="space-y-3">
        <Badge variant="amber">About Vanrah — The Wrong Coach</Badge>
        <h1 className="font-editorial text-4xl sm:text-5xl">Digital archaeology for ordinary streets.</h1>
        <p className="text-base text-[#B5B8AF] leading-relaxed">
          Vanrah — The Wrong Coach was conceived as an independent, zero-budget web archive where personal
          memories, fictional folklore, confessions, and future letters attach quietly to real
          streets without turning neighborhoods into pin-filled tourist maps.
        </p>
      </div>

      <div className="grid gap-5 md:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Why an Invisible Radar?</CardTitle>
          </CardHeader>
          <CardContent className="text-sm text-[#8E9289] space-y-2 leading-relaxed">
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
          <CardContent className="text-sm text-[#8E9289] space-y-2 leading-relaxed">
            <p>
              Rather than launching empty worldwide, Vanrah — The Wrong Coach starts with a curated Indian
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

      <Card className="border-[#E5A93B]/35 bg-[#121413]">
        <CardHeader>
          <div className="flex items-center gap-2 text-[#E5A93B]">
            <AlertTriangle className="h-4 w-4" />
            <CardTitle className="text-lg">Honest Free-Tier Storage & Availability Notice</CardTitle>
          </div>
        </CardHeader>
        <CardContent className="text-sm text-[#8E9289] space-y-2 leading-relaxed">
          <p>
            Vanrah — The Wrong Coach is engineered to operate at ₹0 using Cloudflare Pages Free and Supabase Free
            (500 MB database, 1 GB file storage). Free-tier projects automatically pause after 7
            days without database traffic and do not carry paid-tier permanence SLAs.
          </p>
          <p className="text-[#EDEAE0]">
            For 1-year and 3-year time capsules, always download and keep your own personal audio
            backup copy from <Link to="/my-capsules" className="text-[#E5A93B] underline">My Created Capsules</Link>.
          </p>
        </CardContent>
      </Card>
    </div>
  );
}

export function OnboardingPage() {
  return (
    <div className="mx-auto max-w-4xl px-4 py-12 sm:px-6 space-y-8">
      <div className="space-y-3">
        <Badge variant="acid">First-Time Explorer Briefing</Badge>
        <h1 className="font-editorial text-4xl">How permissions & launch zones work.</h1>
        <p className="text-sm text-[#B5B8AF] leading-relaxed">
          Vanrah — The Wrong Coach never asks for device permissions silently or tracks you in the background.
          Here is every sensor we may request and why.
        </p>
      </div>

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
            why: "Only requested when scanning a physical Vanrah — The Wrong Coach plaque on the QR page. Manual token entry is always available.",
          },
        ].map((item) => {
          const Icon = item.icon;
          return (
            <Card key={item.title}>
              <CardHeader>
                <Icon className="h-5 w-5 text-[#C85A32] mb-1" />
                <CardTitle className="text-lg">{item.title}</CardTitle>
              </CardHeader>
              <CardContent className="text-xs text-[#8E9289] leading-relaxed">{item.why}</CardContent>
            </Card>
          );
        })}
      </div>

      <Card className="border-[#C85A32]/40">
        <CardHeader>
          <div className="flex items-center gap-2 text-[#F08C67]">
            <ShieldAlert className="h-4 w-4" />
            <CardTitle className="text-lg">Launch Zone & Street Safety Rules</CardTitle>
          </div>
        </CardHeader>
        <CardContent className="text-sm text-[#8E9289] space-y-2 leading-relaxed">
          <p>
            • Live public capsules are concentrated in our initial launch zone. If none are near you
            yet, turn on <strong className="text-[#EDEAE0]">Demo Mode</strong> on the Radar to walk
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
        <Link to="/radar">
          <Button size="lg">
            <Radio className="h-4 w-4" />
            Open Ghost Radar
          </Button>
        </Link>
        <Link to="/register">
          <Button size="lg" variant="outline">
            Create Explorer Account
          </Button>
        </Link>
      </div>
    </div>
  );
}
