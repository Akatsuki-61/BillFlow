"use client";

import { useCallback } from "react";
import { useToast } from "@/context/ToastContext";
import { formatUserErrorMessage } from "@/lib/user-error";
import type { TrashItemKind } from "@/types/trash";

export interface TrashActionOptions {
  kind: TrashItemKind;
  ids: string | string[];
  label: string;
  remove: () => Promise<void>;
  refresh?: () => Promise<void>;
  restore?: (ids: string[]) => Promise<unknown>;
  onAfterRemove?: () => void;
  movedMessage?: string;
  restoredMessage?: string;
  errorFallback?: string;
  restoreErrorFallback?: string;
  undoable?: boolean;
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
      restore,
      onAfterRemove,
      movedMessage = `Moved ${label} to Trash.`,
      restoredMessage = `Restored ${label} from Trash.`,
      errorFallback = `Could not move ${label} to Trash.`,
      restoreErrorFallback = `Could not restore ${label} from Trash.`,
      undoable = true,
    }: TrashActionOptions): Promise<boolean> => {
      const idList = Array.isArray(ids) ? ids : [ids];
      try {
        await remove();
        if (refresh) await refresh();
        onAfterRemove?.();

        if (!undoable) {
          showToast(movedMessage, "success");
          return true;
        }

        let undone = false;
        showToast(movedMessage, {
          type: "success",
          durationMs: 6000,
          action: {
            label: "Undo",
            onClick: () => {
              if (undone) return;
              undone = true;
              const restorePromise = restore
                ? restore(idList)
                : window.billflow?.trash?.restore(kind, idList);
              if (!restorePromise) return;
              void restorePromise
                .then(async () => {
                  if (refresh) await refresh();
                  showToast(restoredMessage, "success");
                })
                .catch((err) => {
                  showToast(
                    formatUserErrorMessage(err, restoreErrorFallback),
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
