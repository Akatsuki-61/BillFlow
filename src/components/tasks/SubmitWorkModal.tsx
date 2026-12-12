"use client";
/**
 * SubmitWorkModal — Deliverable Handoff Dialog (Triggered on Moving Task → Done)
 *
 * Resolves the client's Google Drive / GitHub / staging delivery URL from the
 * task, linked invoice, or client profile, lets the freelancer verify/open the
 * link, copy or send a WhatsApp handoff message, and mark the task completed.
 */
import { activeProfileScope } from "@/lib/profile-scope";
import { localDateKey } from "@/lib/visual-metrics";

import React, { useState, useMemo } from "react";
import { Dialog } from "@/components/ui/Dialog";
import { IconCrossfade } from "@/components/ui/MotionSurface";
import { Button } from "@/components/ui/Workspace";
import {
  CheckCircle2,
  ExternalLink,
  Copy,
  Check,
  MessageCircle,
} from "@/components/icons";
import type { TaskItem } from "@/types/tasks";
import type { TaskPatchInput } from "@/types/workflow";
import { useClients, useInvoices } from "@/lib/data/DataProvider";
import { useToast } from "@/context/ToastContext";
import { openMessageDraft, whatsAppDraft } from "@/lib/message-drafts";
import {
  resolveDeliveryUrl,
  formatExternalUrl,
  openExternalLink,
} from "@/lib/deliveryUrl";

export interface SubmitWorkModalProps {
  task: TaskItem;
  isOpen: boolean;
  onClose: () => void;
  onSubmit: (patch: TaskPatchInput) => Promise<boolean>;
  saving?: boolean;
}

