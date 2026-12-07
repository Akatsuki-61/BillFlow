/**
 * Outsourcing Route Page (`/outsourcing`)
 *
 * Hosts the Outsourcing & Subcontractor Operations Hub (`OutsourcingView`),
 * connecting Kanban tasks, client invoices, vendor profiles, payable work orders,
 * payout settlements, live voucher PDF previews, and unified Trash recovery.
 */
import OutsourcingView from "@/components/outsourcing/OutsourcingView";
import { Metadata } from "next";
import { Suspense } from "react";

// Route metadata for SEO and browser tab title
export const metadata: Metadata = {
  title: "Outsourcing | BillFlow Operations Hub",
  description: "Vendor directory, balances, and payout tracking",
};

// Dedicated /outsourcing route page wrapped in Suspense for URL searchParams hydration
export default function OutsourcingPage() {
  return (
    <Suspense fallback={<div className="workspace-page" />}>
      <OutsourcingView />
    </Suspense>
  );
}
