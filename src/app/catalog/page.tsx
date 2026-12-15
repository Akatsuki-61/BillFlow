import { Suspense } from "react";
import CatalogView from "@/components/catalog/CatalogView";

export default function CatalogPage() {
  return (
    <Suspense fallback={<div className="workspace-page" />}>
      <CatalogView />
    </Suspense>
  );
}
