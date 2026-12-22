import {
  createMinimalPdf,
  estimatePdfTextWidth,
  type MinimalPdfDocument,
  type MinimalPdfPage,
  type PdfRgb,
  sanitizePdfText,
} from "../src/lib/minimal-pdf";
import { formatMoney, getDocumentLabels } from "./pdf-templates";
import {
  workOrderToInvoicePdfPayload,
  type InvoicePdfPayload,
  type WorkOrderPdfPayload,
} from "./pdf-generator";

const A4_W = 595.28;
const A4_H = 841.89;
const MARGIN = 40;
const RIGHT_X = A4_W - MARGIN;
const BOTTOM_MARGIN = 115;

const cTeal: PdfRgb = [0.0, 0.66, 0.53];
const cDarkTeal: PdfRgb = [0.0, 0.4, 0.34];
const cCharcoal: PdfRgb = [0.13, 0.16, 0.19];
const cWhite: PdfRgb = [1, 1, 1];
const cTextPrimary: PdfRgb = [0.12, 0.15, 0.18];
const cTextMuted: PdfRgb = [0.44, 0.5, 0.58];
const cLine: PdfRgb = [0.88, 0.91, 0.94];
const cLightBg: PdfRgb = [0.96, 0.98, 0.98];
const cHeaderTextMuted: PdfRgb = [0.78, 0.84, 0.88];

function drawRightText(
  page: MinimalPdfPage,
  text: string,
  rightX: number,
  y: number,
  size: number,
  color: PdfRgb,
  bold = false,
) {
  const safe = sanitizePdfText(text, 80);
  page.drawText(safe, {
    x: Math.max(MARGIN, rightX - estimatePdfTextWidth(safe, size, bold)),
    y,
    size,
    bold,
    color,
  });
}

function wrapLines(text: string, maxChars: number, maxLines: number): string[] {
  const out: string[] = [];
  const paragraphs = text.replace(/\r\n/g, "\n").split("\n");
  for (const para of paragraphs) {
    if (out.length >= maxLines) break;
    const words = para.trim().split(/\s+/).filter(Boolean);
    if (words.length === 0) continue;
    let current = "";
    for (const word of words) {
      const candidate = current ? `${current} ${word}` : word;
      if (candidate.length <= maxChars) {
        current = candidate;
      } else {
        if (current) {
          out.push(current);
          if (out.length >= maxLines) break;
        }
        current =
          word.length > maxChars ? `${word.slice(0, maxChars - 3)}...` : word;
      }
    }
    if (current && out.length < maxLines) out.push(current);
  }
  return out;
}

function drawHeader(
  page: MinimalPdfPage,
  data: InvoicePdfPayload,
  labels: ReturnType<typeof getDocumentLabels>,
  compact = false,
) {
  const bannerHeight = compact ? 54 : 88;
  page.drawRectangle({
    x: 0,
    y: A4_H - bannerHeight,
    width: A4_W,
    height: bannerHeight,
    color: cCharcoal,
  });
  page.drawRectangle({
    x: 0,
    y: A4_H - bannerHeight,
    width: 10,
    height: bannerHeight,
    color: cTeal,
  });
  page.drawRectangle({
    x: 10,
    y: A4_H - bannerHeight,
    width: 5,
    height: bannerHeight,
    color: cDarkTeal,
  });

  const businessName = sanitizePdfText(
    (data.business.businessName || "Your business").toUpperCase(),
    34,
  );
  page.drawText(businessName, {
    x: MARGIN,
    y: A4_H - (compact ? 26 : 38),
    size: compact ? 11 : 14,
    bold: true,
    color: cWhite,
  });

  if (!compact) {
    const subtitle = sanitizePdfText(
      (
        data.business.professionalTitle || "SOFTWARE FREELANCING & CONSULTING"
      ).toUpperCase(),
      46,
    );
    page.drawText(subtitle, {
      x: MARGIN,
      y: A4_H - 54,
      size: 7.5,
      bold: true,
      color: cHeaderTextMuted,
    });
    const contactPieces = [data.business.email, data.business.phone]
      .filter(Boolean)
      .join("  |  ");
    if (contactPieces) {
      page.drawText(sanitizePdfText(contactPieces, 64), {
        x: MARGIN,
        y: A4_H - 72,
        size: 8,
        color: cHeaderTextMuted,
      });
    }
  }

  drawRightText(
    page,
    labels.title,
    RIGHT_X,
    A4_H - (compact ? 32 : 44),
    compact ? 16 : 24,
    cTeal,
    true,
  );

  if (!compact) {
    let metaY = A4_H - 110;
    const rows: Array<[string, string]> = [
      [labels.codeLabel, data.code],
      ["Date:", data.issueDate],
      ...(data.dueDate
        ? [[labels.dueDateLabel, data.dueDate] as [string, string]]
        : []),
    ];
    for (const [label, val] of rows) {
      page.drawText(sanitizePdfText(label, 20), {
        x: RIGHT_X - 175,
        y: metaY,
        size: 8.5,
        bold: true,
        color: cTextPrimary,
      });
      drawRightText(page, val, RIGHT_X, metaY, 8.5, cTextPrimary);
      metaY -= 13;
    }

    const statusText = sanitizePdfText(
      (data.status || "UNPAID").replace(/_/g, " "),
      24,
    );
    page.drawRectangle({
      x: RIGHT_X - 96,
      y: metaY - 4,
      width: 96,
      height: 16,
      color: cLightBg,
    });
    page.drawRectangle({
      x: RIGHT_X - 96,
      y: metaY - 4,
      width: 3,
      height: 16,
      color: cTeal,
    });
    page.drawText(statusText, {
      x: RIGHT_X - 88,
      y: metaY + 1,
      size: 7.5,
      bold: true,
      color: cDarkTeal,
    });
  }
}

