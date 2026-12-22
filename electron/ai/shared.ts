import type { AiExpenseCategory } from "../../src/types/ai";
import type { CatalogMatchCandidate } from "./entity-parser";

export const EXPENSE_CATEGORY_PROTOTYPES: Record<AiExpenseCategory, string> = {
  SOFTWARE:
    "Software license, SaaS subscription, Figma, Adobe Creative Cloud, JetBrains IDE, GitHub, Slack, Zoom, productivity tools",
  "AI INFRASTRUCTURE":
    "AI API usage, LLM tokens, OpenAI ChatGPT, Anthropic Claude API, Cursor AI, GPU compute, machine learning inference credits",
  HOSTING:
    "Cloud server hosting, AWS Amazon Web Services, Vercel, Netlify, DigitalOcean, Cloudflare, domain name renewal, DNS, database hosting",
  TRAVEL:
    "Flight ticket, Uber taxi ride, PickMe cab, hotel stay, fuel, airport transit, business travel expenses",
  MEALS:
    "Coffee shop, Starbucks, restaurant lunch dinner, client meeting food, cafe bakery meal receipt",
  OFFICE:
    "Office rent, coworking space, internet fiber broadband bill, stationery, desk supplies, utilities",
  HARDWARE:
    "Laptop MacBook computer, monitor display, mechanical keyboard, mouse, SSD storage, USB cable, dock, electronics hardware",
};

export const MONTH_INDEX: Record<string, number> = {
  jan: 0, january: 0, feb: 1, february: 1, mar: 2, march: 2,
  apr: 3, april: 3, may: 4, jun: 5, june: 5, jul: 6, july: 6,
  aug: 7, august: 7, sep: 8, sept: 8, september: 8,
  oct: 9, october: 9, nov: 10, november: 10, dec: 11, december: 11,
};

export function dotProduct(a: Float32Array, b: Float32Array): number {
  const len = Math.min(a.length, b.length);
  let sum = 0;
  for (let i = 0; i < len; i += 1) sum += a[i] * b[i];
  return sum;
}

interface CachedCatalogVector {
  titleVector: Float32Array;
  fullVector: Float32Array;
}

const MAX_CATALOG_VECTOR_CACHE = 512;
const catalogVectorCache = new Map<string, CachedCatalogVector>();

export function clearCatalogVectorCache(namespace?: string): void {
  if (!namespace) {
    catalogVectorCache.clear();
    return;
  }
  const prefix = `${namespace}:`;
  for (const key of catalogVectorCache.keys()) {
    if (key.startsWith(prefix)) catalogVectorCache.delete(key);
  }
}

export async function embedCatalogCandidates(
  catalogItems: readonly CatalogMatchCandidate[],
  embed: (text: string) => Promise<Float32Array>,
  cacheNamespace?: string,
) {
  const results: Array<{
    item: CatalogMatchCandidate;
    titleVector: Float32Array;
    fullVector: Float32Array;
  }> = [];
  for (const item of catalogItems) {
    const fullText = `${item.title}. ${item.category}. ${item.description || ""}`.trim();
    const cacheKey = cacheNamespace ? `${cacheNamespace}:${item.title}\0${fullText}` : null;
    if (cacheKey) {
      const cached = catalogVectorCache.get(cacheKey);
      if (cached) {
        catalogVectorCache.delete(cacheKey);
        catalogVectorCache.set(cacheKey, cached);
        results.push({ item, ...cached });
        continue;
      }
    }
    const titleVector = await embed(item.title);
    const fullVector = await embed(fullText);
    if (cacheKey) {
      if (catalogVectorCache.size >= MAX_CATALOG_VECTOR_CACHE) {
        const oldestKey = catalogVectorCache.keys().next().value;
        if (oldestKey !== undefined) catalogVectorCache.delete(oldestKey);
      }
      catalogVectorCache.set(cacheKey, { titleVector, fullVector });
    }
    results.push({ item, titleVector, fullVector });
  }
  return results;
}

export function buildExpenseSummary(
  input: { merchant: string | null; description: string | null; ocrText: string },
  ocrSlice: number,
): string {
  return [input.merchant || "", input.description || "", input.ocrText.slice(0, ocrSlice)]
    .filter(Boolean)
    .join(". ");
}

export async function disposePipelinePromise(
  pending: Promise<unknown> | null,
): Promise<void> {
  if (!pending) return;
  try {
    const pipe = await pending;
    await (pipe as { dispose?: () => Promise<void> }).dispose?.();
  } catch {
    // ignore dispose error
  }
}

export function createIdleDisposer(delayMs: number, onIdle: () => Promise<void>) {
  let timer: ReturnType<typeof setTimeout> | null = null;
  return {
    touch() {
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => {
        timer = null;
        void onIdle();
      }, delayMs);
      timer.unref?.();
    },
    clear() {
      if (timer) {
        clearTimeout(timer);
        timer = null;
      }
    },
  };
}
