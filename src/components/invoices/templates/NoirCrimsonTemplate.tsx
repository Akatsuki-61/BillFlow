"use client";

import { InvoiceSupplement } from "./InvoiceSupplement";
import { Phone, Mail, Globe, MapPin } from "@/components/icons";
import { prepareTemplateModel, type InvoiceTemplateProps } from "./types";

function NoirChevrons({ direction }: { direction: "right" | "left" }) {
  const offsets = direction === "right" ? [4, 20, 36, 52] : [64, 48, 32, 16];
  const tipDelta = direction === "right" ? 12 : -12;
  return (
    <svg width="64" height="28" viewBox="0 0 68 28" fill="none" className="shrink-0">
      {offsets.map((x) => (
        <path
          key={x}
          d={`M${x} 2L${x + tipDelta} 14L${x} 26`}
          stroke="#D9383A"
          strokeWidth="2.8"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      ))}
    </svg>
  );
}

export function NoirCrimsonTemplate({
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
      className="w-full max-w-[720px] bg-[#111215] text-[#FFFFFF] rounded-sm shadow-2xl min-h-[1020px] relative overflow-hidden select-text border border-white/10 flex flex-col font-sans"
    >
      <div className="flex flex-col items-center justify-center pt-8 pb-3 px-8 text-center select-none">
        <div className="flex items-center gap-3">
          <div className="w-6 h-6 grid grid-cols-2 gap-1 p-0.5 shrink-0">
            {[0, 1, 2, 3].map((dot) => (
              <div key={dot} className="w-2 h-2 rounded-full border-2 border-white" />
            ))}
          </div>
          <div className="text-left">
            <div className="text-[14px] font-black tracking-widest text-white uppercase leading-tight">
              {businessName}
            </div>
            <div className="text-[9px] font-bold tracking-[0.22em] text-zinc-400 uppercase leading-tight mt-0.5">
              {professionalTitle}
            </div>
          </div>
        </div>

        <h1 className="text-[38px] font-black tracking-[0.28em] text-white uppercase text-center mt-4 mb-2 leading-none">
          {labels.title}
        </h1>
      </div>

      <div className="flex items-center justify-between px-8 py-3 mb-3">
        <NoirChevrons direction="right" />

        <div className="min-w-0 flex-1 px-4">
          <div className="text-xs">
            <span className="font-bold text-[#D9383A]">
              {labels.recipientToPrefix.replace(":", ".")}{" "}
            </span>
            <span className="font-extrabold text-white text-sm">
              {client?.name || invoice.clientName}
            </span>
          </div>
          <div className="text-[11px] text-zinc-400 mt-1 space-y-0.5 leading-tight">
            {contactPerson && <div>{contactPerson}</div>}
            {client?.phone && <div>{client.phone}</div>}
            <div>{client?.email || invoice.clientEmail || "client@domain.com"}</div>
            <div>{client?.category ? `${client.category} Client` : "Client Account"}</div>
          </div>
        </div>

        <div className="w-[1.5px] h-16 bg-[#D9383A]/40 shrink-0 mx-2" />

        <div className="min-w-0 flex-1 px-4 text-left">
          <div className="space-y-1 text-xs">
            <div className="flex items-center gap-2">
              <span className="font-bold text-[#D9383A] w-24">{labels.codeLabel}</span>
              <span className="font-black text-white">{invoice.code}</span>
            </div>
            <div className="flex items-center gap-2">
              <span className="font-bold text-[#D9383A] w-24">Date:</span>
              <span className="font-medium text-white">{formatDate(invoice.issueDate)}</span>
            </div>
            <div className="flex items-center gap-2">
              <span className="font-bold text-[#D9383A] w-24">{labels.dueDateLabel}</span>
              <span className="font-medium text-white">
                {invoice.dueDate
                  ? formatDate(invoice.dueDate)
                  : labels.isQuote
                    ? "Upon Agreement"
                    : "On Receipt"}
              </span>
            </div>
          </div>
        </div>

        <NoirChevrons direction="left" />
      </div>

      <div className="px-8 my-2 flex-1">
        <div className="w-full border border-[#D9383A] rounded-full px-4 py-2 flex items-center justify-between text-[11px] font-bold text-zinc-300 uppercase tracking-wider mb-2">
          <div className="w-[10%] text-left text-[#D9383A]">NO.</div>
          <div className="w-[46%] text-left">ITEM DESCRIPTION</div>
          <div className="w-[18%] text-right">PRICE</div>
          <div className="w-[10%] text-center">QTY</div>
          <div className="w-[16%] flex justify-end">
            <span className="bg-[#D9383A] text-white px-3.5 py-0.5 rounded-full font-black text-center text-[10px] tracking-widest shadow-sm">
              TOTAL
            </span>
          </div>
        </div>

        <div className="space-y-1">
          {displayItems.map((item, idx) => {
            const isPill = idx % 2 === 1;
            const lineTotal = item.quantity * item.unitPriceCents;
            return (
              <div
                key={idx}
                className={`w-full flex items-center px-4 py-2.5 rounded-full text-white text-xs transition-all ${
                  isPill ? "bg-[#D9383A] font-semibold shadow-sm" : "font-medium"
                }`}
              >
                <div className={`w-[10%] text-left ${isPill ? "font-black" : "text-zinc-400 font-bold"}`}>
                  {String(idx + 1).padStart(2, "0")}
                </div>
                <div className="w-[46%] text-left pr-2">
                  <div className={`${isPill ? "font-black" : "font-bold"} leading-tight text-white`}>
                    {item.description}
                  </div>
                </div>
                <div className={`w-[18%] text-right ${isPill ? "font-bold text-white" : "text-zinc-200 font-medium"}`}>
                  {formatMoney(item.unitPriceCents, invoice.currency)}
                </div>
                <div className={`w-[10%] text-center ${isPill ? "font-bold text-white" : "text-zinc-200 font-medium"}`}>
                  {item.quantity}
                </div>
                <div className={`w-[16%] text-right text-white ${isPill ? "font-black" : "font-extrabold"}`}>
                  {formatMoney(lineTotal, invoice.currency)}
                </div>
              </div>
            );
          })}
        </div>

        <div className="mt-6 flex justify-end items-start">
          <div className="w-[46%] text-right space-y-1.5 text-xs">
            <div className="flex justify-between items-center text-zinc-400">
              <span>Sub-Total:</span>
              <span className="font-semibold text-white">
                {formatMoney(subtotalCents, invoice.currency)}
              </span>
            </div>
            {invoice.discountCents ? (
              <div className="flex justify-between items-center text-emerald-400">
                <span>Discount:</span>
                <span className="font-semibold">
                  -{formatMoney(invoice.discountCents, invoice.currency)}
                </span>
              </div>
            ) : null}
            {invoice.taxCents ? (
              <div className="flex justify-between items-center text-zinc-400">
                <span>Tax Vat:</span>
                <span className="font-semibold text-white">
                  {formatMoney(invoice.taxCents, invoice.currency)}
                </span>
              </div>
            ) : null}
            {invoice.advanceCents ? (
              <div className="flex justify-between items-center text-amber-400">
                <span>Required Advance:</span>
                <span className="font-semibold">
                  {formatMoney(invoice.advanceCents, invoice.currency)}
                </span>
              </div>
            ) : null}
            {!labels.isQuote && paidCents > 0 && (
              <div className="flex justify-between items-center text-emerald-400">
                <span>Paid Amount:</span>
                <span className="font-semibold">
                  {formatMoney(paidCents, invoice.currency)}
                </span>
              </div>
            )}
            {!labels.isQuote && paidCents > 0 && balanceDueCents > 0 && (
              <div className="flex justify-between items-center text-rose-400">
                <span>Balance Due:</span>
                <span className="font-semibold">
                  {formatMoney(balanceDueCents, invoice.currency)}
                </span>
              </div>
            )}

            <div className="flex justify-between items-center pt-2.5 border-t border-[#D9383A]/30">
              <span className="text-sm font-black text-[#D9383A] uppercase tracking-wider">
                {labels.totalLabel}
              </span>
              <span className="text-2xl font-black text-[#D9383A]">
                {formatMoney(invoice.amountCents, invoice.currency)}
              </span>
            </div>
          </div>
        </div>

        <div className="my-6">
          <div className="w-full border-[1.5px] border-[#D9383A] rounded-[28px] p-4 text-center">
            <div className="text-xs font-bold text-[#D9383A] uppercase tracking-wider mb-1.5">
              Terms &amp; Condition.
            </div>
            <p className="text-[10px] text-zinc-400 leading-relaxed max-w-xl mx-auto">
              {publicTerms ||
                "Payment is due within agreed terms. Thank you for your partnership."}
            </p>
          </div>
        </div>
      </div>

      <InvoiceSupplement invoice={invoice} client={client} settings={settings} />

      <div className="w-full bg-[#D9383A] h-[38px] mt-auto flex items-center justify-around px-6 text-white text-[10px] font-medium select-none shrink-0">
        <div className="flex items-center gap-1.5">
          <Phone variant="solid" className="w-3.5 h-3.5 text-white" />
          <span>{settings?.phone || ""}</span>
        </div>
        <div className="flex items-center gap-1.5">
          <Mail className="w-3.5 h-3.5 text-white" />
          <span>{settings?.email || ""}</span>
        </div>
        <div className="flex items-center gap-1.5">
          <Globe className="w-3.5 h-3.5 text-white" />
          <span>{settings?.website || ""}</span>
        </div>
        <div className="flex items-center gap-1.5 truncate max-w-[200px]">
          <MapPin className="w-3.5 h-3.5 text-white shrink-0" />
          <span className="truncate">{settings?.address || ""}</span>
        </div>
      </div>
    </div>
  );
}

export default NoirCrimsonTemplate;
