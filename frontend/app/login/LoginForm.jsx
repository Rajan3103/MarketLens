"use client";
// The login box: password (with a show / hide eye), Log in button with a spinner, the error text, and a
// countdown after too many wrong passwords. After logging in you go back to the page you wanted (?next=).
// When no password is set (DASHBOARD_PASSWORD empty) or you are already logged in, it skips straight there.
import { ChartNoAxesCombined, Eye, EyeOff, Loader2, LogIn } from "lucide-react";
import { useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { apiGet, apiPost } from "@/lib/api";
import { safeNext, waitSeconds } from "@/lib/auth";

// Open the page you wanted with a full page load, so no answer cached before the login is kept.
function goTo(next) {
  window.location.assign(next);
}

// The countdown after too many wrong passwords: seconds left, going down by one every second.
function useCountdown() {
  const [left, setLeft] = useState(0);
  useEffect(() => {
    if (left <= 0) return undefined;
    const timer = setTimeout(() => setLeft(left - 1), 1000);
    return () => clearTimeout(timer);
  }, [left]);
  return [left, setLeft];
}

export default function LoginForm() {
  const next = safeNext(useSearchParams().get("next") || "/modules");
  const [checking, setChecking] = useState(true);    // asking the API whether a login is needed at all
  const [password, setPassword] = useState("");
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [wait, setWait] = useCountdown();
  const box = useRef(null);

  // No password set, or already logged in: skip this page.
  useEffect(() => {
    let alive = true;
    apiGet("auth/me")
      .then((me) => {
        if (!alive) return;
        if (!me.password_set || me.logged_in) goTo(next);
        else setChecking(false);
      })
      .catch((err) => {
        if (!alive) return;
        setError(err.message);                       // e.g. "Cannot reach the MarketLens API ..."
        setChecking(false);
      });
    return () => { alive = false; };
  }, [next]);

  // Send the password; on success go to the page you wanted.
  async function submit(event) {
    event.preventDefault();
    if (!password) {
      setError("Type the password.");
      box.current?.focus();
      return;
    }
    setBusy(true);
    setError("");
    try {
      await apiPost("auth/login", { password });
      goTo(next);
    } catch (err) {
      if (err.status === 429) setWait(waitSeconds(err.message) || 60);
      else setError(err.message);
      setPassword("");
      setBusy(false);
      box.current?.focus();
    }
  }

  const message = wait > 0 ? `Too many wrong passwords. Try again in ${wait} second${wait === 1 ? "" : "s"}.` : error;
  const blocked = busy || checking || wait > 0;

  return (
    <Card className="w-full max-w-sm">
      <CardHeader className="items-center text-center">
        <span className="mx-auto mb-2 flex size-12 items-center justify-center rounded-xl bg-primary text-primary-foreground">
          <ChartNoAxesCombined className="size-6" aria-hidden="true" />
        </span>
        <CardTitle className="text-xl">MarketLens</CardTitle>
        <CardDescription>Log in to open the dashboard</CardDescription>
      </CardHeader>
      <CardContent>
        <form onSubmit={submit} className="space-y-4" noValidate>
          <div className="space-y-2">
            <Label htmlFor="password">Password</Label>
            <div className="relative">
              <Input id="password" ref={box} type={show ? "text" : "password"} value={password} autoFocus
                autoComplete="current-password" onChange={(e) => setPassword(e.target.value)} disabled={checking}
                aria-invalid={Boolean(message)} aria-describedby={message ? "login-error" : "login-help"}
                className="pr-10" />
              <Button type="button" variant="ghost" size="icon-sm" onClick={() => setShow(!show)}
                className="absolute top-1/2 right-1 -translate-y-1/2 text-muted-foreground"
                aria-label={show ? "Hide the password" : "Show the password"} aria-pressed={show}>
                {show ? <EyeOff aria-hidden="true" /> : <Eye aria-hidden="true" />}
              </Button>
            </div>
            {message && <p id="login-error" role="alert" className="text-sm text-loss">{message}</p>}
          </div>
          <Button type="submit" className="w-full" size="lg" disabled={blocked}>
            {busy || checking ? <Loader2 className="animate-spin" aria-hidden="true" /> : <LogIn aria-hidden="true" />}
            {checking ? "Checking…" : busy ? "Logging in…" : "Log in"}
          </Button>
          <p id="login-help" className="text-center text-xs text-muted-foreground">
            The password is <code className="font-mono">DASHBOARD_PASSWORD</code> in <code className="font-mono">.env</code>
          </p>
        </form>
      </CardContent>
    </Card>
  );
}
