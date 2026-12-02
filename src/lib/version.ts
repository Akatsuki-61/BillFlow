const DEV_VERSION_PATTERN =
  /^(\d+\.\d+\.\d+)(?:-dev\.(\d+)|\s*\(dev\s+(\d+)\))$/i;

export interface ParsedDevVersion {
  base: string;
  devNumber: number | null;
  baseVersion: string;
  devLabel: string | null;
  displayVersion: string;
}

/**
 * Formats an internal SemVer or packaged macOS short version string for UI display.
 * Examples:
 * - `"0.4.0-dev.1"` -> `"0.4.0 (dev 1)"`
 * - `"0.4.0 (dev 1)"` -> `"0.4.0 (dev 1)"`
 * - `"0.4.0"` -> `"0.4.0"`
 */
export function formatDisplayVersion(rawVersion: string): string {
  const cleaned = rawVersion.trim().replace(/^v/i, "");
  const match = cleaned.match(DEV_VERSION_PATTERN);
  if (!match) return cleaned;
  const num = match[2] ?? match[3];
  return `${match[1]} (dev ${num})`;
}

/**
 * Splits a version string into base version, optional dev number/label,
 * and user-facing display version (`"0.4.0 (dev 1)"`).
 */
export function parseDevVersionParts(rawVersion: string): ParsedDevVersion {
  const cleaned = rawVersion.trim().replace(/^v/i, "");
  const match = cleaned.match(DEV_VERSION_PATTERN);
  if (!match) {
    return {
      base: cleaned,
      devNumber: null,
      baseVersion: cleaned,
      devLabel: null,
      displayVersion: cleaned,
    };
  }
  const num = Number(match[2] ?? match[3]);
  const devLabel = `dev ${num}`;
  return {
    base: match[1],
    devNumber: num,
    baseVersion: match[1],
    devLabel,
    displayVersion: `${match[1]} (${devLabel})`,
  };
}

export function isDevVersion(version: string): boolean {
  return parseDevVersionParts(version).devNumber !== null;
}
