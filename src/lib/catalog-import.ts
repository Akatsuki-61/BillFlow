import type {
  CatalogCategory,
  CatalogIconType,
  Currency,
  NewCatalogItemInput,
} from "@/types/billing";

export const CATALOG_CSV_HEADERS = [
  "title",
  "category",
  "sku",
  "price",
  "currency",
  "unit",
  "description",
] as const;

export const CATALOG_CSV_SAMPLE = [
  CATALOG_CSV_HEADERS.join(","),
  '"Full-Stack Web Application","Development","DEV-FS-01",250000.00,"LKR","sprint","Complete Next.js, Node.js and SQLite development sprint"',
  '"Brand Identity & Design System","Design","DSGN-UI-02",95000.00,"LKR","package","Logo system, Figma UI kit, and typography standards"',
  '"Cloud Infrastructure Assessment","Consulting","CONS-AUD-03",60000.00,"LKR","audit","Security, Docker deployment, and database performance review"',
  '"Enterprise Software License","Licensing","LIC-PRO-04",350000.00,"LKR","year","Multi-seat business software license with ongoing updates"',
].join("\n");

const ALLOWED_CATEGORIES: Record<string, CatalogCategory> = {
  development: "Development",
  design: "Design",
  consulting: "Consulting",
  licensing: "Licensing",
};

const CATEGORY_ICON_MAP: Record<CatalogCategory, CatalogIconType> = {
  Development: "code",
  Design: "design",
  Consulting: "consulting",
  Licensing: "cloud",
};

const ALLOWED_CURRENCIES = new Set<Currency>(["USD", "LKR", "EUR", "GBP", "CAD"]);
const PRICE_RE = /^\d+(?:\.\d{1,2})?$/;

export interface ParsedBulkCatalogItem {
  key: string;
  rowNumber: number;
  input: NewCatalogItemInput;
  isDuplicateSku: boolean;
}

export interface BulkCatalogRowError {
  rowNumber: number;
  message: string;
}

export interface ParseCatalogCsvResult {
  items: ParsedBulkCatalogItem[];
  errors: BulkCatalogRowError[];
}

function parseCsvMatrix(raw: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let quoted = false;
  let closed = false;
  const text = raw.replace(/^\uFEFF/, "");

  for (let i = 0; i < text.length; i++) {
    const char = text[i];
    if (quoted) {
      if (char === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i++;
        } else {
          quoted = false;
          closed = true;
        }
      } else {
        field += char;
      }
    } else if (char === "," || char === "\n" || char === "\r") {
      row.push(field.trim());
      field = "";
      closed = false;
      if (char !== ",") {
        if (row.some((value) => value !== "")) rows.push(row);
        row = [];
        if (char === "\r" && text[i + 1] === "\n") i++;
      }
    } else if (char === '"') {
      if (field.trim() || closed) {
        throw new Error("CSV contains an unexpected quote.");
      }
      quoted = true;
    } else {
      if (closed && char.trim()) {
        throw new Error("CSV contains text after a closing quote.");
      }
      field += char;
    }
  }

  if (quoted) throw new Error("CSV has an unclosed quoted field.");
  row.push(field.trim());
  if (row.some((value) => value !== "")) rows.push(row);
  return rows;
}

