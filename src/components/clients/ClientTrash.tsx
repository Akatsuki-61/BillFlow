"use client";

import { useEffect, useState } from "react";
import { Dialog } from "@/components/ui/Dialog";
import { Button } from "@/components/ui/Workspace";
import type { ClientWithStats } from "@/types/billing";

export function ClientTrash({
  onClose,
  onChanged,
}: {
  onClose: () => void;
  onChanged: () => Promise<void>;
}) {
  const [clients, setClients] = useState<ClientWithStats[]>([]);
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
      .billflow!.clients.listTrash()
      .then((items) => {
        if (active) setClients(items);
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
      await window.billflow!.clients.restore(ids);
      setClients((items) => items.filter((item) => !ids.includes(item.id)));
      setSelected((items) => items.filter((id) => !ids.includes(id)));
      setConfirmDeleteIds((items) => items.filter((id) => !ids.includes(id)));
      await onChanged();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not restore clients.",
      );
    } finally {
      setRestoring(false);
    }
  };

  const purge = async (ids: string[]) => {
    setDeleting(true);
    setError("");
    try {
      await window.billflow!.clients.purgeTrash(ids);
      setClients((items) => items.filter((item) => !ids.includes(item.id)));
      setSelected((items) => items.filter((id) => !ids.includes(id)));
      setConfirmDeleteIds([]);
      await onChanged();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Could not permanently delete clients.",
      );
    } finally {
      setDeleting(false);
    }
  };

  const confirmTarget =
    confirmDeleteIds.length === 1
      ? clients.find((item) => item.id === confirmDeleteIds[0])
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
          <h3 className="text-base font-semibold">Client Trash</h3>
          <p className="mt-1 text-xs text-content-neutral-600">
            Restore clients to your directory or permanently delete them.
          </p>
        </div>
      </div>
      <div className="app-dialog-body">
        <div className="app-dialog-section max-h-[55vh] overflow-y-auto space-y-2 p-5">
          {confirmDeleteIds.length > 0 && (
            <div
              role="alertdialog"
              aria-labelledby="client-trash-delete-title"
              aria-describedby="client-trash-delete-desc"
              className="rounded-lg border border-line-rose-200 bg-surface-rose-50 p-3.5 space-y-2.5"
            >
              <div>
                <p
                  id="client-trash-delete-title"
                  className="text-sm font-semibold text-content-rose-700"
                >
                  {confirmTarget
                    ? `Permanently delete ${confirmTarget.name}?`
                    : `Permanently delete ${confirmDeleteIds.length} clients?`}
                </p>
                <p
                  id="client-trash-delete-desc"
                  className="mt-1 text-xs text-content-neutral-700"
                >
                  This action cannot be undone. All existing invoice details,
                  amounts, and payment records stay unchanged.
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
          {!loading && !clients.length && !error && (
            <p className="text-sm">Trash is empty.</p>
          )}
          {error && (
            <p className="text-sm text-content-rose-600" role="alert">
              {error}
            </p>
          )}
          {clients.map((client) => (
            <div
              key={client.id}
              className="flex items-center gap-3 rounded-lg border border-line-neutral-200 p-3"
            >
              <label className="flex flex-1 items-center gap-3">
                <input
                  type="checkbox"
                  disabled={busy}
                  checked={selected.includes(client.id)}
                  onChange={() =>
                    setSelected((ids) =>
                      ids.includes(client.id)
                        ? ids.filter((id) => id !== client.id)
                        : [...ids, client.id],
                    )
                  }
                />
                <span>
                  <span className="block text-sm font-medium">
                    {client.name} · {client.email}
                  </span>
                  <span className="text-xs text-content-neutral-600">
                    Trashed {client.trashedAt?.slice(0, 10)}
                    {client.invoicesCount > 0
                      ? ` · ${client.invoicesCount} linked ${client.invoicesCount === 1 ? "invoice" : "invoices"}`
                      : ""}
                  </span>
                </span>
              </label>
              <div className="flex items-center gap-2 shrink-0">
                <Button
                  variant="secondary"
                  size="small"
                  disabled={busy}
                  onClick={() => void restore([client.id])}
                >
                  Restore
                </Button>
                <Button
                  variant="danger"
                  size="small"
                  disabled={busy}
                  onClick={() => {
                    setError("");
                    setConfirmDeleteIds([client.id]);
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
        {clients.length > 0 && (
          <Button
            variant="danger"
            className="mr-auto"
            disabled={busy}
            onClick={() => {
              setError("");
              setConfirmDeleteIds(
                selected.length
                  ? selected
                  : clients.map((item) => item.id),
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
