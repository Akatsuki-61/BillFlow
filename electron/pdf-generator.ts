import { randomUUID } from "node:crypto";
import { escapeHtml } from "./pdf-templates/helpers";
import * as electron from "electron";
import {
  buildInvoiceHtmlGeometricTeal,
  buildInvoiceHtmlExecutiveWave,
  buildInvoiceHtmlScarletModern,
  buildInvoiceHtmlApexOrange,
  buildInvoiceHtmlNoirCrimson,
  InvoicePdfPayload,
  InvoicePdfItem,
} from "./pdf-templates";

export type { InvoicePdfPayload, InvoicePdfItem };
export {
  buildInvoiceHtmlGeometricTeal,
  buildInvoiceHtmlExecutiveWave,
  buildInvoiceHtmlScarletModern,
  buildInvoiceHtmlApexOrange,
  buildInvoiceHtmlNoirCrimson,
};

export interface WorkOrderPdfPayload {
  voucherNumber: string;
  template?: string;
  scope: string;
  feeCents: number;
  items?: InvoicePdfItem[] | null;
  discountCents?: number;
  paidCents?: number;
  payoutDueDate?: string | null;
  paypalUrl?: string | null;
  stripeUrl?: string | null;
  currency: string;
  status: string;
  payoutStatus: string;
  dueDate?: string | null;
  createdAt?: string | null;
  completedAt?: string | null;
  paidAt?: string | null;
  deliveryUrl?: string | null;
  notes?: string | null;
  vendor: {
    name: string;
    billingAddress?: string | null;
    paymentDetails?: string | null;
    service?: string;
    email?: string | null;
    phone?: string | null;
  };
  task?: {
    title?: string;
    category?: string;
  };
  parentInvoice?: {
    code?: string;
    clientName?: string;
  };
  business: {
    businessName?: string | null;
    professionalTitle?: string | null;
    email?: string | null;
    phone?: string | null;
    website?: string | null;
    address?: string | null;
    taxId?: string | null;
    paymentDetails?: string | null;
    signatureData?: string | null;
  };
}

export function buildInvoiceHtml(data: InvoicePdfPayload): string {
  const builder =
    data.template === "executive-wave"
      ? buildInvoiceHtmlExecutiveWave
      : data.template === "scarlet-modern"
        ? buildInvoiceHtmlScarletModern
        : data.template === "apex-orange"
          ? buildInvoiceHtmlApexOrange
          : data.template === "noir-crimson"
            ? buildInvoiceHtmlNoirCrimson
            : buildInvoiceHtmlGeometricTeal;
  let html = builder(data);
  const signature = data.business.signatureData;
  const validSignature =
    signature &&
    /^data:image\/(?:png|jpeg|webp);base64,[a-zA-Z0-9+/=]+$/.test(signature);
  const supplement = `<section class="invoice-supplement" style="position:relative;z-index:3;margin:20px 36px;break-inside:avoid;font-size:11px">
    ${data.template === "noir-crimson" && data.client.billingAddress ? `<p><strong>Billing address</strong><br>${escapeHtml(data.client.billingAddress)}</p>` : ""}
    ${data.template === "noir-crimson" && data.paymentUrl ? `<p><a style="color:inherit;text-decoration:underline" href="${escapeHtml(data.paymentUrl)}">Payment link: ${escapeHtml(data.paymentUrl)}</a></p>` : ""}
    ${validSignature ? `<div><img alt="Authorized signature" src="${signature}" style="display:block;width:144px;height:44px;background:#fff;border-radius:4px;padding:4px;object-fit:contain"><small>Authorized signature</small></div>` : ""}
  </section>`;
  if (
    validSignature ||
    (data.template === "noir-crimson" &&
      (data.client.billingAddress || data.paymentUrl))
  ) {
    const footer =
      /<div class="(?:footer-row|footer-container|footer-bar|footer-contact|contact-footer)[^"]*"/;
    html = footer.test(html)
      ? html.replace(footer, (match) => supplement + match)
      : html.replace("</body>", () => `${supplement}</body>`);
  }
  if (data.items.length >= 10)
    html = html.replace("<body>", () => '<body data-invoice-pagination="true">');
  const printStyle = `<style data-invoice-print>@media print {
    table { break-inside:auto; } thead { display:table-header-group; }
    tr, .table-row { break-inside:avoid; page-break-inside:avoid; }
    .totals, .totals-section, .totals-wrapper, .summary-section, .totals-grid, .summary-grid, .invoice-supplement { break-inside:avoid; }
    body[data-invoice-pagination] { height:auto !important; min-height:1122px; max-height:none !important; overflow:visible !important; display:block !important; }
    body[data-invoice-pagination] .body-content, body[data-invoice-pagination] .doc-content, body[data-invoice-pagination] .main-content, body[data-invoice-pagination] .content, body[data-invoice-pagination] .page { height:auto !important; min-height:0 !important; overflow:visible !important; display:block !important; }
    body[data-invoice-pagination] .bottom-right-svg, body[data-invoice-pagination] .bottom-decoration, body[data-invoice-pagination] .bottom-shape, body[data-invoice-pagination] .footer-svg { display:none !important; }
    body[data-invoice-pagination] .footer-row, body[data-invoice-pagination] .footer-container, body[data-invoice-pagination] .footer-bar, body[data-invoice-pagination] .footer-contact, body[data-invoice-pagination] .contact-footer, body[data-invoice-pagination] .footer-content { position:relative !important; bottom:auto !important; height:auto !important; margin-top:24px !important; break-inside:avoid; }
  }</style>`;
  return html.replace("</head>", () => `${printStyle}</head>`);
}

