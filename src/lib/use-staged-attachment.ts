"use client";

import { useCallback, useState } from "react";
import type { WorkflowAPI } from "@/types/workflow";

export interface StagedAttachmentInfo {
  name: string;
  size: number;
  path: string;
  mimeType?: string;
}

export async function stageAttachmentFile(
  workflow: Pick<WorkflowAPI, "attachments"> | undefined,
  file: File,
): Promise<StagedAttachmentInfo | null> {
  if (!workflow?.attachments) return null;
  if (workflow.attachments.stageFile) {
    return workflow.attachments.stageFile(file);
  }
  if (workflow.attachments.stageDroppedFile) {
    const bytes = new Uint8Array(await file.arrayBuffer());
    return workflow.attachments.stageDroppedFile(file.name, bytes);
  }
  return null;
}

export function extractClipboardFile(
  clipboardData: DataTransfer | null | undefined,
): File | null {
  if (!clipboardData) return null;
  const items = Array.from(clipboardData.items ?? []);
  for (const item of items) {
    if (item.kind === "file") {
      const file = item.getAsFile();
      if (file) return file;
    }
  }
  return clipboardData.files?.[0] ?? null;
}

export function useStagedAttachment(
  workflow: Pick<WorkflowAPI, "attachments"> | undefined,
) {
  const [staged, setStaged] = useState<StagedAttachmentInfo | null>(null);
  const [isDragging, setIsDragging] = useState(false);

  const stageFile = useCallback(
    async (file: File) => {
      const result = await stageAttachmentFile(workflow, file);
      if (result) setStaged(result);
      return result;
    },
    [workflow],
  );

  const clear = useCallback(() => {
    setStaged(null);
    setIsDragging(false);
  }, []);

  return {
    staged,
    setStaged,
    isDragging,
    setIsDragging,
    stageFile,
    clear,
  };
}
