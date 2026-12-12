import { useId } from "react";
import { formatCents, parseAmountToCents } from "@/lib/format";
import { paymentDue } from "@/lib/invoice-editor";
import type { Invoice } from "@/types/billing";

export function PaymentFields({
  invoice,
  amount,
  onAmount,
  percent,
  onPercent,
}: {
  invoice: Invoice;
  amount: string;
  onAmount: (amount: string) => void;
  percent: string;
  onPercent: (percent: string) => void;
}) {
  const { balance, advance } = paymentDue(invoice);
  const id = useId();
  const money = (value: number) => formatCents(value, invoice.currency);
  const received = parseAmountToCents(amount);
  const exceeded = received > balance;
  return (
    <>
      <dl className="p-3 rounded-xl bg-surface-neutral-50 border border-line-neutral-200 space-y-1.5">
        {[
          ["Total billed", invoice.amountCents],
          ["Agreed advance", invoice.advanceCents ?? 0],
          ["Already paid", invoice.paidCents],
          ["Received now", received],
        ].map(([name, value]) => (
          <div className="flex justify-between" key={name}>
            <dt>{name}</dt>
            <dd>{money(Number(value))}</dd>
          </div>
        ))}
        <div className="flex justify-between font-semibold pt-1 border-t border-line-neutral-200">
          <dt>Balance after payment</dt>
          <dd>{exceeded ? "—" : money(balance - received)}</dd>
        </div>
      </dl>
      <div className="mt-3 flex flex-wrap gap-2">
        {advance > 0 && (
          <button
            type="button"
            className="ui-button ui-button--secondary"
            onClick={() => onAmount((advance / 100).toFixed(2))}
          >
            Advance due · {money(advance)}
          </button>
        )}
        <button
          type="button"
          className="ui-button ui-button--secondary"
          onClick={() => onAmount((balance / 100).toFixed(2))}
        >
          Full balance · {money(balance)}
        </button>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div>
          <label htmlFor={id}>Amount received ({invoice.currency}) *</label>
          <input
            id={id}
            type="number"
            step="0.01"
            min="0.01"
            max={(balance / 100).toFixed(2)}
            required
            value={amount}
            onChange={(e) => onAmount(e.target.value)}
            aria-invalid={exceeded}
            aria-describedby={id + "-help"}
            className="ui-field w-full px-3"
          />
        </div>
        <div>
          <label htmlFor={id + "-pct"}>Share of total (%)</label>
          <input
            id={id + "-pct"}
            type="number"
            min="0"
            max="100"
            step="any"
            value={percent}
            onChange={(e) => onPercent(e.target.value)}
            className="ui-field w-full px-3"
          />
        </div>
        <p id={id + "-help"} className="col-span-2 text-xs" role="status">
          {exceeded
            ? "Amount exceeds the outstanding balance of " +
              money(balance) +
              "."
            : advance > received
              ? money(advance - received) +
                " of the agreed advance will still be due."
              : "To change the agreed advance, edit the invoice."}
        </p>
      </div>
    </>
  );
}
