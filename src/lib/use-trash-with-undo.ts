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
  movedMessage?: string | (() => string);
  restoredMessage?: string | ((restoreResult?: unknown) => string);
  errorFallback?: string;
  restoreErrorFallback?: string;
  undoable?: boolean | (() => boolean);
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

        const resolvedUndoable =
          typeof undoable === "function" ? undoable() : undoable;
        const resolvedMovedMessage =
          typeof movedMessage === "function" ? movedMessage() : movedMessage;

        if (!resolvedUndoable) {
          showToast(resolvedMovedMessage, "success");
          return true;
        }

        let undone = false;
        showToast(resolvedMovedMessage, {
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
                .then(async (restoreResult) => {
                  if (refresh) await refresh();
                  const resolvedRestoredMessage =
                    typeof restoredMessage === "function"
                      ? restoredMessage(restoreResult)
                      : restoredMessage;
                  showToast(resolvedRestoredMessage, "success");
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