const COL_X = {
  num: MARGIN + 4,
  desc: MARGIN + 34,
  price: A4_W - MARGIN - 180,
  qty: A4_W - MARGIN - 96,
  total: RIGHT_X,
};

function drawTableHeader(page: MinimalPdfPage, y: number): number {
  page.drawRectangle({
    x: MARGIN,
    y: y - 6,
    width: A4_W - MARGIN * 2,
    height: 20,
    color: cLightBg,
  });
  page.drawText("No.", { x: COL_X.num, y, size: 9, bold: true, color: cDarkTeal });
  page.drawText("Item Description", {
    x: COL_X.desc,
    y,
    size: 9,
    bold: true,
    color: cDarkTeal,
  });
  page.drawText("Price", {
    x: COL_X.price,
    y,
    size: 9,
    bold: true,
    color: cDarkTeal,
  });
  page.drawText("Qty.", { x: COL_X.qty, y, size: 9, bold: true, color: cDarkTeal });
  drawRightText(page, "Total", COL_X.total, y, 9, cDarkTeal, true);
  page.drawLine({
    start: { x: MARGIN, y: y - 6 },
    end: { x: RIGHT_X, y: y - 6 },
    thickness: 1,
    color: cTeal,
  });
  return y - 22;
}

function addContinuedPage(
  doc: MinimalPdfDocument,
  data: InvoicePdfPayload,
  labels: ReturnType<typeof getDocumentLabels>,
): { page: MinimalPdfPage; y: number } {
  const page = doc.addPage(A4_W, A4_H);
  drawHeader(page, data, labels, true);
  const y = drawTableHeader(page, A4_H - 82);
  return { page, y };
}

function drawFooter(
  page: MinimalPdfPage,
  data: InvoicePdfPayload,
  pageNumber: number,
) {
  const footerY = 82;
  const termsText =
    data.publicTerms ||
    "Payment is due within agreed terms. Delivery milestones proceed upon confirmation of the required advance.";
  page.drawText("Terms & Conditions", {
    x: MARGIN,
    y: footerY + 26,
    size: 9,
    bold: true,
    color: cTeal,
  });
  const termLines = wrapLines(termsText, 92, 3);
  let ty = footerY + 13;
  for (const line of termLines) {
    page.drawText(sanitizePdfText(line, 100), {
      x: MARGIN,
      y: ty,
      size: 7.5,
      color: cTextMuted,
    });
    ty -= 10;
  }
  page.drawLine({
    start: { x: MARGIN, y: 42 },
    end: { x: RIGHT_X, y: 42 },
    thickness: 0.75,
    color: cLine,
  });
  page.drawText("Thank you for your business!", {
    x: MARGIN,
    y: 28,
    size: 8.5,
    bold: true,
    color: cTextPrimary,
  });
  drawRightText(page, `Page ${pageNumber}`, RIGHT_X, 28, 7.5, cTextMuted);
}

