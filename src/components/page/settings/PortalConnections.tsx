"use client";

import { useEffect, useState } from "react";
import { Check, Copy, Plug } from "lucide-react";
import { Button } from "@/components/ui/button";
import API from "@/lib/api/axiosClient";

type Connections = { resource: string; linked: string[] };

export default function PortalConnections() {
  const [data, setData] = useState<Connections>();
  const [message, setMessage] = useState("");
  const [copied, setCopied] = useState(false);
  const [busy, setBusy] = useState("");

  useEffect(() => {
    const controller = new AbortController();
    API.get<Connections>("/mcp/connections", { signal: controller.signal })
      .then(response => setData(response.data))
      .catch(() => {
        if (!controller.signal.aborted) setMessage("Connections are unavailable. Check the portal configuration or sign in again.");
      });
    return () => controller.abort();
  }, []);

  async function disconnect(provider: string) {
    setBusy(provider);
    try {
      await API.delete("/mcp/connections", { params: { provider } });
      setData(current => current && { ...current, linked: current.linked.filter(item => item !== provider) });
      setMessage(provider + " disconnected for this student.");
    } catch {
      setMessage("Unable to disconnect. Please try again.");
    } finally {
      setBusy("");
    }
  }

  async function copy() {
    if (!data) return;
    try {
      await navigator.clipboard.writeText(data.resource);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      setMessage("Select and copy the server URL above.");
    }
  }

  return (
    <div className="space-y-3 px-4 py-4">
      <h3 className="flex items-center gap-2 text-sm font-semibold"><Plug className="size-4" /> ChatGPT and Claude</h3>
      <p className="text-sm text-muted-foreground">
        Read attendance, class times, courses and CGPA in chat. Add this server in ChatGPT Plugins or Claude Connectors.
        Choose OAuth and automatic registration (DCR), then sign in on this portal.
      </p>
      {data && <>
        <div className="flex items-center gap-2 rounded-lg border border-border bg-muted/50 px-3 py-2">
          <code className="min-w-0 flex-1 select-all break-all text-xs">{data.resource}</code>
          <Button type="button" size="sm" variant="outline" onClick={copy}>
            {copied ? <Check className="size-4" /> : <Copy className="size-4" />} {copied ? "Copied" : "Copy"}
          </Button>
        </div>
        {["ChatGPT", "Claude"].map(provider => (
          <div key={provider} className="flex min-h-9 items-center justify-between gap-3 text-sm">
            <span className="font-medium">{provider}</span>
            {data.linked.includes(provider)
              ? <Button size="sm" variant="outline" type="button" disabled={!!busy} onClick={() => disconnect(provider)}>
                  {busy === provider ? "Disconnecting…" : "Disconnect"}
                </Button>
              : <span className="text-xs text-muted-foreground">Not connected</span>}
          </div>
        ))}
      </>}
      <p className="text-xs text-muted-foreground" role="status">{message || (!data && "Checking connections…")}</p>
    </div>
  );
}
