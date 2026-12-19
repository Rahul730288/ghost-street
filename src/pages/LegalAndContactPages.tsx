import React, { useState } from "react";
import { Mail, ShieldCheck, Scale, AlertCircle } from "lucide-react";
import { PROHIBITED_CATEGORIES } from "@shared/moderation";
import { ghostApi } from "@/lib/api";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input, Textarea } from "@/components/ui/input";
import { Button } from "@/components/ui/button";

export function PrivacyPolicyPage() {
  return (
    <div className="mx-auto max-w-3xl px-4 py-12 sm:px-6 space-y-6 text-sm text-[var(--ink-secondary)] leading-relaxed">
      <Badge variant="amber">Draft Compliance Document · Requires Qualified Legal Review</Badge>
      <h1 className="font-editorial text-4xl text-[var(--ink-primary)]">Privacy Policy (India-First Draft)</h1>
      <p className="text-xs font-mono-tech text-[var(--ink-secondary)]">Last reviewed: December 18, 2026</p>

      <section className="space-y-2">
        <h2 className="font-editorial text-2xl text-[var(--ink-primary)]">1. Purpose &amp; Minimal Collection (DPDP Act 2023)</h2>
        <p>
          Vanrah processes only what is strictly necessary: your account email/display name,
          your voluntarily recorded or uploaded audio capsule, and server-side proximity checks when
          you explicitly use the Ghost Radar. We never sell personal data or maintain background
          location tracking histories.
        </p>
      </section>

      <section className="space-y-2">
        <h2 className="font-editorial text-2xl text-[var(--ink-primary)]">2. Location &amp; Sensor Permissions</h2>
        <p>
          Location checks occur only while the Radar or Capsule Placement screen is actively open and
          you have granted browser consent. Exact coordinates of capsules remain in a restricted
          server table and are never sent to public listeners.
        </p>
      </section>

      <section className="space-y-2">
        <h2 className="font-editorial text-2xl text-[var(--ink-primary)]">3. Adults Only (18+) &amp; Retention</h2>
        <p>
          Vanrah is intended exclusively for users aged 18 and above. We do not knowingly
          collect personal data of minors. Long-term storage on zero-budget free hosting (Supabase
          Free / Cloudflare Pages Free) depends on ongoing hosting availability; creators should
          export personal audio copies via Privacy Settings.
        </p>
      </section>
    </div>
  );
}

export function TermsAndConditionsPage() {
  return (
    <div className="mx-auto max-w-3xl px-4 py-12 sm:px-6 space-y-6 text-sm text-[var(--ink-secondary)] leading-relaxed">
      <Badge variant="amber">Draft Legal Document · Requires Qualified Legal Review</Badge>
      <h1 className="font-editorial text-4xl text-[var(--ink-primary)]">Terms and Conditions</h1>
      <p>
        By accessing Vanrah, you agree to explore strictly in lawful public spaces without
        trespassing, obstructing traffic, or entering unsafe terrain—especially during weather or
        night-window unlocks.
      </p>
      <p>
        All audio uploads require your confirmation of rights, speaker consent, and compliance with
        the Copyright Act, 1957 and India IT (Intermediary Guidelines and Digital Media Ethics Code)
        Rules, 2021 (including February 2026 Synthetically Generated Information amendments).
      </p>
      <p>
        Vanrah does not guarantee uninterrupted multi-year storage on zero-budget free tiers.
        This draft notice is tailored for an India initial launch and does not assert automatic
        compliance in every global jurisdiction.
      </p>
    </div>
  );
}

