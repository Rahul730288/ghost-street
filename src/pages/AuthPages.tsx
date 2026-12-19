import React, { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { KeyRound, ShieldAlert, UserPlus } from "lucide-react";
import { ghostApi } from "@/lib/api";
import { useAuth } from "@/context/AuthContext";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";

export function LoginPage() {
  const navigate = useNavigate();
  const { setUser, refreshSession, hasAdminAccount } = useAuth();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // First-run local admin setup state (uses operator-supplied terminal bootstrap token, never hard-coded!)
  const [showAdminBootstrap, setShowAdminBootstrap] = useState(false);
  const [adminToken, setAdminToken] = useState("");
  const [adminName, setAdminName] = useState("Lead Archivist");

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      const profile = await ghostApi.login(email, password);
      try {
        sessionStorage.setItem("vanrah_sensor_prompt_pending", "1");
      } catch {
        // ignore storage errors
      }
      setUser(profile);
      await refreshSession();
      navigate("/radar");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Login failed");
    } finally {
      setBusy(false);
    }
  }

  async function handleLocalDemoExplorer() {
    setError(null);
    setBusy(true);
    try {
      const profile = await ghostApi.loginDevExplorer();
      setUser(profile);
      navigate("/radar");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Dev explorer sign-in unavailable");
    } finally {
      setBusy(false);
    }
  }

  async function handleAdminBootstrap(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      const profile = await ghostApi.bootstrapAdmin({
        email,
        password,
        displayName: adminName,
        bootstrapToken: adminToken,
      });
      setUser(profile);
      await refreshSession();
      navigate("/admin");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Admin bootstrap failed");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mx-auto max-w-md px-4 py-14 space-y-6">
      <Card>
        <CardHeader>
          <Badge variant="muted" className="w-fit mb-2">Your Account</Badge>
          <CardTitle className="text-3xl">Sign in to Vanrah</CardTitle>
          <CardDescription>
            Save discoveries, drop voices with custom timers &amp; live weather seals, and download backups.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {error && (
            <div role="alert" className="rounded-xl border border-red-500/35 bg-red-500/10 p-3 text-xs text-red-600">
              {error}
            </div>
          )}

          <form onSubmit={showAdminBootstrap ? handleAdminBootstrap : handleSubmit} className="space-y-4">
            <div className="space-y-1.5">
              <label htmlFor="login-email" className="text-xs font-semibold text-[var(--ink-secondary)]">
                Email Address
              </label>
              <Input
                id="login-email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="login-password" className="text-xs font-semibold text-[var(--ink-secondary)]">
                Password
              </label>
              <Input
                id="login-password"
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder={showAdminBootstrap ? "Min 10 characters" : "••••••••"}
              />
            </div>

            {showAdminBootstrap && (
              <div className="space-y-3 rounded-2xl border border-[#16A357]/30 bg-[var(--bg-subtle)] p-3">
                <p className="text-xs text-[var(--ink-primary)]">
                  Initial Admin Claim: paste the one-time token printed in your local server terminal
                  or set via <code className="font-mono-tech font-bold">GHOST_ADMIN_BOOTSTRAP_TOKEN</code>.
                </p>
                <div className="space-y-1.5">
                  <label htmlFor="admin-name" className="text-xs font-semibold text-[var(--ink-secondary)]">
                    Display Name
                  </label>
                  <Input
                    id="admin-name"
                    value={adminName}
                    onChange={(e) => setAdminName(e.target.value)}
                    required
                  />
                </div>
                <div className="space-y-1.5">
                  <label htmlFor="admin-token" className="text-xs font-semibold text-[var(--ink-secondary)]">
                    Bootstrap Token
                  </label>
                  <Input
                    id="admin-token"
                    value={adminToken}
                    onChange={(e) => setAdminToken(e.target.value)}
                    placeholder="Paste terminal bootstrap token"
                    required
                  />
                </div>
              </div>
            )}

            <Button type="submit" className="w-full" disabled={busy}>
              <KeyRound className="h-4 w-4" />
              {busy ? "Verifying..." : showAdminBootstrap ? "Claim Initial Admin Account" : "Sign In"}
            </Button>
          </form>

          {ghostApi.getMode() === "local" && (
            <div className="border-t border-[#262A27] pt-4 space-y-2">
              <Button
                type="button"
                variant="outline"
                className="w-full"
                disabled={busy}
                onClick={handleLocalDemoExplorer}
              >
                Local Dev: Sign in as Demo Explorer (User Role)
              </Button>

              {!hasAdminAccount && (
                <button
                  type="button"
                  onClick={() => setShowAdminBootstrap((v) => !v)}
                  className="w-full text-center text-xs text-[#E5A93B] hover:underline cursor-pointer pt-1"
                >
                  {showAdminBootstrap
                    ? "← Back to standard login"
                    : "First-run setup: Bootstrap Initial Admin Account"}
                </button>
              )}
            </div>
          )}

          <p className="text-center text-xs text-[var(--ink-secondary)] pt-2">
            New to Vanrah?{" "}
            <Link to="/register" className="font-semibold text-[var(--accent-coral)] hover:underline">
              Create an account
            </Link>
          </p>
        </CardContent>
      </Card>
    </div>
  );
}

