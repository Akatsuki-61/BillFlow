"use client";

import { RotateCcw } from "@/components/icons";
import { Button } from "./Workspace";

interface DraftRestoreButtonProps {
  visible: boolean;
  onRestore: () => void | Promise<void>;
  label?: string;
}

export function DraftRestoreButton({
  visible,
  onRestore,
  label = "Resume draft",
}: DraftRestoreButtonProps) {
  if (!visible) return null;
  return (
    <Button
      variant="secondary"
      type="button"
      onClick={() => void onRestore()}
      title="Restore your last saved draft"
    >
      <RotateCcw className="w-3.5 h-3.5" />
      <span>{label}</span>
    </Button>
  );
}
