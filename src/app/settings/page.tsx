"use client";
import { hasActiveModal } from "@/lib/overlay-focus";
import { DEFAULT_INVOICE_DUE_DAYS } from "@/lib/invoice-terms";
import { localDateKey } from "@/lib/visual-metrics";
import { AppearanceFields, FinancialDigestSettings } from "@/components/settings/WorkspaceAppearance";
import type { WorkspaceProfileDraft } from "@/components/settings/WorkspaceProfileFields";
import { ProfileSettingsTab } from "@/components/settings/ProfileSettingsTab";
import { InvoiceSettingsTab } from "@/components/settings/InvoiceSettingsTab";
import { BackupDataTab } from "@/components/settings/BackupDataTab";
import { PROFILE_ACCENT_STYLES } from "@/components/profiles/ProfileAvatarTile";
import type { AccentPreference } from "@/lib/theme";

import { useWorkspaceCommand } from "@/lib/use-workspace-command";
import { INVOICE_TEMPLATE_OPTIONS } from "@/lib/options";
import { MAX_BACKUP_BYTES } from "@/lib/backup-limits";
import { formatShortcut, useIsMac } from "@/lib/platform-shortcuts";
import { formatDisplayVersion } from "@/lib/version";

import {
  ResetWorkspaceModal,
  RestoreBackupModal,
} from "@/components/settings/RestoreAndResetModals";
import { Button, PageHeader } from "@/components/ui/Workspace";

import React, {
  useState,
  useEffect,
  useEffectEvent,
  useMemo,
  useRef,
  Suspense,
} from "react";
import { useReducedMotion } from "motion/react";
import { MotionPresence } from "@/components/ui/MotionSurface";
import { m } from "motion/react";
import { SPRING_NAV_GLIDE } from "@/lib/motion";
import {
  User,
  Receipt,
  Database,
  Palette,
  Check,
  Save,
  Sun,
  Moon,
  Monitor,
  Sparkles,
  RefreshCw,
  ArrowUpCircle,
} from "@/components/icons";
import { useAppUpdates } from "@/context/UpdateContext";
import { useToast } from "@/context/ToastContext";
import { useSettings, useDesktop } from "@/lib/data/DataProvider";
import {
  APPLICATION_RESET_CONFIRMATION,
  type AppSettings,
  type UpdateSettingsInput,
  type ExportDataPayload,
} from "@/types/settings";
import { useTheme } from "@/context/ThemeContext";
import { useProfiles } from "@/context/ProfileContext";
import { useSearchParams } from "next/navigation";
import type {
  Currency,
  InvoiceTemplateId,
  InvoiceWithClient,
} from "@/types/billing";
import dynamic from "next/dynamic";
import { profileStorageKey } from "@/lib/profile-scope";

const InvoiceDocumentSheet = dynamic(
  () => import("@/components/invoices/InvoiceDocumentSheet"),
  { ssr: false },
);
const AiSettingsPanel = dynamic(
  () =>
    import("@/components/settings/AiSettingsPanel").then(
      (m) => m.AiSettingsPanel,
    ),
  { ssr: false },
);

type SettingsTab = "profile" | "invoices" | "ai" | "data" | "appearance";

type ResetScope = "profile" | "application";

const RESET_CONFIRMATION = {
  profile: "DELETE PROFILE RECORDS",
  application: APPLICATION_RESET_CONFIRMATION,
};

function settingsDraft(settings: AppSettings | null): UpdateSettingsInput {
  return {
    businessName: settings?.businessName ?? "",
    professionalTitle: settings?.professionalTitle ?? "",
    email: settings?.email ?? "",
    phone: settings?.phone ?? "",
    website: settings?.website ?? "",
    taxId: settings?.taxId ?? "",
    address: settings?.address ?? "",
    paymentDetails: settings?.paymentDetails ?? "",
    defaultCurrency: settings?.defaultCurrency ?? "USD",
    invoicePrefix: settings?.invoicePrefix ?? "INV-",
    nextInvoiceSeq: settings?.nextInvoiceSeq ?? 1,
    defaultDueDays: settings?.defaultDueDays ?? DEFAULT_INVOICE_DUE_DAYS,
    defaultTaxRate: settings?.defaultTaxRate ?? 0,
    defaultNotes: settings?.defaultNotes ?? "",
    defaultInvoiceTemplate: settings?.defaultInvoiceTemplate ?? "geometric-teal",
    dateFormat: settings?.dateFormat ?? "YYYY-MM-DD",
    currencyDisplay: settings?.currencyDisplay ?? "symbol",
    pdfExportDirectory: settings?.pdfExportDirectory || null,
    defaultDeliveryUrl: settings?.defaultDeliveryUrl || null,
    signatureData: settings?.signatureData ?? null,
    typeface: settings?.typeface ?? null,
    layoutDensity: settings?.layoutDensity ?? null,
    notificationPlacement: settings?.notificationPlacement ?? null,
  };
}

