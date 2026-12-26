import React, { createContext, useCallback, useContext, useEffect, useState } from "react";
import { ghostApi, type LaunchZone, type UserProfile } from "@/lib/api";

interface AuthContextValue {
  user: UserProfile | null;
  loading: boolean;
  hasAdminAccount: boolean;
  earlyLaunchAutoPublish: boolean;
  launchZones: LaunchZone[];
  serverClockOffsetMs: number;
  backendError: string | null;
  refreshSession: () => Promise<void>;
  setUser: React.Dispatch<React.SetStateAction<UserProfile | null>>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [hasAdminAccount, setHasAdminAccount] = useState(true);
  const [earlyLaunchAutoPublish, setEarlyLaunchAutoPublish] = useState(false);
  const [launchZones, setLaunchZones] = useState<LaunchZone[]>([]);
  const [serverClockOffsetMs, setServerClockOffsetMs] = useState(0);
  const [backendError, setBackendError] = useState<string | null>(null);

  const refreshSession = useCallback(async () => {
    setLoading(true);
    setBackendError(null);
    try {
      const [health, me] = await Promise.all([
        ghostApi.health().catch((err) => {
          setBackendError(err?.message || "Backend service unavailable");
          return null;
        }),
        ghostApi.me().catch(() => null),
      ]);
      if (health) {
        const serverMs = new Date(health.serverNowUtc).getTime();
        if (!Number.isNaN(serverMs)) {
          setServerClockOffsetMs(serverMs - Date.now());
        }
        setHasAdminAccount(Boolean(health.hasAdminAccount));
        setEarlyLaunchAutoPublish(Boolean(health.earlyLaunchAutoPublish));
        setLaunchZones(health.launchZones || []);
      }
      setUser(me);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refreshSession();
  }, [refreshSession]);

  const logout = useCallback(async () => {
    await ghostApi.logout();
    setUser(null);
  }, []);

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        hasAdminAccount,
        earlyLaunchAutoPublish,
        launchZones,
        serverClockOffsetMs,
        backendError,
        refreshSession,
        setUser,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside AuthProvider");
  return ctx;
}
