// Run after npm run build. Uses only an isolated temporary profile.
import { _electron } from "@playwright/test";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";

const directory = fs.mkdtempSync(path.join(os.tmpdir(), "billflow-benchmark-"));
const env = {
  ...process.env,
  TEST_PROD_BUILD: "1",
  BILLFLOW_USER_DATA: directory,
  BILLFLOW_VERIFY_HIDDEN: "1",
  BILLFLOW_DISABLE_NATIVE_CALENDAR: "1",
  BILLFLOW_DISABLE_RATE_FETCH: "1",
};
delete env.ELECTRON_RUN_AS_NODE;
let app;
try {
  app = await _electron.launch({
    args: ["--use-mock-keychain", process.cwd()],
    env,
  });
  const page = await app.firstWindow();
  await page.waitForFunction(() => window.billflow?.profiles !== undefined);
  await page.evaluate(async (dir) => {
    const api = window.billflow;
    await api.profiles.completeOnboarding({
      studioName: "Benchmark",
      defaultCurrency: "USD",
      profiles: [
        {
          name: "Benchmark",
          role: "software-engineering",
          subtitle: "Test",
          avatar: "code",
          accent: "blue",
          defaultCurrency: "USD",
          invoicePrefix: "INV-",
          seedRoleCatalog: true,
        },
      ],
    });
    await api.settings.update({
      pdfExportDirectory: dir,
      businessName: "Test studio",
    });
    const c = await api.clients.create({
      name: "Example Client",
      email: "demo@example.invalid",
      currency: "USD",
    });
    for (let i = 0; i < 4; i++)
      await api.invoices.create({
        clientId: c.id,
        code: "EX-" + i,
        title: "Sample website",
        amountCents: 23500,
        currency: "USD",
        dueDate: "2030-12-23",
      });
  }, directory);
  const measure = () =>
    page.evaluate(async () => {
      const datasets = [
        "clients",
        "invoices",
        "settings",
        "vendors",
        "catalogItems",
        "tasks",
        "trackingOffers",
        "expenses",
        "workOrders",
      ];
      const samples = [];
      let snapshot;
      for (let i = 0; i < 8; i++) {
        const start = performance.now();
        snapshot = await window.billflow.workspace.snapshot(datasets, true);
        if (i) samples.push(performance.now() - start);
      }
      return {
        invoices: snapshot.invoices.length,
        medianMs: samples.sort((a, b) => a - b)[3].toFixed(1),
        jsonCharacters: JSON.stringify(snapshot).length,
      };
    });
  const baseline = await measure();
  const db = new DatabaseSync(path.join(directory, "billflow.db"), {
    open: true,
  });
  try {
    db.exec(`PRAGMA busy_timeout=5000;
      BEGIN;
      WITH RECURSIVE n(i) AS (SELECT 1 UNION ALL SELECT i+1 FROM n WHERE i<5000)
      INSERT INTO invoices(id,code,client_id,title,client_snapshot,business_snapshot,amount_cents,currency,issue_date,due_date,status)
        SELECT 'bench-'||i,'BENCH-'||i,client_id,title,client_snapshot,business_snapshot,amount_cents,currency,issue_date,due_date,status
        FROM invoices,n WHERE code='EX-0';
      INSERT INTO invoice_items(id,invoice_id,description,quantity,unit_price_cents,position)
        SELECT 'item-'||id,id,title,1,amount_cents,0 FROM invoices WHERE id LIKE 'bench-%';
      COMMIT;`);
  } finally {
    db.close();
  }
  const large = await measure();
  if (large.invoices !== 5004) throw Error("Incomplete benchmark fixture");
  console.table([baseline, large, await measure()]);
} finally {
  await app?.close();
  fs.rmSync(directory, { recursive: true, force: true });
}
