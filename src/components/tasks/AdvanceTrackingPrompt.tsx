"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useData } from "@/lib/data/DataProvider";
import { Dialog } from "@/components/ui/Dialog";
import { MotionPresence } from "@/components/ui/MotionSurface";
import { Button } from "@/components/ui/Workspace";
import { GlassActionButton } from "@/components/liquid-glass";
import { formatCents } from "@/lib/format";
import type { TrackingOffer } from "@/types/workflow";

export default function AdvanceTrackingPrompt() {
  const { trackingOffers } = useData();
  const [deferred, setDeferred] = useState<Set<string>>(() => new Set());
  const [requested, setRequested] = useState<string | null>(null);
  useEffect(() => {
    const review = (event: Event) => setRequested((event as CustomEvent<string>).detail);
    window.addEventListener("billflow:review-tracking", review);
    return () => window.removeEventListener("billflow:review-tracking", review);
  }, []);
  const offer = trackingOffers.find(({ invoiceId }) => invoiceId === requested)
    ?? trackingOffers.find(({ invoiceId }) => !deferred.has(invoiceId));
  return (
    <MotionPresence>
      {offer && <TrackingDecision key={offer.invoiceId} offer={offer} onLater={() => {
        setDeferred((current) => new Set(current).add(offer.invoiceId));
        setRequested(null);
      }} />}
    </MotionPresence>
  );
}

function TrackingDecision({ offer, onLater }: { offer: TrackingOffer; onLater: () => void }) {
  const { workflow } = useData();
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const chosen = useRef(false);
  const createTasks = async () => {
    if (chosen.current) return;
    chosen.current = true;
    setBusy(true);
    setError(null);
    try {
      const result = await workflow.tracking.decide(offer.invoiceId, "yes");
      if (result.choice === "yes") router.push("/tasks");
    } catch (error) {
      chosen.current = false;
      setError(error instanceof Error ? error.message : "Could not create the tasks. Try again.");
      setBusy(false);
      throw error;
    }
  };

  return (
    <Dialog
      alert
      ariaLabel="Create tasks for this invoice"
      onClose={() => { if (!busy) onLater(); }}
      width={620}
    >
      <div className="app-dialog-header app-dialog-header--stack">
        <h2>Create tasks for this invoice?</h2>
        <p>{offer.code} · {offer.clientName}</p>
      </div>
      <div className="app-dialog-body space-y-4">
        <p className="text-content-neutral-600">
          Advance received: {formatCents(offer.receivedCents, offer.currency)}.
          BillFlow can create a task for each deliverable. You can review this choice later from the invoice list.
        </p>
        {busy && <p role="status">Creating tasks…</p>}
        {error && <p role="alert" className="text-content-red-700">{error}</p>}
      </div>
      <div className="app-dialog-footer">
        <Button disabled={busy} onClick={onLater}>Later</Button>
        <GlassActionButton
          material="tinted"
          size="sm"
          className="bg-accent-solid text-white"
          pendingLabel="Creating…"
          successLabel="Created"
          disabled={busy}
          onAction={createTasks}
          onActionError={() => {}}
        >
          Create Tasks
        </GlassActionButton>
      </div>
    </Dialog>
  );
}
