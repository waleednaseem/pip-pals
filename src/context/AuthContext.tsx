"use client";

import { clearLocalAppData, disableCloudSync, loadUserHistory } from "@/lib/appHistory";
import { refreshDailyRates } from "@/utils/exchangeRates";
import { authHeaders, setSessionToken } from "@/lib/session";
import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from "react";

export type AccountUser = {
  email: string;
  username: string;
};

type AuthContextValue = {
  user: AccountUser | null;
  loading: boolean;
  historyReady: boolean;
  pendingVerifyEmail: string | null;
  clearPendingVerify: () => void;
  resendVerification: (email: string) => Promise<void>;
  verifyEmailToken: (token: string) => Promise<string | null>;
  signup: (input: { email: string; username: string; password: string }) => Promise<string | null>;
  login: (input: { login: string; password: string }) => Promise<string | null>;
  logout: () => Promise<void>;
};

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

async function postAccount(url: string, body: unknown) {
  const response = await fetch(url, {
    method: "POST",
    credentials: "include",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const data = await response.json().catch(() => ({}));
  if (data?.needsVerification && typeof data.email === "string") {
    return {
      user: null as AccountUser | null,
      error: data.ok ? null : (data.error as string),
      pendingEmail: data.email as string,
    };
  }
  if (!response.ok || !data?.ok || !data?.user) {
    return {
      user: null as AccountUser | null,
      error: data?.error || "Something went wrong.",
      pendingEmail: null as string | null,
    };
  }
  if (typeof data.token === "string" && data.token) setSessionToken(data.token);
  return { user: data.user as AccountUser, error: null as string | null, pendingEmail: null as string | null };
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AccountUser | null>(null);
  const [loading, setLoading] = useState(true);
  const [historyReady, setHistoryReady] = useState(false);
  const [pendingVerifyEmail, setPendingVerifyEmail] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const response = await fetch("/api/auth/me", {
          credentials: "include",
          headers: authHeaders(),
        });
        const data = await response.json().catch(() => ({}));
        if (!cancelled && response.ok && data?.ok && data.user) setUser(data.user);
        else if (!cancelled) setSessionToken(null);
      } catch {
        /* guest mode — app still works offline / without API */
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!user) {
      setHistoryReady(true);
      return;
    }
    let cancelled = false;
    setHistoryReady(false);
    void loadUserHistory()
      .then(() => refreshDailyRates())
      .finally(() => {
        if (!cancelled) setHistoryReady(true);
      });
    return () => {
      cancelled = true;
    };
  }, [user]);

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      loading,
      historyReady,
      pendingVerifyEmail,
      clearPendingVerify: () => setPendingVerifyEmail(null),
      resendVerification: async (email) => {
        await fetch("/api/auth/resend", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ email }),
        }).catch(() => {});
      },
      verifyEmailToken: async (token) => {
        const result = await postAccount("/api/auth/verify", { token });
        if (result.user) setUser(result.user);
        return result.error;
      },
      signup: async (input) => {
        const result = await postAccount("/api/auth/signup", input);
        if (result.pendingEmail) setPendingVerifyEmail(result.pendingEmail);
        if (result.user) setUser(result.user);
        return result.error;
      },
      login: async (input) => {
        const result = await postAccount("/api/auth/login", input);
        if (result.pendingEmail) setPendingVerifyEmail(result.pendingEmail);
        if (result.user) setUser(result.user);
        return result.error;
      },
      logout: async () => {
        clearLocalAppData();
        disableCloudSync();
        setUser(null);
        await fetch("/api/auth/logout", {
          method: "POST",
          credentials: "include",
          headers: authHeaders(),
        }).catch(() => {});
        setSessionToken(null);
      },
    }),
    [user, loading, historyReady, pendingVerifyEmail]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used within AuthProvider");
  return ctx;
}
