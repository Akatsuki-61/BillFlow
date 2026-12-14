"use client";

import { useCallback } from "react";
import { useToast } from "@/context/ToastContext";
import { formatUserErrorMessage } from "@/lib/user-error";
import type { TrashItemKind } from "@/types/trash";

interface TrashActionOptions {
  kind: TrashItemKind;
  ids: string | string[];
  label: string;
  remove: () => Promise<void>;
  refresh: () => Promise<void>;
  onAfterRemove?: () => void;
  errorFallback?: string;
}

/**
 * Shared trash-with-undo helper used across workspace views so soft-deleted
 * records always show a consistent 6-second Undo toast backed by IPC restore.
 */
export function useTrashWithUndo() {
  const { showToast } = useToast();

  return useCallback(
    async ({
      kind,
      ids,
      label,
      remove,
      refresh,
      onAfterRemove,
      errorFallback = `Could not move ${label} to Trash.`,
    }: TrashActionOptions): Promise<boolean> => {
      const idList = Array.isArray(ids) ? ids : [ids];
      try {
        await remove();
        onAfterRemove?.();
        showToast(`Moved ${label} to Trash.`, {
          type: "info",
          durationMs: 6000,
          action: {
            label: "Undo",
            onClick: () => {
              void window.billflow?.trash
                ?.restore(kind, idList)
                .then(async () => {
                  await refresh();
                  showToast(`Restored ${label}.`, "success");
                })
                .catch((err) => {
                  showToast(
                    formatUserErrorMessage(err, `Failed to restore ${label}.`),
                    "error",
                  );
                });
            },
          },
        });
        return true;
      } catch (err) {
        showToast(formatUserErrorMessage(err, errorFallback), "error");
        return false;
      }
    },
    [showToast],
  );
}
