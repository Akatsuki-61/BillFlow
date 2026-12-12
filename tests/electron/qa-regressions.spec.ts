import {
  test,
  expect,
  _electron as electron,
  type ElectronApplication,
  type Page,
} from "@playwright/test";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { PDFDocument } from "pdf-lib";

let app: ElectronApplication;
let page: Page;
let directory: string;

test.describe.configure({ mode: "serial" });

const executable = process.env.BILLFLOW_APP_PATH!;
const evidenceRoot = process.env.BILLFLOW_QA_EVIDENCE_DIR;

function saveEvidenceFile(relativePath: string, sourceFilePath: string) {
  if (!evidenceRoot) return;
  const target = path.join(evidenceRoot, relativePath);
  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.copyFileSync(sourceFilePath, target);
}

async function captureEvidenceScreenshot(relativePath: string) {
  if (!evidenceRoot) return;
  const target = path.join(evidenceRoot, relativePath);
  fs.mkdirSync(path.dirname(target), { recursive: true });
  await page.waitForTimeout(450);
  await page.screenshot({ path: target });
}

async function launch() {
  const env = Object.fromEntries(
    Object.entries(process.env).filter(
      ([key, value]) => key !== "ELECTRON_RUN_AS_NODE" && value !== undefined,
    ),
  ) as Record<string, string>;
  app = await electron.launch({
    executablePath: executable,
    // Keep isolated macOS test builds out of the user's login Keychain.
    args: process.platform === "darwin" ? ["--use-mock-keychain"] : [],
    env: {
      ...env,
      BILLFLOW_USER_DATA: directory,
      BILLFLOW_VERIFY_HIDDEN: "1",
      BILLFLOW_DISABLE_NATIVE_CALENDAR: "1",
      BILLFLOW_DISABLE_RATE_FETCH: "1",
    },
  });
  page = await app.firstWindow();
  await page.waitForFunction(() => Boolean(window.billflow?.profiles));
}

test.beforeAll(async () => {
  if (!fs.existsSync(executable)) {
    throw new Error(
      "Build the local test app first, or set BILLFLOW_APP_PATH to its executable.",
    );
  }
  directory = fs.mkdtempSync(path.join(os.tmpdir(), "billflow-qa-regressions-"));
  fs.writeFileSync(
    path.join(directory, "exchange-rates.json"),
    JSON.stringify({
      base: "USD",
      rates: { USD: 1, LKR: 300, EUR: 0.9, GBP: 0.75, CAD: 1.4 },
      provider: "ExchangeRate-API",
      updatedAt: new Date().toISOString(),
      nextUpdateAt: new Date(Date.now() + 86400000).toISOString(),
      fetchedAt: new Date().toISOString(),
    }),
  );
  await launch();
});

test.afterAll(async () => {
  await app?.close();
  fs.rmSync(directory, { recursive: true, force: true });
});

