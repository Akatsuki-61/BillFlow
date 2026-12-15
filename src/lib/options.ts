import type { Currency, InvoiceTemplateId } from "@/types/billing";

export interface CurrencyOption {
  code: Currency;
  symbol: string;
  name: string;
  shortLabel: string;
  fullLabel: string;
}

export const CURRENCY_OPTIONS: readonly CurrencyOption[] = [
  {
    code: "USD",
    symbol: "$",
    name: "US Dollar",
    shortLabel: "USD ($)",
    fullLabel: "USD ($ - US Dollar)",
  },
  {
    code: "LKR",
    symbol: "Rs.",
    name: "Sri Lankan Rupee",
    shortLabel: "LKR (Rs.)",
    fullLabel: "LKR (Rs. - Sri Lankan Rupee)",
  },
  {
    code: "EUR",
    symbol: "€",
    name: "Euro",
    shortLabel: "EUR (€)",
    fullLabel: "EUR (€ - Euro)",
  },
  {
    code: "GBP",
    symbol: "£",
    name: "British Pound",
    shortLabel: "GBP (£)",
    fullLabel: "GBP (£ - British Pound)",
  },
  {
    code: "CAD",
    symbol: "CA$",
    name: "Canadian Dollar",
    shortLabel: "CAD (CA$)",
    fullLabel: "CAD (CA$ - Canadian Dollar)",
  },
] as const;

export const CURRENCY_CODES: readonly Currency[] = CURRENCY_OPTIONS.map(
  (c) => c.code,
);

export interface InvoiceTemplateOption {
  id: InvoiceTemplateId;
  name: string;
  summary: string;
  description: string;
  surfaceLabel: "Light" | "Dark";
  color: string;
}

export const INVOICE_TEMPLATE_OPTIONS: readonly InvoiceTemplateOption[] = [
  {
    id: "geometric-teal",
    name: "Geometric Teal",
    summary: "Teal & slate header on white",
    description: "Teal and slate angled header on white",
    surfaceLabel: "Light",
    color: "#00A887",
  },
  {
    id: "executive-wave",
    name: "Executive Wave",
    summary: "Charcoal wave & amber table",
    description: "Charcoal wave header and amber table",
    surfaceLabel: "Light",
    color: "#EAA828",
  },
  {
    id: "scarlet-modern",
    name: "Scarlet Modern",
    summary: "Split red header & dotted rows",
    description: "Split red header and dotted item rows",
    surfaceLabel: "Light",
    color: "#E5252A",
  },
  {
    id: "apex-orange",
    name: "Apex Orange",
    summary: "Orange header & grid table",
    description: "Orange diagonal header and bordered grid",
    surfaceLabel: "Light",
    color: "#F25C05",
  },
  {
    id: "noir-crimson",
    name: "Noir Crimson",
    summary: "Dark page with red pill rows",
    description: "Dark page with red pill rows",
    surfaceLabel: "Dark",
    color: "#D9383A",
  },
] as const;

export const INVOICE_TEMPLATE_NAMES: Record<InvoiceTemplateId, string> =
  Object.fromEntries(
    INVOICE_TEMPLATE_OPTIONS.map((t) => [t.id, t.name]),
  ) as Record<InvoiceTemplateId, string>;
