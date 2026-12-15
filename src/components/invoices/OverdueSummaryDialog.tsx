"use client";

import { useCallback, useMemo, useState, type ReactNode } from "react";
import { m } from "motion/react";
import {
  AlertTriangle,
  Clock,
  Download,
  Upload,
  FileSpreadsheet,
  Mail,
  MessageCircle,
  ExternalLink,
  ChevronRight,
  Copy,
  Check,
  Table2,
  Users,
  FileText,
  ArrowRightLeft,
} from "@/components/icons";
import { Dialog } from "@/components/ui/Dialog";
import { IconCrossfade } from "@/components/ui/MotionSurface";
import { Button } from "@/components/ui/Workspace";
import { useReportingData } from "@/context/ReportingContext";
import { reportingRecords } from "@/lib/currency-conversion";
import {
  calculateDaysOverdue,
  getAgingBucket,
  generateOverdueSummaryCsv,
  generateProfessionalOverdueTemplateCsv,
  generateOverdueTsvForClipboard,
  generateOverdueExcelWorkbook,
  convertCsvToExcelWorkbook,
  consolidateOverdueByClient,
  centsToDecimalString,
  downloadCsvFile,
  downloadExcelFile,
  type ExportFileFormat,
  type ExportTemplateMode,
} from "@/lib/csv-export";
import { openExternalLink } from "@/lib/deliveryUrl";
import { formatCents } from "@/lib/format";
import { SPRING_NAV_GLIDE } from "@/lib/motion";
import { formatShortcut, useIsMac } from "@/lib/platform-shortcuts";
import { activeProfileScope } from "@/lib/profile-scope";
import {
  isPastDue,
  localDateKey,
  remainingBalance,
} from "@/lib/visual-metrics";
import {
  generateWhatsAppReminderLink,
  buildOverduePaymentReminderMessage,
  sanitizeMailtoRecipient,
} from "@/lib/whatsapp";
import type { InvoiceWithClient } from "@/types/billing";

interface OverdueSummaryDialogProps {
  isOpen: boolean;
  onClose: () => void;
  invoices: InvoiceWithClient[];
  primaryCurrency: string;
  freelancerName?: string;
  paymentInstructions?: string | null;
  onFilterToOverdue?: () => void;
  onInspectInvoice?: (inv: InvoiceWithClient) => void;
  showToast: (message: string, type?: "success" | "error") => void;
}

const ACCENT_EXPORT_BUTTON_CLASS =
  "!border-border-accent !bg-accent-faint !text-accent-deep-solid enabled:hover:!bg-accent-soft enabled:hover:!border-accent/60 dark:!bg-accent-faint dark:!text-content-purple-950 dark:enabled:hover:!bg-accent-soft";

type SummaryViewTab = "ledger" | "clients" | "template";

const AGING_BUCKETS = [
  { id: "1-15 Days", label: "1 – 15 Days", priority: "Grace / Courteous", bg: "bg-amber-500" },
  { id: "16-30 Days", label: "16 – 30 Days", priority: "Follow-up Needed", bg: "bg-orange-500" },
  { id: "31-60 Days", label: "31 – 60 Days", priority: "Urgent Collection", bg: "bg-pink-500" },
  { id: "60+ Days", label: "60+ Days", priority: "Critical Delinquency", bg: "bg-red-600" },
] as const;

const SPREADSHEET_HEADERS = [
  { label: "Invoice Number" },
  { label: "Client Name" },
  { label: "Contact Person" },
  { label: "Due Date" },
  { label: "Days Overdue" },
  { label: "Aging Bucket" },
  { label: "Currency" },
  { label: "Billed Amount", right: true },
  { label: "Paid Amount", right: true },
  { label: "Overdue Balance Due", right: true, last: true },
] as const;

function PillToggle<T extends string>({
  value,
  options,
  onChange,
  layoutId,
  containerClass,
  buttonPadding = "px-2.5 py-1",
  radius = "rounded-lg",
  ariaLabel,
}: {
  value: T;
  options: ReadonlyArray<{ value: T; label: string }>;
  onChange: (next: T) => void;
  layoutId?: string;
  containerClass: string;
  buttonPadding?: string;
  radius?: string;
  ariaLabel?: string;
}) {
  return (
    <div
      className={`relative inline-flex p-0.5 border border-line-neutral-200 ${containerClass}`}
      role={ariaLabel ? "group" : undefined}
      aria-label={ariaLabel}
    >
      {options.map((opt) => {
        const active = value === opt.value;
        return (
          <button
            key={opt.value}
            type="button"
            aria-pressed={active}
            onClick={() => onChange(opt.value)}
            className={`relative isolate ${buttonPadding} ${radius} text-xs font-semibold transition-colors cursor-pointer ${
              active
                ? layoutId
                  ? "text-white"
                  : "bg-accent-solid text-white"
                : "text-content-neutral-600 hover:text-content-neutral-950"
            }`}
          >
            {active && layoutId && (
              <m.span
                layoutId={layoutId}
                transition={SPRING_NAV_GLIDE}
                className={`absolute inset-0 -z-10 ${radius} bg-accent-solid shadow-2xs`}
              />
            )}
            <span className="relative z-10">{opt.label}</span>
          </button>
        );
      })}
    </div>
  );
}