export function CommunityGuidelinesPage() {
  return (
    <div className="mx-auto max-w-4xl px-4 py-12 sm:px-6 space-y-6">
      <Badge variant="rust">Safety &amp; Content Rules</Badge>
      <h1 className="font-editorial text-4xl">Community Guidelines &amp; Prohibited Content</h1>
      <p className="text-sm text-[var(--ink-secondary)] leading-relaxed">
        Every capsule and community clue undergoes human moderation prior to publication. The
        following 15 categories are strictly prohibited and subject to removal, account ban, and
        lawful escalation where required under BNS 2023, POCSO 2012, and IT Rules 2021/2026:
      </p>

      <div className="grid gap-3 sm:grid-cols-2">
        {PROHIBITED_CATEGORIES.map((cat, idx) => (
          <div key={cat.code} className="rounded-xl border border-[var(--border-soft)] bg-white p-4 text-xs flex gap-3">
            <span className="font-mono-tech text-[var(--accent-coral)]">{String(idx + 1).padStart(2, "0")}</span>
            <div>
              <p className="text-[var(--ink-primary)] font-medium">{cat.label}</p>
              <p className="text-[11px] font-mono-tech text-[var(--ink-secondary)] mt-0.5">
                Severity: {cat.severity.replace(/_/g, " ")}
              </p>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export function ContactGrievancePage() {
  const [contactEmail, setContactEmail] = useState("");
  const [subject, setSubject] = useState("");
  const [category, setCategory] = useState("dpdp_data_rights");
  const [message, setMessage] = useState("");
  const [receipt, setReceipt] = useState<{ id: string; createdAt: string } | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    try {
      const res = await ghostApi.submitGrievance({ contactEmail, subject, category, message });
      setReceipt(res.grievance);
      setSubject("");
      setMessage("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not record grievance");
    }
  }

  return (
    <div className="mx-auto max-w-3xl px-4 py-12 sm:px-6 space-y-8">
      <div className="space-y-2">
        <Badge variant="acid">India IT Rules 2021 &amp; DPDP Act 2023</Badge>
        <h1 className="font-editorial text-4xl">Contact &amp; Grievance Redressal</h1>
        <p className="text-sm text-[var(--ink-secondary)]">
          Report data protection requests, takedown notices, copyright claims, or safety appeals to
          our designated Grievance Officer placeholder workflow.
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-lg">
            <Scale className="h-4 w-4 text-[#16A357]" />
            Designated Grievance Officer (Template Setup)
          </CardTitle>
          <CardDescription>
            Replace the operator contact email below in production `.env` and legal pages before
            public launch.
          </CardDescription>
        </CardHeader>
        <CardContent className="text-xs font-mono-tech text-[var(--ink-secondary)] space-y-1">
          <p>Officer Role: Grievance &amp; Data Protection Officer (Vanrah MVP)</p>
          <p>Email: grievance@ghoststreet.example (Replace prior to live launch)</p>
          <p>Target Acknowledgment SLA: Within 24 hours · Resolution target: 15 days (IT Rules 2021)</p>
        </CardContent>
      </Card>

      {receipt ? (
        <Card className="border-[#16A357]">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <ShieldCheck className="h-5 w-5 text-[#16A357]" />
              Grievance Recorded
            </CardTitle>
            <CardDescription>
              Reference ID: <code className="font-mono-tech text-[var(--ink-primary)]">{receipt.id}</code> · Logged{" "}
              {new Date(receipt.createdAt).toLocaleString()}
            </CardDescription>
          </CardHeader>
        </Card>
      ) : (
        <Card>
          <CardHeader><CardTitle>Submit a Grievance or Data Request</CardTitle></CardHeader>
          <CardContent>
            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-1">
                  <label htmlFor="grv-email" className="text-xs font-mono-tech text-[var(--ink-secondary)]">Your Email</label>
                  <Input id="grv-email" type="email" required value={contactEmail} onChange={(e) => setContactEmail(e.target.value)} />
                </div>
                <div className="space-y-1">
                  <label htmlFor="grv-cat" className="text-xs font-mono-tech text-[var(--ink-secondary)]">Category</label>
                  <select
                    id="grv-cat"
                    value={category}
                    onChange={(e) => setCategory(e.target.value)}
                    className="h-10 w-full rounded-xl border border-[var(--border-soft)] bg-white px-3 text-sm text-[var(--ink-primary)]"
                  >
                    <option value="dpdp_data_rights">DPDP Data Access / Erasure</option>
                    <option value="takedown_safety">Urgent Safety / Privacy Takedown</option>
                    <option value="copyright">Copyright Notice</option>
                    <option value="moderation_appeal">Moderation Appeal</option>
                  </select>
                </div>
              </div>
              <div className="space-y-1">
                <label htmlFor="grv-subj" className="text-xs font-mono-tech text-[var(--ink-secondary)]">Subject</label>
                <Input id="grv-subj" required minLength={4} value={subject} onChange={(e) => setSubject(e.target.value)} />
              </div>
              <div className="space-y-1">
                <label htmlFor="grv-msg" className="text-xs font-mono-tech text-[var(--ink-secondary)]">Details</label>
                <Textarea id="grv-msg" required minLength={10} value={message} onChange={(e) => setMessage(e.target.value)} />
              </div>
              {error && (
                <div className="flex items-center gap-1.5 text-xs text-[var(--accent-coral)]">
                  <AlertCircle className="h-3.5 w-3.5" /> {error}
                </div>
              )}
              <Button type="submit">
                <Mail className="h-4 w-4" />
                Submit Grievance
              </Button>
            </form>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
