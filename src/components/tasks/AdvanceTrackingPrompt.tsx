"use client";
/**
 * AdvanceTrackingPrompt — Automatic Invoice-to-Tasks Conversion Prompt
 *
 * Appears after an advance payment is recorded on an invoice (Workflow A, Step 6),
 * offering one-click conversion of every invoice line item into tracked Kanban
 * deliverables on `/tasks`, or deferring the decision for later review.
 */
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useDesktop, useTasks } from "@/lib/data/DataProvider";
import { Dialog } from "@/components/ui/Dialog";
import { MotionPresence } from "@/components/ui/MotionSurface";
import { Button } from "@/components/ui/Workspace";
import { formatCents } from "@/lib/format";
import type { TrackingOffer } from "@/types/workflow";

export default function AdvanceTrackingPrompt() {
  const { trackingOffers } = useTasks();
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
  const { workflow } = useDesktop();
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [busyLabel, setBusyLabel] = useState("Creating tasks…");
  const chosen = useRef(false);
  const createTasks = async () => {
    if (chosen.current) return;
    chosen.current = true;
    setBusyLabel("Creating tasks…");
    setBusy(true);
    setError(null);
    try {
      const result = await workflow.tracking.decide(offer.invoiceId, "yes");
      if (result.choice === "yes") router.push("/tasks");
    } catch (error) {
      chosen.current = false;
      setError(error instanceof Error ? error.message : "Could not create the tasks. Try again.");
      setBusy(false);
    }
  };
  const declineTasks = async () => {
    if (chosen.current) return;
    chosen.current = true;
    setBusyLabel("Saving choice…");
    setBusy(true);
    setError(null);
    try {
      await workflow.tracking.decide(offer.invoiceId, "no");
    } catch (error) {
      chosen.current = false;
      setError(error instanceof Error ? error.message : "Could not save your choice. Try again.");
      setBusy(false);
    }
  };

  return (
    <Dialog onClose={() => { if (!busy) onLater(); }} width={620}>
      <div className="app-dialog-header app-dialog-header--stack">
        <h2>Create tasks for this invoice?</h2>
        <p>{offer.code} · {offer.clientName}</p>
      </div>
      <div className="app-dialog-body space-y-4">
        <p className="text-content-neutral-600">
          Advance received: {formatCents(offer.receivedCents, offer.currency)}.
          BillFlow can create a task for each deliverable. You can review this choice later from the invoice list.
        </p>
        {busy && <p role="status">{busyLabel}</p>}
        {error && <p role="alert" className="text-content-rose-700">{error}</p>}
      </div>
      <div className="app-dialog-footer">
        <Button variant="ghost" disabled={busy} onClick={() => void declineTasks()}>Don&apos;t track</Button>
        <Button disabled={busy} onClick={onLater}>Later</Button>
        <Button variant="primary" disabled={busy} onClick={() => void createTasks()}>Create Tasks</Button>
      </div>
    </Dialog>
  );
}