function ReminderDispatchButtons({
  whatsAppTitle,
  emailTitle,
  hasEmail,
  onWhatsApp,
  onEmail,
  onInspect,
}: {
  whatsAppTitle: string;
  emailTitle: string;
  hasEmail: boolean;
  onWhatsApp: () => void;
  onEmail: () => void;
  onInspect?: () => void;
}) {
  return (
    <div className="flex items-center justify-center gap-1">
      <Button
        variant="ghost"
        size="icon"
        type="button"
        onClick={onWhatsApp}
        title={whatsAppTitle}
        className="text-emerald-600 hover:text-emerald-700 hover:bg-emerald-50 dark:hover:bg-emerald-950/40 w-7 h-7"
      >
        <MessageCircle className="w-3.5 h-3.5" />
      </Button>
      {hasEmail && (
        <Button
          variant="ghost"
          size="icon"
          type="button"
          onClick={onEmail}
          title={emailTitle}
          className="text-blue-600 hover:text-blue-700 hover:bg-blue-50 dark:hover:bg-blue-950/40 w-7 h-7"
        >
          <Mail className="w-3.5 h-3.5" />
        </Button>
      )}
      {onInspect && (
        <Button
          variant="ghost"
          size="icon"
          type="button"
          onClick={onInspect}
          title="Inspect invoice details"
          className="text-content-neutral-500 hover:text-content-neutral-800 w-7 h-7"
        >
          <ExternalLink className="w-3.5 h-3.5" />
        </Button>
      )}
    </div>
  );
}

