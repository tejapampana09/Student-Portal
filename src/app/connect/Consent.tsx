"use client";

import { useState, type FormEvent } from "react";
import { BookOpen, CalendarDays, GraduationCap, ShieldCheck } from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { useLocalStorageContext } from "@/context/LocalStorageContext";
import { handleRegNumberChange } from "@/shared/utils/functions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

type Props = { provider: string; requestId: string; days: number };

export default function Consent({ provider, requestId, days }: Props) {
  const { login, activeAccountId } = useAuth();
  const { ready } = useLocalStorageContext();
  const [account, setAccount] = useState<string>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function respond(allow: boolean, form?: HTMLFormElement) {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      const headers = new Headers({ "Content-Type": "application/json" });
      if (allow && form) {
        const data = new FormData(form);
        const result = await login(String(data.get("account")), String(data.get("password")), false, requestId);
        if (!result?.success || !result.accessToken) {
          setError("Could not verify your sign-in. Check your details or try again when the university portal is online.");
          setBusy(false);
          return;
        }
        headers.set("Authorization", "Bearer " + result.accessToken);
      }
      const response = await fetch("/api/mcp/consent", {
        method: "POST", headers, body: JSON.stringify({ requestId, allow }),
      });
      if (!response.ok) throw new Error();
      window.location.replace((await response.json()).redirect);
    } catch {
      setError("Could not finish this request. Restart the connection from " + provider + ".");
      setBusy(false);
    }
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void respond(true, event.currentTarget);
  }

  return (
    <main className="relative z-10 mx-auto flex min-h-dvh w-full max-w-lg items-center px-4 py-8">
      <section className="w-full space-y-5 rounded-3xl border border-border bg-background/90 p-6 shadow-xl backdrop-blur-lg sm:p-8">
        <p className="flex items-center gap-2 text-sm font-semibold text-university-600 dark:text-university-400">
          <GraduationCap className="size-5" /> SRMAP Student Portal
        </p>
        <div className="space-y-2">
          <h1 className="text-2xl font-bold">Connect to {provider}?</h1>
          <p className="text-sm text-muted-foreground">Allow {provider} to read these records for the account below.</p>
        </div>
        <ul className="space-y-3 rounded-2xl bg-muted/70 p-4 text-sm">
          <li className="flex items-center gap-3"><BookOpen className="size-4" /> Attendance, courses and CGPA</li>
          <li className="flex items-center gap-3"><CalendarDays className="size-4" /> Class times and rooms</li>
        </ul>
        <p className="text-sm text-muted-foreground">
          {provider} cannot change records or mark attendance. Access ends after {days} days or when you sign out of this session.
          Disconnect earlier in Settings → AI connections.
        </p>
        <form onSubmit={submit} className="space-y-4">
          <label className="block space-y-1.5 text-sm font-medium">
            <span>Registration ID</span>
            <Input name="account" autoComplete="username" required value={account ?? activeAccountId ?? ""}
              onChange={e => setAccount(handleRegNumberChange(e))} disabled={!ready || busy} />
          </label>
          <label className="block space-y-1.5 text-sm font-medium">
            <span>Portal password</span>
            <Input name="password" autoComplete="current-password" required type="password" disabled={busy} />
          </label>
          <p className="flex items-start gap-2 text-xs text-muted-foreground">
            <ShieldCheck className="size-4 shrink-0" /> Sign in again to confirm. Your password stays out of {provider}.
          </p>
          {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
          <div className="flex gap-3">
            <Button variant="outline" type="button" disabled={busy} onClick={() => void respond(false)}>Cancel</Button>
            <Button className="flex-1" disabled={!ready || busy} type="submit">
              {busy ? "Please wait…" : "Sign in and allow"}
            </Button>
          </div>
        </form>
      </section>
    </main>
  );
}
