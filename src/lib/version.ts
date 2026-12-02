export interface ParsedDevVersion {
  base: string;
  devNumber: number | null;
}

/**
 * Parses `0.4.0-dev.1` or `0.4.0 (dev 1)` into `{ base: "0.4.0", devNumber: 1 }`.
 */
export function parseDevVersionParts(version: string): ParsedDevVersion {
  const trimmed = version.trim().replace(/^v/i, "");
  const hyphenMatch = /^(\d+\.\d+\.\d+)-dev\.(\d+)$/i.exec(trimmed);
  if (hyphenMatch) {
    return {
      base: hyphenMatch[1],
      devNumber: Number(hyphenMatch[2]),
    };
  }

  const parenMatch = /^(\d+\.\d+\.\d+)\s*\(dev\s+(\d+)\)$/i.exec(trimmed);
  if (parenMatch) {
    return {
      base: parenMatch[1],
      devNumber: Number(parenMatch[2]),
    };
  }

  return {
    base: trimmed,
    devNumber: null,
  };
}

export function isDevVersion(version: string): boolean {
  return parseDevVersionParts(version).devNumber !== null;
}

/**
 * Formats semver dev tags (`0.4.0-dev.1`) as user-facing `0.4.0 (dev 1)` labels.
 */
export function formatDisplayVersion(version: string): string {
  const parsed = parseDevVersionParts(version);
  if (parsed.devNumber === null) {
    return parsed.base;
  }
  return `${parsed.base} (dev ${parsed.devNumber})`;
}
