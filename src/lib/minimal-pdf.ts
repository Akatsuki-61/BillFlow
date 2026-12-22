/**
 * Zero-dependency vector PDF 1.4 generator for lightweight tabular reports.
 * Uses built-in Type1 Helvetica / Helvetica-Bold fonts so no font bytes or
 * heavy PDF library chunks are shipped to the browser renderer.
 */

export type PdfRgb = readonly [number, number, number];

export interface PdfTextOptions {
  x: number;
  y: number;
  size: number;
  bold?: boolean;
  color: PdfRgb;
}

export interface PdfRectOptions {
  x: number;
  y: number;
  width: number;
  height: number;
  color: PdfRgb;
}

export interface PdfLineOptions {
  start: { x: number; y: number };
  end: { x: number; y: number };
  thickness: number;
  color: PdfRgb;
}

export interface MinimalPdfPage {
  drawText: (text: string, options: PdfTextOptions) => void;
  drawRectangle: (options: PdfRectOptions) => void;
  drawLine: (options: PdfLineOptions) => void;
}

export interface MinimalPdfDocument {
  addPage: (width?: number, height?: number) => MinimalPdfPage;
  save: () => Uint8Array<ArrayBuffer>;
}

function fmtNum(value: number): string {
  if (!Number.isFinite(value)) return "0";
  if (Number.isInteger(value)) return String(value);
  return value.toFixed(3).replace(/\.?0+$/, "");
}

function fmtRgb([r, g, b]: PdfRgb): string {
  return `${fmtNum(r)} ${fmtNum(g)} ${fmtNum(b)}`;
}

export function sanitizePdfText(value: string, maxLen = 42): string {
  const clean = value
    .replace(/[\u2013\u2014]/g, "-")
    .replace(/\u00A0/g, " ")
    .replace(/[^\x20-\x7E\u00A1-\u00AC\u00AE-\u00FF\u20AC]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  return clean.length > maxLen ? `${clean.slice(0, maxLen - 1)}...` : clean;
}

export function estimatePdfTextWidth(
  text: string,
  size: number,
  bold = false,
): number {
  return text.length * size * (bold ? 0.56 : 0.52);
}

function escapePdfLiteral(value: string): string {
  let out = "";
  for (const ch of value.replace(/[\u2013\u2014]/g, "-").replace(/\u00A0/g, " ")) {
    const code = ch.codePointAt(0)!;
    if (ch === "\\") {
      out += "\\\\";
    } else if (ch === "(") {
      out += "\\(";
    } else if (ch === ")") {
      out += "\\)";
    } else if (code >= 0x20 && code <= 0x7e) {
      out += ch;
    } else if (code === 0x20ac) {
      // WinAnsiEncoding byte for Euro sign (€) is 0x80 (octal 200).
      out += "\\200";
    } else if (code >= 0xa1 && code <= 0xff && code !== 0xad) {
      // WinAnsiEncoding matches Latin-1 for printable 0xA1..0xFF (excluding soft hyphen 0xAD).
      out += `\\${code.toString(8).padStart(3, "0")}`;
    } else {
      out += " ";
    }
  }
  return out;
}

export function createMinimalPdf(
  defaultWidth = 595.28,
  defaultHeight = 841.89,
): MinimalPdfDocument {
  const pages: Array<{ width: number; height: number; ops: string[] }> = [];

  return {
    addPage(width = defaultWidth, height = defaultHeight): MinimalPdfPage {
      const ops: string[] = [];
      pages.push({ width, height, ops });
      return {
        drawText(text, { x, y, size, bold = false, color }) {
          const font = bold ? "/F2" : "/F1";
          ops.push(
            `BT ${font} ${fmtNum(size)} Tf ${fmtRgb(color)} rg 1 0 0 1 ${fmtNum(x)} ${fmtNum(y)} Tm (${escapePdfLiteral(text)}) Tj ET`,
          );
        },
        drawRectangle({ x, y, width: w, height: h, color }) {
          ops.push(
            `q ${fmtRgb(color)} rg ${fmtNum(x)} ${fmtNum(y)} ${fmtNum(w)} ${fmtNum(h)} re f Q`,
          );
        },
        drawLine({ start, end, thickness, color }) {
          ops.push(
            `q ${fmtRgb(color)} RG ${fmtNum(thickness)} w ${fmtNum(start.x)} ${fmtNum(start.y)} m ${fmtNum(end.x)} ${fmtNum(end.y)} l S Q`,
          );
        },
      };
    },

    save(): Uint8Array<ArrayBuffer> {
      const encoder = new TextEncoder();
      const pageEntries = pages.length
        ? pages
        : [{ width: defaultWidth, height: defaultHeight, ops: [] }];

      const pageObjIds: number[] = [];
      const objects: Array<{ id: number; body: string }> = [];

      // Objects 1..4: Catalog, Pages, Helvetica, Helvetica-Bold
      for (let i = 0; i < pageEntries.length; i++) {
        const contentId = 5 + i * 2;
        const pageId = 6 + i * 2;
        pageObjIds.push(pageId);
        const stream = pageEntries[i].ops.join("\n");
        const streamLen = encoder.encode(stream).length;
        objects.push({
          id: contentId,
          body: `<< /Length ${streamLen} >>\nstream\n${stream}\nendstream`,
        });
        objects.push({
          id: pageId,
          body: `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${fmtNum(pageEntries[i].width)} ${fmtNum(pageEntries[i].height)}] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ${contentId} 0 R >>`,
        });
      }

      const allObjects = [
        { id: 1, body: "<< /Type /Catalog /Pages 2 0 R >>" },
        {
          id: 2,
          body: `<< /Type /Pages /Kids [${pageObjIds.map((id) => `${id} 0 R`).join(" ")}] /Count ${pageObjIds.length} >>`,
        },
        {
          id: 3,
          body: "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>",
        },
        {
          id: 4,
          body: "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>",
        },
        ...objects,
      ];

      const chunks: Uint8Array[] = [];
      let offset = 0;
      const pushStr = (s: string) => {
        const bytes = encoder.encode(s);
        chunks.push(bytes);
        offset += bytes.length;
      };

      pushStr("%PDF-1.4\n");
      const offsets: number[] = [0];
      for (const obj of allObjects) {
        offsets[obj.id] = offset;
        pushStr(`${obj.id} 0 obj\n${obj.body}\nendobj\n`);
      }

      const xrefOffset = offset;
      const totalObjs = allObjects.length + 1;
      pushStr(`xref\n0 ${totalObjs}\n0000000000 65535 f \n`);
      for (let id = 1; id < totalObjs; id++) {
        pushStr(`${String(offsets[id]).padStart(10, "0")} 00000 n \n`);
      }
      pushStr(
        `trailer\n<< /Size ${totalObjs} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`,
      );

      const output = new Uint8Array(new ArrayBuffer(offset));
      let cursor = 0;
      for (const chunk of chunks) {
        output.set(chunk, cursor);
        cursor += chunk.length;
      }
      return output;
    },
  };
}
