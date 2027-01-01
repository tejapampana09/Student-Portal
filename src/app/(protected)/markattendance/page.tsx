"use client";

import { useState, useMemo, useEffect, useCallback } from "react";
import { useToast } from "@/hooks/utils/useToast";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Loader2, Fingerprint, Users, CheckCircle2, Mic, X } from "lucide-react";
import API from "@/lib/api/axiosClient";
import { useSessionValidator } from "@/hooks/auth/useSessionValidator";
import { extractErrorMessage } from "@/shared/utils/functions";
import AttendanceCheckCard from "@/features/attendance/components/AttendanceCheckCard";
import VoiceAssistantModal from "@/features/voice/components/VoiceAssistantModal";
import { useLocalStorageContext } from "@/context/LocalStorageContext";
import { useSearchParams } from "next/navigation";

interface MultiSubmissionResult {
  username: string;
  success: boolean;
  message: string;
  autoRenewed?: boolean;
}

const KEEP_WARM_INTERVAL_MS = 8 * 60 * 1000;

const AttendanceCode = () => {
  const { toast } = useToast();
  const { sessionValid, sessionId } = useSessionValidator();
  const { profile, updateAccountsSessions } = useLocalStorageContext();

  const [attendanceCode, setAttendanceCode] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [warmingUsernames, setWarmingUsernames] = useState<string[]>([]);
  const [attendanceRefreshKey, setAttendanceRefreshKey] = useState(0);
  const [isVoiceOpen, setIsVoiceOpen] = useState(false);
  const [multiResults, setMultiResults] = useState<MultiSubmissionResult[]>([]);
  const searchParams = useSearchParams();

  useEffect(() => {
    if (searchParams?.get("voice") === "1") {
      setIsVoiceOpen(true);
    }
  }, [searchParams]);

  // Auto-hide transient submission status like SRM HRDSystem (6s success, 8s failure).
  useEffect(() => {
    if (multiResults.length === 0) return;
    const allGood = multiResults.every((r) => r.success);
    const id = setTimeout(() => setMultiResults([]), allGood ? 6000 : 8000);
    return () => clearTimeout(id);
  }, [multiResults]);

  const savedAccounts = useMemo(() => {
    return Array.isArray(profile.accounts) ? profile.accounts : [];
  }, [profile.accounts]);

  const [selectedUsernames, setSelectedUsernames] = useState<string[]>(() => {
    return savedAccounts.map((a: any) => a.username);
  });

  useEffect(() => {
    if (savedAccounts.length > 0) {
      setSelectedUsernames((prev) => {
        const validUsernames = savedAccounts.map((a: any) => a.username);
        const filtered = prev.filter((u) => validUsernames.includes(u));
        return filtered.length > 0 ? filtered : validUsernames;
      });
    }
  }, [savedAccounts]);

  // Silent background pre-warm for all saved accounts (zero popups, zero manual reconnect)
  const warmSessionsSilently = useCallback(async (targetUsernames?: string[]) => {
    const usernames = targetUsernames && targetUsernames.length > 0
      ? targetUsernames
      : savedAccounts.map((a: any) => a.username);
    if (usernames.length === 0) return;

    setWarmingUsernames(usernames);
    try {
      const res = await API.post("/srmapi/initiate/multi-session", { usernames });
      const results = res.data?.results || [];
      const updates: { username: string; sessionId: string; sessionTime: string }[] = [];
      results.forEach((r: any) => {
        if (r.success && r.sessionId) {
          updates.push({
            username: r.username,
            sessionId: r.sessionId,
            sessionTime: r.sessionTime,
          });
        }
      });
      if (updates.length > 0) {
        updateAccountsSessions(updates);
      }
    } catch {
      // Background keep-alive stays silent; submit path auto-recovers on demand.
    } finally {
      setWarmingUsernames([]);
    }
  }, [savedAccounts, updateAccountsSessions]);

  const accountKey = useMemo(
    () => savedAccounts.map((a: any) => a.username).join(","),
    [savedAccounts]
  );

  useEffect(() => {
    if (!accountKey) return;
    const usernames = accountKey.split(",").filter(Boolean);
    void warmSessionsSilently(usernames);
    const id = setInterval(() => {
      if (typeof document !== "undefined" && document.visibilityState === "hidden") return;
      void warmSessionsSilently(usernames);
    }, KEEP_WARM_INTERVAL_MS);
    return () => clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [accountKey]);

  const isValidCodeFormat = (code: string) => /^[A-Z]\d{6}$/.test(code);

  const toggleAccountSelection = (username: string) => {
    setMultiResults([]);
    setSelectedUsernames((prev) =>
      prev.includes(username) ? prev.filter((u) => u !== username) : [...prev, username]
    );
  };

  const handleSubmitCode = async () => {
    const code = attendanceCode.trim();
    if (!code) {
      toast({ title: "Error", description: "Please enter attendance code.", variant: "destructive" });
      return;
    }
    if (!isValidCodeFormat(code)) {
      toast({
        title: "Invalid Format",
        description: "Code must start with a capital letter followed by 6 digits. e.g. A123456",
        variant: "destructive",
      });
      return;
    }

    const fallbackAccounts = savedAccounts.length > 0
      ? savedAccounts.filter((a: any) => selectedUsernames.includes(a.username))
      : [{ username: profile.username || profile.activeAccountId, sessionId }];

    if (!fallbackAccounts.length || !fallbackAccounts[0]?.username) {
      toast({ title: "Error", description: "Please select at least one account.", variant: "destructive" });
      return;
    }

    setIsLoading(true);
    setMultiResults([]);

    try {
      // Read freshest cached sessionIds from localStorage before firing parallel requests
      let currentAccounts = savedAccounts;
      try {
        const rawProfile = typeof window !== "undefined" ? localStorage.getItem("profile") : null;
        if (rawProfile) {
          const parsed = JSON.parse(rawProfile);
          if (Array.isArray(parsed.accounts)) currentAccounts = parsed.accounts;
        }
      } catch {}

      const sessionUpdates: { username: string; sessionId: string; sessionTime: string }[] = [];

      // Fire all selected accounts in parallel immediately; server auto-reconnects any expired session transparently
      const promises = fallbackAccounts.map(async (acc: any) => {
        const updatedAcc = currentAccounts.find((a: any) => a.username === acc.username) || acc;
        const accSessionId = updatedAcc.sessionId || (updatedAcc.username === profile.activeAccountId ? sessionId : "");

        try {
          const res = await API.post(`/srmapi/attendance/mark`, {
            code,
            sessionid: accSessionId,
            username: acc.username,
          });

          if (res.data?.renewedSession) {
            sessionUpdates.push({
              username: acc.username,
              sessionId: res.data.renewedSession.sessionId,
              sessionTime: res.data.renewedSession.sessionTime,
            });
          }

          return {
            username: acc.username,
            success: !!res.data?.success,
            message: res.data?.message || (res.data?.success ? "Attendance Captured Successfully!" : "Failed to mark attendance"),
            autoRenewed: !!res.data?.renewedSession,
          };
        } catch (err: any) {
          return {
            username: acc.username,
            success: false,
            message: extractErrorMessage(err) || "Failed to mark attendance",
          };
        }
      });

      const results = await Promise.all(promises);
      setMultiResults(results);

      if (sessionUpdates.length > 0) {
        updateAccountsSessions(sessionUpdates);
      }

      const successCount = results.filter((r) => r.success).length;
      if (successCount === results.length) {
        toast({
          title: "Attendance Captured!",
          description: `Successfully marked attendance for all ${results.length} account(s)!`,
        });
      } else if (successCount > 0) {
        toast({
          title: "Partially Captured",
          description: `Marked for ${successCount} of ${results.length} account(s). Check details below.`,
        });
      } else {
        toast({
          variant: "destructive",
          title: "Failed",
          description: results[0]?.message || "Could not mark attendance.",
        });
      }

      setAttendanceRefreshKey((k) => k + 1);
    } catch (err: any) {
      toast.error(extractErrorMessage(err));
    } finally {
      setIsLoading(false);
      setAttendanceCode("");
    }
  };

  return (
    <div className="flex flex-col gap-6 max-w-lg mx-auto w-full pb-28 pt-2">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-foreground font-sans">
            Mark Attendance
          </h1>
          <p className="text-xs text-muted-foreground mt-0.5">
            Enter code announced in class
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setIsVoiceOpen(true)}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-gradient-to-r from-blue-600/15 via-cyan-500/15 to-indigo-600/15 text-blue-600 dark:text-cyan-300 border border-blue-500/30 hover:border-blue-500/60 font-semibold text-xs transition-all shadow-xs active:scale-95"
            title="Voice Assistant & Siri Shortcuts"
          >
            <Mic className="h-3.5 w-3.5" />
            <span>Voice / Siri</span>
          </button>

          {savedAccounts.length > 1 && (
            <span className="text-[11px] font-semibold px-2.5 py-1 rounded-full bg-blue-500/10 text-blue-600 dark:text-blue-400 border border-blue-500/20 flex items-center gap-1">
              <Users className="h-3 w-3" />
              <span>Multi-Account ({savedAccounts.length})</span>
            </span>
          )}
        </div>
      </div>

      {/* Direct code entry — always ready with silent background auto-reconnect */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void handleSubmitCode();
        }}
        className="flex flex-col gap-4 mt-2"
      >
        {savedAccounts.length > 1 && (
          <div className="flex flex-col gap-2.5 p-3.5 rounded-2xl bg-muted/40 border border-border/60">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-foreground flex items-center gap-1.5">
                <Users className="h-3.5 w-3.5 text-blue-500" />
                <span>Submit for Accounts ({selectedUsernames.length}/{savedAccounts.length})</span>
              </span>

              <button
                type="button"
                onClick={() => {
                  setMultiResults([]);
                  if (selectedUsernames.length === savedAccounts.length) {
                    setSelectedUsernames([profile.activeAccountId || savedAccounts[0]?.username]);
                  } else {
                    setSelectedUsernames(savedAccounts.map((a: any) => a.username));
                  }
                }}
                className="text-[11px] text-blue-600 dark:text-blue-400 hover:underline font-medium"
              >
                {selectedUsernames.length === savedAccounts.length ? "Only Active" : "Select All"}
              </button>
            </div>

            <div className="flex flex-wrap gap-2 pt-1">
              {savedAccounts.map((acc: any) => {
                const isSelected = selectedUsernames.includes(acc.username);
                const isActive = acc.username === profile.activeAccountId;
                const isWarming = warmingUsernames.includes(acc.username);

                return (
                  <button
                    key={acc.id || acc.username}
                    type="button"
                    onClick={() => toggleAccountSelection(acc.username)}
                    className={`flex items-center gap-2 px-3 py-1.5 rounded-xl text-xs font-mono transition-all border ${
                      isSelected
                        ? "bg-blue-600 text-white border-blue-600 font-bold shadow-xs"
                        : "bg-background text-muted-foreground border-border/80 hover:text-foreground"
                    }`}
                  >
                    <span
                      className={`h-1.5 w-1.5 rounded-full ${
                        isWarming ? "bg-amber-300 animate-pulse" : "bg-emerald-400"
                      }`}
                    />
                    <span>{acc.username}</span>
                    {isActive && <span className="text-[9px] opacity-80 font-sans">(You)</span>}
                  </button>
                );
              })}
            </div>

            <div className="pt-1 border-t border-border/40 mt-1">
              <span className="text-[11px] text-emerald-600 dark:text-emerald-400 flex items-center gap-1 font-medium">
                {warmingUsernames.length > 0 ? (
                  <>
                    <Loader2 className="h-3 w-3 animate-spin" />
                    <span className="text-muted-foreground">Keeping accounts ready in background…</span>
                  </>
                ) : (
                  <>
                    <CheckCircle2 className="h-3 w-3" />
                    <span>Auto-reconnect active — just enter code &amp; submit</span>
                  </>
                )}
              </span>
            </div>
          </div>
        )}

        <div className="flex flex-col gap-2">
          <label
            htmlFor="attendance-code"
            className="text-[11px] font-bold tracking-wider text-muted-foreground uppercase select-none"
          >
            Attendance Code
          </label>

          <Input
            id="attendance-code"
            placeholder="A 1 2 3 4 5 6"
            value={attendanceCode}
            onChange={(e) => {
              setMultiResults([]);
              const value = e.target.value.toUpperCase();
              const firstChar = value.charAt(0).replace(/[^A-Z]/g, "");
              const digits = value.slice(1).replace(/[^0-9]/g, "").slice(0, 6);
              setAttendanceCode(firstChar + digits);
            }}
            disabled={isLoading}
            className="h-14 sm:h-15 rounded-2xl border border-border/80 bg-background text-center text-lg sm:text-xl font-bold font-mono tracking-[0.35em] placeholder:tracking-[0.35em] placeholder:text-muted-foreground/35 uppercase shadow-sm focus-visible:ring-2 focus-visible:ring-primary/30"
            maxLength={7}
            autoComplete="off"
          />
        </div>

        <Button
          type="submit"
          disabled={isLoading}
          className="w-full h-12 sm:h-13 rounded-2xl bg-[#0f172a] hover:bg-[#1e293b] text-white dark:bg-[#1e293b] dark:text-white dark:hover:bg-[#334155] font-bold tracking-wider text-xs sm:text-sm uppercase flex items-center justify-center gap-2 shadow-sm active:scale-[0.99] transition-all"
        >
          {isLoading ? (
            <Loader2 className="h-4 w-4 animate-spin text-white" />
          ) : (
            <Fingerprint className="h-4 w-4 text-white" />
          )}
          <span>
            {savedAccounts.length > 1 && selectedUsernames.length > 1
              ? `MARK ATTENDANCE (${selectedUsernames.length} ACCOUNTS)`
              : "MARK ATTENDANCE"}
          </span>
        </Button>

        {multiResults.length > 0 && (
          <div className="flex flex-col gap-2 p-3.5 rounded-2xl border border-border/60 bg-card divide-y divide-border/40">
            <div className="flex items-center justify-between pb-1">
              <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                Submission Status
              </p>
              <button
                type="button"
                onClick={() => setMultiResults([])}
                className="text-muted-foreground hover:text-foreground transition-colors"
                aria-label="Dismiss submission status"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
            {multiResults.map((res) => (
              <div key={res.username} className="flex items-center justify-between gap-3 pt-2">
                <div className="flex items-center gap-2 min-w-0">
                  <span
                    className={`h-2 w-2 rounded-full shrink-0 ${
                      res.success ? "bg-emerald-500" : "bg-red-500"
                    }`}
                  />
                  <span className="text-xs font-mono font-bold text-foreground">
                    {res.username}
                  </span>
                  <span className="text-[11px] text-muted-foreground truncate">
                    {res.message}
                  </span>
                </div>

                <span
                  className={`text-[10px] font-bold px-2 py-0.5 rounded-full shrink-0 ${
                    res.success
                      ? "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400"
                      : "bg-red-500/15 text-red-600 dark:text-red-400"
                  }`}
                >
                  {res.success ? "Success" : "Failed"}
                </span>
              </div>
            ))}
          </div>
        )}
      </form>

      <div className="border-t border-border/60 my-2" />

      <AttendanceCheckCard
        sessionValid={sessionValid}
        sessionId={sessionId}
        refreshKey={attendanceRefreshKey}
      />

      <VoiceAssistantModal
        isOpen={isVoiceOpen}
        onClose={() => setIsVoiceOpen(false)}
      />
    </div>
  );
};

export default AttendanceCode;
