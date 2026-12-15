"use client";

import { InvoiceSupplement } from "./InvoiceSupplement";
import {
  TemplateContactBar,
  TemplateMetaRows,
  TemplateRecipientHeader,
} from "./shared";
import { prepareTemplateModel, type InvoiceTemplateProps } from "./types";

export function ScarletModernTemplate({
  invoice,
  client,
  settings,
  publicTerms,
  businessName,
  professionalTitle,
  documentKind,
  formatMoney,
  formatDate,
}: InvoiceTemplateProps) {
  const {
    labels,
    contactPerson,
    subtotalCents,
    paidCents,
    balanceDueCents,
    displayItems,
  } = prepareTemplateModel(invoice, client, documentKind);

  return (
    <div
      id="invoice-document-sheet"
      className="w-full max-w-[720px] bg-white text-[#1F242D] rounded-sm shadow-xl min-h-[1020px] relative overflow-hidden select-text border border-black/5 flex flex-col font-sans"
    >
      <div className="relative w-full h-[125px] overflow-hidden select-none">
        <div className="absolute inset-0 pointer-events-none z-0">
          <svg viewBox="0 0 720 125" fill="none" xmlns="http://www.w3.org/2000/svg" className="w-full h-full" preserveAspectRatio="none">
            <polygon points="0,0 295,0 380,125 0,125" fill="#1E2229" />
            <polygon points="295,0 720,0 720,125 380,125" fill="#E5252A" />
          </svg>
        </div>

        <div className="relative z-10 flex justify-between items-center h-full px-8 text-white">
          <div className="flex items-center gap-3.5 max-w-[280px]">
            <div className="w-10 h-10 rounded-lg bg-[#E5252A] flex items-center justify-center p-2 shadow-sm flex-shrink-0">
              <img src="/brand/logo-white.png" alt="Logo" className="w-6 h-6 object-contain" />
            </div>
            <div className="min-w-0">
              <h1 className="text-[17px] font-black uppercase tracking-wider leading-tight text-white truncate">
                {businessName}
              </h1>
              <p className="text-[9.5px] font-bold text-neutral-300 uppercase tracking-widest truncate mt-0.5">
                {professionalTitle}
              </p>
            </div>
          </div>

          <div className="text-right">
            <div className="text-[32px] font-black tracking-[2px] text-white uppercase leading-none mb-2">
              {labels.title}
            </div>
            <div className="space-y-1.5 text-xs text-white/90">
              <TemplateMetaRows
                invoice={invoice}
                labels={labels}
                formatDate={formatDate}
                labelClass="text-white/75 font-bold"
                valueClass="text-white"
              />
            </div>
          </div>
        </div>
      </div>

      <div className="relative z-10 px-8 pt-7 pb-4 flex-1 flex flex-col">
        <div className="mb-6">
          <TemplateRecipientHeader
            heading={labels.recipientHeadingUpper}
            headingClass="text-[11px] font-black text-[#E5252A] uppercase tracking-wider mb-1"
            invoice={invoice}
            client={client}
            contactPerson={contactPerson}
          />
        </div>

        <div className="w-full mb-6">
          <table className="w-full border-collapse text-left">
            <thead>
              <tr className="text-xs font-extrabold uppercase tracking-wider text-white">
                <th className="py-2.5 px-3 bg-[#E5252A] text-white w-10 text-center">No.</th>
                <th className="py-2.5 px-4 bg-[#E5252A] text-white">Product Description</th>
                <th className="py-2.5 px-4 bg-[#1E2229] text-right w-28 text-white">Price</th>
                <th className="py-2.5 px-3 bg-[#1E2229] text-center w-16 text-white">QTY.</th>
                <th className="py-2.5 px-4 bg-[#1E2229] text-right w-28 text-white">Total</th>
              </tr>
            </thead>
            <tbody>
              {displayItems.map((item, index) => (
                <tr key={index} className="border-b border-dotted border-slate-300 hover:bg-slate-50/50 transition-colors">
                  <td className="py-3.5 px-3 text-center text-xs font-bold text-slate-400 tabular-nums align-top">
                    {index + 1}
                  </td>
                  <td className="py-3.5 px-4 align-top">
                    <div className="text-xs font-bold text-slate-900">{item.description}</div>
                  </td>
                  <td className="py-3.5 px-4 text-right text-xs font-semibold text-slate-700 tabular-nums align-top">
                    {formatMoney(item.unitPriceCents, invoice.currency)}
                  </td>
                  <td className="py-3.5 px-3 text-center text-xs font-semibold text-slate-700 tabular-nums align-top">
                    {item.quantity}
                  </td>
                  <td className="py-3.5 px-4 text-right text-xs font-bold text-slate-900 tabular-nums align-top">
                    {formatMoney(item.quantity * item.unitPriceCents, invoice.currency)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="grid grid-cols-2 gap-8 items-start mb-6 pt-2">
          <div>
            <div className="text-xs font-extrabold text-slate-700 uppercase tracking-wider">
              {labels.isQuote
                ? "Proposal Estimate"
                : balanceDueCents > 0
                  ? "Total Due"
                  : "Amount Settled"}
            </div>
            <div className="text-[28px] font-black text-[#E5252A] tabular-nums mt-1 leading-none tracking-tight">
              {formatMoney(
                labels.isQuote
                  ? invoice.amountCents
                  : balanceDueCents > 0
                    ? balanceDueCents
                    : invoice.amountCents,
                invoice.currency,
              )}{" "}
              {invoice.currency}
            </div>
            {invoice.advanceCents ? (
              <div className="mt-2 text-xs text-slate-600 font-semibold">
                Required Advance:{" "}
                <span className="font-bold text-slate-900">
                  {formatMoney(invoice.advanceCents, invoice.currency)}
                </span>
              </div>
            ) : null}
            {!labels.isQuote && paidCents > 0 ? (
              <div className="text-xs text-emerald-600 font-semibold mt-0.5">
                Paid to date:{" "}
                <span className="font-bold">{formatMoney(paidCents, invoice.currency)}</span>
              </div>
            ) : null}
          </div>

          <div className="space-y-1.5 text-xs">
            <div className="flex justify-between text-slate-600 py-0.5">
              <span className="font-semibold">Subtotal:</span>
              <span className="font-bold text-slate-900 tabular-nums">
                {formatMoney(subtotalCents, invoice.currency)}
              </span>
            </div>
            {invoice.discountCents ? (
              <div className="flex justify-between text-rose-600 py-0.5">
                <span className="font-semibold">Discount:</span>
                <span className="font-bold tabular-nums">
                  -{formatMoney(invoice.discountCents, invoice.currency)}
                </span>
              </div>
            ) : null}
            {invoice.taxCents ? (
              <div className="flex justify-between text-slate-600 py-0.5">
                <span className="font-semibold">Tax:</span>
                <span className="font-bold text-slate-900 tabular-nums">
                  {formatMoney(invoice.taxCents, invoice.currency)}
                </span>
              </div>
            ) : null}
          </div>
        </div>

        <div className="w-full bg-[#E5252A] text-white px-5 py-2.5 rounded-sm flex justify-between items-center mb-6 shadow-sm">
          <span className="text-sm font-black uppercase tracking-wider text-white">
            {labels.totalLabel}
          </span>
          <span className="text-lg font-black text-white tabular-nums tracking-wide">
            {formatMoney(invoice.amountCents, invoice.currency)}
          </span>
        </div>

        <div className="mt-auto pb-3">
          <div className="max-w-xl">
            <div className="text-xs font-black text-[#E5252A] uppercase tracking-wider mb-1">
              Terms &amp; Conditions:
            </div>
            <p className="text-[10px] text-slate-600 leading-relaxed font-medium">
              {publicTerms ||
                "Payment is due within agreed terms. All deliverable milestones, intellectual property, and documentation transfer upon final settlement."}
            </p>
          </div>
        </div>
      </div>

      <InvoiceSupplement invoice={invoice} client={client} settings={settings} />

      <div className="relative w-full h-[40px] overflow-hidden select-none">
        <div className="absolute inset-0 pointer-events-none z-0">
          <svg viewBox="0 0 720 40" fill="none" xmlns="http://www.w3.org/2000/svg" className="w-full h-full" preserveAspectRatio="none">
            <polygon points="0,0 470,0 520,40 0,40" fill="#E5252A" />
            <polygon points="470,0 720,0 720,40 520,40" fill="#1E2229" />
          </svg>
        </div>
        <TemplateContactBar settings={settings} />
      </div>
    </div>
  );
}

export default ScarletModernTemplate;
