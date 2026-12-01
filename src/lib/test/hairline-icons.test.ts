import { describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import * as Icons from "@/components/icons";

function walkSrc(dir: string, out: string[] = []): string[] {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walkSrc(full, out);
    else if (/\.(tsx?|jsx?)$/.test(entry.name)) out.push(full);
  }
  return out;
}

describe("Hairline icons integration", () => {
  it("renders valid SVG markup for every exported icon component", () => {
    const iconExports = Object.entries(Icons).filter(
      ([name, value]) =>
        typeof value === "function" &&
        name !== "HairlineIcon" &&
        name !== "iconStroke",
    );
    expect(iconExports.length).toBeGreaterThanOrEqual(124);

    for (const [, Component] of iconExports) {
      const Icon = Component as (props: Icons.IconProps) => ReturnType<typeof Icons.BellIcon>;
      const html = renderToStaticMarkup(createElement(Icon));
      expect(html).toContain("<svg");
      expect(html).toContain('viewBox="0 0 20 20"');
      expect(html).toContain("hairline-icon");
    }
  });

  it("selects pixel-fitted 16px paths for small explicit and Tailwind class sizes", () => {
    const explicit16 = renderToStaticMarkup(createElement(Icons.Bell, { size: 16 }));
    expect(explicit16).toContain('viewBox="0 0 16 16"');
    expect(explicit16).toContain('stroke-width="1.5"');
    expect(explicit16).toContain("hairline-bell");

    const tailwind16 = renderToStaticMarkup(
      createElement(Icons.Search, { className: "w-4 h-4" }),
    );
    expect(tailwind16).toContain('viewBox="0 0 16 16"');
    expect(tailwind16).toContain("hairline-search");

    const tailwind17 = renderToStaticMarkup(
      createElement(Icons.ChevronDown, { className: "w-[17px] h-[17px]" }),
    );
    expect(tailwind17).toContain('viewBox="0 0 16 16"');
    expect(tailwind17).toContain("hairline-chevron-down");

    const tailwind20 = renderToStaticMarkup(
      createElement(Icons.Bell, { className: "w-5 h-5" }),
    );
    expect(tailwind20).toContain('viewBox="0 0 20 20"');
    expect(tailwind20).toContain('stroke-width="1.75"');
  });

  it("supports solid variant and active state crossfade", () => {
    const solidPhone = renderToStaticMarkup(
      createElement(Icons.Phone, { variant: "solid", className: "w-3.5 h-3.5 text-white" }),
    );
    expect(solidPhone).toContain('fill="currentColor"');
    expect(solidPhone).toContain('viewBox="0 0 16 16"');

    const activeBell = renderToStaticMarkup(
      createElement(Icons.Bell, { active: true }),
    );
    expect(activeBell).toContain("hl-sel");
    expect(activeBell).toContain("data-active");
  });

  it("keeps all src/ files migrated off lucide-react", () => {
    const offenders = walkSrc(path.resolve("src")).filter((file) =>
      /from\s+["']lucide-react["']/.test(fs.readFileSync(file, "utf8")),
    );
    expect(offenders).toEqual([]);
  });
});
