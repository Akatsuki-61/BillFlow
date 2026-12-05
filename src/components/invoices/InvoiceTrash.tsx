"use client";

import { useEffect, useState } from "react";
import { Dialog } from "@/components/ui/Dialog";
import { Button } from "@/components/ui/Workspace";
import type { InvoiceWithClient } from "@/types/billing";

export function InvoiceTrash({
  onClose,
  onRestore,
}: {
  onClose: () => void;
  onRestore: () => Promise<void>;
}) {
  const [invoices, setInvoices] = useState<InvoiceWithClient[]>([]);
  const [selected, setSelected] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [restoring, setRestoring] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [confirmDeleteIds, setConfirmDeleteIds] = useState<string[]>([]);
  const [error, setError] = useState("");
  const busy = restoring || deleting;

  useEffect(() => {
    let active = true;
    window
      .billflow!.invoices.listTrash()
      .then((items) => {
        if (active) setInvoices(items);
      })
      .catch((err: unknown) => {
        if (active)
          setError(
            err instanceof Error ? err.message : "Could not load Trash.",
          );
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const restore = async (ids: string[]) => {
    setRestoring(true);
    setError("");
    try {
      await window.billflow!.invoices.restore(ids);
      setInvoices((items) => items.filter((item) => !ids.includes(item.id)));
      setSelected((items) => items.filter((id) => !ids.includes(id)));
      setConfirmDeleteIds((items) => items.filter((id) => !ids.includes(id)));
      await onRestore();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not restore invoices.",
      );
    } finally {
      setRestoring(false);
    }
  };

  const purge = async (ids: string[]) => {
    setDeleting(true);
    setError("");
    try {
      await window.billflow!.invoices.purgeTrash(ids);
      setInvoices((items) => items.filter((item) => !ids.includes(item.id)));
      setSelected((items) => items.filter((id) => !ids.includes(id)));
      setConfirmDeleteIds([]);
      await onRestore();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Could not permanently delete invoices.",
      );
    } finally {
      setDeleting(false);
    }
  };

  const confirmTarget =
    confirmDeleteIds.length === 1
      ? invoices.find((item) => item.id === confirmDeleteIds[0])
      : undefined;

  return (
    <Dialog
      onClose={() => {
        if (busy) return;
        if (confirmDeleteIds.length) {
          setConfirmDeleteIds([]);
          return;
        }
        onClose();
      }}
      width={620}
    >
      <div className="app-dialog-header">
        <div>
          <h3 className="text-base font-semibold">Invoice Trash</h3>
          <p className="mt-1 text-xs text-content-neutral-600">
            Restore invoices to the register or permanently delete them.
          </p>
        </div>
      </div>
      <div className="app-dialog-body">
        <div className="app-dialog-section max-h-[55vh] overflow-y-auto space-y-2 p-5">
          {confirmDeleteIds.length > 0 && (
            <div
              role="alertdialog"
              aria-labelledby="invoice-trash-delete-title"
              aria-describedby="invoice-trash-delete-desc"
              className="rounded-lg border border-line-rose-200 bg-surface-rose-50 p-3.5 space-y-2.5"
            >
              <div>
                <p
                  id="invoice-trash-delete-title"
                  className="text-sm font-semibold text-content-rose-700"
                >
                  {confirmTarget
                    ? `Permanently delete ${confirmTarget.code}?`
                    : `Permanently delete ${confirmDeleteIds.length} invoices?`}
                </p>
                <p
                  id="invoice-trash-delete-desc"
                  className="mt-1 text-xs text-content-neutral-700"
                >
                  This action cannot be undone. Recorded invoice payments and
                  payment receipts will also be removed, while linked tasks,
                  work orders, and expenses will be kept and unlinked.
                </p>
              </div>
              <div className="flex items-center justify-end gap-2">
                <Button
                  variant="secondary"
                  size="small"
                  disabled={busy}
                  onClick={() => setConfirmDeleteIds([])}
                >
                  Cancel
                </Button>
                <Button
                  variant="danger"
                  size="small"
                  disabled={busy}
                  onClick={() => void purge(confirmDeleteIds)}
                >
                  {deleting ? "Deleting..." : "Delete permanently"}
                </Button>
              </div>
            </div>
          )}
          {loading && (
            <p className="text-sm" role="status">
              Loading Trash…
            </p>
          )}
          {!loading && !invoices.length && !error && (
            <p className="text-sm">Trash is empty.</p>
          )}
          {error && (
            <p className="text-sm text-content-rose-600" role="alert">
              {error}
            </p>
          )}
          {invoices.map((invoice) => (
            <div
              key={invoice.id}
              className="flex items-center gap-3 rounded-lg border border-line-neutral-200 p-3"
            >
              <label className="flex flex-1 items-center gap-3">
                <input
                  type="checkbox"
                  disabled={busy}
                  checked={selected.includes(invoice.id)}
                  onChange={() =>
                    setSelected((ids) =>
                      ids.includes(invoice.id)
                        ? ids.filter((id) => id !== invoice.id)
                        : [...ids, invoice.id],
                    )
                  }
                />
                <span>
                  <span className="block text-sm font-medium">
                    {invoice.code} · {invoice.clientName}
                  </span>
                  <span className="text-xs text-content-neutral-600">
                    Trashed {invoice.trashedAt?.slice(0, 10)}
                  </span>
                </span>
              </label>
              <div className="flex items-center gap-2 shrink-0">
                <Button
                  variant="secondary"
                  size="small"
                  disabled={busy}
                  onClick={() => void restore([invoice.id])}
                >
                  Restore
                </Button>
                <Button
                  variant="danger"
                  size="small"
                  disabled={busy}
                  onClick={() => {
                    setError("");
                    setConfirmDeleteIds([invoice.id]);
                  }}
                >
                  Delete
                </Button>
              </div>
            </div>
          ))}
        </div>
      </div>
      <div className="app-dialog-footer">
        {invoices.length > 0 && (
          <Button
            variant="danger"
            className="mr-auto"
            disabled={busy}
            onClick={() => {
              setError("");
              setConfirmDeleteIds(
                selected.length
                  ? selected
                  : invoices.map((item) => item.id),
              );
            }}
          >
            {selected.length
              ? `Delete selected (${selected.length})`
              : "Empty Trash"}
          </Button>
        )}
        <Button variant="secondary" disabled={busy} onClick={onClose}>
          Close
        </Button>
        <Button
          variant="primary"
          disabled={busy || !selected.length}
          onClick={() => void restore(selected)}
        >
          Restore selected{selected.length ? ` (${selected.length})` : ""}
        </Button>
      </div>
    </Dialog>
  );
}
