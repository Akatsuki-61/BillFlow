import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const SRC_ROOT = path.resolve(process.cwd(), "src");

function walkFiles(dir: string, predicate: (filePath: string) => boolean): string[] {
  const out: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      out.push(...walkFiles(full, predicate));
    } else if (predicate(full)) {
      out.push(full);
    }
  }
  return out;
}

describe("Global 4px Tokenized Gestalt Spacing System", () => {
  it("defines a strictly 4px-multiple primitive scale and monotonically increasing Gestalt nesting tokens", () => {
    const spacingCss = fs.readFileSync(
      path.join(SRC_ROOT, "app/styles/spacing.css"),
      "utf8",
    );

    const primitives = new Map<string, number>();
    for (const match of spacingCss.matchAll(/--space-(\d+):\s*(\d+)px;/g)) {
      const step = Number(match[1]);
      const px = Number(match[2]);
      expect(px % 4).toBe(0);
      expect(px).toBe(step * 4);
      primitives.set(`--space-${step}`, px);
    }
    expect(primitives.size).toBeGreaterThanOrEqual(12);

    const resolveSemantic = (name: string): number => {
      const m = spacingCss.match(new RegExp(`${name}:\\s*var\\((--space-\\d+)\\);`));
      expect(m, `Missing Gestalt spacing token ${name}`).not.toBeNull();
      return primitives.get(m![1])!;
    };

    // Strict Gestalt nesting ladder:
    // tight (4) < related (8) < nested (12) < group (16) < card (20) < section (24) < modal (28) < page-x (32) < page-bottom (40)
    const ladder = [
      resolveSemantic("--space-tight"),
      resolveSemantic("--space-related"),
      resolveSemantic("--space-nested"),
      resolveSemantic("--space-group"),
      resolveSemantic("--space-card"),
      resolveSemantic("--space-section"),
      resolveSemantic("--space-modal"),
      resolveSemantic("--space-page-x"),
      resolveSemantic("--space-page-bottom"),
    ];
    for (let i = 1; i < ladder.length; i++) {
      expect(ladder[i]).toBeGreaterThan(ladder[i - 1]);
    }
  });

  it("tokenizes all non-zero CSS spacing declarations across src/ stylesheets", () => {
    const cssFiles = walkFiles(
      SRC_ROOT,
      (f) => f.endsWith(".css") && !f.endsWith(`${path.sep}spacing.css`),
    );
    const violations: string[] = [];

    for (const file of cssFiles) {
      const lines = fs.readFileSync(file, "utf8").split("\n");
      lines.forEach((line, idx) => {
        const m = line.match(
          /^\s*(padding(?:-(?:top|right|bottom|left|inline|block)(?:-(?:start|end))?)?|margin(?:-(?:top|right|bottom|left|inline|block)(?:-(?:start|end))?)?|(?:row-|column-)?gap)\s*:\s*([^;]+);/,
        );
        if (!m) return;
        for (const num of m[2].matchAll(/(-?\d+(?:\.\d+)?)(px|rem)/g)) {
          if (parseFloat(num[1]) !== 0) {
            violations.push(
              `${path.relative(SRC_ROOT, file)}:${idx + 1}: ${m[1]}: ${m[2].trim()}`,
            );
          }
        }
      });
    }

    expect(violations).toEqual([]);
  });

  it("uses only 4px-multiple Tailwind spacing classes in production TSX/TS files", () => {
    const tsxFiles = walkFiles(
      SRC_ROOT,
      (f) =>
        /\.(ts|tsx)$/.test(f) &&
        !f.includes(`${path.sep}test${path.sep}`) &&
        !f.endsWith(".test.ts") &&
        !f.endsWith(".test.tsx"),
    );
    const twPrefix =
      "(?:p|px|py|pt|pr|pb|pl|ps|pe|m|mx|my|mt|mr|mb|ml|ms|me|gap|gap-x|gap-y|space-x|space-y)";
    const fracRe = new RegExp(
      `(?<![a-zA-Z0-9_-])-?${twPrefix}-\\d+\\.5(?![a-zA-Z0-9_.-])`,
      "g",
    );
    const arbRe = new RegExp(
      `(?<![a-zA-Z0-9_-])-?${twPrefix}-\\[([^\\]]+)\\](?![a-zA-Z0-9_.-])`,
      "g",
    );
    const violations: string[] = [];

    for (const file of tsxFiles) {
      const lines = fs.readFileSync(file, "utf8").split("\n");
      lines.forEach((line, idx) => {
        for (const m of line.matchAll(fracRe)) {
          violations.push(`${path.relative(SRC_ROOT, file)}:${idx + 1}: ${m[0]}`);
        }
        for (const m of line.matchAll(arbRe)) {
          const val = m[1];
          const pxMatch = val.match(/^(-?\d+(?:\.\d+)?)px$/);
          if (!pxMatch || Math.abs(parseFloat(pxMatch[1]) % 4) > 0.001) {
            violations.push(`${path.relative(SRC_ROOT, file)}:${idx + 1}: ${m[0]}`);
          }
        }
      });
    }

    expect(violations).toEqual([]);
  });
});
