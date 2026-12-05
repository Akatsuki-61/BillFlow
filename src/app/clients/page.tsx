"use client";
import { localDateKey } from "@/lib/visual-metrics";
import { workspaceDraft } from "@/lib/workspace-drafts";
import { useReportingData, ReportingGuard } from "@/context/ReportingContext";

import Image from "next/image";
import { ImageUpload } from "@/components/ui/ImageUpload";
import { PhoneField } from "@/components/ui/PhoneField";

import { useWorkspaceCommand } from "@/lib/use-workspace-command";
import { clientBalanceInCurrency } from "@/lib/client-balances";
import { getClientEmailError, validateClientEmail } from "@/lib/client-email";

import { Dialog } from "@/components/ui/Dialog";
import { ClientTrash } from "@/components/clients/ClientTrash";

import { DataBreakdown } from "@/components/ui/DataGraphic";

import { Button, PageHeader, EmptyState } from "@/components/ui/Workspace";

import { MotionPresence } from "@/components/ui/MotionSurface";
import { useToast } from "@/context/ToastContext";
import { AnimatePresence, m } from "motion/react";
import {
  SPRING_MENU_POPOVER,
  EXIT_MENU_POPOVER,
  POPOVER_INITIAL_SCALE,
} from "@/lib/motion";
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
  Building,
  Plus,
  ArrowRight,
  Receipt,
  Edit3,
  Search,
  RotateCcw,
  TrendingUp,
} from "@/components/icons";
import dynamic from "next/dynamic";
import { useClients, useInvoices, useData } from "@/lib/data/DataProvider";
import {
  formatCents,
  formatDateDisplay,
  parseAmountToCents,
  getCurrencySymbol,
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

const CLIENT_CATEGORY_OPTIONS = [
  "Enterprise",
  "Startup",
  "Agency",
  "Small Business",
  "SMB",
  "Individual",
] as const;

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
  const { activeCurrency, settings, isElectron } = useData();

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
  const [activeMenuId, setActiveMenuId] = useState<string | null>(null);
  const [showTrash, setShowTrash] = useState(false);
  const [clientToDelete, setClientToDelete] =
    useState<ClientWithStats | null>(null);
  const [isDeletingClient, setIsDeletingClient] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [showArchived, setShowArchived] = useState(false);

  // Close active client dropdown menu on click outside or Escape
  React.useEffect(() => {
    if (!activeMenuId) return;

    const handleOutside = (e: MouseEvent) => {
      const target = e.target as HTMLElement | null;
      if (target?.closest("[data-client-menu]")) return;
      setActiveMenuId(null);
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setActiveMenuId(null);
      }
    };

    document.addEventListener("mousedown", handleOutside);
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handleOutside);
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [activeMenuId]);

  const { showToast: pushToast } = useToast();

  // Add Client Form State
  const [formData, setFormData] = useState({
    name: "",
    category: "Enterprise",
    contactPerson: "",
    contactRole: "",
    email: "",
    phone: "",
    whatsappPhone: "",
    billingAddress: "",
    relationshipNotes: "",
    photoData: null as string | null,
    currency: (settings?.defaultCurrency ||
      activeCurrency ||
      "USD") as Currency,
    driveUrl: "",
  });
  const [formErrors, setFormErrors] = useState<Record<string, string>>({});
  const [isSubmittingClient, setIsSubmittingClient] = useState(false);
  const [hasClientDraft, setHasClientDraft] = useState(false);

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
    try {
      await workspaceDraft("billflow_draft_client", JSON.stringify(formData));
      setHasClientDraft(true);
    } catch {}
  };

  const clearClientDraft = async () => {
    try {
      await workspaceDraft("billflow_draft_client", null);
    } catch {}
    setHasClientDraft(false);
  };

  const handleRestoreClientDraft = async () => {
    try {
      const saved = await workspaceDraft("billflow_draft_client");
      if (!saved) return;
      const draft = JSON.parse(saved);
      setFormData((prev) => ({ ...prev, ...draft }));
      showToast("Draft restored");
    } catch {}
  };

  const closeAddClientModal = (saveDraft = true) => {
    if (saveDraft) {
      saveClientDraft();
    }
    setIsAddModalOpen(false);
  };

  const openAddClientModal = async () => {
    try {
      const saved = await workspaceDraft("billflow_draft_client");
      setHasClientDraft(Boolean(saved));
    } catch {
      setHasClientDraft(false);
    }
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
  const [editFormData, setEditFormData] = useState({
    name: "",
    category: "Enterprise",
    contactPerson: "",
    contactRole: "",
    email: "",
    phone: "",
    whatsappPhone: "",
    billingAddress: "",
    relationshipNotes: "",
    photoData: null as string | null,
    currency: (settings?.defaultCurrency ||
      activeCurrency ||
      "USD") as Currency,
    driveUrl: "",
  });
  const [editFormErrors, setEditFormErrors] = useState<Record<string, string>>(
    {},
  );
  const [isSubmittingEdit, setIsSubmittingEdit] = useState(false);

  // Quick Bill Form State
  const [quickBillTitle, setQuickBillTitle] = useState(
    "Professional Services & Development Sprint",
  );
  const [quickBillAmount, setQuickBillAmount] = useState("1500");
  const [isSubmittingQuickBill, setIsSubmittingQuickBill] = useState(false);

  const showToast = (
    message: string,
    type: "success" | "error" = "success",
  ) => {
    pushToast(message, type);
  };

  const handleAddClient = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = e.currentTarget;
    setFormErrors({});

    const errors: Record<string, string> = {};
    if (!formData.name.trim()) errors.name = "Client name is required";
    const emailError = validateClientEmail(formData.email);
    if (emailError) errors.email = emailError;

    if (Object.keys(errors).length > 0) {
      setFormErrors(errors);
      requestAnimationFrame(() =>
        form
          .querySelector<HTMLInputElement>(errors.name ? '[name="name"]' : '[name="email"]')
          ?.focus(),
      );
      return;
    }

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

      clearClientDraft();
      closeAddClientModal(false);
      setFormData({
        name: "",
        category: "Enterprise",
        contactPerson: "",
        contactRole: "",
        email: "",
        phone: "",
        whatsappPhone: "",
        billingAddress: "",
        relationshipNotes: "",
        photoData: null as string | null,
        currency: (settings?.defaultCurrency ||
          activeCurrency ||
          "USD") as Currency,
        driveUrl: "",
      });
      showToast(`Client "${created.name}" added successfully!`);
    } catch (err: unknown) {
      const msg =
        err && typeof err === "object" && "message" in err
          ? String(err.message)
          : "Failed to add client";
      const emailError = getClientEmailError(msg);
      if (emailError) {
        setFormErrors({ email: emailError });
        requestAnimationFrame(() =>
          form.querySelector<HTMLInputElement>('[name="email"]')?.focus(),
        );
      } else {
        showToast(msg, "error");
      }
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
    setEditFormErrors({});

    const errors: Record<string, string> = {};
    if (!editFormData.name.trim()) errors.name = "Client name is required";
    const emailError = validateClientEmail(editFormData.email);
    if (emailError) errors.email = emailError;

    if (Object.keys(errors).length > 0) {
      setEditFormErrors(errors);
      requestAnimationFrame(() =>
        form
          .querySelector<HTMLInputElement>(errors.name ? '[name="name"]' : '[name="email"]')
          ?.focus(),
      );
      return;
    }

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
      const msg =
        err && typeof err === "object" && "message" in err
          ? String(err.message)
          : "Failed to update client";
      const emailError = getClientEmailError(msg);
      if (emailError) {
        setEditFormErrors({ email: emailError });
        requestAnimationFrame(() =>
          form.querySelector<HTMLInputElement>('[name="email"]')?.focus(),
        );
      } else {
        showToast(msg, "error");
      }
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
      if (canTrash) {
        await window.billflow!.clients.trash([target.id]);
        await refresh();
      } else {
        await deleteClient(target.id);
      }
      setActiveMenuId(null);
      if (selectedClientForHistory?.id === target.id) {
        setSelectedClientForHistory(null);
      }
      if (marginDrawerClient?.id === target.id) {
        setMarginDrawerClient(null);
      }
      setClientToDelete(null);
      if (canTrash && window.billflow?.clients?.restore) {
        let undone = false;
        pushToast(`Moved "${target.name}" to Client Trash.`, {
          type: "success",
          durationMs: 6000,
          action: {
            label: "Undo",
            onClick: () => {
              if (undone) return;
              undone = true;
              void (async () => {
                try {
                  await window.billflow!.clients.restore([target.id]);
                  await refresh();
                  showToast(`Restored "${target.name}" from Trash.`);
                } catch (err: unknown) {
                  const msg =
                    err && typeof err === "object" && "message" in err
                      ? String(err.message)
                      : "Failed to restore client";
                  showToast(msg, "error");
                }
              })();
            },
          },
        });
      } else {
        showToast(
          canTrash
            ? `Moved "${target.name}" to Client Trash.`
            : `Client "${target.name}" removed from directory.`,
        );
      }
    } catch (err: unknown) {
      const msg =
        err && typeof err === "object" && "message" in err
          ? String(err.message)
          : "Failed to remove client";
      showToast(msg, "error");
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

      const created = await createInvoice({
        clientId: selectedClientForBill.id,
        title: quickBillTitle.trim() || "Quick Bill Deliverable",
        amountCents,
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
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => router.push("/invoices?new=1")}
            className="zentra-control-pill"
          >
            <Receipt className="w-3.5 h-3.5 text-accent" />
            <span>Issue Invoice</span>
          </button>
          {isElectron && (
            <button
              type="button"
              onClick={() => setShowTrash(true)}
              className="zentra-control-pill"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Trash</span>
            </button>
          )}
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
                      label: `With invoices in ${activeCurrency}`,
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
          <Search className="w-4 h-4 text-content-neutral-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            aria-label="Search clients"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search clients by name, email, contact..."
            className="ui-field ui-search-input w-full pl-9 pr-8 text-xs !rounded-full"
            style={{ paddingLeft: "38px" }}
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery("")}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-content-neutral-400 hover:text-content-neutral-700 p-0.5"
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
                    <div className="flex items-center gap-3.5 min-w-0">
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
                        <div className="flex items-center gap-1.5 text-[11.5px] text-content-neutral-500 mt-0.5">
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-surface-neutral-100 text-content-neutral-600 font-medium">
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
                        onClick={() =>
                          setActiveMenuId(
                            activeMenuId === client.id ? null : client.id,
                          )
                        }
                        id={`client-options-${client.id}`}
                        aria-label="Options"
                        aria-expanded={activeMenuId === client.id}
                        className="zentra-circle-btn zentra-circle-btn--sm"
                      >
                        <MoreVertical className="w-3.5 h-3.5" />
                      </button>

                      {/* Dropdown Menu */}
                      <AnimatePresence initial={false}>
                        {activeMenuId === client.id && (
                          <m.div
                            key={`client-menu-${client.id}`}
                            initial={{
                              opacity: 0,
                              scale: POPOVER_INITIAL_SCALE,
                              y: -6,
                            }}
                            animate={{
                              opacity: 1,
                              scale: 1,
                              y: 0,
                              transition: SPRING_MENU_POPOVER,
                            }}
                            exit={{
                              opacity: 0,
                              scale: POPOVER_INITIAL_SCALE,
                              y: -6,
                              transition: EXIT_MENU_POPOVER,
                            }}
                            style={{ transformOrigin: "top right" }}
                            className="absolute right-0 top-10 mt-1 z-30 bg-surface/95 dark:bg-[#19191f]/95 backdrop-blur-md rounded-[16px] shadow-[0_12px_32px_rgba(0,0,0,0.18)] dark:shadow-[0_12px_32px_rgba(0,0,0,0.5)] border border-line-neutral-200/80 dark:border-[#2c2c37] p-1.5 w-48 text-xs font-medium text-content-neutral-700"
                          >
                            <Button
                              variant="menu"
                              onClick={() => {
                                handleOpenEditModal(client);
                                setActiveMenuId(null);
                              }}
                              className="w-full"
                            >
                              <Edit3 className="w-3.5 h-3.5 text-content-neutral-400" />
                              <span>Edit Profile</span>
                            </Button>
                            <Button
                              variant="menu"
                              onClick={() => {
                                setSelectedClientForHistory(client);
                                setActiveMenuId(null);
                              }}
                              className="w-full"
                            >
                              <Receipt className="w-3.5 h-3.5 text-content-neutral-400" />
                              <span>View Ledger</span>
                            </Button>
                            <Button
                              variant="menu"
                              onClick={() => {
                                setMarginDrawerInvoice(null);
                                setMarginReturnFocus(document.getElementById(`client-options-${client.id}`));
                                setMarginDrawerClient(client);
                                setActiveMenuId(null);
                              }}
                              className="w-full"
                            >
                              <TrendingUp className="w-3.5 h-3.5 text-accent" />
                              <span>Project Margin (P&amp;L)</span>
                            </Button>
                            <Button
                              variant="menu"
                              onClick={() => {
                                router.push(
                                  `/invoices?new=1&client=${client.id}`,
                                );
                                setActiveMenuId(null);
                              }}
                              className="w-full"
                            >
                              <Plus className="w-3.5 h-3.5 text-content-neutral-400" />
                              <span>New Invoice</span>
                            </Button>
                            {client.driveUrl && (
                              <Button
                                variant="menu"
                                onClick={(e) => {
                                  openExternalLink(client.driveUrl, e);
                                  setActiveMenuId(null);
                                }}
                                className="w-full text-left"
                              >
                                <ExternalLink className="w-3.5 h-3.5 text-content-neutral-400" />
                                <span>Open Delivery Link</span>
                              </Button>
                            )}
                            <Button
                              variant="menu"
                              onClick={async () => {
                                try {
                                  await window.billflow?.workspace?.archive?.(
                                    "clients",
                                    client.id,
                                    !client.archivedAt,
                                  );
                                  await refresh();
                                  setActiveMenuId(null);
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
                            <Button
                              variant="danger"
                              onClick={() => {
                                setActiveMenuId(null);
                                setClientToDelete(client);
                              }}
                              className="w-full"
                            >
                              <Trash2 className="w-3.5 h-3.5 text-content-red-400" />
                              <span>Move to Trash</span>
                            </Button>
                          </m.div>
                        )}
                      </AnimatePresence>
                    </div>
                  </div>

                  {/* Zentra Diagonal-Striped Collection Progress Bar */}
                  <div className="mt-4 pt-3.5 border-t border-line-neutral-100">
                    <div className="flex items-center justify-between text-[11.5px] mb-1.5">
                      <span className="text-content-neutral-400 font-medium">
                        Collection progress
                      </span>
                      <span className="font-semibold tabular-nums text-content-neutral-900">
                        {clientPaidPct === null
                          ? "Rates unavailable"
                          : `${clientPaidPct}% settled`}
                      </span>
                    </div>
                    <div className="w-full h-[18px] rounded-[6px] bg-surface-neutral-100 p-[2.5px] flex items-center overflow-hidden">
                      <div
                        style={{
                          clipPath: `inset(0 ${Math.max(0, 100 - (clientPaidPct ?? 0))}% 0 0 round 4px)`,
                        }}
                        className={`w-full h-full rounded-[4px] ${clientStripe} transition-[clip-path] duration-300 ease-[cubic-bezier(0.42,0,0.58,1)]`}
                      />
                    </div>
                  </div>

                  {/* Financial Metrics Strip */}
                  <div className="mt-3.5 grid grid-cols-3 gap-2 p-3 rounded-[16px] bg-surface-neutral-50 border border-line-neutral-100 text-left">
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
                  <div className="mt-3.5 space-y-1.5 text-xs text-content-neutral-600">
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
                <div className="mt-4 pt-3.5 border-t border-line-neutral-100 flex flex-wrap items-center justify-between gap-2">
                  <span className="ui-status-pill ui-status-pill--neutral">
                    {client.invoicesCount}{" "}
                    {client.invoicesCount === 1 ? "invoice" : "invoices"}
                  </span>

                  <div className="flex items-center gap-1.5 shrink-0">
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
          <Dialog onClose={() => closeAddClientModal()} width={620}>
            <div className="app-dialog-header">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-lg bg-accent-faint text-accent flex items-center justify-center">
                  <Building className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-base font-semibold text-content-neutral-900">
                    Add New Client
                  </h3>
                  <p className="text-xs text-content-neutral-400">
                    Create a new client profile in your local directory.
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                {hasClientDraft && (
                  <Button
                    type="button"
                    variant="secondary"
                    size="small"
                    onClick={handleRestoreClientDraft}
                    className="text-xs gap-1.5 font-medium border-accent/40 text-accent hover:bg-accent/10"
                    title="Restore previously typed client draft"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>Restore</span>
                  </Button>
                )}
              </div>
            </div>
            <form
              onSubmit={handleAddClient}
              noValidate
              className="app-dialog-form"
            >
              <div className="app-dialog-body">
                <div>
                  <label
                    htmlFor="add-client-name"
                    className="block mb-1.5 text-content-neutral-700 font-semibold"
                  >
                    Client / Company Name{" "}
                    <span className="text-content-rose-500 font-bold">*</span>
                  </label>
                  <input
                    type="text"
                    id="add-client-name"
                    name="name"
                    aria-invalid={Boolean(formErrors.name)}
                    aria-describedby={formErrors.name ? "add-client-name-error" : undefined}
                    required
                    value={formData.name}
                    onChange={(e) =>
                      setFormData({ ...formData, name: e.target.value })
                    }
                    placeholder="e.g. Apex Architecture Ltd"
                    className={`ui-field w-full px-3 py-2.5 rounded-xl border text-sm focus:outline-none focus:ring-2 focus:ring-accent/40 ${
                      formErrors.name
                        ? "border-line-rose-400 bg-surface-rose-50/20"
                        : "border-line-neutral-200"
                    }`}
                  />
                  {formErrors.name && (
                    <span
                      id="add-client-name-error"
                      className="text-content-rose-600 text-[11px] mt-1 block"
                    >
                      {formErrors.name}
                    </span>
                  )}
                </div>

                <div className="grid grid-cols-2 gap-3.5">
                  <div>
                    <label
                      htmlFor="add-client-category"
                      className="block mb-1.5 text-content-neutral-700 font-semibold"
                    >
                      Category
                    </label>
                    <select
                      id="add-client-category"
                      value={formData.category}
                      onChange={(e) =>
                        setFormData({ ...formData, category: e.target.value })
                      }
                      className="ui-field w-full px-3 border border-line-neutral-200 focus:outline-none focus:ring-2 focus:ring-accent/40"
                    >
                      {CLIENT_CATEGORY_OPTIONS.map((category) => (
                        <option key={category} value={category}>
                          {category}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label
                      htmlFor="add-client-currency"
                      className="block mb-1.5 text-content-neutral-700 font-semibold"
                    >
                      Billing Currency{" "}
                      <span className="text-content-rose-500 font-bold">*</span>
                    </label>
                    <select
                      id="add-client-currency"
                      value={formData.currency}
                      onChange={(e) =>
                        setFormData({
                          ...formData,
                          currency: e.target.value as Currency,
                        })
                      }
                      className="ui-field w-full px-3 border border-line-neutral-200 focus:outline-none focus:ring-2 focus:ring-accent/40"
                    >
                      <option value="USD">USD ($ - US Dollar)</option>
                      <option value="EUR">EUR (€ - Euro)</option>
                      <option value="LKR">LKR (Rs. - Sri Lanka Rupee)</option>
                      <option value="GBP">GBP (£ - British Pound)</option>
                      <option value="CAD">CAD (CA$ - Canadian Dollar)</option>
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3.5">
                  <div>
                    <label className="block mb-1.5 text-content-neutral-700 font-semibold">
                      Contact Person
                    </label>
                    <input
                      type="text"
                      value={formData.contactPerson}
                      onChange={(e) =>
                        setFormData({
                          ...formData,
                          contactPerson: e.target.value,
                        })
                      }
                      placeholder="e.g. Sarah Jenkins"
                      className="ui-field w-full px-3 border border-line-neutral-200 focus:outline-none focus:ring-2 focus:ring-accent/40"
                    />
                  </div>

                  <div>
                    <label className="block mb-1.5 text-content-neutral-700 font-semibold">
                      Contact Role
                    </label>
                    <input
                      type="text"
                      value={formData.contactRole}
                      onChange={(e) =>
                        setFormData({
                          ...formData,
                          contactRole: e.target.value,
                        })
                      }
                      placeholder="e.g. Director / CEO"
                      className="ui-field w-full px-3 border border-line-neutral-200 focus:outline-none focus:ring-2 focus:ring-accent/40"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3.5">
                  <div>
                    <label
                      htmlFor="add-client-email"
                      className="block mb-1.5 text-content-neutral-700 font-semibold"
                    >
                      Email Address{" "}
                      <span className="text-content-rose-500 font-bold">*</span>
                    </label>
                    <input
                      type="email"
                      id="add-client-email"
                      name="email"
                      aria-invalid={Boolean(formErrors.email)}
                      aria-describedby={formErrors.email ? "add-client-email-error" : undefined}
                      required
                      value={formData.email}
                      onChange={(e) => {
                        const email = e.target.value;
                        setFormData({ ...formData, email });
                        if (formErrors.email && !validateClientEmail(email))
                          setFormErrors((previous) => ({ ...previous, email: "" }));
                      }}
                      placeholder="sarah@apexarch.com"
                      className="ui-field w-full px-3 py-2.5 rounded-xl border border-line-neutral-200 text-sm focus:outline-none focus:ring-2 focus:ring-accent/40 aria-invalid:border-line-rose-400! aria-invalid:bg-surface-rose-50/20!"
                    />
                    {formErrors.email && (
                      <span
                        id="add-client-email-error"
                        className="text-content-rose-600 text-[11px] mt-1 block"
                      >
                        {formErrors.email}
                      </span>
                    )}
                  </div>

                  <PhoneField
                    label="Phone number"
                    value={formData.phone}
                    onChange={(phone) =>
                      setFormData((previous) => ({ ...previous, phone }))
                    }
                  />
                </div>
                <div className="grid gap-3 sm:grid-cols-2">
                  <PhoneField
                    label="WhatsApp number"
                    value={formData.whatsappPhone}
                    onChange={(whatsappPhone) =>
                      setFormData((previous) => ({
                        ...previous,
                        whatsappPhone,
                      }))
                    }
                  />
                  <ImageUpload
                    label="Client photo"
                    value={formData.photoData}
                    onChange={(photoData) =>
                      setFormData((previous) => ({ ...previous, photoData }))
                    }
                  />
                  <label className="space-y-1 text-xs">
                    <span>Billing address</span>
                    <textarea
                      className="ui-field w-full"
                      rows={2}
                      maxLength={1000}
                      value={formData.billingAddress}
                      onChange={(event) =>
                        setFormData((previous) => ({
                          ...previous,
                          billingAddress: event.target.value,
                        }))
                      }
                    />
                  </label>
                  <label className="space-y-1 text-xs">
                    <span>Relationship notes</span>
                    <textarea
                      className="ui-field w-full"
                      rows={2}
                      maxLength={4000}
                      value={formData.relationshipNotes}
                      onChange={(event) =>
                        setFormData((previous) => ({
                          ...previous,
                          relationshipNotes: event.target.value,
                        }))
                      }
                    />
                  </label>
                </div>

                <div>
                  <label className="block mb-1.5 text-content-neutral-700 font-semibold">
                    Google Drive Folder Link
                  </label>
                  <input
                    type="url"
                    value={formData.driveUrl}
                    onChange={(e) =>
                      setFormData({ ...formData, driveUrl: e.target.value })
                    }
                    placeholder="https://drive.google.com/drive/folders/..."
                    className="ui-field w-full px-3 border border-line-neutral-200 focus:outline-none focus:ring-2 focus:ring-accent/40"
                  />
                </div>
              </div>
              <div className="app-dialog-footer">
                <Button
                  variant="secondary"
                  type="button"
                  onClick={() => closeAddClientModal()}
                >
                  Cancel
                </Button>
                <Button
                  variant="primary"
                  type="submit"
                  disabled={isSubmittingClient}
                >
                  {isSubmittingClient ? "Saving..." : "Save Client"}
                </Button>
              </div>
            </form>
          </Dialog>
        )}
      </MotionPresence>

      {/* Edit Client Modal */}
      <MotionPresence>
        {editingClient && (
          <Dialog onClose={() => setEditingClient(null)} width={620}>
            <div className="app-dialog-header">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-lg bg-accent-faint text-accent flex items-center justify-center">
                  <Building className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-base font-semibold text-content-neutral-900">
                    Edit Client Profile
                  </h3>
                  <p className="text-xs text-content-neutral-400">
                    Update relationship details and default delivery location
                  </p>
                </div>
              </div>
            </div>
            <form
              onSubmit={handleUpdateClient}
              noValidate
              className="app-dialog-form"
            >
              <div className="app-dialog-body">
                <div>
                  <label
                    htmlFor="edit-client-name"
                    className="block mb-1.5 text-content-neutral-700 font-semibold"
                  >
                    Client Name{" "}
                    <span className="text-content-rose-500 font-bold">*</span>
                  </label>
                  <input
                    type="text"
                    id="edit-client-name"
                    name="name"
                    aria-invalid={Boolean(editFormErrors.name)}
                    aria-describedby={editFormErrors.name ? "edit-client-name-error" : undefined}
                    required
                    value={editFormData.name}
                    onChange={(e) =>
                      setEditFormData({
                        ...editFormData,
                        name: e.target.value,
                      })
                    }
                    placeholder="e.g. Apex Architecture Ltd"
                    className={`ui-field w-full px-3 py-2.5 rounded-xl border text-sm focus:outline-none focus:ring-2 focus:ring-accent/40 ${
                      editFormErrors.name
                        ? "border-line-rose-400 bg-surface-rose-50/20"
                        : "border-line-neutral-200"
                    }`}
                  />
                  {editFormErrors.name && (
                    <span
                      id="edit-client-name-error"
                      className="text-content-rose-600 text-[11px] mt-1 block"
                    >
                      {editFormErrors.name}
                    </span>
                  )}
                </div>

                <div className="grid grid-cols-2 gap-3.5">
                  <div>
                    <label
                      htmlFor="edit-client-category"
                      className="block mb-1.5 text-content-neutral-700 font-semibold"
                    >
                      Category
                    </label>
                    <select
                      id="edit-client-category"
                      value={editFormData.category}
                      onChange={(e) =>
                        setEditFormData({
                          ...editFormData,
                          category: e.target.value,
                        })
                      }
                      className="ui-field w-full px-3 border border-line-neutral-200 focus:outline-none focus:ring-2 focus:ring-accent/40"
                    >
                      {!CLIENT_CATEGORY_OPTIONS.includes(
                        editFormData.category as (typeof CLIENT_CATEGORY_OPTIONS)[number],
                      ) &&
                        editFormData.category && (
                          <option value={editFormData.category}>
                            {editFormData.category}
                          </option>
                        )}
                      {CLIENT_CATEGORY_OPTIONS.map((category) => (
                        <option key={category} value={category}>
                          {category}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label
                      htmlFor="edit-client-currency"
                      className="block mb-1.5 text-content-neutral-700 font-semibold"
                    >
                      Billing Currency{" "}
                      <span className="text-content-rose-500 font-bold">*</span>
                    </label>
                    <select
                      id="edit-client-currency"
                      name="currency"
                      value={editFormData.currency}
                      onChange={(e) =>
                        setEditFormData({
                          ...editFormData,
                          currency: e.target.value as Currency,
                        })
                      }
                      className="ui-field w-full px-3 border border-line-neutral-200 focus:outline-none focus:ring-2 focus:ring-accent/40"
                    >
                      <option value="USD">USD ($ - US Dollar)</option>
                      <option value="EUR">EUR (€ - Euro)</option>
                      <option value="LKR">LKR (Rs. - Sri Lanka Rupee)</option>
                      <option value="GBP">GBP (£ - British Pound)</option>
                      <option value="CAD">CAD (CA$ - Canadian Dollar)</option>
                    </select>
                    <p className="text-[11px] text-content-neutral-400 mt-1">
                      Default currency for new invoices. Existing invoices keep
                      their issued currency.
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3.5">
                  <div>
                    <label className="block mb-1.5 text-content-neutral-700 font-semibold">
                      Contact Person
                    </label>
                    <input
                      type="text"
                      value={editFormData.contactPerson}
                      onChange={(e) =>
                        setEditFormData({
                          ...editFormData,
                          contactPerson: e.target.value,
                        })
                      }
                      placeholder="e.g. Sarah Jenkins"
                      className="ui-field w-full px-3 border border-line-neutral-200 focus:outline-none focus:ring-2 focus:ring-accent/40"
                    />
                  </div>

                  <div>
                    <label className="block mb-1.5 text-content-neutral-700 font-semibold">
                      Contact Role
                    </label>
                    <input
                      type="text"
                      value={editFormData.contactRole}
                      onChange={(e) =>
                        setEditFormData({
                          ...editFormData,
                          contactRole: e.target.value,
                        })
                      }
                      placeholder="e.g. Director / CEO"
                      className="ui-field w-full px-3 border border-line-neutral-200 focus:outline-none focus:ring-2 focus:ring-accent/40"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3.5">
                  <div>
                    <label
                      htmlFor="edit-client-email"
                      className="block mb-1.5 text-content-neutral-700 font-semibold"
                    >
                      Email Address{" "}
                      <span className="text-content-rose-500 font-bold">*</span>
                    </label>
                    <input
                      type="email"
                      id="edit-client-email"
                      name="email"
                      aria-invalid={Boolean(editFormErrors.email)}
                      aria-describedby={editFormErrors.email ? "edit-client-email-error" : undefined}
                      required
                      value={editFormData.email}
                      onChange={(e) => {
                        const email = e.target.value;
                        setEditFormData({ ...editFormData, email });
                        if (editFormErrors.email && !validateClientEmail(email))
                          setEditFormErrors((previous) => ({ ...previous, email: "" }));
                      }}
                      placeholder="sarah@apexarch.com"
                      className="ui-field w-full px-3 py-2.5 rounded-xl border border-line-neutral-200 text-sm focus:outline-none focus:ring-2 focus:ring-accent/40 aria-invalid:border-line-rose-400! aria-invalid:bg-surface-rose-50/20!"
                    />
                    {editFormErrors.email && (
                      <span
                        id="edit-client-email-error"
                        className="text-content-rose-600 text-[11px] mt-1 block"
                      >
                        {editFormErrors.email}
                      </span>
                    )}
                  </div>

                  <PhoneField
                    label="Phone number"
                    value={editFormData.phone}
                    onChange={(phone) =>
                      setEditFormData((previous) => ({ ...previous, phone }))
                    }
                  />
                </div>
                <div className="grid gap-3 sm:grid-cols-2">
                  <PhoneField
                    label="WhatsApp number"
                    value={editFormData.whatsappPhone}
                    onChange={(whatsappPhone) =>
                      setEditFormData((previous) => ({
                        ...previous,
                        whatsappPhone,
                      }))
                    }
                  />
                  <ImageUpload
                    label="Client photo"
                    value={editFormData.photoData}
                    onChange={(photoData) =>
                      setEditFormData((previous) => ({
                        ...previous,
                        photoData,
                      }))
                    }
                  />
                  <label className="space-y-1 text-xs">
                    <span>Billing address</span>
                    <textarea
                      className="ui-field w-full"
                      rows={2}
                      maxLength={1000}
                      value={editFormData.billingAddress}
                      onChange={(event) =>
                        setEditFormData((previous) => ({
                          ...previous,
                          billingAddress: event.target.value,
                        }))
                      }
                    />
                  </label>
                  <label className="space-y-1 text-xs">
                    <span>Relationship notes</span>
                    <textarea
                      className="ui-field w-full"
                      rows={2}
                      maxLength={4000}
                      value={editFormData.relationshipNotes}
                      onChange={(event) =>
                        setEditFormData((previous) => ({
                          ...previous,
                          relationshipNotes: event.target.value,
                        }))
                      }
                    />
                  </label>
                </div>

                <div>
                  <label className="block mb-1.5 text-content-neutral-700 font-semibold">
                    Default Delivery Location / Drive Folder Link
                  </label>
                  <input
                    type="url"
                    value={editFormData.driveUrl}
                    onChange={(e) =>
                      setEditFormData({
                        ...editFormData,
                        driveUrl: e.target.value,
                      })
                    }
                    placeholder="https://drive.google.com/drive/folders/..."
                    className="ui-field w-full px-3 border border-line-neutral-200 focus:outline-none focus:ring-2 focus:ring-accent/40"
                  />
                  <p className="text-[11px] text-content-neutral-400 mt-1">
                    Updates default delivery location for future invoices.
                    Existing invoices preserve their historical delivery link
                    and issued snapshot.
                  </p>
                </div>
              </div>
              <div className="app-dialog-footer">
                <Button
                  variant="secondary"
                  type="button"
                  onClick={() => setEditingClient(null)}
                >
                  Cancel
                </Button>
                <Button
                  variant="primary"
                  type="submit"
                  disabled={isSubmittingEdit}
                >
                  {isSubmittingEdit ? "Saving..." : "Update Client Profile"}
                </Button>
              </div>
            </form>
          </Dialog>
        )}
      </MotionPresence>

      {/* Client Ledger / Invoices Modal */}
      <MotionPresence>
        {selectedClientForHistory && (
          <Dialog onClose={() => setSelectedClientForHistory(null)} width={820}>
            <div className="app-dialog-header">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-full bg-surface border border-line-neutral-200 flex items-center justify-center font-bold text-accent">
                  {selectedClientForHistory.photoData ? (
                    <Image
                      unoptimized
                      src={selectedClientForHistory.photoData}
                      alt=""
                      width={40}
                      height={40}
                      className="size-10 rounded-full object-cover"
                    />
                  ) : (
                    selectedClientForHistory.name.charAt(0).toUpperCase()
                  )}
                </div>
                <div>
                  <h3 className="text-base font-semibold text-content-neutral-900">
                    {selectedClientForHistory.name}
                  </h3>
                  <p className="text-xs text-content-neutral-400">
                    Client Ledger & Transaction History
                  </p>
                </div>
              </div>
            </div>
            <div className="app-dialog-body">
              <div className="app-dialog-section p-6 space-y-5">
                {/* 3 Metric Cards */}
                <div className="grid grid-cols-3 gap-3 text-center">
                  <div className="p-3 bg-surface-neutral-50 rounded-xl border border-line-neutral-100">
                    <span className="text-[10px] text-content-neutral-400 font-bold uppercase tracking-wider block">
                      TOTAL BILLED
                    </span>
                    <span className="text-base font-bold text-content-neutral-900 mt-1 block">
                      {formatClientBalance(selectedClientForHistory, "billed")}
                    </span>
                  </div>
                  <div className="p-3 bg-surface-emerald-50/50 rounded-xl border border-line-emerald-100">
                    <span className="text-[10px] text-content-emerald-600 font-bold uppercase tracking-wider block">
                      TOTAL PAID
                    </span>
                    <span className="text-base font-bold text-content-emerald-700 mt-1 block">
                      {formatClientBalance(selectedClientForHistory, "paid")}
                    </span>
                  </div>
                  <div className="p-3 bg-surface-rose-50/50 rounded-xl border border-line-rose-100">
                    <span className="text-[10px] text-content-rose-600 font-bold uppercase tracking-wider block">
                      OUTSTANDING
                    </span>
                    <span className="text-base font-bold text-content-rose-700 mt-1 block font-mono">
                      {formatClientBalance(
                        selectedClientForHistory,
                        "outstanding",
                      )}
                    </span>
                  </div>
                </div>

                {/* Contact Information & Drive */}
                <div className="text-xs text-content-neutral-600 space-y-1 bg-surface-neutral-50/50 p-3.5 rounded-xl border border-line-neutral-100 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div>
                    <div>
                      <strong>Contact:</strong>{" "}
                      {selectedClientForHistory.contactPerson}
                      {selectedClientForHistory.contactRole
                        ? ` · ${selectedClientForHistory.contactRole}`
                        : ""}
                    </div>
                    <div>
                      <strong>Email:</strong> {selectedClientForHistory.email}
                    </div>
                  </div>
                  <div className="space-y-1">
                    <p>
                      <strong>Average payment time</strong>{" "}
                      {selectedClientForHistory.averagePaymentDays == null
                        ? "—"
                        : `${new Intl.NumberFormat("en", { maximumFractionDigits: 1 }).format(selectedClientForHistory.averagePaymentDays)} days`}
                    </p>
                    {selectedClientForHistory.phone && (
                      <p>
                        <strong>Phone</strong> {selectedClientForHistory.phone}
                      </p>
                    )}
                    {selectedClientForHistory.whatsappPhone && (
                      <p>
                        <strong>WhatsApp</strong>{" "}
                        {selectedClientForHistory.whatsappPhone}
                      </p>
                    )}
                    {selectedClientForHistory.billingAddress && (
                      <p className="whitespace-pre-line">
                        <strong>Billing address</strong>{" "}
                        {selectedClientForHistory.billingAddress}
                      </p>
                    )}
                    {selectedClientForHistory.relationshipNotes && (
                      <p className="whitespace-pre-line">
                        <strong>Relationship notes</strong>{" "}
                        {selectedClientForHistory.relationshipNotes}
                      </p>
                    )}
                  </div>
                  {selectedClientForHistory.driveUrl && (
                    <button
                      type="button"
                      onClick={(e) =>
                        openExternalLink(selectedClientForHistory.driveUrl, e)
                      }
                      className="inline-flex items-center gap-1.5 text-xs text-accent font-semibold hover:underline bg-transparent border-0 p-0 cursor-pointer"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                      <span>Drive Folder</span>
                    </button>
                  )}
                </div>

                {/* Invoices List Table */}
                <div>
                  <div className="flex flex-wrap items-center justify-between gap-2.5 mb-3">
                    <h4 className="text-xs font-semibold text-content-neutral-900 uppercase tracking-wider whitespace-nowrap">
                      Invoices & Payment Records
                    </h4>
                    <div className="flex flex-wrap items-center gap-2">
                      {isElectron && (
                        <Button
                          variant="secondary"
                          size="small"
                          disabled={exportingStatement}
                          onClick={() =>
                            void exportClientStatement(
                              selectedClientForHistory.id,
                            )
                          }
                        >
                          Export Statement PDF
                        </Button>
                      )}
                      <Button
                        variant="secondary"
                        size="small"
                        onClick={() => {
                          router.push(
                            `/invoices?new=1&client=${selectedClientForHistory.id}`,
                          );
                        }}
                      >
                        <Plus className="w-3 h-3" />
                        <span>New Invoice</span>
                      </Button>
                      <Button
                        variant="secondary"
                        size="small"
                        onClick={() => {
                          router.push(
                            `/invoices?client=${selectedClientForHistory.id}`,
                          );
                        }}
                      >
                        <span>View all</span>
                        <ArrowRight className="w-3 h-3" />
                      </Button>
                    </div>
                  </div>

                  <div className="border border-line-neutral-200 rounded-xl overflow-hidden max-h-56 overflow-y-auto">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-surface-neutral-50 border-b border-line-neutral-200 text-content-neutral-600 sticky top-0">
                        <tr>
                          <th className="py-2.5 px-4 font-semibold">
                            Invoice Code
                          </th>
                          <th className="py-2.5 px-4 font-semibold">
                            Issue Date
                          </th>
                          <th className="py-2.5 px-4 font-semibold">Amount</th>
                          <th className="py-2.5 px-4 font-semibold">Status</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-line-neutral-100">
                        {clientLedgerInvoices.length > 0 ? (
                          clientLedgerInvoices.map((inv) => (
                            <tr
                              key={inv.id}
                              onClick={() =>
                                router.push(`/invoices?invoice=${inv.id}`)
                              }
                              className="hover:bg-surface-purple-50/40 transition-colors cursor-pointer"
                            >
                              <td className="py-3 px-4 font-mono font-medium text-content-neutral-900">
                                {inv.code}
                              </td>
                              <td className="py-3 px-4 text-content-neutral-500">
                                {formatDateDisplay(inv.issueDate)}
                              </td>
                              <td className="py-3 px-4 font-semibold text-content-neutral-900">
                                {formatCents(inv.amountCents, inv.currency)}
                              </td>
                              <td className="py-3 px-4">
                                <span
                                  className={`ui-status-pill ${
                                    inv.status === "PAID"
                                      ? "ui-status-pill--emerald"
                                      : inv.status === "OVERDUE"
                                        ? "ui-status-pill--rose"
                                        : inv.status === "ADVANCE_PAID"
                                          ? "ui-status-pill--amber"
                                          : inv.status === "DRAFT"
                                            ? "ui-status-pill--neutral"
                                            : "ui-status-pill--blue"
                                  }`}
                                >
                                  {inv.status.replace("_", " ")}
                                </span>
                              </td>
                            </tr>
                          ))
                        ) : (
                          <tr>
                            <td
                              colSpan={4}
                              className="py-6 text-center text-content-neutral-400"
                            >
                              No invoices generated for this client yet.
                            </td>
                          </tr>
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            </div>
            <div className="app-dialog-footer">
              <Button
                variant="primary"
                onClick={() => setSelectedClientForHistory(null)}
              >
                Close Ledger
              </Button>
            </div>
          </Dialog>
        )}
      </MotionPresence>

      {/* Instant Quick Bill Modal */}
      <MotionPresence>
        {selectedClientForBill && (
          <Dialog onClose={() => setSelectedClientForBill(null)} width={620}>
            <div className="app-dialog-header">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-lg bg-accent-soft text-accent flex items-center justify-center">
                  <Zap variant="solid" className="w-4 h-4 text-accent" />
                </div>
                <div>
                  <h3 className="text-base font-semibold text-content-neutral-900">
                    Instant Quick Bill
                  </h3>
                  <p className="text-xs text-content-neutral-400">
                    Issuing to: {selectedClientForBill.name}
                  </p>
                </div>
              </div>
            </div>
            <div className="app-dialog-body">
              <div className="app-dialog-section p-6 space-y-4 text-xs font-medium text-content-neutral-700">
                <div>
                  <label className="block mb-1.5 text-content-neutral-700 font-semibold">
                    Service Deliverable Title
                  </label>
                  <input
                    type="text"
                    value={quickBillTitle}
                    onChange={(e) => setQuickBillTitle(e.target.value)}
                    className="ui-field w-full px-3 border border-line-neutral-200 focus:outline-none focus:ring-2 focus:ring-accent/40"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3.5">
                  <div>
                    <label className="block mb-1.5 text-content-neutral-700 font-semibold">
                      Amount ({selectedClientForBill.currency})
                    </label>
                    <input
                      type="number"
                      step="any"
                      min="0"
                      value={quickBillAmount}
                      onChange={(e) => setQuickBillAmount(e.target.value)}
                      className="ui-field w-full px-3 border border-line-neutral-200 focus:outline-none focus:ring-2 focus:ring-accent/40"
                    />
                  </div>

                  <div>
                    <label className="block mb-1.5 text-content-neutral-700 font-semibold">
                      Payment Terms
                    </label>
                    <input
                      type="text"
                      readOnly
                      value="Net 7 Days (Default)"
                      className="ui-field w-full px-3 border border-line-neutral-200 text-content-neutral-600"
                    />
                  </div>
                </div>

                <div className="p-3.5 bg-surface-purple-50/60 rounded-xl border border-line-purple-100 flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <input
                      type="checkbox"
                      id="deposit"
                      defaultChecked
                      className="w-4 h-4 text-accent rounded-sm focus:ring-accent"
                    />
                    <label
                      htmlFor="deposit"
                      className="text-xs font-medium text-content-neutral-700"
                    >
                      Require 50% Upfront Deposit
                    </label>
                  </div>
                  <span className="text-xs font-semibold text-accent">
                    Deposit: {getCurrencySymbol(selectedClientForBill.currency)}
                    {((parseFloat(quickBillAmount) || 0) * 0.5).toFixed(2)}
                  </span>
                </div>

                <div className="pt-4 flex items-center justify-end gap-3 border-t border-line-neutral-100">
                  <Button
                    variant="ghost"
                    type="button"
                    onClick={() => setSelectedClientForBill(null)}
                  >
                    Cancel
                  </Button>
                  <Button
                    variant="primary"
                    type="button"
                    disabled={isSubmittingQuickBill}
                    onClick={handleQuickBillSubmit}
                  >
                    {isSubmittingQuickBill
                      ? "Creating..."
                      : "Generate & Save Invoice"}
                  </Button>
                </div>
              </div>
            </div>
          </Dialog>
        )}
      </MotionPresence>

      <MotionPresence>
        {showTrash && (
          <ClientTrash
            onClose={() => setShowTrash(false)}
            onChanged={refresh}
          />
        )}
        {clientToDelete && (
          <Dialog
            onClose={() => {
              if (!isDeletingClient) setClientToDelete(null);
            }}
            width={460}
            compact
          >
            <div className="app-dialog-body app-dialog-confirmation">
              <h3 className="text-base font-semibold text-content-neutral-900">
                Move &ldquo;{clientToDelete.name}&rdquo; to Trash?
              </h3>
              <p className="text-sm text-content-neutral-600 mt-2">
                {clientToDelete.invoicesCount > 0
                  ? `This client has ${clientToDelete.invoicesCount} linked ${clientToDelete.invoicesCount === 1 ? "invoice" : "invoices"}. Moving them to Trash hides them from your directory while keeping all existing invoice details unchanged. You can restore or permanently delete them from Client Trash at any time.`
                  : "This moves the client to Client Trash. You can restore them or permanently delete them at any time."}
              </p>
            </div>
            <div className="app-dialog-footer">
              <Button
                variant="secondary"
                disabled={isDeletingClient}
                onClick={() => setClientToDelete(null)}
              >
                Cancel
              </Button>
              <Button
                variant="danger"
                disabled={isDeletingClient}
                onClick={() => void confirmDeleteClient()}
              >
                {isDeletingClient ? "Moving..." : "Move to Trash"}
              </Button>
            </div>
          </Dialog>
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
