import React, { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Download, Lock, Shield, Trash2, User, CheckCircle2 } from "lucide-react";
import { toast } from "sonner";
import { ghostApi, type CapsuleDetail } from "@/lib/api";
import { useAuth } from "@/context/AuthContext";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input, Textarea } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { unlockTypeLabel } from "@/lib/utils";

export function UserProfilePage() {
  const { user, setUser } = useAuth();
  const [displayName, setDisplayName] = useState(user?.displayName || "");
  const [savedMsg, setSavedMsg] = useState<string | null>(null);

  useEffect(() => {
    if (user) setDisplayName(user.displayName);
  }, [user]);

  if (!user) {
    return (
      <div className="mx-auto max-w-xl px-4 py-14 text-center space-y-4">
        <h1 className="font-editorial text-3xl text-[var(--ink-primary)]">Explorer Profile</h1>
        <p className="text-sm text-[var(--ink-secondary)]">Sign in to manage your capsules, discoveries, and privacy settings.</p>
        <Link to="/login"><Button>Log In</Button></Link>
      </div>
    );
  }

  async function saveDisplayName(e: React.FormEvent) {
    e.preventDefault();
    const updated = await ghostApi.updateProfile({ displayName });
    setUser(updated);
    setSavedMsg("Profile updated.");
  }

  return (
    <div className="mx-auto max-w-4xl px-4 py-10 sm:px-6 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1">
          <Badge variant="acid">Role: {user.role}</Badge>
          <h1 className="font-editorial text-4xl">{user.displayName}</h1>
          <p className="text-xs font-mono-tech text-[var(--ink-secondary)]">
            Account status: {user.accountStatus} · Joined {new Date(user.createdAt).toLocaleDateString()}
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <Link to="/my-capsules"><Button variant="outline" size="sm">My Created Capsules</Button></Link>
          <Link to="/my-discoveries"><Button variant="outline" size="sm">My Discoveries</Button></Link>
          <Link to="/settings/privacy"><Button variant="outline" size="sm">Privacy &amp; Export</Button></Link>
        </div>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2"><User className="h-4 w-4 text-[#16A357]" /> Identity Settings</CardTitle>
        </CardHeader>
        <CardContent>
          <form onSubmit={saveDisplayName} className="flex flex-wrap gap-3 items-end">
            <div className="flex-1 min-w-[220px] space-y-1">
              <label htmlFor="prof-name" className="text-xs font-mono-tech text-[var(--ink-secondary)]">Display Name</label>
              <Input id="prof-name" value={displayName} onChange={(e) => setDisplayName(e.target.value)} minLength={2} maxLength={60} required />
            </div>
            <Button type="submit">Save Name</Button>
          </form>
          {savedMsg && <p className="mt-2 text-xs text-[#16A357]">{savedMsg}</p>}
        </CardContent>
      </Card>
    </div>
  );
}

export function MyCreatedCapsulesPage() {
  const { user } = useAuth();
  const [capsules, setCapsules] = useState<CapsuleDetail[]>([]);
  const [appealTarget, setAppealTarget] = useState<string | null>(null);
  const [appealText, setAppealText] = useState("");
  const [msg, setMsg] = useState<string | null>(null);

  async function load() {
    const res = await ghostApi.getMyCapsules();
    setCapsules(res.capsules);
  }

  useEffect(() => {
    if (user) void load();
  }, [user]);

  if (!user) {
    return (
      <div className="mx-auto max-w-xl px-4 py-14 text-center space-y-4">
        <p className="text-sm text-[var(--ink-secondary)]">Log in to view your created capsules and download backups.</p>
        <Link to="/login"><Button>Log In</Button></Link>
      </div>
    );
  }

  async function downloadOwnAudio(cap: CapsuleDetail) {
    const url = await ghostApi.fetchProtectedAudioObjectUrl(cap.id);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${cap.title.toLowerCase().replace(/[^a-z0-9]+/g, "-") || cap.id}.audio`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
  }

  async function handleDelete(id: string) {
    try {
      await ghostApi.deleteCapsule(id);
      toast.success("Audio and vem data permanently deleted from server");
      await load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not delete vem");
    }
  }

  async function submitAppeal(e: React.FormEvent) {
    e.preventDefault();
    if (!appealTarget) return;
    await ghostApi.fileAppeal({ capsuleId: appealTarget, appealReason: appealText });
    setAppealTarget(null);
    setAppealText("");
    setMsg("Appeal submitted to moderation team.");
  }

  return (
    <div className="mx-auto max-w-5xl px-4 py-10 sm:px-6 space-y-6">
      <div className="flex items-center justify-between gap-4">
        <div>
          <h1 className="font-editorial text-4xl">My Created Capsules</h1>
          <p className="text-xs text-[var(--ink-secondary)] mt-1">
            Track moderation review status, download personal backups, or appeal a rejection.
          </p>
        </div>
        <Link to="/create"><Button>Create New Capsule</Button></Link>
      </div>

      {msg && <p className="text-xs text-[#16A357]">{msg}</p>}

      {capsules.length === 0 ? (
        <Card>
          <CardContent className="py-10 text-center text-sm text-[var(--ink-secondary)]">
            You have not created any voice capsules yet.
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-4">
          {capsules.map((cap) => (
            <Card key={cap.id}>
              <CardHeader>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap gap-2">
                    <Badge variant={cap.moderationStatus === "approved" ? "acid" : cap.moderationStatus === "rejected" ? "danger" : "amber"}>
                      {cap.moderationStatus.replace(/_/g, " ")}
                    </Badge>
                    <Badge variant="muted">{unlockTypeLabel(cap.unlockRule.unlockType, cap.unlockRule.weatherCondition)}</Badge>
                    <Badge variant="cobalt">
                      Listens: {cap.unlockRule.listenerCount || 0} / {cap.unlockRule.maxListeners || "∞"}
                    </Badge>
                    {cap.unlockRule.expiresAtUtc && (
                      <Badge variant="rust">
                        Expires {new Date(cap.unlockRule.expiresAtUtc).toLocaleDateString()}
                      </Badge>
                    )}
                  </div>
                  <span className="text-xs text-[var(--ink-muted)]">ID: {cap.id.slice(0, 8)}</span>
                </div>
                <CardTitle className="pt-1">{cap.title}</CardTitle>
                <CardDescription>{cap.description}</CardDescription>
              </CardHeader>
              <CardContent className="space-y-3 text-xs">
                {cap.latestModerationReview && (
                  <p className="rounded-xl bg-[var(--bg-subtle)] p-2.5 text-[var(--ink-primary)]">
                    Moderator note ({cap.latestModerationReview.decision}): {cap.latestModerationReview.reason}
                  </p>
                )}

                <div className="flex flex-wrap gap-2">
                  {cap.audioMeta && (
                    <Button type="button" size="sm" variant="outline" onClick={() => void downloadOwnAudio(cap)}>
                      <Download className="h-3.5 w-3.5" />
                      Download Original Audio
                    </Button>
                  )}
                  <Link to={`/countdown/${cap.id}`}>
                    <Button type="button" size="sm" variant="outline">View Seal Status</Button>
                  </Link>
                  {(cap.moderationStatus === "rejected" || cap.moderationStatus === "changes_requested") && (
                    <Button type="button" size="sm" variant="amber" onClick={() => setAppealTarget(cap.id)}>
                      Appeal Decision
                    </Button>
                  )}
                  <Button type="button" size="sm" variant="destructive" onClick={() => void handleDelete(cap.id)}>
                    <Trash2 className="h-3.5 w-3.5" /> Delete from Server
                  </Button>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      {appealTarget && (
        <Card className="border-[#E5A93B]/50">
          <CardHeader><CardTitle className="text-lg">Appeal Moderation Decision</CardTitle></CardHeader>
          <CardContent>
            <form onSubmit={submitAppeal} className="space-y-3">
              <Textarea
                required
                minLength={10}
                value={appealText}
                onChange={(e) => setAppealText(e.target.value)}
                placeholder="Explain why your recording meets Community Guidelines and Audio Consent policy..."
              />
              <div className="flex gap-2">
                <Button type="submit">Submit Appeal</Button>
                <Button type="button" variant="ghost" onClick={() => setAppealTarget(null)}>Cancel</Button>
              </div>
            </form>
          </CardContent>
        </Card>
      )}
    </div>
  );
}

export function MyDiscoveredCapsulesPage() {
  const { user } = useAuth();
  const [items, setItems] = useState<Array<{ discovery: { discoveredAt: string; unlockedAt: string | null; discoveryMethod: string }; capsule: CapsuleDetail }>>([]);

  useEffect(() => {
    if (user) {
      void ghostApi.getMyDiscoveries().then((res) => setItems(res.items)).catch(() => {});
    }
  }, [user]);

  if (!user) {
    return (
      <div className="mx-auto max-w-xl px-4 py-14 text-center space-y-4">
        <p className="text-sm text-[var(--ink-secondary)]">Log in to keep a history of echoes you discovered on the street.</p>
        <Link to="/login"><Button>Log In</Button></Link>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-5xl px-4 py-10 sm:px-6 space-y-6">
      <div>
        <h1 className="font-editorial text-4xl">My Discovered Capsules</h1>
        <p className="text-xs text-[var(--ink-secondary)] mt-1">
          Once a capsule legitimately unlocks for your account, its unlocked state stays preserved here.
        </p>
      </div>

      {items.length === 0 ? (
        <Card>
          <CardContent className="py-10 text-center text-sm text-[var(--ink-secondary)]">
            No discoveries recorded yet. Walk with the <Link to="/radar" className="text-[#16A357] underline">Ghost Radar</Link> to find echoes within 25m.
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {items.map(({ discovery, capsule }) => (
            <Card key={capsule.id}>
              <CardHeader>
                <div className="flex items-center justify-between">
                  <Badge variant={discovery.unlockedAt ? "acid" : "amber"}>
                    {discovery.unlockedAt ? "Unlocked Echo" : "Discovered · Sealed"}
                  </Badge>
                  <span className="text-[11px] font-mono-tech text-[var(--ink-secondary)]">
                    {new Date(discovery.discoveredAt).toLocaleDateString()}
                  </span>
                </div>
                <CardTitle className="pt-2">{capsule.title}</CardTitle>
              </CardHeader>
              <CardContent className="flex items-center justify-between text-xs">
                <span className="text-[var(--ink-secondary)]">{capsule.locationLabelCoarse}</span>
                <Link to={discovery.unlockedAt ? `/player/${capsule.id}` : `/discover/${capsule.id}`}>
                  <Button size="sm" variant={discovery.unlockedAt ? "acid" : "outline"}>
                    {discovery.unlockedAt ? "Play Echo" : "Check Seal"}
                  </Button>
                </Link>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}

export function PrivacySettingsPage() {
  const { user, setUser } = useAuth();
  const [exportMsg, setExportMsg] = useState<string | null>(null);

  if (!user) {
    return (
      <div className="mx-auto max-w-xl px-4 py-14 text-center space-y-4">
        <p className="text-sm text-[var(--ink-secondary)]">Sign in to manage DPDP privacy preferences and export your data.</p>
        <Link to="/login"><Button>Log In</Button></Link>
      </div>
    );
  }

  async function togglePref(key: "locationConsentGranted" | "weatherLookupConsent" | "audioConsentDefault", val: boolean) {
    const updated = await ghostApi.updateProfile({ [key]: val });
    setUser(updated);
  }

  async function handleExport() {
    const bundle = await ghostApi.exportAccountData();
    const blob = new Blob([JSON.stringify(bundle, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `ghost-street-data-export-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    setExportMsg("Downloaded portable JSON export. Audio backups can also be downloaded from My Created Capsules.");
  }

  return (
    <div className="mx-auto max-w-3xl px-4 py-10 sm:px-6 space-y-6">
      <div className="space-y-1">
        <Badge variant="acid">India DPDP Act 2023</Badge>
        <h1 className="font-editorial text-4xl">Privacy &amp; Data Portability</h1>
      </div>

      <Card>
        <CardHeader><CardTitle className="flex items-center gap-2"><Shield className="h-4 w-4 text-[#16A357]" /> Granular Consent Toggles</CardTitle></CardHeader>
        <CardContent className="space-y-4 text-sm">
          <div className="flex items-start justify-between gap-4">
            <label htmlFor="pref-weather" className="cursor-pointer">
              <strong className="block text-[var(--ink-primary)]">Allow Weather Observation Lookup</strong>
              <span className="text-xs text-[var(--ink-secondary)]">Permits server-side weather lookup when checking rain/fog capsules.</span>
            </label>
            <Switch
              id="pref-weather"
              checked={user.weatherLookupConsent}
              onCheckedChange={(checked) => void togglePref("weatherLookupConsent", checked)}
            />
          </div>

          <div className="flex items-start justify-between gap-4">
            <label htmlFor="pref-loc" className="cursor-pointer">
              <strong className="block text-[var(--ink-primary)]">Radar Location Consent Record</strong>
              <span className="text-xs text-[var(--ink-secondary)]">Records your consent preference; browser permission is still verified separately.</span>
            </label>
            <Switch
              id="pref-loc"
              checked={user.locationConsentGranted}
              onCheckedChange={(checked) => void togglePref("locationConsentGranted", checked)}
            />
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Portable Data Export</CardTitle>
          <CardDescription>Download your profile, created capsule records, discoveries, hints, and grievances.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          <Button type="button" variant="outline" onClick={() => void handleExport()}>
            <Download className="h-4 w-4" />
            Export My Data (JSON)
          </Button>
          {exportMsg && <p className="text-xs text-[#16A357] flex items-center gap-1"><CheckCircle2 className="h-3.5 w-3.5" /> {exportMsg}</p>}
        </CardContent>
      </Card>

      <Card className="border-[var(--accent-coral)]/40">
        <CardHeader>
          <CardTitle className="text-[var(--accent-coral)]">Account Erasure</CardTitle>
          <CardDescription>Permanently erase your personal account and non-quarantined capsules.</CardDescription>
        </CardHeader>
        <CardContent>
          <Link to="/settings/delete-account">
            <Button variant="destructive">Proceed to Delete Account</Button>
          </Link>
        </CardContent>
      </Card>
    </div>
  );
}

export function DeleteAccountPage() {
  const navigate = useNavigate();
  const { user, setUser } = useAuth();
  const [phrase, setPhrase] = useState("");
  const [error, setError] = useState<string | null>(null);

  if (!user) {
    return (
      <div className="mx-auto max-w-xl px-4 py-14 text-center space-y-4">
        <p className="text-sm text-[var(--ink-secondary)]">Log in first to request account deletion.</p>
        <Link to="/login"><Button>Log In</Button></Link>
      </div>
    );
  }

  async function handleDelete(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    try {
      await ghostApi.deleteAccount(phrase);
      setUser(null);
      navigate("/");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Deletion failed");
    }
  }

  return (
    <div className="mx-auto max-w-xl px-4 py-12 space-y-6">
      <Card className="border-[var(--accent-coral)]/50">
        <CardHeader>
          <Badge variant="danger" className="w-fit mb-2">Irreversible Action</Badge>
          <CardTitle className="text-3xl">Delete Ghost Street Account</CardTitle>
          <CardDescription>
            This permanently deletes your profile, discoveries, hints, and private audio recordings,
            except items held under mandatory legal/safety retention.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleDelete} className="space-y-4">
            <div className="space-y-1.5">
              <label htmlFor="del-phrase" className="text-xs font-mono-tech text-[var(--ink-secondary)]">
                Type <code className="text-[var(--accent-coral)] font-semibold">DELETE MY GHOST STREET ACCOUNT</code> to confirm:
              </label>
              <Input
                id="del-phrase"
                required
                value={phrase}
                onChange={(e) => setPhrase(e.target.value)}
                placeholder="DELETE MY GHOST STREET ACCOUNT"
              />
            </div>
            {error && <p className="text-xs text-[var(--accent-coral)]">{error}</p>}
            <Button type="submit" variant="destructive" className="w-full">
              <Lock className="h-4 w-4" />
              Permanently Delete My Account
            </Button>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
