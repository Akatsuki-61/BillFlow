"use client";
import { localDateKey } from "@/lib/visual-metrics";
import { useWorkspaceDraft } from "@/lib/useWorkspaceDraft";
import { useReportingData, ReportingGuard } from "@/context/ReportingContext";
import { useWorkspaceCommand } from "@/lib/use-workspace-command";
import { useTrashWithUndo } from "@/lib/use-trash-with-undo";
import { clientBalanceInCurrency } from "@/lib/client-balances";
import { getClientEmailError, validateClientEmail } from "@/lib/client-email";

import {
  ClientFormModal,
  type ClientFormState,
} from "@/components/clients/ClientFormModal";
import { ClientHistoryModal } from "@/components/clients/ClientHistoryModal";
import { QuickBillModal } from "@/components/clients/QuickBillModal";
import { ConfirmTrashDialog } from "@/components/ui/ConfirmTrashDialog";

import { DataBreakdown } from "@/components/ui/DataGraphic";

import { Button, PageHeader, EmptyState } from "@/components/ui/Workspace";

import { MotionPresence } from "@/components/ui/MotionSurface";
import { useToast } from "@/context/ToastContext";
import { AnimatePresence } from "motion/react";
import { FloatingMenu, openMenuOnArrow } from "@/components/ui/FloatingMenu";
import React, { useState, Suspense } from "react";
import { useSearchParams, useRouter } from "next/navigation";
import {
  UserPlus,
  MoreVertical,
  User,
  Mail,
  Phone,
  Zap,
  FolderClosed,
  ExternalLink,
  X,
  Trash2,
  Plus,
  Receipt,
  Edit3,
  Search,
  TrendingUp,
} from "@/components/icons";
import dynamic from "next/dynamic";
import { useClients, useInvoices, useActiveCurrency, useDesktop, useSettings } from "@/lib/data/DataProvider";
import {
  formatCents,
  parseAmountToCents,
} from "@/lib/format";
import { openExternalLink } from "@/lib/deliveryUrl";
import type {
  ClientWithStats,
  Currency,
  InvoiceWithClient,
} from "@/types/billing";

const ProjectMarginDrawer = dynamic(
  () =>
    import("@/components/analytics/ProjectMarginDrawer").then(
      (m) => m.ProjectMarginDrawer,
    ),
  { ssr: false, loading: () => null },
);

const emptyClientForm = (currency: Currency): ClientFormState => ({
  name: "",
  category: "Enterprise",
  contactPerson: "",
  contactRole: "",
  email: "",
  phone: "",
  whatsappPhone: "",
  billingAddress: "",
  relationshipNotes: "",
  photoData: null,
  currency,
  driveUrl: "",
});

