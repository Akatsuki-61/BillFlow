"use client";

import { Mail, MapPin, Phone } from "@/components/icons";
import type { Client, InvoiceWithClient } from "@/types/billing";
import type { AppSettings } from "@/types/settings";
import type { getTemplateDocumentLabels } from "./types";

type Labels = ReturnType<typeof getTemplateDocumentLabels>;

export function TemplateMetaRows({
  invoice,
  labels,
  formatDate,
  labelClass,
  valueClass,
  rowClass = "flex justify-end gap-4",
  valueAlignClass = "min-w-[95px] text-right",
}: {
  invoice: InvoiceWithClient;
  labels: Labels;
  formatDate: (dateStr: string) => string;
  labelClass: string;
  valueClass: string;
  rowClass?: string;
  valueAlignClass?: string;
}) {
  return (
    <>
      <div className={rowClass}>
        <span className={labelClass}>{labels.codeLabel}</span>
        <span className={`font-extrabold tabular-nums ${valueClass} ${valueAlignClass}`}>
          {invoice.code}
        </span>
      </div>
      <div className={rowClass}>
        <span className={labelClass}>Date:</span>
        <span className={`font-semibold ${valueClass} ${valueAlignClass}`}>
          {formatDate(invoice.issueDate)}
        </span>
      </div>
      {invoice.dueDate && (
        <div className={rowClass}>
          <span className={labelClass}>{labels.dueDateLabel}</span>
          <span className={`font-semibold ${valueClass} ${valueAlignClass}`}>
            {formatDate(invoice.dueDate)}
          </span>
        </div>
      )}
    </>
  );
}

export function TemplateContactBar({
  settings,
  brandClass = "text-neutral-300",
}: {
  settings: AppSettings | null;
  brandClass?: string;
}) {
  return (
    <div className="relative z-10 flex items-center justify-between h-full px-8 text-white text-[11px] font-semibold">
      <div className="flex items-center gap-6 text-white">
        {settings?.phone && (
          <div className="flex items-center gap-1.5">
            <Phone variant="solid" className="w-3.5 h-3.5 text-white opacity-90" />
            <span>{settings.phone}</span>
          </div>
        )}
        {(settings?.email || settings?.website) && (
          <div className="flex items-center gap-1.5">
            <Mail className="w-3.5 h-3.5 text-white opacity-90" />
            <span>{settings?.email || settings?.website}</span>
          </div>
        )}
        {settings?.address && (
          <div className="flex items-center gap-1.5 truncate max-w-[200px]">
            <MapPin className="w-3.5 h-3.5 text-white opacity-90 flex-shrink-0" />
            <span className="truncate">{settings.address}</span>
          </div>
        )}
      </div>
      <div className={`${brandClass} text-[10px] font-bold tracking-wider uppercase`}>
        BillFlow
      </div>
    </div>
  );
}

export function TemplateRecipientHeader({
  heading,
  headingClass,
  invoice,
  client,
  contactPerson,
  includeRole = true,
}: {
  heading: string;
  headingClass: string;
  invoice: InvoiceWithClient;
  client?: Client;
  contactPerson?: string | null;
  includeRole?: boolean;
}) {
  return (
    <div>
      <div className={headingClass}>{heading}</div>
      <h2 className="text-lg font-black text-slate-900 tracking-tight">
        {invoice.clientName}
      </h2>
      {contactPerson && (
        <p className="text-xs text-slate-600 mt-0.5 font-medium">
          {includeRole
            ? `${contactPerson}${client?.contactRole ? `, ${client.contactRole}` : ""}`
            : `Attn: ${contactPerson}`}
        </p>
      )}
      {client?.phone && (
        <p className="text-xs text-slate-600 mt-0.5">Phone: {client.phone}</p>
      )}
      {invoice.clientEmail && (
        <p className="text-xs text-slate-600 mt-0.5">{invoice.clientEmail}</p>
      )}
    </div>
  );
}
