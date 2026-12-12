import { it, expect } from "vitest";
import {
  invoiceDraftSchema,
  invoiceTotals,
  paymentDue,
  percentForCents,
} from "../invoice-editor";

it("suggests only the unpaid portion of an agreement", () => {
  const invoice = {
    amountCents: 100000,
    paidCents: 30000,
    advanceCents: 50000,
  };
  expect(paymentDue(invoice)).toEqual({ balance: 70000, advance: 20000 });
  expect(paymentDue({ ...invoice, paidCents: 50000 }).advance).toBe(0);
  expect(paymentDue({ ...invoice, advanceCents: 0 }).advance).toBe(0);
});

it("rounds tax and then the deposit to whole cents", () => {
  expect(
    invoiceTotals(
      [{ description: "Design", unitPrice: "0.05", quantity: 3 }],
      "0.10",
      "10",
      50,
    ),
  ).toEqual({
    subtotal: 15,
    discountCents: 10,
    taxCents: 1,
    amountCents: 6,
    advanceCents: 3,
    balance: 3,
  });
});

it("only restores explicit issuance intent and preserves duplicate draft codes", () => {
  const status = invoiceDraftSchema.shape.newStatus;
  expect(status.parse(undefined)).toBe("DRAFT");
  expect(status.parse("DRAFT")).toBe("DRAFT");
  expect(status.parse("UNPAID")).toBe("UNPAID");
  expect(status.safeParse("PAID").success).toBe(false);
  expect(invoiceDraftSchema.shape.newCode.parse("CUSTOM-9")).toBe("CUSTOM-9");
});

it("round-trips non-whole advance rates without losing cents on edit", () => {
  const rate = percentForCents(33333, 100000);
  expect(
    invoiceTotals(
      [{ description: "Example", quantity: 1, unitPrice: "1000" }],
      "",
      "",
      rate,
    ).advanceCents,
  ).toBe(33333);
  expect(
    invoiceTotals(
      [{ description: "Example", quantity: 2, unitPrice: "1.005" }],
      "",
      "",
      0,
    ).amountCents,
  ).toBe(202);
});
