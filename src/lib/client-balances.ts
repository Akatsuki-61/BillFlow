import { convertCents, type ExchangeRates } from "./currency-conversion";
import type { ClientWithStats } from "../types/billing";

/** A client's progress and displayed balances must use the same reporting currency. */
export function clientBalanceInCurrency(
  client: ClientWithStats,
  field: "billed" | "paid" | "outstanding",
  currency: string,
  rates: ExchangeRates | null,
): number | null {
  const values =
    client.totalsByCurrency && Object.keys(client.totalsByCurrency).length
      ? client.totalsByCurrency
      : {
          [client.currency]: {
            billed: client.totalBilledCents,
            paid: client.totalPaidCents,
            outstanding: client.outstandingBalanceCents,
          },
        };
  let total = 0;
  for (const [source, amounts] of Object.entries(values)) {
    const converted = convertCents(amounts![field], source, currency, rates);
    if (converted === null) return null;
    total += converted;
  }
  return total;
}
