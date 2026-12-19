import React, { useCallback, useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import {
  CheckCircle2,
  Database,
  Download,
  Flag,
  HardDrive,
  ShieldAlert,
  Trash2,
  UserX,
  XCircle,
} from "lucide-react";
import { PROHIBITED_CATEGORIES } from "@shared/moderation";
import { ghostApi, type LaunchZone, type UserProfile } from "@/lib/api";
import { useAuth } from "@/context/AuthContext";
import { AudioWaveformPlayer } from "@/components/AudioWaveformPlayer";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input, Textarea } from "@/components/ui/input";
import { formatBytes } from "@/lib/utils";

export function ReportContentPage() {
  const { capsuleId } = useParams<{ capsuleId?: string }>();
  const [targetCapsuleId, setTargetCapsuleId] = useState(capsuleId || "");
  const [categoryCode, setCategoryCode] = useState(PROHIBITED_CATEGORIES[5].code);
  const [description, setDescription] = useState("");
  const [result, setResult] = useState<{ urgentQuarantined: boolean } | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    try {
      const res = await ghostApi.fileReport({
        capsuleId: targetCapsuleId.trim() || undefined,
        categoryCode,
        description,
      });
      setResult(res);
      setDescription("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to file report");
    }
  }

  return (
    <div className="mx-auto max-w-2xl px-4 py-10 sm:px-6 space-y-6">
      <div className="space-y-2">
        <Badge variant="danger">Safety &amp; Takedown Intake</Badge>
        <h1 className="font-editorial text-4xl">Report Content or User</h1>
        <p className="text-sm text-[#8E9289]">
          Severe safety reports (CSAM, threats of violence, self-harm, terrorism) immediately hide
          reported content from public discovery while escalating to administrators.
        </p>
      </div>

      {result ? (
        <Card className="border-[#7FA650]">
          <CardHeader>
            <CardTitle>Report Logged</CardTitle>
            <CardDescription>
              {result.urgentQuarantined
                ? "Because this involves a critical safety category, the reported capsule has been immediately quarantined from public visibility pending urgent review."
                : "Thank you. Our moderation queue has received your report for human review."}
            </CardDescription>
          </CardHeader>
        </Card>
      ) : (
        <Card>
          <CardContent className="pt-6">
            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="space-y-1">
                <label htmlFor="rep-cap" className="text-xs font-mono-tech text-[#B5B8AF]">
                  Capsule ID (Optional if general report)
                </label>
                <Input
                  id="rep-cap"
                  value={targetCapsuleId}
                  onChange={(e) => setTargetCapsuleId(e.target.value)}
                  placeholder="Capsule ID"
                />
              </div>

              <div className="space-y-1">
                <label htmlFor="rep-cat" className="text-xs font-mono-tech text-[#B5B8AF]">
                  Prohibited Content Category
                </label>
                <select
                  id="rep-cat"
                  value={categoryCode}
                  onChange={(e) => setCategoryCode(e.target.value)}
                  className="h-10 w-full rounded-md border border-[#2D322E] bg-[#0A0B0A] px-3 text-sm text-[#EDEAE0]"
                >
                  {PROHIBITED_CATEGORIES.map((c) => (
                    <option key={c.code} value={c.code}>
                      {c.label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1">
                <label htmlFor="rep-desc" className="text-xs font-mono-tech text-[#B5B8AF]">
                  Details
                </label>
                <Textarea
                  id="rep-desc"
                  required
                  minLength={5}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Provide details so moderators can verify swiftly..."
                />
              </div>

              {error && <p className="text-xs text-[#F28C82]">{error}</p>}

              <Button type="submit" variant="destructive">
                <Flag className="h-4 w-4" />
                Submit Safety Report
              </Button>
            </form>
          </CardContent>
        </Card>
      )}
    </div>
  );
}

export function ModerationDashboardPage() {
  const { user } = useAuth();
  const [queue, setQueue] = useState<{
    pendingCapsules: Array<Record<string, unknown>>;
    pendingHints: Array<{ id: string; capsuleId: string; hintText: string; createdAt: string }>;
    reports: Array<{ id: string; capsuleId?: string; categoryCode: string; reason: string; description: string; status: string; createdAt: string }>;
    auditLogs: Array<{ id: string; actorId: string | null; action: string; entityType: string; entityId: string; createdAt: string }>;
  } | null>(null);
  const [reasonByCap, setReasonByCap] = useState<Record<string, string>>({});
  const [previewUrl, setPreviewUrl] = useState<{ id: string; url: string } | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadQueue = useCallback(async () => {
    try {
      const res = await ghostApi.getModerationQueue();
      setQueue(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load moderation queue");
    }
  }, []);

  useEffect(() => {
    if (user && (user.role === "admin" || user.role === "moderator")) {
      void loadQueue();
    }
  }, [user, loadQueue]);

  if (!user || (user.role !== "admin" && user.role !== "moderator")) {
    return (
      <div className="mx-auto max-w-xl px-4 py-14 text-center space-y-3">
        <ShieldAlert className="h-8 w-8 text-[#F28C82] mx-auto" />
        <h1 className="font-editorial text-3xl">Moderator Access Restricted</h1>
        <p className="text-sm text-[#8E9289]">Only authorized moderators and administrators can review pending audio submissions.</p>
      </div>
    );
  }

  async function decideCapsule(id: string, decision: "approved" | "rejected" | "changes_requested" | "removed") {
    const reason = (reasonByCap[id] || "").trim() || `Moderator marked ${decision}`;
    await ghostApi.moderateCapsule(id, decision, reason);
    await loadQueue();
  }

  async function previewAudio(id: string) {
    if (previewUrl) URL.revokeObjectURL(previewUrl.url);
    const url = await ghostApi.fetchProtectedAudioObjectUrl(id);
    setPreviewUrl({ id, url });
  }

  return (
    <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6 space-y-8">
      <div className="space-y-2">
        <Badge variant="rust">Moderator Control Room</Badge>
        <h1 className="font-editorial text-4xl">Moderation Queue &amp; Safety Triage</h1>
        <p className="text-xs text-[#8E9289]">
          Human sign-off required before any audio capsule becomes discoverable. Local transcription
          (such as optional MIT-licensed <code className="font-mono-tech">whisper.cpp</code>) is an
          advisory aid only—never an automatic approval gate.
        </p>
      </div>

      {error && <p className="text-xs text-[#F28C82]">{error}</p>}

      {queue && (
        <div className="space-y-8">
          <section className="space-y-3">
            <h2 className="text-xs font-mono-tech uppercase tracking-wider text-[#E5A93B]">
              Pending Audio Capsules ({queue.pendingCapsules.length})
            </h2>
            {queue.pendingCapsules.length === 0 ? (
              <Card><CardContent className="py-6 text-xs text-[#8E9289]">Queue clear. No pending audio capsules.</CardContent></Card>
            ) : (
              queue.pendingCapsules.map((cap) => {
                const id = String(cap.id);
                const flags = (cap.intakeFlags as string[] | undefined) || [];
                return (
                  <Card key={id} className="border-[#E5A93B]/35">
                    <CardHeader>
                      <div className="flex flex-wrap justify-between gap-2">
                        <Badge variant="amber">{String(cap.moderationStatus)}</Badge>
                        <span className="text-xs font-mono-tech text-[#8E9289]">{id}</span>
                      </div>
                      <CardTitle className="pt-1">{String(cap.title)}</CardTitle>
                      <CardDescription>{String(cap.description)}</CardDescription>
                    </CardHeader>
                    <CardContent className="space-y-3 text-xs">
                      {flags.length > 0 && (
                        <div className="rounded border border-[#C85A32]/50 bg-[#C85A32]/15 p-2 text-[#F4B49D]">
                          Automated Intake Flags: {flags.join(" · ")}
                        </div>
                      )}

                      <div className="flex flex-wrap gap-2">
                        <Button type="button" size="sm" variant="outline" onClick={() => void previewAudio(id)}>
                          Preview Private Audio
                        </Button>
                      </div>

                      {previewUrl?.id === id && (
                        <AudioWaveformPlayer srcUrl={previewUrl.url} title={`Moderator Preview: ${String(cap.title)}`} />
                      )}

                      <Input
                        value={reasonByCap[id] || ""}
                        onChange={(e) => setReasonByCap((m) => ({ ...m, [id]: e.target.value }))}
                        placeholder="Mandatory decision reason (stored in audit log)"
                      />

                      <div className="flex flex-wrap gap-2">
                        <Button type="button" size="sm" variant="acid" onClick={() => void decideCapsule(id, "approved")}>
                          <CheckCircle2 className="h-3.5 w-3.5" /> Approve &amp; Publish
                        </Button>
                        <Button type="button" size="sm" variant="outline" onClick={() => void decideCapsule(id, "changes_requested")}>
                          Request Changes
                        </Button>
                        <Button type="button" size="sm" variant="destructive" onClick={() => void decideCapsule(id, "rejected")}>
                          <XCircle className="h-3.5 w-3.5" /> Reject
                        </Button>
                      </div>
                    </CardContent>
                  </Card>
                );
              })
            )}
          </section>

          <section className="grid gap-6 md:grid-cols-2">
            <Card>
              <CardHeader><CardTitle className="text-lg">Pending Hints ({queue.pendingHints.length})</CardTitle></CardHeader>
              <CardContent className="space-y-2 text-xs">
                {queue.pendingHints.map((h) => (
                  <div key={h.id} className="rounded border border-[#262A27] p-3 space-y-2">
                    <p className="italic">“{h.hintText}”</p>
                    <div className="flex gap-2">
                      <Button size="sm" variant="acid" onClick={() => void ghostApi.moderateHint(h.id, "approved").then(loadQueue)}>Approve</Button>
                      <Button size="sm" variant="destructive" onClick={() => void ghostApi.moderateHint(h.id, "rejected").then(loadQueue)}>Reject</Button>
                    </div>
                  </div>
                ))}
              </CardContent>
            </Card>

            <Card>
              <CardHeader><CardTitle className="text-lg">Recent Reports ({queue.reports.length})</CardTitle></CardHeader>
              <CardContent className="space-y-2 text-xs">
                {queue.reports.map((r) => (
                  <div key={r.id} className="rounded border border-[#262A27] p-3 space-y-1">
                    <div className="flex justify-between">
                      <Badge variant={r.status === "urgent_quarantine" ? "danger" : "muted"}>{r.status}</Badge>
                      <span className="font-mono-tech text-[#8E9289]">{r.categoryCode}</span>
                    </div>
                    <p className="text-[#EDEAE0]">{r.description}</p>
                  </div>
                ))}
              </CardContent>
            </Card>
          </section>

          <Card>
            <CardHeader><CardTitle className="text-lg">Immutable Audit Log (Latest 25)</CardTitle></CardHeader>
            <CardContent className="space-y-1.5 text-xs font-mono-tech max-h-64 overflow-y-auto">
              {queue.auditLogs.slice(0, 25).map((a) => (
                <div key={a.id} className="flex justify-between border-b border-[#1E221F] py-1">
                  <span>{a.action} · {a.entityType} ({a.entityId.slice(0, 8)})</span>
                  <span className="text-[#8E9289]">{new Date(a.createdAt).toLocaleString()}</span>
                </div>
              ))}
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  );
}

export function AdminDashboardPage() {
  const { user } = useAuth();
  const [overview, setOverview] = useState<{
    stats: Record<string, number>;
    storage: { totalBytes: number; fileCount: number; freeLimitBytes: number; usagePercent: number };
    launchZones: LaunchZone[];
    profiles: UserProfile[];
  } | null>(null);
  const [capsules, setCapsules] = useState<Array<Record<string, unknown>>>([]);
  const [zoneForm, setZoneForm] = useState({
    name: "",
    city: "Bengaluru",
    centerLat: "12.9716",
    centerLon: "77.6412",
    radiusMeters: "1500",
    safetyNotes: "Public pedestrian streets only.",
  });
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  const load = useCallback(async () => {
    const [ov, q] = await Promise.all([ghostApi.getAdminOverview(), ghostApi.getModerationQueue()]);
    setOverview(ov);
    setCapsules(q.allCapsules || []);
  }, []);

  useEffect(() => {
    if (user?.role === "admin") {
      void load().catch(() => {});
    }
  }, [user, load]);

  if (!user || user.role !== "admin") {
    return (
      <div className="mx-auto max-w-xl px-4 py-14 text-center space-y-3">
        <ShieldAlert className="h-8 w-8 text-[#E5A93B] mx-auto" />
        <h1 className="font-editorial text-3xl">Administrator Access Only</h1>
        <p className="text-sm text-[#8E9289]">
          This route enforces server-side administrator privileges. Public signup cannot grant admin roles.
        </p>
      </div>
    );
  }

  async function handleExportDb() {
    const dump = await ghostApi.exportAdminDatabase();
    const blob = new Blob([JSON.stringify(dump, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `ghost-street-admin-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    setStatusMsg("Database JSON snapshot downloaded.");
  }

  async function handlePurgeExpired() {
    const res = await ghostApi.purgeExpiredCapsules();
    setStatusMsg(`Purged ${res.purgedCount} expired/completed vem(s) and freed ${formatBytes(res.freedBytes)}.`);
    await load();
  }

  async function handleCreateZone(e: React.FormEvent) {
    e.preventDefault();
    await ghostApi.createLaunchZone({
      name: zoneForm.name,
      city: zoneForm.city,
      centerLat: Number(zoneForm.centerLat),
      centerLon: Number(zoneForm.centerLon),
      radiusMeters: Number(zoneForm.radiusMeters),
      safetyNotes: zoneForm.safetyNotes,
    });
    setZoneForm((z) => ({ ...z, name: "" }));
    setStatusMsg("Curated launch zone added.");
    await load();
  }

  return (
    <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6 space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <Badge variant="amber">Administrator Operations</Badge>
          <h1 className="font-editorial text-4xl">Admin Dashboard</h1>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button type="button" variant="destructive" onClick={() => void handlePurgeExpired()}>
            <Trash2 className="h-4 w-4" />
            Purge Expired &amp; Completed
          </Button>
          <Button type="button" variant="outline" onClick={() => void handleExportDb()}>
            <Download className="h-4 w-4" />
            Export Full Database Backup (JSON)
          </Button>
        </div>
      </div>

      {statusMsg && <p className="text-xs text-[#7FA650]">{statusMsg}</p>}

      {overview && (
        <>
          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3">
            {Object.entries(overview.stats).map(([k, v]) => (
              <Card key={k}>
                <CardContent className="pt-4">
                  <p className="font-mono-tech text-2xl text-[#E5A93B]">{v}</p>
                  <p className="text-[11px] text-[#8E9289] capitalize">{k.replace(/([A-Z])/g, " $1")}</p>
                </CardContent>
              </Card>
            ))}
          </div>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <HardDrive className="h-4 w-4 text-[#C85A32]" />
                Audio Storage Consumption (Supabase Free Ceiling: 1 GB)
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-2 text-xs">
              <div className="flex justify-between font-mono-tech">
                <span>{formatBytes(overview.storage.totalBytes)} across {overview.storage.fileCount} files</span>
                <span>{overview.storage.usagePercent}% of 1 GB Free Limit</span>
              </div>
              <div className="h-2.5 w-full rounded-full bg-[#0A0B0A] border border-[#262A27] overflow-hidden">
                <div
                  className="h-full bg-[#7FA650]"
                  style={{ width: `${Math.min(100, Math.max(1, overview.storage.usagePercent))}%` }}
                />
              </div>
            </CardContent>
          </Card>

          <div className="grid gap-6 md:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2"><Database className="h-4 w-4 text-[#7FA650]" /> Add Approved Launch Zone</CardTitle>
              </CardHeader>
              <CardContent>
                <form onSubmit={handleCreateZone} className="space-y-3">
                  <Input
                    required
                    placeholder="Zone name (e.g. Church Street Cultural Walk)"
                    value={zoneForm.name}
                    onChange={(e) => setZoneForm((z) => ({ ...z, name: e.target.value }))}
                  />
                  <div className="grid grid-cols-3 gap-2">
                    <Input placeholder="City" value={zoneForm.city} onChange={(e) => setZoneForm((z) => ({ ...z, city: e.target.value }))} />
                    <Input placeholder="Lat" value={zoneForm.centerLat} onChange={(e) => setZoneForm((z) => ({ ...z, centerLat: e.target.value }))} />
                    <Input placeholder="Lon" value={zoneForm.centerLon} onChange={(e) => setZoneForm((z) => ({ ...z, centerLon: e.target.value }))} />
                  </div>
                  <Button type="submit" size="sm">Create Launch Zone</Button>
                </form>
              </CardContent>
            </Card>

            <Card>
              <CardHeader><CardTitle>User Account Controls</CardTitle></CardHeader>
              <CardContent className="space-y-2 text-xs max-h-64 overflow-y-auto">
                {overview.profiles.map((p) => (
                  <div key={p.id} className="flex items-center justify-between gap-2 border-b border-[#1E221F] py-2">
                    <div>
                      <span className="text-[#EDEAE0] font-medium">{p.displayName}</span>
                      <span className="block font-mono-tech text-[11px] text-[#8E9289]">{p.role} · {p.accountStatus}</span>
                    </div>
                    {p.role !== "admin" && (
                      <div className="flex gap-1">
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() =>
                            void ghostApi
                              .setUserStatus(p.id, p.accountStatus === "active" ? "suspended" : "active", "Admin status update")
                              .then(load)
                          }
                        >
                          <UserX className="h-3 w-3" />
                          {p.accountStatus === "active" ? "Suspend" : "Activate"}
                        </Button>
                      </div>
                    )}
                  </div>
                ))}
              </CardContent>
            </Card>
          </div>
          <Card>
            <CardHeader>
              <CardTitle>Capsule Fleet Management ({capsules.length})</CardTitle>
              <CardDescription>Publish, unpublish, or remove capsules across the launch zone and demo field.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-2 text-xs max-h-80 overflow-y-auto">
              {capsules.map((cap) => {
                const id = String(cap.id);
                const status = String(cap.status);
                const modStatus = String(cap.moderationStatus);
                return (
                  <div key={id} className="flex flex-wrap items-center justify-between gap-2 border-b border-[#1E221F] py-2">
                    <div>
                      <span className="font-medium text-[#EDEAE0]">{String(cap.title)}</span>
                      <span className="block font-mono-tech text-[11px] text-[#8E9289]">
                        {status} · {modStatus} · {cap.isDemo ? "Demo" : "Real Zone"}
                      </span>
                    </div>
                    <div className="flex gap-1.5">
                      {status === "published" ? (
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => void ghostApi.adminUpdateCapsule(id, { status: "unpublished" }).then(load)}
                        >
                          Unpublish
                        </Button>
                      ) : (
                        <Button
                          size="sm"
                          variant="acid"
                          onClick={() => void ghostApi.moderateCapsule(id, "approved", "Admin published").then(load)}
                        >
                          Publish
                        </Button>
                      )}
                      <Button
                        size="sm"
                        variant="destructive"
                        onClick={() => void ghostApi.deleteCapsule(id).then(load)}
                      >
                        Delete
                      </Button>
                    </div>
                  </div>
                );
              })}
            </CardContent>
          </Card>
        </>
      )}
    </div>
  );
}
