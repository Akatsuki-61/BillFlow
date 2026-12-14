import { contextBridge, ipcRenderer, webUtils } from "electron";
import type { BillFlowAPI } from "../src/types/billflow-api";
import type { ThemePreference } from "../src/lib/theme";
import type { WorkspaceChange } from "../src/types/workspace";
import { stripElectronIpcPrefix } from "../src/lib/user-error";

let operationEpoch = 0;
let profileId: string | null = null;
ipcRenderer.on("data:changed", (_event, change?: WorkspaceChange) => {
  if (change && profileId && profileId !== change.profileId) operationEpoch++;
  if (change) profileId = change.profileId;
});

async function invoke(channel: string, ...args: unknown[]) {
  if (
    channel === "profiles:switch" ||
    channel === "profiles:lock" ||
    channel === "profiles:completeOnboarding"
  ) {
    operationEpoch++;
  }
  const epoch = operationEpoch;
  const result = await ipcRenderer
    .invoke(channel, ...args)
    .catch((error: unknown) => {
      const raw = error instanceof Error ? error.message : String(error);
      const message = stripElectronIpcPrefix(raw) || "Operation failed.";
      throw new Error(message);
    });
  if (
    !channel.startsWith("profiles:") &&
    channel !== "theme:set" &&
    epoch !== operationEpoch
  ) {
    throw new Error(
      "WORKSPACE_CHANGED: The active profile changed during this operation.",
    );
  }
  if (channel.startsWith("profiles:") && result?.activeProfileId) {
    profileId = result.activeProfileId;
  }
  return result;
}

const ipc =
  (channel: string) =>
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  (...args: unknown[]): Promise<any> =>
    invoke(channel, ...args);

function subscribe<T = void>(
  channel: string,
  callback: (payload: T) => void,
  options?: { zeroArgs?: boolean; guard?: (payload: unknown) => boolean },
) {
  const listener = (_event: Electron.IpcRendererEvent, payload: T) => {
    if (options?.zeroArgs) {
      (callback as () => void)();
    } else if (!options?.guard || options.guard(payload)) {
      callback(payload);
    }
  };
  ipcRenderer.on(channel, listener);
  return () => {
    ipcRenderer.removeListener(channel, listener);
  };
}

async function requestIntegration(
  channel:
    | "integrations:requestNotifications"
    | "integrations:disableNotifications"
    | "integrations:connectCalendar",
): Promise<void> {
  const message: string | null = await invoke(channel);
  if (message) throw new Error(message);
}

const getFilePath = (file: File) =>
  typeof webUtils?.getPathForFile === "function"
    ? webUtils.getPathForFile(file)
    : "";

const documentUrl = new URL(location.href);
const trustedDocument =
  !documentUrl.username &&
  !documentUrl.password &&
  ((documentUrl.protocol === "app:" &&
    documentUrl.hostname === "billflow" &&
    !documentUrl.port) ||
    (documentUrl.protocol === "http:" &&
      documentUrl.hostname === "127.0.0.1" &&
      documentUrl.port === "3000"));