const PDF_IDLE_DESTROY_MS = 30_000;
const PDF_RENDER_TIMEOUT_MS = 20_000;
const PDF_CSP_HEADER =
  "default-src 'none'; style-src 'unsafe-inline'; font-src data:; img-src data:; script-src 'none'";

let pooledPdfWindow: electron.BrowserWindow | null = null;
let idleDestroyTimer: ReturnType<typeof setTimeout> | null = null;
let pdfRenderQueue: Promise<unknown> = Promise.resolve();
let pdfSession: electron.Session | null = null;
let pdfProtocolRegistered = false;
const pendingHtmlDocs = new Map<string, string>();

function clearIdleDestroyTimer() {
  if (idleDestroyTimer) {
    clearTimeout(idleDestroyTimer);
    idleDestroyTimer = null;
  }
}

function scheduleIdleDestroy() {
  clearIdleDestroyTimer();
  idleDestroyTimer = setTimeout(() => {
    idleDestroyTimer = null;
    if (pooledPdfWindow && !pooledPdfWindow.isDestroyed()) {
      pooledPdfWindow.destroy();
    }
    pooledPdfWindow = null;
  }, PDF_IDLE_DESTROY_MS);
  idleDestroyTimer.unref?.();
}

function resetPooledPdfWindow() {
  clearIdleDestroyTimer();
  if (pooledPdfWindow && !pooledPdfWindow.isDestroyed()) {
    pooledPdfWindow.destroy();
  }
  pooledPdfWindow = null;
}

export function destroyPdfWindowPool() {
  pendingHtmlDocs.clear();
  resetPooledPdfWindow();
}

function ensurePdfSession(): electron.Session {
  if (!pdfSession) {
    pdfSession = electron.session.fromPartition("billflow-pdf-render", {
      cache: false,
    });
  }
  if (!pdfProtocolRegistered) {
    pdfProtocolRegistered = true;
    pdfSession.webRequest.onBeforeRequest(
      { urls: ["http://*/*", "https://*/*", "ws://*/*", "wss://*/*", "file://*/*"] },
      (_details, callback) => callback({ cancel: true }),
    );
    pdfSession.protocol.handle("billflow-pdf", (req) => {
      try {
        const url = new URL(req.url);
        if (url.hostname !== "render") {
          return new Response("Not found", { status: 404 });
        }
        const token = url.pathname.replace(/^\/+/, "");
        const html = pendingHtmlDocs.get(token);
        if (!html) {
          return new Response("Not found", { status: 404 });
        }
        pendingHtmlDocs.delete(token);
        return new Response(html, {
          status: 200,
          headers: {
            "Content-Type": "text/html; charset=utf-8",
            "Content-Security-Policy": PDF_CSP_HEADER,
          },
        });
      } catch {
        return new Response("Bad request", { status: 400 });
      }
    });
  }
  return pdfSession;
}

