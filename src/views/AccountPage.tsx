"use client";

import { useAuth } from "@/context/AuthContext";
import { FormEvent, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export function AccountPage({ mode }: { mode: "login" | "signup" }) {
  const { user, loading, login, signup, pendingVerifyEmail, clearPendingVerify, resendVerification } = useAuth();
  const [resent, setResent] = useState(false);
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const isSignup = mode === "signup";

  if (!loading && user) {
    router.replace("/");
    return null;
  }

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setError(null);
    setBusy(true);
    const message = isSignup
      ? await signup({ email, username, password })
      : await login({ login: email, password });
    setBusy(false);
    if (message) setError(message);
  };

  if (pendingVerifyEmail) {
    return (
      <div className="flex min-h-svh items-center justify-center bg-background px-4 py-8">
        <div className="w-full max-w-md space-y-4 rounded-2xl border border-border bg-card p-6 shadow-sm">
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-primary">Pip Pals</p>
          <h1 className="text-2xl font-semibold">Check your email</h1>
          <p className="text-sm text-muted-foreground">
            We sent a confirmation link to <span className="font-medium text-foreground">{pendingVerifyEmail}</span>.
            Open it to prove this is your real email. You can log in after that.
          </p>
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={async () => {
                await resendVerification(pendingVerifyEmail);
                setResent(true);
              }}
            >
              Send link again
            </Button>
            <Button type="button" variant="ghost" onClick={() => { clearPendingVerify(); setResent(false); }}>
              Use a different email
            </Button>
          </div>
          {resent && <p className="text-sm text-muted-foreground">If the account is waiting, a new link was sent.</p>}
        </div>
      </div>
    );
  }

  return (
    <div className="flex min-h-svh items-center justify-center bg-background px-4 py-8">
      <div className="grid w-full max-w-3xl gap-4 md:grid-cols-[1.1fr_0.9fr]">
        <aside className="rounded-2xl border border-primary/30 bg-primary/10 p-6">
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-primary">Optional</p>
          <h2 className="mt-2 text-xl font-semibold">Sign up only if you want to save history</h2>
          <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
            You can use every tool free without an account. Sign up only when you want your history saved privately to your account.
          </p>
          <Button asChild variant="outline" className="mt-5">
            <Link href="/">Continue without account</Link>
          </Button>
        </aside>
        <form onSubmit={submit} className="w-full space-y-4 rounded-2xl border border-border bg-card p-6 shadow-sm">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-primary">Pip Pals</p>
            <h1 className="mt-1 text-2xl font-semibold">{isSignup ? "Create account" : "Log in"}</h1>
            <p className="mt-1 text-sm text-muted-foreground">
              Optional — for saving history across devices.
            </p>
          </div>

          <div className="space-y-2">
            <Label htmlFor="email">{isSignup ? "Email" : "Email or username"}</Label>
            <Input
              id="email"
              type={isSignup ? "email" : "text"}
              autoComplete={isSignup ? "email" : "username"}
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              required
            />
          </div>

          {isSignup && (
            <div className="space-y-2">
              <Label htmlFor="username">Username</Label>
              <Input
                id="username"
                autoComplete="username"
                value={username}
                onChange={(event) => setUsername(event.target.value)}
                required
              />
            </div>
          )}

          <div className="space-y-2">
            <Label htmlFor="password">Password</Label>
            <Input
              id="password"
              type="password"
              autoComplete={isSignup ? "new-password" : "current-password"}
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              required
              minLength={8}
            />
          </div>

          {error && <p className="text-sm text-destructive">{error}</p>}

          <Button type="submit" className="w-full" disabled={busy}>
            {busy ? "Please wait…" : isSignup ? "Sign up" : "Log in"}
          </Button>

          <p className="text-center text-sm text-muted-foreground">
            {isSignup ? (
              <>
                Already have an account?{" "}
                <Link href="/login" className="font-medium text-primary hover:underline">
                  Log in
                </Link>
              </>
            ) : (
              <>
                Need an account?{" "}
                <Link href="/signup" className="font-medium text-primary hover:underline">
                  Sign up
                </Link>
              </>
            )}
          </p>
        </form>
      </div>
    </div>
  );
}
