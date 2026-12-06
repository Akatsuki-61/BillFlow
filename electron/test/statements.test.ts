/**
 * Statement HTML Generator Tests (`electron/test/statements.test.ts`)
 *
 * Verifies table wrapping/escaping invariants for both Client and Vendor statements
 * and confirms the CV-style sidebar renders vendor profile and bank details.
 */
import { expect, it } from "vitest";
import { statementHtml } from "../ipc/statements";

it.each([
  ["Client", "Issue date", "INV-2026-001"],
  ["Vendor", "Payout due", "VND-INV-12345678"],
] as const)("keeps %s statement metadata on one line and wraps free text", (kind, dateHeader, reference) => {
  const html = statementHtml("Palm Grove Cafe", "BillFlow QA", kind, [{
    code: reference,
    date: "2026-12-03",
    description: "Website work & hosting",
    currency: "LKR",
    amount: 100000,
    paid: 10000,
    balance: 90000,
    payments: [{ date: "2026-12-05", amount: 10000, reference: "Deposit <confirmed>" }],
  }]);

  expect(html).toMatch(/th,td\{[^}]*white-space:nowrap\}/);
  expect(html).toContain("td.reference>span{max-inline-size:17ch;overflow-wrap:anywhere}");
  expect(html).toContain("td.wrap{white-space:normal;overflow-wrap:anywhere}");
  expect(html).toContain(
    `<th scope="col">Reference</th><th scope="col">${dateHeader}</th><th scope="col">Description</th><th scope="col">Currency</th>`,
  );
  expect(html).toContain(
    `<td class="reference"><span>${reference}</span></td><td>2026-12-03</td><td class="wrap">Website work &amp; hosting</td><td>LKR</td><td class="number"><span>1,<wbr>000.00</span></td>`,
  );
  expect(html).toContain(
    `<td class="reference"><span>${reference}</span></td><td>2026-12-05</td><td class="wrap">Deposit &lt;confirmed&gt;</td><td>LKR</td>`,
  );
});

it("renders CV-style sidebar profile details and bank info for vendor statements", () => {
  const html = statementHtml(
    "PixelCraft",
    "Chethaka Lakshitha",
    "Vendor",
    [
      {
        code: "VND-INV-6216ADD3",
        date: "2026-12-10",
        description: "UI Design System",
        currency: "LKR",
        amount: 20000000,
        paid: 10000000,
        balance: 10000000,
        payments: [{ date: "2026-12-06", amount: 10000000 }],
      },
    ],
    {
      subtitle: "UI Designer",
      email: "hello@pixelcraft.lk",
      phone: "+94760180500",
      paymentDetails: "Commercial Bank\nA/C 8001234567",
      notes: "Preferred UI partner",
    },
  );

  expect(html).toContain("cv-sidebar");
  expect(html).toContain("UI Designer");
  expect(html).toContain("+94760180500");
  expect(html).toContain("Commercial Bank");
  expect(html).toContain("A/C 8001234567");
  expect(html).toContain("Preferred UI partner");
});
