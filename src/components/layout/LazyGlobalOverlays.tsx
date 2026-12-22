"use client";

import dynamic from "next/dynamic";
import { useAiCapture } from "@/context/AiCaptureContext";
import { useAppUpdates } from "@/context/UpdateContext";
import { useProfiles } from "@/context/ProfileContext";

const LazySmartCaptureDrawer = dynamic(
  () =>
    import("@/components/ai/SmartCaptureDrawer").then(
      (mod) => mod.SmartCaptureDrawer,
    ),
  { ssr: false },
);

const LazyUpdateDialog = dynamic(
  () =>
    import("@/components/ui/UpdateDialog").then((mod) => mod.UpdateDialog),
  { ssr: false },
);

export function SmartCaptureDrawerHost() {
  const { isOpen } = useAiCapture();
  const { isLocked } = useProfiles();
  return isOpen && !isLocked ? <LazySmartCaptureDrawer /> : null;
}

export function UpdateDialogHost() {
  const { isOpen } = useAppUpdates();
  return isOpen ? <LazyUpdateDialog /> : null;
}