export function OverdueSummaryDialog({
  isOpen,
  onClose,
  invoices,
  primaryCurrency,
  freelancerName = "",
  paymentInstructions,
  onFilterToOverdue,
  onInspectInvoice,
  showToast,
}: OverdueSummaryDialogProps) {
  const activityProfile = activeProfileScope();
  const isMac = useIsMac();
  const reporting = useReportingData();
  const convertedInvoices = useMemo(
    () =>
      reportingRecords(
        { invoices, expenses: [], workOrders: [] },
        reporting.currency,
        reporting.rates,
      ).invoices,
    [invoices, reporting.currency, reporting.rates],
  );
  const convertedAmount = useCallback(
    (cents: number, currency: string) =>
      reporting.convert(cents, currency) ?? 0,
    [reporting],
  );
  const reportingMoney = (cents: number) =>
    reporting.ready ? formatCents(cents, primaryCurrency) : "Rates unavailable";

  const [selectedBucket, setSelectedBucket] = useState<string>("All");
  const [activeViewTab, setActiveViewTab] = useState<SummaryViewTab>("ledger");
  const [exportFormat, setExportFormat] = useState<ExportFileFormat>("excel");
  const [csvTemplateMode, setCsvTemplateMode] =
    useState<ExportTemplateMode>("executive");
  const [copiedType, setCopiedType] = useState<"tsv" | "csv" | null>(null);

  const todayStr = useMemo(() => localDateKey(), []);

  const overdueList = useMemo(
    () =>
      invoices
        .filter((inv) => isPastDue(inv, todayStr))
        .map((inv) => {
          const days = calculateDaysOverdue(inv.dueDate);
          const paidCents = inv.paidCents ?? 0;
          return {
            ...inv,
            daysOverdue: days,
            agingBucket: getAgingBucket(days),
            overdueBalanceCents: remainingBalance(inv),
            paidPct:
              inv.amountCents > 0
                ? Math.min(100, Math.round((paidCents / inv.amountCents) * 100))
                : 0,
          };
        })
        .sort((a, b) => b.daysOverdue - a.daysOverdue),
    [invoices, todayStr],
  );

  const clientConsolidatedRows = useMemo(
    () => consolidateOverdueByClient(invoices),
    [invoices],
  );

  const totalOverdueCents = useMemo(
    () =>
      overdueList.reduce(
        (sum, inv) =>
          sum + convertedAmount(inv.overdueBalanceCents, inv.currency),
        0,
      ),
    [overdueList, convertedAmount],
  );

  const maxDaysOverdue = useMemo(
    () =>
      overdueList.length === 0
        ? 0
        : Math.max(...overdueList.map((i) => i.daysOverdue)),
    [overdueList],
  );

  const affectedClients = useMemo(
    () => Array.from(new Set(overdueList.map((inv) => inv.clientName))),
    [overdueList],
  );

  const agingStats = useMemo(
    () =>
      AGING_BUCKETS.map((b) => {
        const matching = overdueList.filter((i) => i.agingBucket === b.id);
        const sumCents = matching.reduce(
          (s, i) => s + convertedAmount(i.overdueBalanceCents, i.currency),
          0,
        );
        const share =
          totalOverdueCents > 0 ? (sumCents / totalOverdueCents) * 100 : 0;
        return {
          ...b,
          count: matching.length,
          sumCents,
          share: Math.round(share * 10) / 10,
        };
      }),
    [overdueList, totalOverdueCents, convertedAmount],
  );

  const displayedInvoices = useMemo(
    () =>
      selectedBucket === "All"
        ? overdueList
        : overdueList.filter((i) => i.agingBucket === selectedBucket),
    [overdueList, selectedBucket],
  );

  const displayedTotals = useMemo(() => {
    const billed = displayedInvoices.reduce(
      (s, i) => s + convertedAmount(i.amountCents, i.currency),
      0,
    );
    const paid = displayedInvoices.reduce(
      (s, i) => s + convertedAmount(i.paidCents ?? 0, i.currency),
      0,
    );
    const overdue = displayedInvoices.reduce(
      (s, i) => s + convertedAmount(i.overdueBalanceCents, i.currency),
      0,
    );
    return {
      billed,
      paid,
      overdue,
      paidPct: billed > 0 ? Math.round((paid / billed) * 100) : 0,
    };
  }, [displayedInvoices, convertedAmount]);

  const previewCsvText = useMemo(
    () =>
      csvTemplateMode === "executive"
        ? generateProfessionalOverdueTemplateCsv(convertedInvoices, {
            businessName: freelancerName,
            primaryCurrency,
          })
        : generateOverdueSummaryCsv(overdueList),
    [
      overdueList,
      convertedInvoices,
      csvTemplateMode,
      freelancerName,
      primaryCurrency,
    ],
  );

  const recordReminderActivity = (code: string, detail: string) => {
    void window.billflow?.workspace
      ?.recordActivity?.(activityProfile, {
        kind: "communication",
        recordId: code,
        label: code,
        detail,
      })
      .catch(console.error);
  };

  const handleExportData = (
    format: ExportFileFormat = exportFormat,
    mode: ExportTemplateMode = csvTemplateMode,
  ) => {
    try {
      if (mode === "executive" && !reporting.ready) {
        showToast(
          "Load exchange rates before exporting the converted summary.",
          "error",
        );
        return;
      }
      const suffix = mode === "executive" ? "executive-statement" : "register";
      if (format === "excel") {
        const workbookXml =
          mode === "executive"
            ? generateOverdueExcelWorkbook(convertedInvoices, {
                businessName: freelancerName,
                primaryCurrency,
              })
            : convertCsvToExcelWorkbook(generateOverdueSummaryCsv(overdueList), {
                sheetName: "Overdue Register",
              });
        downloadExcelFile(`overdue-invoices-${suffix}-${todayStr}.xls`, workbookXml);
        showToast(
          `Converted & exported ${overdueList.length} overdue invoices to Excel Workbook (.xls)!`,
        );
      } else {
        const csv =
          mode === "executive"
            ? generateProfessionalOverdueTemplateCsv(convertedInvoices, {
                businessName: freelancerName,
                primaryCurrency,
              })
            : generateOverdueSummaryCsv(overdueList);
        downloadCsvFile(`overdue-invoices-${suffix}-${todayStr}.csv`, csv);
        showToast(`Exported ${overdueList.length} overdue invoices to CSV (.csv)!`);
      }
    } catch {
      showToast("Failed to export file", "error");
    }
  };

  const handleCopyClipboard = async (type: "tsv" | "csv") => {
    if (type === "csv" && csvTemplateMode === "executive" && !reporting.ready) {
      showToast(
        "Load exchange rates before copying the converted summary.",
        "error",
      );
      return;
    }
    try {
      const text =
        type === "tsv"
          ? generateOverdueTsvForClipboard(displayedInvoices)
          : previewCsvText;
      await navigator.clipboard.writeText(text);
      setCopiedType(type);
      setTimeout(() => setCopiedType(null), 2200);
      showToast(
        type === "tsv"
          ? `Copied table! Paste (${formatShortcut("Cmd+V", isMac)}) directly into Excel, Google Sheets, or Notion.`
          : "Raw CSV template copied to clipboard!",
      );
    } catch {
      showToast("Could not copy to clipboard", "error");
    }
  };

  const handleWhatsAppReminder = (inv: {
    clientName: string;
    clientPhone?: string | null;
    code: string;
    overdueBalanceCents: number;
    currency: string;
    dueDate?: string | null;
    daysOverdue: number;
    deliveryUrl?: string | null;
  }) => {
    const link = generateWhatsAppReminderLink({
      clientName: inv.clientName,
      clientPhone: inv.clientPhone,
      invoiceCode: inv.code,
      amountDueFormatted: formatCents(inv.overdueBalanceCents, inv.currency),
      dueDate: inv.dueDate,
      daysOverdue: inv.daysOverdue,
      freelancerName,
      deliveryUrl: inv.deliveryUrl,
      paymentInstructions,
    });
    openExternalLink(link);
    recordReminderActivity(inv.code, "WhatsApp reminder draft requested");
    showToast(`Opening WhatsApp payment reminder for ${inv.clientName}...`);
  };

  const handleEmailReminder = (inv: {
    clientName: string;
    clientEmail?: string | null;
    clientPhone?: string | null;
    code: string;
    overdueBalanceCents: number;
    currency: string;
    dueDate?: string | null;
    daysOverdue: number;
    deliveryUrl?: string | null;
  }) => {
    if (!inv.clientEmail) {
      showToast("No email address saved on this client profile", "error");
      return;
    }
    const subject = encodeURIComponent(
      `Payment Reminder: Invoice ${inv.code} (${inv.daysOverdue} days past due)`,
    );
    const body = encodeURIComponent(
      buildOverduePaymentReminderMessage({
        clientName: inv.clientName,
        clientPhone: inv.clientPhone,
        invoiceCode: inv.code,
        amountDueFormatted: formatCents(inv.overdueBalanceCents, inv.currency),
        dueDate: inv.dueDate,
        daysOverdue: inv.daysOverdue,
        freelancerName,
        deliveryUrl: inv.deliveryUrl,
        paymentInstructions,
      }),
    );
    if (typeof window !== "undefined") {
      window.open(
        `mailto:${sanitizeMailtoRecipient(inv.clientEmail)}?subject=${subject}&body=${body}`,
        "_blank",
        "noopener,noreferrer",
      );
      recordReminderActivity(inv.code, "Email reminder draft requested");
    }
  };

  if (!isOpen) return null;

  const kpiCards: Array<{
    label: string;
    value: ReactNode;
    valueClass: string;
    caption: string;
  }> = [
    {
      label: "Total Overdue Balance",
      value: reportingMoney(totalOverdueCents),
      valueClass: "text-rose-600 dark:text-rose-400",
      caption: "Net past-due receivable",
    },
    {
      label: "Overdue Invoices",
      value: overdueList.length,
      valueClass: "text-content-neutral-950",
      caption: "Awaiting settlement",
    },
    {
      label: "Delinquent Clients",
      value: affectedClients.length,
      valueClass: "text-content-neutral-950",
      caption: "Distinct client accounts",
    },
    {
      label: "Max Delinquency",
      value: (
        <>
          {maxDaysOverdue}{" "}
          <span className="text-xs font-normal text-content-neutral-500">
            days
          </span>
        </>
      ),
      valueClass: "text-content-neutral-950",
      caption: "Longest elapsed due date",
    },
  ];

  const viewTabs: Array<{
    id: SummaryViewTab;
    label: string;
    Icon: typeof Table2;
  }> = [
    {
      id: "ledger",
      label: `Executive Aging Ledger (${displayedInvoices.length})`,
      Icon: Table2,
    },
    {
      id: "clients",
      label: `Client Consolidation (${clientConsolidatedRows.length})`,
      Icon: Users,
    },
    {
      id: "template",
      label: "CSV ↔ Excel Convert Engine",
      Icon: ArrowRightLeft,
    },
  ];

  return (
    <Dialog onClose={onClose} width={960}>
      <div className="p-6 sm:p-7 space-y-5 max-h-[88vh] overflow-y-auto">
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-line-neutral-200/80 pb-4">
          <div className="flex items-start gap-3.5">
            <div className="p-2.5 rounded-2xl bg-rose-500/10 text-rose-600 dark:text-rose-400 border border-rose-500/20 shrink-0">
              <AlertTriangle className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2.5">
                <h2 className="text-[20px] font-newspaper font-bold text-content-neutral-950 tracking-[-0.02em]">
                  Overdue Invoices Summary & Export Engine
                </h2>
                <span className="ui-status-pill ui-status-pill--rose">
                  {overdueList.length} past due
                </span>
              </div>
              <p className="text-[12.5px] text-content-neutral-500 mt-0.5">
                Accounts receivable aging statement with built-in CSV &harr;
                Excel Workbook conversion engine.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <PillToggle
              value={exportFormat}
              onChange={setExportFormat}
              layoutId="overdue-export-fmt-pill"
              containerClass="rounded-xl bg-surface-neutral-100"
              ariaLabel="Choose export file format"
              options={[
                { value: "csv", label: "CSV (.csv)" },
                { value: "excel", label: "Excel (.xls)" },
              ]}
            />
            <Button
              variant="secondary"
              size="small"
              type="button"
              onClick={() => handleExportData(exportFormat, csvTemplateMode)}
              disabled={overdueList.length === 0}
              className={ACCENT_EXPORT_BUTTON_CLASS}
              title={
                exportFormat === "excel"
                  ? "Convert and download multi-sheet Microsoft Excel Workbook (.xls)"
                  : "Download RFC 4180 CSV file (.csv)"
              }
            >
              {exportFormat === "excel" ? (
                <FileSpreadsheet className="w-3.5 h-3.5" />
              ) : (
                <Upload className="w-3.5 h-3.5" />
              )}
              <span>
                {exportFormat === "excel"
                  ? "Export Excel (.xls)"
                  : "Export CSV (.csv)"}
              </span>
            </Button>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          {kpiCards.map((card) => (
            <div
              key={card.label}
              className="p-3.5 rounded-2xl bg-surface-neutral-50 border border-line-neutral-200/80 space-y-1"
            >
              <span className="text-[10.5px] font-semibold uppercase tracking-wider text-content-neutral-400">
                {card.label}
              </span>
              <div className={`text-[20px] font-bold tabular-nums font-newspaper ${card.valueClass}`}>
                {card.value}
              </div>
              <p className="text-[11px] text-content-neutral-500">{card.caption}</p>
            </div>
          ))}
        </div>

        <div className="p-4 rounded-2xl bg-surface border border-line-neutral-200/80 space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Clock className="w-4 h-4 text-accent" />
              <h3 className="text-[13.5px] font-semibold text-content-neutral-950">
                Accounts Receivable Aging Matrix
              </h3>
            </div>
            <span className="text-[11.5px] text-content-neutral-500">
              {selectedBucket === "All"
                ? "Showing all aging tiers (click a tier to filter)"
                : `Filtered by: ${selectedBucket}`}
            </span>
          </div>

          <div className="w-full h-2.5 rounded-full bg-surface-neutral-100 overflow-hidden flex">
            {totalOverdueCents > 0 ? (
              agingStats.map((stat) =>
                stat.share > 0 ? (
                  <div
                    key={stat.id}
                    className={`${stat.bg} h-full transition-all duration-300`}
                    style={{ width: `${stat.share}%` }}
                    title={`${stat.label}: ${stat.share}% (${reportingMoney(stat.sumCents)})`}
                  />
                ) : null,
              )
            ) : (
              <div className="w-full h-full bg-emerald-500" />
            )}
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            {agingStats.map((stat) => {
              const isSelected = selectedBucket === stat.id;
              return (
                <button
                  key={stat.id}
                  type="button"
                  onClick={() => setSelectedBucket(isSelected ? "All" : stat.id)}
                  className={`p-2.5 rounded-xl border text-left transition-all cursor-pointer ${
                    isSelected
                      ? "border-accent bg-accent/5 ring-1 ring-accent"
                      : "border-line-neutral-200 hover:border-line-neutral-300 bg-surface-neutral-50"
                  }`}
                >
                  <div className="flex items-center justify-between text-[11px] font-medium text-content-neutral-500">
                    <span className="flex items-center gap-1.5">
                      <span className={`w-2 h-2 rounded-full ${stat.bg}`} />
                      {stat.label}
                    </span>
                    <span className="tabular-nums font-semibold px-1.5 py-0.2 rounded bg-surface border border-line-neutral-200/80 text-[10px]">
                      {stat.count}
                    </span>
                  </div>
                  <div className="mt-1 text-[13px] font-bold text-content-neutral-950 tabular-nums">
                    {reportingMoney(stat.sumCents)}
                  </div>
                  <div className="flex items-center justify-between text-[10px] text-content-neutral-400 mt-0.5">
                    <span>{stat.priority}</span>
                    <span className="tabular-nums font-medium">{stat.share}%</span>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <div className="relative inline-flex p-1 rounded-xl bg-surface-neutral-100 border border-line-neutral-200/80 gap-1">
            {viewTabs.map(({ id, label, Icon }) => (
              <button
                key={id}
                type="button"
                onClick={() => setActiveViewTab(id)}
                className={`relative isolate inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                  activeViewTab === id
                    ? "text-content-neutral-950"
                    : "text-content-neutral-500 hover:text-content-neutral-800"
                }`}
              >
                {activeViewTab === id && (
                  <m.span
                    layoutId="overdue-ledger-tab-pill"
                    transition={SPRING_NAV_GLIDE}
                    className="absolute inset-0 -z-10 rounded-lg bg-surface shadow-xs border border-line-neutral-200/70"
                  />
                )}
                <Icon className="w-3.5 h-3.5 text-accent relative z-10" />
                <span className="relative z-10">{label}</span>
              </button>
            ))}
          </div>

          {selectedBucket !== "All" && activeViewTab === "ledger" && (
            <button
              type="button"
              onClick={() => setSelectedBucket("All")}
              className="text-[12px] text-accent hover:underline font-medium cursor-pointer"
            >
              Reset tier filter ({selectedBucket})
            </button>
          )}
        </div>

        {activeViewTab === "ledger" && (
          <div className="overflow-x-auto rounded-2xl border border-line-neutral-200 bg-surface shadow-2xs">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="bg-surface-neutral-50 border-b border-line-neutral-200 text-content-neutral-500 uppercase tracking-wider text-[10.5px] font-semibold">
                  <th className="py-3 px-3 w-10 text-center border-r border-line-neutral-200/60">#</th>
                  <th className="py-3 px-3.5">Invoice & Dates</th>
                  <th className="py-3 px-3.5">Client Account</th>
                  <th className="py-3 px-3">Aging Tier</th>
                  <th className="py-3 px-3 text-right">Contract Billed</th>
                  <th className="py-3 px-3 text-right">Collected</th>
                  <th className="py-3 px-3.5 text-right">Overdue Balance Due</th>
                  <th className="py-3 px-3 text-center">Dispatch</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line-neutral-100">
                {displayedInvoices.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="py-10 text-center text-content-neutral-400">
                      {overdueList.length === 0
                        ? "All client accounts are on schedule with zero past-due balances."
                        : `No overdue invoices in the ${selectedBucket} aging tier.`}
                    </td>
                  </tr>
                ) : (
                  displayedInvoices.map((inv, idx) => {
                    const urgencyBadge =
                      inv.daysOverdue > 60
                        ? "ui-status-pill--red"
                        : inv.daysOverdue > 30
                          ? "ui-status-pill--rose"
                          : inv.daysOverdue > 15
                            ? "ui-status-pill--orange"
                            : "ui-status-pill--amber";
                    return (
                      <tr key={inv.id} className="hover:bg-surface-neutral-50/70 transition-colors">
                        <td className="py-3 px-3 text-center font-mono text-[11px] text-content-neutral-400 border-r border-line-neutral-100 tabular-nums">
                          {String(idx + 1).padStart(2, "0")}
                        </td>
                        <td className="py-3 px-3.5">
                          <div className="font-mono font-semibold text-accent text-[12.5px]">{inv.code}</div>
                          <div className="text-[11px] text-content-neutral-500 tabular-nums mt-0.5">
                            Due: <strong className="text-content-neutral-700">{inv.dueDate || "N/A"}</strong>
                          </div>
                        </td>
                        <td className="py-3 px-3.5">
                          <div className="font-semibold text-content-neutral-950 text-[13px]">{inv.clientName}</div>
                          <div className="text-[11px] text-content-neutral-500 truncate max-w-[180px]">
                            {inv.clientContactPerson || inv.clientEmail || inv.clientPhone || "Standard Account"}
                          </div>
                        </td>
                        <td className="py-3 px-3">
                          <span className={`ui-status-pill ${urgencyBadge}`}>
                            {inv.daysOverdue}d · {inv.agingBucket}
                          </span>
                        </td>
                        <td className="py-3 px-3 text-right text-content-neutral-600 tabular-nums font-medium">
                          {formatCents(inv.amountCents, inv.currency)}
                        </td>
                        <td className="py-3 px-3 text-right tabular-nums">
                          <div className="text-content-neutral-700 font-medium">
                            {formatCents(inv.paidCents ?? 0, inv.currency)}
                          </div>
                          <div className="flex items-center justify-end gap-1.5 mt-0.5">
                            <div className="w-12 h-1.5 rounded-full bg-surface-neutral-200 overflow-hidden">
                              <div className="h-full bg-emerald-500 rounded-full" style={{ width: `${inv.paidPct}%` }} />
                            </div>
                            <span className="text-[10px] text-content-neutral-400">{inv.paidPct}%</span>
                          </div>
                        </td>
                        <td className="py-3 px-3.5 text-right font-bold text-rose-600 dark:text-rose-400 tabular-nums text-[13px]">
                          {formatCents(inv.overdueBalanceCents, inv.currency)}
                        </td>
                        <td className="py-3 px-3">
                          <ReminderDispatchButtons
                            whatsAppTitle={`Send WhatsApp reminder to ${inv.clientName}`}
                            emailTitle={`Send Email reminder to ${inv.clientEmail}`}
                            hasEmail={Boolean(inv.clientEmail)}
                            onWhatsApp={() => handleWhatsAppReminder(inv)}
                            onEmail={() => handleEmailReminder(inv)}
                            onInspect={
                              onInspectInvoice
                                ? () => {
                                    onClose();
                                    onInspectInvoice(
                                      invoices.find((o) => o.id === inv.id) || inv,
                                    );
                                  }
                                : undefined
                            }
                          />
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
              {displayedInvoices.length > 0 && (
                <tfoot>
                  <tr className="bg-surface-neutral-50 border-t-2 border-line-neutral-200 font-semibold text-content-neutral-950">
                    <td className="py-3 px-3 text-center font-mono text-[10px] text-content-neutral-500 border-r border-line-neutral-200/60">
                      SUM
                    </td>
                    <td colSpan={2} className="py-3 px-3.5 text-[12px]">
                      GRAND TOTAL ({displayedInvoices.length}{" "}
                      {displayedInvoices.length === 1 ? "Invoice" : "Invoices"})
                    </td>
                    <td className="py-3 px-3 text-[11px] text-content-neutral-500">
                      Max {maxDaysOverdue}d overdue
                    </td>
                    <td className="py-3 px-3 text-right tabular-nums text-[12.5px]">
                      {reportingMoney(displayedTotals.billed)}
                    </td>
                    <td className="py-3 px-3 text-right tabular-nums text-[12.5px] text-emerald-700 dark:text-emerald-400">
                      {reportingMoney(displayedTotals.paid)}{" "}
                      <span className="text-[10.5px] font-normal text-content-neutral-500">
                        ({displayedTotals.paidPct}%)
                      </span>
                    </td>
                    <td className="py-3 px-3.5 text-right tabular-nums text-[13.5px] font-bold text-rose-600 dark:text-rose-400">
                      {reportingMoney(displayedTotals.overdue)}
                    </td>
                    <td className="py-3 px-3" />
                  </tr>
                </tfoot>
              )}
            </table>
          </div>
        )}

        {activeViewTab === "clients" && (
          <div className="overflow-x-auto rounded-2xl border border-line-neutral-200 bg-surface shadow-2xs">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="bg-surface-neutral-50 border-b border-line-neutral-200 text-content-neutral-500 uppercase tracking-wider text-[10.5px] font-semibold">
                  <th className="py-3 px-3 w-10 text-center border-r border-line-neutral-200/60">#</th>
                  <th className="py-3 px-4">Client Account & Contact</th>
                  <th className="py-3 px-3">Overdue Invoices</th>
                  <th className="py-3 px-3">Oldest Due / Delay</th>
                  <th className="py-3 px-3 text-right">Total Billed</th>
                  <th className="py-3 px-3 text-right">Total Paid</th>
                  <th className="py-3 px-4 text-right">Consolidated Overdue</th>
                  <th className="py-3 px-3 text-center">Remind Client</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line-neutral-100">
                {clientConsolidatedRows.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="py-10 text-center text-content-neutral-400">
                      No client accounts have overdue balances.
                    </td>
                  </tr>
                ) : (
                  clientConsolidatedRows.map((row, idx) => {
                    const reminderPayload = {
                      clientName: row.clientName,
                      clientEmail: row.email,
                      clientPhone: row.phone,
                      code: row.invoiceCodes.join(", "),
                      overdueBalanceCents: row.totalOverdueCents,
                      currency: row.currency,
                      dueDate: row.oldestDueDate,
                      daysOverdue: row.maxDaysOverdue,
                    };
                    return (
                      <tr key={`${row.clientName}-${idx}`} className="hover:bg-surface-neutral-50/70 transition-colors">
                        <td className="py-3 px-3 text-center font-mono text-[11px] text-content-neutral-400 border-r border-line-neutral-100 tabular-nums">
                          {String(idx + 1).padStart(2, "0")}
                        </td>
                        <td className="py-3 px-4">
                          <div className="font-semibold text-content-neutral-950 text-[13px]">{row.clientName}</div>
                          <div className="text-[11px] text-content-neutral-500">
                            {row.contactPerson || row.email || row.phone || "—"}
                          </div>
                        </td>
                        <td className="py-3 px-3">
                          <div className="flex flex-wrap gap-1">
                            {row.invoiceCodes.map((code) => (
                              <span
                                key={code}
                                className="px-2 py-0.5 rounded bg-surface-neutral-100 border border-line-neutral-200 font-mono text-[10.5px] font-medium text-content-neutral-800"
                              >
                                {code}
                              </span>
                            ))}
                          </div>
                        </td>
                        <td className="py-3 px-3">
                          <div className="text-content-neutral-700 font-medium tabular-nums">
                            {row.oldestDueDate || "N/A"}
                          </div>
                          <div className="text-[10.5px] text-rose-600 font-semibold">
                            Up to {row.maxDaysOverdue} days overdue
                          </div>
                        </td>
                        <td className="py-3 px-3 text-right tabular-nums text-content-neutral-600">
                          {formatCents(row.totalBilledCents, row.currency)}
                        </td>
                        <td className="py-3 px-3 text-right tabular-nums text-emerald-700 dark:text-emerald-400">
                          {formatCents(row.totalPaidCents, row.currency)}
                        </td>
                        <td className="py-3 px-4 text-right tabular-nums font-bold text-rose-600 dark:text-rose-400 text-[13px]">
                          {formatCents(row.totalOverdueCents, row.currency)}
                        </td>
                        <td className="py-3 px-3">
                          <ReminderDispatchButtons
                            whatsAppTitle={`Send consolidated WhatsApp reminder to ${row.clientName}`}
                            emailTitle={`Send consolidated Email reminder to ${row.email}`}
                            hasEmail={Boolean(row.email)}
                            onWhatsApp={() => handleWhatsAppReminder(reminderPayload)}
                            onEmail={() => handleEmailReminder(reminderPayload)}
                          />
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        )}

        {activeViewTab === "template" && (
          <div className="space-y-4">
            <div className="p-4 rounded-2xl bg-surface-neutral-50 border border-line-neutral-200/80 space-y-3.5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-4">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-bold uppercase tracking-wider text-content-neutral-500">
                      1. Output Format:
                    </span>
                    <PillToggle
                      value={exportFormat}
                      onChange={setExportFormat}
                      containerClass="rounded-lg bg-surface"
                      buttonPadding="px-3 py-1"
                      radius="rounded-md"
                      options={[
                        { value: "csv", label: "CSV Format (.csv)" },
                        { value: "excel", label: "Excel Workbook (.xls)" },
                      ]}
                    />
                  </div>

                  <div className="flex items-center gap-2">
                    <span className="text-xs font-bold uppercase tracking-wider text-content-neutral-500">
                      2. Template Structure:
                    </span>
                    <PillToggle
                      value={csvTemplateMode}
                      onChange={setCsvTemplateMode}
                      layoutId="overdue-template-mode-pill"
                      containerClass="rounded-lg bg-surface"
                      radius="rounded-md"
                      options={[
                        { value: "executive", label: "Executive Multi-Block" },
                        { value: "flat", label: "Standard Flat Register" },
                      ]}
                    />
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <Button
                    variant="secondary"
                    size="small"
                    type="button"
                    onClick={() => void handleCopyClipboard("tsv")}
                    title="Copy tab-separated cells to paste directly into Excel or Google Sheets"
                  >
                    <IconCrossfade
                      iconKey={copiedType === "tsv" ? "copied" : "copy"}
                      className="w-3.5 h-3.5"
                    >
                      {copiedType === "tsv" ? (
                        <Check className="w-3.5 h-3.5 text-emerald-600 success-confirm-pulse rounded-full" />
                      ) : (
                        <Copy className="w-3.5 h-3.5" />
                      )}
                    </IconCrossfade>
                    <span>{copiedType === "tsv" ? "Copied Cells!" : "Copy for Excel"}</span>
                  </Button>

                  <Button
                    variant="primary"
                    size="small"
                    type="button"
                    onClick={() => handleExportData(exportFormat, csvTemplateMode)}
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>
                      {exportFormat === "excel"
                        ? "Convert & Download Excel (.xls)"
                        : "Download CSV (.csv)"}
                    </span>
                  </Button>
                </div>
              </div>

              <div className="text-[11.5px] text-content-neutral-600 bg-surface px-3.5 py-2 rounded-xl border border-line-neutral-200/70 flex flex-wrap items-center justify-between gap-2">
                <span>
                  {exportFormat === "excel" ? (
                    <>
                      <strong className="text-accent-deep-solid dark:text-accent">
                        Excel Convert Engine Active:
                      </strong>{" "}
                      Converts RFC 4180 CSV into a styled Microsoft Excel XML
                      Workbook (<code>.xls</code>) with{" "}
                      {csvTemplateMode === "executive"
                        ? "2 worksheets (Overdue Aging Ledger + Client Consolidation), "
                        : "auto-fitted columns, "}
                      emerald headers, and numeric <code>#,##0.00</code> cells.
                    </>
                  ) : (
                    <>
                      <strong className="text-accent">
                        RFC 4180 CSV Engine Active:
                      </strong>{" "}
                      Generates UTF-8 comma-separated values (<code>.csv</code>)
                      with escaped quotes and summary totals.
                    </>
                  )}
                </span>
              </div>
            </div>

            <div className="rounded-2xl border border-line-neutral-200 overflow-hidden bg-surface">
              <div className="bg-emerald-950/90 text-white px-4 py-2 flex items-center justify-between text-xs">
                <div className="flex items-center gap-2 font-mono">
                  <FileSpreadsheet className="w-4 h-4 text-emerald-400" />
                  <span>
                    overdue-invoices-
                    {csvTemplateMode === "executive" ? "executive-statement" : "register"}
                    -{todayStr}.{exportFormat === "excel" ? "xls" : "csv"}
                  </span>
                </div>
                <span className="text-[11px] text-emerald-300">
                  {exportFormat === "excel"
                    ? "Excel Workbook Grid Preview (Sheet 1: Overdue Aging Ledger)"
                    : "RFC 4180 UTF-8 Spreadsheet Preview"}
                </span>
              </div>

              <div className="overflow-x-auto max-h-[260px]">
                <table className="w-full text-left text-[11px] font-mono border-collapse">
                  <thead>
                    <tr className="bg-surface-neutral-100 border-b border-line-neutral-300 text-content-neutral-500 text-center font-sans font-bold text-[10px]">
                      <th className="py-1.5 px-2 border-r border-line-neutral-300 w-8 bg-surface-neutral-200/60">
                        Row
                      </th>
                      {["A", "B", "C", "D", "E", "F", "G", "H", "I", "J"].map((col) => (
                        <th key={col} className="py-1.5 px-3 border-r border-line-neutral-200">
                          {col}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line-neutral-200/70">
                    <tr className="bg-emerald-50/70 dark:bg-emerald-950/30 font-sans font-bold text-content-neutral-900">
                      <td className="py-1.5 px-2 text-center bg-surface-neutral-100 border-r border-line-neutral-300 font-mono text-[10px] text-content-neutral-500">
                        1
                      </td>
                      {SPREADSHEET_HEADERS.map((col) => (
                        <td
                          key={col.label}
                          className={`py-1.5 px-3 ${"last" in col ? "" : "border-r border-line-neutral-200"} ${"right" in col ? "text-right" : ""}`}
                        >
                          {col.label}
                        </td>
                      ))}
                    </tr>

                    {(csvTemplateMode === "executive"
                      ? overdueList.map((row) => ({
                          ...row,
                          ...convertedInvoices.find((inv) => inv.id === row.id),
                          overdueBalanceCents: convertedAmount(
                            row.overdueBalanceCents,
                            row.currency,
                          ),
                        }))
                      : overdueList
                    ).map((inv, idx) => (
                      <tr key={inv.id} className="hover:bg-surface-neutral-50">
                        <td className="py-1.5 px-2 text-center bg-surface-neutral-100 border-r border-line-neutral-300 text-[10px] text-content-neutral-500">
                          {idx + 2}
                        </td>
                        <td className="py-1.5 px-3 border-r border-line-neutral-200 font-semibold text-accent">
                          {inv.code}
                        </td>
                        <td className="py-1.5 px-3 border-r border-line-neutral-200 font-sans">
                          {inv.clientName}
                        </td>
                        <td className="py-1.5 px-3 border-r border-line-neutral-200 font-sans text-content-neutral-500">
                          {inv.clientContactPerson || "-"}
                        </td>
                        <td className="py-1.5 px-3 border-r border-line-neutral-200">
                          {inv.dueDate || "-"}
                        </td>
                        <td className="py-1.5 px-3 border-r border-line-neutral-200 text-center font-bold text-rose-600">
                          {inv.daysOverdue}
                        </td>
                        <td className="py-1.5 px-3 border-r border-line-neutral-200 font-sans">
                          {inv.agingBucket}
                        </td>
                        <td className="py-1.5 px-3 border-r border-line-neutral-200">
                          {inv.currency}
                        </td>
                        <td className="py-1.5 px-3 border-r border-line-neutral-200 text-right">
                          {centsToDecimalString(inv.amountCents)}
                        </td>
                        <td className="py-1.5 px-3 border-r border-line-neutral-200 text-right">
                          {centsToDecimalString(inv.paidCents ?? 0)}
                        </td>
                        <td className="py-1.5 px-3 text-right font-bold text-rose-600">
                          {centsToDecimalString(inv.overdueBalanceCents)}
                        </td>
                      </tr>
                    ))}

                    <tr className="bg-amber-50/70 dark:bg-amber-950/30 font-bold text-content-neutral-950">
                      <td className="py-1.5 px-2 text-center bg-surface-neutral-100 border-r border-line-neutral-300 text-[10px] text-content-neutral-500">
                        {overdueList.length + 2}
                      </td>
                      <td className="py-1.5 px-3 border-r border-line-neutral-200">
                        TOTAL OVERDUE SUMMARY
                      </td>
                      <td className="py-1.5 px-3 border-r border-line-neutral-200 font-sans">
                        {overdueList.length} past-due invoices
                      </td>
                      <td className="py-1.5 px-3 border-r border-line-neutral-200">
                        {affectedClients.length} clients
                      </td>
                      <td className="py-1.5 px-3 border-r border-line-neutral-200" />
                      <td className="py-1.5 px-3 border-r border-line-neutral-200 text-center">
                        Max {maxDaysOverdue}d
                      </td>
                      <td className="py-1.5 px-3 border-r border-line-neutral-200" />
                      <td className="py-1.5 px-3 border-r border-line-neutral-200">
                        {primaryCurrency}
                      </td>
                      <td className="py-1.5 px-3 border-r border-line-neutral-200 text-right">
                        {centsToDecimalString(displayedTotals.billed)}
                      </td>
                      <td className="py-1.5 px-3 border-r border-line-neutral-200 text-right">
                        {centsToDecimalString(displayedTotals.paid)}
                      </td>
                      <td className="py-1.5 px-3 text-right text-rose-600">
                        {centsToDecimalString(displayedTotals.overdue)}
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-[11px] text-content-neutral-500">
                <span className="font-semibold flex items-center gap-1.5">
                  <FileText className="w-3.5 h-3.5" />
                  Raw RFC 4180 CSV Source (Input to Excel Convert Engine)
                </span>
                <button
                  type="button"
                  onClick={() => void handleCopyClipboard("csv")}
                  className="text-accent hover:underline font-medium cursor-pointer"
                >
                  {copiedType === "csv" ? "Copied!" : "Copy Raw CSV Text"}
                </button>
              </div>
              <pre className="p-3.5 rounded-xl bg-neutral-950 text-neutral-200 font-mono text-[11px] overflow-x-auto max-h-[150px] leading-relaxed border border-line-neutral-800">
                {previewCsvText}
              </pre>
            </div>
          </div>
        )}

        <div className="pt-4 border-t border-line-neutral-200/80 flex flex-wrap items-center justify-between gap-3">
          <div className="text-[12px] text-content-neutral-500">
            {overdueList.length > 0 ? (
              <span>
                Grand Total Overdue:{" "}
                <strong className="text-content-neutral-950 font-semibold tabular-nums">
                  {reportingMoney(totalOverdueCents)}
                </strong>{" "}
                across {affectedClients.length}{" "}
                {affectedClients.length === 1 ? "client" : "clients"}
              </span>
            ) : (
              <span>No outstanding past-due balance</span>
            )}
          </div>

          <div className="flex items-center gap-2">
            <Button
              variant="secondary"
              size="small"
              type="button"
              onClick={() => handleExportData("csv", csvTemplateMode)}
              disabled={overdueList.length === 0}
              className={ACCENT_EXPORT_BUTTON_CLASS}
              title="Download RFC 4180 CSV (.csv)"
            >
              <Upload className="w-3.5 h-3.5" />
              <span>Export CSV (.csv)</span>
            </Button>

            <Button
              variant="secondary"
              size="small"
              type="button"
              onClick={() => handleExportData("excel", csvTemplateMode)}
              disabled={overdueList.length === 0}
              className={ACCENT_EXPORT_BUTTON_CLASS}
              title="Convert & download Microsoft Excel Workbook (.xls)"
            >
              <FileSpreadsheet className="w-3.5 h-3.5" />
              <span>Export Excel (.xls)</span>
            </Button>

            {onFilterToOverdue && (
              <Button
                variant="secondary"
                size="small"
                type="button"
                onClick={() => {
                  onClose();
                  onFilterToOverdue();
                }}
              >
                <span>Filter Register</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </Button>
            )}

            <Button variant="primary" size="small" type="button" onClick={onClose}>
              Close
            </Button>
          </div>
        </div>
      </div>
    </Dialog>
  );
}