if (process.isMainFrame && trustedDocument) {
  const api: BillFlowAPI = {
    isElectron: true,
    platform: process.platform,
    currency: { rates: ipc("currency:rates") },
    workspace: {
      quarantineDrafts: ipc("workspace:quarantineDrafts"),
      activity: ipc("workspace:activity"),
      recordActivity: ipc("workspace:recordActivity"),
      archive: ipc("workspace:archive"),
      onActivityChanged: (cb) =>
        subscribe("workspace:activity-changed", cb, { zeroArgs: true }),
      draft: ipc("workspace:draft"),
      snapshot: ipc("workspace:snapshot"),
    },
    theme: {
      initialPreference: ipcRenderer.sendSync("theme:initial") as ThemePreference,
      setPreference: ipc("theme:set"),
    },
    profiles: {
      lock: ipc("profiles:lock"),
      list: ipc("profiles:list"),
      create: ipc("profiles:create"),
      update: ipc("profiles:update"),
      switch: ipc("profiles:switch"),
      verifyPassword: ipc("profiles:verifyPassword"),
      remove: ipc("profiles:remove"),
      completeOnboarding: ipc("profiles:completeOnboarding"),
      finishSetup: ipc("profiles:finishSetup"),
    },
    integrations: {
      requestNotifications: () =>
        requestIntegration("integrations:requestNotifications"),
      disableNotifications: () =>
        requestIntegration("integrations:disableNotifications"),
      openNotificationSettings: ipc("integrations:openNotificationSettings"),
      connectCalendar: () => requestIntegration("integrations:connectCalendar"),
      onNotificationInboxEntry: (cb) =>
        subscribe("notifications:inbox-entry", cb, {
          guard: (entry) => Boolean(entry && typeof entry === "object"),
        }),
    },
    expenses: {
      list: ipc("expenses:list"),
      create: ipc("expenses:create"),
      update: ipc("expenses:update"),
      remove: ipc("expenses:remove"),
    },
    trash: {
      list: ipc("trash:list"),
      move: ipc("trash:move"),
      restore: ipc("trash:restore"),
      purge: ipc("trash:purge"),
      empty: ipc("trash:empty"),
    },
    events: {
      list: ipc("events:list"),
      get: ipc("events:get"),
      create: ipc("events:create"),
      update: ipc("events:update"),
      remove: ipc("events:remove"),
      appleCalendarPreferences: ipc("events:appleCalendarPreferences"),
      appleCalendars: ipc("events:appleCalendars"),
      saveAppleCalendarPreferences: ipc("events:saveAppleCalendarPreferences"),
      syncNative: ipc("events:syncNative"),
      openNative: ipc("events:openNative"),
    },
    clients: {
      exportStatement: ipc("clients:statement"),
      list: ipc("clients:list"),
      get: ipc("clients:get"),
      create: ipc("clients:create"),
      update: ipc("clients:update"),
      remove: ipc("clients:remove"),
      listTrash: ipc("clients:trashList"),
      trash: ipc("clients:trash"),
      restore: ipc("clients:restore"),
      purgeTrash: ipc("clients:purgeTrash"),
    },
    invoices: {
      setStatuses: ipc("invoices:setStatuses"),
      listTrash: ipc("invoices:trashList"),
      trash: ipc("invoices:trash"),
      restore: ipc("invoices:restore"),
      purgeTrash: ipc("invoices:purgeTrash"),
      exportBatch: ipc("invoices:exportBatch"),
      prepareShare: ipc("invoices:prepareShare"),
      correctPayment: ipc("invoices:correctPayment"),
      details: ipc("invoices:details"),
      list: ipc("invoices:list"),
      codeAvailable: ipc("invoices:codeAvailable"),
      nextCode: ipc("invoices:nextCode"),
      create: ipc("invoices:create"),
      update: ipc("invoices:update"),
      promoteClient: ipc("invoices:promoteClient"),
      setStatus: ipc("invoices:setStatus"),
      recordPayment: ipc("invoices:recordPayment"),
      listPayments: ipc("invoices:listPayments"),
      exportPdf: ipc("invoices:exportPdf"),
      savePdfAs: ipc("invoices:savePdfAs"),
      remove: ipc("invoices:remove"),
    },
    vendors: {
      exportStatement: ipc("vendors:statement"),
      list: ipc("vendors:list"),
      create: ipc("vendors:create"),
      update: ipc("vendors:update"),
      setStatus: ipc("vendors:setStatus"),
      remove: ipc("vendors:remove"),
    },
    workOrders: {
      list: ipc("workOrders:list"),
      get: ipc("workOrders:get"),
      create: ipc("workOrders:create"),
      update: ipc("workOrders:update"),
      review: ipc("workOrders:review"),
      recordPayout: ipc("workOrders:recordPayout"),
      removePayout: ipc("workOrders:removePayout"),
      setPayoutStatus: ipc("workOrders:setPayoutStatus"),
      remove: ipc("workOrders:remove"),
      exportPdf: ipc("workOrders:exportPdf"),
      openPdf: ipc("workOrders:openPdf"),
    },
    analytics: { summary: ipc("analytics:summary") },
    catalog: {
      list: ipc("catalog:list"),
      create: ipc("catalog:create"),
      update: ipc("catalog:update"),
      remove: ipc("catalog:remove"),
      bulkImport: ipc("catalog:bulkImport"),
    },
    dashboard: { summary: ipc("dashboard:summary") },
    settings: {
      exportCsv: ipc("settings:exportCsv"),
      saveBackup: ipc("settings:saveBackup"),
      get: ipc("settings:get"),
      update: ipc("settings:update"),
      getDbPath: ipc("settings:getDbPath"),
      revealDbFile: ipc("settings:revealDbFile"),
      preflight: ipc("settings:preflight"),
      chooseBackupFile: ipc("settings:chooseBackupFile"),
      stageBackupFile: (file, mode) => {
        const filePath = getFilePath(file);
        if (!filePath) {
          return Promise.reject(
            new Error("Drop a local backup .json file from your computer."),
          );
        }
        return invoke("settings:stageDroppedBackup", filePath, mode);
      },
      preflightBackupFile: ipc("settings:preflightBackupFile"),
      importBackupFile: ipc("settings:importBackupFile"),
      export: ipc("settings:export"),
      import: ipc("settings:import"),
      reset: ipc("settings:reset"),
      resetApplication: ipc("settings:resetApplication"),
      saveEncryptedBackup: ipc("settings:saveEncryptedBackup"),
      chooseRollingBackupDirectory: ipc("settings:chooseRollingBackupDirectory"),
      getRollingBackupStatus: ipc("settings:getRollingBackupStatus"),
      configureRollingBackup: ipc("settings:configureRollingBackup"),
      runRollingBackupNow: ipc("settings:runRollingBackupNow"),
      chooseEncryptedBackupFile: ipc("settings:chooseEncryptedBackupFile"),
      preflightEncryptedBackup: ipc("settings:preflightEncryptedBackup"),
      restoreEncryptedBackup: ipc("settings:restoreEncryptedBackup"),
    },
    recurring: {
      list: ipc("recurring:list"),
      create: ipc("recurring:create"),
      update: ipc("recurring:update"),
      toggle: ipc("recurring:toggle"),
      remove: ipc("recurring:remove"),
      runNow: ipc("recurring:runNow"),
      skipMissed: ipc("recurring:skipMissed"),
      runDue: ipc("recurring:runDue"),
    },
    quotes: {
      list: ipc("quotes:list"),
      nextCode: ipc("quotes:nextCode"),
      create: ipc("quotes:create"),
      update: ipc("quotes:update"),
      setStatus: ipc("quotes:setStatus"),
      remove: ipc("quotes:remove"),
      exportPdf: ipc("quotes:exportPdf"),
      savePdfAs: ipc("quotes:savePdfAs"),
      openPdf: ipc("quotes:openPdf"),
      convertToInvoice: ipc("quotes:convertToInvoice"),
    },
    digest: {
      summary: ipc("digest:summary"),
      sendTest: ipc("digest:sendTest"),
      notify: ipc("digest:notify"),
    },
    tasks: {
      reorder: ipc("tasks:reorder"),
      removeMany: ipc("tasks:removeMany"),
      undoRemove: ipc("tasks:undoRemove"),
      list: ipc("tasks:list"),
      create: ipc("tasks:create"),
      update: ipc("tasks:update"),
      remove: ipc("tasks:remove"),
      history: ipc("tasks:history"),
    },
    tracking: {
      pending: ipc("tracking:pending"),
      decide: ipc("tracking:decide"),
    },
    attachments: {
      invoiceReceipts: ipc("attachments:invoiceReceipts"),
      list: ipc("attachments:list"),
      select: ipc("attachments:select"),
      replace: ipc("attachments:replace"),
      chooseFile: ipc("attachments:chooseFile"),
      stageFile: async (file) => {
        const filePath = getFilePath(file);
        if (filePath) return invoke("attachments:stageDroppedPath", filePath);
        const bytes = new Uint8Array(await file.arrayBuffer());
        return invoke("attachments:stageDroppedFile", file.name, bytes);
      },
      stageDroppedFile: ipc("attachments:stageDroppedFile"),
      open: ipc("attachments:open"),
    },
    files: {
      openDraft: ipc("files:openDraft"),
      selectPdfDirectory: ipc("files:selectPdfDirectory"),
      openInvoicePdf: ipc("files:openInvoicePdf"),
    },
    ai: {
      status: ipc("ai:status"),
      captureActivity: ipc("ai:captureActivity"),
      setTier: ipc("ai:setTier"),
      checkOllama: ipc("ai:checkOllama"),
      configureOllama: ipc("ai:configureOllama"),
      extractInvoice: ipc("ai:extractInvoice"),
      scanPaymentSlip: ipc("ai:scanPaymentSlip"),
      scanExpenseReceipt: ipc("ai:scanExpenseReceipt"),
      downloadEnhancedModel: ipc("ai:downloadEnhancedModel"),
      cancelDownload: ipc("ai:cancelDownload"),
      removeEnhancedModel: ipc("ai:removeEnhancedModel"),
      onDownloadProgress: (cb) => subscribe("ai:download-progress", cb),
    },
    updates: {
      status: ipc("updates:status"),
      check: ipc("updates:check"),
      setChannel: ipc("updates:setChannel"),
      download: ipc("updates:download"),
      cancel: ipc("updates:cancel"),
      install: ipc("updates:install"),
      openReleasePage: ipc("updates:openReleasePage"),
      onStatusChanged: (cb) => subscribe("updates:status-changed", cb),
      onOpenDialog: (cb) =>
        subscribe("updates:open-dialog", cb, { zeroArgs: true }),
    },
    onWorkspaceLocked: (cb) =>
      subscribe(
        "workspace:locked",
        () => {
          operationEpoch++;
          cb();
        },
        { zeroArgs: true },
      ),
    onDataChanged: (cb) => subscribe("data:changed", cb),
    onNavigate: (cb) => subscribe("navigate-to", cb),
    app: {
      onQuitConfirmRequest: (cb) => subscribe("app:quit-confirm-request", cb),
      ackQuitConfirm: (requestId) =>
        ipcRenderer.send("app:quit-confirm-ack", requestId),
      onQuitConfirmCanceled: (cb) => subscribe("app:quit-confirm-canceled", cb),
      respondQuitConfirm: (payload) =>
        ipcRenderer.send("app:quit-confirm-response", payload),
    },
  };
  contextBridge.exposeInMainWorld("billflow", api);
}