function changedSettings(draft: UpdateSettingsInput, saved: AppSettings | null) {
  const baseline = settingsDraft(saved);
  return Object.fromEntries(
    (Object.keys(baseline) as Array<keyof UpdateSettingsInput>)
      .filter((key) => draft[key] !== baseline[key])
      .map((key) => [key, draft[key]]),
  ) as UpdateSettingsInput;
}

function SettingsContent() {
  const reducedMotion = useReducedMotion();
  const searchParams = useSearchParams();
  const requestedTab = searchParams.get("tab");
  const initialTab: SettingsTab = [
    "profile",
    "invoices",
    "ai",
    "data",
    "appearance",
  ].includes(requestedTab || "")
    ? (requestedTab as SettingsTab)
    : "profile";
  const { workflow, isElectron } = useDesktop();
  const {
    status: updateStatus,
    openUpdateDialog,
    checkForUpdates,
  } = useAppUpdates();
  const didPassiveUpdateCheckRef = useRef(false);
  useEffect(() => {
    if (didPassiveUpdateCheckRef.current) return;
    if (!isElectron) return;
    if (updateStatus.state !== "idle" || updateStatus.lastCheckedAt) return;
    didPassiveUpdateCheckRef.current = true;
    void checkForUpdates();
  }, [
    isElectron,
    updateStatus.state,
    updateStatus.lastCheckedAt,
    checkForUpdates,
  ]);
  const isMac = useIsMac();
  const { preference, setPreference, accent, setAccent, ready } = useTheme();
  const { activeProfile, updateProfile, refreshProfiles } = useProfiles();
  const {
    settings,
    error: dataError,
    isLoading,
    updateSettings,
    getDbPath,
    revealDbFile,
    backupStatus,
    importData,
    resetData,
    refresh: refreshWorkspace,
  } = useSettings();

  const [activeTab, setActiveTab] = useState<SettingsTab>(initialTab);
  useWorkspaceCommand("section", (section) => {
    if (!["profile", "invoices", "ai", "data", "appearance"].includes(section))
      return false;
    setActiveTab(section as SettingsTab);
    return true;
  });
  const [previousRequestedTab, setPreviousRequestedTab] =
    useState(requestedTab);
  if (previousRequestedTab !== requestedTab) {
    setPreviousRequestedTab(requestedTab);
    setActiveTab(initialTab);
  }
  const [dbPath, setDbPath] = useState<string>("");
  const [copiedPath, setCopiedPath] = useState<boolean>(false);
  const [isSaving, setIsSaving] = useState<boolean>(false);
  const { showToast: pushToast } = useToast();

  const formRef = useRef<HTMLFormElement>(null);
  const [formState, setFormState] = useState(() => settingsDraft(settings));
  const [profileDraft, setProfileDraft] = useState<WorkspaceProfileDraft>({});

  const [formErrors, setFormErrors] = useState<Record<string, string>>({});

  // Modals
  const [isImportModalOpen, setIsImportModalOpen] = useState(false);
  const [isDraggingBackup, setIsDraggingBackup] = useState(false);
  const [importFile, setImportFile] = useState<File | null>(null);
  const [parsedImport, setParsedImport] = useState<ExportDataPayload | null>(
    null,
  );
  const [selectedDiskBackup, setSelectedDiskBackup] = useState<{
    token: string;
    fileName: string;
    importedClients: number;
    importedInvoices: number;
    receiptsCount: number;
  } | null>(null);
  const [importError, setImportError] = useState<string | null>(null);
  const [isImporting, setIsImporting] = useState(false);
  const [isValidatingImport, setIsValidatingImport] = useState(false);
  const importReadVersion = useRef(0);
  const [importMode, setImportMode] = useState<"replace" | "merge">("replace");

  const [resetScope, setResetScope] = useState<ResetScope | null>(null);
  const [resetError, setResetError] = useState("");
  const [resetConfirmation, setResetConfirmation] = useState("");
  const [isResetting, setIsResetting] = useState(false);
  const [previewTemplateId, setPreviewTemplateId] =
    useState<InvoiceTemplateId | null>(null);

  const [previousSettings, setPreviousSettings] = useState(settings);
  if (previousSettings !== settings) {
    setPreviousSettings(settings);
    setFormState({
      ...settingsDraft(settings),
      ...changedSettings(formState, previousSettings),
    });
  }

  // Load live DB path (re-evaluate when active profile changes)
  useEffect(() => {
    getDbPath()
      .then(setDbPath)
      .catch(() => setDbPath("Local database file"));
  }, [getDbPath, activeProfile.id]);

  const settingsPatch = changedSettings(formState, settings);
  const profilePatch = Object.fromEntries(
    (Object.keys(profileDraft) as Array<keyof WorkspaceProfileDraft>)
      .filter((key) => profileDraft[key] !== (activeProfile[key] ?? null))
      .map((key) => [key, profileDraft[key]]),
  ) as WorkspaceProfileDraft;
  const isDirty =
    Object.keys(settingsPatch).length > 0 || Object.keys(profilePatch).length > 0;

  const showToast = (
    message: string,
    type: "success" | "error" = "success",
  ) => {
    pushToast(message, { type, durationMs: 3200 });
  };

  const handleCopyPath = () => {
    if (!dbPath) return;
    navigator.clipboard.writeText(dbPath);
    setCopiedPath(true);
    setTimeout(() => setCopiedPath(false), 2000);
    showToast("File path copied to clipboard", "success");
  };

  const handleSave = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!isDirty || isSaving) return;
    setFormErrors({});

    // Validate email if provided
    if (formState.email && formState.email.trim() !== "") {
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(formState.email.trim())) {
        setFormErrors({ email: "Please enter a valid email address." });
        showToast("Please enter a valid email address.", "error");
        return;
      }
    }

    setIsSaving(true);
    try {
      if (Object.keys(profilePatch).length > 0) {
        await updateProfile(activeProfile.id, profilePatch);
        setProfileDraft({});
      }
      if (Object.keys(settingsPatch).length > 0) {
        const saved = await updateSettings(settingsPatch);
        setFormState(settingsDraft(saved));
        await refreshProfiles();
      }
      if (typeof window !== "undefined") {
        localStorage.setItem(
          profileStorageKey("billflow_invoice_template"),
          formState.defaultInvoiceTemplate || "geometric-teal",
        );
      }
      showToast("Profile and settings saved.", "success");
    } catch (err: unknown) {
      const msg =
        err instanceof Error ? err.message : "Failed to save settings.";
      showToast(msg, "error");
    } finally {
      setIsSaving(false);
    }
  };

  const handleSelectInvoiceTemplate = async (templateId: InvoiceTemplateId) => {
    setFormState((prev) => ({
      ...prev,
      defaultInvoiceTemplate: templateId,
    }));
    if (typeof window !== "undefined") {
      localStorage.setItem(
        profileStorageKey("billflow_invoice_template"),
        templateId,
      );
    }
    try {
      await updateSettings({ defaultInvoiceTemplate: templateId });
      const label =
        INVOICE_TEMPLATE_OPTIONS.find((t) => t.id === templateId)?.name ||
        templateId;
      showToast(`Default invoice template set to ${label}.`, "success");
    } catch {
      // Keep draft selection in formState so user can save manually
    }
  };

  const saveFromShortcut = useEffectEvent(() => {
    if (isDirty && !isSaving && !resetScope) formRef.current?.requestSubmit();
  });

  // Keyboard shortcut Cmd+S / Ctrl+S
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.defaultPrevented || hasActiveModal()) return;
      if ((e.metaKey || e.ctrlKey) && e.key === "s") {
        e.preventDefault();
        saveFromShortcut();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, []);

  const [savingBackup, setSavingBackup] = useState(false);
  const handleExportJson = async () => {
    setSavingBackup(true);
    try {
      const result = await window.billflow?.settings.saveBackup();
      if (result?.success)
        showToast("Backup saved to your computer.", "success");
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Failed to export data.";
      showToast(msg, "error");
    } finally {
      setSavingBackup(false);
    }
  };

  const exportWorkspaceCsv = async () => {
    try {
      const result = await window.billflow?.settings.exportCsv();
      if (result?.success) showToast("Workspace CSV saved.");
    } catch (error) {
      showToast(
        error instanceof Error
          ? error.message
          : "Could not export the workspace CSV.",
        "error",
      );
    }
  };
  const runVersionedBackupTask = async (
    task: (isCurrent: () => boolean) => Promise<void>,
    onError?: () => void,
  ) => {
    const version = ++importReadVersion.current;
    const isCurrent = () => version === importReadVersion.current;
    setIsValidatingImport(true);
    setImportError(null);
    try {
      await task(isCurrent);
    } catch (error) {
      if (!isCurrent()) return;
      onError?.();
      setImportError(
        error instanceof Error ? error.message : "Backup validation failed.",
      );
    } finally {
      if (isCurrent()) setIsValidatingImport(false);
    }
  };

  const handleImportMode = async (mode: "replace" | "merge") => {
    setImportMode(mode);
    if (selectedDiskBackup && window.billflow?.settings?.preflightBackupFile) {
      await runVersionedBackupTask(async (isCurrent) => {
        const preview = await window.billflow!.settings.preflightBackupFile!(
          selectedDiskBackup.token,
          mode,
        );
        if (!isCurrent()) return;
        setSelectedDiskBackup((prev) =>
          prev
            ? {
                ...prev,
                importedClients: preview.importedClients,
                importedInvoices: preview.importedInvoices,
              }
            : prev,
        );
      });
      return;
    }
    if (!parsedImport) return;
    await runVersionedBackupTask(async () => {
      await window.billflow?.settings.preflight?.(parsedImport, mode);
    });
  };

  const selectDiskBackup = async (
    loader: () => Promise<
      | { canceled: true }
      | {
          canceled?: false;
          token: string;
          fileName: string;
          importedClients: number;
          importedInvoices: number;
          receiptsCount: number;
        }
    >,
  ) => {
    await runVersionedBackupTask(
      async (isCurrent) => {
        const result = await loader();
        if (!isCurrent() || result.canceled) return;
        setImportFile(null);
        setParsedImport(null);
        setSelectedDiskBackup({
          token: result.token,
          fileName: result.fileName,
          importedClients: result.importedClients,
          importedInvoices: result.importedInvoices,
          receiptsCount: result.receiptsCount,
        });
      },
      () => setSelectedDiskBackup(null),
    );
  };

  const handleChooseDiskBackup = async () => {
    if (!window.billflow?.settings?.chooseBackupFile) return;
    await selectDiskBackup(() =>
      window.billflow!.settings.chooseBackupFile!(importMode),
    );
  };

  const handleDropDiskBackup = async (e: React.DragEvent) => {
    e.preventDefault();
    setIsDraggingBackup(false);
    const file = e.dataTransfer.files?.[0];
    if (!file || !/[.](json|billflowbak)$/i.test(file.name)) {
      setImportError("Drop a complete BillFlow backup file.");
      return;
    }
    if (!window.billflow?.settings?.stageBackupFile) {
      setImportError("Backup staging is unavailable in this environment.");
      return;
    }
    await selectDiskBackup(() =>
      window.billflow!.settings.stageBackupFile!(file, importMode),
    );
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const version = ++importReadVersion.current;

    setSelectedDiskBackup(null);
    setParsedImport(null);
    if (file.size > MAX_BACKUP_BYTES) {
      setImportError("Backup must be smaller than 150 MB.");
      return;
    }
    setImportFile(file);
    setImportError(null);

    const reader = new FileReader();
    reader.onload = async (event) => {
      try {
        const parsed = JSON.parse(event.target?.result as string);
        if (!parsed || typeof parsed !== "object") {
          throw new Error("Invalid backup file format.");
        }
        if (
          parsed.version !== "2" ||
          !parsed.records ||
          !Array.isArray(parsed.files)
        )
          throw new Error("Choose a complete version 2 workflow backup.");
        if (!Array.isArray(parsed.clients) || !Array.isArray(parsed.invoices)) {
          throw new Error("Backup file does not contain clients or invoices.");
        }
        await window.billflow?.settings.preflight?.(
          parsed as ExportDataPayload,
          importMode,
        );
        if (version !== importReadVersion.current) return;
        setParsedImport(parsed as ExportDataPayload);
      } catch (err: unknown) {
        if (version !== importReadVersion.current) return;
        setImportError(
          err instanceof Error ? err.message : "Failed to read backup file.",
        );
        setParsedImport(null);
      }
    };
    reader.readAsText(file);
  };

  const handleConfirmImport = async () => {
    const useDisk = Boolean(
      selectedDiskBackup && window.billflow?.settings?.importBackupFile,
    );
    if (!useDisk && !parsedImport) return;
    setIsImporting(true);
    try {
      const res = useDisk
        ? await window.billflow!.settings.importBackupFile!(
            selectedDiskBackup!.token,
            importMode,
          )
        : await importData(parsedImport!, importMode);
      if (useDisk) await refreshWorkspace();
      showToast(
        `${importMode === "merge" ? "Merged" : "Restored"} ${res.importedClients} clients and ${res.importedInvoices} invoices.`,
        "success",
      );
      setIsImportModalOpen(false);
      setSelectedDiskBackup(null);
      setImportFile(null);
      setParsedImport(null);
    } catch (err: unknown) {
      const msg =
        err instanceof Error ? err.message : "Could not import the backup.";
      setImportError(msg);
      showToast(msg, "error");
    } finally {
      setIsImporting(false);
    }
  };

  const openResetDialog = (scope: ResetScope) => {
    setResetConfirmation("");
    setResetError("");
    setResetScope(scope);
  };

  const handleConfirmReset = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!resetScope || isResetting || resetConfirmation !== RESET_CONFIRMATION[resetScope]) return;

    setResetError("");
    setIsResetting(true);
    try {
      if (resetScope === "application") {
        if (!window.billflow?.settings.resetApplication) {
          throw new Error("Application reset requires the desktop app.");
        }
        await window.billflow.settings.resetApplication(resetConfirmation);
        return;
      }
      await resetData();
      showToast("Records and managed receipts cleared for this profile.");
      setResetScope(null);
    } catch (err: unknown) {
      setResetError(
        err instanceof Error ? err.message : "Could not clear BillFlow data.",
      );
    }
    setIsResetting(false);
  };

  // Preview generated invoice code
  const previewInvoiceCode = useMemo(() => {
    const year = new Date().getFullYear();
    const prefix = formState.invoicePrefix || "INV-";
    const activePrefix = prefix.includes("{YYYY}")
      ? prefix.replace("{YYYY}", String(year))
      : prefix.endsWith("-")
        ? `${prefix}${year}-`
        : `${prefix}-${year}-`;
    const seq = formState.nextInvoiceSeq || 1;
    return `${activePrefix}${String(seq).padStart(3, "0")}`;
  }, [formState.invoicePrefix, formState.nextInvoiceSeq]);

  const samplePreviewInvoice = useMemo<InvoiceWithClient>(() => {
    const currency = (formState.defaultCurrency || "USD") as Currency;
    const items = [
      {
        id: "sample-item-1",
        invoiceId: "sample-preview",
        description: "Full-Stack Feature Architecture & Implementation",
        quantity: 1,
        unitPriceCents: 180000,
        position: 0,
      },
      {
        id: "sample-item-2",
        invoiceId: "sample-preview",
        description: "API Integration & Automated Test Suite",
        quantity: 1,
        unitPriceCents: 60000,
        position: 1,
      },
    ];
    const subtotalCents = 240000;
    const taxRate = formState.defaultTaxRate ?? 0;
    const taxCents = Math.round((subtotalCents * taxRate) / 100);
    const amountCents = subtotalCents + taxCents;
    const dueDays = formState.defaultDueDays ?? DEFAULT_INVOICE_DUE_DAYS;
    const today = new Date();
    const due = new Date(today);
    due.setDate(due.getDate() + dueDays);
    const dueDate = localDateKey(due);

    return {
      id: "sample-preview",
      clientId: "sample-client",
      clientName: "Ceylon Heritage Teas (Pvt) Ltd",
      clientEmail: "accounts@ceylonheritage.lk",
      code: previewInvoiceCode,
      currency,
      amountCents,
      taxCents,
      discountCents: 0,
      advanceCents: Math.round(amountCents * 0.5),
      paidCents: 0,
      status: "UNPAID",
      issueDate: localDateKey(today),
      dueDate,
      notes:
        formState.defaultNotes ||
        "Payment is due within the agreed timeframe. Thank you for working together.",
      businessSnapshot: JSON.stringify({
        businessName: formState.businessName || "Your business",
        professionalTitle:
          formState.professionalTitle || "SOFTWARE FREELANCING & CONSULTING",
        email: formState.email || "",
        phone: formState.phone || "",
        website: formState.website || "",
        taxId: formState.taxId || "",
        address: formState.address || "",
        paymentDetails: formState.paymentDetails || "",
      }),
      items,
      payments: [],
      createdAt: today.toISOString(),
      updatedAt: today.toISOString(),
    };
  }, [
    formState.defaultCurrency,
    formState.defaultTaxRate,
    formState.defaultDueDays,
    formState.defaultNotes,
    formState.businessName,
    formState.professionalTitle,
    formState.email,
    formState.phone,
    formState.website,
    formState.taxId,
    formState.address,
    formState.paymentDetails,
    previewInvoiceCode,
  ]);

  // Initial letter for the avatar
  return (
    <div className="workspace-page settings-page motion-page max-w-none">
      {dataError && (
        <p role="alert" className="ui-card p-4 text-content-rose-700">
          {dataError}
        </p>
      )}

      <div className="settings-layout">
        <aside className="settings-sidebar">
          <PageHeader title="Settings" />
          <p className="settings-nav-label">YOUR WORKSPACE</p>
          <nav aria-label="Settings section">
            {(
              [
                {
                  id: "profile",
                  title: "Business profile",
                  detail: "Workspace, contact & payment",
                  icon: User,
                },
                {
                  id: "invoices",
                  title: "Invoice preferences",
                  detail: "Defaults, numbering & PDFs",
                  icon: Receipt,
                },
                {
                  id: "ai",
                  title: "AI & Capture",
                  detail: "Local OCR & model level",
                  icon: Sparkles,
                },
                {
                  id: "appearance",
                  title: "Appearance",
                  detail: "Theme & interface",
                  icon: Palette,
                },
                {
                  id: "data",
                  title: "Backup & data",
                  detail: "Storage, backups & reset",
                  icon: Database,
                },
              ] as const
            ).map(({ id, title, detail, icon: Icon }) => {
              const isActive = activeTab === id;
              return (
                <button
                  key={id}
                  type="button"
                  aria-current={isActive ? "page" : undefined}
                  onClick={() => {
                    setActiveTab(id);
                    document.querySelector("main.workspace-scroll")?.scrollTo({
                      top: 0,
                      behavior: window.matchMedia(
                        "(prefers-reduced-motion: reduce)",
                      ).matches
                        ? "instant"
                        : "smooth",
                    });
                  }}
                >
                  {isActive && (
                    <m.span
                      layoutId="settings-nav-active-pill"
                      transition={SPRING_NAV_GLIDE}
                      className="settings-nav-active-pill"
                    />
                  )}
                  <span className="settings-nav-icon relative z-10">
                    <Icon size={19} />
                  </span>
                  <span className="relative z-10">
                    <strong>{title}</strong>
                    <small>{detail}</small>
                  </span>
                </button>
              );
            })}
          </nav>
          <div className="settings-local-note">
            <Database size={16} />
            <span>
              {isElectron ? "Stored on this device" : "Browser preview"}
              <small>
                {isElectron
                  ? "Your work stays with you."
                  : "Desktop storage is available in the app."}
              </small>
            </span>
          </div>

          <button
            type="button"
            onClick={() => openUpdateDialog(true)}
            className="settings-version-btn"
            title="Check for BillFlow updates"
          >
            <span className="settings-version-meta">
              <strong>
                BillFlow v{formatDisplayVersion(updateStatus.currentVersion)}
              </strong>
              <small
                className={
                  updateStatus.state === "update-available" ||
                  updateStatus.state === "downloaded"
                    ? "!text-accent font-medium"
                    : undefined
                }
              >
                {updateStatus.state === "checking"
                  ? "Checking for updates…"
                  : updateStatus.state === "downloading"
                    ? `Downloading (${updateStatus.downloadProgress}%)…`
                    : updateStatus.state === "downloaded"
                      ? `v${formatDisplayVersion(updateStatus.latestVersion ?? updateStatus.currentVersion)} ready to install`
                      : updateStatus.state === "update-available"
                        ? `Update v${formatDisplayVersion(updateStatus.latestVersion ?? updateStatus.currentVersion)} available`
                        : `${updateStatus.channel === "dev" ? "Dev channel" : "Stable channel"} · Check for updates`}
              </small>
            </span>
            {updateStatus.state === "update-available" ||
            updateStatus.state === "downloaded" ? (
              <ArrowUpCircle className="w-4 h-4 text-accent shrink-0" />
            ) : (
              <RefreshCw
                className={`w-3.5 h-3.5 shrink-0 ${
                  updateStatus.state === "checking" ? "animate-spin text-accent" : ""
                }`}
              />
            )}
          </button>
        </aside>
        {/* Main Content Area */}
        <div className="workspace-form settings-content w-full max-w-none">
          <div key={activeTab} className="settings-section-heading">
            <h2>
              {activeTab === "profile"
                ? "Business profile"
                : activeTab === "invoices"
                  ? "Invoice preferences"
                  : activeTab === "ai"
                    ? "AI & Smart Capture"
                    : activeTab === "appearance"
                      ? "Appearance"
                      : "Backup & data"}
            </h2>
            <p>
              {activeTab === "profile"
                ? "Manage the active workspace and the business details shown on invoices."
                : activeTab === "invoices"
                  ? "Set up the starting point for your next invoice."
                  : activeTab === "ai"
                    ? "Choose between built-in offline AI, the fast Enhanced neural pack, or optional local Ollama."
                    : activeTab === "appearance"
                      ? "Customize how BillFlow looks and feels."
                      : "Manage your local storage, backups, and reset options."}
            </p>
          </div>
          <form ref={formRef} onSubmit={handleSave} className="settings-section space-y-6">
          {activeTab === "ai" ? (
            <AiSettingsPanel onNotify={showToast} />
          ) : activeTab === "appearance" ? (
            <div className="settings-section space-y-6">
              <AppearanceFields
                value={formState}
                onChange={(patch) =>
                  setFormState((previous) => ({ ...previous, ...patch }))
                }
              />
              <section
                className="ui-card p-5 flex flex-wrap items-center justify-between gap-4"
                aria-labelledby="appearance-heading"
              >
                <div>
                  <h2
                    id="appearance-heading"
                    className="text-base font-semibold text-content-neutral-900"
                  >
                    Color theme
                  </h2>
                  <p className="text-sm text-content-neutral-500 mt-1">
                    Choose a theme. System follows your device’s appearance.
                  </p>
                  <p
                    className="text-xs text-content-neutral-500 mt-1"
                    role="status"
                  >
                    Changes save automatically on this device.
                  </p>
                </div>
                {ready && (
                  <div
                    className="theme-options"
                    role="group"
                    aria-label="Color theme"
                  >
                    {(
                      [
                        { value: "light", label: "Light", icon: Sun },
                        { value: "dark", label: "Dark", icon: Moon },
                        { value: "system", label: "System", icon: Monitor },
                      ] as const
                    ).map(({ value, label, icon: Icon }) => (
                      <button
                        type="button"
                        key={value}
                        aria-pressed={preference === value}
                        onClick={(e) =>
                          setPreference(value, { trigger: e.currentTarget })
                        }
                      >
                        <div
                          className={`theme-preview theme-preview--${value}`}
                          aria-hidden="true"
                        >
                          <span />
                          <div>
                            <i />
                            <i />
                            <i />
                          </div>
                        </div>
                        <span>
                          <Icon size={14} />
                          {label}
                          {preference === value && <Check size={14} />}
                        </span>
                      </button>
                    ))}
                  </div>
                )}
              </section>
              <section
                className="ui-card p-6 space-y-4"
                aria-labelledby="accent-color-heading"
              >
                <div>
                  <h2
                    id="accent-color-heading"
                    className="text-base font-semibold text-content-neutral-900"
                  >
                    Signature accent color
                  </h2>
                  <p className="text-sm text-content-neutral-500 mt-1">
                    Applies to primary buttons, switches, focus rings, and notification toast borders across Light and Dark modes.
                  </p>
                </div>
                {ready && (
                  <div
                    className="flex flex-wrap items-center gap-3 pt-1"
                    role="radiogroup"
                    aria-label="Signature accent color"
                  >
                    {(
                      Object.entries(PROFILE_ACCENT_STYLES) as Array<
                        [
                          AccentPreference,
                          (typeof PROFILE_ACCENT_STYLES)[keyof typeof PROFILE_ACCENT_STYLES],
                        ]
                      >
                    ).map(([accentKey, style]) => {
                      const isSelected = accent === accentKey;
                      return (
                        <button
                          key={accentKey}
                          type="button"
                          role="radio"
                          aria-checked={isSelected}
                          onClick={(e) => {
                            setAccent(accentKey, { trigger: e.currentTarget });
                            showToast(`Accent color updated to ${style.label}`);
                          }}
                          className={`inline-flex items-center gap-3 h-[42px] px-3 rounded-[12px] border text-[13px] font-medium transition-all cursor-pointer ${
                            isSelected
                              ? "bg-[var(--ui-surface-pure)] border-accent text-content-neutral-950 shadow-[0_0_0_2px_var(--theme-accent-soft)]"
                              : "bg-[var(--ui-surface-pure)] border-[var(--ui-border)] text-content-neutral-700 hover:border-line-neutral-300"
                          }`}
                        >
                          <span
                            className="w-5 h-5 rounded-full flex items-center justify-center text-white shrink-0 shadow-2xs"
                            style={{ backgroundColor: style.swatch }}
                          >
                            {isSelected && <Check size={12} strokeWidth={2.75} aria-hidden="true" />}
                          </span>
                          <span>{style.label}</span>
                        </button>
                      );
                    })}
                  </div>
                )}
              </section>
              <FinancialDigestSettings />
            </div>
          ) : isLoading ? (
            <div className="bg-surface rounded-2xl border border-line-neutral-200/80 p-8 space-y-6 animate-pulse">
              <div className="h-6 w-36 bg-surface-neutral-200 rounded-md" />
              <div className="h-10 w-full bg-surface-neutral-100 rounded-lg" />
              <div className="h-10 w-full bg-surface-neutral-100 rounded-lg" />
            </div>
          ) : (
            <>
              {/* TAB 1: MY PROFILE */}
              {activeTab === "profile" && (
                <ProfileSettingsTab
                  profileDraft={profileDraft}
                  setProfileDraft={setProfileDraft}
                  formState={formState}
                  setFormState={setFormState}
                  formErrors={formErrors}
                />
              )}

              {/* TAB 2: INVOICES */}
              {activeTab === "invoices" && (
                <InvoiceSettingsTab
                  formState={formState}
                  setFormState={setFormState}
                  isElectron={isElectron}
                  isSaving={isSaving}
                  previewInvoiceCode={previewInvoiceCode}
                  onSelectTemplate={handleSelectInvoiceTemplate}
                  onPreviewTemplate={setPreviewTemplateId}
                  onSelectPdfDirectory={() => workflow.files.selectPdfDirectory()}
                  onShowToast={showToast}
                />
              )}

              {/* TAB 3: BACKUP & DATA */}
              {activeTab === "data" && (
                <BackupDataTab
                  isElectron={isElectron}
                  dbPath={dbPath}
                  copiedPath={copiedPath}
                  backupStatus={backupStatus}
                  savingBackup={savingBackup}
                  activeProfileName={activeProfile.name}
                  onCopyPath={handleCopyPath}
                  onRevealDbFile={revealDbFile}
                  onExportWorkspaceCsv={exportWorkspaceCsv}
                  onExportJson={handleExportJson}
                  onOpenRestoreModal={() => {
                    setImportFile(null);
                    setParsedImport(null);
                    setSelectedDiskBackup(null);
                    setImportError(null);
                    setIsImportModalOpen(true);
                  }}
                  onOpenResetDialog={openResetDialog}
                />
              )}
            </>
          )}

      {/* Floating Save Bar */}
              <MotionPresence>
                {isDirty && (
                  <div className="sticky bottom-6 z-20">
                    <m.div
                      initial={{ opacity: 0, y: 12 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: 12 }}
                      transition={{ duration: reducedMotion ? 0 : 0.18 }}
                      className="bg-surface/95 backdrop-blur-md border border-line-neutral-200/90 rounded-2xl p-4 shadow-[0px_12px_24px_-6px_rgba(0,0,0,0.1),0px_0px_0px_1px_rgba(0,0,0,0.06)] flex items-center justify-between gap-4"
                    >
                      <div className="flex items-center gap-2">
                        <div className="w-2 h-2 rounded-full bg-accent-solid animate-pulse" />
                        <span className="text-xs font-medium text-content-neutral-800">
                          You have unsaved changes
                        </span>
                      </div>

                      <div className="flex items-center gap-3">
                        <Button
                          variant="ghost"
                          type="button"
                          onClick={() => {
                            setFormState(settingsDraft(settings));
                            setProfileDraft({});
                            setFormErrors({});
                            setAccent(activeProfile.accent, {
                              persistProfile: false,
                            });
                          }}
                        >
                          Discard
                        </Button>

                        <Button
                          variant="primary"
                          type="submit"
                          title={formatShortcut("Cmd+S", isMac)}
                          disabled={isSaving}
                        >
                          <Save className="w-3.5 h-3.5" />
                          {isSaving ? "Saving..." : "Save changes"}
                        </Button>
                      </div>
                    </m.div>
                  </div>
                )}
              </MotionPresence>
          </form>
        </div>
      </div>

      {/* RESTORE MODAL */}
      <MotionPresence>
        {isImportModalOpen && (
          <RestoreBackupModal
            isDraggingBackup={isDraggingBackup}
            setIsDraggingBackup={setIsDraggingBackup}
            selectedDiskBackup={selectedDiskBackup}
            importFile={importFile}
            parsedImport={parsedImport}
            importError={importError}
            importMode={importMode}
            isImporting={isImporting}
            isValidatingImport={isValidatingImport}
            onChooseDiskBackup={handleChooseDiskBackup}
            onDropDiskBackup={handleDropDiskBackup}
            onFileChange={handleFileChange}
            onImportModeChange={handleImportMode}
            onConfirmImport={handleConfirmImport}
            onClose={() => setIsImportModalOpen(false)}
          />
        )}
      </MotionPresence>

      <MotionPresence>
        {resetScope && (
          <ResetWorkspaceModal
            resetScope={resetScope}
            activeProfileName={activeProfile.name}
            confirmationPhrase={RESET_CONFIRMATION[resetScope]}
            resetConfirmation={resetConfirmation}
            setResetConfirmation={setResetConfirmation}
            resetError={resetError}
            isResetting={isResetting}
            onSubmit={handleConfirmReset}
            onClose={() => setResetScope(null)}
          />
        )}
      </MotionPresence>

      {/* FULL-SIZE INVOICE TEMPLATE PREVIEW MODAL */}
      <MotionPresence>
        {previewTemplateId && (
          <InvoiceDocumentSheet
            invoice={samplePreviewInvoice}
            initialTemplate={previewTemplateId}
            onSelectTemplate={(id) => void handleSelectInvoiceTemplate(id)}
            onClose={() => setPreviewTemplateId(null)}
          />
        )}
      </MotionPresence>
    </div>
  );
}

export default function SettingsPage() {
  return (
    <Suspense
      fallback={
        <div className="workspace-page settings-page motion-page max-w-none">
          <div className="h-10 w-48 bg-surface-neutral-200 rounded-xl" />
          <div className="h-10 w-72 bg-surface-neutral-200 rounded-xl" />
          <div className="h-64 bg-surface-neutral-200 rounded-2xl" />
        </div>
      }
    >
      <SettingsContent />
    </Suspense>
  );
}
