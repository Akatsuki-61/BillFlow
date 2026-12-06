import fs from "fs";
import path from "path";

export function resolveBrandIcon(): string | undefined {
  const candidates = [
    typeof process !== "undefined" && process.resourcesPath
      ? path.join(process.resourcesPath, "brand", "logo-white.png")
      : undefined,
    path.join(process.cwd(), "public", "brand", "logo-white.png"),
    path.join(__dirname, "../public/brand/logo-white.png"),
    path.join(__dirname, "brand/logo-white.png"),
  ];
  return candidates.find((c) => Boolean(c && fs.existsSync(c)));
}

let cachedLogoBase64: string | undefined;
export function getBase64Logo(): string {
  if (cachedLogoBase64 !== undefined) return cachedLogoBase64;
  const icon = resolveBrandIcon();
  if (icon && fs.existsSync(icon)) {
    cachedLogoBase64 = fs.readFileSync(icon).toString("base64");
    return cachedLogoBase64;
  }
  cachedLogoBase64 = "";
  return cachedLogoBase64;
}

export function escapeHtml(str: string): string {
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}

export function formatMoney(cents: number, currency: string = "USD"): string {
  const symbol =
    currency === "LKR"
      ? "Rs. "
      : currency === "EUR"
        ? "€"
        : currency === "GBP"
          ? "£"
          : currency === "CAD"
            ? "CA$"
            : "$";
  const val = (cents / 100).toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  return `${symbol}${val}`;
}

export function getDocumentLabels(data: {
  documentKind?: "invoice" | "quote" | "voucher";
  documentTitle?: string;
}) {
  const isQuote = data.documentKind === "quote";
  const isVoucher = data.documentKind === "voucher";
  return {
    isQuote,
    isVoucher,
    title:
      data.documentTitle ||
      (isQuote ? "PROPOSAL" : isVoucher ? "VOUCHER" : "INVOICE"),
    codeLabel: isQuote
      ? "Quote No.:"
      : isVoucher
        ? "Voucher No.:"
        : "Invoice No.:",
    dueDateLabel: isQuote
      ? "Valid Until:"
      : isVoucher
        ? "Payout Due:"
        : "Due Date:",
    recipientHeading: isQuote
      ? "Prepared for:"
      : isVoucher
        ? "Payable to:"
        : "Invoice to:",
    recipientHeadingUpper: isQuote
      ? "PREPARED FOR:"
      : isVoucher
        ? "PAYABLE TO:"
        : "INVOICE TO:",
    recipientToPrefix: isQuote
      ? "Prepared for:"
      : isVoucher
        ? "Payable to:"
        : "To:",
    totalLabel: isQuote
      ? "Estimated Total:"
      : isVoucher
        ? "Agreed Fee:"
        : "Total:",
    grandTotalBannerLabel: isQuote
      ? "ESTIMATED TOTAL"
      : isVoucher
        ? "TOTAL PAYABLE"
        : "GRAND TOTAL",
  };
}

let cachedFontCss: string | undefined;
export function invoiceFontCss(): string {
  if (cachedFontCss) return cachedFontCss;
  const candidates = [
    typeof process.resourcesPath === "string"
      ? path.join(process.resourcesPath, "fonts")
      : "",
    path.join(process.cwd(), "public/fonts"),
    path.join(__dirname, "../public/fonts"),
    path.join(__dirname, "../out/fonts"),
  ];
  const directory = candidates.find(
    (dir) => dir && fs.existsSync(path.join(dir, "nunito.woff2")),
  );
  if (!directory)
    throw new Error("Bundled invoice fonts are missing. Reinstall BillFlow.");
  cachedFontCss = [
    ["Nunito", "nunito"],
    ["Plus Jakarta Sans", "plusjakartasans"],
  ]
    .map(
      ([family, name]) =>
        `@font-face{font-family:'${family}';font-style:normal;font-weight:400 900;font-display:block;src:url(data:font/woff2;base64,${fs.readFileSync(path.join(directory, name + ".woff2")).toString("base64")}) format('woff2');}`,
    )
    .join("");
  return cachedFontCss;
}
