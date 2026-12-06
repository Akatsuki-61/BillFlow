import { afterAll, beforeAll, expect, it, vi } from "vitest";
import { contextBridge, ipcRenderer } from "electron";
import type { BillFlowAPI } from "../../src/types/billflow-api";

vi.mock("electron", () => ({
  contextBridge: { exposeInMainWorld: vi.fn() },
  ipcRenderer: { invoke: vi.fn(), on: vi.fn(), sendSync: vi.fn() },
  webUtils: {},
}));

let api: BillFlowAPI;

beforeAll(async () => {
  const mainFrame = Object.getOwnPropertyDescriptor(process, "isMainFrame");
  Object.defineProperty(process, "isMainFrame", { value: true, configurable: true });
  vi.stubGlobal("location", { href: "app://billflow/" });
  try {
    await import("../preload");
    api = vi.mocked(contextBridge.exposeInMainWorld).mock.calls[0][1];
  } finally {
    if (mainFrame) Object.defineProperty(process, "isMainFrame", mainFrame);
    else Reflect.deleteProperty(process, "isMainFrame");
  }
});

afterAll(() => vi.unstubAllGlobals());

it.each([
  ["profiles:switch", "AppError", "Incorrect password for this profile.", () => api.profiles.switch("profile-1", "wrong")],
  ["clients:create", "AppError", "Please provide a valid email address", () => api.clients.create({ name: "Client", email: "billing@", currency: "USD" })],
  ["clients:remove", "AppError", "Cannot delete client. This client is linked to 1 invoice.", () => api.clients.remove("client-1")],
  ["clients:purgeTrash", "AppError", "Move clients to Trash before deleting them permanently.", () => api.clients.purgeTrash(["client-1"])],
  ["invoices:purgeTrash", "AppError", "Move invoices to Trash before deleting them permanently.", () => api.invoices.purgeTrash(["invoice-1"])],
  ["invoices:recordPayment", "Error", "Payment exceeds the outstanding balance.", () => api.invoices.recordPayment({ invoiceId: "invoice-1", amountCents: 100 })],
  ["updates:install", "AppError", "BillFlow could not verify this installer's publisher.", () => api.updates!.install()],
] as const)("delivers a clean Error for %s", async (channel, name, message, call) => {
  vi.mocked(ipcRenderer.invoke).mockRejectedValueOnce(
    new Error(`Error invoking remote method '${channel}': ${name}: ${message}`),
  );
  await expect(call()).rejects.toMatchObject({ name: "Error", message });
  expect(vi.mocked(ipcRenderer.invoke).mock.lastCall?.[0]).toBe(channel);
});

it("strips leading Error: wrappers when non-Error strings reject from IPC", async () => {
  vi.mocked(ipcRenderer.invoke).mockRejectedValueOnce(
    "Error: Error invoking remote method 'updates:install': AppError: Downloaded installer failed integrity verification.",
  );
  await expect(api.updates!.install()).rejects.toMatchObject({
    name: "Error",
    message: "Downloaded installer failed integrity verification.",
  });
});

it("preserves workspace errors and colons inside a message", async () => {
  const message = "WORKSPACE_CHANGED: The active profile changed during this operation.";
  vi.mocked(ipcRenderer.invoke).mockRejectedValueOnce(new Error(message));
  await expect(api.clients.list()).rejects.toMatchObject({ message });
});