export function parseCatalogCsvPreview(
  raw: string,
  existingSkus: ReadonlySet<string> = new Set(),
  defaultCurrency: Currency = "LKR",
): ParseCatalogCsvResult {
  let rows: string[][];
  try {
    rows = parseCsvMatrix(raw);
  } catch (err) {
    return {
      items: [],
      errors: [
        {
          rowNumber: 1,
          message: err instanceof Error ? err.message : "Invalid CSV syntax.",
        },
      ],
    };
  }

  if (rows.length < 2) {
    return {
      items: [],
      errors: [
        {
          rowNumber: 1,
          message: "CSV must include a header row and at least one item row.",
        },
      ],
    };
  }

  const headers = rows.shift()!.map((value) => value.toLowerCase());
  const supported = new Set<string>(CATALOG_CSV_HEADERS);
  const required = ["title", "category", "sku", "price"];
  if (
    new Set(headers).size !== headers.length ||
    required.some((name) => !headers.includes(name)) ||
    headers.some((name) => !supported.has(name))
  ) {
    return {
      items: [],
      errors: [
        {
          rowNumber: 1,
          message:
            "Header must include title, category, sku, and price (optional: currency, unit, description).",
        },
      ],
    };
  }

  if (rows.length > 5000) {
    return {
      items: [],
      errors: [
        {
          rowNumber: 1,
          message: "Import at most 5,000 items at once.",
        },
      ],
    };
  }

  const items: ParsedBulkCatalogItem[] = [];
  const errors: BulkCatalogRowError[] = [];
  const seenSkusInFile = new Set<string>();

  rows.forEach((values, index) => {
    const rowNumber = index + 2;
    if (values.length !== headers.length) {
      errors.push({
        rowNumber,
        message: `Expected ${headers.length} columns, found ${values.length}.`,
      });
      return;
    }

    const record = Object.fromEntries(
      headers.map((header, i) => [header, values[i] ?? ""]),
    );

    const title = record.title.trim();
    if (!title || title.length > 160) {
      errors.push({
        rowNumber,
        message: "title is required (max 160 characters).",
      });
      return;
    }

    const normalizedCategory = ALLOWED_CATEGORIES[record.category.trim().toLowerCase()];
    if (!normalizedCategory) {
      errors.push({
        rowNumber,
        message:
          'category must be "Development", "Design", "Consulting", or "Licensing".',
      });
      return;
    }

    const sku = record.sku.trim();
    if (!sku || sku.length > 60) {
      errors.push({
        rowNumber,
        message: "sku is required (max 60 characters).",
      });
      return;
    }

    const rawPrice = record.price.trim();
    if (!PRICE_RE.test(rawPrice) || !Number.isSafeInteger(Math.round(Number(rawPrice) * 100))) {
      errors.push({
        rowNumber,
        message:
          "price must be a plain non-negative number with up to 2 decimal places (no currency symbols).",
      });
      return;
    }

    const rawCurrency = record.currency?.trim().toUpperCase();
    const currency = rawCurrency ? (rawCurrency as Currency) : defaultCurrency;
    if (!ALLOWED_CURRENCIES.has(currency)) {
      errors.push({
        rowNumber,
        message: 'currency must be one of USD, LKR, EUR, GBP, or CAD.',
      });
      return;
    }

    const unit = record.unit?.trim() || "/ Hourly";
    if (unit.length > 60) {
      errors.push({
        rowNumber,
        message: "unit must be 60 characters or fewer.",
      });
      return;
    }

    const description = record.description?.trim() || "";
    if (description.length > 2000) {
      errors.push({
        rowNumber,
        message: "description must be 2000 characters or fewer.",
      });
      return;
    }

    const skuKey = sku.toLowerCase();
    const isDuplicateSku = existingSkus.has(skuKey) || seenSkusInFile.has(skuKey);
    seenSkusInFile.add(skuKey);

    items.push({
      key: `${rowNumber}-${sku}`,
      rowNumber,
      isDuplicateSku,
      input: {
        title,
        category: normalizedCategory,
        sku,
        price: rawPrice,
        currency,
        unit,
        description,
        iconType: CATEGORY_ICON_MAP[normalizedCategory],
      },
    });
  });

  return { items, errors };
}

// RFC-style quoted CSV, including escaped quotes and multiline descriptions.
export function parseCatalogCsv(text: string): NewCatalogItemInput[] {
  const rows: string[][]=[]; let row:string[]=[]; let field=""; let quoted=false; let closed=false;
  text=text.replace(/^\uFEFF/, "");
  for(let i=0;i<text.length;i++) {
    const char=text[i];
    if(quoted) {
      if(char==='"') {if(text[i+1]==='"'){field+='"';i++;}else {quoted=false;closed=true;}}
      else field+=char;
    } else if(char===',' || char==='\n' || char==='\r') {
      row.push(field.trim()); field=""; closed=false;
      if(char!==',') {if(row.some(value=>value!==""))rows.push(row);row=[];if(char==='\r' && text[i+1]==='\n')i++;}
    } else if(char==='"') {
      if(field.trim() || closed)throw new Error("CSV contains an unexpected quote."); quoted=true;
    } else {
      if(closed && char.trim()) throw new Error("CSV contains text after a closing quote.");
      field+=char;
    }
  }
  if(quoted)throw new Error("CSV has an unclosed quoted field.");
  row.push(field.trim());if(row.some(value=>value!==""))rows.push(row);
  if(rows.length<2)throw new Error("CSV must contain headers and at least one item.");
  const headers=rows.shift()!.map(value=>value.toLowerCase());
  const supported=['title','category','sku','price','currency','unit','description'];
  if(new Set(headers).size!==headers.length || ['title','category','sku','price'].some(name=>!headers.includes(name)) || headers.some(name=>!supported.includes(name)))throw new Error("Use unique title, category, sku and price headers; optional headers are currency, unit and description.");
  if(rows.length>5000)throw new Error("Import at most 5,000 items at once.");
  return rows.map((values,index)=>{
    if(values.length!==headers.length)throw new Error(`CSV row ${index+2} has the wrong number of columns.`);
    const value=Object.fromEntries(headers.map((header,i)=>[header,values[i]]));
    return {title:value.title,category:value.category as NewCatalogItemInput['category'],sku:value.sku,price:value.price,currency:(value.currency||'LKR') as NewCatalogItemInput['currency'],unit:value.unit||'/ Hourly',description:value.description||''};
  });
}