function getOrCreatePdfWindow(): electron.BrowserWindow {
  if (pooledPdfWindow && !pooledPdfWindow.isDestroyed()) {
    return pooledPdfWindow;
  }
  const activeSession = ensurePdfSession();
  const win = new electron.BrowserWindow({
    show: false,
    width: 794,
    height: 1123,
    webPreferences: {
      session: activeSession,
      offscreen: true,
      nodeIntegration: false,
      contextIsolation: true,
      sandbox: true,
      javascript: true,
    },
  });
  win.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
  win.webContents.on("will-navigate", (event, url) => {
    if (!url.startsWith("billflow-pdf://render/")) {
      event.preventDefault();
    }
  });
  win.webContents.on("render-process-gone", () => {
    if (pooledPdfWindow === win) pooledPdfWindow = null;
  });
  win.on("closed", () => {
    if (pooledPdfWindow === win) pooledPdfWindow = null;
  });
  pooledPdfWindow = win;
  return win;
}

function withRenderTimeout<T>(task: Promise<T>): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => {
      reject(new Error("Timed out waiting for PDF generation."));
    }, PDF_RENDER_TIMEOUT_MS);
    task.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      (err) => {
        clearTimeout(timer);
        reject(err);
      },
    );
  });
}

async function renderPdfWithPooledWindow(
  document: string,
  margins: number,
): Promise<Buffer> {
  clearIdleDestroyTimer();
  const token = randomUUID();
  const html = document.replace(
    "<head>",
    `<head><meta http-equiv="Content-Security-Policy" content="${PDF_CSP_HEADER}">`,
  );
  pendingHtmlDocs.set(token, html);
  try {
    const win = getOrCreatePdfWindow();
    return await withRenderTimeout(
      (async () => {
        await win.loadURL(`billflow-pdf://render/${token}`);
        await win.webContents.executeJavaScript(
          `Promise.all([document.fonts.ready, ...Array.from(document.images, image => image.complete ? Promise.resolve() : new Promise((resolve) => { image.onload=resolve; image.onerror=resolve; }))]).then(() => true)`,
        );
        await win.webContents.executeJavaScript(
          `if (document.querySelector("[data-invoice-print]") && (document.body.scrollHeight > 1124 || document.body.dataset.invoicePagination)) {
            document.body.dataset.invoicePagination = "true";
            const continuation = document.createElement("style");
            continuation.textContent = "@page { margin:12mm 0; } @page:first { margin:0; }";
            document.head.append(continuation);
          } true`,
        );
        const pdfBytes = await win.webContents.printToPDF({
          printBackground: true,
          displayHeaderFooter: margins > 0,
          headerTemplate: "<span></span>",
          footerTemplate:
            '<div style="width:100%;text-align:center;font:9px sans-serif;color:#435665"><span class="pageNumber"></span> / <span class="totalPages"></span></div>',
          pageSize: "A4",
          margins: {
            top: margins,
            bottom: margins,
            left: margins,
            right: margins,
          },
        });
        return Buffer.from(pdfBytes);
      })(),
    );
  } catch (error) {
    resetPooledPdfWindow();
    throw error;
  } finally {
    pendingHtmlDocs.delete(token);
    if (pooledPdfWindow && !pooledPdfWindow.isDestroyed()) {
      scheduleIdleDestroy();
    }
  }
}

export async function generateInvoiceHtmlPdfBuffer(
  data: InvoicePdfPayload,
): Promise<Buffer> {
  if (!electron?.BrowserWindow) return generateInvoicePdfBuffer(data);
  return printLocalPdf(buildInvoiceHtml(data));
}

export async function printLocalPdf(
  document: string,
  margins = 0,
): Promise<Buffer> {
  const run = pdfRenderQueue.then(() =>
    renderPdfWithPooledWindow(document, margins),
  );
  pdfRenderQueue = run.then(
    () => undefined,
    () => undefined,
  );
  return run;
}

