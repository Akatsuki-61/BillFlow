import {
  escapeHtml,
  formatMoney,
  getDocumentLabels,
  isSafeSignatureDataUrl,
  normalizeTemplateId,
} from "./helpers";
import type {
  InvoicePdfItem,
  InvoicePdfPayload,
  RenderedInvoiceTemplate,
  RenderInvoiceOptions,
} from "./types";

const DEFAULT_ITEM: InvoicePdfItem = {
  description: "Professional Services & Development Sprint",
  quantity: 1,
  unitPriceCents: 0,
};

function getDisplayItems(data: InvoicePdfPayload): InvoicePdfItem[] {
  if (data.items && data.items.length > 0) return data.items;
  return [{ ...DEFAULT_ITEM, unitPriceCents: data.amountCents }];
}

function getFinancials(data: InvoicePdfPayload) {
  const items = getDisplayItems(data);
  const subtotalCents =
    data.items && data.items.length > 0
      ? data.items.reduce((sum, it) => sum + it.quantity * it.unitPriceCents, 0)
      : data.amountCents;
  const paidCents = data.paidCents || 0;
  const balanceDueCents = Math.max(0, data.amountCents - paidCents);
  return { items, subtotalCents, paidCents, balanceDueCents };
}

function safePaymentLinkHtml(paymentUrl?: string | null, label = "Pay online", style = ""): string {
  const raw = paymentUrl?.trim();
  if (!raw) return "";
  if (!/^https?:\/\//i.test(raw)) return "";
  const escaped = escapeHtml(raw);
  const styleAttr = style ? ` style="${style}"` : "";
  return `<a href="${escaped}"${styleAttr}>${label}</a>`;
}

function renderSupplement(
  data: InvoicePdfPayload,
  opts: { includeClientMeta?: boolean; margin?: string; dark?: boolean } = {},
): string {
  const sig = data.business.signatureData;
  const validSignature = isSafeSignatureDataUrl(sig);
  const includeClientMeta = Boolean(opts.includeClientMeta);
  const billingAddress = includeClientMeta ? data.client.billingAddress?.trim() : "";
  const paymentLink = includeClientMeta
    ? safePaymentLinkHtml(
        data.paymentUrl,
        "Pay online",
        "color:inherit;text-decoration:underline;font-weight:700",
      )
    : "";

  if (!validSignature && !billingAddress && !paymentLink) return "";

  const margin = opts.margin ?? "16px 48px 12px";
  const textColor = opts.dark ? "#E4E4E7" : "#334155";
  const subColor = opts.dark ? "#A1A1AA" : "#64748B";
  return `<section class="invoice-supplement" style="position:relative;z-index:3;margin:${margin};display:flex;flex-wrap:wrap;align-items:flex-end;justify-content:space-between;gap:16px;break-inside:avoid;font-size:11px;color:${textColor};">
    <div style="display:flex;flex-direction:column;gap:6px;">
      ${billingAddress ? `<p style="margin:0;white-space:pre-line"><strong>Billing address</strong><br>${escapeHtml(billingAddress)}</p>` : ""}
      ${paymentLink ? `<p style="margin:0;">${paymentLink}</p>` : ""}
    </div>
    ${
      validSignature
        ? `<figure style="margin:0;flex-shrink:0;text-align:right;"><img alt="Invoice signature" src="${sig}" style="display:block;width:144px;height:44px;background:#fff;border-radius:4px;padding:4px;object-fit:contain"><figcaption style="margin-top:4px;font-size:10px;color:${subColor};">Authorized signature</figcaption></figure>`
        : ""
    }
  </section>`;
}

const PRINT_PAGINATION_CSS = `@media print {
  table { break-inside: auto; }
  thead { display: table-header-group; }
  tr, .table-row { break-inside: avoid; page-break-inside: avoid; }
  .totals, .totals-section, .totals-wrapper, .summary-section, .totals-grid, .summary-grid, .two-columns, .invoice-supplement { break-inside: avoid; }
  body[data-invoice-pagination] { height: auto !important; min-height: 1123px; max-height: none !important; overflow: visible !important; }
  body[data-invoice-pagination] .inv-page,
  body[data-invoice-pagination] .body-content,
  body[data-invoice-pagination] .doc-content,
  body[data-invoice-pagination] .main-content,
  body[data-invoice-pagination] .content,
  body[data-invoice-pagination] .page { height: auto !important; min-height: 0 !important; overflow: visible !important; display: block !important; }
  body[data-invoice-pagination] .page-decor-bottom { display: none !important; }
  body[data-invoice-pagination] .footer-row,
  body[data-invoice-pagination] .footer-container,
  body[data-invoice-pagination] .footer-bar,
  body[data-invoice-pagination] .footer-contact,
  body[data-invoice-pagination] .contact-footer,
  body[data-invoice-pagination] .footer-content { position: relative !important; bottom: auto !important; margin-top: 24px !important; break-inside: avoid; }
}`;

function baseRootCss(
  mode: "pdf" | "preview",
  fontCss: string,
  fontFamily: string,
  bg: string,
  color: string,
): string {
  const rootSelector = mode === "preview" ? ":host" : "html, body";
  const pageSelector = mode === "preview" ? ".inv-page" : "body";
  return `
    ${fontCss}
    @page { size: A4 portrait; margin: 0; }
    * { box-sizing: border-box; -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; }
    ${rootSelector} {
      margin: 0;
      padding: 0;
      background: ${bg};
      color: ${color};
      display: block;
    }
    ${pageSelector} {
      margin: 0;
      padding: 0;
      background: ${bg};
      width: 794px;
      min-height: 1123px;
      height: auto;
      font-family: ${fontFamily};
      color: ${color};
      position: relative;
      display: flex;
      flex-direction: column;
      -webkit-font-smoothing: antialiased;
    }
    .inv-page {
      width: 794px;
      min-height: 1123px;
      height: auto;
      background: ${bg};
      color: ${color};
      position: relative;
      display: flex;
      flex-direction: column;
    }
  `;
}

function renderGeometricTeal(
  data: InvoicePdfPayload,
  options: RenderInvoiceOptions,
): RenderedInvoiceTemplate {
  const mode = options.mode ?? "pdf";
  const labels = getDocumentLabels(data);
  const { items, subtotalCents, paidCents, balanceDueCents } = getFinancials(data);
  const logoSrc = options.logoSrc || "";

  const itemsRows = items
    .map(
      (it, idx) => `
      <tr>
        <td class="td-num">${idx + 1}</td>
        <td class="td-desc">${escapeHtml(it.description)}</td>
        <td class="td-price">${formatMoney(it.unitPriceCents, data.currency)}</td>
        <td class="td-qty">${it.quantity}</td>
        <td class="td-total">${formatMoney(it.quantity * it.unitPriceCents, data.currency)}</td>
      </tr>`,
    )
    .join("");

  const styles = `
    ${baseRootCss(
      mode,
      options.fontCss ?? "",
      "'Nunito', ui-rounded, 'SF Pro Rounded', 'Segoe UI Rounded', sans-serif",
      "#FFFFFF",
      "#1F262E",
    )}
    .top-left-svg { position: absolute; top: 0; left: 0; width: 440px; height: 350px; pointer-events: none; z-index: 1; }
    .brand-banner { position: absolute; top: 70px; left: 0; height: 84px; max-width: 335px; display: flex; align-items: center; padding-left: 36px; padding-right: 20px; z-index: 2; }
    .brand-logo { width: 32px; height: 32px; object-fit: contain; margin-right: 12px; flex-shrink: 0; }
    .brand-name { color: #FFFFFF; font-size: 16px; font-weight: 800; letter-spacing: 0.5px; line-height: 1.2; text-transform: uppercase; }
    .brand-title { color: #CBD5E1; font-size: 9.5px; font-weight: 700; letter-spacing: 1.2px; text-transform: uppercase; margin-top: 3px; }
    .doc-content { position: relative; z-index: 3; padding: 36px 48px; flex: 1; display: flex; flex-direction: column; }
    .header-row { display: flex; justify-content: space-between; align-items: flex-start; margin-top: 130px; padding-bottom: 24px; }
    .contact-info { font-size: 11.5px; color: #718096; line-height: 1.6; }
    .invoice-title-block { text-align: right; }
    .invoice-title { font-size: 42px; font-weight: 900; letter-spacing: 1.5px; color: #00A887; line-height: 1; text-transform: uppercase; }
    .meta-table { margin-top: 12px; font-size: 12px; }
    .meta-row { display: flex; justify-content: flex-end; gap: 16px; margin-bottom: 4px; }
    .meta-label { color: #718096; font-weight: 700; }
    .meta-val { color: #1F262E; font-weight: 800; min-width: 95px; text-align: right; }
    .status-badge { display: inline-block; padding: 3px 12px; border-radius: 9999px; font-size: 10px; font-weight: 800; letter-spacing: 0.8px; text-transform: uppercase; color: #00A887; background: rgba(0, 168, 135, 0.1); border: 1px solid rgba(0, 168, 135, 0.3); margin-top: 6px; }
    .items-table { width: 100%; border-collapse: collapse; margin-top: 16px; }
    .items-table th { border-bottom: 2px solid #00A887; padding: 10px 8px; font-size: 11px; font-weight: 900; letter-spacing: 0.8px; text-transform: uppercase; color: #00A887; text-align: left; }
    .items-table td { padding: 14px 8px; border-bottom: 1px solid #E2E8F0; font-size: 12px; vertical-align: top; }
    .td-num { width: 44px; color: #718096; font-weight: 700; }
    .td-desc { color: #1F262E; font-weight: 700; }
    .td-price { text-align: right; width: 110px; color: #1F262E; font-weight: 700; }
    .td-qty { text-align: center; width: 60px; color: #718096; font-weight: 700; }
    .td-total { text-align: right; width: 120px; color: #1F262E; font-weight: 900; }
    .two-columns { display: grid; grid-template-columns: 1.2fr 1.6fr; gap: 32px; margin-top: 32px; padding-top: 16px; border-top: 1px solid #E2E8F0; }
    .col-heading { font-size: 12px; font-weight: 900; color: #00A887; margin-bottom: 8px; text-transform: uppercase; letter-spacing: 0.5px; }
    .client-name { font-size: 13.5px; font-weight: 800; color: #1F262E; margin-bottom: 3px; }
    .col-body { font-size: 11.5px; color: #718096; line-height: 1.5; }
    .totals-card { text-align: right; font-size: 12px; }
    .totals-row { display: flex; justify-content: flex-end; gap: 20px; margin-bottom: 6px; color: #718096; font-weight: 700; }
    .totals-row .val { min-width: 90px; color: #1F262E; font-weight: 800; }
    .totals-divider { border-top: 2px solid #00A887; margin: 8px 0; }
    .final-total-row { display: flex; justify-content: flex-end; align-items: baseline; gap: 16px; margin-top: 4px; margin-bottom: 8px; }
    .final-total-label { font-size: 15px; font-weight: 900; color: #00A887; text-transform: uppercase; letter-spacing: 0.5px; }
    .final-total-amount { font-size: 24px; font-weight: 900; color: #00A887; min-width: 120px; }
    .footer-row { margin-top: auto; padding-top: 24px; }
    .terms-block { max-width: 440px; }
    .terms-heading { font-size: 11.5px; font-weight: 900; color: #00A887; margin-bottom: 4px; }
    .terms-text { font-size: 10.5px; color: #718096; line-height: 1.5; }
    .thank-you { font-size: 11.5px; font-weight: 900; color: #1F262E; margin-top: 8px; }
    .bottom-right-svg { position: absolute; bottom: 0; right: 0; width: 200px; height: 180px; pointer-events: none; z-index: 1; }
  `;

  const bodyHtml = `<div class="inv-page">
    <svg class="top-left-svg" viewBox="0 0 440 350" fill="none" xmlns="http://www.w3.org/2000/svg">
      <path d="M 190 0 L 290 0 L 197 155 L 97 155 Z" fill="#6B7685" fill-opacity="0.35" />
      <path d="M 0 0 L 58 0 L 0 98 Z" fill="#38414D" />
      <path d="M 58 0 L 122 0 L 0 205 L 0 98 Z" fill="#006758" />
      <path d="M 122 0 L 190 0 L 0 320 L 0 205 Z" fill="#00A887" />
      <path d="M 0 70 L 378 70 L 328 155 L 0 155 Z" fill="#5A6577" />
      <path d="M 0 70 L 348 70 L 298 155 L 0 155 Z" fill="#222831" />
    </svg>
    <div class="brand-banner">
      ${logoSrc ? `<img src="${escapeHtml(logoSrc)}" class="brand-logo" alt="Logo" />` : ""}
      <div>
        <div class="brand-name">${escapeHtml(data.business.businessName || "")}</div>
        <div class="brand-title">${escapeHtml(data.business.professionalTitle || "SOFTWARE FREELANCING & CONSULTING")}</div>
      </div>
    </div>
    <svg class="bottom-right-svg page-decor-bottom" viewBox="0 0 200 180" fill="none" xmlns="http://www.w3.org/2000/svg">
      <path d="M 55 180 L 160 0 L 178 0 L 73 180 Z" fill="#5A6577" />
      <path d="M 73 180 L 178 0 L 200 0 L 200 36 L 105 180 Z" fill="#006758" />
      <path d="M 105 180 L 200 36 L 200 180 Z" fill="#00A887" />
    </svg>
    <div class="doc-content">
      <div class="header-row">
        <div class="contact-info">
          ${data.business.email ? `<div>${escapeHtml(data.business.email)}</div>` : ""}
          ${data.business.phone ? `<div>${escapeHtml(data.business.phone)}</div>` : ""}
          ${data.business.taxId ? `<div>Tax / Reg: ${escapeHtml(data.business.taxId)}</div>` : ""}
        </div>
        <div class="invoice-title-block">
          <div class="invoice-title">${escapeHtml(labels.title)}</div>
          <div class="meta-table">
            <div class="meta-row"><span class="meta-label">${escapeHtml(labels.codeLabel)}</span><span class="meta-val">${escapeHtml(data.code)}</span></div>
            <div class="meta-row"><span class="meta-label">Date:</span><span class="meta-val">${escapeHtml(data.issueDate)}</span></div>
            ${data.dueDate ? `<div class="meta-row"><span class="meta-label">${escapeHtml(labels.dueDateLabel)}</span><span class="meta-val">${escapeHtml(data.dueDate)}</span></div>` : ""}
          </div>
          <div><span class="status-badge">${escapeHtml(data.status.replace("_", " "))}</span></div>
        </div>
      </div>
      <table class="items-table">
        <thead>
          <tr>
            <th style="width: 44px;">No.</th>
            <th>Item Description</th>
            <th style="text-align: right; width: 110px;">Price</th>
            <th style="text-align: center; width: 60px;">Qty.</th>
            <th style="text-align: right; width: 120px;">Total</th>
          </tr>
        </thead>
        <tbody>${itemsRows}</tbody>
      </table>
      <div class="two-columns">
        <div>
          <div class="col-heading">${escapeHtml(labels.recipientHeading)}</div>
          <div class="client-name">${escapeHtml(data.client.name)}</div>
          ${data.client.billingAddress ? `<div style="white-space:pre-line;font-size:11.5px;color:#475569;">${escapeHtml(data.client.billingAddress)}</div>` : ""}
          ${data.paymentUrl ? `<div style="margin-top:4px;font-size:11.5px;">${safePaymentLinkHtml(data.paymentUrl, "Pay online", "color:#006758;text-decoration:underline;font-weight:700")}</div>` : ""}
          <div class="col-body">
            ${data.client.contactPerson ? `<div>${escapeHtml(data.client.contactPerson)}</div>` : ""}
            ${data.client.email ? `<div>${escapeHtml(data.client.email)}</div>` : ""}
            ${data.client.phone ? `<div>${escapeHtml(data.client.phone)}</div>` : ""}
          </div>
        </div>
        <div>
          <div class="totals-card">
            <div class="totals-row"><span>Sub Total:</span><span class="val">${formatMoney(subtotalCents, data.currency)}</span></div>
            ${data.discountCents ? `<div class="totals-row" style="color: #E11D48;"><span>Discount:</span><span class="val">-${formatMoney(data.discountCents, data.currency)}</span></div>` : ""}
            ${data.taxCents ? `<div class="totals-row"><span>Tax:</span><span class="val">${formatMoney(data.taxCents, data.currency)}</span></div>` : ""}
            <div class="totals-divider"></div>
            <div class="final-total-row"><span class="final-total-label">${escapeHtml(labels.totalLabel)}</span><span class="final-total-amount">${formatMoney(data.amountCents, data.currency)}</span></div>
            ${data.advanceCents ? `<div class="totals-row" style="padding-top: 4px;"><span style="font-weight: 700;">Required Advance:</span><span class="val" style="font-weight: 800;">${formatMoney(data.advanceCents, data.currency)}</span></div>` : ""}
            ${!labels.isQuote && paidCents > 0 ? `<div class="totals-row" style="color: #059669;"><span style="font-weight: 700;">Amount Paid:</span><span class="val" style="font-weight: 800;">${formatMoney(paidCents, data.currency)}</span></div>` : ""}
            ${!labels.isQuote ? `<div class="totals-row"><span style="font-weight: 800; color: #1F262E;">Balance Due:</span><span class="val" style="font-weight: 900; color: #1F262E;">${formatMoney(balanceDueCents, data.currency)}</span></div>` : ""}
          </div>
        </div>
      </div>
      ${renderSupplement(data, { margin: "20px 0 8px" })}
      <div class="footer-row">
        <div class="terms-block">
          <div class="terms-heading">Terms &amp; Conditions</div>
          <div class="terms-text">${escapeHtml(data.publicTerms || "Payment is due within agreed terms. Development milestones proceed upon confirmation of the required advance.")}</div>
          <div class="thank-you">Thank you for your business!</div>
        </div>
      </div>
    </div>
  </div>`;

  return {
    styles,
    printStyles: PRINT_PAGINATION_CSS,
    bodyHtml,
    isDark: false,
    needsPagination: items.length >= 10,
  };
}

function renderExecutiveWave(
  data: InvoicePdfPayload,
  options: RenderInvoiceOptions,
): RenderedInvoiceTemplate {
  const mode = options.mode ?? "pdf";
  const labels = getDocumentLabels(data);
  const { items, subtotalCents, paidCents, balanceDueCents } = getFinancials(data);
  const logoSrc = options.logoSrc || "";

  const itemsRows = items
    .map(
      (it, idx) => `
      <tr class="${idx % 2 === 1 ? "row-alt" : "row-regular"}">
        <td class="td-num">${idx + 1}</td>
        <td class="td-desc"><div class="desc-main">${escapeHtml(it.description)}</div></td>
        <td class="td-price">${formatMoney(it.unitPriceCents, data.currency)}</td>
        <td class="td-qty">${it.quantity}</td>
        <td class="td-total">${formatMoney(it.quantity * it.unitPriceCents, data.currency)}</td>
      </tr>`,
    )
    .join("");

  const styles = `
    ${baseRootCss(
      mode,
      options.fontCss ?? "",
      "'Plus Jakarta Sans', 'Nunito', -apple-system, sans-serif",
      "#FFFFFF",
      "#1F242D",
    )}
    .wave-bg-svg { position: absolute; top: 0; left: 0; width: 794px; height: 148px; pointer-events: none; z-index: 0; }
    .header-content { position: relative; z-index: 2; display: flex; justify-content: space-between; align-items: flex-start; padding: 22px 48px 0; height: 148px; flex-shrink: 0; }
    .brand-side { display: flex; align-items: center; gap: 12px; }
    .brand-logo { width: 36px; height: 36px; object-fit: contain; }
    .brand-name { font-size: 16px; font-weight: 900; letter-spacing: 0.5px; color: #FFFFFF; text-transform: uppercase; line-height: 1.2; }
    .brand-title { font-size: 9px; font-weight: 700; letter-spacing: 1.2px; color: #EAA828; text-transform: uppercase; margin-top: 2px; }
    .contact-side { text-align: right; display: flex; gap: 24px; }
    .contact-item { display: flex; flex-direction: column; gap: 2px; text-align: left; }
    .c-label { font-size: 9px; font-weight: 800; color: #EAA828; text-transform: uppercase; letter-spacing: 0.5px; }
    .c-val { font-size: 10px; font-weight: 600; color: #F1F5F9; line-height: 1.35; }
    .body-content { position: relative; z-index: 2; padding: 12px 48px 28px; flex: 1; display: flex; flex-direction: column; }
    .client-and-meta { display: flex; justify-content: space-between; align-items: flex-start; margin-bottom: 24px; }
    .client-box { max-width: 320px; }
    .to-label { font-size: 12px; font-weight: 700; color: #64748B; text-transform: uppercase; margin-bottom: 4px; }
    .client-name { font-size: 18px; font-weight: 800; color: #0F172A; margin-bottom: 4px; }
    .client-detail { font-size: 11.5px; color: #64748B; line-height: 1.5; }
    .invoice-meta-box { text-align: right; }
    .invoice-hero { font-size: 38px; font-weight: 900; letter-spacing: 2.5px; color: #0F172A; line-height: 1; text-transform: uppercase; margin-bottom: 12px; }
    .meta-row { display: flex; justify-content: flex-end; gap: 16px; margin-bottom: 4px; font-size: 11.5px; }
    .meta-label { color: #64748B; font-weight: 700; }
    .meta-val { color: #0F172A; font-weight: 800; min-width: 95px; text-align: right; }
    .status-badge { display: inline-block; padding: 3px 12px; border-radius: 9999px; font-size: 10px; font-weight: 800; letter-spacing: 1px; text-transform: uppercase; color: #92400E; background: #FEF3C7; border: 1px solid #FCD34D; margin-top: 4px; }
    .table-container { width: 100%; border-collapse: collapse; margin-bottom: 24px; }
    .table-container th { padding: 12px 14px; font-size: 11.5px; font-weight: 800; letter-spacing: 0.8px; text-transform: uppercase; border: none; }
    .th-gold { background: #EAA828; color: #1F242D; text-align: left; }
    .th-dark { background: #20232A; color: #FFFFFF; }
    .th-dark.text-right { text-align: right; }
    .th-dark.text-center { text-align: center; }
    .table-container td { padding: 12px 14px; font-size: 12px; border-bottom: 1px solid #E2E8F0; }
    .row-alt { background: #F1F3F7; }
    .row-regular { background: #FFFFFF; }
    .td-num { width: 36px; color: #64748B; font-weight: 700; text-align: center; }
    .td-desc { text-align: left; }
    .desc-main { font-weight: 700; color: #0F172A; font-size: 12.5px; }
    .td-price { width: 100px; text-align: right; color: #334155; font-weight: 600; }
    .td-qty { width: 60px; text-align: center; color: #334155; font-weight: 600; }
    .td-total { width: 115px; text-align: right; font-weight: 800; color: #0F172A; }
    .summary-grid { display: flex; justify-content: flex-end; padding-top: 8px; }
    .totals-box { width: 320px; font-size: 12px; display: flex; flex-direction: column; gap: 6px; }
    .totals-line { display: flex; justify-content: space-between; color: #64748B; }
    .totals-line span:last-child { font-weight: 700; color: #0F172A; }
    .totals-line.balance-row { padding-top: 6px; border-top: 1px solid #E2E8F0; color: #0F172A; font-weight: 800; }
    .totals-line.balance-row span:last-child { font-weight: 900; color: #0F172A; }
    .grand-total-banner { margin-top: 8px; background: #EAA828; color: #1F242D; padding: 10px 14px; display: flex; justify-content: space-between; align-items: center; font-weight: 900; border-radius: 2px; }
    .grand-total-banner span:first-child { font-size: 13px; letter-spacing: 1px; }
    .gt-amount { font-size: 18px; }
    .footer-bar { margin-top: auto; padding-top: 18px; border-top: 1px solid #E2E8F0; display: flex; justify-content: space-between; align-items: flex-end; }
    .terms-box { max-width: 600px; }
    .thank-you-title { font-size: 13.5px; font-weight: 800; color: #0F172A; margin-bottom: 4px; }
    .terms-desc { font-size: 10.5px; color: #64748B; line-height: 1.5; }
  `;

  const bodyHtml = `<div class="inv-page">
    <svg class="wave-bg-svg" viewBox="0 0 794 148" preserveAspectRatio="none" fill="none" xmlns="http://www.w3.org/2000/svg">
      <path d="M 0 0 L 794 0 L 794 75 C 735 67, 662 60, 572 61 C 471 62, 370 77, 264 88 C 202 95, 135 101, 67 104 C 33 105, 0 104, 0 102 Z" fill="#23262B" />
      <path d="M 605 0 C 670 20, 740 34, 794 42 L 794 0 Z" fill="#383D46" />
      <path d="M 264 88 C 370 77, 471 62, 572 61 C 662 60, 735 67, 794 75 L 794 102 C 730 90, 651 78, 561 78 C 460 78, 370 84, 280 88 Z" fill="#8B8F96" />
      <path d="M 292 87 C 382 83, 471 78, 561 78 C 651 78, 730 90, 794 102 L 794 139 C 735 126, 651 106, 561 95 C 471 85, 393 85, 314 87 Z" fill="#CCD0D7" />
      <path d="M 370 84 C 460 85, 550 93, 628 107 C 696 119, 746 130, 794 139 L 794 142 C 746 133, 696 122, 628 109 C 550 95, 460 86, 370 85 Z" fill="#E4E6EA" />
    </svg>
    <div class="header-content">
      <div class="brand-side">
        ${logoSrc ? `<img src="${escapeHtml(logoSrc)}" class="brand-logo" alt="Logo" />` : ""}
        <div>
          <div class="brand-name">${escapeHtml(data.business.businessName || "")}</div>
          <div class="brand-title">${escapeHtml(data.business.professionalTitle || "SOFTWARE FREELANCING & CONSULTING")}</div>
        </div>
      </div>
      <div class="contact-side">
        ${data.business.phone ? `<div class="contact-item"><span class="c-label">Phone:</span><span class="c-val">${escapeHtml(data.business.phone)}</span></div>` : ""}
        <div class="contact-item"><span class="c-label">Web / Email:</span><span class="c-val">${escapeHtml(data.business.email || data.business.website || "")}</span></div>
        <div class="contact-item"><span class="c-label">Area / Location:</span><span class="c-val">${escapeHtml(data.business.address || data.business.taxId || "")}</span></div>
      </div>
    </div>
    <div class="body-content">
      <div class="client-and-meta">
        <div class="client-box">
          <div class="to-label">${escapeHtml(labels.recipientToPrefix)}</div>
          <div class="client-name">${escapeHtml(data.client.name)}</div>
          ${data.client.billingAddress ? `<div style="white-space:pre-line;font-size:11.5px;color:#475569;">${escapeHtml(data.client.billingAddress)}</div>` : ""}
          ${data.paymentUrl ? `<div style="margin-top:4px;font-size:11.5px;">${safePaymentLinkHtml(data.paymentUrl, "Pay online", "color:#92400E;text-decoration:underline;font-weight:700")}</div>` : ""}
          ${data.client.contactPerson ? `<div class="client-detail">${escapeHtml(data.client.contactPerson)}</div>` : ""}
          ${data.client.email ? `<div class="client-detail">${escapeHtml(data.client.email)}</div>` : ""}
          ${data.client.phone ? `<div class="client-detail">${escapeHtml(data.client.phone)}</div>` : ""}
        </div>
        <div class="invoice-meta-box">
          <div class="invoice-hero">${escapeHtml(labels.title)}</div>
          <div class="meta-row"><span class="meta-label">${escapeHtml(labels.codeLabel)}</span><span class="meta-val">${escapeHtml(data.code)}</span></div>
          <div class="meta-row"><span class="meta-label">Date:</span><span class="meta-val">${escapeHtml(data.issueDate)}</span></div>
          ${data.dueDate ? `<div class="meta-row"><span class="meta-label">${escapeHtml(labels.dueDateLabel)}</span><span class="meta-val">${escapeHtml(data.dueDate)}</span></div>` : ""}
          <div style="text-align: right; margin-top: 4px;"><span class="status-badge">${escapeHtml(data.status.replace("_", " "))}</span></div>
        </div>
      </div>
      <table class="table-container">
        <thead>
          <tr>
            <th class="th-gold" style="width: 44px; text-align: center;">No.</th>
            <th class="th-gold">ITEM DESCRIPTION</th>
            <th class="th-dark text-right">PRICE</th>
            <th class="th-dark text-center">QTY</th>
            <th class="th-dark text-right">TOTAL</th>
          </tr>
        </thead>
        <tbody>${itemsRows}</tbody>
      </table>
      <div class="summary-grid">
        <div class="totals-box">
          <div class="totals-line"><span>Sub Total:</span><span>${formatMoney(subtotalCents, data.currency)}</span></div>
          ${data.discountCents ? `<div class="totals-line"><span>Discount:</span><span>-${formatMoney(data.discountCents, data.currency)}</span></div>` : ""}
          ${data.taxCents ? `<div class="totals-line"><span>Tax / VAT:</span><span>${formatMoney(data.taxCents, data.currency)}</span></div>` : ""}
          ${data.advanceCents ? `<div class="totals-line"><span>Required Advance:</span><span>${formatMoney(data.advanceCents, data.currency)}</span></div>` : ""}
          ${!labels.isQuote && paidCents > 0 ? `<div class="totals-line"><span>Amount Paid:</span><span>${formatMoney(paidCents, data.currency)}</span></div>` : ""}
          ${!labels.isQuote ? `<div class="totals-line balance-row"><span>Balance Due:</span><span>${formatMoney(balanceDueCents, data.currency)}</span></div>` : ""}
          <div class="grand-total-banner"><span>${escapeHtml(labels.grandTotalBannerLabel)}</span><span class="gt-amount">${formatMoney(data.amountCents, data.currency)}</span></div>
        </div>
      </div>
      ${renderSupplement(data, { margin: "20px 0 8px" })}
      <div class="footer-bar">
        <div class="terms-box">
          <div class="thank-you-title">Thank you for your business!</div>
          <div class="terms-desc"><strong>TERMS : </strong>${escapeHtml(data.publicTerms || "Payment is due within agreed terms. Development milestones proceed upon confirmation of the required advance.")}</div>
        </div>
      </div>
    </div>
  </div>`;

  return {
    styles,
    printStyles: PRINT_PAGINATION_CSS,
    bodyHtml,
    isDark: false,
    needsPagination: items.length >= 10,
  };
}

function renderScarletModern(
  data: InvoicePdfPayload,
  options: RenderInvoiceOptions,
): RenderedInvoiceTemplate {
  const mode = options.mode ?? "pdf";
  const labels = getDocumentLabels(data);
  const { items, subtotalCents, paidCents, balanceDueCents } = getFinancials(data);
  const logoSrc = options.logoSrc || "";

  const itemsRows = items
    .map(
      (it, idx) => `
      <tr class="table-row">
        <td class="td-num">${idx + 1}</td>
        <td class="td-desc"><div class="desc-main">${escapeHtml(it.description)}</div></td>
        <td class="td-price">${formatMoney(it.unitPriceCents, data.currency)}</td>
        <td class="td-qty">${it.quantity}</td>
        <td class="td-total">${formatMoney(it.quantity * it.unitPriceCents, data.currency)}</td>
      </tr>`,
    )
    .join("");

  const styles = `
    ${baseRootCss(
      mode,
      options.fontCss ?? "",
      "'Plus Jakarta Sans', -apple-system, sans-serif",
      "#FFFFFF",
      "#1F242D",
    )}
    .header-container { position: relative; width: 794px; height: 135px; overflow: hidden; flex-shrink: 0; }
    .header-svg { position: absolute; top: 0; left: 0; width: 794px; height: 135px; pointer-events: none; z-index: 0; }
    .header-content { position: relative; z-index: 2; display: flex; justify-content: space-between; align-items: center; height: 135px; padding: 0 48px; color: #FFFFFF; }
    .brand-side { display: flex; align-items: center; gap: 14px; max-width: 310px; }
    .brand-badge { width: 40px; height: 40px; border-radius: 8px; background: #E5252A; display: flex; align-items: center; justify-content: center; flex-shrink: 0; }
    .brand-logo { width: 24px; height: 24px; object-fit: contain; }
    .brand-name { font-size: 16px; font-weight: 900; letter-spacing: 0.5px; color: #FFFFFF; text-transform: uppercase; line-height: 1.2; }
    .brand-title { font-size: 9px; font-weight: 700; letter-spacing: 1.2px; color: #CBD5E1; text-transform: uppercase; margin-top: 2px; }
    .meta-side { text-align: right; }
    .invoice-title { font-size: 34px; font-weight: 900; letter-spacing: 2px; color: #FFFFFF; line-height: 1; text-transform: uppercase; margin-bottom: 6px; }
    .meta-row { display: flex; justify-content: flex-end; gap: 16px; margin-bottom: 2px; font-size: 11px; }
    .meta-label { color: rgba(255, 255, 255, 0.78); font-weight: 700; }
    .meta-val { color: #FFFFFF; font-weight: 800; min-width: 95px; text-align: right; }
    .body-content { position: relative; z-index: 2; padding: 28px 48px 20px; display: flex; flex-direction: column; flex: 1; }
    .sub-header-grid { margin-bottom: 24px; }
    .section-label { font-size: 11px; font-weight: 900; color: #E5252A; text-transform: uppercase; letter-spacing: 0.8px; margin-bottom: 4px; }
    .client-name { font-size: 18px; font-weight: 900; color: #0F172A; margin-bottom: 3px; }
    .client-detail { font-size: 11.5px; color: #64748B; line-height: 1.5; }
    .table-container { width: 100%; border-collapse: collapse; margin-bottom: 24px; }
    .table-container th { padding: 10px 14px; font-size: 11px; font-weight: 800; letter-spacing: 0.8px; text-transform: uppercase; color: #FFFFFF; border: none; }
    .th-red { background: #E5252A; text-align: left; }
    .th-dark { background: #1E2229; }
    .th-dark.text-right { text-align: right; }
    .th-dark.text-center { text-align: center; }
    .table-row td { padding: 12px 14px; font-size: 12px; border-bottom: 1px dotted #CBD5E1; vertical-align: top; }
    .td-num { width: 44px; text-align: center; color: #94A3B8; font-weight: 700; }
    .td-desc { text-align: left; }
    .desc-main { font-weight: 700; color: #0F172A; font-size: 12.5px; }
    .td-price { width: 110px; text-align: right; color: #334155; font-weight: 600; }
    .td-qty { width: 60px; text-align: center; color: #334155; font-weight: 600; }
    .td-total { width: 120px; text-align: right; font-weight: 800; color: #0F172A; }
    .totals-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 36px; align-items: flex-start; margin-bottom: 20px; }
    .due-box-label { font-size: 11.5px; font-weight: 800; color: #334155; text-transform: uppercase; letter-spacing: 0.8px; }
    .due-amount { font-size: 28px; font-weight: 900; color: #E5252A; letter-spacing: -0.5px; margin-top: 4px; }
    .due-subtext { font-size: 11px; color: #64748B; margin-top: 4px; }
    .due-subtext strong { color: #0F172A; }
    .breakdown-box { font-size: 12px; display: flex; flex-direction: column; gap: 5px; }
    .breakdown-line { display: flex; justify-content: space-between; color: #64748B; }
    .breakdown-line span:last-child { font-weight: 700; color: #0F172A; }
    .grand-total-banner { background: #E5252A; color: #FFFFFF; padding: 12px 18px; display: flex; justify-content: space-between; align-items: center; font-weight: 900; border-radius: 2px; margin-bottom: 24px; }
    .grand-total-banner span:first-child { font-size: 13.5px; letter-spacing: 1px; text-transform: uppercase; }
    .gt-amount { font-size: 20px; letter-spacing: 0.5px; }
    .terms-and-signature { margin-top: auto; display: grid; grid-template-columns: 1fr; gap: 16px; align-items: flex-end; padding-bottom: 12px; }
    .terms-heading { font-size: 11.5px; font-weight: 900; color: #E5252A; text-transform: uppercase; letter-spacing: 0.5px; margin-bottom: 4px; }
    .terms-text { font-size: 10px; color: #64748B; line-height: 1.5; }
    .footer-container { position: relative; margin-top: auto; width: 794px; height: 44px; overflow: hidden; flex-shrink: 0; }
    .footer-svg { position: absolute; top: 0; left: 0; width: 794px; height: 44px; pointer-events: none; z-index: 0; }
    .footer-content { position: relative; z-index: 2; display: flex; justify-content: space-between; align-items: center; height: 44px; padding: 0 48px; color: #FFFFFF; font-size: 11px; font-weight: 600; }
    .footer-contacts { display: flex; gap: 24px; }
  `;

  const bodyHtml = `<div class="inv-page">
    <div class="header-container">
      <svg class="header-svg" viewBox="0 0 794 135" preserveAspectRatio="none" fill="none" xmlns="http://www.w3.org/2000/svg">
        <polygon points="0,0 325,0 420,135 0,135" fill="#1E2229" />
        <polygon points="325,0 794,0 794,135 420,135" fill="#E5252A" />
      </svg>
      <div class="header-content">
        <div class="brand-side">
          <div class="brand-badge">${logoSrc ? `<img src="${escapeHtml(logoSrc)}" class="brand-logo" alt="Logo" />` : ""}</div>
          <div>
            <div class="brand-name">${escapeHtml(data.business.businessName || "")}</div>
            <div class="brand-title">${escapeHtml(data.business.professionalTitle || "SOFTWARE FREELANCING & CONSULTING")}</div>
          </div>
        </div>
        <div class="meta-side">
          <div class="invoice-title">${escapeHtml(labels.title)}</div>
          <div class="meta-row"><span class="meta-label">${escapeHtml(labels.codeLabel)}</span><span class="meta-val">${escapeHtml(data.code)}</span></div>
          <div class="meta-row"><span class="meta-label">Date:</span><span class="meta-val">${escapeHtml(data.issueDate)}</span></div>
          ${data.dueDate ? `<div class="meta-row"><span class="meta-label">${escapeHtml(labels.dueDateLabel)}</span><span class="meta-val">${escapeHtml(data.dueDate)}</span></div>` : ""}
        </div>
      </div>
    </div>
    <div class="body-content">
      <div class="sub-header-grid">
        <div>
          <div class="section-label">${escapeHtml(labels.recipientHeadingUpper)}</div>
          <div class="client-name">${escapeHtml(data.client.name)}</div>
          ${data.client.billingAddress ? `<div style="white-space:pre-line;font-size:11.5px;color:#475569;">${escapeHtml(data.client.billingAddress)}</div>` : ""}
          ${data.paymentUrl ? `<div style="margin-top:4px;font-size:11.5px;">${safePaymentLinkHtml(data.paymentUrl, "Pay online", "color:#B91C1C;text-decoration:underline;font-weight:700")}</div>` : ""}
          ${data.client.contactPerson ? `<div class="client-detail">${escapeHtml(data.client.contactPerson)}</div>` : ""}
          ${data.client.phone ? `<div class="client-detail">Phone: ${escapeHtml(data.client.phone)}</div>` : ""}
          ${data.client.email ? `<div class="client-detail">${escapeHtml(data.client.email)}</div>` : ""}
        </div>
      </div>
      <table class="table-container">
        <thead>
          <tr>
            <th class="th-red" style="width: 44px; text-align: center;">No.</th>
            <th class="th-red">Product Description</th>
            <th class="th-dark text-right">Price</th>
            <th class="th-dark text-center">QTY.</th>
            <th class="th-dark text-right">Total</th>
          </tr>
        </thead>
        <tbody>${itemsRows}</tbody>
      </table>
      <div class="totals-grid">
        <div>
          <div class="due-box-label">${labels.isQuote ? "Proposal Estimate" : balanceDueCents > 0 ? "Total Due" : "Amount Settled"}</div>
          <div class="due-amount">${formatMoney(labels.isQuote ? data.amountCents : balanceDueCents > 0 ? balanceDueCents : data.amountCents, data.currency)} ${escapeHtml(data.currency)}</div>
          ${data.advanceCents ? `<div class="due-subtext">Required Advance: <strong>${formatMoney(data.advanceCents, data.currency)}</strong></div>` : ""}
          ${!labels.isQuote && paidCents > 0 ? `<div class="due-subtext" style="color: #059669;">Paid to date: <strong>${formatMoney(paidCents, data.currency)}</strong></div>` : ""}
        </div>
        <div class="breakdown-box">
          <div class="breakdown-line"><span>Subtotal:</span><span>${formatMoney(subtotalCents, data.currency)}</span></div>
          ${data.discountCents ? `<div class="breakdown-line" style="color: #E11D48;"><span>Discount:</span><span>-${formatMoney(data.discountCents, data.currency)}</span></div>` : ""}
          ${data.taxCents ? `<div class="breakdown-line"><span>Tax:</span><span>${formatMoney(data.taxCents, data.currency)}</span></div>` : ""}
        </div>
      </div>
      <div class="grand-total-banner"><span>${escapeHtml(labels.totalLabel)}</span><span class="gt-amount">${formatMoney(data.amountCents, data.currency)}</span></div>
      ${renderSupplement(data, { margin: "8px 0 12px" })}
      <div class="terms-and-signature">
        <div style="max-width: 600px;">
          <div class="terms-heading">Terms &amp; Conditions:</div>
          <div class="terms-text">${escapeHtml(data.publicTerms || "Payment is due within agreed terms. All deliverable milestones, intellectual property, and documentation transfer upon final settlement.")}</div>
        </div>
      </div>
    </div>
    <div class="footer-container">
      <svg class="footer-svg" viewBox="0 0 794 44" preserveAspectRatio="none" fill="none" xmlns="http://www.w3.org/2000/svg">
        <polygon points="0,0 520,0 575,44 0,44" fill="#E5252A" />
        <polygon points="520,0 794,0 794,44 575,44" fill="#1E2229" />
      </svg>
      <div class="footer-content">
        <div class="footer-contacts">
          ${data.business.phone ? `<div>Phone: ${escapeHtml(data.business.phone)}</div>` : ""}
          ${data.business.email || data.business.website ? `<div>${escapeHtml(data.business.email || data.business.website || "")}</div>` : ""}
          ${data.business.address ? `<div>${escapeHtml(data.business.address)}</div>` : ""}
        </div>
        <div style="font-size: 10px; letter-spacing: 1px; text-transform: uppercase; color: #CBD5E1;">BillFlow</div>
      </div>
    </div>
  </div>`;

  return {
    styles,
    printStyles: PRINT_PAGINATION_CSS,
    bodyHtml,
    isDark: false,
    needsPagination: items.length >= 10,
  };
}

function renderApexOrange(
  data: InvoicePdfPayload,
  options: RenderInvoiceOptions,
): RenderedInvoiceTemplate {
  const mode = options.mode ?? "pdf";
  const labels = getDocumentLabels(data);
  const { items, subtotalCents, paidCents, balanceDueCents } = getFinancials(data);
  const logoSrc = options.logoSrc || "";

  const itemsRows = items
    .map(
      (it, idx) => `
      <tr class="table-row">
        <td class="td-num">${String(idx + 1).padStart(2, "0")}</td>
        <td class="td-desc"><div class="desc-main">${escapeHtml(it.description)}</div></td>
        <td class="td-price">${formatMoney(it.unitPriceCents, data.currency)}</td>
        <td class="td-qty">${it.quantity}</td>
        <td class="td-total">${formatMoney(it.quantity * it.unitPriceCents, data.currency)}</td>
      </tr>`,
    )
    .join("");

  const styles = `
    ${baseRootCss(
      mode,
      options.fontCss ?? "",
      "'Plus Jakarta Sans', -apple-system, sans-serif",
      "#FFFFFF",
      "#1F242D",
    )}
    .header-container { position: relative; width: 794px; height: 135px; overflow: hidden; flex-shrink: 0; }
    .header-svg { position: absolute; top: 0; left: 0; width: 794px; height: 135px; pointer-events: none; z-index: 0; }
    .header-content { position: relative; z-index: 2; display: flex; justify-content: space-between; align-items: flex-start; height: 135px; padding: 0 48px; color: #FFFFFF; }
    .brand-side { display: flex; align-items: center; gap: 14px; max-width: 380px; height: 104px; }
    .brand-badge { width: 40px; height: 40px; border-radius: 8px; background: rgba(255, 255, 255, 0.15); border: 1px solid rgba(255, 255, 255, 0.25); display: flex; align-items: center; justify-content: center; flex-shrink: 0; }
    .brand-logo { width: 24px; height: 24px; object-fit: contain; }
    .brand-name { font-size: 17px; font-weight: 900; letter-spacing: 0.5px; color: #FFFFFF; text-transform: uppercase; line-height: 1.2; white-space: nowrap; }
    .brand-title { font-size: 9px; font-weight: 700; letter-spacing: 1.2px; color: #FFEDD5; text-transform: uppercase; margin-top: 2px; }
    .meta-side { text-align: right; height: 135px; display: flex; flex-direction: column; justify-content: center; }
    .invoice-title { font-size: 34px; font-weight: 900; letter-spacing: 2.5px; color: #FFFFFF; line-height: 1; text-transform: uppercase; margin-bottom: 8px; }
    .meta-row { display: flex; justify-content: flex-end; gap: 16px; margin-bottom: 2px; font-size: 11px; }
    .meta-label { color: rgba(255, 255, 255, 0.78); font-weight: 700; }
    .meta-val { color: #FFFFFF; font-weight: 800; min-width: 95px; text-align: right; }
    .body-content { position: relative; z-index: 2; padding: 26px 48px 20px; display: flex; flex-direction: column; flex: 1; }
    .sub-header-grid { margin-bottom: 24px; }
    .section-label { font-size: 11px; font-weight: 900; color: #F25C05; text-transform: uppercase; letter-spacing: 0.8px; margin-bottom: 4px; }
    .client-name { font-size: 18px; font-weight: 900; color: #0F172A; margin-bottom: 3px; }
    .client-detail { font-size: 11.5px; color: #64748B; line-height: 1.5; }
    .table-container { width: 100%; border-collapse: collapse; margin-bottom: 24px; border: 1px solid #E2E8F0; }
    .table-container th { padding: 11px 14px; font-size: 11px; font-weight: 900; letter-spacing: 0.8px; text-transform: uppercase; color: #FFFFFF; background: #F25C05; border: 1px solid #E05304; }
    .th-center { text-align: center; }
    .th-left { text-align: left; }
    .th-right { text-align: right; }
    .table-row td { padding: 12px 14px; font-size: 12px; border: 1px solid #E2E8F0; vertical-align: top; }
    .td-num { width: 48px; text-align: center; color: #64748B; font-weight: 700; }
    .td-desc { text-align: left; }
    .desc-main { font-weight: 700; color: #0F172A; font-size: 12.5px; }
    .td-price { width: 110px; text-align: right; color: #334155; font-weight: 600; }
    .td-qty { width: 60px; text-align: center; color: #334155; font-weight: 600; }
    .td-total { width: 120px; text-align: right; font-weight: 800; color: #0F172A; }
    .totals-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 36px; align-items: flex-start; margin-bottom: 20px; }
    .terms-box { font-size: 11px; color: #475569; line-height: 1.6; }
    .terms-heading { font-size: 11.5px; font-weight: 900; color: #F25C05; text-transform: uppercase; letter-spacing: 0.8px; margin-bottom: 6px; }
    .terms-item { margin-bottom: 4px; }
    .terms-thank-you { font-size: 12px; font-weight: 900; color: #F25C05; margin-top: 14px; letter-spacing: 0.3px; }
    .breakdown-box { font-size: 12px; display: flex; flex-direction: column; gap: 6px; padding-bottom: 12px; }
    .breakdown-line { display: flex; justify-content: space-between; color: #64748B; }
    .breakdown-line span:last-child { font-weight: 700; color: #0F172A; }
    .grand-total-banner { background: #F25C05; color: #FFFFFF; padding: 12px 18px; display: flex; justify-content: space-between; align-items: center; font-weight: 900; border-radius: 2px; margin-bottom: 18px; }
    .grand-total-banner span:first-child { font-size: 13.5px; letter-spacing: 1px; text-transform: uppercase; }
    .gt-amount { font-size: 20px; letter-spacing: 0.5px; }
    .footer-container { position: relative; margin-top: auto; width: 794px; height: 44px; overflow: hidden; flex-shrink: 0; }
    .footer-svg { position: absolute; top: 0; left: 0; width: 794px; height: 44px; pointer-events: none; z-index: 0; }
    .footer-content { position: relative; z-index: 2; display: flex; justify-content: space-between; align-items: center; height: 44px; padding: 0 48px; color: #FFFFFF; font-size: 11px; font-weight: 600; }
    .footer-contacts { display: flex; gap: 24px; }
  `;

  const bodyHtml = `<div class="inv-page">
    <div class="header-container">
      <svg class="header-svg" viewBox="0 0 794 135" preserveAspectRatio="none" fill="none" xmlns="http://www.w3.org/2000/svg">
        <polygon points="0,0 310,0 408,104 0,104" fill="#F25C05" />
        <polygon points="342,0 382,0 495,120 455,120" fill="#F25C05" />
        <polygon points="382,0 794,0 794,135 509,135" fill="#111315" />
      </svg>
      <div class="header-content">
        <div class="brand-side">
          <div class="brand-badge">${logoSrc ? `<img src="${escapeHtml(logoSrc)}" class="brand-logo" alt="Logo" />` : ""}</div>
          <div>
            <div class="brand-name">${escapeHtml(data.business.businessName || "")}</div>
            <div class="brand-title">${escapeHtml(data.business.professionalTitle || "SOFTWARE FREELANCING & CONSULTING")}</div>
          </div>
        </div>
        <div class="meta-side">
          <div class="invoice-title">${escapeHtml(labels.title)}</div>
          <div class="meta-row"><span class="meta-label">${escapeHtml(labels.codeLabel)}</span><span class="meta-val">${escapeHtml(data.code)}</span></div>
          <div class="meta-row"><span class="meta-label">Date:</span><span class="meta-val">${escapeHtml(data.issueDate)}</span></div>
          ${data.dueDate ? `<div class="meta-row"><span class="meta-label">${escapeHtml(labels.dueDateLabel)}</span><span class="meta-val">${escapeHtml(data.dueDate)}</span></div>` : ""}
        </div>
      </div>
    </div>
    <div class="body-content">
      <div class="sub-header-grid">
        <div>
          <div class="section-label">${escapeHtml(labels.recipientHeadingUpper)}</div>
          <div class="client-name">${escapeHtml(data.client.name)}</div>
          ${data.client.billingAddress ? `<div style="white-space:pre-line;font-size:11.5px;color:#475569;">${escapeHtml(data.client.billingAddress)}</div>` : ""}
          ${data.paymentUrl ? `<div style="margin-top:4px;font-size:11.5px;">${safePaymentLinkHtml(data.paymentUrl, "Pay online", "color:#C2410C;text-decoration:underline;font-weight:700")}</div>` : ""}
          ${data.client.contactPerson ? `<div class="client-detail">${escapeHtml(data.client.contactPerson)}</div>` : ""}
          ${data.client.phone ? `<div class="client-detail">Phone: ${escapeHtml(data.client.phone)}</div>` : ""}
          ${data.client.email ? `<div class="client-detail">${escapeHtml(data.client.email)}</div>` : ""}
        </div>
      </div>
      <table class="table-container">
        <thead>
          <tr>
            <th class="th-center" style="width: 48px;">NO.</th>
            <th class="th-left">PRODUCT DESCRIPTION</th>
            <th class="th-right" style="width: 110px;">PRICE</th>
            <th class="th-center" style="width: 60px;">QTY.</th>
            <th class="th-right" style="width: 120px;">TOTAL</th>
          </tr>
        </thead>
        <tbody>${itemsRows}</tbody>
      </table>
      <div class="totals-grid">
        <div class="terms-box">
          <div class="terms-heading">Terms &amp; Conditions:</div>
          <div class="terms-item">01. Payment is due within agreed terms. Development proceeds upon confirmation of payment.</div>
          <div class="terms-item">02. All deliverable milestones, intellectual property, and documentation transfer upon settlement.</div>
          ${data.publicTerms ? `<div class="terms-item">03. ${escapeHtml(data.publicTerms)}</div>` : ""}
          <div class="terms-thank-you">Thank you for your business with us.</div>
        </div>
        <div>
          <div class="breakdown-box">
            <div class="breakdown-line"><span>Subtotal:</span><span>${formatMoney(subtotalCents, data.currency)}</span></div>
            ${data.discountCents ? `<div class="breakdown-line" style="color: #E11D48;"><span>Discount:</span><span>-${formatMoney(data.discountCents, data.currency)}</span></div>` : ""}
            ${data.taxCents ? `<div class="breakdown-line"><span>Tax:</span><span>${formatMoney(data.taxCents, data.currency)}</span></div>` : ""}
            ${data.advanceCents ? `<div class="breakdown-line"><span>Required Advance:</span><span>${formatMoney(data.advanceCents, data.currency)}</span></div>` : ""}
            ${!labels.isQuote && paidCents > 0 ? `<div class="breakdown-line" style="color: #059669;"><span>Amount Paid:</span><span>${formatMoney(paidCents, data.currency)}</span></div>` : ""}
            ${!labels.isQuote && paidCents > 0 ? `<div class="breakdown-line" style="color: #0F172A; font-weight: 800;"><span>Balance Due:</span><span>${formatMoney(balanceDueCents, data.currency)}</span></div>` : ""}
          </div>
          <div class="grand-total-banner"><span>${escapeHtml(labels.totalLabel)}</span><span class="gt-amount">${formatMoney(data.amountCents, data.currency)}</span></div>
        </div>
      </div>
      ${renderSupplement(data, { margin: "8px 0 12px" })}
    </div>
    <div class="footer-container">
      <svg class="footer-svg" viewBox="0 0 794 44" preserveAspectRatio="none" fill="none" xmlns="http://www.w3.org/2000/svg">
        <polygon points="0,0 520,0 575,44 0,44" fill="#F25C05" />
      </svg>
      <div class="footer-content">
        <div class="footer-contacts">
          ${data.business.phone ? `<div>Phone: ${escapeHtml(data.business.phone)}</div>` : ""}
          ${data.business.email || data.business.website ? `<div>${escapeHtml(data.business.email || data.business.website || "")}</div>` : ""}
          ${data.business.address ? `<div>${escapeHtml(data.business.address)}</div>` : ""}
        </div>
        <div style="font-size: 10px; letter-spacing: 1px; text-transform: uppercase; color: #64748B;">BillFlow</div>
      </div>
    </div>
  </div>`;

  return {
    styles,
    printStyles: PRINT_PAGINATION_CSS,
    bodyHtml,
    isDark: false,
    needsPagination: items.length >= 10,
  };
}

function renderNoirCrimson(
  data: InvoicePdfPayload,
  options: RenderInvoiceOptions,
): RenderedInvoiceTemplate {
  const mode = options.mode ?? "pdf";
  const labels = getDocumentLabels(data);
  const { items, subtotalCents, paidCents, balanceDueCents } = getFinancials(data);

  const businessName = escapeHtml(data.business?.businessName || "");
  const professionalTitle = escapeHtml(
    data.business?.professionalTitle || "FULL-STACK & SYSTEMS CONSULTING",
  );
  const clientName = escapeHtml(data.client?.name || "Client Name");
  const clientEmail = escapeHtml(data.client?.email || "client@example.com");
  const clientPhone = data.client?.phone ? escapeHtml(data.client.phone) : "";

  const itemsRows = items
    .map((it, idx) => {
      const rowClass = idx % 2 === 1 ? "row-pill" : "row-transparent";
      const lineTotal = it.quantity * it.unitPriceCents;
      return `
        <div class="table-row ${rowClass}">
          <div class="col-num">${String(idx + 1).padStart(2, "0")}</div>
          <div class="col-desc"><div class="desc-main">${escapeHtml(it.description)}</div></div>
          <div class="col-price">${formatMoney(it.unitPriceCents, data.currency)}</div>
          <div class="col-qty">${it.quantity}</div>
          <div class="col-total">${formatMoney(lineTotal, data.currency)}</div>
        </div>`;
    })
    .join("");

  const styles = `
    ${baseRootCss(
      mode,
      options.fontCss ?? "",
      "'Plus Jakarta Sans', -apple-system, sans-serif",
      "#111215",
      "#FFFFFF",
    )}
    .top-header { padding-top: 36px; padding-bottom: 8px; text-align: center; }
    .brand-cluster { display: inline-flex; align-items: center; gap: 12px; text-align: left; }
    .circle-grid { display: grid; grid-template-columns: repeat(2, 7px); gap: 3px; padding: 1px; }
    .circle-dot { width: 7px; height: 7px; border: 1.5px solid #FFFFFF; border-radius: 50%; }
    .brand-name { font-size: 15px; font-weight: 900; letter-spacing: 0.12em; color: #FFFFFF; text-transform: uppercase; line-height: 1.1; }
    .brand-title { font-size: 9.5px; font-weight: 700; letter-spacing: 0.22em; color: #A1A1AA; text-transform: uppercase; margin-top: 2px; line-height: 1.1; }
    .invoice-title { font-size: 42px; font-weight: 900; letter-spacing: 0.28em; color: #FFFFFF; text-transform: uppercase; margin: 14px 0 0 0; line-height: 1; }
    .meta-row { display: flex; align-items: center; justify-content: space-between; padding: 12px 50px 18px 50px; }
    .chevrons-svg { flex-shrink: 0; }
    .client-block { flex: 1; padding: 0 16px; text-align: left; }
    .client-to { font-size: 12px; font-weight: 700; color: #D9383A; }
    .client-name { font-size: 14px; font-weight: 900; color: #FFFFFF; }
    .client-details { font-size: 11px; color: #A1A1AA; margin-top: 4px; line-height: 1.35; }
    .meta-divider { width: 1.5px; height: 60px; background: rgba(217, 56, 58, 0.4); margin: 0 8px; flex-shrink: 0; }
    .invoice-block { flex: 1; padding: 0 16px; text-align: left; }
    .meta-line { display: flex; align-items: center; font-size: 12px; margin-bottom: 4px; }
    .meta-label { width: 95px; font-weight: 700; color: #D9383A; }
    .meta-val { font-weight: 800; color: #FFFFFF; }
    .table-container { padding: 0 50px; flex: 1; }
    .table-head { border: 1.5px solid #D9383A; border-radius: 9999px; height: 38px; display: flex; align-items: center; padding: 0 18px; font-size: 11px; font-weight: 700; color: #D4D4D8; text-transform: uppercase; letter-spacing: 0.08em; margin-bottom: 8px; }
    .table-row { display: flex; align-items: center; min-height: 40px; padding: 6px 18px; border-radius: 9999px; margin-bottom: 4px; font-size: 12px; }
    .row-pill { background: #D9383A; color: #FFFFFF; font-weight: 700; }
    .row-transparent { background: transparent; color: #FFFFFF; font-weight: 500; }
    .col-num { width: 9%; text-align: left; font-weight: 800; }
    .row-transparent .col-num { color: #A1A1AA; }
    .col-desc { width: 48%; text-align: left; padding-right: 12px; }
    .desc-main { font-weight: 800; line-height: 1.15; }
    .col-price { width: 17%; text-align: right; font-weight: 600; }
    .col-qty { width: 9%; text-align: center; font-weight: 600; }
    .col-total { width: 17%; text-align: right; font-weight: 900; }
    .pill-badge { background: #D9383A; color: #FFFFFF; padding: 3px 14px; border-radius: 9999px; font-size: 10px; font-weight: 900; letter-spacing: 0.1em; }
    .summary-section { display: flex; justify-content: flex-end; align-items: flex-start; margin-top: 24px; padding: 0 50px; }
    .totals-side { width: 46%; text-align: right; }
    .calc-row { display: flex; justify-content: space-between; font-size: 12px; color: #A1A1AA; margin-bottom: 5px; }
    .calc-val { font-weight: 700; color: #FFFFFF; }
    .calc-green { color: #34D399; font-weight: 700; }
    .calc-amber { color: #FBBF24; font-weight: 700; }
    .calc-rose { color: #FB7185; font-weight: 700; }
    .grand-total-row { display: flex; justify-content: space-between; align-items: center; margin-top: 10px; padding-top: 10px; border-top: 1px solid rgba(217, 56, 58, 0.35); }
    .grand-total-label { font-size: 14px; font-weight: 900; color: #D9383A; text-transform: uppercase; letter-spacing: 0.1em; }
    .grand-total-val { font-size: 26px; font-weight: 900; color: #D9383A; }
    .terms-container { padding: 0 50px; margin-top: 32px; margin-bottom: 20px; }
    .terms-box { border: 1.5px solid #D9383A; border-radius: 28px; padding: 14px 28px; text-align: center; }
    .terms-title { font-size: 12px; font-weight: 800; color: #D9383A; text-transform: uppercase; letter-spacing: 0.08em; margin-bottom: 4px; }
    .terms-text { font-size: 10px; color: #A1A1AA; line-height: 1.5; margin: 0; }
    .footer-bar { margin-top: auto; background: #D9383A; min-height: 42px; display: flex; align-items: center; justify-content: space-around; padding: 8px 32px; color: #FFFFFF; font-size: 10.5px; font-weight: 600; flex-shrink: 0; }
    .footer-item { display: flex; align-items: center; gap: 6px; }
    .footer-icon { width: 14px; height: 14px; fill: none; stroke: #FFFFFF; stroke-width: 2; stroke-linecap: round; stroke-linejoin: round; flex-shrink: 0; }
  `;

  const bodyHtml = `<div class="inv-page">
    <div class="top-header">
      <div class="brand-cluster">
        <div class="circle-grid"><div class="circle-dot"></div><div class="circle-dot"></div><div class="circle-dot"></div><div class="circle-dot"></div></div>
        <div>
          <div class="brand-name">${businessName}</div>
          <div class="brand-title">${professionalTitle}</div>
        </div>
      </div>
      <div class="invoice-title">${escapeHtml(labels.title)}</div>
    </div>
    <div class="meta-row">
      <svg class="chevrons-svg" width="68" height="28" viewBox="0 0 68 28" fill="none">
        <path d="M4 2L16 14L4 26" stroke="#D9383A" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"/>
        <path d="M20 2L32 14L20 26" stroke="#D9383A" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"/>
        <path d="M36 2L48 14L36 26" stroke="#D9383A" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"/>
        <path d="M52 2L64 14L52 26" stroke="#D9383A" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"/>
      </svg>
      <div class="client-block">
        <div><span class="client-to">${escapeHtml(labels.recipientToPrefix.replace(":", "."))} </span><span class="client-name">${clientName}</span></div>
        <div class="client-details">
          ${data.client.contactPerson ? `<div>${escapeHtml(data.client.contactPerson)}</div>` : ""}
          ${clientPhone ? `<div>${clientPhone}</div>` : ""}
          <div>${clientEmail}</div>
          <div>Client Account</div>
        </div>
      </div>
      <div class="meta-divider"></div>
      <div class="invoice-block">
        <div class="meta-line"><span class="meta-label">${escapeHtml(labels.codeLabel)}</span><span class="meta-val">${escapeHtml(data.code)}</span></div>
        <div class="meta-line"><span class="meta-label">Date:</span><span class="meta-val">${escapeHtml(data.issueDate)}</span></div>
        <div class="meta-line"><span class="meta-label">${escapeHtml(labels.dueDateLabel)}</span><span class="meta-val">${escapeHtml(data.dueDate || (labels.isQuote ? "Upon Agreement" : "On Receipt"))}</span></div>
      </div>
      <svg class="chevrons-svg" width="68" height="28" viewBox="0 0 68 28" fill="none">
        <path d="M64 2L52 14L64 26" stroke="#D9383A" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"/>
        <path d="M48 2L36 14L48 26" stroke="#D9383A" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"/>
        <path d="M32 2L20 14L32 26" stroke="#D9383A" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"/>
        <path d="M16 2L4 14L16 26" stroke="#D9383A" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"/>
      </svg>
    </div>
    <div class="table-container">
      <div class="table-head">
        <div class="col-num" style="color: #D9383A;">NO.</div>
        <div class="col-desc">ITEM DESCRIPTION</div>
        <div class="col-price">PRICE</div>
        <div class="col-qty">QTY</div>
        <div class="col-total" style="display: flex; justify-content: flex-end;"><span class="pill-badge">TOTAL</span></div>
      </div>
      ${itemsRows}
    </div>
    <div class="summary-section">
      <div class="totals-side">
        <div class="calc-row"><span>Sub-Total:</span><span class="calc-val">${formatMoney(subtotalCents, data.currency)}</span></div>
        ${data.discountCents ? `<div class="calc-row calc-green"><span>Discount:</span><span>-${formatMoney(data.discountCents, data.currency)}</span></div>` : ""}
        ${data.taxCents ? `<div class="calc-row"><span>Tax Vat:</span><span class="calc-val">${formatMoney(data.taxCents, data.currency)}</span></div>` : ""}
        ${data.advanceCents ? `<div class="calc-row calc-amber"><span>Required Advance:</span><span>${formatMoney(data.advanceCents, data.currency)}</span></div>` : ""}
        ${!labels.isQuote && paidCents > 0 ? `<div class="calc-row calc-green"><span>Paid Amount:</span><span>${formatMoney(paidCents, data.currency)}</span></div>` : ""}
        ${!labels.isQuote && paidCents > 0 && balanceDueCents > 0 ? `<div class="calc-row calc-rose"><span>Balance Due:</span><span>${formatMoney(balanceDueCents, data.currency)}</span></div>` : ""}
        <div class="grand-total-row"><span class="grand-total-label">${escapeHtml(labels.totalLabel)}</span><span class="grand-total-val">${formatMoney(data.amountCents, data.currency)}</span></div>
      </div>
    </div>
    <div class="terms-container">
      <div class="terms-box">
        <div class="terms-title">Terms &amp; Condition.</div>
        <p class="terms-text">${data.publicTerms ? escapeHtml(data.publicTerms) : "Payment is due within agreed terms. Thank you for your partnership."}</p>
      </div>
    </div>
    ${renderSupplement(data, { includeClientMeta: true, margin: "8px 50px 20px", dark: true })}
    <div class="footer-bar">
      <div class="footer-item">
        <svg class="footer-icon" viewBox="0 0 24 24"><path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z"/></svg>
        <span>${escapeHtml(data.business?.phone || "")}</span>
      </div>
      <div class="footer-item">
        <svg class="footer-icon" viewBox="0 0 24 24"><rect width="20" height="16" x="2" y="4" rx="2"/><path d="m22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7"/></svg>
        <span>${escapeHtml(data.business?.email || "")}</span>
      </div>
      <div class="footer-item">
        <svg class="footer-icon" viewBox="0 0 24 24"><circle cx="12" cy="12" r="10"/><path d="M12 2a14.5 14.5 0 0 0 0 20 14.5 14.5 0 0 0 0-20"/><path d="M2 12h20"/></svg>
        <span>${escapeHtml(data.business?.website || "")}</span>
      </div>
      <div class="footer-item">
        <svg class="footer-icon" viewBox="0 0 24 24"><path d="M20 10c0 4.993-5.539 10.193-7.399 11.799a1 1 0 0 1-1.202 0C9.539 20.193 4 14.993 4 10a8 8 0 0 1 16 0"/><circle cx="12" cy="10" r="3"/></svg>
        <span>${escapeHtml(data.business?.address || "")}</span>
      </div>
    </div>
  </div>`;

  return {
    styles,
    printStyles: PRINT_PAGINATION_CSS,
    bodyHtml,
    isDark: true,
    needsPagination: items.length >= 10,
  };
}

export function renderInvoiceTemplate(
  data: InvoicePdfPayload,
  options: RenderInvoiceOptions = {},
): RenderedInvoiceTemplate {
  switch (normalizeTemplateId(data.template)) {
    case "executive-wave":
      return renderExecutiveWave(data, options);
    case "scarlet-modern":
      return renderScarletModern(data, options);
    case "apex-orange":
      return renderApexOrange(data, options);
    case "noir-crimson":
      return renderNoirCrimson(data, options);
    default:
      return renderGeometricTeal(data, options);
  }
}

export function renderInvoiceDocumentHtml(
  data: InvoicePdfPayload,
  options: RenderInvoiceOptions = {},
): string {
  const rendered = renderInvoiceTemplate(data, { ...options, mode: "pdf" });
  const bodyAttrs = [
    rendered.needsPagination ? 'data-invoice-pagination="true"' : "",
    rendered.isDark ? 'data-invoice-dark="true"' : "",
  ]
    .filter(Boolean)
    .join(" ");
  return `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <style>${rendered.styles}</style>
  <style data-invoice-print>${rendered.printStyles}</style>
</head>
<body${bodyAttrs ? ` ${bodyAttrs}` : ""}>
${rendered.bodyHtml}
</body>
</html>`;
}