test("verifies OBS-001, OBS-002, TC-11 proposal PDF privacy & conversion, and TC-16 statement layout", async () => {
  await page.evaluate(async () => {
    await window.billflow!.profiles.completeOnboarding({
      studioName: "Web Design & Development",
      defaultCurrency: "LKR",
      profiles: [
        {
          name: "Web Design & Development",
          role: "software-engineering",
          subtitle: "Freelance Studio",
          avatar: "code",
          accent: "blue",
          defaultCurrency: "LKR",
          invoicePrefix: "INV-",
          seedRoleCatalog: false,
        },
      ],
    });
  });
  await page.reload();
  await expect(page.getByRole("main")).toBeVisible();
  await page.evaluate(
    async (destination) =>
      window.billflow!.settings.update({
        pdfExportDirectory: destination,
        businessName: "Chethaka Studio",
        professionalTitle: "Software Engineer & Consultant",
      }),
    directory,
  );

  // OBS-001: Search bar remains visible on Clients empty state and reports no match for queries.
  await page.getByRole("link", { name: "Clients", exact: true }).click();
  const clientSearch = page.getByRole("textbox", { name: "Search clients" });
  await expect(clientSearch).toBeVisible();
  await expect(page.getByText("Showing 0 of 0 clients")).toBeVisible();
  await clientSearch.fill("Harbor Systems");
  await expect(
    page.getByText("No clients found matching “Harbor Systems”."),
  ).toBeVisible();
  await captureEvidenceScreenshot(
    "Test Case 1/retest-obs001-empty-clients-search.png",
  );
  await page.getByRole("button", { name: "Clear Search", exact: true }).click();
  await expect(page.getByText("No clients yet")).toBeVisible();

  // OBS-002: Create Palm Grove Café (LKR) and edit billing currency via Edit Client Profile.
  await page.getByRole("button", { name: "Add Client" }).first().click();
  await page.locator("#add-client-name").fill("Palm Grove Café");
  await page.locator("#add-client-currency").selectOption("LKR");
  await page.getByPlaceholder("e.g. Dilshan Perera").fill("Maya Silva");
  await page.locator("#add-client-email").fill("billing@palmgrove.example.com");
  await page
    .getByPlaceholder("https://drive.google.com/drive/folders/...")
    .fill("https://drive.google.com/drive/folders/billflow-qa-palm-grove");
  await page.getByRole("button", { name: "Save Client" }).click();

  await expect(page.getByText("Palm Grove Café", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Options" }).click();
  await page.getByRole("menuitem", { name: "Edit Profile" }).click();
  const editCurrencySelect = page.locator("#edit-client-currency");
  await expect(editCurrencySelect).toBeVisible();
  await expect(editCurrencySelect).toHaveValue("LKR");
  await captureEvidenceScreenshot(
    "Test Case 2/retest-obs002-edit-client-currency.png",
  );

  await editCurrencySelect.selectOption("USD");
  await page.getByRole("button", { name: "Update Client Profile" }).click();
  await expect(page.getByText("USD", { exact: true }).first()).toBeVisible();

  await page.getByRole("button", { name: "Options" }).click();
  await page.getByRole("menuitem", { name: "Edit Profile" }).click();
  await expect(page.locator("#edit-client-currency")).toHaveValue("USD");
  await page.locator("#edit-client-currency").selectOption("LKR");
  await page.getByRole("button", { name: "Update Client Profile" }).click();
  await expect(page.getByText("LKR", { exact: true }).first()).toBeVisible();

  // Seed baseline invoices (LKR 100,000 + 18,000 = 118K) for TC-11 baseline verification and TC-16 statement export.
  await page.evaluate(async () => {
    const api = window.billflow!;
    const clientList = await api.clients.list();
    const cafe = clientList.find((c) => c.name === "Palm Grove Café")!;
    const inv1 = await api.invoices.create({
      clientId: cafe.id,
      code: "INV-2026-001",
      currency: "LKR",
      amountCents: 10_000_000,
      deliveryUrl: "https://drive.google.com/drive/folders/billflow-qa-palm-grove",
      items: [
        { description: "Café Website Build", quantity: 1, unitPriceCents: 8_000_000 },
        {
          description: "Booking Form Integration",
          quantity: 1,
          unitPriceCents: 2_000_000,
        },
      ],
    });
    await api.invoices.recordPayment({
      invoiceId: inv1.id,
      amountCents: 10_000_000,
      reference: "DEMO-FINAL-01",
    });
    await api.invoices.create({
      clientId: cafe.id,
      code: "INV-2026-002",
      currency: "LKR",
      amountCents: 1_800_000,
      deliveryUrl: "https://drive.google.com/drive/folders/billflow-qa-palm-grove",
      items: [
        {
          description: "Seasonal menu page redesign",
          quantity: 1,
          unitPriceCents: 1_800_000,
        },
      ],
    });
  });

  // TC-11 Step 1: Record Overview baseline, create proposal QT-2026-001, verify Overview does not increase.
  await page.getByRole("link", { name: "Home", exact: true }).click();
  await expect(page.getByText("Rs. 118K").first()).toBeVisible();

  await page.getByRole("link", { name: "Invoices", exact: true }).click();
  await page.getByRole("button", { name: "Proposals & Quotes" }).click();
  await page.getByRole("button", { name: "New Proposal" }).click();
  await page
    .getByPlaceholder("e.g. Q4 Web Platform Architecture")
    .fill("SEO Audit & Analytics Proposal");
  const firstItemDesc = page.getByPlaceholder("Deliverable #1");
  await firstItemDesc.fill("SEO Audit & Analytics Setup");
  await firstItemDesc.locator("..").locator('input[type="number"]').nth(1).fill("25000");
  await page.getByLabel("Deposit (%)").fill("0");
  await page.getByRole("button", { name: "Create Proposal" }).click();

  await expect(page.getByText("QT-2026-001", { exact: true })).toBeVisible();
  await expect(page.getByRole("cell", { name: "Rs. 25,000.00" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "New Proposal / Quote" })).toHaveCount(0);
  await captureEvidenceScreenshot("Test Case 11/retest-01-proposal-created.png");

  await page.getByRole("link", { name: "Home", exact: true }).click();
  await expect(page.getByText("Rs. 118K").first()).toBeVisible();

  // TC-11 Step 2: Export/Open Proposal PDF via real Chromium printToPDF and inspect bytes.
  await page.getByRole("link", { name: "Invoices", exact: true }).click();
  await page.getByRole("button", { name: "Proposals & Quotes" }).click();

  await app.evaluate(({ shell }) => {
    (globalThis as Record<string, unknown>).__openedProposalPdfs = [];
    Object.assign(shell, {
      openPath: async (filePath: string) => {
        ((globalThis as Record<string, unknown>).__openedProposalPdfs as string[]).push(
          filePath,
        );
        return "";
      },
    });
  });

  await page.getByRole("button", { name: "Open PDF for QT-2026-001" }).click();
  let proposalPdfPath = "";
  await expect
    .poll(async () => {
      const opened = await app.evaluate(
        () =>
          ((globalThis as Record<string, unknown>).__openedProposalPdfs as string[]) || [],
      );
      proposalPdfPath = opened[opened.length - 1] || "";
      return Boolean(proposalPdfPath) && fs.existsSync(proposalPdfPath);
    })
    .toBe(true);
  const proposalPdfBytes = fs.readFileSync(proposalPdfPath);
  expect(proposalPdfBytes.subarray(0, 5).toString()).toBe("%PDF-");
  expect((await PDFDocument.load(proposalPdfBytes)).getPageCount()).toBeGreaterThan(0);
  saveEvidenceFile("Test Case 11/retest-TC11-proposal.pdf", proposalPdfPath);

  // TC-11 Step 3: Approve and convert QT-2026-001 into an unpaid invoice.
  await page.getByLabel("Status for QT-2026-001").selectOption("APPROVED");
  await expect(page.getByLabel("Status for QT-2026-001")).toHaveValue("APPROVED");
  await page.getByRole("button", { name: "Convert to Invoice" }).click();
  await page.getByRole("button", { name: "Convert Now" }).click();

  await expect(page.getByRole("button", { name: "INV-2026-003", exact: true })).toBeVisible();
  await expect(page.getByText("Rs. 25,000.00").first()).toBeVisible();
  await captureEvidenceScreenshot(
    "Test Case 11/retest-02-proposal-converted-invoice.png",
  );
  await page.getByRole("button", { name: "Proposals & Quotes" }).click();
  await expect(page.getByText("Converted · INV-2026-003")).toBeVisible();

  // TC-16 / OBS-003: Export Client Statement PDF via real Chromium printToPDF.
  const statementPath = path.join(directory, "retest-TC16-palm-grove-statement.pdf");
  await app.evaluate(({ dialog }, targetPath) => {
    Object.assign(dialog, {
      showSaveDialog: async () => ({ canceled: false, filePath: targetPath }),
    });
  }, statementPath);
  await page.getByRole("link", { name: "Clients", exact: true }).click();
  await page.getByRole("button", { name: "Ledger", exact: true }).click();
  await page.getByRole("button", { name: "Export Statement PDF" }).click();
  await expect.poll(() => fs.existsSync(statementPath)).toBe(true);
  const statementBytes = fs.readFileSync(statementPath);
  expect(statementBytes.subarray(0, 5).toString()).toBe("%PDF-");
  expect((await PDFDocument.load(statementBytes)).getPageCount()).toBeGreaterThan(0);
  saveEvidenceFile("Test Case 16/retest-TC16-palm-grove-statement.pdf", statementPath);
});
