"use client";

import { useState } from "react";
import { replayDelivery, resyncRepo } from "@/app/webhooks/actions";
import { RotateCw, RefreshCw } from "lucide-react";

export function ReplayButton({ deliveryId }: { deliveryId: string }) {
  const [pending, setPending] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleReplay() {
    setPending(true);
    setDone(false);
    setError(null);
    const result = await replayDelivery(deliveryId);
    setPending(false);
    if (!result.success) {
      setError(result.message);
      return;
    }
    setDone(true);
    setTimeout(() => setDone(false), 2500);
  }

  return (
    <div className="inline-flex flex-col items-end gap-1">
      <button
        onClick={handleReplay}
        disabled={pending}
        title="Replay this webhook delivery"
        className="btn-secondary !min-h-[30px] !px-2.5 !py-1 text-xs disabled:opacity-50"
      >
        <RotateCw className={`h-3 w-3 ${pending ? "animate-spin" : ""}`} />
        {pending ? "Replaying..." : done ? "Replayed!" : "Replay"}
      </button>
      {error && <span className="text-[11px]" style={{ color: "var(--red)" }}>{error}</span>}
    </div>
  );
}

export function ResyncRepoButton({
  installationId,
  repoFullName,
}: {
  installationId: string;
  repoFullName?: string;
}) {
  const [pending, setPending] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleResync() {
    setPending(true);
    setDone(false);
    setError(null);
    const result = await resyncRepo(installationId, repoFullName);
    setPending(false);
    if (!result.success) {
      setError(result.message);
      return;
    }
    setDone(true);
    setTimeout(() => setDone(false), 2500);
  }

  return (
    <div className="flex flex-col gap-1">
      <button
        onClick={handleResync}
        disabled={pending}
        className="btn-ice text-xs disabled:opacity-50"
      >
        <RefreshCw className={`h-3.5 w-3.5 ${pending ? "animate-spin" : ""}`} />
        {pending ? "Resyncing..." : done ? "Synced!" : "Resync Repo"}
      </button>
      {error && <span className="text-[11px]" style={{ color: "var(--red)" }}>{error}</span>}
    </div>
  );
}
