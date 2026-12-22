import { describe, expect, it } from "vitest";
import { createMinimalPdf, sanitizePdfText } from "../minimal-pdf";

describe("minimal-pdf", () => {
  it("generates a valid PDF 1.4 document with accurate xref byte offsets", () => {
    const doc = createMinimalPdf();
    const page = doc.addPage();
    page.drawRectangle({
      x: 44,
      y: 740,
      width: 507,
      height: 20,
      color: [0.95, 0.95, 0.97],
    });
    page.drawText("BillFlow — Expenses Report (2026) \\ Test", {
      x: 44,
      y: 780,
      size: 18,
      bold: true,
      color: [0.08, 0.09, 0.12],
    });
    page.drawLine({
      start: { x: 44, y: 730 },
      end: { x: 551, y: 730 },
      thickness: 0.5,
      color: [0.9, 0.91, 0.93],
    });

    const bytes = doc.save();
    const text = new TextDecoder().decode(bytes);

    expect(text.startsWith("%PDF-1.4\n")).toBe(true);
    expect(text.endsWith("%%EOF\n")).toBe(true);
    expect(text).toContain("(BillFlow - Expenses Report \\(2026\\) \\\\ Test) Tj");
    expect(text).toContain("/BaseFont /Helvetica");
    expect(text).toContain("/BaseFont /Helvetica-Bold");

    const startxrefMatch = text.match(/startxref\n(\d+)\n%%EOF/);
    expect(startxrefMatch).not.toBeNull();
    const xrefOffset = Number(startxrefMatch![1]);
    expect(text.slice(xrefOffset, xrefOffset + 4)).toBe("xref");

    const entries = [...text.slice(xrefOffset).matchAll(/^(\d{10}) 00000 n $/gm)];
    expect(entries.length).toBe(6);
    entries.forEach((match, idx) => {
      const objOffset = Number(match[1]);
      expect(text.slice(objOffset, objOffset + 8)).toContain(`${idx + 1} 0 obj`);
    });
  });

  it("supports multi-page documents and text sanitization", () => {
    const doc = createMinimalPdf();
    for (let p = 0; p < 3; p++) {
      const page = doc.addPage();
      page.drawText(`Page ${p + 1}`, {
        x: 44,
        y: 780,
        size: 12,
        color: [0.1, 0.1, 0.1],
      });
    }
    const text = new TextDecoder().decode(doc.save());
    expect(text).toContain("/Count 3");
    expect(text).toContain("(Page 1) Tj");
    expect(text).toContain("(Page 3) Tj");

    expect(sanitizePdfText("Dialog — Fiber\u00A0Internet", 16)).toBe(
      "Dialog - Fiber ...",
    );
    expect(sanitizePdfText("Hello World", 20)).toBe("Hello World");
  });

  it("preserves WinAnsi currency symbols (€ and £) with valid xref offsets", () => {
    const doc = createMinimalPdf();
    const page = doc.addPage();
    page.drawText("Total: €120.00 / £95.50", {
      x: 44,
      y: 780,
      size: 12,
      color: [0.1, 0.1, 0.1],
    });

    const bytes = doc.save();
    const text = new TextDecoder().decode(bytes);
    expect(text).toContain("/Encoding /WinAnsiEncoding");
    expect(text).toContain("(Total: \\200120.00 / \\24395.50) Tj");
    expect(sanitizePdfText("Fee €500 and £300", 30)).toBe("Fee €500 and £300");

    const startxrefMatch = text.match(/startxref\n(\d+)\n%%EOF/);
    expect(startxrefMatch).not.toBeNull();
    const xrefOffset = Number(startxrefMatch![1]);
    expect(text.slice(xrefOffset, xrefOffset + 4)).toBe("xref");
  });
});
