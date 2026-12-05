import { Suspense } from "react";
import TrashView from "@/components/trash/TrashView";

export default function TrashPage() {
  return (
    <Suspense fallback={<div className="workspace-page" />}>
      <TrashView />
    </Suspense>
  );
}