function ClientsContent() {
  const reporting = useReportingData();
  const formatClientBalance = (
    client: ClientWithStats,
    field: "billed" | "paid" | "outstanding",
  ) => {
    const converted = clientBalanceInCurrency(
      client,
      field,
      reporting.currency,
      reporting.rates,
    );
    return converted === null
      ? "Rates unavailable"
      : formatCents(converted, reporting.currency);
  };
  const router = useRouter();
  const searchParams = useSearchParams();
  const {
    clients,
    isLoading,
    createClient,
    updateClient,
    deleteClient,
    refresh,
  } = useClients();
  const { createInvoice, invoices: allInvoices } = useInvoices();
  const { activeCurrency } = useActiveCurrency();
  const { settings } = useSettings();
  const { isElectron } = useDesktop();

  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const targetClientId = searchParams.get("client");
  const [previousTargetClientId, setPreviousTargetClientId] =
    useState(targetClientId);
  const [historyClientId, setHistoryClientId] = useState<
    string | null | undefined
  >();
  if (previousTargetClientId !== targetClientId) {
    setPreviousTargetClientId(targetClientId);
    setHistoryClientId(undefined);
  }
  const selectedClientForHistory =
    clients.find(
      (client) =>
        client.id ===
        (historyClientId === undefined ? targetClientId : historyClientId),
    ) ?? null;
  const setSelectedClientForHistory = (client: ClientWithStats | null) => {
    setHistoryClientId(client?.id ?? null);
  };
  const [selectedClientForBill, setSelectedClientForBill] =
    useState<ClientWithStats | null>(null);
  const [marginReturnFocus, setMarginReturnFocus] = useState<HTMLElement | null>(null);
  const [marginDrawerClient, setMarginDrawerClient] =
    useState<ClientWithStats | null>(null);
  const [marginDrawerInvoice, setMarginDrawerInvoice] =
    useState<InvoiceWithClient | null>(null);
  const [menuTrigger, setMenuTrigger] = useState<HTMLButtonElement | null>(null);
  const [clientToDelete, setClientToDelete] =
    useState<ClientWithStats | null>(null);
  const [isDeletingClient, setIsDeletingClient] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [showArchived, setShowArchived] = useState(false);



  const { showToast: pushToast } = useToast();
  const trashWithUndo = useTrashWithUndo();

  const defaultClientCurrency = (settings?.defaultCurrency ||
    activeCurrency ||
    "USD") as Currency;

  // Add Client Form State
  const [formData, setFormData] = useState<ClientFormState>(() =>
    emptyClientForm(defaultClientCurrency),
  );
  const [formErrors, setFormErrors] = useState<Record<string, string>>({});
  const [isSubmittingClient, setIsSubmittingClient] = useState(false);
  const draftStore = useWorkspaceDraft("client");

  const isClientFormDirty = () => {
    return Boolean(
      formData.name.trim() ||
      formData.email.trim() ||
      formData.phone.trim() ||
      formData.whatsappPhone.trim() ||
      formData.billingAddress.trim() ||
      formData.relationshipNotes.trim() ||
      formData.photoData ||
      formData.contactPerson.trim() ||
      formData.driveUrl.trim(),
    );
  };

  const saveClientDraft = async () => {
    if (!isClientFormDirty()) return;
    return draftStore.save(formData);
  };

  const handleRestoreClientDraft = async () => {
    const draft = await draftStore.read();
    if (!draft) return;
    setFormData((prev) => ({ ...prev, ...draft }));
    showToast("Draft restored");
  };

  const closeAddClientModal = async (saveDraft = true) => {
    if (saveDraft) {
      if (await saveClientDraft() === false) return;
    }
    setIsAddModalOpen(false);
  };

  const openAddClientModal = async () => {
    await draftStore.read();
    setIsAddModalOpen(true);
  };

  useWorkspaceCommand("create", () => {
    openAddClientModal();
    return true;
  });
  useWorkspaceCommand("record", (id) => {
    const client = clients.find((item) => item.id === id);
    if (!client) return false;
    setSelectedClientForHistory(client);
    return true;
  });

  const [exportingStatement, setExportingStatement] = useState(false);
  const exportClientStatement = async (id: string) => {
    setExportingStatement(true);
    try {
      const result = await window.billflow?.clients.exportStatement(id);
      if (result?.success) showToast("Client statement saved.");
    } catch (error) {
      showToast(
        error instanceof Error
          ? error.message
          : "Could not export the client statement.",
        "error",
      );
    } finally {
      setExportingStatement(false);
    }
  };

  // Edit Client Form State
  const [editingClient, setEditingClient] = useState<ClientWithStats | null>(
    null,
  );
  const [editFormData, setEditFormData] = useState<ClientFormState>(() =>
    emptyClientForm(defaultClientCurrency),
  );
  const [editFormErrors, setEditFormErrors] = useState<Record<string, string>>(
    {},
  );
  const [isSubmittingEdit, setIsSubmittingEdit] = useState(false);

  // Quick Bill Form State
  const [quickBillTitle, setQuickBillTitle] = useState(
    "Professional Services & Development Sprint",
  );
  const [quickBillAmount, setQuickBillAmount] = useState("1500");
  const [quickBillRequireAdvance, setQuickBillRequireAdvance] = useState(true);
  const [isSubmittingQuickBill, setIsSubmittingQuickBill] = useState(false);

  const showToast = (
    message: string,
    type: "success" | "error" = "success",
  ) => {
    pushToast(message, type);
  };

  const validateAndFocusClientForm = (
    form: HTMLFormElement,
    data: ClientFormState,
    setErrors: React.Dispatch<React.SetStateAction<Record<string, string>>>,
  ): boolean => {
    setErrors({});
    const errors: Record<string, string> = {};
    if (!data.name.trim()) errors.name = "Client name is required";
    const emailError = validateClientEmail(data.email);
    if (emailError) errors.email = emailError;

    if (Object.keys(errors).length > 0) {
      setErrors(errors);
      requestAnimationFrame(() =>
        form
          .querySelector<HTMLInputElement>(
            errors.name ? '[name="name"]' : '[name="email"]',
          )
          ?.focus(),
      );
      return false;
    }
    return true;
  };

  const handleClientSaveError = (
    err: unknown,
    fallback: string,
    form: HTMLFormElement,
    setErrors: React.Dispatch<React.SetStateAction<Record<string, string>>>,
  ) => {
    const msg =
      err && typeof err === "object" && "message" in err
        ? String(err.message)
        : fallback;
    const emailError = getClientEmailError(msg);
    if (emailError) {
      setErrors({ email: emailError });
      requestAnimationFrame(() =>
        form.querySelector<HTMLInputElement>('[name="email"]')?.focus(),
      );
    } else {
      showToast(msg, "error");
    }
  };

  const handleAddClient = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = e.currentTarget;
    if (!validateAndFocusClientForm(form, formData, setFormErrors)) return;

    setIsSubmittingClient(true);
    try {
      const created = await createClient({
        name: formData.name.trim(),
        category: formData.category,
        contactPerson: formData.contactPerson.trim() || formData.name.trim(),
        contactRole: formData.contactRole.trim() || undefined,
        email: formData.email.trim(),
        phone: formData.phone.trim() || undefined,
        whatsappPhone: formData.whatsappPhone.trim() || null,
        billingAddress: formData.billingAddress.trim() || null,
        relationshipNotes: formData.relationshipNotes.trim() || null,
        photoData: formData.photoData,
        currency: formData.currency,
        driveUrl: formData.driveUrl.trim() || undefined,
      });

      await draftStore.clear();
      closeAddClientModal(false);
      setFormData(emptyClientForm(defaultClientCurrency));
      showToast(`Client "${created.name}" added successfully!`);
    } catch (err: unknown) {
      handleClientSaveError(err, "Failed to add client", form, setFormErrors);
    } finally {
      setIsSubmittingClient(false);
    }
  };

  const handleOpenEditModal = (client: ClientWithStats) => {
    setEditFormErrors({});
    setEditFormData({
      name: client.name,
      category: client.category,
      contactPerson: client.contactPerson || "",
      contactRole: client.contactRole || "",
      email: client.email,
      phone: client.phone || "",
      whatsappPhone: client.whatsappPhone || "",
      billingAddress: client.billingAddress || "",
      relationshipNotes: client.relationshipNotes || "",
      photoData: client.photoData ?? null,
      currency: client.currency,
      driveUrl: client.driveUrl || "",
    });
    setEditingClient(client);
  };

  const handleUpdateClient = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!editingClient) return;
    const form = e.currentTarget;
    if (!validateAndFocusClientForm(form, editFormData, setEditFormErrors))
      return;

    setIsSubmittingEdit(true);
    try {
      const updated = await updateClient(editingClient.id, {
        name: editFormData.name.trim(),
        category: editFormData.category,
        contactPerson:
          editFormData.contactPerson.trim() || editFormData.name.trim(),
        contactRole: editFormData.contactRole.trim() || null,
        email: editFormData.email.trim(),
        phone: editFormData.phone.trim() || null,
        whatsappPhone: editFormData.whatsappPhone.trim() || null,
        billingAddress: editFormData.billingAddress.trim() || null,
        relationshipNotes: editFormData.relationshipNotes.trim() || null,
        photoData: editFormData.photoData,
        currency: editFormData.currency,
        driveUrl: editFormData.driveUrl.trim() || null,
      });

      setEditingClient(null);
      showToast(`Client "${updated.name}" updated successfully!`);
    } catch (err: unknown) {
      handleClientSaveError(
        err,
        "Failed to update client",
        form,
        setEditFormErrors,
      );
    } finally {
      setIsSubmittingEdit(false);
    }
  };

  const confirmDeleteClient = async () => {
    if (!clientToDelete || isDeletingClient) return;
    setIsDeletingClient(true);
    const target = clientToDelete;
    const canTrash = Boolean(isElectron && window.billflow?.clients?.trash);
    try {
      await trashWithUndo({
        kind: "client",
        ids: target.id,
        label: `"${target.name}"`,
        remove: async () => {
          if (canTrash) {
            await window.billflow!.clients.trash([target.id]);
          } else {
            await deleteClient(target.id);
          }
        },
        refresh: canTrash ? () => refresh() : undefined,
        restore:
          canTrash && window.billflow?.clients?.restore
            ? (ids) => window.billflow!.clients.restore(ids)
            : undefined,
        undoable: Boolean(canTrash && window.billflow?.clients?.restore),
        onAfterRemove: () => {
          setMenuTrigger(null);
          if (selectedClientForHistory?.id === target.id) {
            setSelectedClientForHistory(null);
          }
          if (marginDrawerClient?.id === target.id) {
            setMarginDrawerClient(null);
          }
          setClientToDelete(null);
        },
        movedMessage: canTrash
          ? `Moved "${target.name}" to Client Trash.`
          : `Client "${target.name}" removed from directory.`,
        errorFallback: "Failed to remove client",
        restoreErrorFallback: "Failed to restore client",
      });
    } finally {
      setIsDeletingClient(false);
    }
  };

  const handleQuickBillSubmit = async () => {
    if (!selectedClientForBill) return;
    setIsSubmittingQuickBill(true);

    try {
      const amountCents = parseAmountToCents(quickBillAmount);
      const today = new Date();
      const issueDate = localDateKey(today);
      const dueDateObj = new Date(today.getTime() + 7 * 24 * 60 * 60 * 1000);
      const dueDate = localDateKey(dueDateObj);

      const advanceCents = quickBillRequireAdvance
        ? Math.round(amountCents * 0.5)
        : 0;

      const created = await createInvoice({
        clientId: selectedClientForBill.id,
        title: quickBillTitle.trim() || "Quick Bill Deliverable",
        amountCents,
        advanceCents,
        currency: selectedClientForBill.currency,
        issueDate,
        dueDate,
        status: "UNPAID",
      });

      setSelectedClientForBill(null);
      showToast(
        `Quick Bill ${created.code} generated for ${selectedClientForBill.name}!`,
      );
    } catch (err: unknown) {
      const msg =
        err && typeof err === "object" && "message" in err
          ? String(err.message)
          : "Failed to create invoice";
      showToast(msg, "error");
    } finally {
      setIsSubmittingQuickBill(false);
    }
  };

  // Find invoices specifically for selected client history
  const clientLedgerInvoices = selectedClientForHistory
    ? allInvoices.filter((i) => i.clientId === selectedClientForHistory.id)
    : [];

  // Filter clients by search query
  const filteredClients = clients.filter((c) => {
    if (Boolean(c.archivedAt) !== showArchived) return false;
    if (!searchQuery.trim()) return true;
    const q = searchQuery.trim().toLowerCase();
    return (
      c.name.toLowerCase().includes(q) ||
      c.email.toLowerCase().includes(q) ||
      (c.contactPerson && c.contactPerson.toLowerCase().includes(q)) ||
      (c.category && c.category.toLowerCase().includes(q))
    );
  });

  return (
    <div className="workspace-page motion-page">
      {/* Zentra Header Section */}
      <PageHeader title="Clients">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => router.push("/invoices?new=1")}
            className="zentra-control-pill"
          >
            <Receipt className="w-3.5 h-3.5 text-accent" />
            <span>Issue Invoice</span>
          </button>
          <Button
            variant="primary"
            onClick={() => {
              setFormErrors({});
              openAddClientModal();
            }}
          >
            <UserPlus className="w-4 h-4" strokeWidth={2} />
            <span>Add Client</span>
          </Button>
        </div>
      </PageHeader>

      {/* =====================================================================
          ZENTRA 3-CARD CLIENTS BENTO HEADER ROW
         ===================================================================== */}
      <ReportingGuard>
        {(() => {
          const issued = reporting.invoices.filter(
            (invoice) =>
              invoice.status !== "DRAFT" &&
              invoice.currency === activeCurrency &&
              invoice.clientId &&
              clients.some((client) => client.id === invoice.clientId),
          );
          const billed = issued.reduce(
            (sum, invoice) => sum + invoice.amountCents,
            0,
          );
          const paid = issued.reduce(
            (sum, invoice) => sum + (invoice.paidCents ?? 0),
            0,
          );
          const active = clients.filter((client) =>
            issued.some((invoice) => invoice.clientId === client.id),
          ).length;
          const linked = clients.filter((client) =>
            Boolean(client.driveUrl),
          ).length;
          const money = (value: number) => formatCents(value, activeCurrency);
          return (
            <div className="kpi-strip grid grid-cols-1 lg:grid-cols-3 gap-3">
              <section className="ui-card kpi-strip-card">
                <h2>Client Portfolio</h2>
                <div>
                  <div className="summary-value">{money(billed)}</div>
                  <p className="summary-caption">
                    Issued to saved clients · {activeCurrency}
                  </p>
                </div>
                <DataBreakdown
                  label="Client portfolio billing"
                  total={billed}
                  rows={[
                    {
                      label: "Collected",
                      value: paid,
                      display: money(paid),
                      tone: "green",
                    },
                    {
                      label: "Outstanding",
                      value: Math.max(0, billed - paid),
                      display: money(Math.max(0, billed - paid)),
                      tone: "pink",
                    },
                  ]}
                />
              </section>
              <section className="ui-card kpi-strip-card">
                <h2>Client Relationships</h2>
                <div>
                  <div className="summary-value">{clients.length}</div>
                  <p className="summary-caption">Saved client profiles</p>
                </div>
                <DataBreakdown
                  label="Clients with issued invoices"
                  total={clients.length}
                  rows={[
                    {
                      label: "With active invoices",
                      value: active,
                      display: `${active} client${active === 1 ? "" : "s"}`,
                    },
                    {
                      label: `Without invoices in ${activeCurrency}`,
                      value: clients.length - active,
                      display: `${clients.length - active} client${clients.length - active === 1 ? "" : "s"}`,
                      tone: "green",
                    },
                  ]}
                />
              </section>
              <section className="ui-card kpi-strip-card">
                <h2>Delivery Locations</h2>
                <div>
                  <div className="summary-value">
                    {linked}/{clients.length}
                  </div>
                  <p className="summary-caption">
                    Profiles with a saved delivery link
                  </p>
                </div>
                <DataBreakdown
                  label="Delivery link coverage"
                  total={clients.length}
                  rows={[
                    {
                      label: "Link saved",
                      value: linked,
                      display: `${linked} client${linked === 1 ? "" : "s"}`,
                      tone: "green",
                    },
                    {
                      label: "No default link",
                      value: clients.length - linked,
                      display: `${clients.length - linked} client${clients.length - linked === 1 ? "" : "s"}`,
                      tone: "pink",
                    },
                  ]}
                />
              </section>
            </div>
          );
        })()}
      </ReportingGuard>

      {/* Search & Directory Summary */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
        <div className="relative w-full sm:w-80">
          <Search className="w-4 h-4 text-content-neutral-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            aria-label="Search clients"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search clients by name, email, contact..."
            className="ui-field ui-search-input w-full pl-9 pr-8 text-xs !rounded-full"
            style={{ paddingLeft: "var(--space-10)" }}
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery("")}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-content-neutral-400 hover:text-content-neutral-700 p-1"
              aria-label="Clear search"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
        <span className="zentra-pill-badge !px-3 !py-1 !text-[12px]">
          {(clients.length > 0 || showArchived) && (
            <button
              type="button"
              className="underline mr-3"
              onClick={() => setShowArchived(!showArchived)}
            >
              {showArchived ? "Show active clients" : "Show archived clients"}
            </button>
          )}
          Showing {filteredClients.length} of {clients.length} client
          {clients.length === 1 ? "" : "s"}
        </span>
      </div>

      {/* Client Cards Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {isLoading ? (
          // Skeleton loading cards
          Array.from({ length: 3 }).map((_, idx) => (
            <div
              key={idx}
              className="bg-surface-secondary rounded-[24px] p-6 border border-line-neutral-200/60 animate-pulse h-64"
            />
          ))
        ) : filteredClients.length === 0 && searchQuery.trim() !== "" ? (
          <div className="ui-card col-span-full p-12 text-center">
            <p className="text-sm text-content-neutral-600">
              No clients found matching &ldquo;{searchQuery.trim()}&rdquo;.
            </p>
            <Button
              variant="secondary"
              size="small"
              onClick={() => setSearchQuery("")}
              className="mt-3 text-xs"
            >
              Clear Search
            </Button>
          </div>
        ) : clients.length === 0 ? (
          // Clean Empty State
          <div className="ui-card col-span-full">
            <EmptyState
              title="No clients yet"
              description="Add your first client to start organizing business relationships, tracking billings, and issuing invoices."
              icon={<User />}
            >
              <Button
                variant="primary"
                onClick={() => {
                  setFormErrors({});
                  openAddClientModal();
                }}
                className="mt-5"
              >
                <UserPlus className="w-4 h-4" />
                <span>Add Client</span>
              </Button>
            </EmptyState>
          </div>
        ) : filteredClients.length === 0 ? (
          <div className="ui-card col-span-full p-12 text-center">
            <p className="text-sm text-content-neutral-600">
              {showArchived ? "No archived clients." : "No active clients."}
            </p>
            <Button
              variant="secondary"
              size="small"
              onClick={() => setShowArchived(!showArchived)}
              className="mt-3 text-xs"
            >
              {showArchived ? "Show active clients" : "Show archived clients"}
            </Button>
          </div>
        ) : (
          filteredClients.map((client) => {
            const letter = client.name.trim().charAt(0).toUpperCase();
            const billed = clientBalanceInCurrency(
              client,
              "billed",
              reporting.currency,
              reporting.rates,
            );
            const paid = clientBalanceInCurrency(
              client,
              "paid",
              reporting.currency,
              reporting.rates,
            );
            const clientPaidPct =
              billed === null || paid === null
                ? null
                : billed > 0
                  ? Math.min(100, Math.round((paid / billed) * 100))
                  : 0;
            const clientStripe =
              (clientPaidPct ?? 0) >= 100
                ? "zentra-stripe-green"
                : (clientPaidPct ?? 0) > 0
                  ? "zentra-stripe-blue"
                  : "zentra-stripe-amber";

            return (
              <div
                key={client.id}
                className="ui-card motion-card relative transition-colors p-6 flex flex-col justify-between group"
              >
                {/* Top Bar: Avatar, Title, Category, Menu */}
                <div>
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-4 min-w-0">
                      {/* Initials Avatar */}
                      <div className="w-11 h-11 rounded-full bg-accent-faint dark:bg-accent-soft border border-border-accent/80 dark:border-border-accent/60 flex items-center justify-center shrink-0 transition-transform duration-300 group-hover:scale-105">
                        <span className="text-[15px] font-bold text-accent dark:text-accent">
                          {letter}
                        </span>
                      </div>

                      <div className="min-w-0">
                        <h2 className="text-[17px] font-medium text-content-neutral-950 tracking-[-0.02em] leading-snug truncate">
                          {client.name}
                        </h2>
                        <div className="flex items-center gap-2 text-[11.5px] text-content-neutral-500 mt-1">
                          <span className="inline-flex items-center gap-1 px-2 py-1 rounded-full bg-surface-neutral-100 text-content-neutral-600 font-medium">
                            <FolderClosed className="w-3 h-3 text-content-neutral-400 shrink-0" />
                            <span>{client.category}</span>
                          </span>
                          <span className="text-content-neutral-400 font-mono">
                            {client.currency}
                          </span>
                        </div>
                      </div>
                    </div>

                    {/* Circular 3-dots Context Menu Button */}
                    <div className="relative shrink-0" data-client-menu="true">
                      <button
                        type="button"
                        onClick={e=>setMenuTrigger(menuTrigger===e.currentTarget?null:e.currentTarget)}
                        aria-haspopup="menu" onKeyDown={openMenuOnArrow}
                        id={`client-options-${client.id}`}
                        aria-label="Options"
                        aria-expanded={menuTrigger?.id === `client-options-${client.id}`}
                        className="zentra-circle-btn zentra-circle-btn--sm"
                      >
                        <MoreVertical className="w-3.5 h-3.5" />
                      </button>

                      {/* Dropdown Menu */}
                      <AnimatePresence initial={false}>
                        {menuTrigger?.id === `client-options-${client.id}` && (
                          <FloatingMenu anchor={menuTrigger} label={client.name+" options"}
                            align="right" onClose={()=>setMenuTrigger(null)}>
                            <Button role="menuitem"
                              variant="menu"
                              onClick={() => {
                                handleOpenEditModal(client);
                                setMenuTrigger(null);
                              }}
                              className="w-full"
                            >
                              <Edit3 className="w-3.5 h-3.5 text-content-neutral-400" />
                              <span>Edit Profile</span>
                            </Button>
                            <Button role="menuitem"
                              variant="menu"
                              onClick={() => {
                                setSelectedClientForHistory(client);
                                setMenuTrigger(null);
                              }}
                              className="w-full"
                            >
                              <Receipt className="w-3.5 h-3.5 text-content-neutral-400" />
                              <span>View Ledger</span>
                            </Button>
                            <Button role="menuitem"
                              variant="menu"
                              onClick={() => {
                                setMarginDrawerInvoice(null);
                                setMarginReturnFocus(document.getElementById(`client-options-${client.id}`));
                                setMarginDrawerClient(client);
                                setMenuTrigger(null);
                              }}
                              className="w-full"
                            >
                              <TrendingUp className="w-3.5 h-3.5 text-accent" />
                              <span>Project Margin (P&amp;L)</span>
                            </Button>
                            <Button role="menuitem"
                              variant="menu"
                              onClick={() => {
                                router.push(
                                  `/invoices?new=1&client=${client.id}`,
                                );
                                setMenuTrigger(null);
                              }}
                              className="w-full"
                            >
                              <Plus className="w-3.5 h-3.5 text-content-neutral-400" />
                              <span>New Invoice</span>
                            </Button>
                            {client.driveUrl && (
                              <Button role="menuitem"
                                variant="menu"
                                onClick={(e) => {
                                  openExternalLink(client.driveUrl, e);
                                  setMenuTrigger(null);
                                }}
                                className="w-full text-left"
                              >
                                <ExternalLink className="w-3.5 h-3.5 text-content-neutral-400" />
                                <span>Open Delivery Link</span>
                              </Button>
                            )}
                            <Button role="menuitem"
                              variant="menu"
                              onClick={async () => {
                                try {
                                  await window.billflow?.workspace?.archive?.(
                                    "clients",
                                    client.id,
                                    !client.archivedAt,
                                  );
                                  await refresh();
                                  setMenuTrigger(null);
                                } catch (failure) {
                                  showToast(
                                    failure instanceof Error
                                      ? failure.message
                                      : "Could not update client.",
                                    "error",
                                  );
                                }
                              }}
                            >
                              {client.archivedAt
                                ? "Restore client"
                                : "Archive client"}
                            </Button>
                            <div className="my-1 border-t border-line-neutral-100" />
                            <Button role="menuitem"
                              variant="danger"
                              onClick={() => {
                                setMenuTrigger(null);
                                setClientToDelete(client);
                              }}
                              className="w-full"
                            >
                              <Trash2 className="w-3.5 h-3.5 text-content-red-400" />
                              <span>Move to Trash</span>
                            </Button>
                          </FloatingMenu>
                        )}
                      </AnimatePresence>
                    </div>
                  </div>

                  {/* Zentra Diagonal-Striped Collection Progress Bar */}
                  <div className="mt-4 pt-4 border-t border-line-neutral-100">
                    <div className="flex items-center justify-between text-[11.5px] mb-1">
                      <span className="text-content-neutral-400 font-medium">
                        Collection progress
                      </span>
                      <span className="font-semibold tabular-nums text-content-neutral-900">
                        {clientPaidPct === null
                          ? "Rates unavailable"
                          : `${clientPaidPct}% settled`}
                      </span>
                    </div>
                    <div className="w-full h-[18px] rounded-[6px] bg-surface-neutral-100 p-0 flex items-center overflow-hidden">
                      <div
                        style={{
                          clipPath: `inset(0 ${Math.max(0, 100 - (clientPaidPct ?? 0))}% 0 0 round 4px)`,
                        }}
                        className={`w-full h-full rounded-[4px] ${clientStripe} transition-[clip-path] duration-300 ease-[cubic-bezier(0.42,0,0.58,1)]`}
                      />
                    </div>
                  </div>

                  {/* Financial Metrics Strip */}
                  <div className="mt-4 grid grid-cols-3 gap-2 p-3 rounded-[16px] bg-surface-neutral-50 border border-line-neutral-100 text-left">
                    <div>
                      <span className="text-[10px] uppercase font-semibold tracking-wider text-content-neutral-400 block leading-tight">
                        Billed
                      </span>
                      <span className="text-[13.5px] font-semibold tabular-nums text-content-neutral-950 mt-1 block leading-tight truncate">
                        {formatClientBalance(client, "billed")}
                      </span>
                    </div>

                    <div>
                      <span className="text-[10px] uppercase font-semibold tracking-wider text-content-neutral-400 block leading-tight">
                        Paid
                      </span>
                      <span className="text-[13.5px] font-semibold tabular-nums text-emerald-700 dark:text-emerald-400 mt-1 block leading-tight truncate">
                        {formatClientBalance(client, "paid")}
                      </span>
                    </div>

                    <div>
                      <span className="text-[10px] uppercase font-semibold tracking-wider text-content-neutral-400 block leading-tight">
                        Due
                      </span>
                      <span
                        className={`text-[13.5px] font-semibold tabular-nums mt-1 block leading-tight truncate ${
                          client.outstandingBalanceCents > 0 ||
                          Object.values(client.totalsByCurrency || {}).some(
                            (total) => Boolean(total?.outstanding),
                          )
                            ? "text-rose-700 dark:text-rose-400"
                            : "text-content-neutral-400"
                        }`}
                      >
                        {formatClientBalance(client, "outstanding")}
                      </span>
                    </div>
                  </div>

                  {/* Contact Info & Delivery Link Row */}
                  <div className="mt-4 space-y-1 text-xs text-content-neutral-600">
                    <div className="flex items-center gap-2 truncate">
                      <User className="w-3.5 h-3.5 text-content-neutral-400 shrink-0" />
                      <span className="truncate">
                        {client.contactPerson}
                        {client.contactRole ? ` (${client.contactRole})` : ""}
                      </span>
                    </div>
                    <div className="flex items-center gap-2 truncate">
                      <Mail className="w-3.5 h-3.5 text-content-neutral-400 shrink-0" />
                      <span className="truncate">{client.email}</span>
                    </div>
                    {client.phone && (
                      <div className="flex items-center gap-2 truncate">
                        <Phone className="w-3.5 h-3.5 text-content-neutral-400 shrink-0" />
                        <span className="truncate">{client.phone}</span>
                      </div>
                    )}
                  </div>
                </div>

                {/* Bottom Action Footer */}
                <div className="mt-4 pt-4 border-t border-line-neutral-100 flex flex-wrap items-center justify-between gap-2">
                  <span className="ui-status-pill ui-status-pill--neutral">
                    {client.invoicesCount}{" "}
                    {client.invoicesCount === 1 ? "invoice" : "invoices"}
                  </span>

                  <div className="flex items-center gap-2 shrink-0">
                    {client.driveUrl && (
                      <Button
                        variant="secondary"
                        size="small"
                        title="Open Delivery Repository"
                        aria-label={`Open Delivery Repository for ${client.name}`}
                        onClick={(e) => openExternalLink(client.driveUrl, e)}
                      >
                        <ExternalLink className="w-3.5 h-3.5 shrink-0" />
                        <span>Files</span>
                      </Button>
                    )}

                    <Button
                      variant="secondary"
                      size="small"
                      onClick={() => setSelectedClientForHistory(client)}
                    >
                      Ledger
                    </Button>

                    <Button
                      variant="primary"
                      size="small"
                      onClick={() => {
                        setSelectedClientForBill(client);
                        setQuickBillAmount("1500");
                        setQuickBillRequireAdvance(true);
                      }}
                    >
                      <Zap variant="solid" className="w-3.5 h-3.5" />
                      <span>Quick Bill</span>
                    </Button>
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Add Client Modal */}
      <MotionPresence>
        {isAddModalOpen && (
          <ClientFormModal
            mode="create"
            data={formData}
            errors={formErrors}
            submitting={isSubmittingClient}
            onChange={(patch) =>
              setFormData((prev) => ({ ...prev, ...patch }))
            }
            onClearEmailError={() =>
              setFormErrors((prev) => ({ ...prev, email: "" }))
            }
            onSubmit={handleAddClient}
            onClose={() => void closeAddClientModal()}
            draftAvailable={draftStore.available}
            onRestoreDraft={handleRestoreClientDraft}
          />
        )}
      </MotionPresence>

      {/* Edit Client Modal */}
      <MotionPresence>
        {editingClient && (
          <ClientFormModal
            mode="edit"
            data={editFormData}
            errors={editFormErrors}
            submitting={isSubmittingEdit}
            onChange={(patch) =>
              setEditFormData((prev) => ({ ...prev, ...patch }))
            }
            onClearEmailError={() =>
              setEditFormErrors((prev) => ({ ...prev, email: "" }))
            }
            onSubmit={handleUpdateClient}
            onClose={() => setEditingClient(null)}
          />
        )}
      </MotionPresence>

      {/* Client Ledger / Invoices Modal */}
      <MotionPresence>
        {selectedClientForHistory && (
          <ClientHistoryModal
            client={selectedClientForHistory}
            invoices={clientLedgerInvoices}
            isElectron={isElectron}
            exportingStatement={exportingStatement}
            formatBalance={formatClientBalance}
            onExportStatement={exportClientStatement}
            onNavigate={(href) => router.push(href)}
            onClose={() => setSelectedClientForHistory(null)}
          />
        )}
      </MotionPresence>

      {/* Instant Quick Bill Modal */}
      <MotionPresence>
        {selectedClientForBill && (
          <QuickBillModal
            client={selectedClientForBill}
            title={quickBillTitle}
            setTitle={setQuickBillTitle}
            amount={quickBillAmount}
            setAmount={setQuickBillAmount}
            requireAdvance={quickBillRequireAdvance}
            setRequireAdvance={setQuickBillRequireAdvance}
            submitting={isSubmittingQuickBill}
            onSubmit={handleQuickBillSubmit}
            onClose={() => setSelectedClientForBill(null)}
          />
        )}
      </MotionPresence>

      <MotionPresence>
        {clientToDelete && (
          <ConfirmTrashDialog
            onClose={() => setClientToDelete(null)}
            onConfirm={confirmDeleteClient}
            title={`Move “${clientToDelete.name}” to Trash?`}
            description={
              clientToDelete.invoicesCount > 0
                ? `This client has ${clientToDelete.invoicesCount} linked ${clientToDelete.invoicesCount === 1 ? "invoice" : "invoices"}. Moving them to Trash hides them from your directory while keeping all existing invoice details unchanged. You can restore or permanently delete them from Trash at any time.`
                : "This moves the client to Trash. You can restore them or permanently delete them at any time."
            }
            confirmLabel="Move to Trash"
            busyLabel="Moving..."
            isBusy={isDeletingClient}
            showIcon={false}
          />
        )}
      </MotionPresence>

      <MotionPresence>
        {(marginDrawerInvoice || marginDrawerClient) && (
          <ProjectMarginDrawer
            mode={marginDrawerInvoice ? "invoice" : "client"}
            returnFocusTo={marginReturnFocus}
            invoice={marginDrawerInvoice}
            client={marginDrawerClient}
            onSelectInvoice={(inv) => setMarginDrawerInvoice(inv)}
            onClose={() => {
              if (marginDrawerInvoice && marginDrawerClient) {
                setMarginDrawerInvoice(null);
              } else {
                setMarginDrawerInvoice(null);
                setMarginDrawerClient(null);
              }
            }}
          />
        )}
      </MotionPresence>
    </div>
  );
}

export default function ClientsPage() {
  return (
    <Suspense
      fallback={
        <div className="workspace-page motion-page">
          <div className="h-10 w-48 bg-surface-neutral-200 rounded-xl" />
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            <div className="h-64 bg-surface-neutral-200 rounded-2xl" />
            <div className="h-64 bg-surface-neutral-200 rounded-2xl" />
            <div className="h-64 bg-surface-neutral-200 rounded-2xl" />
          </div>
        </div>
      }
    >
      <ClientsContent />
    </Suspense>
  );
}