/**
 * Zero-dependency vector PDF fallback used when Electron's Chromium printer
 * is unavailable (e.g. headless Vitest runs or renderer print failures).
 *
 * Privacy invariant: never render private `notes`, `deliveryUrl`, or
 * `client.driveUrl` in this output.
 */
export async function generateInvoicePdfBufferFallback(
  data: InvoicePdfPayload,
): Promise<Buffer> {
  const labels = getDocumentLabels(data);
  const doc = createMinimalPdf(A4_W, A4_H);
  let pageNumber = 1;
  let page = doc.addPage(A4_W, A4_H);
  drawHeader(page, data, labels, false);

  // Brief recipient strip near the top under the banner on page 1.
  page.drawText(sanitizePdfText(labels.recipientHeading, 24), {
    x: MARGIN,
    y: A4_H - 110,
    size: 9,
    bold: true,
    color: cTeal,
  });
  page.drawText(sanitizePdfText(data.client.name || "Client", 38), {
    x: MARGIN,
    y: A4_H - 124,
    size: 10,
    bold: true,
    color: cTextPrimary,
  });

  let y = drawTableHeader(page, A4_H - 182);

  const items =
    data.items.length > 0
      ? data.items
      : [
          {
            description: "Professional Software & Consulting Services",
            quantity: 1,
            unitPriceCents: data.amountCents,
          },
        ];

  let subtotalCents = 0;

  for (let index = 0; index < items.length; index++) {
    const item = items[index];
    if (y < BOTTOM_MARGIN + 20) {
      drawFooter(page, data, pageNumber);
      pageNumber += 1;
      const next = addContinuedPage(doc, data, labels);
      page = next.page;
      y = next.y;
    }

    const lineTotal = item.quantity * item.unitPriceCents;
    subtotalCents += lineTotal;

    page.drawText(String(index + 1), {
      x: COL_X.num,
      y,
      size: 8.5,
      color: cTextMuted,
    });
    page.drawText(sanitizePdfText(item.description, 52), {
      x: COL_X.desc,
      y,
      size: 8.5,
      color: cTextPrimary,
    });
    page.drawText(sanitizePdfText(formatMoney(item.unitPriceCents, data.currency), 20), {
      x: COL_X.price,
      y,
      size: 8.5,
      color: cTextMuted,
    });
    page.drawText(String(item.quantity), {
      x: COL_X.qty + 4,
      y,
      size: 8.5,
      color: cTextMuted,
    });
    drawRightText(
      page,
      formatMoney(lineTotal, data.currency),
      COL_X.total,
      y,
      8.5,
      cTextPrimary,
      true,
    );

    y -= 8;
    page.drawLine({
      start: { x: MARGIN, y },
      end: { x: RIGHT_X, y },
      thickness: 0.5,
      color: cLine,
    });
    y -= 15;
  }

  // Ensure enough room for the 3-column summary + footer.
  if (y < 235) {
    drawFooter(page, data, pageNumber);
    pageNumber += 1;
    page = doc.addPage(A4_W, A4_H);
    drawHeader(page, data, labels, true);
    y = A4_H - 86;
  } else {
    y -= 14;
  }

  const col1X = MARGIN;
  const col2X = MARGIN + 180;
  const col3X = RIGHT_X - 165;
  const sectionTopY = y;

  // Column 1: Client / Vendor details
  page.drawText(sanitizePdfText(labels.recipientHeading, 24), {
    x: col1X,
    y: sectionTopY,
    size: 9.5,
    bold: true,
    color: cTeal,
  });
  let c1Y = sectionTopY - 15;
  page.drawText(sanitizePdfText(data.client.name || "Client", 34), {
    x: col1X,
    y: c1Y,
    size: 9,
    bold: true,
    color: cTextPrimary,
  });
  c1Y -= 12;
  if (data.client.contactPerson) {
    page.drawText(sanitizePdfText(data.client.contactPerson, 38), {
      x: col1X,
      y: c1Y,
      size: 8,
      color: cTextMuted,
    });
    c1Y -= 11;
  }
  if (data.client.email) {
    page.drawText(sanitizePdfText(data.client.email, 38), {
      x: col1X,
      y: c1Y,
      size: 8,
      color: cTextMuted,
    });
    c1Y -= 11;
  }
  if (data.client.phone) {
    page.drawText(sanitizePdfText(data.client.phone, 34), {
      x: col1X,
      y: c1Y,
      size: 8,
      color: cTextMuted,
    });
    c1Y -= 11;
  }
  if (data.client.billingAddress) {
    for (const line of wrapLines(data.client.billingAddress, 34, 2)) {
      page.drawText(sanitizePdfText(line, 36), {
        x: col1X,
        y: c1Y,
        size: 7.5,
        color: cTextMuted,
      });
      c1Y -= 10;
    }
  }

  // Column 2: Payment info
  page.drawText("Payment Info:", {
    x: col2X,
    y: sectionTopY,
    size: 9.5,
    bold: true,
    color: cTeal,
  });
  let c2Y = sectionTopY - 15;
  if (data.business.paymentDetails) {
    for (const line of wrapLines(data.business.paymentDetails, 34, 4)) {
      page.drawText(sanitizePdfText(line, 36), {
        x: col2X,
        y: c2Y,
        size: 8,
        color: cTextPrimary,
      });
      c2Y -= 11;
    }
  } else {
    page.drawText("Standard Wire / Bank Transfer", {
      x: col2X,
      y: c2Y,
      size: 8,
      color: cTextPrimary,
    });
    c2Y -= 11;
    page.drawText("Contact issuer for direct details", {
      x: col2X,
      y: c2Y,
      size: 8,
      color: cTextMuted,
    });
    c2Y -= 11;
  }
  if (data.business.taxId) {
    page.drawText(sanitizePdfText(`Tax Reg: ${data.business.taxId}`, 34), {
      x: col2X,
      y: c2Y,
      size: 7.5,
      color: cTextMuted,
    });
    c2Y -= 10;
  }
  if (data.paymentUrl) {
    page.drawText(sanitizePdfText(`Pay: ${data.paymentUrl}`, 36), {
      x: col2X,
      y: c2Y,
      size: 7.5,
      color: cDarkTeal,
    });
  }

  // Column 3: Totals
  let c3Y = sectionTopY;
  const drawTotal = (
    label: string,
    cents: number,
    isBold = false,
    isHighlight = false,
    isNegative = false,
  ) => {
    const col = isHighlight ? cTeal : isBold ? cTextPrimary : cTextMuted;
    const size = isHighlight ? 10 : 8.5;
    page.drawText(sanitizePdfText(label, 24), {
      x: col3X,
      y: c3Y,
      size,
      bold: isBold,
      color: col,
    });
    const formatted = `${isNegative ? "-" : ""}${formatMoney(cents, data.currency)}`;
    drawRightText(page, formatted, RIGHT_X, c3Y, size, col, isBold);
    c3Y -= isHighlight ? 15 : 13;
  };

  drawTotal("Sub Total:", subtotalCents);
  if (data.discountCents && data.discountCents > 0) {
    drawTotal("Discount:", data.discountCents, false, false, true);
  }
  if (data.taxCents && data.taxCents > 0) {
    drawTotal("Tax:", data.taxCents);
  }

  c3Y -= 2;
  page.drawLine({
    start: { x: col3X, y: c3Y + 8 },
    end: { x: RIGHT_X, y: c3Y + 8 },
    thickness: 1,
    color: cTeal,
  });

  drawTotal(labels.totalLabel, data.amountCents, true, true);

  if (data.advanceCents && data.advanceCents > 0) {
    drawTotal("Required Advance:", data.advanceCents, true, false);
  }
  const paidCents = data.paidCents || 0;
  if (paidCents > 0) {
    drawTotal("Amount Paid:", paidCents, false, false);
  }
  drawTotal("Balance Due:", Math.max(0, data.amountCents - paidCents), true, false);

  drawFooter(page, data, pageNumber);

  return Buffer.from(doc.save());
}

export async function generateWorkOrderPdfFallback(
  data: WorkOrderPdfPayload,
): Promise<Buffer> {
  return generateInvoicePdfBufferFallback(workOrderToInvoicePdfPayload(data));
}
