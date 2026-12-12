import {
  expect,
  test,
  _electron,
  type ElectronApplication,
  type Page,
} from "@playwright/test";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";

let app: ElectronApplication;
let page: Page;
let directory: string;

test.beforeEach(async () => {
  directory = fs.mkdtempSync(path.join(os.tmpdir(), "billflow-review-"));
  const env = { ...process.env };
  delete env.ELECTRON_RUN_AS_NODE;
  app = await _electron.launch({
    executablePath: process.env.BILLFLOW_APP_PATH!,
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
  page.setDefaultTimeout(10000);
  await app.evaluate(({ BrowserWindow }) =>
    BrowserWindow.getAllWindows()[0].setContentSize(1100, 700),
  );
  await page.waitForFunction(() => !!window.billflow?.profiles);
  await page.evaluate(async (dir) => {
    const api = window.billflow!;
    await api.profiles.completeOnboarding({
      studioName: "Studio",
      defaultCurrency: "USD",
      profiles: [
        {
          name: "Studio",
          role: "software-engineering",
          subtitle: "Test",
          avatar: "code",
          accent: "blue",
          defaultCurrency: "USD",
          invoicePrefix: "INV-",
          seedRoleCatalog: false,
        },
      ],
    });
    await api.settings.update({
      pdfExportDirectory: dir,
      businessName: "Test studio",
    });
    const client = await api.clients.create({
      name: "Example Client",
      email: "demo@example.invalid",
      currency: "USD",
    });
    await api.invoices.create({
      clientId: client.id,
      code: "HALF-01",
      title: "Website",
      amountCents: 100000,
      advanceCents: 50000,
      currency: "USD",
      dueDate: "2030-12-23",
      items: [
        { description: "Site", quantity: 1, unitPriceCents: 80000 },
        { description: "Zephyr", quantity: 1, unitPriceCents: 20000 },
      ],
    });
  }, directory);
  await page.reload();
  await expect(page.getByRole("main")).toBeVisible();
  const skip = page.getByRole("button", { name: "Skip tour" });
  if (await skip.isVisible()) await skip.click();
});

test.afterEach(async ({}, info) => {
  if (info.status !== info.expectedStatus && page && !page.isClosed()) {
    await page
      .screenshot({ path: info.outputPath("failure.png") })
      .catch(() => {});
  }
  await app?.close();
  if (directory) fs.rmSync(directory, { recursive: true, force: true });
});

const visit = (name: string) =>
  page.getByRole("link", { name, exact: true }).click();
const button = (name: string) =>
  page.getByRole("button", { name, exact: true });
const escape = () => page.keyboard.press("Escape");

test("minimum window keeps menus on screen and restores the Tools trigger", async () => {
  await visit("Invoices");
  const tools = button("Tools");
  await tools.focus();
  await page.keyboard.press("ArrowDown");
  const first = page.getByRole("menuitem", { name: "Bulk Import CSV" });
  await expect(first).toBeFocused();
  await page.keyboard.press("ArrowDown");
  await expect(
    page.getByRole("menuitem", { name: "Export invoices" }),
  ).toBeFocused();
  await page.keyboard.press("Home");
  await page.keyboard.press("Enter");
  await expect(page.getByRole("dialog")).toBeVisible();
  await escape();
  await expect(tools).toBeFocused();
  const trigger = page.getByTitle("Actions for HALF-01");
  await trigger.click();
  const menu = page.getByRole("menu", { name: "Actions for HALF-01" });
  await expect(menu.getByRole("menuitem").first()).toBeFocused();
  await page.keyboard.press("End");
  await expect(menu.getByRole("menuitem").last()).toBeFocused();
  expect(
    await menu.evaluate((el) => {
      const r = el.getBoundingClientRect();
      return (
        r.left >= 0 &&
        r.top >= 0 &&
        r.right <= innerWidth &&
        r.bottom <= innerHeight
      );
    }),
  ).toBe(true);
  await escape();
  await expect(trigger).toBeFocused();
});

test("partial receipt keeps the agreement and a restored duplicate stays a draft", async () => {
  await visit("Invoices");
  await page.getByTitle("Record payment for HALF-01").click();
  const amount = page.getByLabel(/Amount received/);
  await expect(amount).toHaveValue("500.00");
  await amount.fill("300.00");
  await button("Record Payment").click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  const invoices = () => page.evaluate(() => window.billflow!.invoices.list());
  await expect
    .poll(async () => (await invoices()).find((i) => i.code === "HALF-01"))
    .toMatchObject({
      paidCents: 30000,
      advanceCents: 50000,
      status: "UNPAID",
    });
  await page.getByTitle("Actions for HALF-01").click();
  await page.getByRole("menuitem", { name: "Duplicate as Draft" }).click();
  await expect(button("Save draft")).toBeVisible();
  const code = page.getByRole("dialog").getByLabel(/Invoice Code/i);
  await code.fill("CUSTOM-9");
  await escape();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await button("New Invoice").first().click();
  await button("Restore").click();
  await expect(code).toHaveValue("CUSTOM-9");
  await page.keyboard.press(
    process.platform === "darwin" ? "Meta+k" : "Control+k",
  );
  await expect(
    page.getByLabel("Search workspace records and actions"),
  ).toHaveCount(0);
  await button("Save draft").click();
  await expect
    .poll(
      async () => (await invoices()).find((i) => i.code === "CUSTOM-9")?.status,
    )
    .toBe("DRAFT");
});

test("events trap focus and close the nested picker first, expense footer stays separate, catalog has labels", async () => {
  await visit("Tasks");
  const trigger = button("New Event").first();
  await trigger.click();
  await expect(page.locator("#event-title")).toBeFocused();
  await page.keyboard.press("Shift+Tab");
  await expect(page.locator('[role="dialog"] :focus')).toHaveCount(1);
  const start = page.getByRole("combobox", { name: "Start Time" });
  await start.click();
  await expect(
    page.getByRole("dialog", { name: "Start Time selector" }),
  ).toBeVisible();
  await escape();
  await expect(start).toBeFocused();
  await escape();
  await expect(trigger).toBeFocused();
  await button("Calendar").click();
  await button("Schedule Event").click();
  await expect(page.locator("#event-title")).toBeFocused();
  await escape();
  await expect(button("Schedule Event")).toBeFocused();
  const dateTrigger = page
    .getByRole("button", { name: /Add task or event on/ })
    .first();
  await dateTrigger.click();
  await expect(page.getByRole("dialog").getByLabel(/Task Title/)).toBeFocused();
  await escape();
  await expect(dateTrigger).toBeFocused();
  await visit("Expenses");
  await button("Log Expense").first().click();
  const choose = button("Choose Receipt");
  await choose.scrollIntoViewIfNeeded();
  await expect
    .poll(
      async () =>
        await choose.evaluate((el) => {
          const footer = el
            .closest("form")!
            .querySelector(".app-dialog-footer")!;
          return (
            el.getBoundingClientRect().bottom <=
            footer.getBoundingClientRect().top
          );
        }),
    )
    .toBe(true);
  // Use a synthetic paste event so no user clipboard or native file picker is involved.
  await page.evaluate(async () => {
    const canvas = document.createElement("canvas");
    canvas.width = 1100;
    canvas.height = 340;
    const ctx = canvas.getContext("2d")!;
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = "#111";
    ctx.font = "42px Arial";
    ["Example Receipt", "Date: Nov 22, 2026", "Amount Paid: $42.50"].forEach(
      (line, index) => ctx.fillText(line, 30, 65 + index * 68),
    );
    const image = await new Promise<Blob>((resolve) =>
      canvas.toBlob((blob) => resolve(blob!)),
    );
    const data = new DataTransfer();
    data.items.add(new File([image], "example.png", { type: "image/png" }));
    window.dispatchEvent(new ClipboardEvent("paste", { clipboardData: data }));
  });
  const results = page.getByRole("dialog").getByText(/Auto-filled/);
  await expect(results).toBeVisible();
  await results.scrollIntoViewIfNeeded();
  await expect(results).toBeInViewport({ ratio: 1 });
  await expect(button("Save Expense")).toBeInViewport({ ratio: 1 });
  expect(
    await results.evaluate(
      (el) =>
        el.getBoundingClientRect().bottom <=
        el
          .closest("form")!
          .querySelector(".app-dialog-footer")!
          .getBoundingClientRect().top,
    ),
  ).toBe(true);
  await escape();
  await visit("Catalog");
  await button("New Item").first().click();
  for (const name of [/Category/, /Currency/, /Pricing Unit/]) {
    await expect(
      page.getByRole("dialog").getByRole("combobox", { name }),
    ).toBeVisible();
  }
});

test("selection is scoped to filters and pages with the 200 PDF boundary", async () => {
  const db = new DatabaseSync(path.join(directory, "billflow.db"));
  try {
    db.exec(`PRAGMA busy_timeout=5000;
      BEGIN;
      WITH RECURSIVE n(i) AS (SELECT 1 UNION ALL SELECT i+1 FROM n WHERE i<200)
      INSERT INTO invoices(id,code,client_id,title,client_snapshot,business_snapshot,amount_cents,currency,issue_date,due_date,status)
        SELECT 'test-'||i,'BATCH-'||i,client_id,title,client_snapshot,business_snapshot,amount_cents,currency,issue_date,due_date,status
        FROM invoices,n WHERE code='HALF-01';
      INSERT INTO invoice_items(id,invoice_id,description,quantity,unit_price_cents,position)
        SELECT 'item-'||id,id,title,1,amount_cents,0 FROM invoices WHERE id LIKE 'test-%';
      COMMIT;`);
  } finally {
    db.close();
  }
  await page.reload();
  await visit("Invoices");
  const select = page.getByLabel("Select invoices on this page");
  await select.check();
  await expect(page.getByText(/50 selected/)).toBeVisible();
  await page
    .getByRole("navigation", { name: "Invoice pages" })
    .getByText("Next")
    .click();
  await expect(page.getByText(/50 selected.*50 on other pages/)).toBeVisible();
  await select.check();
  await button("Select all 201 matching").click();
  await expect(button("Export PDFs (max 200)")).toBeDisabled();
  const search = page.getByLabel("Search invoices and clients");
  await search.fill("BATCH-");
  await expect(button("Clear selection")).toHaveCount(0);
  await select.check();
  await button("Select all 200 matching").click();
  await expect(button("Export PDFs")).toBeEnabled();
  await search.fill("Zephyr");
  await expect(page.getByTitle("Actions for HALF-01")).toBeVisible();
  await expect(button("Clear selection")).toHaveCount(0);
  await button("Search workspace").click();
  await page.getByLabel("Search workspace records and actions").fill("Zephyr");
  await expect(page.getByRole("option", { name: /HALF-01/ })).toBeVisible();
});

test("draft write failure leaves the catalog form available for retry", async () => {
  await visit("Catalog");
  await button("New Item").first().click();
  const input = page.getByLabel(/Item Title/);
  await input.fill("Retry service");
  // A directory at the temporary profile's draft path makes the atomic rename fail.
  const file = path.join(directory, "billflow.db.draft-catalog.json");
  fs.mkdirSync(file);
  await escape();
  await expect(page.getByText(/Draft could not be saved/)).toBeVisible();
  await expect(input).toHaveValue("Retry service");
  fs.rmdirSync(file);
  await escape();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  expect(JSON.parse(fs.readFileSync(file, "utf8")).newTitle).toBe(
    "Retry service",
  );
  await page.reload();
  await button("New Item").first().click();
  await button("Restore").click();
  await expect(input).toHaveValue("Retry service");
});

test("restoring an invoice checks codes reserved in Trash and keeps its custom advance", async () => {
  await visit("Invoices");
  await page.getByTitle("Actions for HALF-01").click();
  await page.getByRole("menuitem", { name: "Duplicate as Draft" }).click();
  const dialog = page.getByRole("dialog");
  const code = dialog.getByLabel(/Invoice Code/i);
  await code.fill("RESERVED-7");
  await dialog.getByLabel("Deposit (%)").fill("33.333");
  await escape();
  await expect(dialog).toHaveCount(0);
  await page.evaluate(async () => {
    const api = window.billflow!;
    const [client] = await api.clients.list();
    const reserved = await api.invoices.create({
      clientId: client.id,
      code: "RESERVED-7",
      currency: "USD",
      amountCents: 1000,
    });
    await api.invoices.trash([reserved.id]);
  });
  await button("New Invoice").first().click();
  await button("Restore").click();
  await expect(page.getByText(/original code is in use/)).toBeVisible();
  await expect(code).not.toHaveValue("RESERVED-7");
  await expect(dialog.getByLabel("Deposit (%)")).toHaveValue("33.333");
  const next = await code.inputValue();
  await button("Save draft").click();
  await expect
    .poll(async () =>
      page.evaluate(
        async (value) =>
          (await window.billflow!.invoices.list()).find(
            (i) => i.code === value,
          ),
        next,
      ),
    )
    .toMatchObject({
      status: "DRAFT",
      advanceCents: 33333,
      amountCents: 100000,
    });
});

test("second-line search refreshes after edits and respects the switched profile", async () => {
  await visit("Invoices");
  await page.evaluate(async () => {
    const api = window.billflow!;
    const [invoice] = await api.invoices.list();
    await api.invoices.update(invoice.id, {
      items: [
        { description: "Site", quantity: 1, unitPriceCents: 80000 },
        { description: "Amethyst QA", quantity: 1, unitPriceCents: 20000 },
      ],
    });
  });
  await page.getByLabel("Search invoices and clients").fill("Amethyst");
  await expect(page.getByTitle("Actions for HALF-01")).toBeVisible();
  await button("Search workspace").click();
  const search = page.getByRole("combobox", {
    name: "Search workspace records and actions",
  });
  await search.fill("Amethyst");
  await expect(page.getByRole("option", { name: /HALF-01/ })).toBeVisible();
  await escape();
  await page.evaluate(async () => {
    const api = window.billflow!;
    const { profiles } = await api.profiles.create({
      name: "Different studio",
      role: "consulting",
      seedRoleCatalog: false,
    });
    await api.profiles.switch(
      profiles.find((profile) => profile.name === "Different studio")!.id,
    );
  });
  await page.reload();
  await expect(page.getByRole("main")).toBeVisible();
  await button("Search workspace").click();
  await search.fill("Amethyst");
  await expect(page.getByRole("option", { name: /HALF-01/ })).toHaveCount(0);
  expect(
    await page.evaluate(() => window.billflow!.invoices.list()),
  ).toHaveLength(0);
});