export async function generateInvoicePdfBuffer(
  data: InvoicePdfPayload,
): Promise<Buffer> {
  if (electron?.BrowserWindow) {
    return printLocalPdf(buildInvoiceHtml(data));
  }
  const { generateInvoicePdfBufferFallback } = await import("./pdf-fallback");
  return generateInvoicePdfBufferFallback(data);
}

/**
 * Converts a WorkOrderPdfPayload into BillFlow's shared InvoicePdfPayload so
 * vendor vouchers reuse all 5 Invoice Design Templates (with "VOUCHER" labels,
 * vendor recipient info, business signature, and auto-synthesized line item).
 */
export function workOrderToInvoicePdfPayload(
  data: WorkOrderPdfPayload,
): InvoicePdfPayload {
  const paidCents = data.paidCents ?? 0;
  const discountCents = data.discountCents ?? 0;
  const items: InvoicePdfItem[] =
    data.items && data.items.length > 0
      ? data.items
      : [
          {
            description: data.scope?.trim() || "Contractor Deliverable",
            quantity: 1,
            unitPriceCents: data.feeCents + discountCents,
          },
        ];

  const noteLines: string[] = [];
  if (data.parentInvoice?.code) {
    noteLines.push(
      `Client Invoice: ${data.parentInvoice.code}${data.parentInvoice.clientName ? ` (${data.parentInvoice.clientName})` : ""}`,
    );
  }
  if (data.task?.title && data.task.title !== data.scope) {
    noteLines.push(`Task: ${data.task.title}`);
  }
  if (data.deliveryUrl) {
    noteLines.push(`Delivery: ${data.deliveryUrl}`);
  }
  if (data.paypalUrl && data.stripeUrl) {
    noteLines.push(`Stripe: ${data.stripeUrl}`);
  }
  if (data.vendor.paymentDetails?.trim()) {
    noteLines.push(
      `Vendor Payment Details:\n${data.vendor.paymentDetails.trim()}`,
    );
  }
  if (data.notes?.trim()) {
    noteLines.push(data.notes.trim());
  }

  const issueDate = (
    data.paidAt ||
    data.completedAt ||
    data.createdAt ||
    new Date().toISOString()
  ).slice(0, 10);

  return {
    documentKind: "voucher",
    documentTitle: "VOUCHER",
    code: `VND-INV-${data.voucherNumber}`,
    issueDate,
    dueDate: data.payoutDueDate || data.dueDate || null,
    currency: data.currency,
    status: data.payoutStatus === "PAID" ? "PAID" : "UNPAID",
    template: data.template || "geometric-teal",
    items,
    discountCents,
    taxCents: 0,
    advanceCents: 0,
    amountCents: data.feeCents,
    paidCents,
    paymentUrl: data.paypalUrl || data.stripeUrl || null,
    publicTerms: noteLines.length > 0 ? noteLines.join("\n") : null,
    client: {
      name: data.vendor.name,
      billingAddress: data.vendor.billingAddress ?? null,
      email: data.vendor.email ?? undefined,
      contactPerson: data.vendor.service || undefined,
      phone: data.vendor.phone ?? undefined,
    },
    business: {
      businessName: data.business.businessName,
      professionalTitle: data.business.professionalTitle,
      email: data.business.email,
      phone: data.business.phone,
      website: data.business.website,
      address: data.business.address,
      taxId: data.business.taxId ?? null,
      paymentDetails: data.vendor.paymentDetails?.trim()
        ? null
        : (data.business.paymentDetails ?? null),
      signatureData: data.business.signatureData ?? null,
    },
  };
}

/** Renders the HTML document for a vendor payable voucher using the active invoice template. */
export function buildWorkOrderHtml(data: WorkOrderPdfPayload): string {
  return buildInvoiceHtml(workOrderToInvoicePdfPayload(data));
}

/** Prints a vendor voucher PDF via Electron's pooled Chromium window (or pdf-lib fallback in tests). */
export async function generateWorkOrderPdfBuffer(
  data: WorkOrderPdfPayload,
): Promise<Buffer> {
  if (electron?.BrowserWindow) {
    return printLocalPdf(buildWorkOrderHtml(data));
  }
  const { generateWorkOrderPdfFallback } = await import("./pdf-fallback");
  return generateWorkOrderPdfFallback(data);
}