export function RegisterPage() {
  const navigate = useNavigate();
  const { setUser, refreshSession } = useAuth();
  const [displayName, setDisplayName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [adultConfirmed, setAdultConfirmed] = useState(false);
  const [audioConsentDefault, setAudioConsentDefault] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setNotice(null);
    setBusy(true);
    try {
      const profile = await ghostApi.register({
        displayName,
        email,
        password,
        adultConfirmed,
        audioConsentDefault,
      });
      if (!profile) {
        setNotice("Account created! Check your email inbox to confirm your address, then sign in.");
        return;
      }
      setUser(profile);
      await refreshSession();
      navigate("/onboarding");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Registration failed");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mx-auto max-w-md px-4 py-14">
      <Card>
        <CardHeader>
          <Badge variant="rust" className="w-fit mb-2">18+ · Privacy First</Badge>
          <CardTitle className="text-3xl">Join Vanrah</CardTitle>
          <CardDescription>
            We collect only the minimum needed for your voices and discoveries — we never sell your location.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {error && (
            <div role="alert" className="mb-4 rounded-xl border border-red-500/35 bg-red-500/10 p-3 text-xs text-red-600">
              {error}
            </div>
          )}
          {notice && (
            <div role="status" className="mb-4 rounded-xl border border-[var(--accent-emerald)]/35 bg-[var(--accent-emerald)]/10 p-3 text-xs text-[var(--accent-emerald)]">
              {notice}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-1.5">
              <label htmlFor="reg-name" className="text-xs font-semibold text-[var(--ink-secondary)]">
                Display Name (Public Pseudonym)
              </label>
              <Input
                id="reg-name"
                required
                minLength={2}
                maxLength={60}
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                placeholder="e.g. OldBenchListener"
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="reg-email" className="text-xs font-semibold text-[var(--ink-secondary)]">
                Email Address (Private)
              </label>
              <Input
                id="reg-email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="reg-pw" className="text-xs font-semibold text-[var(--ink-secondary)]">
                Password (Min 8 characters)
              </label>
              <Input
                id="reg-pw"
                type="password"
                required
                minLength={8}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="At least 8 characters"
              />
            </div>

            <label className="flex items-start gap-2.5 text-xs text-[var(--ink-secondary)] cursor-pointer">
              <input
                type="checkbox"
                checked={adultConfirmed}
                onChange={(e) => setAdultConfirmed(e.target.checked)}
                className="mt-0.5 accent-[#16A357]"
                required
              />
              <span>
                I confirm I am at least <strong className="text-[var(--ink-primary)]">18 years old</strong> and
                agree to the draft{" "}
                <Link to="/legal/terms" className="font-semibold text-[var(--accent-coral)] underline">Terms</Link>,{" "}
                <Link to="/legal/privacy" className="font-semibold text-[var(--accent-coral)] underline">Privacy Policy</Link>, and{" "}
                <Link to="/legal/guidelines" className="font-semibold text-[var(--accent-coral)] underline">Community Guidelines</Link>.
              </span>
            </label>

            <label className="flex items-start gap-2.5 text-xs text-[var(--ink-secondary)] cursor-pointer">
              <input
                type="checkbox"
                checked={audioConsentDefault}
                onChange={(e) => setAudioConsentDefault(e.target.checked)}
                className="mt-0.5 accent-[#16A357]"
              />
              <span>
                I understand I may only upload original voice recordings or fully licensed/consented
                audio, with no non-consensual private recordings.
              </span>
            </label>

            <div className="flex items-start gap-2 rounded-xl bg-[var(--bg-subtle)] p-3 text-[11px] text-[var(--ink-secondary)]">
              <ShieldAlert className="h-4 w-4 text-[var(--accent-coral)] shrink-0 mt-0.5" />
              <span>
                Public registration grants standard explorer/creator access only. Moderator and
                administrator accounts cannot be created through signup.
              </span>
            </div>

            <Button type="submit" className="w-full" disabled={busy}>
              <UserPlus className="h-4 w-4" />
              {busy ? "Creating Account..." : "Create Account"}
            </Button>
          </form>

          <p className="mt-4 text-center text-xs text-[var(--ink-secondary)]">
            Already registered?{" "}
            <Link to="/login" className="font-semibold text-[var(--accent-coral)] hover:underline">
              Sign in
            </Link>
          </p>
        </CardContent>
      </Card>
    </div>
  );
}
