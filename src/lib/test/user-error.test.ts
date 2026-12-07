import { describe, expect, it } from "vitest";
import {
  formatUserErrorMessage,
  hasTechnicalErrorPrefix,
  stripElectronIpcPrefix,
} from "../user-error";

describe("user-error formatting", () => {
  it("strips Electron IPC invocation and AppError prefixes cleanly", () => {
    expect(
      stripElectronIpcPrefix(
        "Error invoking remote method 'updates:install': AppError: BillFlow could not verify this installer's publisher. Open the GitHub release page to update manually.",
      ),
    ).toBe(
      "BillFlow could not verify this installer's publisher. Open the GitHub release page to update manually.",
    );

    expect(
      stripElectronIpcPrefix(
        "Error: Error invoking remote method 'invoices:create': AppError: Invoice total must be positive.",
      ),
    ).toBe("Invoice total must be positive.");

    expect(
      stripElectronIpcPrefix(
        "WORKSPACE_CHANGED: The active profile changed during this operation.",
      ),
    ).toBe("WORKSPACE_CHANGED: The active profile changed during this operation.");
  });

  it("formats Errors, plain objects, and raw IPC strings into clean user messages", () => {
    expect(
      formatUserErrorMessage(
        new Error(
          "Error invoking remote method 'updates:install': AppError: Download failed.",
        ),
      ),
    ).toBe("Download failed.");

    expect(
      formatUserErrorMessage({
        message:
          "Error: Error invoking remote method 'clients:remove': AppError: Client not found.",
      }),
    ).toBe("Client not found.");

    expect(
      formatUserErrorMessage(
        "WORKSPACE_CHANGED: The active profile changed during this operation.",
      ),
    ).toBe("The active profile changed during this operation.");

    expect(formatUserErrorMessage("", "Fallback message")).toBe(
      "Fallback message",
    );
  });

  it("detects technical error prefixes accurately", () => {
    expect(
      hasTechnicalErrorPrefix(
        "Error invoking remote method 'updates:install': AppError: Failed",
      ),
    ).toBe(true);
    expect(hasTechnicalErrorPrefix("AppError: Something failed")).toBe(true);
    expect(hasTechnicalErrorPrefix("Saved invoice INV-001.")).toBe(false);
  });
});
