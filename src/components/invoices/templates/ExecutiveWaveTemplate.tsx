"use client";

import { InvoiceSupplement } from "./InvoiceSupplement";
import { TemplateMetaRows, TemplateRecipientHeader } from "./shared";
import { prepareTemplateModel, type InvoiceTemplateProps } from "./types";

export function ExecutiveWaveTemplate({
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

  const headerContacts = [
    settings?.phone && { label: "Phone:", value: settings.phone, maxW: "" },
    (settings?.email || settings?.website) && {
      label: "Web:",
      value: settings?.email || settings?.website || "",
      maxW: "max-w-[150px] truncate",
    },
    settings?.address && {
      label: "Area:",
      value: settings.address,
      maxW: "max-w-[130px] truncate",
    },
  ].filter((c): c is { label: string; value: string; maxW: string } => Boolean(c));

  return (
    <div
      id="invoice-document-sheet"
      className="w-full max-w-[720px] bg-white text-[#1F242D] rounded-sm shadow-xl min-h-[1020px] relative overflow-hidden select-text border border-black/5 flex flex-col font-sans"
    >
      <div className="absolute top-0 left-0 w-full h-[135px] pointer-events-none z-0">
        <svg viewBox="0 0 720 135" fill="none" xmlns="http://www.w3.org/2000/svg" className="w-full h-full" preserveAspectRatio="none">
          <path d="M 0 0 L 720 0 L 720 68 C 666 61, 600 54, 519 55 C 427 56, 335 70, 239 80 C 183 86, 122 92, 61 94 C 30 95, 0 94, 0 93 Z" fill="#23262B" />
          <path d="M 548 0 C 608 18, 672 31, 720 38 L 720 0 Z" fill="#383D46" />
          <path d="M 239 80 C 335 70, 427 56, 519 55 C 600 54, 666 61, 720 68 L 720 93 C 662 82, 590 71, 509 71 C 417 71, 335 76, 254 80 Z" fill="#8B8F96" />
          <path d="M 264 79 C 346 75, 427 71, 509 71 C 590 71, 662 82, 720 93 L 720 126 C 666 114, 590 96, 509 86 C 427 77, 356 77, 285 79 Z" fill="#CCD0D7" />
          <path d="M 335 76 C 417 77, 498 84, 570 97 C 631 108, 677 118, 720 126 L 720 129 C 677 121, 631 111, 570 99 C 498 86, 417 77, 335 77 Z" fill="#E4E6EA" />
        </svg>
      </div>

      <div className="relative z-10 flex justify-between items-start px-8 pt-5 text-white min-h-[135px]">
        <div className="flex items-center gap-3">
          <div className="relative w-9 h-9 flex-shrink-0 flex items-center justify-center rounded-lg bg-amber-500/15 border border-amber-400/30">
            <img src="/brand/logo-white.png" alt="Logo" className="w-6 h-6 object-contain" />
          </div>
          <div>
            <h1 className="text-[16px] font-black tracking-wide uppercase leading-tight text-white">
              {businessName}
            </h1>
            <p className="text-[9.5px] font-bold tracking-widest text-[#EAA828] uppercase mt-0.5">
              {professionalTitle}
            </p>
          </div>
        </div>

        <div className="flex gap-6 text-right">
          {headerContacts.map((c) => (
            <div key={c.label} className="text-left">
              <span className="block text-[9px] font-extrabold text-[#EAA828] uppercase tracking-wider">
                {c.label}
              </span>
              <span className={`block text-[10px] font-semibold text-neutral-200 mt-0.5 ${c.maxW}`}>
                {c.value}
              </span>
            </div>
          ))}
        </div>
      </div>

      <div className="relative z-10 px-8 pt-3 pb-8 flex-1 flex flex-col">
        <div className="flex justify-between items-start mb-6">
          <div className="max-w-[320px]">
            <TemplateRecipientHeader
              heading={labels.recipientToPrefix}
              headingClass="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-1"
              invoice={invoice}
              client={client}
              contactPerson={contactPerson}
              includeRole={false}
            />
          </div>

          <div className="text-right">
            <div className="text-[34px] font-black tracking-[3px] text-slate-900 uppercase leading-none mb-3">
              {labels.title}
            </div>
            <div className="space-y-1.5 text-xs">
              <TemplateMetaRows
                invoice={invoice}
                labels={labels}
                formatDate={formatDate}
                labelClass="text-slate-500 font-bold"
                valueClass="text-slate-900"
              />
              <div className="pt-1.5 flex justify-end">
                <span className="inline-flex items-center px-3 py-0.5 rounded-full text-[10px] font-extrabold tracking-wider uppercase border border-amber-400 bg-amber-50 text-amber-800">
                  {invoice.status.replace("_", " ")}
                </span>
              </div>
            </div>
          </div>
        </div>

        <div className="w-full mb-6 rounded overflow-hidden">
          <table className="w-full border-collapse text-left">
            <thead>
              <tr className="text-xs font-extrabold uppercase tracking-wider text-white">
                <th className="py-2.5 px-3 bg-[#EAA828] text-slate-950 w-10 text-center">No.</th>
                <th className="py-2.5 px-4 bg-[#EAA828] text-slate-950">Item Description</th>
                <th className="py-2.5 px-4 bg-[#20232A] text-right w-28">Price</th>
                <th className="py-2.5 px-3 bg-[#20232A] text-center w-16">Qty</th>
                <th className="py-2.5 px-4 bg-[#20232A] text-right w-28">Total</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {displayItems.map((item, index) => (
                <tr key={index} className={index % 2 === 1 ? "bg-[#F1F3F7]" : "bg-white"}>
                  <td className="py-3 px-3 text-center text-xs font-bold text-slate-400 tabular-nums">
                    {index + 1}
                  </td>
                  <td className="py-3 px-4">
                    <div className="text-xs font-bold text-slate-900">{item.description}</div>
                  </td>
                  <td className="py-3 px-4 text-right text-xs font-semibold text-slate-700 tabular-nums">
                    {formatMoney(item.unitPriceCents, invoice.currency)}
                  </td>
                  <td className="py-3 px-3 text-center text-xs font-semibold text-slate-700 tabular-nums">
                    {item.quantity}
                  </td>
                  <td className="py-3 px-4 text-right text-xs font-extrabold text-slate-900 tabular-nums">
                    {formatMoney(item.quantity * item.unitPriceCents, invoice.currency)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="flex justify-end mb-6 pt-2">
          <div className="w-full max-w-xs space-y-1.5 text-xs">
            <div className="flex justify-between text-slate-600 py-0.5">
              <span className="font-semibold">Sub Total:</span>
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
                <span className="font-semibold">Tax / VAT:</span>
                <span className="font-bold text-slate-900 tabular-nums">
                  {formatMoney(invoice.taxCents, invoice.currency)}
                </span>
              </div>
            ) : null}

            <div className="mt-2 bg-[#EAA828] text-slate-950 px-4 py-2.5 rounded-sm flex justify-between items-center font-black">
              <span className="text-xs uppercase tracking-wider">{labels.grandTotalLabel}</span>
              <span className="text-base tabular-nums">
                {formatMoney(invoice.amountCents, invoice.currency)}
              </span>
            </div>

            {invoice.advanceCents ? (
              <div className="flex justify-between text-slate-700 pt-2 py-0.5">
                <span className="font-bold">Required Advance:</span>
                <span className="font-extrabold text-slate-900 tabular-nums">
                  {formatMoney(invoice.advanceCents, invoice.currency)}
                </span>
              </div>
            ) : null}
            {!labels.isQuote && paidCents > 0 ? (
              <div className="flex justify-between text-emerald-600 py-0.5">
                <span className="font-bold">Amount Paid:</span>
                <span className="font-extrabold tabular-nums">
                  {formatMoney(paidCents, invoice.currency)}
                </span>
              </div>
            ) : null}
            {!labels.isQuote && (
              <div className="flex justify-between text-slate-900 pt-1 border-t border-slate-200 py-0.5 font-black">
                <span>Balance Due:</span>
                <span className="text-sm tabular-nums">
                  {formatMoney(balanceDueCents, invoice.currency)}
                </span>
              </div>
            )}
          </div>
        </div>

        <InvoiceSupplement invoice={invoice} client={client} settings={settings} />

        <div className="mt-auto pt-4 border-t border-slate-200">
          <div className="max-w-xl">
            <h5 className="text-xs font-black text-slate-900 mb-1">Thank you for your business!</h5>
            <p className="text-[10px] text-slate-500 leading-relaxed">
              <strong className="text-slate-700">TERMS: </strong>
              {publicTerms ||
                "Payment due within specified due date. All software deliverables and intellectual property transfer upon final settlement."}
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}

export default ExecutiveWaveTemplate;
