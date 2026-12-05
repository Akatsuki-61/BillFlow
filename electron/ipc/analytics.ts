import { ipcMain } from "../security";
import { isNull } from "drizzle-orm";
import { getDb } from "../db";
import { clients, vendors } from "../db/schema";
import { z } from "zod";
import { currencySchema } from "../workflow-validation";
import { listInvoicesWithClient } from "./invoices";
import { listWorkOrders } from "./workOrders";
import { listExpenses } from "./expenses";
import { listTasks } from "./tasks";
import { getOrCreateSettings } from "./settings";
import { cachedExchangeRates } from "../exchange-rates";
import { reportingRecords } from "../../src/lib/currency-conversion";
import { calculateFinancials } from "../../src/lib/financials";
export type { AnalyticsSummaryPayload } from "../../src/types/analytics";
export function getAnalyticsSummary(
  period = "all",
  currency?: string,
  accountingMethod: "accrual" | "cash" = "accrual",
) {
  const db = getDb();
  const parsedCurrency = z.string().max(16).optional().parse(currency);
  const selected =
    parsedCurrency && !["all", "ALL"].includes(parsedCurrency)
      ? currencySchema.parse(parsedCurrency.toUpperCase())
      : getOrCreateSettings().defaultCurrency;
  z.enum(["all", "all-time", "year", "quarter", "month"]).parse(period);
  z.enum(["accrual", "cash"]).parse(accountingMethod);
  const records = reportingRecords(
    {
      invoices: listInvoicesWithClient(),
      workOrders: listWorkOrders(),
      expenses: listExpenses(),
    },
    selected,
    cachedExchangeRates(),
  );
  if (records.missingCurrencies.length)
    throw new Error(
      "Exchange rates are required to report foreign-currency records. Connect once to load rates.",
    );
  return calculateFinancials({
    ...records,
    tasks: listTasks(),
    clientCount: db
      .select({ id: clients.id })
      .from(clients)
      .where(isNull(clients.trashedAt))
      .all().length,
    vendorCount: db
      .select({ id: vendors.id })
      .from(vendors)
      .where(isNull(vendors.trashedAt))
      .all().length,
    period,
    currency: selected,
    accountingMethod,
  });
}
export function registerAnalyticsHandlers() {
  ipcMain.handle(
    "analytics:summary",
    (
      _event,
      period?: string,
      currency?: string,
      accountingMethod?: "accrual" | "cash",
    ) => getAnalyticsSummary(period, currency, accountingMethod),
  );
}
