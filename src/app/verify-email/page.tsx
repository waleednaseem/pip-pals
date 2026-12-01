"use client";

import { Suspense, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/context/AuthContext";

function VerifyInner() {
  const params = useSearchParams();
  const router = useRouter();
  const { verifyEmailToken } = useAuth();
  const token = params.get("token") || "";
  const [state, setState] = useState<"working" | "ok" | "error">("working");
  const [message, setMessage] = useState("");
  const ran = useRef(false);

  useEffect(() => {
    if (ran.current) return;
    ran.current = true;
    if (!token) {
      setState("error");
      setMessage("This link has no token.");
      return;
    }
    void verifyEmailToken(token).then((error) => {
      if (error) {
        setState("error");
        setMessage(error);
      } else {
        setState("ok");
        setTimeout(() => router.replace("/?tab=kanban"), 1200);
      }
    });
  }, [token, verifyEmailToken, router]);

  return (
    <div className="flex min-h-svh items-center justify-center bg-background px-4 py-8">
      <div className="w-full max-w-md space-y-3 rounded-2xl border border-border bg-card p-6 text-center shadow-sm">
        {state === "working" && <p className="text-sm text-muted-foreground">Confirming your email…</p>}
        {state === "ok" && (
          <>
            <h1 className="text-xl font-semibold">Email confirmed</h1>
            <p className="text-sm text-muted-foreground">You are signed in. Taking you to the app…</p>
          </>
        )}
        {state === "error" && (
          <>
            <h1 className="text-xl font-semibold">Could not confirm</h1>
            <p className="text-sm text-destructive">{message}</p>
            <Button asChild variant="outline">
              <Link href="/login">Go to log in</Link>
            </Button>
          </>
        )}
      </div>
    </div>
  );
}

export default function VerifyEmailPage() {
  return (
    <Suspense fallback={null}>
      <VerifyInner />
    </Suspense>
  );
}
