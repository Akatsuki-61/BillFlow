"use client";

import { useState } from "react";
import type { z } from "zod";
import { useToast } from "@/context/ToastContext";
import { draftSchemas } from "./draft-schemas";
import { workspaceDraft } from "./workspace-drafts";

export function useWorkspaceDraft<K extends keyof typeof draftSchemas>(
  kind: K,
) {
  const { showToast } = useToast();
  const [available, setAvailable] = useState(false);
  const key = "billflow_draft_" + kind;
  type Schema = (typeof draftSchemas)[K];
  const schema = draftSchemas[kind];

  async function read() {
    try {
      const saved = await workspaceDraft(key);
      const result =
        saved === null
          ? null
          : (schema.parse(JSON.parse(saved)) as z.output<Schema>);
      setAvailable(result !== null);
      return result;
    } catch {
      setAvailable(false);
      showToast("Could not read the saved draft.", "error");
      return null;
    }
  }

  async function save(value: z.input<Schema>) {
    try {
      await workspaceDraft(key, JSON.stringify(schema.parse(value)));
      setAvailable(true);
      return true;
    } catch {
      showToast(
        "Draft could not be saved. Your changes are still here. Try again.",
        "error",
      );
      return false;
    }
  }

  async function clear() {
    try {
      await workspaceDraft(key, null);
      setAvailable(false);
    } catch {
      showToast("Saved the record, but could not clear its draft.", "error");
    }
  }

  async function closeWithDraft(
    shouldSave: boolean,
    value: z.input<Schema>,
    onClosed: () => void,
    onSaved?: () => void,
  ) {
    if (shouldSave) {
      const ok = await save(value);
      if (!ok) return false;
      onSaved?.();
    }
    onClosed();
    return true;
  }

  return { available, setAvailable, read, save, clear, closeWithDraft };
}
