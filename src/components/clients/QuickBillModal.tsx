"use client";

import { Zap } from "@/components/icons";
import { Dialog } from "@/components/ui/Dialog";
import { Button } from "@/components/ui/Workspace";
import { getCurrencySymbol } from "@/lib/format";
import type { ClientWithStats } from "@/types/billing";

interface QuickBillModalProps {
  client: ClientWithStats;
  title: string;
  setTitle: (value: string) => void;
  amount: string;
  setAmount: (value: string) => void;
  requireAdvance: boolean;
  setRequireAdvance: (value: boolean) => void;
  submitting: boolean;
  onSubmit: () => void | Promise<void>;
  onClose: () => void;
}

export function QuickBillModal({
  client,
  title,
  setTitle,
  amount,
  setAmount,
  requireAdvance,
  setRequireAdvance,
  submitting,
  onSubmit,
  onClose,
}: QuickBillModalProps) {
  return (
    <Dialog onClose={onClose} width={620}>
      <div className="app-dialog-header">
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 rounded-lg bg-accent-soft text-accent flex items-center justify-center">
            <Zap variant="solid" className="w-4 h-4 text-accent" />
          </div>
          <div>
            <h3 className="text-base font-semibold text-content-neutral-900">
              Instant Quick Bill
            </h3>
            <p className="text-xs text-content-neutral-400">
              Issuing to: {client.name}
            </p>
          </div>
        </div>
      </div>
      <div className="app-dialog-body">
        <div className="app-dialog-section p-6 space-y-4 text-xs font-medium text-content-neutral-700">
          <div>
            <label
              htmlFor="clients-content-service-deliverable-title"
              className="block mb-1 text-content-neutral-700 font-semibold"
            >
              Service Deliverable Title
            </label>
            <input
              id="clients-content-service-deliverable-title"
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="ui-field w-full px-3 border border-line-neutral-200 focus:outline-none focus:ring-2 focus:ring-accent/40"
            />
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label
                htmlFor="clients-content-amount"
                className="block mb-1 text-content-neutral-700 font-semibold"
              >
                Amount ({client.currency})
              </label>
              <input
                id="clients-content-amount"
                type="number"
                step="any"
                min="0"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                className="ui-field w-full px-3 border border-line-neutral-200 focus:outline-none focus:ring-2 focus:ring-accent/40"
              />
            </div>

            <div>
              <label
                htmlFor="clients-content-payment-terms"
                className="block mb-1 text-content-neutral-700 font-semibold"
              >
                Payment Terms
              </label>
              <input
                id="clients-content-payment-terms"
                type="text"
                readOnly
                value="Net 7 Days (Default)"
                className="ui-field w-full px-3 border border-line-neutral-200 text-content-neutral-600"
              />
            </div>
          </div>

          <div className="p-4 bg-surface-purple-50/60 rounded-xl border border-line-purple-100 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <input
                type="checkbox"
                id="deposit"
                checked={requireAdvance}
                onChange={(e) => setRequireAdvance(e.target.checked)}
                className="w-4 h-4 text-accent rounded-sm focus:ring-accent"
              />
              <label
                htmlFor="deposit"
                className="text-xs font-medium text-content-neutral-700"
              >
                Require 50% Upfront Deposit
              </label>
            </div>
            <span className="text-xs font-semibold text-accent">
              {requireAdvance
                ? `Deposit: ${getCurrencySymbol(client.currency)}${((parseFloat(amount) || 0) * 0.5).toFixed(2)}`
                : "No advance"}
            </span>
          </div>
        </div>
      </div>
      <div className="app-dialog-footer">
        <Button variant="ghost" type="button" onClick={onClose}>
          Cancel
        </Button>
        <Button
          variant="primary"
          type="button"
          disabled={submitting}
          onClick={() => void onSubmit()}
        >
          {submitting ? "Creating..." : "Generate & Save Invoice"}
        </Button>
      </div>
    </Dialog>
  );
}