export default function SubmitWorkModal({
  task,
  isOpen,
  onClose,
  onSubmit,
  saving = false,
}: SubmitWorkModalProps) {
  const { clients } = useClients();
  const { invoices } = useInvoices();
  const { showToast } = useToast();

  // Resolve initial delivery link from task, invoice or client
  const resolved = useMemo(
    () => resolveDeliveryUrl(task, { clients, invoices }),
    [task, clients, invoices],
  );
  const linkedClient = useMemo(
    () => clients.find((c) => c.id === task.clientId),
    [clients, task.clientId],
  );
  const linkedInvoice = useMemo(
    () => invoices.find((inv) => inv.id === task.invoiceId),
    [invoices, task.invoiceId],
  );
  const clientPhone =
    linkedClient?.whatsappPhone ||
    linkedClient?.phone ||
    linkedInvoice?.clientWhatsAppPhone ||
    linkedInvoice?.clientPhone ||
    null;

  const activityProfile = activeProfileScope();
  const [deliveryUrlInput, setDeliveryUrlInput] = useState(
    () => task.deliveryUrl?.trim() || resolved.url || "",
  );
  const [deliveryNotes, setDeliveryNotes] = useState("");
  const [completeAllSubtasks, setCompleteAllSubtasks] = useState(true);
  const [copiedLink, setCopiedLink] = useState(false);
  const [copiedMessage, setCopiedMessage] = useState(false);
  const [urlError, setUrlError] = useState<string | null>(null);

  if (!isOpen || !task) return null;

  // Subtask calculations
  const totalSubtasks = task.subtasks?.length || 0;
  const completedSubtasks =
    task.subtasks?.filter((st) => st.completed).length || 0;
  const incompleteSubtasks = totalSubtasks - completedSubtasks;

  // Client information
  const clientName =
    task.clientName ||
    clients.find((c) => c.id === task.clientId)?.name ||
    "Client";

  // Formatted URL for previews and actions
  const normalizedUrl = formatExternalUrl(deliveryUrlInput);

  // Generate ready-to-send client message
  const clientHandoverMessage = [
    `Hi ${clientName},`,
    "",
    `The deliverable "${task.title}" has been completed and is ready for your review:`,
    normalizedUrl ? `🔗 Delivery Link: ${normalizedUrl}` : "",
    deliveryNotes.trim() ? `📝 Notes: ${deliveryNotes.trim()}` : "",
    "",
    "Please review and let me know if you need any adjustments!",
  ]
    .filter(Boolean)
    .join("\n");

  const handleCopyLink = async () => {
    if (!normalizedUrl) return;
    try {
      await navigator.clipboard.writeText(normalizedUrl);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2000);
    } catch {
      // ignore clipboard error
    }
  };

  const handleCopyMessage = async () => {
    try {
      await navigator.clipboard.writeText(clientHandoverMessage);
      setCopiedMessage(true);
      setTimeout(() => setCopiedMessage(false), 2000);
    } catch {
      // ignore clipboard error
    }
  };

  const handleSendWhatsApp = async () => {
    try {
      await openMessageDraft(
        whatsAppDraft(clientPhone, clientHandoverMessage, "web"),
      );
      showToast("WhatsApp handover draft opened.");
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : "Could not open WhatsApp.",
        "error",
      );
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setUrlError(null);

    const trimmed = deliveryUrlInput.trim();
    let finalUrl: string | null = null;

    if (trimmed) {
      finalUrl = formatExternalUrl(trimmed);
      try {
        const parsed = new URL(finalUrl);
        if (!["http:", "https:"].includes(parsed.protocol)) {
          setUrlError("Please use an HTTP or HTTPS deliverable link.");
          return;
        }
      } catch {
        setUrlError("Please enter a valid website, repository, or Drive URL.");
        return;
      }
    }

    // Build subtasks update if requested
    let updatedSubtasks = task.subtasks;
    if (completeAllSubtasks && incompleteSubtasks > 0) {
      updatedSubtasks = task.subtasks.map((st) => ({
        ...st,
        completed: true,
      }));
    }

    // Append notes to description if provided
    let updatedDescription = task.description;
    if (deliveryNotes.trim()) {
      const timestamp = localDateKey(new Date());
      const noteEntry = `\n\n[Delivery Handover — ${timestamp}]: ${deliveryNotes.trim()}`;
      if (!updatedDescription.includes(noteEntry.trim())) {
        updatedDescription = `${updatedDescription.trim()}${noteEntry}`;
      }
    }

    const patch: TaskPatchInput = {
      status: "done",
      deliveryUrl: finalUrl,
      subtasks: updatedSubtasks,
      description: updatedDescription,
    };

    if (!(await onSubmit(patch))) return;
    void window.billflow?.workspace
      ?.recordActivity?.(activityProfile, {
        kind: "delivery",
        recordId: task.id,
        label: task.title,
        detail: "Work marked done with a delivery handoff",
      })
      .catch(console.error);
  };

  const priorityPillClass =
    task.priority === "urgent" || task.priority === "high"
      ? "ui-status-pill--rose"
      : task.priority === "medium"
        ? "ui-status-pill--amber"
        : "ui-status-pill--neutral";

  return (
    <Dialog onClose={onClose} width={560}>
      {/* Header */}
      <div className="app-dialog-header">
        <div className="flex items-start gap-3">
          <div className="w-9 h-9 rounded-xl bg-accent-faint dark:bg-accent-soft/20 border border-border-accent/60 flex items-center justify-center shrink-0 text-accent">
            <CheckCircle2 className="w-4.5 h-4.5" />
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-lg font-newspaper font-semibold text-content-neutral-900 dark:text-content-neutral-100 leading-tight">
                Submit Work
              </h2>
              <span className="ui-status-pill ui-status-pill--accent uppercase tracking-wider !text-[10px]">
                Move to Done
              </span>
            </div>
            <p className="text-xs text-content-neutral-500 mt-1">
              Add a delivery link and optional note to complete this task.
            </p>
          </div>
        </div>
      </div>

      <form onSubmit={handleSubmit} className="app-dialog-form">
        <div className="app-dialog-body space-y-4 max-h-[75vh] overflow-y-auto pr-1">
          {/* Compact Task Context Row */}
          <div className="p-3.5 rounded-xl bg-surface-neutral-50/80 dark:bg-surface-secondary border border-line-neutral-200/80 flex items-start justify-between gap-3">
            <div className="min-w-0 space-y-1">
              <h3 className="text-sm font-semibold text-content-neutral-900 dark:text-content-neutral-100 leading-snug truncate">
                {task.title}
              </h3>
              <p className="text-xs text-content-neutral-500 truncate">
                {[
                  task.category,
                  clientName,
                  task.invoiceCode,
                  task.dueDate ? `Due ${task.dueDate}` : null,
                ]
                  .filter(Boolean)
                  .join(" · ")}
              </p>
            </div>
            <span className={`ui-status-pill capitalize shrink-0 ${priorityPillClass}`}>
              {task.priority}
            </span>
          </div>

          {/* Delivery Link */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <label
                htmlFor="submit-work-delivery-url"
                className="text-xs font-semibold text-content-neutral-700 dark:text-content-neutral-300"
              >
                Delivery Link
              </label>

              {resolved.hasLink && (
                <span className="text-[11px] text-content-neutral-400">
                  From{" "}
                  {resolved.source === "invoice"
                    ? "Invoice"
                    : resolved.source === "client"
                      ? "Client"
                      : "Task"}
                </span>
              )}
            </div>

            <div className="flex items-center gap-2">
              <input
                id="submit-work-delivery-url"
                type="text"
                value={deliveryUrlInput}
                onChange={(e) => {
                  setDeliveryUrlInput(e.target.value);
                  if (urlError) setUrlError(null);
                }}
                placeholder="https://github.com/..., staging URL, or Drive folder"
                className={`ui-field flex-1 px-3.5 text-xs border ${
                  urlError
                    ? "border-rose-400 focus:border-rose-500"
                    : "border-line-neutral-200 focus:border-accent"
                } transition-all`}
              />

              {normalizedUrl && (
                <>
                  <Button
                    type="button"
                    variant="secondary"
                    size="small"
                    onClick={handleCopyLink}
                    title="Copy delivery link to clipboard"
                    className="shrink-0"
                  >
                    <IconCrossfade
                      iconKey={copiedLink ? "copied" : "copy"}
                      className="w-3.5 h-3.5"
                    >
                      {copiedLink ? (
                        <Check className="w-3.5 h-3.5 text-accent success-confirm-pulse rounded-full" />
                      ) : (
                        <Copy className="w-3.5 h-3.5" />
                      )}
                    </IconCrossfade>
                    <span>{copiedLink ? "Copied" : "Copy"}</span>
                  </Button>

                  <Button
                    type="button"
                    variant="secondary"
                    size="small"
                    onClick={(e) => openExternalLink(normalizedUrl, e)}
                    title="Open deliverable link in browser"
                    className="shrink-0 text-accent"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    <span>Open</span>
                  </Button>
                </>
              )}
            </div>

            {urlError && (
              <p className="text-xs text-rose-500 font-medium">{urlError}</p>
            )}
          </div>

          {/* Subtasks Completion Check (only when subtasks exist) */}
          {totalSubtasks > 0 && (
            <div className="p-3 rounded-xl border border-line-neutral-200/80 bg-surface-neutral-50/70 dark:bg-surface-secondary flex items-center justify-between gap-3">
              {incompleteSubtasks > 0 ? (
                <label className="flex items-center gap-2 cursor-pointer text-xs text-content-neutral-700 dark:text-content-neutral-300">
                  <input
                    type="checkbox"
                    checked={completeAllSubtasks}
                    onChange={(e) => setCompleteAllSubtasks(e.target.checked)}
                    className="w-4 h-4 rounded text-accent focus:ring-accent border-line-neutral-300 accent-accent cursor-pointer"
                  />
                  <span>
                    Mark remaining {incompleteSubtasks} subtask
                    {incompleteSubtasks > 1 ? "s" : ""} done
                  </span>
                </label>
              ) : (
                <span className="text-xs text-accent flex items-center gap-1.5 font-medium">
                  <Check className="w-3.5 h-3.5 text-accent" />
                  All {totalSubtasks} subtasks done
                </span>
              )}
              <span className="text-[11px] font-medium text-content-neutral-400 tabular-nums shrink-0">
                {completedSubtasks}/{totalSubtasks}
              </span>
            </div>
          )}

          {/* Handover Note */}
          <div className="space-y-1.5">
            <label
              htmlFor="submit-work-notes"
              className="block text-xs font-semibold text-content-neutral-700 dark:text-content-neutral-300"
            >
              Handover Note (optional)
            </label>
            <textarea
              id="submit-work-notes"
              rows={2}
              value={deliveryNotes}
              onChange={(e) => setDeliveryNotes(e.target.value)}
              placeholder="Staging link deployed, final assets uploaded..."
              className="ui-field ui-textarea w-full px-3.5 py-2 text-xs border border-line-neutral-200 focus:outline-none focus:border-accent transition-all resize-none"
            />
          </div>
        </div>

        {/* Footer */}
        <div className="app-dialog-footer !justify-between flex-wrap gap-2">
          <div className="flex items-center gap-1.5">
            <Button
              type="button"
              variant="secondary"
              size="small"
              onClick={handleCopyMessage}
              title="Copy client handover message to clipboard"
            >
              <IconCrossfade
                iconKey={copiedMessage ? "copied" : "copy"}
                className="w-3.5 h-3.5"
              >
                {copiedMessage ? (
                  <Check className="w-3.5 h-3.5 text-accent success-confirm-pulse rounded-full" />
                ) : (
                  <Copy className="w-3.5 h-3.5" />
                )}
              </IconCrossfade>
              <span>{copiedMessage ? "Copied" : "Copy Note"}</span>
            </Button>
            <Button
              type="button"
              variant="secondary"
              size="small"
              onClick={() => void handleSendWhatsApp()}
              title="Send handover update via WhatsApp"
            >
              <MessageCircle className="w-3.5 h-3.5" />
              <span>WhatsApp</span>
            </Button>
          </div>

          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="secondary"
              onClick={onClose}
              disabled={saving}
            >
              Cancel
            </Button>

            <Button
              type="submit"
              variant="primary"
              disabled={saving}
            >
              <CheckCircle2 className="w-4 h-4" />
              <span>Submit Work & Mark Done</span>
            </Button>
          </div>
        </div>
      </form>
    </Dialog>
  );
}
