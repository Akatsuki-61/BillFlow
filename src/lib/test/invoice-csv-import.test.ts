import { describe, expect, it } from "vitest";
import {
  INVOICE_CSV_SAMPLE,
  parseInvoiceCsv,
} from "../invoice-csv-import";
import type { ClientWithStats } from "@/types/billing";

const sampleClients: ClientWithStats[] = [
  {
    id: "cli-serendib",
    name: "Serendib Tech Partners",
    category: "SaaS",
    contactPerson: "Kasun",
    contactRole: null,
    email: "billing@serendibtech.lk",
    phone: null,
    whatsappPhone: null,
    billingAddress: null,
    relationshipNotes: null,
    photoData: null,
    currency: "USD",
    driveUrl: null,
    hasQuickBill: true,
    archivedAt: null,
    createdAt: "2026-01-01T00:00:00Z",
    updatedAt: "2026-01-01T00:00:00Z",
    totalBilledCents: 0,
    totalPaidCents: 0,
    outstandingBalanceCents: 0,
    invoicesCount: 0,
    recentInvoices: [],
  },
];

describe("parseInvoiceCsv", () => {
  it("parses INVOICE_CSV_SAMPLE cleanly matching existing and new clients", () => {
    const result = parseInvoiceCsv(INVOICE_CSV_SAMPLE, sampleClients, "USD", 7);
    expect(result.errors).toEqual([]);
    expect(result.invoices).toHaveLength(2);
    expect(result.invoices[0]).toMatchObject({
      matchedClientId: "cli-serendib",
      currency: "USD",
      amountCents: 120000,
      advanceCents: 60000,
      status: "UNPAID",
    });
    expect(result.invoices[1]).toMatchObject({
      matchedClientId: undefined,
      clientName: "Ceylon Roasters",
      clientEmail: "accounts@ceylonroasters.lk",
      currency: "LKR",
      amountCents: 15000000,
      advanceCents: 0,
      status: "DRAFT",
    });
  });

  it("handles UTF-8 BOM, quoted commas, multi-row invoice_code grouping, and default due date", () => {
    const csv = [
      "\uFEFFinvoice_code,client_name,client_email,item_description,quantity,unit_price,currency,issue_date,advance_percent",
      'INV-BULK-1,"Serendib Tech Partners","","Design System, UI Kit",2,250.50,USD,2026-12-01,20',
      'INV-BULK-1,"Serendib Tech Partners","","API Integration",1,500.00,USD,2026-12-01,20',
    ].join("\r\n");

    const result = parseInvoiceCsv(csv, sampleClients, "USD", 7);
    expect(result.errors).toEqual([]);
    expect(result.invoices).toHaveLength(1);
    expect(result.invoices[0]).toMatchObject({
      code: "INV-BULK-1",
      matchedClientId: "cli-serendib",
      dueDate: "2026-12-08",
      amountCents: 100100,
      advanceCents: 20020,
      sourceRows: [2, 3],
    });
    expect(result.invoices[0].items).toHaveLength(2);
  });

  it("reports row-level validation errors without crashing valid rows", () => {
    const csv = [
      "client_name,client_email,item_description,quantity,unit_price,currency,issue_date,status",
      "Unknown Co,not-an-email,Work,1,100,USD,2026-12-01,UNPAID",
      "Serendib Tech Partners,billing@serendibtech.lk,Work,1,0,USD,2026-12-01,UNPAID",
      "Serendib Tech Partners,billing@serendibtech.lk,Bad Date,1,100,USD,2026-02-30,UNPAID",
      "Serendib Tech Partners,billing@serendibtech.lk,Valid Work,1,150,USD,2026-12-01,UNPAID",
    ].join("\n");

    const result = parseInvoiceCsv(csv, sampleClients, "USD", 7);
    expect(result.errors).toHaveLength(3);
    expect(result.errors.map((e) => e.rowNumber)).toEqual([2, 3, 4]);
    expect(result.invoices).toHaveLength(1);
    expect(result.invoices[0].amountCents).toBe(15000);
  });
});
